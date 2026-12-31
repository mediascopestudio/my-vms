import React, { useState } from 'react';
import { Bookmark, Loader2, Plus, Radar, Save, X } from 'lucide-react';
import { ALL_CAMERA_BRANDS, CAMERA_GROUPS } from '../data/seedData';
import { discoverOnvifDevices } from '../services/vmsApi';
import type {
  BookmarkItem,
  CameraBrand,
  CameraItem,
  DeviceType,
  ModalType,
  ServerConfig,
  StreamProtocol,
  VmsServer,
} from '../types/vms';

interface ModalsProps {
  openModal: ModalType;
  servers: VmsServer[];
  serverConfig: ServerConfig;
  selectedCamera: CameraItem | null;
  currentDate: string;
  playheadTimeLabel: string;
  defaultSaveAsName: string;
  onClose: () => void;
  onAddCamera: (cam: Omit<CameraItem, 'id'>) => void;
  onCreateBookmark: (bm: Omit<BookmarkItem, 'id'>) => void;
  onSaveLayoutAs: (name: string) => void;
}

const PROTOCOLS: StreamProtocol[] = ['ONVIF', 'RTSP', 'WebRTC', 'HLS', 'MJPEG', 'HTTP'];
const DEVICE_TYPES: DeviceType[] = ['IP Camera', 'Encoder', 'NVR', 'DVR', 'ONVIF Server'];

export function Modals({
  openModal,
  servers,
  serverConfig,
  selectedCamera,
  currentDate,
  playheadTimeLabel,
  defaultSaveAsName,
  onClose,
  onAddCamera,
  onCreateBookmark,
  onSaveLayoutAs,
}: ModalsProps) {
  const [addMode, setAddMode] = useState<'manual' | 'discover'>('manual');
  const [camName, setCamName] = useState('');
  const [camGroup, setCamGroup] = useState<string>('Building A');
  const [camServerId, setCamServerId] = useState<string>(servers[0]?.id ?? 'srv-local');
  const [camDeviceType, setCamDeviceType] = useState<DeviceType>('IP Camera');
  const [camBrand, setCamBrand] = useState<CameraBrand>('ONVIF Generic');
  const [camProtocol, setCamProtocol] = useState<StreamProtocol>('RTSP');
  const [camAddress, setCamAddress] = useState('192.168.1.');
  const [camPort, setCamPort] = useState(554);
  const [camChannel, setCamChannel] = useState(1);
  const [camStreamUrl, setCamStreamUrl] = useState('');
  const [camSubUrl, setCamSubUrl] = useState('');
  const [camPtz, setCamPtz] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanStatus, setScanStatus] = useState<string | null>(null);
  const [foundDevices, setFoundDevices] = useState<Partial<CameraItem>[]>([]);

  const [bmTitle, setBmTitle] = useState('');
  const [bmTag, setBmTag] = useState('Review');
  const [bmNote, setBmNote] = useState('');
  const [bmDuration, setBmDuration] = useState(60);

  const [saveAsName, setSaveAsName] = useState(defaultSaveAsName);

  if (
    openModal !== 'add-camera' &&
    openModal !== 'bookmark' &&
    openModal !== 'save-as'
  ) {
    return null;
  }

  const handleRunScan = async () => {
    setScanning(true);
    setScanStatus(null);
    const res = await discoverOnvifDevices(serverConfig);
    setScanning(false);
    setScanStatus(res.message);
    if (res.ok && res.data) setFoundDevices(res.data);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[540px] max-h-[90vh] overflow-y-auto vms-scroll border border-[var(--vms-border-strong)] bg-[var(--vms-panel)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {openModal === 'add-camera' && (
          <>
            <div className="flex items-center justify-between border-b border-[var(--vms-border)] bg-[var(--vms-chrome)] px-4 py-3">
              <div className="flex items-center gap-2">
                <Radar size={15} className="text-[var(--vms-accent)]" />
                <h2 className="font-display text-[14px] font-semibold text-[var(--vms-text)]">
                  Add Camera / NVR / DVR / ONVIF
                </h2>
              </div>
              <button onClick={onClose} className="text-[var(--vms-text-muted)] hover:text-[var(--vms-text)] cursor-pointer">
                <X size={16} />
              </button>
            </div>

            <div className="flex border-b border-[var(--vms-border)] bg-[var(--vms-chrome)] px-4">
              <button
                onClick={() => setAddMode('manual')}
                className={`border-b-2 px-3 py-2 text-[12px] font-medium cursor-pointer ${
                  addMode === 'manual'
                    ? 'border-[var(--vms-accent)] text-[var(--vms-text)]'
                    : 'border-transparent text-[var(--vms-text-muted)]'
                }`}
              >
                Manual RTSP / Brand Setup
              </button>
              <button
                onClick={() => setAddMode('discover')}
                className={`border-b-2 px-3 py-2 text-[12px] font-medium cursor-pointer ${
                  addMode === 'discover'
                    ? 'border-[var(--vms-accent)] text-[var(--vms-text)]'
                    : 'border-transparent text-[var(--vms-text-muted)]'
                }`}
              >
                Scan LAN (ONVIF)
              </button>
            </div>

            {addMode === 'manual' ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!camName.trim()) return;
                  const srv = servers.find((s) => s.id === camServerId) ?? servers[0];
                  onAddCamera({
                    name: camName.trim(),
                    group: camGroup,
                    serverId: srv.id,
                    serverName: srv.name,
                    deviceType: camDeviceType,
                    online: true,
                    recording: true,
                    recordingMode: 'continuous',
                    brand: camBrand,
                    model: `${camBrand} ${camDeviceType}`,
                    protocol: camProtocol,
                    address: camAddress.trim() || '192.168.1.100',
                    port: camPort,
                    channel: camChannel,
                    streamUrl: camStreamUrl.trim(),
                    subStreamUrl: camSubUrl.trim(),
                    resolution: '1920x1080',
                    subResolution: '640x480',
                    codec: 'H.265',
                    fps: 25,
                    subFps: 12,
                    hasPtz: camPtz,
                  });
                  setCamName('');
                  setCamStreamUrl('');
                  setCamSubUrl('');
                  onClose();
                }}
                className="p-4 space-y-3 text-[12px]"
              >
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-[var(--vms-text-muted)]">Name *</label>
                    <input
                      autoFocus
                      required
                      value={camName}
                      onChange={(e) => setCamName(e.target.value)}
                      placeholder="e.g. East Gate PTZ"
                      className="h-9 w-full bg-[var(--vms-canvas)] border border-[var(--vms-border-strong)] px-2.5 text-[var(--vms-text)]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[var(--vms-text-muted)]">Assign to server</label>
                    <select
                      value={camServerId}
                      onChange={(e) => setCamServerId(e.target.value)}
                      className="h-9 w-full bg-[var(--vms-canvas)] border border-[var(--vms-border-strong)] px-2 text-[var(--vms-text)]"
                    >
                      {servers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.type})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="mb-1 block text-[var(--vms-text-muted)]">Device type</label>
                    <select
                      value={camDeviceType}
                      onChange={(e) => setCamDeviceType(e.target.value as DeviceType)}
                      className="h-9 w-full bg-[var(--vms-canvas)] border border-[var(--vms-border-strong)] px-2 text-[var(--vms-text)]"
                    >
                      {DEVICE_TYPES.map((dt) => (
                        <option key={dt} value={dt}>{dt}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[var(--vms-text-muted)]">Brand</label>
                    <select
                      value={camBrand}
                      onChange={(e) => setCamBrand(e.target.value as CameraBrand)}
                      className="h-9 w-full bg-[var(--vms-canvas)] border border-[var(--vms-border-strong)] px-2 text-[var(--vms-text)]"
                    >
                      {ALL_CAMERA_BRANDS.map((b) => (
                        <option key={b} value={b}>{b}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[var(--vms-text-muted)]">Protocol</label>
                    <select
                      value={camProtocol}
                      onChange={(e) => setCamProtocol(e.target.value as StreamProtocol)}
                      className="h-9 w-full bg-[var(--vms-canvas)] border border-[var(--vms-border-strong)] px-2 text-[var(--vms-text)]"
                    >
                      {PROTOCOLS.map((p) => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-3">
                  <div className="col-span-2">
                    <label className="mb-1 block text-[var(--vms-text-muted)]">IP / Host</label>
                    <input
                      value={camAddress}
                      onChange={(e) => setCamAddress(e.target.value)}
                      className="h-9 w-full bg-[var(--vms-canvas)] border border-[var(--vms-border-strong)] px-2 font-mono-tech text-[11px] text-[var(--vms-text)]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[var(--vms-text-muted)]">Port</label>
                    <input
                      type="number"
                      value={camPort}
                      onChange={(e) => setCamPort(Number(e.target.value))}
                      className="h-9 w-full bg-[var(--vms-canvas)] border border-[var(--vms-border-strong)] px-2 font-mono-tech text-[11px] text-[var(--vms-text)]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[var(--vms-text-muted)]">Channel</label>
                    <input
                      type="number"
                      min={1}
                      value={camChannel}
                      onChange={(e) => setCamChannel(Number(e.target.value))}
                      className="h-9 w-full bg-[var(--vms-canvas)] border border-[var(--vms-border-strong)] px-2 font-mono-tech text-[11px] text-[var(--vms-text)]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-[var(--vms-text-muted)]">Main stream URL</label>
                    <input
                      value={camStreamUrl}
                      onChange={(e) => setCamStreamUrl(e.target.value)}
                      placeholder="http://localhost:1984/api/stream.mp4?src=cam"
                      className="h-9 w-full bg-[var(--vms-canvas)] border border-[var(--vms-border-strong)] px-2 font-mono-tech text-[10px] text-[var(--vms-text)]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[var(--vms-text-muted)]">Sub stream URL</label>
                    <input
                      value={camSubUrl}
                      onChange={(e) => setCamSubUrl(e.target.value)}
                      placeholder="Optional second low-BW stream"
                      className="h-9 w-full bg-[var(--vms-canvas)] border border-[var(--vms-border-strong)] px-2 font-mono-tech text-[10px] text-[var(--vms-text)]"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <label className="text-[var(--vms-text-muted)]">Group</label>
                    <select
                      value={camGroup}
                      onChange={(e) => setCamGroup(e.target.value)}
                      className="h-8 bg-[var(--vms-canvas)] border border-[var(--vms-border-strong)] px-2 text-[var(--vms-text)]"
                    >
                      {CAMERA_GROUPS.map((g) => (
                        <option key={g} value={g}>{g}</option>
                      ))}
                      <option value="Custom">Custom</option>
                    </select>
                  </div>
                  <label className="flex cursor-pointer items-center gap-2 text-[var(--vms-text)]">
                    <input
                      type="checkbox"
                      checked={camPtz}
                      onChange={(e) => setCamPtz(e.target.checked)}
                      className="h-4 w-4 accent-[var(--vms-accent)]"
                    />
                    Camera supports PTZ
                  </label>
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-[var(--vms-border)]">
                  <button
                    type="button"
                    onClick={onClose}
                    className="h-8 border border-[var(--vms-border-strong)] bg-[var(--vms-chrome)] px-3.5 text-[var(--vms-text)] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex h-8 items-center gap-1.5 bg-[var(--vms-accent)] px-4 font-semibold text-[#061018] cursor-pointer"
                  >
                    <Plus size={14} />
                    Add device
                  </button>
                </div>
              </form>
            ) : (
              <div className="p-4 space-y-3 text-[12px]">
                <p className="text-[var(--vms-text-muted)]">
                  Sends ONVIF WS-Discovery via your connected server bridge:{' '}
                  <span className="font-mono-tech text-[var(--vms-accent)]">
                    {serverConfig.apiBaseUrl}/discover
                  </span>
                </p>
                <button
                  onClick={handleRunScan}
                  disabled={scanning}
                  className="flex h-9 w-full items-center justify-center gap-2 border border-[var(--vms-accent)] bg-[var(--vms-accent-soft)] text-[var(--vms-text)] font-medium cursor-pointer"
                >
                  {scanning ? <Loader2 size={14} className="animate-spin" /> : <Radar size={14} />}
                  {scanning ? 'Scanning LAN...' : 'Scan network for cameras'}
                </button>
                {scanStatus && (
                  <div className="border border-[var(--vms-border)] bg-[var(--vms-canvas)] p-3 text-[11px] text-[var(--vms-text-muted)]">
                    {scanStatus}
                  </div>
                )}
                {foundDevices.map((d, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between border border-[var(--vms-border)] px-3 py-2"
                  >
                    <span>{d.name || d.address}</span>
                    <button
                      onClick={() => {
                        const srv = servers[0];
                        onAddCamera({
                          name: d.name || `Camera ${d.address}`,
                          group: 'Building A',
                          serverId: srv.id,
                          serverName: srv.name,
                          deviceType: 'IP Camera',
                          online: true,
                          recording: false,
                          recordingMode: 'continuous',
                          brand: (d.brand as CameraBrand) || 'ONVIF Generic',
                          model: d.model || 'Discovered',
                          protocol: 'ONVIF',
                          address: d.address || '192.168.1.100',
                          port: d.port || 554,
                          channel: 1,
                          streamUrl: d.streamUrl || '',
                          subStreamUrl: '',
                          resolution: '1920x1080',
                          subResolution: '640x480',
                          codec: 'H.265',
                          fps: 25,
                          subFps: 12,
                        });
                      }}
                      className="h-7 bg-[var(--vms-accent)] px-3 text-[11px] font-semibold text-[#061018] cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {openModal === 'bookmark' && (
          <>
            <div className="flex items-center justify-between border-b border-[var(--vms-border)] bg-[var(--vms-chrome)] px-4 py-3">
              <div className="flex items-center gap-2">
                <Bookmark size={15} className="text-[var(--vms-accent)]" />
                <h2 className="font-display text-[14px] font-semibold text-[var(--vms-text)]">
                  Add Bookmark
                </h2>
              </div>
              <button onClick={onClose} className="text-[var(--vms-text-muted)] hover:text-[var(--vms-text)] cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!bmTitle.trim() || !selectedCamera) return;
                const [hh, mm] = playheadTimeLabel.split(':').map(Number);
                onCreateBookmark({
                  title: bmTitle.trim(),
                  note: bmNote.trim(),
                  tag: bmTag.trim() || 'Review',
                  cameraId: selectedCamera.id,
                  cameraName: selectedCamera.name,
                  date: currentDate,
                  minuteOfDay: (hh || 0) * 60 + (mm || 0),
                  durationSec: bmDuration,
                });
                setBmTitle('');
                setBmNote('');
                onClose();
              }}
              className="p-4 space-y-3 text-[12px]"
            >
              <div className="font-mono-tech text-[11px] text-[var(--vms-text-muted)]">
                {selectedCamera?.name} · {currentDate} · {playheadTimeLabel}
              </div>
              <input
                autoFocus
                required
                value={bmTitle}
                onChange={(e) => setBmTitle(e.target.value)}
                placeholder="Bookmark title"
                className="h-9 w-full bg-[var(--vms-canvas)] border border-[var(--vms-border-strong)] px-2.5 text-[var(--vms-text)]"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  value={bmTag}
                  onChange={(e) => setBmTag(e.target.value)}
                  placeholder="Tag"
                  className="h-9 w-full bg-[var(--vms-canvas)] border border-[var(--vms-border-strong)] px-2.5 text-[var(--vms-text)]"
                />
                <input
                  type="number"
                  min={5}
                  value={bmDuration}
                  onChange={(e) => setBmDuration(Number(e.target.value))}
                  className="h-9 w-full bg-[var(--vms-canvas)] border border-[var(--vms-border-strong)] px-2.5 font-mono-tech text-[var(--vms-text)]"
                />
              </div>
              <textarea
                rows={2}
                value={bmNote}
                onChange={(e) => setBmNote(e.target.value)}
                placeholder="Optional note..."
                className="w-full bg-[var(--vms-canvas)] border border-[var(--vms-border-strong)] p-2.5 text-[var(--vms-text)]"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-8 border border-[var(--vms-border-strong)] bg-[var(--vms-chrome)] px-3.5 text-[var(--vms-text)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-8 bg-[var(--vms-accent)] px-4 font-semibold text-[#061018] cursor-pointer"
                >
                  Save bookmark
                </button>
              </div>
            </form>
          </>
        )}

        {openModal === 'save-as' && (
          <>
            <div className="flex items-center justify-between border-b border-[var(--vms-border)] bg-[var(--vms-chrome)] px-4 py-3">
              <div className="flex items-center gap-2">
                <Save size={15} className="text-[var(--vms-accent)]" />
                <h2 className="font-display text-[14px] font-semibold text-[var(--vms-text)]">
                  Save Layout As
                </h2>
              </div>
              <button onClick={onClose} className="text-[var(--vms-text-muted)] hover:text-[var(--vms-text)] cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!saveAsName.trim()) return;
                onSaveLayoutAs(saveAsName.trim());
                onClose();
              }}
              className="p-4 space-y-3 text-[12px]"
            >
              <label className="block text-[var(--vms-text-muted)]">New layout name</label>
              <input
                autoFocus
                required
                value={saveAsName}
                onChange={(e) => setSaveAsName(e.target.value)}
                className="h-9 w-full bg-[var(--vms-canvas)] border border-[var(--vms-border-strong)] px-2.5 text-[var(--vms-text)]"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-8 border border-[var(--vms-border-strong)] bg-[var(--vms-chrome)] px-3.5 text-[var(--vms-text)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-8 bg-[var(--vms-accent)] px-4 font-semibold text-[#061018] cursor-pointer"
                >
                  Save copy
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
