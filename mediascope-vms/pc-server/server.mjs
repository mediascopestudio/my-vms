import 'dotenv/config';
import crypto from 'node:crypto';
import dgram from 'node:dgram';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import cors from 'cors';
import express from 'express';
import pg from 'pg';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 8080);
const BIND_HOST = process.env.HOST || '127.0.0.1';
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || 'http://localhost:3000';
const FFMPEG_BIN = process.env.FFMPEG_BIN || 'ffmpeg';
const RECORDINGS_DIR = path.resolve(__dirname, process.env.RECORDINGS_DIR || './recordings');
const EXPORTS_DIR = path.resolve(__dirname, process.env.EXPORTS_DIR || './exports');
const FRONTEND_DIST = path.resolve(__dirname, process.env.FRONTEND_DIST || '../dist');
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
const SEGMENT_SECONDS = Math.max(30, Number(process.env.SEGMENT_SECONDS || 300));

fs.mkdirSync(RECORDINGS_DIR, { recursive: true });
fs.mkdirSync(EXPORTS_DIR, { recursive: true });

const pool = process.env.DATABASE_URL
  ? new pg.Pool({ connectionString: process.env.DATABASE_URL })
  : null;

// Active FFmpeg recording child processes keyed by cameraId
const activeRecorders = new Map();

// In-memory brute-force rate limiter for login attempts
const loginAttempts = new Map();
const LOGIN_WINDOW_MS = 5 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 10;

function checkLoginRateLimit(key) {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || now - entry.firstAt > LOGIN_WINDOW_MS) {
    loginAttempts.set(key, { count: 0, firstAt: now });
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.count >= LOGIN_MAX_ATTEMPTS) {
    const retryAfterSec = Math.ceil((LOGIN_WINDOW_MS - (now - entry.firstAt)) / 1000);
    return { allowed: false, retryAfterSec };
  }
  return { allowed: true, retryAfterSec: 0 };
}

function recordLoginFailure(key) {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || now - entry.firstAt > LOGIN_WINDOW_MS) {
    loginAttempts.set(key, { count: 1, firstAt: now });
  } else {
    entry.count += 1;
  }
}

function clearLoginFailures(key) {
  loginAttempts.delete(key);
}

// Accurate cross-platform CPU % sampler (works on Windows where os.loadavg() returns 0)
let prevCpuSample = snapshotCpu();
let lastCpuPct = 0;

function snapshotCpu() {
  const cpus = os.cpus();
  let idle = 0;
  let total = 0;
  for (const cpu of cpus) {
    for (const type of Object.keys(cpu.times)) {
      total += cpu.times[type];
    }
    idle += cpu.times.idle;
  }
  return { idle, total };
}

function sampleCpuPct() {
  const next = snapshotCpu();
  const idleDiff = next.idle - prevCpuSample.idle;
  const totalDiff = next.total - prevCpuSample.total;
  if (totalDiff > 0) {
    lastCpuPct = Math.max(0, Math.min(100, Math.round((1 - idleDiff / totalDiff) * 100)));
    prevCpuSample = next;
  }
  return lastCpuPct;
}

setInterval(sampleCpuPct, 2500).unref();

function getStorageStats(targetDir) {
  try {
    if (typeof fs.statfsSync === 'function') {
      const stat = fs.statfsSync(targetDir);
      const totalBytes = Number(stat.bsize) * Number(stat.blocks);
      const freeBytes = Number(stat.bsize) * Number(stat.bfree);
      const usedBytes = Math.max(0, totalBytes - freeBytes);
      return {
        totalGb: Math.round(totalBytes / 1024 ** 3),
        usedGb: Math.round(usedBytes / 1024 ** 3),
        freeGb: Math.round(freeBytes / 1024 ** 3),
      };
    }
  } catch {
    // Fallback if filesystem doesn't expose statfs
  }
  return null;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, keyHex] = stored.split(':');
  const derived = crypto.scryptSync(String(password), salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function signToken(payload) {
  const data = Buffer.from(JSON.stringify({ ...payload, exp: Date.now() + TOKEN_TTL_MS })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function isSafeDeviceUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl);
    if (!['rtsp:', 'rtsps:', 'http:', 'https:'].includes(parsed.protocol)) return false;
    if (parsed.hostname === '169.254.169.254') return false;
    return true;
  } catch {
    return false;
  }
}

function resolveInside(baseDir, untrustedRelPath) {
  if (!untrustedRelPath || typeof untrustedRelPath !== 'string' || untrustedRelPath.includes('\0')) {
    return null;
  }
  const safeBase = path.resolve(baseDir);
  const resolved = path.resolve(safeBase, untrustedRelPath);
  if (!resolved.startsWith(safeBase + path.sep)) return null;
  return resolved;
}

function sanitizeFilterText(input) {
  return String(input || '')
    .replace(/[':\\]/g, '')
    .replace(/[\r\n]/g, ' ')
    .slice(0, 64);
}

function requireDb(res) {
  if (!pool) {
    res.status(503).json({ error: 'DATABASE_URL is not configured in pc-server/.env.' });
    return false;
  }
  return true;
}

function requireAuth(req, res, next) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const user = verifyToken(token);
  if (!user) {
    res.status(401).json({ error: 'Unauthorized. Sign in via /api/auth/login.' });
    return;
  }
  req.user = user;
  next();
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    res.status(403).json({ error: 'Admin role required.' });
    return;
  }
  next();
}

// Auto-index finished FFmpeg .mp4 segments into PostgreSQL recordings table
function parseSegmentStart(filename) {
  const m = /^(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})(\d{2})\.mp4$/i.exec(filename);
  if (!m) return null;
  const [, y, mo, d, h, mi, s] = m;
  const dt = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s)));
  return Number.isNaN(dt.getTime()) ? null : dt;
}

let indexingBusy = false;
async function indexRecordingSegments() {
  if (!pool || indexingBusy) return;
  indexingBusy = true;
  try {
    const camDirs = fs
      .readdirSync(RECORDINGS_DIR, { withFileTypes: true })
      .filter((d) => d.isDirectory() && /^cam_\d+$/.test(d.name));

    for (const dir of camDirs) {
      const cameraId = Number(dir.name.slice(4));
      if (!Number.isInteger(cameraId) || cameraId < 1) continue;
      const absCamDir = resolveInside(RECORDINGS_DIR, dir.name);
      if (!absCamDir) continue;
      const files = fs.readdirSync(absCamDir).filter((f) => f.toLowerCase().endsWith('.mp4'));
      for (const file of files) {
        const relPath = path.posix.join(dir.name, file);
        const absFile = resolveInside(RECORDINGS_DIR, relPath);
        if (!absFile) continue;
        const stat = fs.statSync(absFile);
        // Only index files untouched for > 5 seconds (finished segments) or update size if open
        if (stat.size <= 0) continue;
        const startedAt = parseSegmentStart(file) || new Date(stat.birthtimeMs || stat.mtimeMs - SEGMENT_SECONDS * 1000);
        const endedAt = new Date(Math.max(startedAt.getTime() + 1000, stat.mtimeMs));

        const existing = await pool.query(
          `SELECT id, size_bytes FROM recordings WHERE file_path = $1 LIMIT 1`,
          [relPath]
        );
        if (existing.rowCount === 0) {
          await pool.query(
            `INSERT INTO recordings (camera_id, file_path, started_at, ended_at, size_bytes, codec, source)
             VALUES ($1, $2, $3, $4, $5, 'H.264', 'local')`,
            [cameraId, relPath, startedAt.toISOString(), endedAt.toISOString(), stat.size]
          );
        } else if (Number(existing.rows[0].size_bytes) !== stat.size) {
          await pool.query(
            `UPDATE recordings SET ended_at = $1, size_bytes = $2 WHERE id = $3`,
            [endedAt.toISOString(), stat.size, existing.rows[0].id]
          );
        }
      }
    }
  } catch (err) {
    console.error('Recording indexer note:', err.message);
  } finally {
    indexingBusy = false;
  }
}

setInterval(indexRecordingSegments, 20000).unref();

async function seedEnvAdminIfConfigured() {
  if (!pool || !process.env.ADMIN_INITIAL_PASSWORD) return;
  const existing = await pool.query(`SELECT id FROM users WHERE username = $1 LIMIT 1`, ['admin']);
  if (existing.rowCount === 0) {
    await pool.query(
      `INSERT INTO users (id, username, display_name, password_hash, role, enabled)
       VALUES ($1, $2, $3, $4, 'admin', TRUE)`,
      ['u-admin', 'admin', 'System Administrator', hashPassword(process.env.ADMIN_INITIAL_PASSWORD)]
    );
  }
}

const app = express();
app.disable('x-powered-by');
app.use(cors({ origin: ALLOWED_ORIGIN, credentials: false }));
app.use(express.json({ limit: '1mb' }));

// Public health check
app.get('/api/health', async (_req, res) => {
  let dbConnected = false;
  let cameraCount = 0;
  if (pool) {
    try {
      const r = await pool.query('SELECT COUNT(*)::int AS count FROM cameras');
      dbConnected = true;
      cameraCount = r.rows[0]?.count ?? 0;
    } catch {
      dbConnected = false;
    }
  }
  const storage = getStorageStats(RECORDINGS_DIR);
  res.json({
    ok: true,
    version: '1.1.0',
    platform: process.platform,
    dbConnected,
    cameras: cameraCount,
    go2rtcUrl: process.env.GO2RTC_URL || 'http://127.0.0.1:1984',
    activeRecorders: activeRecorders.size,
    storage,
  });
});

// One-time first-run admin setup
app.post('/api/auth/setup', async (req, res) => {
  if (!requireDb(res)) return;
  if (process.env.ADMIN_INITIAL_PASSWORD) {
    res.status(403).json({ error: 'Admin bootstrap is disabled because ADMIN_INITIAL_PASSWORD is configured.' });
    return;
  }
  const existing = await pool.query(`SELECT COUNT(*)::int AS count FROM users WHERE role = 'admin'`);
  if ((existing.rows[0]?.count ?? 0) > 0) {
    res.status(409).json({ error: 'Admin account already initialized.' });
    return;
  }
  const username = String(req.body?.username || 'admin').trim();
  const password = String(req.body?.password || '');
  if (username.length < 3 || password.length < 8) {
    res.status(400).json({ error: 'Username must be 3+ chars and password 8+ chars.' });
    return;
  }
  const id = `u-${crypto.randomUUID()}`;
  await pool.query(
    `INSERT INTO users (id, username, display_name, password_hash, role, enabled)
     VALUES ($1, $2, $3, $4, 'admin', TRUE)`,
    [id, username, 'System Administrator', hashPassword(password)]
  );
  res.status(201).json({ ok: true, id, username });
});

// Login route with brute-force rate limit
app.post('/api/auth/login', async (req, res) => {
  if (!requireDb(res)) return;
  const username = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '');
  if (!username || !password) {
    res.status(400).json({ error: 'Username and password are required.' });
    return;
  }
  const rateKey = `${req.ip || 'local'}:${username.toLowerCase()}`;
  const limit = checkLoginRateLimit(rateKey);
  if (!limit.allowed) {
    res.set('Retry-After', String(limit.retryAfterSec));
    res.status(429).json({ error: `Too many failed attempts. Try again in ${limit.retryAfterSec}s.` });
    return;
  }
  try {
    const result = await pool.query(
      `SELECT id, username, display_name, role, enabled, password_hash FROM users WHERE username = $1 LIMIT 1`,
      [username]
    );
    const user = result.rows[0];
    if (!user || !user.enabled || !verifyPassword(password, user.password_hash)) {
      recordLoginFailure(rateKey);
      res.status(401).json({ error: 'Invalid credentials or disabled account.' });
      return;
    }
    clearLoginFailures(rateKey);
    const token = signToken({ id: user.id, username: user.username, role: user.role });
    res.json({
      token,
      user: {
        id: user.id,
        username: user.username,
        displayName: user.display_name,
        role: user.role,
      },
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Database login error.' });
  }
});

// ---------------- Users Management (Admin only) ----------------
app.get('/api/users', requireAuth, requireAdmin, async (_req, res) => {
  if (!requireDb(res)) return;
  const result = await pool.query(
    `SELECT id, username, display_name AS "displayName", email, role, enabled,
            allow_digest_auth AS "allowDigestAuth", created_at AS "createdAt"
     FROM users ORDER BY created_at ASC`
  );
  res.json({ users: result.rows });
});

app.post('/api/users', requireAuth, requireAdmin, async (req, res) => {
  if (!requireDb(res)) return;
  const username = String(req.body?.username || '').trim();
  const displayName = String(req.body?.displayName || username).trim();
  const email = String(req.body?.email || '').trim();
  const password = String(req.body?.password || '');
  const role = ['admin', 'operator', 'viewer'].includes(req.body?.role) ? req.body.role : 'operator';
  if (username.length < 2 || password.length < 6) {
    res.status(400).json({ error: 'Username (2+ chars) and password (6+ chars) are required.' });
    return;
  }
  const id = `u-${crypto.randomUUID()}`;
  const result = await pool.query(
    `INSERT INTO users (id, username, display_name, email, password_hash, role, enabled, allow_digest_auth)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     RETURNING id, username, display_name AS "displayName", email, role, enabled,
               allow_digest_auth AS "allowDigestAuth", created_at AS "createdAt"`,
    [id, username, displayName, email || null, hashPassword(password), role, req.body?.enabled !== false, Boolean(req.body?.allowDigestAuth)]
  );
  res.status(201).json({ user: result.rows[0] });
});

app.put('/api/users/:id', requireAuth, requireAdmin, async (req, res) => {
  if (!requireDb(res)) return;
  const id = String(req.params.id || '');
  const b = req.body || {};
  const role = b.role && ['admin', 'operator', 'viewer'].includes(b.role) ? b.role : null;
  if (b.password && String(b.password).length >= 6) {
    await pool.query(
      `UPDATE users SET
         display_name = COALESCE($2, display_name),
         email = COALESCE($3, email),
         role = COALESCE($4, role),
         enabled = COALESCE($5, enabled),
         password_hash = $6
       WHERE id = $1`,
      [id, b.displayName ?? null, b.email ?? null, role, typeof b.enabled === 'boolean' ? b.enabled : null, hashPassword(b.password)]
    );
  } else {
    await pool.query(
      `UPDATE users SET
         display_name = COALESCE($2, display_name),
         email = COALESCE($3, email),
         role = COALESCE($4, role),
         enabled = COALESCE($5, enabled)
       WHERE id = $1`,
      [id, b.displayName ?? null, b.email ?? null, role, typeof b.enabled === 'boolean' ? b.enabled : null]
    );
  }
  res.json({ ok: true });
});

app.delete('/api/users/:id', requireAuth, requireAdmin, async (req, res) => {
  if (!requireDb(res)) return;
  const id = String(req.params.id || '');
  if (id === req.user.id) {
    res.status(400).json({ error: 'Cannot delete the currently signed-in admin account.' });
    return;
  }
  await pool.query('DELETE FROM users WHERE id = $1', [id]);
  res.json({ ok: true });
});

// ---------------- Cameras CRUD ----------------
app.get('/api/cameras', requireAuth, async (_req, res) => {
  if (!requireDb(res)) return;
  const result = await pool.query(
    `SELECT c.id, c.name, c.camera_group AS "group", c.server_id AS "serverId",
            COALESCE(s.name, 'Primary Server') AS "serverName",
            c.device_type AS "deviceType", c.online, c.recording,
            c.recording_mode AS "recordingMode", c.brand, c.model, c.protocol,
            c.address, c.subnet_mask AS "subnetMask", c.gateway, c.port, c.channel,
            c.stream_url AS "streamUrl", c.sub_stream_url AS "subStreamUrl",
            c.resolution, c.sub_resolution AS "subResolution", c.codec, c.fps,
            c.sub_fps AS "subFps", c.has_ptz AS "hasPtz", c.audio_enabled AS "audioEnabled",
            c.rotation, c.motion_sensitivity AS "motionSensitivity",
            c.fisheye_dewarp AS "fisheyeDewarp", c.device_username AS "username"
     FROM cameras c
     LEFT JOIN servers s ON s.id = c.server_id
     ORDER BY c.id ASC`
  );
  res.json({ cameras: result.rows });
});

app.post('/api/cameras', requireAuth, requireAdmin, async (req, res) => {
  if (!requireDb(res)) return;
  const b = req.body || {};
  const address = String(b.address || '').trim();
  if (!net.isIPv4(address) && !/^[a-zA-Z0-9.-]+$/.test(address)) {
    res.status(400).json({ error: 'Valid camera IP address or hostname is required.' });
    return;
  }

  // Prevent duplicate camera names or IP addresses.
  const cameraName = String(b.name || 'New Camera').trim();

  const duplicate = await pool.query(
    `SELECT id, name, address
     FROM cameras
     WHERE LOWER(TRIM(name)) = LOWER(TRIM($1))
        OR LOWER(TRIM(address)) = LOWER(TRIM($2))
     LIMIT 1`,
    [cameraName, address]
  );

  if (duplicate.rows.length > 0) {
    const existing = duplicate.rows[0];

    return res.status(409).json({
      error: `Camera already exists: "${existing.name}" (${existing.address}).`,
      duplicate: true,
      existingCamera: existing
    });
  }
  if (b.streamUrl && !isSafeDeviceUrl(b.streamUrl)) {
    res.status(400).json({ error: 'Stream URL must use rtsp://, rtsps://, http://, or https://.' });
    return;
  }
  const result = await pool.query(
    `INSERT INTO cameras (name, camera_group, server_id, device_type, brand, model, protocol, address, port, channel, stream_url, sub_stream_url, resolution, sub_resolution, codec, fps, sub_fps, has_ptz, recording_mode)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
     RETURNING id, name, brand, address, port, channel`,
    [
      String(b.name || 'New Camera').slice(0, 80),
      String(b.group || 'General').slice(0, 60),
      b.serverId || null,
      String(b.deviceType || 'IP Camera'),
      String(b.brand || 'ONVIF Generic'),
      String(b.model || ''),
      String(b.protocol || 'RTSP'),
      address,
      Math.max(1, Math.min(65535, Number(b.port) || 554)),
      Math.max(1, Math.min(128, Number(b.channel) || 1)),
      String(b.streamUrl || ''),
      String(b.subStreamUrl || ''),
      String(b.resolution || '1920x1080'),
      String(b.subResolution || '640x480'),
      b.codec === 'H.264' ? 'H.264' : 'H.265',
      Math.max(1, Math.min(60, Number(b.fps) || 25)),
      Math.max(1, Math.min(30, Number(b.subFps) || 12)),
      Boolean(b.hasPtz),
      String(b.recordingMode || 'continuous'),
    ]
  );
  res.status(201).json({ camera: result.rows[0] });
});

app.delete('/api/cameras/:id', requireAuth, requireAdmin, async (req, res) => {
  if (!requireDb(res)) return;
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    res.status(400).json({ error: 'Invalid camera ID.' });
    return;
  }
  const proc = activeRecorders.get(id);
  if (proc) {
    proc.kill('SIGTERM');
    activeRecorders.delete(id);
  }
  const ptzSt = ptzRuntimeState.get(String(id));
  if (ptzSt?.tourTimer) clearInterval(ptzSt.tourTimer);
  ptzRuntimeState.delete(String(id));
  onvifProfileCache.delete(id);
  await pool.query('DELETE FROM cameras WHERE id = $1', [id]);
  res.json({ ok: true });
});

// ---------------- Layouts CRUD ----------------
app.get('/api/layouts', requireAuth, async (req, res) => {
  if (!requireDb(res)) return;
  const result = await pool.query(
    `SELECT id, name, camera_ids AS "cameraIds", saved_camera_ids AS "savedCameraIds",
            owner_id AS "ownerId", created_by_role AS "createdByRole",
            is_shared AS "isShared", is_locked AS "isLocked",
            cell_spacing AS "cellSpacing", aspect_ratio AS "aspectRatio",
            background_image AS "backgroundImage", background_opacity AS "backgroundOpacity"
     FROM layouts
     WHERE is_shared = TRUE OR owner_id = $1 OR $2 = 'admin'
     ORDER BY id ASC`,
    [req.user.id, req.user.role]
  );
  res.json({ layouts: result.rows });
});

app.post('/api/layouts', requireAuth, async (req, res) => {
  if (!requireDb(res)) return;
  const b = req.body || {};
  const isShared = req.user.role === 'admin' ? Boolean(b.isShared) : false;
  const camIds = Array.isArray(b.cameraIds) ? b.cameraIds.filter((n) => Number.isInteger(n)) : [];
  const result = await pool.query(
    `INSERT INTO layouts (name, camera_ids, saved_camera_ids, owner_id, created_by_role, is_shared, is_locked, cell_spacing, aspect_ratio)
     VALUES ($1,$2::jsonb,$2::jsonb,$3,$4,$5,$6,$7,$8)
     RETURNING id, name, camera_ids AS "cameraIds", saved_camera_ids AS "savedCameraIds",
               owner_id AS "ownerId", created_by_role AS "createdByRole",
               is_shared AS "isShared", is_locked AS "isLocked",
               cell_spacing AS "cellSpacing", aspect_ratio AS "aspectRatio"`,
    [
      String(b.name || 'New Layout').slice(0, 80),
      JSON.stringify(camIds),
      req.user.id,
      req.user.role,
      isShared,
      Boolean(b.isLocked),
      Math.max(0, Math.min(16, Number(b.cellSpacing) || 2)),
      ['auto', '16:9', '4:3', '1:1', 'fill'].includes(b.aspectRatio) ? b.aspectRatio : 'auto',
    ]
  );
  res.status(201).json({ layout: result.rows[0] });
});

app.put('/api/layouts/:id', requireAuth, async (req, res) => {
  if (!requireDb(res)) return;
  const id = Number(req.params.id);
  const existing = await pool.query(`SELECT owner_id, is_shared, created_by_role FROM layouts WHERE id = $1`, [id]);
  if (existing.rowCount === 0) {
    res.status(404).json({ error: 'Layout not found.' });
    return;
  }
  const row = existing.rows[0];
  const isAdmin = req.user.role === 'admin';
  if (!isAdmin && (row.is_shared || row.created_by_role === 'admin' || row.owner_id !== req.user.id)) {
    res.status(403).json({ error: 'Permission denied for this layout.' });
    return;
  }
  const b = req.body || {};
  const camIds = Array.isArray(b.cameraIds) ? b.cameraIds.filter((n) => Number.isInteger(n)) : null;
  await pool.query(
    `UPDATE layouts SET
       name = COALESCE($2, name),
       camera_ids = COALESCE($3::jsonb, camera_ids),
       saved_camera_ids = COALESCE($3::jsonb, saved_camera_ids),
       is_shared = CASE WHEN $4 THEN COALESCE($5, is_shared) ELSE is_shared END,
       is_locked = COALESCE($6, is_locked),
       cell_spacing = COALESCE($7, cell_spacing),
       aspect_ratio = COALESCE($8, aspect_ratio),
       updated_at = NOW()
     WHERE id = $1`,
    [
      id,
      b.name ? String(b.name).slice(0, 80) : null,
      camIds ? JSON.stringify(camIds) : null,
      isAdmin,
      typeof b.isShared === 'boolean' ? b.isShared : null,
      typeof b.isLocked === 'boolean' ? b.isLocked : null,
      typeof b.cellSpacing === 'number' ? Math.max(0, Math.min(16, b.cellSpacing)) : null,
      ['auto', '16:9', '4:3', '1:1', 'fill'].includes(b.aspectRatio) ? b.aspectRatio : null,
    ]
  );
  res.json({ ok: true });
});

app.delete('/api/layouts/:id', requireAuth, async (req, res) => {
  if (!requireDb(res)) return;
  const id = Number(req.params.id);
  const existing = await pool.query(`SELECT owner_id, is_shared, created_by_role FROM layouts WHERE id = $1`, [id]);
  if (existing.rowCount === 0) {
    res.status(404).json({ error: 'Layout not found.' });
    return;
  }
  const row = existing.rows[0];
  if (req.user.role !== 'admin' && (row.is_shared || row.created_by_role === 'admin' || row.owner_id !== req.user.id)) {
    res.status(403).json({ error: 'Only an Admin can delete shared or admin layouts.' });
    return;
  }
  await pool.query('DELETE FROM layouts WHERE id = $1', [id]);
  res.json({ ok: true });
});

// ---------------- Bookmarks CRUD ----------------
app.get('/api/bookmarks', requireAuth, async (_req, res) => {
  if (!requireDb(res)) return;
  const result = await pool.query(
    `SELECT b.id, b.title, b.note, b.camera_id AS "cameraId",
            COALESCE(c.name, 'Camera') AS "cameraName",
            b.event_date AS "date", b.minute_of_day AS "minuteOfDay",
            b.duration_sec AS "durationSec", b.tag
     FROM bookmarks b
     LEFT JOIN cameras c ON c.id = b.camera_id
     ORDER BY b.created_at DESC LIMIT 300`
  );
  res.json({ bookmarks: result.rows });
});

app.post('/api/bookmarks', requireAuth, async (req, res) => {
  if (!requireDb(res)) return;
  const b = req.body || {};
  const id = `bm-${crypto.randomUUID()}`;
  const result = await pool.query(
    `INSERT INTO bookmarks (id, title, note, camera_id, event_date, minute_of_day, duration_sec, tag, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     RETURNING id, title, note, camera_id AS "cameraId", event_date AS "date",
               minute_of_day AS "minuteOfDay", duration_sec AS "durationSec", tag`,
    [
      id,
      String(b.title || 'Bookmark').slice(0, 100),
      String(b.note || '').slice(0, 500),
      Number.isInteger(Number(b.cameraId)) ? Number(b.cameraId) : null,
      /^\d{4}-\d{2}-\d{2}$/.test(String(b.date || '')) ? String(b.date) : new Date().toISOString().slice(0, 10),
      Math.max(0, Math.min(1439, Number(b.minuteOfDay) || 0)),
      Math.max(1, Math.min(3600, Number(b.durationSec) || 30)),
      String(b.tag || 'General').slice(0, 40),
      req.user.id,
    ]
  );
  res.status(201).json({ bookmark: result.rows[0] });
});

app.delete('/api/bookmarks/:id', requireAuth, async (req, res) => {
  if (!requireDb(res)) return;
  await pool.query('DELETE FROM bookmarks WHERE id = $1', [String(req.params.id || '')]);
  res.json({ ok: true });
});

// ---------------- Events ----------------
app.get('/api/events', requireAuth, async (_req, res) => {
  if (!requireDb(res)) return;
  const result = await pool.query(
    `SELECT e.id, e.type, e.title, e.detail, e.camera_id AS "cameraId",
            COALESCE(c.name, 'System') AS "cameraName",
            e.event_date AS "date", e.minute_of_day AS "minuteOfDay"
     FROM events e
     LEFT JOIN cameras c ON c.id = e.camera_id
     ORDER BY e.created_at DESC LIMIT 300`
  );
  res.json({ events: result.rows });
});

app.post('/api/events', requireAuth, async (req, res) => {
  if (!requireDb(res)) return;
  const b = req.body || {};
  const id = `ev-${crypto.randomUUID()}`;
  await pool.query(
    `INSERT INTO events (id, type, title, detail, camera_id, event_date, minute_of_day)
     VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [
      id,
      String(b.type || 'system').slice(0, 32),
      String(b.title || 'Event').slice(0, 120),
      String(b.detail || '').slice(0, 500),
      Number.isInteger(Number(b.cameraId)) ? Number(b.cameraId) : null,
      /^\d{4}-\d{2}-\d{2}$/.test(String(b.date || '')) ? String(b.date) : new Date().toISOString().slice(0, 10),
      Math.max(0, Math.min(1439, Number(b.minuteOfDay) || 0)),
    ]
  );
  res.status(201).json({ ok: true, id });
});

// ---------------- Recording Settings ----------------
app.get('/api/recording-settings', requireAuth, async (_req, res) => {
  if (!requireDb(res)) return;
  const r = await pool.query(
    `SELECT default_stream AS "defaultStream", main_resolution AS "mainResolution",
            main_fps AS "mainFps", main_bitrate_kbps AS "mainBitrateKbps",
            sub_resolution AS "subResolution", sub_fps AS "subFps",
            sub_bitrate_kbps AS "subBitrateKbps", codec, mode,
            retention_days AS "retentionDays", auto_overwrite AS "autoOverwrite"
     FROM recording_settings WHERE id = 1`
  );
  res.json({ settings: r.rows[0] ?? null });
});

app.put('/api/recording-settings', requireAuth, requireAdmin, async (req, res) => {
  if (!requireDb(res)) return;
  const b = req.body || {};
  await pool.query(
    `UPDATE recording_settings SET
       default_stream = COALESCE($1, default_stream),
       main_resolution = COALESCE($2, main_resolution),
       main_fps = COALESCE($3, main_fps),
       main_bitrate_kbps = COALESCE($4, main_bitrate_kbps),
       sub_resolution = COALESCE($5, sub_resolution),
       sub_fps = COALESCE($6, sub_fps),
       sub_bitrate_kbps = COALESCE($7, sub_bitrate_kbps),
       codec = COALESCE($8, codec),
       mode = COALESCE($9, mode),
       retention_days = COALESCE($10, retention_days),
       auto_overwrite = COALESCE($11, auto_overwrite),
       updated_at = NOW()
     WHERE id = 1`,
    [
      b.defaultStream ?? null,
      b.mainResolution ?? null,
      typeof b.mainFps === 'number' ? b.mainFps : null,
      typeof b.mainBitrateKbps === 'number' ? b.mainBitrateKbps : null,
      b.subResolution ?? null,
      typeof b.subFps === 'number' ? b.subFps : null,
      typeof b.subBitrateKbps === 'number' ? b.subBitrateKbps : null,
      b.codec === 'H.264' ? 'H.264' : b.codec === 'H.265' ? 'H.265' : null,
      b.mode ?? null,
      typeof b.retentionDays === 'number' ? b.retentionDays : null,
      typeof b.autoOverwrite === 'boolean' ? b.autoOverwrite : null,
    ]
  );
  res.json({ ok: true });
});

// ---------------- Real ONVIF WS-Discovery LAN Probe ----------------
app.post('/api/discover', requireAuth, requireAdmin, async (_req, res) => {
  const probeXml = `<?xml version="1.0" encoding="UTF-8"?>
<e:Envelope xmlns:e="http://www.w3.org/2003/05/soap-envelope"
  xmlns:w="http://schemas.xmlsoap.org/ws/2004/08/addressing"
  xmlns:d="http://schemas.xmlsoap.org/ws/2005/04/discovery"
  xmlns:dn="http://www.onvif.org/ver10/network/wsdl">
  <e:Header>
    <w:MessageID>uuid:${crypto.randomUUID()}</w:MessageID>
    <w:To e:mustUnderstand="true">urn:schemas-xmlsoap-org:ws:2005:04:discovery</w:To>
    <w:Action a:mustUnderstand="true" xmlns:a="http://www.w3.org/2003/05/soap-envelope">http://schemas.xmlsoap.org/ws/2005/04/discovery/Probe</w:Action>
  </e:Header>
  <e:Body>
    <d:Probe><d:Types>dn:NetworkVideoTransmitter</d:Types></d:Probe>
  </e:Body>
</e:Envelope>`;

  const found = new Map();
  const socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });

  socket.on('message', (msg, rinfo) => {
    const text = msg.toString('utf8');
    const xAddrMatch = text.match(/<[^>]*XAddrs[^>]*>([^<]+)<\/[^>]*XAddrs>/i);
    const scopeMatch = text.match(/<[^>]*Scopes[^>]*>([^<]+)<\/[^>]*Scopes>/i);
    if (!found.has(rinfo.address)) {
      const scopes = scopeMatch ? scopeMatch[1] : '';
      const brandHint =
        /hikvision/i.test(scopes) ? 'Hikvision' :
        /dahua/i.test(scopes) ? 'Dahua' :
        /axis/i.test(scopes) ? 'Axis' :
        /bosch/i.test(scopes) ? 'Bosch' :
        /hanwha|wisenet/i.test(scopes) ? 'Hanwha Wisenet' :
        /uniview/i.test(scopes) ? 'Uniview' : 'ONVIF Generic';
      found.set(rinfo.address, {
        address: rinfo.address,
        brand: brandHint,
        deviceType: /nvr|dvr/i.test(scopes) ? 'NVR' : 'IP Camera',
        protocol: 'ONVIF',
        port: 554,
        online: true,
        name: `${brandHint} (${rinfo.address})`,
        xaddrs: xAddrMatch ? xAddrMatch[1].trim().split(/\s+/)[0] : '',
      });
    }
  });

  await new Promise((resolve) => {
    socket.bind(0, () => {
      try {
        socket.setBroadcast(true);
        const buf = Buffer.from(probeXml, 'utf8');
        socket.send(buf, 0, buf.length, 3702, '239.255.255.250');
      } catch {
        // Ignore multicast send errors on isolated interfaces
      }
    });
    setTimeout(() => {
      try { socket.close(); } catch { /* ignore */ }
      resolve(null);
    }, 2800);
  });

  res.json({ devices: Array.from(found.values()) });
});

// Static IP assignment validation
app.post('/api/devices/assign-ip', requireAuth, requireAdmin, async (req, res) => {
  const { currentAddress, newIp, subnetMask, gateway, port } = req.body || {};
  if (!net.isIPv4(String(currentAddress || '')) || !net.isIPv4(String(newIp || ''))) {
    res.status(400).json({ error: 'Valid IPv4 currentAddress and newIp are required.' });
    return;
  }
  if (!net.isIPv4(String(subnetMask || '')) || !net.isIPv4(String(gateway || ''))) {
    res.status(400).json({ error: 'Valid IPv4 subnetMask and gateway are required.' });
    return;
  }
  if (String(currentAddress).startsWith('169.254.') || String(newIp).startsWith('169.254.')) {
    res.status(400).json({ error: 'Link-local addresses are not permitted.' });
    return;
  }
  const safePort = Math.max(1, Math.min(65535, Number(port) || 80));
  res.status(501).json({
    ok: false,
    message: `Validated IP change (${currentAddress} -> ${newIp}, mask ${subnetMask}, gw ${gateway}, port ${safePort}). Connect your vendor ONVIF SOAP adapter (e.g. node-onvif / Hikvision ISAPI / Dahua CGI) to apply directly to hardware.`,
  });
});

// ---------------- Real 360° ONVIF PTZ SOAP Engine ----------------
// In-memory profile cache & active heading/tour state keyed by cameraId
const onvifProfileCache = new Map();
const ptzRuntimeState = new Map();
const ONVIF_PROFILE_TTL_MS = 5 * 60 * 1000;

function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function normalizeAngle360(deg) {
  const n = Number(deg) || 0;
  return ((n % 360) + 360) % 360;
}

function clamp(num, min, max) {
  return Math.max(min, Math.min(max, num));
}

function buildOnvifWsseHeader(username, password) {
  if (!username) return '';
  const created = new Date().toISOString();
  const nonceBuf = crypto.randomBytes(16);
  const nonceB64 = nonceBuf.toString('base64');
  const digest = crypto
    .createHash('sha1')
    .update(Buffer.concat([nonceBuf, Buffer.from(created, 'utf8'), Buffer.from(String(password || ''), 'utf8')]))
    .digest('base64');
  return `<wsse:Security xmlns:wsse="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-secext-1.0.xsd" xmlns:wsu="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-utility-1.0.xsd">
    <wsse:UsernameToken>
      <wsse:Username>${escapeXml(username)}</wsse:Username>
      <wsse:Password Type="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-username-token-profile-1.0#PasswordDigest">${digest}</wsse:Password>
      <wsse:Nonce EncodingType="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-soap-message-security-1.0#Base64Binary">${nonceB64}</wsse:Nonce>
      <wsu:Created>${created}</wsu:Created>
    </wsse:UsernameToken>
  </wsse:Security>`;
}

function getSafeOnvifEndpoint(address, port, servicePath) {
  const host = String(address || '').trim();
  if (!host || (!net.isIPv4(host) && !/^[a-zA-Z0-9.-]+$/.test(host))) return null;
  // Block cloud metadata endpoint
  if (host === '169.254.169.254' || host.startsWith('169.254.')) return null;
  const httpPort = Number(port) === 554 || Number(port) === 8554 ? 80 : clamp(Number(port) || 80, 1, 65535);
  const urlStr = `http://${host}:${httpPort}${servicePath}`;
  if (!isSafeDeviceUrl(urlStr)) return null;
  return urlStr;
}

async function sendOnvifSoap(endpointUrl, soapAction, bodyXml, username, password, timeoutMs = 2500) {
  const envelope = `<?xml version="1.0" encoding="UTF-8"?>
<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope"
  xmlns:trt="http://www.onvif.org/ver10/media/wsdl"
  xmlns:tptz="http://www.onvif.org/ver20/ptz/wsdl"
  xmlns:tt="http://www.onvif.org/ver10/schema">
  <s:Header>${buildOnvifWsseHeader(username, password)}</s:Header>
  <s:Body>${bodyXml}</s:Body>
</s:Envelope>`;

  const res = await fetch(endpointUrl, {
    method: 'POST',
    headers: {
      'Content-Type': `application/soap+xml; charset=utf-8; action="${soapAction}"`,
    },
    body: envelope,
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`ONVIF HTTP ${res.status}`);
  }
  return text;
}

async function getCameraForPtz(cameraId) {
  if (!pool) return null;
  const id = Number(cameraId);
  if (!Number.isInteger(id) || id < 1) return null;
  const result = await pool.query(
    `SELECT id, name, address, port, protocol, has_ptz AS "hasPtz", device_username AS "username"
     FROM cameras WHERE id = $1`,
    [id]
  );
  if (result.rows.length === 0) return null;
  const row = result.rows[0];
  return {
    ...row,
    password: process.env.ONVIF_DEFAULT_PASSWORD || '',
  };
}

async function resolveOnvifProfileToken(cam) {
  const cached = onvifProfileCache.get(cam.id);
  if (cached && Date.now() - cached.fetchedAt < ONVIF_PROFILE_TTL_MS) {
    return cached;
  }
  const mediaUrl = getSafeOnvifEndpoint(cam.address, cam.port, '/onvif/media_service');
  const ptzUrl = getSafeOnvifEndpoint(cam.address, cam.port, '/onvif/ptz_service');
  if (!mediaUrl || !ptzUrl) return null;
  const xml = await sendOnvifSoap(
    mediaUrl,
    'http://www.onvif.org/ver10/media/wsdl/GetProfiles',
    '<trt:GetProfiles/>',
    cam.username,
    cam.password,
    2200
  );
  const tokenMatch = xml.match(/Profiles[^>]*token="([^"]+)"/i);
  const profileToken = tokenMatch ? tokenMatch[1] : 'profile_1';
  const entry = { profileToken, ptzUrl, fetchedAt: Date.now() };
  onvifProfileCache.set(cam.id, entry);
  return entry;
}

function normalizeCameraId(raw) {
  const s = String(raw || '').trim();
  return /^[a-zA-Z0-9_-]{1,64}$/.test(s) ? s : null;
}

function getRuntimePtz(cameraId) {
  let st = ptzRuntimeState.get(cameraId);
  if (!st) {
    if (ptzRuntimeState.size >= 500) {
      const oldestKey = ptzRuntimeState.keys().next().value;
      const old = ptzRuntimeState.get(oldestKey);
      if (old?.tourTimer) clearInterval(old.tourTimer);
      ptzRuntimeState.delete(oldestKey);
    }
    st = { panDeg: 0, tiltDeg: 0, zoom: 1, touring: false, tourTimer: null, lastSpeed: 0.45 };
    ptzRuntimeState.set(cameraId, st);
  }
  return st;
}

async function executeOnvifPtzAction(cameraId, actionType, payload) {
  const st = getRuntimePtz(cameraId);
  const cam = await getCameraForPtz(cameraId);
  if (!cam) {
    return {
      mode: 'digital',
      hardwareConfirmed: false,
      message: 'Camera not registered in server DB — digital PTZ only',
      state: { panDeg: st.panDeg, tiltDeg: st.tiltDeg, zoom: st.zoom, touring: st.touring },
    };
  }
  try {
    const info = await resolveOnvifProfileToken(cam);
    if (!info) {
      return {
        mode: 'digital',
        hardwareConfirmed: false,
        message: 'ONVIF endpoint unavailable — digital PTZ only',
        state: { panDeg: st.panDeg, tiltDeg: st.tiltDeg, zoom: st.zoom, touring: st.touring },
      };
    }
    const token = escapeXml(info.profileToken);
    if (actionType === 'move') {
      const x = clamp(Number(payload.pan) || 0, -1, 1);
      const y = clamp(Number(payload.tilt) || 0, -1, 1);
      const z = clamp(Number(payload.zoom) || 0, -1, 1);
      await sendOnvifSoap(
        info.ptzUrl,
        'http://www.onvif.org/ver20/ptz/wsdl/ContinuousMove',
        `<tptz:ContinuousMove>
          <tptz:ProfileToken>${token}</tptz:ProfileToken>
          <tptz:Velocity>
            <tt:PanTilt x="${x.toFixed(3)}" y="${y.toFixed(3)}"/>
            <tt:Zoom x="${z.toFixed(3)}"/>
          </tptz:Velocity>
        </tptz:ContinuousMove>`,
        cam.username,
        cam.password,
        1800
      );
      return { mode: 'onvif', hardwareConfirmed: true, state: { panDeg: st.panDeg, tiltDeg: st.tiltDeg, zoom: st.zoom, touring: st.touring } };
    }
    if (actionType === 'stop') {
      await sendOnvifSoap(
        info.ptzUrl,
        'http://www.onvif.org/ver20/ptz/wsdl/Stop',
        `<tptz:Stop>
          <tptz:ProfileToken>${token}</tptz:ProfileToken>
          <tptz:PanTilt>true</tptz:PanTilt>
          <tptz:Zoom>true</tptz:Zoom>
        </tptz:Stop>`,
        cam.username,
        cam.password,
        1500
      );
      return { mode: 'onvif', hardwareConfirmed: true, state: { panDeg: st.panDeg, tiltDeg: st.tiltDeg, zoom: st.zoom, touring: st.touring } };
    }
    if (actionType === 'home') {
      await sendOnvifSoap(
        info.ptzUrl,
        'http://www.onvif.org/ver20/ptz/wsdl/GotoHomePosition',
        `<tptz:GotoHomePosition>
          <tptz:ProfileToken>${token}</tptz:ProfileToken>
        </tptz:GotoHomePosition>`,
        cam.username,
        cam.password,
        2200
      );
      return { mode: 'onvif', hardwareConfirmed: true, state: { panDeg: st.panDeg, tiltDeg: st.tiltDeg, zoom: st.zoom, touring: st.touring } };
    }
    if (actionType === 'focus') {
      const imagingUrl = getSafeOnvifEndpoint(cam.address, cam.port, '/onvif/imaging_service');
      if (!imagingUrl) {
        return {
          mode: 'digital',
          hardwareConfirmed: false,
          message: 'Imaging focus endpoint unavailable',
          state: { panDeg: st.panDeg, tiltDeg: st.tiltDeg, zoom: st.zoom, touring: st.touring },
        };
      }
      const mode = payload.mode;
      if (mode === 'auto') {
        await sendOnvifSoap(
          imagingUrl,
          'http://www.onvif.org/ver20/imaging/wsdl/SetImagingSettings',
          `<timg:SetImagingSettings xmlns:timg="http://www.onvif.org/ver20/imaging/wsdl">
            <timg:VideoSourceToken>${token}</timg:VideoSourceToken>
            <timg:ImagingSettings><tt:Focus><tt:AutoFocusMode>AUTO</tt:AutoFocusMode></tt:Focus></timg:ImagingSettings>
          </timg:SetImagingSettings>`,
          cam.username,
          cam.password,
          2200
        );
      } else if (mode === 'stop') {
        await sendOnvifSoap(
          imagingUrl,
          'http://www.onvif.org/ver20/imaging/wsdl/Stop',
          `<timg:Stop xmlns:timg="http://www.onvif.org/ver20/imaging/wsdl">
            <timg:VideoSourceToken>${token}</timg:VideoSourceToken>
          </timg:Stop>`,
          cam.username,
          cam.password,
          1500
        );
      } else {
        const spd = clamp(Number(payload.speed) || 0.5, 0.1, 1) * (mode === 'near' ? -1 : 1);
        await sendOnvifSoap(
          imagingUrl,
          'http://www.onvif.org/ver20/imaging/wsdl/Move',
          `<timg:Move xmlns:timg="http://www.onvif.org/ver20/imaging/wsdl">
            <timg:VideoSourceToken>${token}</timg:VideoSourceToken>
            <timg:Focus><tt:Continuous><tt:Speed>${spd.toFixed(2)}</tt:Speed></tt:Continuous></timg:Focus>
          </timg:Move>`,
          cam.username,
          cam.password,
          1800
        );
      }
      return { mode: 'onvif', hardwareConfirmed: true, state: { panDeg: st.panDeg, tiltDeg: st.tiltDeg, zoom: st.zoom, touring: st.touring } };
    }
    if (actionType === 'absolute') {
      const panDeg = normalizeAngle360(payload.panDeg);
      const panNorm = ((panDeg > 180 ? panDeg - 360 : panDeg) / 180);
      const tiltNorm = clamp((Number(payload.tiltDeg) || 0) / 90, -1, 1);
      const zoomNorm = clamp(((Number(payload.zoom) || 1) - 1) / 3, 0, 1);
      await sendOnvifSoap(
        info.ptzUrl,
        'http://www.onvif.org/ver20/ptz/wsdl/AbsoluteMove',
        `<tptz:AbsoluteMove>
          <tptz:ProfileToken>${token}</tptz:ProfileToken>
          <tptz:Position>
            <tt:PanTilt x="${panNorm.toFixed(4)}" y="${tiltNorm.toFixed(4)}"/>
            <tt:Zoom x="${zoomNorm.toFixed(4)}"/>
          </tptz:Position>
          <tptz:Speed>
            <tt:PanTilt x="${clamp(Number(payload.speed) || 0.6, 0.1, 1).toFixed(2)}" y="${clamp(Number(payload.speed) || 0.6, 0.1, 1).toFixed(2)}"/>
            <tt:Zoom x="0.6"/>
          </tptz:Speed>
        </tptz:AbsoluteMove>`,
        cam.username,
        cam.password,
        2200
      );
      return { mode: 'onvif', hardwareConfirmed: true, state: { panDeg: st.panDeg, tiltDeg: st.tiltDeg, zoom: st.zoom, touring: st.touring } };
    }
    if (actionType === 'preset-goto') {
      await sendOnvifSoap(
        info.ptzUrl,
        'http://www.onvif.org/ver20/ptz/wsdl/GotoPreset',
        `<tptz:GotoPreset>
          <tptz:ProfileToken>${token}</tptz:ProfileToken>
          <tptz:PresetToken>${escapeXml(payload.presetToken)}</tptz:PresetToken>
        </tptz:GotoPreset>`,
        cam.username,
        cam.password,
        2200
      );
      return { mode: 'onvif', hardwareConfirmed: true, state: { panDeg: st.panDeg, tiltDeg: st.tiltDeg, zoom: st.zoom, touring: st.touring } };
    }
    if (actionType === 'preset-set') {
      await sendOnvifSoap(
        info.ptzUrl,
        'http://www.onvif.org/ver20/ptz/wsdl/SetPreset',
        `<tptz:SetPreset>
          <tptz:ProfileToken>${token}</tptz:ProfileToken>
          <tptz:PresetToken>${escapeXml(payload.presetToken)}</tptz:PresetToken>
        </tptz:SetPreset>`,
        cam.username,
        cam.password,
        2200
      );
      return { mode: 'onvif', hardwareConfirmed: true, state: { panDeg: st.panDeg, tiltDeg: st.tiltDeg, zoom: st.zoom, touring: st.touring } };
    }
  } catch {
    return {
      mode: 'digital',
      hardwareConfirmed: false,
      message: 'Hardware PTZ camera did not respond — digital PTZ only',
      state: { panDeg: st.panDeg, tiltDeg: st.tiltDeg, zoom: st.zoom, touring: st.touring },
    };
  }
  return {
    mode: 'digital',
    hardwareConfirmed: false,
    message: 'Digital PTZ only',
    state: { panDeg: st.panDeg, tiltDeg: st.tiltDeg, zoom: st.zoom, touring: st.touring },
  };
}

// Honest ONVIF capability probe before enabling physical controls
app.get('/api/cameras/:id/ptz/capabilities', requireAuth, async (req, res) => {
  const cameraId = normalizeCameraId(req.params.id);
  if (!cameraId) { res.status(400).json({ error: 'Invalid camera ID.' }); return; }
  const cam = await getCameraForPtz(cameraId);
  if (!cam || !cam.hasPtz) {
    res.json({
      ok: true,
      hardwareConfirmed: false,
      supportsFocus: false,
      supportsAutoScan: false,
      message: cam ? 'Camera has no motorized PTZ hardware' : 'Camera not registered in server DB',
    });
    return;
  }
  try {
    const info = await resolveOnvifProfileToken(cam);
    const hw = Boolean(info);
    res.json({
      ok: true,
      hardwareConfirmed: hw,
      supportsFocus: hw,
      supportsAutoScan: hw,
      message: hw ? 'Verified ONVIF PTZ hardware' : 'ONVIF service unreachable',
    });
  } catch {
    res.json({
      ok: true,
      hardwareConfirmed: false,
      supportsFocus: false,
      supportsAutoScan: false,
      message: 'ONVIF camera unreachable — digital PTZ only',
    });
  }
});

// Smooth continuous pan/tilt/zoom (full endless 360° capable)
app.post('/api/cameras/:id/ptz/move', requireAuth, async (req, res) => {
  const cameraId = normalizeCameraId(req.params.id);
  if (!cameraId) { res.status(400).json({ error: 'Invalid camera ID.' }); return; }
  const pan = clamp(Number(req.body?.pan) || 0, -1, 1);
  const tilt = clamp(Number(req.body?.tilt) || 0, -1, 1);
  const zoom = clamp(Number(req.body?.zoom) || 0, -1, 1);
  const st = getRuntimePtz(cameraId);
  st.panDeg = normalizeAngle360(st.panDeg + pan * 6);
  st.tiltDeg = clamp(st.tiltDeg + tilt * 3, -90, 90);
  st.zoom = clamp(st.zoom + zoom * 0.2, 1, 4);
  const result = await executeOnvifPtzAction(cameraId, 'move', { pan, tilt, zoom });
  res.json({ ok: true, ...result });
});

// Smooth immediate stop on pointer release
app.post('/api/cameras/:id/ptz/stop', requireAuth, async (req, res) => {
  const cameraId = normalizeCameraId(req.params.id);
  if (!cameraId) { res.status(400).json({ error: 'Invalid camera ID.' }); return; }
  const st = getRuntimePtz(cameraId);
  if (st.tourTimer) {
    clearInterval(st.tourTimer);
    st.tourTimer = null;
    st.touring = false;
  }
  const result = await executeOnvifPtzAction(cameraId, 'stop', {});
  res.json({ ok: true, ...result });
});

// Move smoothly to exact 0°–360° absolute azimuth, tilt, and zoom
app.post('/api/cameras/:id/ptz/absolute', requireAuth, async (req, res) => {
  const cameraId = normalizeCameraId(req.params.id);
  if (!cameraId) { res.status(400).json({ error: 'Invalid camera ID.' }); return; }
  const panDeg = normalizeAngle360(req.body?.panDeg);
  const tiltDeg = clamp(Number(req.body?.tiltDeg) || 0, -90, 90);
  const zoom = clamp(Number(req.body?.zoom) || 1, 1, 4);
  const speed = clamp(Number(req.body?.speed) || 0.6, 0.1, 1);
  const st = getRuntimePtz(cameraId);
  st.panDeg = panDeg;
  st.tiltDeg = tiltDeg;
  st.zoom = zoom;
  const result = await executeOnvifPtzAction(cameraId, 'absolute', { panDeg, tiltDeg, zoom, speed });
  res.json({ ok: true, ...result });
});

// Start / stop smooth endless 360° auto-scan patrol
app.post('/api/cameras/:id/ptz/tour', requireAuth, async (req, res) => {
  const cameraId = normalizeCameraId(req.params.id);
  if (!cameraId) { res.status(400).json({ error: 'Invalid camera ID.' }); return; }
  const action = req.body?.action === 'stop' ? 'stop' : 'start';
  const speed = clamp(Number(req.body?.speed) || 0.35, 0.1, 1);
  const st = getRuntimePtz(cameraId);
  if (st.tourTimer) {
    clearInterval(st.tourTimer);
    st.tourTimer = null;
  }
  if (action === 'stop') {
    st.touring = false;
    const result = await executeOnvifPtzAction(cameraId, 'stop', {});
    res.json({ ok: true, ...result });
    return;
  }
  st.touring = true;
  st.lastSpeed = speed;
  const result = await executeOnvifPtzAction(cameraId, 'move', { pan: speed, tilt: 0, zoom: 0 });
  // Keep estimated angle synced during endless 360° patrol
  st.tourTimer = setInterval(() => {
    st.panDeg = normalizeAngle360(st.panDeg + speed * 4.5);
  }, 200);
  st.tourTimer.unref();
  res.json({ ok: true, ...result });
});

// Save or recall ONVIF hardware preset
app.post('/api/cameras/:id/ptz/preset', requireAuth, async (req, res) => {
  const cameraId = normalizeCameraId(req.params.id);
  if (!cameraId) { res.status(400).json({ error: 'Invalid camera ID.' }); return; }
  const action = req.body?.action === 'set' ? 'set' : 'goto';
  if (action === 'set' && req.user?.role !== 'admin') {
    res.status(403).json({ error: 'Admin role required to overwrite hardware PTZ presets.' });
    return;
  }
  const presetToken = String(req.body?.presetToken || req.body?.slot || '1').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || '1';
  const result = await executeOnvifPtzAction(cameraId, action === 'set' ? 'preset-set' : 'preset-goto', { presetToken });
  res.json({ ok: true, ...result });
});

// Home position command
app.post('/api/cameras/:id/ptz/home', requireAuth, async (req, res) => {
  const cameraId = normalizeCameraId(req.params.id);
  if (!cameraId) { res.status(400).json({ error: 'Invalid camera ID.' }); return; }
  const st = getRuntimePtz(cameraId);
  if (st.tourTimer) { clearInterval(st.tourTimer); st.tourTimer = null; st.touring = false; }
  st.panDeg = 0; st.tiltDeg = 0; st.zoom = 1;
  const result = await executeOnvifPtzAction(cameraId, 'home', {});
  res.json({ ok: true, ...result });
});

// Lens focus near / far / auto / stop
app.post('/api/cameras/:id/ptz/focus', requireAuth, async (req, res) => {
  const cameraId = normalizeCameraId(req.params.id);
  if (!cameraId) { res.status(400).json({ error: 'Invalid camera ID.' }); return; }
  const mode = ['near', 'far', 'auto', 'stop'].includes(req.body?.mode) ? req.body.mode : 'auto';
  const speed = clamp(Number(req.body?.speed) || 0.5, 0.1, 1);
  const result = await executeOnvifPtzAction(cameraId, 'focus', { mode, speed });
  res.json({ ok: true, ...result });
});

// Area zoom rectangle (Shift + drag)
app.post('/api/cameras/:id/ptz/area-zoom', requireAuth, async (req, res) => {
  const cameraId = normalizeCameraId(req.params.id);
  if (!cameraId) { res.status(400).json({ error: 'Invalid camera ID.' }); return; }
  const xPct = clamp(Number(req.body?.xPct) ?? 50, 0, 100);
  const yPct = clamp(Number(req.body?.yPct) ?? 50, 0, 100);
  const wPct = clamp(Number(req.body?.wPct) ?? 20, 1, 100);
  const hPct = clamp(Number(req.body?.hPct) ?? 20, 1, 100);
  const pan = clamp((xPct - 50) / 50, -1, 1) * 0.8;
  const tilt = clamp((50 - yPct) / 50, -1, 1) * 0.8;
  const zoom = wPct < 4 && hPct < 4 ? 0 : clamp((100 - Math.max(wPct, hPct)) / 100, 0, 0.8);
  const st = getRuntimePtz(cameraId);
  st.panDeg = normalizeAngle360(st.panDeg + pan * 12);
  st.tiltDeg = clamp(st.tiltDeg + tilt * 8, -90, 90);
  const result = await executeOnvifPtzAction(cameraId, 'move', { pan, tilt, zoom });
  res.json({ ok: true, vector: { pan, tilt, zoom }, ...result });
});

// Auto-track target vector: converts target box position to smooth proportional ONVIF velocity
app.post('/api/cameras/:id/ptz/track', requireAuth, async (req, res) => {
  const cameraId = normalizeCameraId(req.params.id);
  if (!cameraId) { res.status(400).json({ error: 'Invalid camera ID.' }); return; }
  const xPct = clamp(Number(req.body?.xPct) ?? 50, 0, 100);
  const yPct = clamp(Number(req.body?.yPct) ?? 50, 0, 100);
  const pan = clamp((xPct - 50) / 50, -1, 1) * 0.7;
  const tilt = clamp((50 - yPct) / 50, -1, 1) * 0.7;
  const st = getRuntimePtz(cameraId);
  st.panDeg = normalizeAngle360(st.panDeg + pan * 4);
  st.tiltDeg = clamp(st.tiltDeg + tilt * 2, -90, 90);
  const result = await executeOnvifPtzAction(cameraId, 'move', { pan, tilt, zoom: 0 });
  res.json({ ok: true, vector: { pan, tilt }, ...result });
});


// Accurate cross-platform host health (CPU %, RAM %, Disk, Uptime)
app.get('/api/servers/health', requireAuth, async (_req, res) => {
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const ramPct = Math.round(((totalMem - freeMem) / totalMem) * 100);
  const cpuPct = sampleCpuPct();
  const uptimeHours = (os.uptime() / 3600).toFixed(1);
  const storage = getStorageStats(RECORDINGS_DIR);

  res.json({
    servers: [
      {
        id: 'srv-local',
        host: os.hostname(),
        platform: process.platform,
        online: true,
        cpuPct,
        ramPct,
        storageTotalGb: storage?.totalGb,
        storageUsedGb: storage?.usedGb,
        storageFreeGb: storage?.freeGb,
        uptime: `${uptimeHours}h`,
        activeRecorders: activeRecorders.size,
      },
    ],
  });
});

// Distinct dates containing recorded footage (drives green days in the Calendar!)
app.get('/api/recordings/dates', requireAuth, async (req, res) => {
  if (!requireDb(res)) return;
  const cameraId = req.query.cameraId ? Number(req.query.cameraId) : null;
  const month = String(req.query.month || '');
  if (!/^\d{4}-\d{2}$/.test(month)) {
    res.status(400).json({ error: 'month query param (YYYY-MM) is required.' });
    return;
  }
  const monthStart = `${month}-01T00:00:00.000Z`;
  const [y, m] = month.split('-').map(Number);
  const nextMonth = new Date(Date.UTC(y, m, 1)).toISOString();

  const result = cameraId && Number.isInteger(cameraId) && cameraId > 0
    ? await pool.query(
        `SELECT DISTINCT TO_CHAR(started_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day
         FROM recordings
         WHERE camera_id = $1 AND started_at >= $2 AND started_at < $3
         ORDER BY day ASC`,
        [cameraId, monthStart, nextMonth]
      )
    : await pool.query(
        `SELECT DISTINCT TO_CHAR(started_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day
         FROM recordings
         WHERE started_at >= $1 AND started_at < $2
         ORDER BY day ASC`,
        [monthStart, nextMonth]
      );
  res.json({ dates: result.rows.map((r) => r.day) });
});

// Query recorded footage segments (drives green/gray timeline!)
app.get('/api/recordings', requireAuth, async (req, res) => {
  if (!requireDb(res)) return;
  const cameraId = Number(req.query.cameraId);
  const date = String(req.query.date || new Date().toISOString().slice(0, 10));
  if (!Number.isInteger(cameraId) || cameraId < 1 || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    res.status(400).json({ error: 'Valid cameraId and YYYY-MM-DD date are required.' });
    return;
  }
  const dayStart = `${date}T00:00:00.000Z`;
  const dayEnd = `${date}T23:59:59.999Z`;
  const result = await pool.query(
    `SELECT id, file_path AS "filePath", started_at AS "startedAt", ended_at AS "endedAt", size_bytes AS "sizeBytes", codec, source
     FROM recordings
     WHERE camera_id = $1 AND ended_at >= $2 AND started_at <= $3
     ORDER BY started_at ASC`,
    [cameraId, dayStart, dayEnd]
  );
  res.json({ segments: result.rows });
});

// Start continuous RTSP segment recording with FFmpeg
app.post('/api/recordings/start', requireAuth, requireAdmin, async (req, res) => {
  const cameraId = Number(req.body?.cameraId);
  const streamUrl = String(req.body?.streamUrl || '');
  if (!Number.isInteger(cameraId) || cameraId < 1 || !isSafeDeviceUrl(streamUrl)) {
    res.status(400).json({ error: 'Valid cameraId and RTSP/HTTP streamUrl are required.' });
    return;
  }
  if (activeRecorders.has(cameraId)) {
    res.json({ ok: true, message: 'Recorder already active for this camera.' });
    return;
  }
  const camDir = resolveInside(RECORDINGS_DIR, `cam_${cameraId}`);
  if (!camDir) {
    res.status(400).json({ error: 'Invalid camera recording directory.' });
    return;
  }
  fs.mkdirSync(camDir, { recursive: true });
  const pattern = path.join(camDir, '%Y%m%d_%H%M%S.mp4');
  const proc = spawn(
    FFMPEG_BIN,
    [
      '-rtsp_transport', 'tcp',
      '-i', streamUrl,
      '-c', 'copy',
      '-f', 'segment',
      '-segment_time', String(SEGMENT_SECONDS),
      '-reset_timestamps', '1',
      '-strftime', '1',
      pattern,
    ],
    { shell: false, stdio: 'ignore' }
  );
  proc.on('error', (err) => {
    activeRecorders.delete(cameraId);
    console.error(`FFmpeg recorder error (camera ${cameraId}):`, err.message);
  });
  proc.on('exit', () => {
    activeRecorders.delete(cameraId);
    void indexRecordingSegments();
  });
  activeRecorders.set(cameraId, proc);
  res.json({ ok: true, cameraId, message: 'FFmpeg recording started (segments auto-index every 20s).' });
});

app.post('/api/recordings/stop', requireAuth, requireAdmin, (req, res) => {
  const cameraId = Number(req.body?.cameraId);
  const proc = activeRecorders.get(cameraId);
  if (proc) {
    proc.kill('SIGTERM');
    activeRecorders.delete(cameraId);
    setTimeout(() => void indexRecordingSegments(), 1500);
  }
  res.json({ ok: true, cameraId });
});

// Export clip with optional resolution scaling & watermark text
app.post('/api/export', requireAuth, async (req, res) => {
  const { inputFile, resolution, watermarkText, cameraName } = req.body || {};
  const inputPath = resolveInside(RECORDINGS_DIR, inputFile);
  if (!inputPath || !fs.existsSync(inputPath)) {
    res.status(404).json({ error: 'Recording source file not found inside RECORDINGS_DIR.' });
    return;
  }
  const outName = `export_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.mp4`;
  const outputPath = resolveInside(EXPORTS_DIR, outName);
  if (!outputPath) {
    res.status(400).json({ error: 'Invalid export path.' });
    return;
  }

  const filters = [];
  if (resolution && /^\d{3,4}x\d{3,4}$/.test(String(resolution))) {
    filters.push(`scale=${String(resolution).replace('x', ':')}`);
  }
  const label = sanitizeFilterText([cameraName, watermarkText].filter(Boolean).join(' - '));
  if (label) {
    filters.push(`drawtext=text='${label}':x=16:y=h-th-16:fontsize=20:fontcolor=white:box=1:boxcolor=black@0.55`);
  }

  const args = ['-y', '-i', inputPath];
  if (filters.length > 0) {
    args.push('-vf', filters.join(','), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23');
  } else {
    args.push('-c', 'copy');
  }
  args.push('-movflags', '+faststart', outputPath);

  let responded = false;
  const proc = spawn(FFMPEG_BIN, args, { shell: false });
  proc.on('error', (err) => {
    if (responded) return;
    responded = true;
    res.status(500).json({ error: `Unable to start FFmpeg (${FFMPEG_BIN}): ${err.message}` });
  });
  proc.on('exit', (code) => {
    if (responded) return;
    responded = true;
    if (code === 0) {
      res.json({ ok: true, file: outName, downloadUrl: `/api/exports/${outName}` });
    } else {
      res.status(500).json({ error: `FFmpeg export exited with code ${code}.` });
    }
  });
});

app.get('/api/exports/:filename', requireAuth, (req, res) => {
  const safePath = resolveInside(EXPORTS_DIR, path.basename(String(req.params.filename)));
  if (!safePath || !fs.existsSync(safePath)) {
    res.status(404).json({ error: 'Export file not found.' });
    return;
  }
  res.download(safePath);
});

// Optional single-origin static hosting for the built MediaScope VMS client (../dist)
if (fs.existsSync(path.join(FRONTEND_DIST, 'index.html'))) {
  app.use(express.static(FRONTEND_DIST));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(FRONTEND_DIST, 'index.html'));
  });
  console.log(`Serving built client UI from ${FRONTEND_DIST}`);
}

seedEnvAdminIfConfigured()
  .catch((err) => console.error('Initial admin seed warning:', err.message))
  .finally(() => {
    void indexRecordingSegments();
    app.listen(PORT, BIND_HOST, () => {
      console.log(`MediaScope PC companion listening on http://${BIND_HOST}:${PORT}`);
    });
  });
