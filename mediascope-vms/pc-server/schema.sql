-- MediaScope VMS PostgreSQL Schema
-- Run once against your local PC database: psql "$DATABASE_URL" -f schema.sql

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  email TEXT,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'operator', 'viewer')),
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  allow_digest_auth BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS servers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  host TEXT NOT NULL,
  port INTEGER NOT NULL DEFAULT 7001,
  max_channels INTEGER NOT NULL DEFAULT 64,
  brand TEXT NOT NULL DEFAULT 'ONVIF Generic',
  online BOOLEAN NOT NULL DEFAULT TRUE,
  recording_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  storage_total_gb INTEGER,
  storage_used_gb INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cameras (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  camera_group TEXT NOT NULL DEFAULT 'General',
  server_id TEXT REFERENCES servers(id) ON DELETE SET NULL,
  device_type TEXT NOT NULL DEFAULT 'IP Camera',
  online BOOLEAN NOT NULL DEFAULT TRUE,
  recording BOOLEAN NOT NULL DEFAULT TRUE,
  recording_mode TEXT NOT NULL DEFAULT 'continuous',
  brand TEXT NOT NULL DEFAULT 'ONVIF Generic',
  model TEXT NOT NULL DEFAULT '',
  protocol TEXT NOT NULL DEFAULT 'RTSP',
  address TEXT NOT NULL,
  subnet_mask TEXT DEFAULT '255.255.255.0',
  gateway TEXT DEFAULT '192.168.1.1',
  port INTEGER NOT NULL DEFAULT 554,
  channel INTEGER NOT NULL DEFAULT 1,
  stream_url TEXT NOT NULL DEFAULT '',
  sub_stream_url TEXT NOT NULL DEFAULT '',
  resolution TEXT NOT NULL DEFAULT '1920x1080',
  sub_resolution TEXT NOT NULL DEFAULT '640x480',
  codec TEXT NOT NULL DEFAULT 'H.265',
  fps INTEGER NOT NULL DEFAULT 25,
  sub_fps INTEGER NOT NULL DEFAULT 12,
  has_ptz BOOLEAN NOT NULL DEFAULT FALSE,
  audio_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  rotation INTEGER NOT NULL DEFAULT 0,
  motion_sensitivity INTEGER NOT NULL DEFAULT 50,
  fisheye_dewarp BOOLEAN NOT NULL DEFAULT FALSE,
  device_username TEXT DEFAULT '',
  device_secret_enc TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS layouts (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  camera_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  saved_camera_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  owner_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  created_by_role TEXT NOT NULL DEFAULT 'operator',
  is_shared BOOLEAN NOT NULL DEFAULT FALSE,
  is_locked BOOLEAN NOT NULL DEFAULT FALSE,
  cell_spacing INTEGER NOT NULL DEFAULT 2,
  aspect_ratio TEXT NOT NULL DEFAULT 'auto',
  background_image TEXT NOT NULL DEFAULT '',
  background_opacity REAL NOT NULL DEFAULT 0.25,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS recordings (
  id BIGSERIAL PRIMARY KEY,
  camera_id INTEGER NOT NULL REFERENCES cameras(id) ON DELETE CASCADE,
  file_path TEXT NOT NULL,
  started_at TIMESTAMPTZ NOT NULL,
  ended_at TIMESTAMPTZ NOT NULL,
  size_bytes BIGINT NOT NULL DEFAULT 0,
  codec TEXT NOT NULL DEFAULT 'H.265',
  source TEXT NOT NULL DEFAULT 'local'
);

CREATE INDEX IF NOT EXISTS idx_recordings_camera_time
  ON recordings (camera_id, started_at, ended_at);

CREATE TABLE IF NOT EXISTS bookmarks (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  camera_id INTEGER REFERENCES cameras(id) ON DELETE CASCADE,
  event_date TEXT NOT NULL,
  minute_of_day INTEGER NOT NULL,
  duration_sec INTEGER NOT NULL DEFAULT 30,
  tag TEXT NOT NULL DEFAULT 'General',
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  camera_id INTEGER REFERENCES cameras(id) ON DELETE CASCADE,
  event_date TEXT NOT NULL,
  minute_of_day INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS recording_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  default_stream TEXT NOT NULL DEFAULT 'dual',
  main_resolution TEXT NOT NULL DEFAULT '1920x1080',
  main_fps INTEGER NOT NULL DEFAULT 25,
  main_bitrate_kbps INTEGER NOT NULL DEFAULT 4096,
  sub_resolution TEXT NOT NULL DEFAULT '640x480',
  sub_fps INTEGER NOT NULL DEFAULT 12,
  sub_bitrate_kbps INTEGER NOT NULL DEFAULT 512,
  codec TEXT NOT NULL DEFAULT 'H.265',
  mode TEXT NOT NULL DEFAULT 'continuous',
  retention_days INTEGER NOT NULL DEFAULT 30,
  auto_overwrite BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO recording_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
