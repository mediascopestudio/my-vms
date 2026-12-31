import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { ALL_CAMERA_BRANDS, CAMERA_GROUPS } from '../data/seedData';
import type {
  CameraBrand,
  CameraItem,
  DewarpConfig,
  HotspotItem,
  Media2Mode,
  RecordingMode,
  ResolutionOption,
  StreamProtocol,
  WorkspaceTab,
} from '../types/vms';

interface CameraSettingsModalProps {
  camera: CameraItem;
  allCameras: CameraItem[];
  layouts: WorkspaceTab[];
  onSave: (id: number, patch: Partial<CameraItem>) => void;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

type CamTab = 'general' | 'recording' | 'motion' | 'dewarp' | 'hotspots' | 'advanced' | 'expert';

const RESOLUTIONS: ResolutionOption[] = [
  '3840x2160',
  '2560x1440',
  '1920x1080',
  '1280x720',
  '640x480',
];
const PROTOCOLS: StreamProtocol[] = ['ONVIF', 'RTSP', 'WebRTC', 'HLS', 'MJPEG', 'HTTP'];
const HOTSPOT_COLORS = ['#94a3b8', '#f59e0b', '#2ea8e6', '#22c55e', '#a855f7'];
const GRID_COLS = 14;
const GRID_ROWS = 10;
const DEFAULT_GRID = Array(GRID_COLS * GRID_ROWS).fill(5);

const SENS_COLOR: Record<number, string> = {
  0: 'rgba(100, 116, 139, 0.55)',
  1: 'rgba(59, 130, 246, 0.45)',
  5: 'rgba(234, 179, 8, 0.32)',
  7: 'rgba(249, 115, 22, 0.45)',
  9: 'rgba(239, 68, 68, 0.52)',
};

const DEFAULT_DEWARP: DewarpConfig = {
  enabled: false,
  type: 'fisheye',
  mount: 'ceiling',
  projection: 'equidistant',
  angle: 0,
  mode: 180,
};

export function CameraSettingsModal({
  camera,
  allCameras,
  layouts,
  onSave,
  onNotify,
  onClose,
}: CameraSettingsModalProps) {
  const [tab, setTab] = useState<CamTab>('general');
  const [draft, setDraft] = useState<CameraItem>({
    ...camera,
    audioEnabled: camera.audioEnabled ?? true,
    rotation: camera.rotation ?? 0,
    motionSensitivity: camera.motionSensitivity ?? 5,
    motionGrid: camera.motionGrid?.length === GRID_COLS * GRID_ROWS ? [...camera.motionGrid] : [...DEFAULT_GRID],
    fisheyeDewarp: camera.fisheyeDewarp ?? false,
    dewarp: camera.dewarp ?? DEFAULT_DEWARP,
    hotspotsEnabled: camera.hotspotsEnabled ?? false,
    hotspots: camera.hotspots ? [...camera.hotspots] : [],
    media2Mode: camera.media2Mode ?? 'auto',
    profileGImport: camera.profileGImport ?? false,
    logicalId: camera.logicalId ?? camera.id,
    subnetMask: camera.subnetMask ?? '255.255.255.0',
    gateway: camera.gateway ?? '192.168.1.1',
  });
  const [editingName, setEditingName] = useState(false);
  const [moreInfoOpen, setMoreInfoOpen] = useState(false);
  const [pingResult, setPingResult] = useState<string | null>(null);
  const [showCreds, setShowCreds] = useState(false);

  // Motion grid paint state
  const [brushSens, setBrushSens] = useState<number>(7);
  const [painting, setPainting] = useState(false);

  // Maintenance message
  const [maintMsg, setMaintMsg] = useState<string | null>(null);

  const commit = (closeAfter: boolean) => {
    onSave(camera.id, draft);
    if (closeAfter) onClose();
  };

  const paintCell = (idx: number) => {
    setDraft((prev) => {
      const grid = [...(prev.motionGrid ?? DEFAULT_GRID)];
      grid[idx] = brushSens;
      return { ...prev, motionGrid: grid };
    });
  };

  const addHotspot = () => {
    const firstTarget = allCameras.find((c) => c.id !== camera.id) ?? camera;
    const item: HotspotItem = {
      id: `hs-${Date.now()}`,
      targetType: 'camera',
      targetId: firstTarget.id,
      label: firstTarget.name,
      xPct: 50,
      yPct: 50,
      color: HOTSPOT_COLORS[(draft.hotspots?.length ?? 0) % HOTSPOT_COLORS.length],
      pointed: true,
    };
    setDraft((prev) => ({
      ...prev,
      hotspotsEnabled: true,
      hotspots: [...(prev.hotspots ?? []), item],
    }));
  };

  const updateHotspot = (id: string, patch: Partial<HotspotItem>) => {
    setDraft((prev) => ({
      ...prev,
      hotspots: (prev.hotspots ?? []).map((h) => (h.id === id ? { ...h, ...patch } : h)),
    }));
  };

  const tabs: Array<{ id: CamTab; label: string }> = [
    { id: 'general', label: 'General' },
    { id: 'recording', label: 'Recording' },
    { id: 'motion', label: 'Motion' },
    { id: 'dewarp', label: 'Dewarping' },
    { id: 'hotspots', label: 'Hotspots' },
    { id: 'advanced', label: 'Advanced' },
    { id: 'expert', label: 'Expert' },
  ];

  const dewarp = draft.dewarp ?? DEFAULT_DEWARP;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      onMouseUp={() => setPainting(false)}
    >
      <div
        className="flex h-[min(630px,92vh)] w-full max-w-[740px] flex-col overflow-hidden border border-[#3d4753] bg-[#222933] text-[#e4e9ef] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Title bar */}
        <div className="flex h-8 shrink-0 items-center justify-between bg-[#e6eaef] px-3 text-[12px] font-medium text-[#1b222a]">
          <span>Camera Settings - {draft.name} - MediaScope Client</span>
          <button onClick={onClose} className="hover:text-black cursor-pointer" aria-label="Close">
            <X size={15} />
          </button>
        </div>

        {/* Horizontal Tab Bar */}
        <div className="flex h-10 shrink-0 items-stretch overflow-x-auto vms-scroll border-b border-[#343e4a] bg-[#222933] px-3 gap-0.5">
          {tabs.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`relative shrink-0 px-3 text-[12px] transition-colors cursor-pointer ${
                  active ? 'text-[#42b3ec] font-medium' : 'text-[#9aa7b5] hover:text-white'
                }`}
              >
                {t.label}
                {active && <span className="absolute inset-x-2 bottom-0 h-[2px] bg-[#2ea8e6]" />}
              </button>
            );
          })}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto vms-scroll p-5 text-[12px]">
          {tab === 'general' && (
            <div className="space-y-4">
              <div>
                <div className="flex items-center gap-2">
                  {editingName ? (
                    <input
                      autoFocus
                      value={draft.name}
                      onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                      onBlur={() => setEditingName(false)}
                      onKeyDown={(e) => e.key === 'Enter' && setEditingName(false)}
                      className="bg-[#181e26] border border-[#2ea8e6] px-2 py-0.5 text-[20px] font-semibold text-white outline-none"
                    />
                  ) : (
                    <>
                      <h2 className="text-[22px] font-semibold text-white tracking-tight">
                        {draft.name}
                      </h2>
                      <button
                        onClick={() => setEditingName(true)}
                        className="text-[#9aa7b5] hover:text-white cursor-pointer"
                        title="Rename camera"
                      >
                        <Pencil size={15} />
                      </button>
                    </>
                  )}
                </div>

                <div className="mt-3 grid grid-cols-3 gap-4 max-w-[520px] text-[12px]">
                  <div>
                    <div className="text-[#8391a1]">Vendor</div>
                    <div className="text-[#d6dde6] mt-0.5">{draft.brand}</div>
                  </div>
                  <div>
                    <div className="text-[#8391a1]">Model</div>
                    <div className="text-[#d6dde6] mt-0.5">{draft.model}</div>
                  </div>
                  <div>
                    <div className="text-[#8391a1]">IP Address</div>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="font-mono-tech text-[#d6dde6]">{draft.address}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setPingResult(
                            draft.online
                              ? `Online (${draft.address}:${draft.port} reachable in local workspace)`
                              : `Unreachable (check LAN link on ${draft.address}:${draft.port})`
                          )
                        }
                        className="border border-[#3a4554] bg-[#2a333f] px-1.5 py-0.5 text-[10px] hover:bg-[#343f4e] cursor-pointer"
                      >
                        Ping
                      </button>
                    </div>
                  </div>
                </div>
                {pingResult && (
                  <div className="mt-2 font-mono-tech text-[11px] text-sky-300">{pingResult}</div>
                )}

                {/* Expandable More Info */}
                <button
                  type="button"
                  onClick={() => setMoreInfoOpen((v) => !v)}
                  className="mt-3 flex items-center gap-1 text-[11px] text-[#9aa7b5] hover:text-white cursor-pointer"
                >
                  {moreInfoOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                  {moreInfoOpen ? 'Less Info' : 'More Info'}
                </button>
                {moreInfoOpen && (
                  <div className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1.5 border border-[#343e4a] bg-[#181e26] p-3 text-[11px] font-mono-tech text-[#cbd5e1]">
                    <div><span className="text-[#8391a1]">Firmware:</span> {draft.firmware ?? 'v1.0.0'}</div>
                    <div><span className="text-[#8391a1]">MAC:</span> {draft.macAddress ?? '00:1A:2B:00:00:01'}</div>
                    <div><span className="text-[#8391a1]">Logical ID:</span> {draft.logicalId ?? draft.id}</div>
                    <div><span className="text-[#8391a1]">Protocol:</span> {draft.protocol}</div>
                    <div className="col-span-2 truncate">
                      <span className="text-[#8391a1]">Primary Stream:</span>{' '}
                      {draft.streamUrl || `rtsp://${draft.address}:${draft.port}/stream1`}
                    </div>
                    <div className="col-span-2 truncate">
                      <span className="text-[#8391a1]">Secondary Stream:</span>{' '}
                      {draft.subStreamUrl || `rtsp://${draft.address}:${draft.port}/stream2`}
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 border-t border-[#343e4a] pt-4">
                <div className="space-y-4">
                  <div className="text-[13px] font-semibold text-white border-b border-[#343e4a] pb-1.5">
                    Image Control
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[#9aa7b5]">Group</span>
                    <select
                      value={draft.group}
                      onChange={(e) => setDraft({ ...draft, group: e.target.value })}
                      className="h-8 w-40 bg-[#181e26] border border-[#3a4554] px-2 text-white outline-none"
                    >
                      {CAMERA_GROUPS.map((g) => (
                        <option key={g} value={g}>{g}</option>
                      ))}
                      <option value="Custom">Custom</option>
                    </select>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[#9aa7b5]">Default rotation</span>
                    <select
                      value={draft.rotation ?? 0}
                      onChange={(e) =>
                        setDraft({ ...draft, rotation: Number(e.target.value) as 0 | 90 | 180 | 270 })
                      }
                      className="h-8 w-40 bg-[#181e26] border border-[#3a4554] px-2 text-white outline-none"
                    >
                      <option value={0}>0 degrees</option>
                      <option value={90}>90 degrees</option>
                      <option value={180}>180 degrees</option>
                      <option value={270}>270 degrees</option>
                    </select>
                  </div>

                  <div className="text-[13px] font-semibold text-white border-b border-[#343e4a] pb-1.5 pt-2">
                    Authentication
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCreds((v) => !v)}
                    className="h-8 border border-[#3a4554] bg-[#2a333f] px-3 text-[12px] hover:bg-[#343f4e] cursor-pointer"
                  >
                    Edit Credentials
                  </button>
                  {showCreds && (
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        value={draft.username ?? 'admin'}
                        onChange={(e) => setDraft({ ...draft, username: e.target.value })}
                        placeholder="Username"
                        className="h-8 bg-[#181e26] border border-[#3a4554] px-2 text-white"
                      />
                      <input
                        type="password"
                        placeholder="New password"
                        className="h-8 bg-[#181e26] border border-[#3a4554] px-2 text-white"
                      />
                    </div>
                  )}
                </div>

                <div className="space-y-4">
                  <div className="text-[13px] font-semibold text-white border-b border-[#343e4a] pb-1.5">
                    Audio
                  </div>
                  <label className="flex cursor-pointer items-center gap-2 text-[#d6dde6]">
                    <input
                      type="checkbox"
                      checked={Boolean(draft.audioEnabled)}
                      onChange={(e) => setDraft({ ...draft, audioEnabled: e.target.checked })}
                      className="h-4 w-4 accent-[#2ea8e6]"
                    />
                    Enable audio
                  </label>

                  <div className="text-[13px] font-semibold text-white border-b border-[#343e4a] pb-1.5 pt-2">
                    Device Capabilities
                  </div>
                  <label className="flex cursor-pointer items-center gap-2 text-[#d6dde6]">
                    <input
                      type="checkbox"
                      checked={Boolean(draft.hasPtz)}
                      onChange={(e) => setDraft({ ...draft, hasPtz: e.target.checked })}
                      className="h-4 w-4 accent-[#2ea8e6]"
                    />
                    Enable on-camera PTZ controls
                  </label>
                </div>
              </div>
            </div>
          )}

          {tab === 'recording' && (
            <div className="space-y-4 max-w-[540px]">
              <label className="flex cursor-pointer items-center gap-2 text-[13px] font-medium text-white">
                <input
                  type="checkbox"
                  checked={draft.recording}
                  onChange={(e) => setDraft({ ...draft, recording: e.target.checked })}
                  className="h-4 w-4 accent-[#2ea8e6]"
                />
                Enable Recording
              </label>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1 block text-[#9aa7b5]">Recording mode</label>
                  <select
                    value={draft.recordingMode}
                    onChange={(e) =>
                      setDraft({ ...draft, recordingMode: e.target.value as RecordingMode })
                    }
                    className="h-8 w-full bg-[#181e26] border border-[#3a4554] px-2 text-white"
                  >
                    <option value="continuous">Record Always</option>
                    <option value="motion">Motion Only</option>
                    <option value="ai-events">AI Objects Only</option>
                    <option value="scheduled">Scheduled</option>
                    <option value="off">Do Not Record</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[#9aa7b5]">Codec</label>
                  <select
                    value={draft.codec}
                    onChange={(e) => setDraft({ ...draft, codec: e.target.value as 'H.265' | 'H.264' })}
                    className="h-8 w-full bg-[#181e26] border border-[#3a4554] px-2 text-white"
                  >
                    <option value="H.265">H.265 / HEVC</option>
                    <option value="H.264">H.264</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[#9aa7b5]">Main stream resolution</label>
                  <select
                    value={draft.resolution}
                    onChange={(e) =>
                      setDraft({ ...draft, resolution: e.target.value as ResolutionOption })
                    }
                    className="h-8 w-full bg-[#181e26] border border-[#3a4554] px-2 font-mono-tech text-[11px] text-white"
                  >
                    {RESOLUTIONS.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[#9aa7b5]">Sub-stream resolution</label>
                  <select
                    value={draft.subResolution}
                    onChange={(e) =>
                      setDraft({ ...draft, subResolution: e.target.value as ResolutionOption })
                    }
                    className="h-8 w-full bg-[#181e26] border border-[#3a4554] px-2 font-mono-tech text-[11px] text-white"
                  >
                    {RESOLUTIONS.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[#9aa7b5]">Main FPS</label>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={draft.fps}
                    onChange={(e) => setDraft({ ...draft, fps: Number(e.target.value) })}
                    className="h-8 w-full bg-[#181e26] border border-[#3a4554] px-2 font-mono-tech text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[#9aa7b5]">Sub FPS</label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={draft.subFps}
                    onChange={(e) => setDraft({ ...draft, subFps: Number(e.target.value) })}
                    className="h-8 w-full bg-[#181e26] border border-[#3a4554] px-2 font-mono-tech text-white"
                  />
                </div>
              </div>
            </div>
          )}

          {/* INTERACTIVE NX WITNESS MOTION DETECTION GRID */}
          {tab === 'motion' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-[#9aa7b5] mr-1">Sensitivity:</span>
                  {([
                    [0, 'Mask (0)'],
                    [1, 'Low (1)'],
                    [5, 'Med (5)'],
                    [7, 'High (7)'],
                    [9, 'Max (9)'],
                  ] as const).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setBrushSens(val)}
                      className={`h-7 px-2 text-[11px] border cursor-pointer flex items-center gap-1.5 ${
                        brushSens === val
                          ? 'border-[#2ea8e6] bg-[#193b52] text-white'
                          : 'border-[#3a4554] bg-[#181e26] text-[#9aa7b5]'
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 border border-white/25"
                        style={{ backgroundColor: SENS_COLOR[val] }}
                      />
                      {lbl}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setDraft({ ...draft, motionGrid: [...DEFAULT_GRID] })}
                  className="h-7 border border-[#3a4554] bg-[#2a333f] px-3 text-[11px] hover:bg-[#343f4e] cursor-pointer"
                >
                  RESET
                </button>
              </div>

              <div
                className="relative aspect-video w-full max-w-[600px] overflow-hidden border border-[#3a4554] bg-[#11161d] select-none"
                onMouseLeave={() => setPainting(false)}
              >
                {draft.imageUrl && (
                  <img
                    src={draft.imageUrl}
                    alt=""
                    className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-75"
                  />
                )}
                <div
                  className="relative z-10 grid h-full w-full"
                  style={{
                    gridTemplateColumns: `repeat(${GRID_COLS}, 1fr)`,
                    gridTemplateRows: `repeat(${GRID_ROWS}, 1fr)`,
                  }}
                >
                  {(draft.motionGrid ?? DEFAULT_GRID).map((val, idx) => (
                    <div
                      key={idx}
                      onMouseDown={() => {
                        setPainting(true);
                        paintCell(idx);
                      }}
                      onMouseEnter={() => {
                        if (painting) paintCell(idx);
                      }}
                      style={{ backgroundColor: SENS_COLOR[val] ?? SENS_COLOR[5] }}
                      className="border border-white/10 cursor-crosshair hover:border-white/50"
                      title={`Zone sensitivity: ${val}`}
                    />
                  ))}
                </div>
              </div>
              <p className="text-[11px] text-[#8391a1]">
                Click and drag across the grid to paint motion zones or mask moving areas (trees,
                roads). Gray = ignored (0), Blue = 1, Yellow = 5, Orange = 7, Red = 9.
              </p>
            </div>
          )}

          {/* DEWARPING TAB */}
          {tab === 'dewarp' && (
            <div className="space-y-4 max-w-[520px]">
              <label className="flex cursor-pointer items-center gap-2 text-[13px] text-white">
                <input
                  type="checkbox"
                  checked={dewarp.enabled}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      fisheyeDewarp: e.target.checked,
                      dewarp: { ...dewarp, enabled: e.target.checked },
                    })
                  }
                  className="h-4 w-4 accent-[#2ea8e6]"
                />
                Enable Dewarping (Fisheye / 360° Panorama)
              </label>

              <div className={`grid grid-cols-2 gap-4 ${dewarp.enabled ? '' : 'opacity-45 pointer-events-none'}`}>
                <div>
                  <label className="mb-1 block text-[#9aa7b5]">Dewarping Type</label>
                  <select
                    value={dewarp.type}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        dewarp: { ...dewarp, type: e.target.value as DewarpConfig['type'] },
                      })
                    }
                    className="h-8 w-full bg-[#181e26] border border-[#3a4554] px-2 text-white"
                  >
                    <option value="fisheye">Fisheye</option>
                    <option value="equirectangular">360° Equirectangular</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[#9aa7b5]">Mount</label>
                  <select
                    value={dewarp.mount}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        dewarp: { ...dewarp, mount: e.target.value as DewarpConfig['mount'] },
                      })
                    }
                    className="h-8 w-full bg-[#181e26] border border-[#3a4554] px-2 text-white"
                  >
                    <option value="ceiling">Ceiling</option>
                    <option value="wall">Wall</option>
                    <option value="floor">Floor / Table</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[#9aa7b5]">Lens Projection</label>
                  <select
                    value={dewarp.projection}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        dewarp: {
                          ...dewarp,
                          projection: e.target.value as DewarpConfig['projection'],
                        },
                      })
                    }
                    className="h-8 w-full bg-[#181e26] border border-[#3a4554] px-2 text-white"
                  >
                    <option value="equidistant">Equidistant</option>
                    <option value="stereographic">Stereographic</option>
                    <option value="equisolid">Equisolid</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[#9aa7b5]">Default Panoramic View</label>
                  <select
                    value={dewarp.mode}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        dewarp: { ...dewarp, mode: Number(e.target.value) as 90 | 180 | 360 },
                      })
                    }
                    className="h-8 w-full bg-[#181e26] border border-[#3a4554] px-2 text-white"
                  >
                    <option value={90}>90° View</option>
                    <option value={180}>180° Panoramic</option>
                    <option value={360}>360° Split</option>
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="mb-1 flex justify-between text-[#9aa7b5]">
                    <span>Mount Angle Correction</span>
                    <span className="font-mono-tech text-white">{dewarp.angle}°</span>
                  </label>
                  <input
                    type="range"
                    min={-30}
                    max={30}
                    value={dewarp.angle}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        dewarp: { ...dewarp, angle: Number(e.target.value) },
                      })
                    }
                    className="w-full accent-[#2ea8e6]"
                  />
                </div>
              </div>
            </div>
          )}

          {/* HOTSPOTS TAB (Matches Nx Witness Hotspots Screenshot!) */}
          {tab === 'hotspots' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 cursor-pointer text-white">
                  <input
                    type="checkbox"
                    checked={Boolean(draft.hotspotsEnabled)}
                    onChange={(e) => setDraft({ ...draft, hotspotsEnabled: e.target.checked })}
                    className="h-4 w-4 accent-emerald-500"
                  />
                  Enable Hotspots on this camera (press H on video wall)
                </label>
                <button
                  type="button"
                  onClick={addHotspot}
                  className="flex h-7 items-center gap-1 bg-[#2ea8e6] px-2.5 text-[11px] font-medium text-white cursor-pointer"
                >
                  <Plus size={12} /> Add Hotspot
                </button>
              </div>

              <div
                onClick={(e) => {
                  const list = draft.hotspots ?? [];
                  if (list.length === 0) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const xPct = Math.round(((e.clientX - rect.left) / rect.width) * 100);
                  const yPct = Math.round(((e.clientY - rect.top) / rect.height) * 100);
                  const last = list[list.length - 1];
                  updateHotspot(last.id, { xPct, yPct });
                }}
                className="relative h-44 w-full overflow-hidden border border-[#3a4554] bg-[#10151c] cursor-crosshair"
                title="Click anywhere on preview to place the most recent hotspot"
              >
                {draft.imageUrl && (
                  <img
                    src={draft.imageUrl}
                    alt=""
                    className="pointer-events-none h-full w-full object-cover opacity-80"
                  />
                )}
                {(draft.hotspots ?? []).map((h, idx) => (
                  <div
                    key={h.id}
                    style={{ left: `${h.xPct}%`, top: `${h.yPct}%`, backgroundColor: h.color }}
                    className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded-full border border-white/80 text-[11px] font-bold text-[#071018] shadow-lg"
                  >
                    {idx + 1}
                  </div>
                ))}
              </div>

              <div className="space-y-1.5">
                {(draft.hotspots ?? []).length === 0 ? (
                  <div className="text-[11px] text-[#8391a1]">
                    No hotspots added yet. Click &ldquo;Add Hotspot&rdquo; to place clickable jump
                    pins onto another camera or shared layout.
                  </div>
                ) : (
                  (draft.hotspots ?? []).map((h, idx) => (
                    <div
                      key={h.id}
                      className="flex flex-wrap items-center gap-2 border border-[#343e4a] bg-[#181e26] px-2.5 py-1.5 text-[11px]"
                    >
                      <span className="font-mono-tech text-[#9aa7b5] w-4">{idx + 1}</span>
                      <MapPin size={12} style={{ color: h.color }} />
                      <select
                        value={`${h.targetType}:${h.targetId}`}
                        onChange={(e) => {
                          const [tType, rawId] = e.target.value.split(':');
                          const numId = Number(rawId);
                          const lbl =
                            tType === 'camera'
                              ? allCameras.find((c) => c.id === numId)?.name ?? 'Camera'
                              : layouts.find((l) => l.id === numId)?.name ?? 'Layout';
                          updateHotspot(h.id, {
                            targetType: tType as 'camera' | 'layout',
                            targetId: numId,
                            label: lbl,
                          });
                        }}
                        className="h-7 flex-1 min-w-[140px] border border-[#3a4554] bg-[#11161d] px-1.5 text-white"
                      >
                        {allCameras.map((c) => (
                          <option key={`c-${c.id}`} value={`camera:${c.id}`}>
                            Camera: {c.name}
                          </option>
                        ))}
                        {layouts.map((l) => (
                          <option key={`l-${l.id}`} value={`layout:${l.id}`}>
                            Layout: {l.name}
                          </option>
                        ))}
                      </select>
                      <div className="flex items-center gap-1">
                        {HOTSPOT_COLORS.map((col) => (
                          <button
                            key={col}
                            type="button"
                            onClick={() => updateHotspot(h.id, { color: col })}
                            style={{ backgroundColor: col }}
                            className={`h-4 w-4 cursor-pointer border ${
                              h.color === col ? 'border-white scale-110' : 'border-transparent'
                            }`}
                          />
                        ))}
                      </div>
                      <label className="flex items-center gap-1 cursor-pointer text-[#cbd5e1]">
                        <input
                          type="checkbox"
                          checked={h.pointed}
                          onChange={(e) => updateHotspot(h.id, { pointed: e.target.checked })}
                          className="accent-[#2ea8e6]"
                        />
                        Pointed
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            hotspots: (prev.hotspots ?? []).filter((x) => x.id !== h.id),
                          }))
                        }
                        className="text-[#8391a1] hover:text-red-400 cursor-pointer"
                        title="Delete hotspot"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* ADVANCED TAB + CAMERA MAINTENANCE */}
          {tab === 'advanced' && (
            <div className="space-y-4 max-w-[560px]">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[#9aa7b5]">Brand / Driver</label>
                  <select
                    value={draft.brand}
                    onChange={(e) => setDraft({ ...draft, brand: e.target.value as CameraBrand })}
                    className="h-8 w-full bg-[#181e26] border border-[#3a4554] px-2 text-white"
                  >
                    {ALL_CAMERA_BRANDS.map((b) => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[#9aa7b5]">Protocol</label>
                  <select
                    value={draft.protocol}
                    onChange={(e) =>
                      setDraft({ ...draft, protocol: e.target.value as StreamProtocol })
                    }
                    className="h-8 w-full bg-[#181e26] border border-[#3a4554] px-2 text-white"
                  >
                    {PROTOCOLS.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[#9aa7b5]">IP Address</label>
                  <input
                    value={draft.address}
                    onChange={(e) => setDraft({ ...draft, address: e.target.value })}
                    className="h-8 w-full bg-[#181e26] border border-[#3a4554] px-2 font-mono-tech text-[11px] text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[#9aa7b5]">Port</label>
                  <input
                    type="number"
                    value={draft.port}
                    onChange={(e) => setDraft({ ...draft, port: Number(e.target.value) })}
                    className="h-8 w-full bg-[#181e26] border border-[#3a4554] px-2 font-mono-tech text-[11px] text-white"
                  />
                </div>
              </div>

              <div className="border-t border-[#343e4a] pt-3 space-y-2.5">
                <div className="text-[13px] font-semibold text-white">Maintenance</div>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ['System Reboot', 'Reboot command queued (requires connected PC ONVIF bridge).'],
                      ['Soft Factory Reset', 'Soft reset queued (keeps IP address, resets image settings).'],
                      ['Hard Factory Reset', 'Hard reset requires physical camera confirmation via ONVIF bridge.'],
                    ] as const
                  ).map(([lbl, msg]) => (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => {
                        setMaintMsg(msg);
                        onNotify(`${draft.name}: ${lbl}`);
                      }}
                      className="flex h-8 items-center gap-1.5 border border-[#3a4554] bg-[#2a333f] px-3 text-[11px] hover:bg-[#343f4e] cursor-pointer"
                    >
                      <RefreshCw size={12} />
                      {lbl}
                    </button>
                  ))}
                </div>
                {maintMsg && <div className="text-[11px] text-amber-300">{maintMsg}</div>}
              </div>
            </div>
          )}

          {/* EXPERT TAB (ONVIF Media2, Profile G, Logical ID, Edit Streams) */}
          {tab === 'expert' && (
            <div className="space-y-4 max-w-[560px]">
              <div className="grid grid-cols-[180px_1fr] items-center gap-3">
                <label className="text-[#9aa7b5]">Logical ID</label>
                <input
                  type="number"
                  min={1}
                  max={999999}
                  value={draft.logicalId ?? draft.id}
                  onChange={(e) =>
                    setDraft({ ...draft, logicalId: Math.max(1, Number(e.target.value) || 1) })
                  }
                  className="h-8 w-36 bg-[#181e26] border border-[#3a4554] px-2 font-mono-tech text-white"
                />

                <label className="text-[#9aa7b5]">Use Media2 to fetch profiles</label>
                <select
                  value={draft.media2Mode ?? 'auto'}
                  onChange={(e) =>
                    setDraft({ ...draft, media2Mode: e.target.value as Media2Mode })
                  }
                  className="h-8 w-48 bg-[#181e26] border border-[#3a4554] px-2 text-white"
                >
                  <option value="auto">Auto</option>
                  <option value="supported">Use if supported</option>
                  <option value="never">Never (Media1 only)</option>
                </select>
              </div>

              <label className="flex items-center gap-2 cursor-pointer text-white">
                <input
                  type="checkbox"
                  checked={Boolean(draft.profileGImport)}
                  onChange={(e) => setDraft({ ...draft, profileGImport: e.target.checked })}
                  className="h-4 w-4 accent-[#2ea8e6]"
                />
                Enable Profile G edge recording import (auto-sync SD card gaps after outage)
              </label>

              <div className="border-t border-[#343e4a] pt-3 space-y-2.5">
                <div className="text-[13px] font-semibold text-white">Stream Addresses</div>
                <div>
                  <label className="mb-1 block text-[#9aa7b5]">Primary Stream URL (RTSP / HTTP / HLS)</label>
                  <input
                    value={draft.streamUrl}
                    onChange={(e) => setDraft({ ...draft, streamUrl: e.target.value })}
                    placeholder={`rtsp://${draft.address}:${draft.port}/stream1`}
                    className="h-8 w-full bg-[#181e26] border border-[#3a4554] px-2 font-mono-tech text-[11px] text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[#9aa7b5]">Secondary Stream URL</label>
                  <input
                    value={draft.subStreamUrl}
                    onChange={(e) => setDraft({ ...draft, subStreamUrl: e.target.value })}
                    placeholder={`rtsp://${draft.address}:${draft.port}/stream2`}
                    className="h-8 w-full bg-[#181e26] border border-[#3a4554] px-2 font-mono-tech text-[11px] text-white"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Classic OK / Apply / Cancel Footer */}
        <div className="flex h-12 shrink-0 items-center justify-end gap-2 border-t border-[#343e4a] bg-[#1e252e] px-4">
          <button
            onClick={() => commit(true)}
            className="h-8 min-w-[82px] bg-[#2ea8e6] text-[12px] font-semibold text-white hover:bg-[#3cb7f5] cursor-pointer"
          >
            OK
          </button>
          <button
            onClick={() => commit(false)}
            className="h-8 min-w-[82px] border border-[#3a4554] bg-[#2a333f] text-[12px] text-[#d6dde6] hover:bg-[#343f4e] cursor-pointer"
          >
            Apply
          </button>
          <button
            onClick={onClose}
            className="h-8 min-w-[82px] border border-[#3a4554] bg-[#2a333f] text-[12px] text-[#d6dde6] hover:bg-[#343f4e] cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
