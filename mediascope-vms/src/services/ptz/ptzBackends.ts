import type {
  CameraItem,
  PtzBackendType,
  PtzCapabilities,
  PtzCommandResult,
  PtzState,
  ServerConfig,
} from '../../types/vms';

const NATIVE_PTZ_BRANDS = new Set([
  'Hikvision',
  'Dahua',
  'Axis',
  'Bosch',
  'Hanwha Wisenet',
  'Uniview',
  'Reolink',
]);

export interface PtzMoveCommand {
  pan: number; // -1..1 (right positive)
  tilt: number; // -1..1 (up positive)
  zoom: number; // -1..1 (in positive)
}

export interface PtzAreaZoomCommand {
  xPct: number; // center 0..100
  yPct: number; // center 0..100
  wPct: number; // box width 0..100
  hPct: number; // box height 0..100
}

export interface PtzBackendAdapter {
  type: PtzBackendType;
  capabilities: PtzCapabilities;
  probeCapabilities: () => Promise<PtzCapabilities>;
  move: (cmd: PtzMoveCommand) => Promise<PtzCommandResult>;
  stop: () => Promise<PtzCommandResult>;
  home: () => Promise<PtzCommandResult>;
  areaZoom: (cmd: PtzAreaZoomCommand) => Promise<PtzCommandResult>;
  focus: (action: 'near' | 'far' | 'auto' | 'stop', speed?: number) => Promise<PtzCommandResult>;
  autoScan: (action: 'start' | 'stop', speed?: number) => Promise<PtzCommandResult>;
  gotoPreset: (presetToken: string) => Promise<PtzCommandResult>;
  savePreset: (presetToken: string) => Promise<PtzCommandResult>;
  absolute: (panDeg: number, tiltDeg: number, zoom: number, speed?: number) => Promise<PtzCommandResult>;
}

/**
 * Computes honest PTZ capabilities before showing active controls.
 * Physical PTZ is ONLY enabled when the device supports PTZ, is online,
 * and a live companion server is connected.
 */
export function detectPtzCapabilities(
  camera: CameraItem | null,
  serverConfig?: ServerConfig
): PtzCapabilities {
  if (!camera || !camera.online) {
    return {
      backend: 'digital',
      label: 'Unavailable',
      supportsPhysical: false,
      supportsPanTilt: false,
      supportsZoom: false,
      supportsContinuousMove: false,
      supportsAbsoluteMove: false,
      supportsAreaZoom: false,
      supportsPresets: false,
      supportsTours: false,
      supportsFocus: false,
      supportsHome: false,
      supportsAutoScan: false,
      reason: camera ? 'Camera is offline' : 'No camera selected',
    };
  }

  const serverReady = Boolean(serverConfig?.connected && serverConfig.apiBaseUrl);

  if (camera.hasPtz && serverReady && camera.protocol === 'ONVIF') {
    return {
      backend: 'onvif',
      label: 'ONVIF PTZ',
      supportsPhysical: true,
      supportsPanTilt: true,
      supportsZoom: true,
      supportsContinuousMove: true,
      supportsAbsoluteMove: true,
      supportsAreaZoom: true,
      supportsPresets: true,
      supportsTours: true,
      supportsFocus: true,
      supportsHome: true,
      supportsAutoScan: true,
      reason: 'Connected to physical ONVIF PTZ service',
    };
  }

  if (camera.hasPtz && serverReady && NATIVE_PTZ_BRANDS.has(camera.brand)) {
    return {
      backend: 'native',
      label: `${camera.brand} PTZ`,
      supportsPhysical: true,
      supportsPanTilt: true,
      supportsZoom: true,
      supportsContinuousMove: true,
      supportsAbsoluteMove: true,
      supportsAreaZoom: true,
      supportsPresets: true,
      supportsTours: true,
      supportsFocus: true,
      supportsHome: true,
      supportsAutoScan: true,
      reason: `Connected via ${camera.brand} native PTZ adapter`,
    };
  }

  // Software digital PTZ for local videos, non-PTZ streams, or disconnected server
  const reason = !camera.hasPtz
    ? 'Digital PTZ only (camera has no motorized PTZ hardware)'
    : 'Digital PTZ only (connect PC server for physical hardware control)';

  return {
    backend: 'digital',
    label: 'Digital PTZ',
    supportsPhysical: false,
    supportsPanTilt: true,
    supportsZoom: true,
    supportsContinuousMove: true,
    supportsAbsoluteMove: false,
    supportsAreaZoom: true,
    supportsPresets: true,
    supportsTours: true,
    supportsFocus: false,
    supportsHome: true,
    supportsAutoScan: false,
    reason,
  };
}

async function callServerPtz(
  serverConfig: ServerConfig,
  cameraId: number,
  path: string,
  method: 'GET' | 'POST',
  body?: Record<string, unknown>
): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  const base = serverConfig.apiBaseUrl.replace(/\/+$/, '');
  const res = await fetch(`${base}/cameras/${cameraId}/ptz/${path}`, {
    method,
    headers: {
      ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {}),
      ...(serverConfig.authToken ? { Authorization: `Bearer ${serverConfig.authToken}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(3000),
  });
  let data: Record<string, unknown> = {};
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    data = {};
  }
  return { ok: res.ok, status: res.status, data };
}

/**
 * 1) Physical ONVIF PTZ Backend
 * Never simulates hardware success: returns hardwareConfirmed: false if camera didn't confirm SOAP 2xx.
 */
function createOnvifPtzBackend(
  camera: CameraItem,
  serverConfig: ServerConfig,
  capabilities: PtzCapabilities
): PtzBackendAdapter {
  const wrap = async (
    path: string,
    body: Record<string, unknown>,
    successMsg: string
  ): Promise<PtzCommandResult> => {
    try {
      const { ok, data } = await callServerPtz(serverConfig, camera.id, path, 'POST', body);
      const confirmed = ok && Boolean(data.hardwareConfirmed);
      return {
        ok: confirmed,
        backend: 'onvif',
        hardwareConfirmed: confirmed,
        message: confirmed
          ? successMsg
          : String(data.message || 'ONVIF device did not confirm command — digital view only'),
        state: data.state as PtzCommandResult['state'],
      };
    } catch {
      return {
        ok: false,
        backend: 'onvif',
        hardwareConfirmed: false,
        message: 'Server unreachable — physical PTZ command not confirmed',
      };
    }
  };

  return {
    type: 'onvif',
    capabilities,
    async probeCapabilities() {
      try {
        const { ok, data } = await callServerPtz(serverConfig, camera.id, 'capabilities', 'GET');
        if (!ok) {
          return {
            ...capabilities,
            supportsPhysical: false,
            supportsFocus: false,
            supportsAutoScan: false,
            reason: 'ONVIF probe failed — digital PTZ available',
          };
        }
        const hw = Boolean(data.hardwareConfirmed);
        return {
          ...capabilities,
          supportsPhysical: hw,
          supportsFocus: hw && Boolean(data.supportsFocus),
          supportsAutoScan: hw && Boolean(data.supportsAutoScan),
          reason: hw
            ? 'Verified physical ONVIF PTZ hardware'
            : String(data.message || 'Hardware unreachable — digital PTZ only'),
        };
      } catch {
        return {
          ...capabilities,
          supportsPhysical: false,
          supportsFocus: false,
          supportsAutoScan: false,
          reason: 'Server unreachable — digital PTZ only',
        };
      }
    },
    move: (cmd) => wrap('move', { pan: cmd.pan, tilt: cmd.tilt, zoom: cmd.zoom }, 'ONVIF moving'),
    stop: () => wrap('stop', {}, 'ONVIF stopped'),
    home: () => wrap('home', {}, 'Moving to ONVIF Home'),
    areaZoom: (cmd) => wrap('area-zoom', { ...cmd }, 'ONVIF area zoom sent'),
    focus: (action, speed = 0.5) =>
      wrap('focus', { mode: action, speed }, action === 'auto' ? 'ONVIF autofocus triggered' : `ONVIF focus ${action}`),
    autoScan: (action, speed = 0.35) =>
      wrap('tour', { action, speed }, action === 'start' ? 'ONVIF auto-scan running' : 'ONVIF auto-scan stopped'),
    gotoPreset: (presetToken) => wrap('preset', { action: 'goto', presetToken }, `Recalled ONVIF preset ${presetToken}`),
    savePreset: (presetToken) => wrap('preset', { action: 'set', presetToken }, `Saved ONVIF preset ${presetToken}`),
    absolute: (panDeg, tiltDeg, zoom, speed = 0.6) =>
      wrap('absolute', { panDeg, tiltDeg, zoom, speed }, `Moved to ${Math.round(panDeg)}°`),
  };
}

/**
 * 2) Native Vendor PTZ Backend (Hikvision / Dahua / Axis / Bosch / Hanwha / Uniview / Reolink)
 * Reports hardwareConfirmed strictly from server response — never fakes physical motion.
 */
function createNativePtzBackend(
  camera: CameraItem,
  serverConfig: ServerConfig,
  capabilities: PtzCapabilities
): PtzBackendAdapter {
  const onvifFallback = createOnvifPtzBackend(camera, serverConfig, capabilities);
  return {
    ...onvifFallback,
    type: 'native',
    capabilities,
    async move(cmd) {
      const res = await onvifFallback.move(cmd);
      return {
        ...res,
        backend: 'native',
        message: res.hardwareConfirmed
          ? `${camera.brand} PTZ moving`
          : `${camera.brand} adapter did not confirm — digital view only`,
      };
    },
  };
}

/**
 * 3) Software Digital PTZ Backend (non-PTZ cameras, local videos, offline preview)
 * Always honest: hardwareConfirmed is always false.
 */
function createDigitalPtzBackend(
  _camera: CameraItem | null,
  capabilities: PtzCapabilities
): PtzBackendAdapter {
  const digitalResult = (message: string): Promise<PtzCommandResult> =>
    Promise.resolve({
      ok: true,
      backend: 'digital',
      hardwareConfirmed: false,
      message,
    });

  return {
    type: 'digital',
    capabilities,
    probeCapabilities: async () => capabilities,
    move: () => digitalResult('Digital pan/tilt'),
    stop: () => digitalResult('Digital view stopped'),
    home: () => digitalResult('Digital view reset to 1.0×'),
    areaZoom: () => digitalResult('Digital area zoom applied'),
    focus: () =>
      Promise.resolve({
        ok: false,
        backend: 'digital',
        hardwareConfirmed: false,
        message: 'Focus requires a physical PTZ camera',
      }),
    autoScan: () =>
      Promise.resolve({
        ok: false,
        backend: 'digital',
        hardwareConfirmed: false,
        message: 'Auto-scan requires a physical PTZ camera',
      }),
    gotoPreset: (token) => digitalResult(`Digital preset ${token} recalled`),
    savePreset: (token) => digitalResult(`Digital preset ${token} saved`),
    absolute: () =>
      Promise.resolve({
        ok: false,
        backend: 'digital',
        hardwareConfirmed: false,
        message: 'Absolute hardware angles require physical PTZ',
      }),
  };
}

export function createPtzController(
  camera: CameraItem | null,
  serverConfig?: ServerConfig
): PtzBackendAdapter {
  const caps = detectPtzCapabilities(camera, serverConfig);
  if (camera && serverConfig?.connected && serverConfig.apiBaseUrl) {
    if (caps.backend === 'onvif') return createOnvifPtzBackend(camera, serverConfig, caps);
    if (caps.backend === 'native') return createNativePtzBackend(camera, serverConfig, caps);
  }
  return createDigitalPtzBackend(camera, caps);
}

/** Utility: compute next digital PtzState from an area-zoom drag rectangle */
export function computeAreaZoomState(
  current: PtzState,
  xPct: number,
  yPct: number,
  wPct: number,
  hPct: number
): PtzState {
  // Small click (<3%): recenter smoothly at current or slight zoom
  const isPointClick = wPct < 3 && hPct < 3;
  const nextZoom = isPointClick
    ? Math.max(1.5, current.zoom)
    : Math.max(1, Math.min(6, Number((current.zoom * Math.min(100 / Math.max(10, wPct), 100 / Math.max(10, hPct))).toFixed(2))));

  const limit = (nextZoom - 1) * 48;
  // Convert clicked/box center relative to current viewport into pan delta
  const offsetX = ((50 - xPct) / 100) * 100 * (nextZoom / Math.max(1, current.zoom));
  const offsetY = ((50 - yPct) / 100) * 100 * (nextZoom / Math.max(1, current.zoom));
  const panX = Math.max(-limit, Math.min(limit, current.panX + offsetX * 0.85));
  const panY = Math.max(-limit, Math.min(limit, current.panY + offsetY * 0.85));

  return {
    ...current,
    zoom: nextZoom,
    panX,
    panY,
  };
}
