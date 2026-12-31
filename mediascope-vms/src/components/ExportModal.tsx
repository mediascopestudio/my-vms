import React, { useMemo, useRef, useState } from 'react';
import { Download, FolderOpen, Image as ImageIcon, Layers, Move, Type, Upload, X } from 'lucide-react';
import { formatMinuteToTime } from '../data/seedData';
import type {
  AspectRatioMode,
  CameraItem,
  ExportRequest,
  ServerConfig,
  VmsRecordingPackage,
  VmsWatermarkConfig,
} from '../types/vms';

interface ExportModalProps {
  request: ExportRequest;
  camera: CameraItem | null;
  playbackCameras: CameraItem[];
  layoutName: string;
  layoutCellSpacing: number;
  layoutAspectRatio: AspectRatioMode;
  serverConfig: ServerConfig;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

type WatermarkPos = VmsWatermarkConfig['position'];
type ExportFormat = 'MP4' | 'MKV' | 'AVI' | 'WebM' | 'VMS';
type OverlayKey = 'logo' | 'stamp' | 'text';
interface OverlayCoord {
  xPct: number;
  yPct: number;
}

const RES_BITRATE_MB_PER_MIN: Record<string, number> = {
  Original: 32,
  '3840x2160': 58,
  '1920x1080': 26,
  '1280x720': 14,
  '640x480': 6,
};

function getPresetCoords(pos: Exclude<WatermarkPos, 'custom'>): Record<OverlayKey, OverlayCoord> {
  switch (pos) {
    case 'top-left':
      return {
        logo: { xPct: 3, yPct: 5 },
        stamp: { xPct: 3, yPct: 24 },
        text: { xPct: 3, yPct: 38 },
      };
    case 'top-right':
      return {
        logo: { xPct: 72, yPct: 5 },
        stamp: { xPct: 56, yPct: 24 },
        text: { xPct: 52, yPct: 38 },
      };
    case 'bottom-left':
      return {
        logo: { xPct: 3, yPct: 56 },
        stamp: { xPct: 3, yPct: 76 },
        text: { xPct: 3, yPct: 86 },
      };
    case 'center':
      return {
        logo: { xPct: 40, yPct: 26 },
        stamp: { xPct: 32, yPct: 48 },
        text: { xPct: 28, yPct: 60 },
      };
    case 'bottom-right':
    default:
      return {
        logo: { xPct: 72, yPct: 52 },
        stamp: { xPct: 56, yPct: 73 },
        text: { xPct: 50, yPct: 84 },
      };
  }
}

const FONT_OPTIONS = [
  { label: 'Segoe UI (Sans)', value: '"Segoe UI", system-ui, sans-serif' },
  { label: 'Arial', value: 'Arial, Helvetica, sans-serif' },
  { label: 'Consolas (Mono)', value: 'Consolas, "Courier New", monospace' },
  { label: 'Georgia (Serif)', value: 'Georgia, "Times New Roman", serif' },
  { label: 'Impact (Bold)', value: 'Impact, "Arial Black", sans-serif' },
  { label: 'Tahoma', value: 'Tahoma, Geneva, sans-serif' },
  { label: 'Verdana', value: 'Verdana, Geneva, sans-serif' },
];

const COLOR_SWATCHES = ['#ffffff', '#ffd43b', '#ff6b6b', '#53b8f2', '#40c057', '#11161c'];

function hexToRgba(hex: string, opacity: number): string {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  const r = Number.isFinite(num) ? (num >> 16) & 255 : 0;
  const g = Number.isFinite(num) ? (num >> 8) & 255 : 0;
  const b = Number.isFinite(num) ? num & 255 : 0;
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}

function minuteToInputTime(min: number): string {
  const clamped = Math.max(0, Math.min(1439.999, min));
  const totalSec = Math.floor(clamped * 60);
  const hh = Math.floor((totalSec / 3600) % 24);
  const mm = Math.floor((totalSec % 3600) / 60);
  const ss = totalSec % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

function inputTimeToMinute(val: string): number {
  const parts = val.split(':').map(Number);
  const hh = Number.isFinite(parts[0]) ? parts[0] : 0;
  const mm = Number.isFinite(parts[1]) ? parts[1] : 0;
  const ss = Number.isFinite(parts[2]) ? parts[2] : 0;
  return Math.max(0, Math.min(1439.99, hh * 60 + mm + ss / 60));
}

function sanitizeFileName(raw: string): string {
  return raw.trim().replace(/[<>:"/\\|?*]+/g, '-') || 'mediascope-export';
}

export function ExportModal({
  request,
  camera,
  playbackCameras,
  layoutName,
  layoutCellSpacing,
  layoutAspectRatio,
  serverConfig,
  onClose,
  onNotify,
}: ExportModalProps) {
  const initialFormat: ExportFormat = request.initialFormat ?? 'MP4';
  const defaultBaseName =
    initialFormat === 'VMS'
      ? `${(layoutName || 'playback').toLowerCase().replace(/\s+/g, '-')}-${request.date}`
      : `${(camera?.name || 'camera').toLowerCase().replace(/\s+/g, '-')}-${request.date}`;

  const [fileName, setFileName] = useState(defaultBaseName);
  const [outputDir, setOutputDir] = useState('C:\\MediaScope\\Exports\\');
  const [format, setFormat] = useState<ExportFormat>(initialFormat);
  const [scope, setScope] = useState<'single' | 'all'>(
    initialFormat === 'VMS' || (request.cameraIds && request.cameraIds.length > 1) ? 'all' : 'single'
  );
  const [date, setDate] = useState(request.date);
  const [startMin, setStartMin] = useState(request.startMinute);
  const [endMin, setEndMin] = useState(request.endMinute);
  const [resolution, setResolution] = useState('1920x1080');
  const [qualityPct, setQualityPct] = useState(85);

  // Overlay & Watermark controls
  const [includeTimestamp, setIncludeTimestamp] = useState(true);
  const [includeCamName, setIncludeCamName] = useState(true);
  const [watermarkText, setWatermarkText] = useState('CONFIDENTIAL · MEDIASCOPE');
  const [textSize, setTextSize] = useState(14);
  const [textFont, setTextFont] = useState(FONT_OPTIONS[0].value);
  const [textColor, setTextColor] = useState('#ffffff');
  const [textOpacity, setTextOpacity] = useState(0.95);
  const [bgEnabled, setBgEnabled] = useState(true);
  const [bgColor, setBgColor] = useState('#000000');
  const [bgOpacity, setBgOpacity] = useState(0.6);
  const [position, setPosition] = useState<WatermarkPos>('bottom-right');

  // Logo watermark controls
  const [logoDataUrl, setLogoDataUrl] = useState<string>('');
  const [logoSize, setLogoSize] = useState(48);
  const [logoOpacity, setLogoOpacity] = useState(0.88);

  // Independent drag-and-drop overlay positions (% of preview frame)
  const previewRef = useRef<HTMLDivElement>(null);
  const initialCoords = getPresetCoords('bottom-right');
  const [logoPos, setLogoPos] = useState<OverlayCoord>(initialCoords.logo);
  const [stampPos, setStampPos] = useState<OverlayCoord>(initialCoords.stamp);
  const [textPos, setTextPos] = useState<OverlayCoord>(initialCoords.text);
  const [draggingKey, setDraggingKey] = useState<OverlayKey | null>(null);
  const dragOffsetRef = useRef<{ dx: number; dy: number; wPct: number; hPct: number }>({
    dx: 0,
    dy: 0,
    wPct: 12,
    hPct: 10,
  });

  const applyPresetPosition = (next: WatermarkPos) => {
    setPosition(next);
    if (next === 'custom') return;
    const preset = getPresetCoords(next);
    setLogoPos(preset.logo);
    setStampPos(preset.stamp);
    setTextPos(preset.text);
  };

  const handleOverlayPointerDown = (key: OverlayKey, e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !previewRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    const frameRect = previewRef.current.getBoundingClientRect();
    const elRect = e.currentTarget.getBoundingClientRect();
    if (frameRect.width <= 0 || frameRect.height <= 0) return;
    dragOffsetRef.current = {
      dx: e.clientX - elRect.left,
      dy: e.clientY - elRect.top,
      wPct: (elRect.width / frameRect.width) * 100,
      hPct: (elRect.height / frameRect.height) * 100,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingKey(key);
    setPosition('custom');
  };

  const handleOverlayPointerMove = (key: OverlayKey, e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingKey !== key || !previewRef.current) return;
    const frameRect = previewRef.current.getBoundingClientRect();
    if (frameRect.width <= 0 || frameRect.height <= 0) return;
    const { dx, dy, wPct, hPct } = dragOffsetRef.current;
    const rawX = ((e.clientX - dx - frameRect.left) / frameRect.width) * 100;
    const rawY = ((e.clientY - dy - frameRect.top) / frameRect.height) * 100;
    const clampedX = Math.max(0, Math.min(Math.max(0, 100 - wPct), rawX));
    const clampedY = Math.max(0, Math.min(Math.max(0, 100 - hPct), rawY));
    const nextCoord = { xPct: Number(clampedX.toFixed(1)), yPct: Number(clampedY.toFixed(1)) };
    if (key === 'logo') setLogoPos(nextCoord);
    else if (key === 'stamp') setStampPos(nextCoord);
    else setTextPos(nextCoord);
  };

  const handleOverlayPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingKey && e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDraggingKey(null);
  };

  const activeDragCoord =
    draggingKey === 'logo' ? logoPos : draggingKey === 'stamp' ? stampPos : draggingKey === 'text' ? textPos : null;

  const selectedExportCameras = useMemo(() => {
    if (scope === 'all' && playbackCameras.length > 0) return playbackCameras;
    if (camera) return [camera];
    return playbackCameras.slice(0, 1);
  }, [scope, playbackCameras, camera]);

  const durationSec = Math.max(1, Math.round((endMin - startMin) * 60));
  const durationLabel =
    durationSec >= 3600
      ? `${(durationSec / 3600).toFixed(2)} hr`
      : durationSec >= 60
      ? `${Math.round(durationSec / 60)} min`
      : `${durationSec} sec`;

  const estSizeMb = useMemo(() => {
    if (format === 'VMS') return Math.max(1, Math.round(selectedExportCameras.length * 0.25 + 1));
    const base = RES_BITRATE_MB_PER_MIN[resolution] ?? 22;
    const mins = Math.max(0.1, durationSec / 60);
    return Math.max(1, Math.round(mins * base * (qualityPct / 100) * selectedExportCameras.length));
  }, [format, durationSec, resolution, qualityPct, selectedExportCameras.length]);

  const handleChooseDirectory = async () => {
    const win = window as unknown as {
      showDirectoryPicker?: () => Promise<{ name: string }>;
    };
    if (typeof win.showDirectoryPicker === 'function') {
      try {
        const handle = await win.showDirectoryPicker();
        if (handle?.name) {
          setOutputDir(`Selected Folder: ${handle.name}\\`);
          onNotify(`Export folder set to "${handle.name}"`);
        }
      } catch {
        // User cancelled directory picker
      }
      return;
    }
    onNotify('Type your Windows folder path directly (e.g. D:\\Recordings\\Exports\\).');
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setLogoDataUrl(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const handleExport = () => {
    const safeName = sanitizeFileName(fileName);
    const overlays: VmsWatermarkConfig = {
      includeTimestamp,
      includeCamName,
      watermarkText,
      textSize,
      textFont,
      textColor,
      textOpacity,
      bgEnabled,
      bgColor,
      bgOpacity,
      logoDataUrl: logoDataUrl || undefined,
      logoSize,
      logoOpacity,
      position,
      textPos,
      logoPos,
      stampPos,
    };

    if (format === 'VMS') {
      const vmsPackage: VmsRecordingPackage = {
        format: 'mediascope-vms-archive',
        version: 1,
        fileName: `${safeName}.vms`,
        outputDirectory: outputDir,
        exportedAt: new Date().toISOString(),
        layoutName,
        date,
        startMinute: startMin,
        endMinute: endMin,
        playheadMinute: request.playheadMinute ?? startMin,
        startTime: formatMinuteToTime(startMin),
        endTime: formatMinuteToTime(endMin),
        cameras: selectedExportCameras.map((c) => ({
          id: c.id,
          name: c.name,
          group: c.group,
          serverId: c.serverId,
          serverName: c.serverName,
          deviceType: c.deviceType,
          online: c.online,
          recording: c.recording,
          recordingMode: c.recordingMode,
          brand: c.brand,
          model: c.model,
          protocol: c.protocol,
          address: c.address,
          port: c.port,
          channel: c.channel,
          streamUrl: c.streamUrl,
          subStreamUrl: c.subStreamUrl,
          resolution: c.resolution,
          subResolution: c.subResolution,
          codec: c.codec,
          fps: c.fps,
          subFps: c.subFps,
          imageUrl: c.imageUrl,
          hasPtz: c.hasPtz,
          audioEnabled: c.audioEnabled,
        })),
        layout: {
          cellSpacing: layoutCellSpacing,
          aspectRatio: layoutAspectRatio,
        },
        overlays,
      };

      const blob = new Blob([JSON.stringify(vmsPackage, null, 2)], {
        type: 'application/octet-stream',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeName}.vms`;
      a.click();
      URL.revokeObjectURL(url);

      onNotify(
        `Saved "${safeName}.vms" with ${selectedExportCameras.length} camera${selectedExportCameras.length === 1 ? '' : 's'} (${formatMinuteToTime(startMin)}–${formatMinuteToTime(endMin)}). Open it anytime to restore playback.`
      );
      onClose();
      return;
    }

    const job = {
      fileName: `${safeName}.${format.toLowerCase()}`,
      outputDirectory: outputDir,
      serverApi: serverConfig.apiBaseUrl,
      scope,
      cameras: selectedExportCameras.map((c) => ({ id: c.id, name: c.name })),
      date,
      startTime: formatMinuteToTime(startMin),
      endTime: formatMinuteToTime(endMin),
      durationSeconds: durationSec,
      resolution,
      format,
      qualityPct,
      estimatedSizeMb: estSizeMb,
      overlays,
    };

    const blob = new Blob([JSON.stringify(job, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName}.${format.toLowerCase()}.export.json`;
    a.click();
    URL.revokeObjectURL(url);

    onNotify(
      `Export queued: ${safeName}.${format.toLowerCase()} → ${outputDir} (${durationLabel} · ${selectedExportCameras.length} cam · ~${estSizeMb} MB).`
    );
    onClose();
  };

  const extLabel = format === 'VMS' ? '.vms' : `.${format.toLowerCase()}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="flex w-full max-w-[1160px] max-h-[92vh] lg:h-[86vh] flex-col overflow-hidden border border-[var(--vms-border-strong)] bg-[var(--vms-panel)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--vms-border)] bg-[var(--vms-chrome)] px-4 py-3">
          <div className="flex items-center gap-2">
            <Download size={15} className="text-[var(--vms-accent)]" />
            <h2 className="font-display text-[14px] font-semibold text-[var(--vms-text)]">
              Export Footage · {scope === 'all' ? `${selectedExportCameras.length} Playback Cameras` : camera?.name ?? 'Camera'}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="text-[var(--vms-text-muted)] hover:text-[var(--vms-text)] cursor-pointer"
            aria-label="Close export dialog"
          >
            <X size={16} />
          </button>
        </div>

        {/* Split Body: Fixed Video Preview (Left) + Scrollable Controls (Right) */}
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row overflow-hidden text-[12px]">
          {/* LEFT: Always-Visible Live Draggable Video Preview */}
          <div className="flex shrink-0 lg:shrink lg:flex-1 min-w-0 flex-col justify-center gap-3 bg-[#0e1217] p-4 border-b lg:border-b-0 lg:border-r border-[var(--vms-border)]">
            <div
              ref={previewRef}
              className="relative aspect-video w-full max-h-[60vh] overflow-hidden bg-black border border-[var(--vms-border-strong)] select-none shadow-xl"
            >
              {scope === 'all' && selectedExportCameras.length > 1 ? (
                <div
                  className={`grid h-full w-full gap-0.5 bg-[#0f1318] ${
                    selectedExportCameras.length <= 2
                      ? 'grid-cols-2'
                      : selectedExportCameras.length <= 4
                      ? 'grid-cols-2 grid-rows-2'
                      : 'grid-cols-3 grid-rows-2'
                  }`}
                >
                  {selectedExportCameras.slice(0, 6).map((cam) => (
                    <div key={cam.id} className="relative overflow-hidden bg-black">
                      {cam.imageUrl ? (
                        <img src={cam.imageUrl} alt={cam.name} className="h-full w-full object-cover opacity-85 pointer-events-none" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[10px] text-[#6b7888]">
                          {cam.name}
                        </div>
                      )}
                      <span className="absolute bottom-1 left-1 bg-black/70 px-1 text-[9px] text-white pointer-events-none">
                        {cam.name}
                      </span>
                    </div>
                  ))}
                </div>
              ) : camera?.imageUrl ? (
                <img
                  src={camera.imageUrl}
                  alt={camera.name}
                  className="h-full w-full object-cover opacity-90 pointer-events-none"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-[var(--vms-text-dim)]">
                  <ImageIcon size={32} />
                </div>
              )}

              {/* Draggable Logo Watermark */}
              {logoDataUrl && (
                <div
                  onPointerDown={(e) => handleOverlayPointerDown('logo', e)}
                  onPointerMove={(e) => handleOverlayPointerMove('logo', e)}
                  onPointerUp={handleOverlayPointerUp}
                  onPointerCancel={handleOverlayPointerUp}
                  style={{ left: `${logoPos.xPct}%`, top: `${logoPos.yPct}%` }}
                  title="Drag logo to reposition anywhere on the video"
                  className={`absolute z-20 p-0.5 transition-shadow ${
                    draggingKey === 'logo'
                      ? 'cursor-grabbing ring-1 ring-dashed ring-[#53b8f2] bg-[#53b8f2]/15'
                      : 'cursor-grab hover:ring-1 hover:ring-dashed hover:ring-white/75'
                  }`}
                >
                  <img
                    src={logoDataUrl}
                    alt="Watermark logo preview"
                    draggable={false}
                    style={{ height: `${logoSize}px`, opacity: logoOpacity }}
                    className="pointer-events-none w-auto max-w-[260px] object-contain"
                  />
                </div>
              )}

              {/* Draggable Date / Time & Camera Name Stamp */}
              {(includeCamName || includeTimestamp) && (
                <div
                  onPointerDown={(e) => handleOverlayPointerDown('stamp', e)}
                  onPointerMove={(e) => handleOverlayPointerMove('stamp', e)}
                  onPointerUp={handleOverlayPointerUp}
                  onPointerCancel={handleOverlayPointerUp}
                  style={{ left: `${stampPos.xPct}%`, top: `${stampPos.yPct}%` }}
                  title="Drag timestamp to reposition anywhere on the video"
                  className={`absolute z-20 bg-black/65 px-2 py-0.5 font-mono-tech text-[10px] text-white whitespace-nowrap ${
                    draggingKey === 'stamp'
                      ? 'cursor-grabbing ring-1 ring-dashed ring-[#53b8f2]'
                      : 'cursor-grab hover:ring-1 hover:ring-dashed hover:ring-white/75'
                  }`}
                >
                  {includeCamName ? (scope === 'all' ? `${selectedExportCameras.length} Cameras (${layoutName})` : camera?.name) : ''}
                  {includeCamName && includeTimestamp ? ' · ' : ''}
                  {includeTimestamp ? `${date} ${formatMinuteToTime(startMin)}` : ''}
                </div>
              )}

              {/* Draggable Styled Text Watermark */}
              {watermarkText.trim() && (
                <div
                  onPointerDown={(e) => handleOverlayPointerDown('text', e)}
                  onPointerMove={(e) => handleOverlayPointerMove('text', e)}
                  onPointerUp={handleOverlayPointerUp}
                  onPointerCancel={handleOverlayPointerUp}
                  style={{
                    left: `${textPos.xPct}%`,
                    top: `${textPos.yPct}%`,
                    fontFamily: textFont,
                    fontSize: `${textSize}px`,
                    lineHeight: 1.25,
                    color: hexToRgba(textColor, textOpacity),
                    backgroundColor: bgEnabled ? hexToRgba(bgColor, bgOpacity) : 'transparent',
                    padding: bgEnabled ? '3px 8px' : '2px 4px',
                    textShadow: bgEnabled ? 'none' : '0 1px 3px rgba(0,0,0,0.85)',
                  }}
                  title="Drag watermark text to reposition anywhere on the video"
                  className={`absolute z-20 font-semibold tracking-wide whitespace-nowrap ${
                    draggingKey === 'text'
                      ? 'cursor-grabbing ring-1 ring-dashed ring-[#53b8f2]'
                      : 'cursor-grab hover:ring-1 hover:ring-dashed hover:ring-white/75'
                  }`}
                >
                  {watermarkText}
                </div>
              )}

              {/* Drag hint / live coordinates badge */}
              <div className="pointer-events-none absolute left-2 top-2 z-30 flex items-center gap-1.5 bg-black/75 border border-white/15 px-2 py-0.5 text-[10px] text-[#cfd8e3]">
                <Move size={10} className="text-[#53b8f2]" />
                {activeDragCoord ? (
                  <span className="font-mono-tech tabular-nums text-[#79b8ff]">
                    {draggingKey?.toUpperCase()} · X: {Math.round(activeDragCoord.xPct)}% · Y: {Math.round(activeDragCoord.yPct)}%
                  </span>
                ) : (
                  <span>Drag text, logo, or time to move</span>
                )}
              </div>

              <div className="pointer-events-none absolute right-2 top-2 z-30 bg-black/75 border border-white/15 px-2 py-0.5 font-mono-tech text-[10px] text-[#9fb0c3]">
                Live Preview · {format}
              </div>
            </div>

            {/* Compact Export Summary Strip Under Preview */}
            <div className="flex flex-wrap items-center justify-between gap-2 border border-[var(--vms-border)] bg-[#141920] px-3 py-2 text-[11px]">
              <div className="min-w-0 truncate text-[#cfd8e3]">
                <span className="text-[#7e8e9f]">Output: </span>
                <span className="font-mono-tech text-white">{sanitizeFileName(fileName)}{extLabel}</span>
              </div>
              <div className="flex items-center gap-3 font-mono-tech text-[10px] text-[#8fa1b5]">
                <span>{date}</span>
                <span>{formatMinuteToTime(startMin)} – {formatMinuteToTime(endMin)}</span>
                <span className="text-[#53b8f2]">{durationLabel}</span>
              </div>
            </div>

            {format === 'VMS' && (
              <div className="border border-[#2ea8e6]/35 bg-[#13202b] px-3 py-2 text-[11px] text-[#a9d9f5]">
                Saves a portable <strong>.vms</strong> playback file remembering all{' '}
                <strong>{selectedExportCameras.length}</strong> camera{selectedExportCameras.length === 1 ? '' : 's'}, exact date{' '}
                <span className="font-mono-tech">{date}</span>, and range{' '}
                <span className="font-mono-tech">
                  {formatMinuteToTime(startMin)} – {formatMinuteToTime(endMin)}
                </span>
                . Open it via <strong>Menu → Browse Local / .VMS Files</strong> to restore playback.
              </div>
            )}
          </div>

          {/* RIGHT: Independently Scrollable Controls Panel */}
          <div className="flex-1 lg:flex-none lg:w-[410px] shrink-0 overflow-y-auto vms-scroll bg-[var(--vms-panel)] p-4 space-y-4">
            {/* Output File & Directory */}
            <div className="space-y-2.5">
              <div>
                <label className="mb-1 block text-[11px] text-[var(--vms-text-muted)]">File name</label>
                <div className="flex">
                  <input
                    value={fileName}
                    onChange={(e) => setFileName(e.target.value)}
                    placeholder="incident-export"
                    className="h-8 flex-1 min-w-0 bg-[var(--vms-canvas)] border border-r-0 border-[var(--vms-border-strong)] px-2.5 text-[11px] text-[var(--vms-text)] outline-none focus:border-[var(--vms-accent)]"
                  />
                  <span className="flex h-8 items-center border border-[var(--vms-border-strong)] bg-[var(--vms-chrome)] px-2 font-mono-tech text-[11px] text-[#53b8f2]">
                    {extLabel}
                  </span>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-[var(--vms-text-muted)]">Save directory / folder</label>
                <div className="flex gap-1.5">
                  <input
                    value={outputDir}
                    onChange={(e) => setOutputDir(e.target.value)}
                    placeholder="C:\MediaScope\Exports\"
                    className="h-8 flex-1 min-w-0 bg-[var(--vms-canvas)] border border-[var(--vms-border-strong)] px-2 font-mono-tech text-[11px] text-[var(--vms-text)] outline-none focus:border-[var(--vms-accent)]"
                  />
                  <button
                    type="button"
                    onClick={() => void handleChooseDirectory()}
                    className="flex h-8 shrink-0 items-center gap-1 border border-[var(--vms-border-strong)] bg-[var(--vms-chrome)] px-2 text-[11px] text-[var(--vms-text)] hover:border-[var(--vms-accent)] cursor-pointer"
                    title="Choose destination folder"
                  >
                    <FolderOpen size={12} />
                    Browse
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[11px] text-[var(--vms-text-muted)]">Format</label>
                  <select
                    value={format}
                    onChange={(e) => {
                      const next = e.target.value as ExportFormat;
                      setFormat(next);
                      if (next === 'VMS') setScope('all');
                    }}
                    className="h-8 w-full bg-[var(--vms-canvas)] border border-[var(--vms-border-strong)] px-2 text-[11px] text-[var(--vms-text)]"
                  >
                    <option value="MP4">MP4 (Video)</option>
                    <option value="MKV">MKV</option>
                    <option value="AVI">AVI</option>
                    <option value="WebM">WebM</option>
                    <option value="VMS">.VMS Archive</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] text-[var(--vms-text-muted)]">Cameras</label>
                  <div className="grid grid-cols-2 gap-1 h-8">
                    <button
                      type="button"
                      onClick={() => setScope('single')}
                      className={`border text-[10px] cursor-pointer ${
                        scope === 'single'
                          ? 'border-[var(--vms-accent)] bg-[var(--vms-accent)]/20 text-white font-semibold'
                          : 'border-[var(--vms-border-strong)] bg-[var(--vms-canvas)] text-[var(--vms-text-muted)] hover:text-white'
                      }`}
                    >
                      1 Cam
                    </button>
                    <button
                      type="button"
                      onClick={() => setScope('all')}
                      className={`flex items-center justify-center gap-1 border text-[10px] cursor-pointer ${
                        scope === 'all'
                          ? 'border-[var(--vms-accent)] bg-[var(--vms-accent)]/20 text-white font-semibold'
                          : 'border-[var(--vms-border-strong)] bg-[var(--vms-canvas)] text-[var(--vms-text-muted)] hover:text-white'
                      }`}
                    >
                      <Layers size={10} />
                      All ({playbackCameras.length})
                    </button>
                  </div>
                </div>
              </div>

              {format !== 'VMS' && (
                <div>
                  <label className="mb-1 flex justify-between text-[11px] text-[var(--vms-text-muted)]">
                    <span>Resolution &amp; Quality</span>
                    <span className="font-mono-tech text-[var(--vms-accent)]">~{estSizeMb} MB</span>
                  </label>
                  <div className="flex h-8 items-center gap-2 border border-[var(--vms-border-strong)] bg-[var(--vms-canvas)] px-2">
                    <select
                      value={resolution}
                      onChange={(e) => setResolution(e.target.value)}
                      className="bg-transparent font-mono-tech text-[10px] text-[var(--vms-text)] outline-none"
                    >
                      <option value="Original">Original</option>
                      <option value="3840x2160">4K</option>
                      <option value="1920x1080">1080p</option>
                      <option value="1280x720">720p</option>
                      <option value="640x480">480p</option>
                    </select>
                    <input
                      type="range"
                      min={25}
                      max={100}
                      value={qualityPct}
                      onChange={(e) => setQualityPct(Number(e.target.value))}
                      className="min-w-0 flex-1 accent-[var(--vms-accent)] cursor-pointer"
                    />
                    <span className="font-mono-tech text-[10px] text-[#9fb0c3]">{qualityPct}%</span>
                  </div>
                </div>
              )}
            </div>

            {/* Date & Time Range (HH:MM:SS) */}
            <div className="border-t border-[var(--vms-border)] pt-3 space-y-2">
              <div className="text-[11px] font-semibold text-[var(--vms-text)]">Time Range</div>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="h-8 w-full bg-[var(--vms-canvas)] border border-[var(--vms-border-strong)] px-2 text-[11px] text-[var(--vms-text)]"
              />
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[10px] text-[var(--vms-text-muted)]">Start</label>
                  <input
                    type="time"
                    step="1"
                    value={minuteToInputTime(startMin)}
                    onChange={(e) => {
                      const val = inputTimeToMinute(e.target.value);
                      setStartMin(Math.min(val, endMin - 1 / 60));
                    }}
                    className="h-8 w-full bg-[var(--vms-canvas)] border border-[var(--vms-border-strong)] px-2 font-mono-tech text-[11px] text-[var(--vms-text)]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] text-[var(--vms-text-muted)]">End</label>
                  <input
                    type="time"
                    step="1"
                    value={minuteToInputTime(endMin)}
                    onChange={(e) => {
                      const val = inputTimeToMinute(e.target.value);
                      setEndMin(Math.max(startMin + 1 / 60, val));
                    }}
                    className="h-8 w-full bg-[var(--vms-canvas)] border border-[var(--vms-border-strong)] px-2 font-mono-tech text-[11px] text-[var(--vms-text)]"
                  />
                </div>
              </div>
            </div>

            {/* Watermark Text & Styling */}
            <div className="border-t border-[var(--vms-border)] pt-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--vms-text)]">
                  <Type size={12} className="text-[var(--vms-accent)]" />
                  Text Watermark &amp; Overlays
                </div>
                <div className="flex items-center gap-3 text-[10px]">
                  <label className="flex cursor-pointer items-center gap-1 text-[var(--vms-text)]">
                    <input
                      type="checkbox"
                      checked={includeTimestamp}
                      onChange={(e) => setIncludeTimestamp(e.target.checked)}
                      className="accent-[var(--vms-accent)]"
                    />
                    Time
                  </label>
                  <label className="flex cursor-pointer items-center gap-1 text-[var(--vms-text)]">
                    <input
                      type="checkbox"
                      checked={includeCamName}
                      onChange={(e) => setIncludeCamName(e.target.checked)}
                      className="accent-[var(--vms-accent)]"
                    />
                    Camera
                  </label>
                </div>
              </div>

              <input
                value={watermarkText}
                onChange={(e) => setWatermarkText(e.target.value)}
                placeholder="Optional watermark text"
                className="h-8 w-full bg-[var(--vms-canvas)] border border-[var(--vms-border-strong)] px-2.5 text-[11px] text-[var(--vms-text)]"
              />

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[10px] text-[var(--vms-text-muted)]">Font</label>
                  <select
                    value={textFont}
                    onChange={(e) => setTextFont(e.target.value)}
                    className="h-8 w-full bg-[var(--vms-canvas)] border border-[var(--vms-border-strong)] px-1.5 text-[11px] text-[var(--vms-text)]"
                  >
                    {FONT_OPTIONS.map((f) => (
                      <option key={f.label} value={f.value}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 flex items-center justify-between text-[10px] text-[var(--vms-text-muted)]">
                    <span>Quick position</span>
                    {position === 'custom' && (
                      <button
                        type="button"
                        onClick={() => applyPresetPosition('bottom-right')}
                        className="text-[#53b8f2] hover:underline cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </label>
                  <select
                    value={position}
                    onChange={(e) => applyPresetPosition(e.target.value as WatermarkPos)}
                    className="h-8 w-full bg-[var(--vms-canvas)] border border-[var(--vms-border-strong)] px-1.5 text-[11px] text-[var(--vms-text)]"
                  >
                    <option value="top-left">Top Left</option>
                    <option value="top-right">Top Right</option>
                    <option value="bottom-left">Bottom Left</option>
                    <option value="bottom-right">Bottom Right</option>
                    <option value="center">Center</option>
                    <option value="custom">Custom (Dragged)</option>
                  </select>
                </div>
              </div>

              {/* Size, Opacity & Color */}
              <div className="space-y-2 bg-[#151a20] border border-[var(--vms-border)] p-2.5">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="flex justify-between text-[10px] text-[var(--vms-text-muted)]">
                      <span>Text size</span>
                      <span className="font-mono-tech text-[var(--vms-accent)]">{textSize}px</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={44}
                      value={textSize}
                      onChange={(e) => setTextSize(Number(e.target.value))}
                      className="w-full accent-[var(--vms-accent)] cursor-pointer"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] text-[var(--vms-text-muted)]">
                      <span>Text opacity</span>
                      <span className="font-mono-tech text-[var(--vms-accent)]">{Math.round(textOpacity * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.05}
                      value={textOpacity}
                      onChange={(e) => setTextOpacity(Number(e.target.value))}
                      className="w-full accent-[var(--vms-accent)] cursor-pointer"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[10px] text-[var(--vms-text-muted)]">Text color</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={textColor}
                      onChange={(e) => setTextColor(e.target.value)}
                      className="h-7 w-9 shrink-0 cursor-pointer border border-[var(--vms-border-strong)] bg-transparent p-0"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {COLOR_SWATCHES.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => setTextColor(hex)}
                          style={{ backgroundColor: hex }}
                          className={`h-4 w-4 border cursor-pointer ${
                            textColor.toLowerCase() === hex ? 'border-[#53b8f2] scale-110' : 'border-white/25'
                          }`}
                          title={hex}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Text Background Box */}
              <div className="bg-[#151a20] border border-[var(--vms-border)] p-2.5 space-y-2">
                <label className="flex cursor-pointer items-center gap-2 text-[11px] text-[var(--vms-text)]">
                  <input
                    type="checkbox"
                    checked={bgEnabled}
                    onChange={(e) => setBgEnabled(e.target.checked)}
                    className="accent-[var(--vms-accent)]"
                  />
                  Text background box
                </label>
                <div className={`flex items-center gap-3 ${!bgEnabled ? 'opacity-40 pointer-events-none' : ''}`}>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] text-[var(--vms-text-muted)]">Color</span>
                    <input
                      type="color"
                      value={bgColor}
                      onChange={(e) => setBgColor(e.target.value)}
                      className="h-7 w-8 cursor-pointer border border-[var(--vms-border-strong)] bg-transparent p-0"
                    />
                  </div>
                  <div className="flex-1">
                    <div className="flex justify-between text-[10px] text-[var(--vms-text-muted)]">
                      <span>Opacity</span>
                      <span className="font-mono-tech">{Math.round(bgOpacity * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={bgOpacity}
                      onChange={(e) => setBgOpacity(Number(e.target.value))}
                      className="w-full accent-[var(--vms-accent)] cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Logo Watermark */}
            <div className="border-t border-[var(--vms-border)] pt-3">
              <div className="bg-[#151a20] border border-[var(--vms-border)] p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[var(--vms-text)]">Logo Watermark</span>
                  <div className="flex items-center gap-2">
                    <label className="flex h-7 cursor-pointer items-center gap-1 border border-[var(--vms-border-strong)] bg-[var(--vms-chrome)] px-2 text-[10px] text-[var(--vms-text)] hover:border-[var(--vms-accent)]">
                      <Upload size={11} />
                      <span>{logoDataUrl ? 'Replace' : 'Upload logo'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleLogoUpload}
                        className="hidden"
                      />
                    </label>
                    {logoDataUrl && (
                      <button
                        type="button"
                        onClick={() => setLogoDataUrl('')}
                        className="text-[10px] text-red-400 hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>

                <div className={`grid grid-cols-2 gap-3 ${!logoDataUrl ? 'opacity-40 pointer-events-none' : ''}`}>
                  <div>
                    <div className="flex justify-between text-[10px] text-[var(--vms-text-muted)]">
                      <span>Logo size</span>
                      <span className="font-mono-tech">{logoSize}px</span>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={160}
                      value={logoSize}
                      onChange={(e) => setLogoSize(Number(e.target.value))}
                      className="w-full accent-[var(--vms-accent)] cursor-pointer"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] text-[var(--vms-text-muted)]">
                      <span>Logo opacity</span>
                      <span className="font-mono-tech">{Math.round(logoOpacity * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.05}
                      value={logoOpacity}
                      onChange={(e) => setLogoOpacity(Number(e.target.value))}
                      className="w-full accent-[var(--vms-accent)] cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between border-t border-[var(--vms-border)] bg-[var(--vms-chrome)] px-4 py-3 text-[12px]">
          <span className="font-mono-tech text-[11px] text-[var(--vms-text-muted)]">
            {durationLabel} · {selectedExportCameras.length} cam · {format === 'VMS' ? '.VMS Package' : `${resolution} ${format}`} · ~{estSizeMb} MB
          </span>
          <div className="flex gap-2">
            <button
              onClick={onClose}
              className="h-8 border border-[var(--vms-border-strong)] bg-[var(--vms-panel)] px-3.5 text-[var(--vms-text)] hover:border-white/40 cursor-pointer"
            >
              Cancel
            </button>
            <button
              onClick={handleExport}
              className="flex h-8 items-center gap-1.5 bg-[var(--vms-accent)] px-4 font-semibold text-[#061018] hover:brightness-110 cursor-pointer"
            >
              <Download size={13} />
              {format === 'VMS' ? 'Save .vms Archive' : `Export ${format}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
