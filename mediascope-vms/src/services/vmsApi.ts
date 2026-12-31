import type { BookmarkItem, CameraItem, ServerConfig, WorkspaceTab } from '../types/vms';

const buildHeaders = (config: ServerConfig): HeadersInit => {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (config.authToken.trim()) {
    headers.Authorization = `Bearer ${config.authToken.trim()}`;
  }
  return headers;
};

const normalizeBase = (url: string) => url.trim().replace(/\/+$/, '');

export interface ApiResult<T> {
  ok: boolean;
  data?: T;
  message: string;
}

export async function testServerConnection(config: ServerConfig): Promise<ApiResult<{ version?: string; cameras?: number }>> {
  const base = normalizeBase(config.apiBaseUrl);
  if (!base) {
    return { ok: false, message: 'Enter a valid local API URL (e.g. http://localhost:8080/api).' };
  }
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3500);
    const res = await fetch(`${base}/health`, {
      method: 'GET',
      headers: buildHeaders(config),
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (!res.ok) {
      return { ok: false, message: `Server responded with HTTP ${res.status}.` };
    }
    const data = await res.json().catch(() => ({}));
    return {
      ok: true,
      data,
      message: 'Connected to local MediaScope API server.',
    };
  } catch (err) {
    const detail =
      err instanceof DOMException && err.name === 'AbortError'
        ? 'Connection timed out after 3.5s.'
        : 'Cannot reach local server from this browser context (CORS or server offline).';
    return { ok: false, message: detail };
  }
}

export async function loginToRemoteServer(
  apiBaseUrl: string,
  username: string,
  password: string
): Promise<ApiResult<{ token: string; user?: { id: string; username: string; displayName: string; role: string } }>> {
  const base = normalizeBase(apiBaseUrl);
  if (!base) {
    return { ok: false, message: 'Enter a valid server API URL.' };
  }
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4500);
    const res = await fetch(`${base}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      return { ok: false, message: errBody.error || `Login failed (HTTP ${res.status}).` };
    }
    const data = await res.json();
    return {
      ok: true,
      data,
      message: 'Authenticated with remote MediaScope server.',
    };
  } catch (err) {
    const detail =
      err instanceof DOMException && err.name === 'AbortError'
        ? 'Server login timed out.'
        : 'Cannot reach server. Local mode remains active.';
    return { ok: false, message: detail };
  }
}

export async function fetchRemoteCameras(config: ServerConfig): Promise<ApiResult<CameraItem[]>> {
  const base = normalizeBase(config.apiBaseUrl);
  try {
    const res = await fetch(`${base}/cameras`, {
      headers: buildHeaders(config),
    });
    if (!res.ok) return { ok: false, message: `HTTP ${res.status} loading /cameras.` };
    const payload = await res.json();
    const list: CameraItem[] = Array.isArray(payload) ? payload : payload.cameras ?? [];
    return { ok: true, data: list, message: `Synced ${list.length} cameras from server.` };
  } catch {
    return { ok: false, message: 'Unable to fetch /cameras from configured server.' };
  }
}

export async function discoverOnvifDevices(
  config: ServerConfig,
  subnet?: string
): Promise<ApiResult<Partial<CameraItem>[]>> {
  const base = normalizeBase(config.apiBaseUrl);
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`${base}/discover`, {
      method: 'POST',
      headers: buildHeaders(config),
      body: JSON.stringify({ subnet: subnet || '192.168.1.0/24', includeEncoders: true, includeNvrDvr: true }),
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (!res.ok) {
      return { ok: false, message: `Discovery endpoint returned HTTP ${res.status}.` };
    }
    const payload = await res.json();
    const devices: Partial<CameraItem>[] = Array.isArray(payload) ? payload : payload.devices ?? [];
    return { ok: true, data: devices, message: `Discovered ${devices.length} online device(s).` };
  } catch {
    return {
      ok: false,
      message:
        'Local discovery bridge is not reachable. Connect your PC server (/api/discover) to scan LAN cameras, encoders, NVRs, and DVRs.',
    };
  }
}

export async function assignDeviceIp(
  config: ServerConfig,
  payload: {
    currentAddress: string;
    newIp: string;
    subnetMask: string;
    gateway: string;
    port: number;
    username: string;
    password?: string;
    brand: string;
  }
): Promise<ApiResult<null>> {
  const base = normalizeBase(config.apiBaseUrl);
  try {
    const res = await fetch(`${base}/devices/assign-ip`, {
      method: 'POST',
      headers: buildHeaders(config),
      body: JSON.stringify(payload),
    });
    if (!res.ok) return { ok: false, message: `Bridge returned HTTP ${res.status} assigning IP.` };
    return { ok: true, message: `Static IP ${payload.newIp} sent to device ${payload.currentAddress}.` };
  } catch {
    return {
      ok: false,
      message: `Cannot reach local bridge (${base}/devices/assign-ip). Run your PC backend to push static IP changes over ONVIF/LAN.`,
    };
  }
}

export async function fetchServerHealth(
  config: ServerConfig
): Promise<ApiResult<{ servers?: Array<{ id: string; cpuPct?: number; ramPct?: number; storageUsedGb?: number; uptime?: string; online?: boolean }> }>> {
  const base = normalizeBase(config.apiBaseUrl);
  try {
    const res = await fetch(`${base}/servers/health`, { headers: buildHeaders(config) });
    if (!res.ok) return { ok: false, message: `Health endpoint returned HTTP ${res.status}.` };
    const data = await res.json();
    return { ok: true, data, message: 'Server health refreshed.' };
  } catch {
    return { ok: false, message: 'Local bridge offline â€” live CPU/RAM/disk telemetry requires /api/servers/health.' };
  }
}

export function getGo2RtcStreamUrl(
  config: ServerConfig,
  camera: CameraItem,
  preferSub: boolean
): string | null {
  if (!config.connected || !config.mediaGatewayUrl.trim()) return null;
  const gateway = normalizeBase(config.mediaGatewayUrl);
  const rawSource = preferSub && camera.subStreamUrl ? camera.subStreamUrl : camera.streamUrl;
  if (!rawSource) return null;
  // Direct browser-playable HTTP/HTTPS stream (HLS/MP4/WebM/MJPEG)
  if (/^https?:\/\//i.test(rawSource)) return rawSource;
  // Route RTSP/ONVIF through go2rtc stream proxy endpoint
  // Use the registered go2rtc stream name from the RTSP path.
  let sourceKey = rawSource;
  try {
    const parsed = new URL(rawSource);
    const pathKey = parsed.pathname.split('/').filter(Boolean).pop();
    if (pathKey) sourceKey = pathKey;
  } catch {
    // Keep the original source if it is not a valid URL.
  }
  const srcKey = encodeURIComponent(sourceKey);
  if (camera.protocol === 'MJPEG') {
    return `${gateway}/api/stream.mjpeg?src=${srcKey}`;
  }
  return `${gateway}/api/stream.mp4?src=${srcKey}`;
}

export async function fetchRecordedDates(
  config: ServerConfig,
  month: string,
  cameraId?: number | null
): Promise<ApiResult<string[]>> {
  const base = normalizeBase(config.apiBaseUrl);
  try {
    const q = new URLSearchParams({ month });
    if (cameraId && cameraId > 0) q.set('cameraId', String(cameraId));
    const res = await fetch(`${base}/recordings/dates?${q.toString()}`, {
      headers: buildHeaders(config),
    });
    if (!res.ok) return { ok: false, message: `HTTP ${res.status} loading recording dates.` };
    const payload = await res.json();
    const dates: string[] = Array.isArray(payload.dates) ? payload.dates : [];
    return { ok: true, data: dates, message: `Loaded ${dates.length} recorded day(s).` };
  } catch {
    return { ok: false, message: 'Server offline â€” showing local archive dates.' };
  }
}

export interface TimelineSegment {
  startPct: number;
  widthPct: number;
}

export async function fetchRecordingSegments(
  config: ServerConfig,
  cameraId: number,
  date: string
): Promise<ApiResult<TimelineSegment[]>> {
  const base = normalizeBase(config.apiBaseUrl);
  try {
    const q = new URLSearchParams({ cameraId: String(cameraId), date });
    const res = await fetch(`${base}/recordings?${q.toString()}`, {
      headers: buildHeaders(config),
    });
    if (!res.ok) return { ok: false, message: `HTTP ${res.status} loading recordings.` };
    const payload = await res.json();
    const dayStartMs = Date.parse(`${date}T00:00:00.000Z`);
    const dayMs = 24 * 60 * 60 * 1000;
    const raw: Array<{ startedAt?: string; started_at?: string; endedAt?: string; ended_at?: string }> =
      Array.isArray(payload.segments) ? payload.segments : [];
    const segments: TimelineSegment[] = raw
      .map((s) => {
        const sMs = Date.parse(s.startedAt || s.started_at || '');
        const eMs = Date.parse(s.endedAt || s.ended_at || '');
        if (!Number.isFinite(sMs) || !Number.isFinite(eMs)) return null;
        const startPct = Math.max(0, Math.min(100, ((sMs - dayStartMs) / dayMs) * 100));
        const endPct = Math.max(startPct + 0.15, Math.min(100, ((eMs - dayStartMs) / dayMs) * 100));
        return { startPct, widthPct: endPct - startPct };
      })
      .filter((x): x is TimelineSegment => x !== null);
    return { ok: true, data: segments, message: `Loaded ${segments.length} segment(s).` };
  } catch {
    return { ok: false, message: 'Server offline â€” showing local timeline.' };
  }
}

export function exportWorkspaceBundle(payload: {
  cameras: CameraItem[];
  tabs: WorkspaceTab[];
  bookmarks: BookmarkItem[];
  serverConfig: ServerConfig;
}) {
  const blob = new Blob([JSON.stringify({ ...payload, exportedAt: new Date().toISOString() }, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `mediascope-workspace-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
export async function createRemoteCamera(
  config: ServerConfig,
  camera: Omit<CameraItem, 'id'>
): Promise<ApiResult<CameraItem>> {
  const base = normalizeBase(config.apiBaseUrl);

  try {
    const res = await fetch(`${base}/cameras`, {
      method: 'POST',
      headers: buildHeaders(config),
      body: JSON.stringify(camera),
    });

    const payload = await res.json().catch(() => ({}));

    if (!res.ok) {
      return {
        ok: false,
        message: payload.error || `Failed to save camera. HTTP ${res.status}.`,
      };
    }

    const saved = payload.camera;

    if (!saved?.id) {
      return {
        ok: false,
        message: 'Server did not return a valid camera ID.',
      };
    }

    return {
      ok: true,
      data: {
        ...camera,
        id: Number(saved.id),
      },
      message: 'Camera successfully saved.',
    };
  } catch {
    return {
      ok: false,
      message: 'Cannot connect to the VMS server to save this camera.',
    };
  }
}
