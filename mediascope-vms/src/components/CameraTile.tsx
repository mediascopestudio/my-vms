import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Bookmark,
  Camera,
  Crosshair,
  Download,
  Info,
  Loader2,
  Lock,
  MapPin,
  Maximize2,
  Minimize2,
  Minus,
  Move,
  Plus,
  RotateCw,
  Scan,
  ScanSearch,
  SlidersHorizontal,
  Stethoscope,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from 'lucide-react';
import { getAdaptiveProfile } from '../data/seedData';
import { getGo2RtcStreamUrl } from '../services/vmsApi';
import { captureCameraTileFrame } from '../utils/frameCapture';
import type {
  AspectRatioMode,
  CameraItem,
  HotspotItem,
  PtzBackendType,
  PtzState,
  ServerConfig,
  VmsSettings,
} from '../types/vms';

export interface ExternalTrackTarget {
  xPct: number;
  yPct: number;
  wPct: number;
  hPct: number;
  label: string;
}

interface CameraTileProps {
  slotIndex: number;
  camera: CameraItem;
  selected: boolean;
  multiSelected?: boolean;
  isSolo: boolean;
  canModifyLayout: boolean;
  mode: 'live' | 'playback';
  clockLabel: string;
  settings: VmsSettings;
  aspectRatio: AspectRatioMode;
  ptz: PtzState;
  ptzActive?: boolean;
  ptzBackend?: PtzBackendType;
  motionActive: boolean;
  muted: boolean;
  dragOver: boolean;
  compact: boolean;
  watermarkText?: string;
  serverConfig?: ServerConfig;
  externalTrackTarget?: ExternalTrackTarget | null;
  onClearExternalTrack?: () => void;
  onSelect: (e: React.MouseEvent) => void;
  onToggleSolo: () => void;
  onRemoveFromSlot: () => void;
  onToggleMotion: () => void;
  onToggleMute: () => void;
  onToggleInfoHud: () => void;
  onRotate: () => void;
  onOpenEnhancement: () => void;
  onOpenDiagnostics: () => void;
  onClickHotspot: (hotspot: HotspotItem) => void;
  onZoomPtz: (delta: number) => void;
  onPanPtz: (dx: number, dy: number) => void;
  onResetPtz: () => void;
  onAreaZoom?: (xPct: number, yPct: number, wPct: number, hPct: number) => void;
  onTogglePtzActive?: () => void;
  onOpenAiSearch?: () => void;
  onBookmark: () => void;
  onExportCamera: () => void;
  onSnapshot: (camera: CameraItem) => void;
  onDragStartTile: () => void;
  onDragOverTile: (e: React.DragEvent) => void;
  onDragLeaveTile: () => void;
  onDropOnTile: () => void;
  onContextMenuTile?: (e: React.MouseEvent, camera: CameraItem) => void;
}

const isVideoUrl = (url: string) => /\.(mp4|webm|ogg|m3u8)(\?|$)/i.test(url);

const ASPECT_CLASS: Record<AspectRatioMode, string> = {
  auto: 'w-full h-full',
  fill: 'w-full h-full',
  '16:9': 'aspect-video max-w-full max-h-full',
  '4:3': 'aspect-[4/3] max-w-full max-h-full',
  '1:1': 'aspect-square max-w-full max-h-full',
};

const TICK_INDICES = Array.from({ length: 41 }, (_, i) => i - 20);

export function CameraTile({
  camera,
  selected,
  multiSelected = false,
  isSolo,
  canModifyLayout,
  mode,
  clockLabel,
  settings,
  aspectRatio,
  ptz,
  ptzActive = false,
  ptzBackend = 'digital',
  motionActive,
  muted,
  dragOver,
  compact,
  watermarkText,
  serverConfig,
  externalTrackTarget = null,
  onClearExternalTrack,
  onSelect,
  onToggleSolo,
  onRemoveFromSlot,
  onToggleMotion,
  onToggleMute,
  onToggleInfoHud,
  onRotate,
  onOpenEnhancement,
  onOpenDiagnostics,
  onClickHotspot,
  onZoomPtz,
  onPanPtz,
  onResetPtz,
  onAreaZoom,
  onTogglePtzActive,
  onOpenAiSearch,
  onBookmark,
  onExportCamera,
  onSnapshot,
  onDragStartTile,
  onDragOverTile,
  onDragLeaveTile,
  onDropOnTile,
  onContextMenuTile,
}: CameraTileProps) {
  const [imgError, setImgError] = useState(false);
  const [liveStreamError, setLiveStreamError] = useState(false);
  const [dewarpOn, setDewarpOn] = useState(Boolean(camera.fisheyeDewarp || camera.dewarp?.enabled));
  const [dewarpMode, setDewarpMode] = useState<90 | 180 | 360>(camera.dewarp?.mode ?? 180);

  const viewportRef = useRef<HTMLDivElement>(null);

  // Nx Witness Constant Crosshair PTZ Overlay + Proportional Speed Arrow State
  const [joyVector, setJoyVector] = useState<{ pan: number; tilt: number; speed: number; pull: number }>({
    pan: 0,
    tilt: 0,
    speed: 0,
    pull: 0,
  });
  const [joyDragging, setJoyDragging] = useState(false);
  const [zoomAction, setZoomAction] = useState<'in' | 'out' | null>(null);
  const [ptzLensStatus, setPtzLensStatus] = useState<string | null>(null);
  const joyVelRef = useRef({ pan: 0, tilt: 0, zoom: 0 });
  const lastNetRef = useRef(0);
  const zoomHoldRef = useRef(0);
  const wheelStopTimerRef = useRef<number | null>(null);
  const keySpeedRef = useRef(0.18);
  const keyHoldTimerRef = useRef<number | null>(null);

  // 1:1 Drag-to-pan state for digitally zoomed fixed cameras
  const [digitalPanning, setDigitalPanning] = useState(false);
  const panDragLastRef = useRef<{ x: number; y: number } | null>(null);

  // Shift+Drag Area Zoom & AI Target Tracking Selection State
  const [shiftHeld, setShiftHeld] = useState(false);
  const [trackArming, setTrackArming] = useState(false);
  const [trackAnalyzing, setTrackAnalyzing] = useState(false);
  const [trackError, setTrackError] = useState<string | null>(null);
  const [dragBox, setDragBox] = useState<{
    kind: 'zoom' | 'track';
    startX: number;
    startY: number;
    currX: number;
    currY: number;
  } | null>(null);

  const [trackedTarget, setTrackedTarget] = useState<{
    xPct: number;
    yPct: number;
    wPct: number;
    hPct: number;
    label: string;
    detail?: string;
    vx: number;
    vy: number;
  } | null>(null);

  // Accept AI search jump-and-track target
  useEffect(() => {
    if (!externalTrackTarget) return;
    setTrackedTarget({
      xPct: externalTrackTarget.xPct,
      yPct: externalTrackTarget.yPct,
      wPct: Math.max(12, externalTrackTarget.wPct),
      hPct: Math.max(16, externalTrackTarget.hPct),
      label: externalTrackTarget.label,
      vx: externalTrackTarget.xPct > 50 ? -0.35 : 0.35,
      vy: 0,
    });
    if (ptzBackend !== 'digital') {
      postPtzCommand('track', {
        xPct: externalTrackTarget.xPct,
        yPct: externalTrackTarget.yPct,
        wPct: Math.max(12, externalTrackTarget.wPct),
        hPct: Math.max(16, externalTrackTarget.hPct),
      });
    }
    onClearExternalTrack?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalTrackTarget]);

  const postPtzCommand = useCallback(
    (path: string, body: Record<string, unknown>) => {
      if (!serverConfig?.connected || !serverConfig.apiBaseUrl || ptzBackend === 'digital') return;
      const base = serverConfig.apiBaseUrl.replace(/\/+$/, '');
      fetch(`${base}/cameras/${camera.id}/ptz/${path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(serverConfig.authToken ? { Authorization: `Bearer ${serverConfig.authToken}` } : {}),
        },
        body: JSON.stringify(body),
      }).catch(() => {});
    },
    [serverConfig, camera.id, ptzBackend]
  );

  // Smooth 60fps loop sending optical PTZ camera lens commands ONLY (never digital CSS zoom/pan)
  useEffect(() => {
    let rafId = 0;
    const tick = (now: number) => {
      const v = joyVelRef.current;
      const zHold = zoomHoldRef.current;

      if (Math.abs(v.pan) > 0.04 || Math.abs(v.tilt) > 0.04 || zHold !== 0) {
        if (now - lastNetRef.current >= 120) {
          lastNetRef.current = now;
          if (ptzBackend !== 'digital') {
            postPtzCommand('move', {
              pan: Number(v.pan.toFixed(3)),
              tilt: Number(v.tilt.toFixed(3)),
              zoom: Number(zHold.toFixed(3)),
            });
          }
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      if (wheelStopTimerRef.current) window.clearTimeout(wheelStopTimerRef.current);
      if (keyHoldTimerRef.current) window.clearInterval(keyHoldTimerRef.current);
    };
  }, [postPtzCommand, ptzBackend]);

  // Smooth AI target tracking loop steering optical PTZ lens toward locked target
  useEffect(() => {
    if (!trackedTarget || !camera.online) return;
    const id = window.setInterval(() => {
      setTrackedTarget((prev) => {
        if (!prev) return null;
        const nextX = prev.xPct + prev.vx;
        const nextY = prev.yPct + prev.vy;
        const vx = nextX < 18 || nextX > 82 ? -prev.vx : prev.vx;
        const vy = nextY < 20 || nextY > 78 ? -prev.vy : prev.vy;
        if (ptzBackend !== 'digital') {
          postPtzCommand('track', { xPct: nextX, yPct: nextY, wPct: prev.wPct, hPct: prev.hPct });
        }
        return {
          ...prev,
          xPct: Math.max(12, Math.min(88, nextX)),
          yPct: Math.max(14, Math.min(84, nextY)),
          vx,
          vy,
        };
      });
    }, 110);
    return () => window.clearInterval(id);
  }, [Boolean(trackedTarget), camera.online, postPtzCommand, ptzBackend]);

  // Shift key indicator for direct area zoom
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'Shift') setShiftHeld(true);
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === 'Shift') setShiftHeld(false);
    };
    const blur = () => setShiftHeld(false);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, []);

  // Keyboard arrows & +/- for optical PTZ lens control when crosshair is active
  useEffect(() => {
    if (!selected || !ptzActive || !camera.online) return;
    const sendOpticalImmediate = (pan: number, tilt: number, zoom: number) => {
      if (ptzBackend !== 'digital') {
        postPtzCommand('move', { pan, tilt, zoom });
        setPtzLensStatus(
          zoom > 0
            ? 'OPTICAL LENS · ZOOM IN'
            : zoom < 0
            ? 'OPTICAL LENS · ZOOM OUT'
            : 'OPTICAL PTZ · MOVING'
        );
      } else {
        setPtzLensStatus('NO OPTICAL PTZ LENS LINKED');
      }
    };
    const startKeyRamp = () => {
      if (keyHoldTimerRef.current) return;
      keySpeedRef.current = 0.16;
      keyHoldTimerRef.current = window.setInterval(() => {
        keySpeedRef.current = Math.min(1, Number((keySpeedRef.current + 0.09).toFixed(2)));
        const spd = keySpeedRef.current;
        const dirX = Math.sign(joyVelRef.current.pan);
        const dirY = Math.sign(joyVelRef.current.tilt);
        if (dirX === 0 && dirY === 0) return;
        const norm = Math.hypot(dirX, dirY) || 1;
        const pan = (dirX / norm) * spd;
        const tilt = (dirY / norm) * spd;
        joyVelRef.current.pan = pan;
        joyVelRef.current.tilt = tilt;
        setJoyVector({ pan, tilt, speed: spd, pull: Math.pow(spd, 1 / 1.55) });
      }, 150);
    };

    const stopKeyRampIfIdle = () => {
      if (Math.abs(joyVelRef.current.pan) < 0.01 && Math.abs(joyVelRef.current.tilt) < 0.01) {
        if (keyHoldTimerRef.current) {
          window.clearInterval(keyHoldTimerRef.current);
          keyHoldTimerRef.current = null;
        }
        keySpeedRef.current = 0.16;
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        if (!e.repeat) {
          startKeyRamp();
        }
        const spd = keySpeedRef.current;
        let dirX = Math.sign(joyVelRef.current.pan);
        let dirY = Math.sign(joyVelRef.current.tilt);
        if (e.key === 'ArrowLeft') dirX = -1;
        else if (e.key === 'ArrowRight') dirX = 1;
        else if (e.key === 'ArrowUp') dirY = 1;
        else if (e.key === 'ArrowDown') dirY = -1;
        const norm = Math.hypot(dirX, dirY) || 1;
        const pan = (dirX / norm) * spd;
        const tilt = (dirY / norm) * spd;
        joyVelRef.current.pan = pan;
        joyVelRef.current.tilt = tilt;
        setJoyVector({ pan, tilt, speed: spd, pull: Math.pow(spd, 1 / 1.55) });
        if (!e.repeat) sendOpticalImmediate(pan, tilt, 0);
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        zoomHoldRef.current = 0.75;
        setZoomAction('in');
        if (!e.repeat) sendOpticalImmediate(0, 0, 0.75);
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        zoomHoldRef.current = -0.75;
        setZoomAction('out');
        if (!e.repeat) sendOpticalImmediate(0, 0, -0.75);
      } else if (e.key === 'Home') {
        e.preventDefault();
        if (ptzBackend !== 'digital') {
          postPtzCommand('home', {});
          setPtzLensStatus('OPTICAL PTZ · HOME');
        } else {
          onResetPtz();
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
        joyVelRef.current.pan = 0;
        const remTilt = joyVelRef.current.tilt;
        const spd = Math.abs(remTilt);
        setJoyVector({ pan: 0, tilt: remTilt, speed: spd, pull: spd > 0 ? Math.pow(spd, 1 / 1.55) : 0 });
        stopKeyRampIfIdle();
        if (spd === 0) {
          setPtzLensStatus(null);
          postPtzCommand('stop', {});
        }
      }
      if (['ArrowUp', 'ArrowDown'].includes(e.key)) {
        joyVelRef.current.tilt = 0;
        const remPan = joyVelRef.current.pan;
        const spd = Math.abs(remPan);
        setJoyVector({ pan: remPan, tilt: 0, speed: spd, pull: spd > 0 ? Math.pow(spd, 1 / 1.55) : 0 });
        stopKeyRampIfIdle();
        if (spd === 0) {
          setPtzLensStatus(null);
          postPtzCommand('stop', {});
        }
      }
      if (['+', '=', '-', '_'].includes(e.key)) {
        zoomHoldRef.current = 0;
        setZoomAction(null);
        setPtzLensStatus(null);
        postPtzCommand('stop', {});
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      if (keyHoldTimerRef.current) {
        window.clearInterval(keyHoldTimerRef.current);
        keyHoldTimerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, ptzActive, camera.online, postPtzCommand, ptzBackend]);

  // Smooth proportional speed curve: slow precision near center, ramping smoothly to 100% at edge
  const computeArrowSpeed = (xPct: number, yPct: number) => {
    const rx = (xPct - 50) / 42;
    const ry = (50 - yPct) / 42;
    const rawMag = Math.hypot(rx, ry);
    if (rawMag <= 0.05) {
      return { pan: 0, tilt: 0, speed: 0, pull: 0 };
    }
    const pull = Math.min(1, (rawMag - 0.05) / 0.95);
    const speed = Math.max(0.04, Math.pow(pull, 1.55));
    return {
      pan: (rx / rawMag) * speed,
      tilt: (ry / rawMag) * speed,
      speed,
      pull,
    };
  };

  const handleViewportPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !camera.online || !viewportRef.current) return;
    const rect = viewportRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));

    if (trackArming) {
      e.preventDefault();
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      setDragBox({ kind: 'track', startX: x, startY: y, currX: x, currY: y });
      return;
    }

    if (e.shiftKey) {
      e.preventDefault();
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      setDragBox({ kind: 'zoom', startX: x, startY: y, currX: x, currY: y });
      return;
    }

    // Constant crosshair overlay — arrow direction & length control exact optical PTZ speed
    if (ptzActive && selected && !compact) {
      e.preventDefault();
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      setJoyDragging(true);
      const vec = computeArrowSpeed(x, y);
      setJoyVector(vec);
      joyVelRef.current = { pan: vec.pan, tilt: vec.tilt, zoom: 0 };
      if (ptzBackend !== 'digital') {
        if (vec.speed > 0) {
          postPtzCommand('move', {
            pan: Number(vec.pan.toFixed(3)),
            tilt: Number(vec.tilt.toFixed(3)),
            zoom: 0,
          });
          setPtzLensStatus('OPTICAL PTZ · MOVING');
        }
      } else {
        setPtzLensStatus('NO OPTICAL PTZ LENS LINKED');
      }
      return;
    }

    // 1:1 Drag-to-pan after digital zoom on fixed (or non-PTZ-mode) cameras
    if (ptz.zoom > 1 && !compact) {
      e.preventDefault();
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      setDigitalPanning(true);
      panDragLastRef.current = { x, y };
    }
  };

  const handleViewportPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!viewportRef.current) return;
    const rect = viewportRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));

    if (dragBox) {
      e.stopPropagation();
      setDragBox({ ...dragBox, currX: x, currY: y });
      return;
    }

    if (digitalPanning && panDragLastRef.current) {
      e.stopPropagation();
      const dx = x - panDragLastRef.current.x;
      const dy = y - panDragLastRef.current.y;
      panDragLastRef.current = { x, y };
      if (dx !== 0 || dy !== 0) {
        onPanPtz(dx, dy);
      }
      return;
    }

    if (joyDragging) {
      e.stopPropagation();
      const vec = computeArrowSpeed(x, y);
      setJoyVector(vec);
      joyVelRef.current = { pan: vec.pan, tilt: vec.tilt, zoom: 0 };
      if (vec.speed === 0 && ptzBackend !== 'digital') {
        postPtzCommand('stop', {});
      }
    }
  };

  const handleViewportPointerUp = async (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (digitalPanning) {
      e.stopPropagation();
      setDigitalPanning(false);
      panDragLastRef.current = null;
      return;
    }

    if (joyDragging) {
      e.stopPropagation();
      setJoyDragging(false);
      setJoyVector({ pan: 0, tilt: 0, speed: 0, pull: 0 });
      joyVelRef.current = { pan: 0, tilt: 0, zoom: 0 };
      setPtzLensStatus(null);
      postPtzCommand('stop', {});
      return;
    }

    if (!dragBox) return;
    e.stopPropagation();
    const box = dragBox;
    setDragBox(null);

    const w = Math.abs(box.currX - box.startX);
    const h = Math.abs(box.currY - box.startY);
    const cx = w > 2 ? (box.startX + box.currX) / 2 : box.currX;
    const cy = h > 2 ? (box.startY + box.currY) / 2 : box.currY;

    if (box.kind === 'zoom') {
      onAreaZoom?.(cx, cy, w, h);
      return;
    }

    // AI Target Lock-On
    const boxW = Math.max(12, Math.min(44, w > 3 ? w : 18));
    const boxH = Math.max(16, Math.min(58, h > 3 ? h : 28));
    setTrackArming(false);
    setTrackError(null);
    setTrackedTarget({
      xPct: cx,
      yPct: cy,
      wPct: boxW,
      hPct: boxH,
      label: 'AI LOCK',
      vx: cx > 50 ? -0.35 : 0.35,
      vy: 0,
    });
    if (ptzBackend !== 'digital') {
      postPtzCommand('track', { xPct: cx, yPct: cy, wPct: boxW, hPct: boxH });
    }

    // Real server-side Gemini Helium identification of the selected person/object
    const crop = captureCameraTileFrame(camera.id, {
      xPct: cx,
      yPct: cy,
      wPct: boxW,
      hPct: boxH,
    });
    if (!crop) return;

    setTrackAnalyzing(true);
    try {
      const res = await fetch('/api/ai/track-target', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: { mimeType: crop.mimeType, data: crop.data } }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTrackError(data.error || 'AI target identification unavailable');
      } else if (data.target?.label) {
        setTrackedTarget((prev) =>
          prev
            ? {
                ...prev,
                label: String(data.target.label).slice(0, 28).toUpperCase(),
                detail: [
                  ...(Array.isArray(data.target.dominantColors) ? data.target.dominantColors.slice(0, 2) : []),
                  data.target.appearance,
                ]
                  .filter(Boolean)
                  .join(' · '),
              }
            : null
        );
      }
    } catch {
      setTrackError('AI tracking service offline');
    } finally {
      setTrackAnalyzing(false);
    }
  };

  // Mouse-wheel: optical lens zoom pulse when PTZ is active, software zoom otherwise
  const handleTileWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!camera.online) return;
    if (!selected && !e.shiftKey && !ptzActive && ptz.zoom <= 1) return;
    e.preventDefault();
    e.stopPropagation();
    if (ptzActive && selected) {
      const dir = e.deltaY < 0 ? 1 : -1;
      setZoomAction(dir > 0 ? 'in' : 'out');
      if (ptzBackend !== 'digital') {
        postPtzCommand('move', { pan: 0, tilt: 0, zoom: dir * 0.75 });
        setPtzLensStatus(dir > 0 ? 'OPTICAL LENS · ZOOM IN' : 'OPTICAL LENS · ZOOM OUT');
      } else {
        setPtzLensStatus('NO OPTICAL PTZ LENS LINKED');
      }
      if (wheelStopTimerRef.current) window.clearTimeout(wheelStopTimerRef.current);
      wheelStopTimerRef.current = window.setTimeout(() => {
        setZoomAction(null);
        setPtzLensStatus(null);
        postPtzCommand('stop', {});
      }, 220);
      return;
    }
    onZoomPtz(e.deltaY < 0 ? 0.25 : -0.25);
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.shiftKey) {
      e.preventDefault();
      e.stopPropagation();
      onResetPtz();
      return;
    }
    if (!ptzActive) onToggleSolo();
  };

  const adaptive = getAdaptiveProfile(
    camera,
    settings.networkMode,
    isSolo,
    settings.adaptiveEnabled
  );

  const gatewayStream =
  serverConfig && mode === 'live' && !liveStreamError && camera.streamUrl
    ? getGo2RtcStreamUrl(serverConfig, camera, adaptive.downgraded)
    : null;

  const streamSrc =
    gatewayStream ??
    (adaptive.downgraded && camera.subStreamUrl
      ? camera.subStreamUrl
      : camera.streamUrl || '');
  const hasRealVideo =
    Boolean(streamSrc) &&
    (isVideoUrl(streamSrc) || Boolean(gatewayStream && camera.protocol !== 'MJPEG'));
  const hasMjpegStream = Boolean(streamSrc) && !hasRealVideo;
  const showImage = camera.online && !imgError && (hasMjpegStream || Boolean(camera.imageUrl));

  const effectiveAspect = aspectRatio === 'auto' ? settings.globalAspectRatio : aspectRatio;
  const objectFitClass = effectiveAspect === 'fill' ? 'object-fill' : 'object-cover';

  const enh = camera.imageEnhancement;
  const enhFilter =
    enh?.enabled
      ? `brightness(${(0.65 + (2.2 - Math.min(2.0, enh.gamma)) * 0.35 + (enh.whiteLevel - 0.85) * 0.3).toFixed(2)}) contrast(${(1 + (enh.blackLevel - 0.1) * 0.9 + (1 - enh.whiteLevel) * 0.6).toFixed(2)})`
      : undefined;

  const rot = camera.rotation ?? 0;
  const transformStyle: React.CSSProperties = {
    transform: `scale(${ptz.zoom}) translate(${ptz.panX / ptz.zoom}%, ${ptz.panY / ptz.zoom}%) rotate(${rot}deg)`,
    filter: enhFilter,
  };

  const recDotClass = !camera.online
    ? 'bg-red-500/80'
    : !camera.recording || camera.recordingMode === 'off'
    ? 'border border-white/70 bg-transparent'
    : camera.recordingMode === 'motion' || camera.recordingMode === 'ai-events'
    ? 'bg-red-500'
    : 'bg-emerald-500';

  const activeHotspots =
    camera.online && settings.showHotspots && camera.hotspotsEnabled && !compact
      ? camera.hotspots ?? []
      : [];

  const isElevated = selected && (ptz.zoom > 1 || ptzActive) && !isSolo;

  return (
    <div
      draggable={canModifyLayout && !shiftHeld && !ptzActive && !trackArming && ptz.zoom <= 1}
      onDragStart={onDragStartTile}
      onDragOver={onDragOverTile}
      onDragLeave={onDragLeaveTile}
      onDrop={onDropOnTile}
      onClick={onSelect}
      onDoubleClick={handleDoubleClick}
      onContextMenu={(e) => {
        if (onContextMenuTile) {
          e.preventDefault();
          e.stopPropagation();
          onContextMenuTile(e, camera);
        }
      }}
      onWheel={handleTileWheel}
      className={`group relative flex h-full w-full min-h-0 min-w-0 items-center justify-center overflow-hidden bg-black select-none transition-shadow duration-150 ${
        isElevated ? 'shadow-[0_0_0_2px_#359ce0,0_14px_38px_rgba(0,0,0,0.85)]' : ''
      } ${
        dragOver
          ? 'ring-2 ring-inset ring-amber-400'
          : multiSelected
          ? 'ring-2 ring-inset ring-[#4a90e2]'
          : selected
          ? 'ring-1 ring-inset ring-[var(--vms-accent)]'
          : 'ring-1 ring-inset ring-black/60 hover:ring-[var(--vms-border-strong)]'
      }`}
    >
      {multiSelected && (
        <div className="pointer-events-none absolute inset-0 z-10 bg-[#4a90e2]/18" />
      )}

      {/* Video Viewport */}
      <div
        ref={viewportRef}
        onPointerDown={handleViewportPointerDown}
        onPointerMove={handleViewportPointerMove}
        onPointerUp={handleViewportPointerUp}
        onPointerCancel={handleViewportPointerUp}
        className={`relative flex items-center justify-center overflow-hidden ${ASPECT_CLASS[effectiveAspect]} ${
          trackArming || shiftHeld
            ? 'cursor-crosshair'
            : (ptzActive && selected) || ptz.zoom > 1
            ? 'cursor-grab active:cursor-grabbing'
            : ''
        }`}
      >
        {(camera.online || Boolean(gatewayStream)) ? (
          hasRealVideo ? (
            <video
              src={streamSrc}
              autoPlay
              loop
              playsInline
              muted={muted}
              draggable={false}
              crossOrigin="anonymous"
              onError={() => {
                if (gatewayStream) setLiveStreamError(true);
              }}
              style={transformStyle}
              className={`h-full w-full will-change-transform ${objectFitClass}`}
            />
          ) : showImage ? (
            <img
              src={hasMjpegStream && !liveStreamError ? streamSrc : camera.imageUrl}
              alt={camera.name}
              draggable={false}
              crossOrigin="anonymous"
              referrerPolicy="no-referrer"
              onError={() => {
                if (gatewayStream && !liveStreamError) {
                  setLiveStreamError(true);
                } else {
                  setImgError(true);
                }
              }}
              style={transformStyle}
              className={`h-full w-full will-change-transform transition-[filter] duration-150 ${objectFitClass} ${
                dewarpOn ? 'scale-[1.12] rounded-[28px] contrast-[1.06]' : ''
              } ${settings.networkMode === 'low' ? 'blur-[0.25px] contrast-[0.98]' : ''}`}
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-[#0f141b] text-[#7f8e9f]">
              <Camera size={compact ? 16 : 22} className="text-[#4a5869]" />
              {!compact && (
                <>
                  <span className="text-[12px] font-medium text-[#b5c2d1]">{camera.name}</span>
                  <span className="text-[11px] text-[#6b798a]">
                    Awaiting stream from {camera.address}
                  </span>
                </>
              )}
            </div>
          )
        ) : (
          <div className="relative flex h-full w-full flex-col items-center justify-center gap-2 bg-[#0d1014] text-[#8d9bab]">
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(239,68,68,0.16),transparent_62%)]" />
            <X size={compact ? 22 : 34} strokeWidth={2.2} className="relative z-10 text-red-500/90" />
            {!compact && (
              <>
                <span className="relative z-10 text-[11px] font-semibold tracking-wider text-red-400/95">
                  NO SIGNAL
                </span>
                <span className="relative z-10 font-mono-tech text-[10px] text-[#6e7c8d]">
                  {camera.address}:{camera.port} · Ch. {camera.channel}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenDiagnostics();
                  }}
                  onDoubleClick={(e) => e.stopPropagation()}
                  className="relative z-10 mt-1 flex h-6 items-center gap-1.5 border border-white/20 bg-[#1e252f] px-2.5 text-[10px] text-[#d8e1eb] hover:bg-[#2ea8e6] hover:text-white transition-colors cursor-pointer"
                >
                  <Stethoscope size={11} />
                  Diagnostics
                </button>
              </>
            )}
          </div>
        )}

        {/* === FIXED CONSTANT PTZ CROSSHAIR OVERLAY — PROPORTIONAL SPEED ARROW ONLY === */}
        {ptzActive && selected && camera.online && !compact && !trackArming && (() => {
          const isMoving = joyVector.speed > 0.01;
          const speedPct = Math.round(joyVector.speed * 100);
          const arrowAngleRad = Math.atan2(-joyVector.tilt, joyVector.pan);
          const arrowAngleDeg = isMoving ? (arrowAngleRad * 180) / Math.PI : 0;
          const shaftLen = 8 + Math.min(1, joyVector.pull) * 34;
          const tipX = 50 + Math.cos(arrowAngleRad) * (shaftLen + 7);
          const tipY = 50 + Math.sin(arrowAngleRad) * (shaftLen + 7);
          const arrowColor =
            speedPct >= 70 ? '#fbbf24' : speedPct >= 30 ? '#22d3ee' : '#5cc8ff';

          const dirParts: string[] = [];
          if (joyVector.tilt > 0.08) dirParts.push('UP');
          else if (joyVector.tilt < -0.08) dirParts.push('DOWN');
          if (joyVector.pan < -0.08) dirParts.push('LEFT');
          else if (joyVector.pan > 0.08) dirParts.push('RIGHT');
          const dirLabel = dirParts.join(' · ');

          const startOpticalZoom = (dir: 1 | -1) => {
            zoomHoldRef.current = dir * 0.8;
            setZoomAction(dir > 0 ? 'in' : 'out');
            if (ptzBackend !== 'digital') {
              postPtzCommand('move', { pan: 0, tilt: 0, zoom: dir * 0.8 });
              setPtzLensStatus(dir > 0 ? 'OPTICAL LENS · ZOOM IN' : 'OPTICAL LENS · ZOOM OUT');
            } else {
              setPtzLensStatus('NO OPTICAL PTZ LENS LINKED');
            }
          };

          const stopOpticalZoom = () => {
            if (zoomHoldRef.current !== 0) {
              zoomHoldRef.current = 0;
              setZoomAction(null);
              setPtzLensStatus(null);
              postPtzCommand('stop', {});
            }
          };

          return (
            <div className="pointer-events-none absolute inset-0 z-25 overflow-hidden">
              {/* Constant Horizontal Blue Ticked Axis (FIXED at center 50%) */}
              <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 flex items-center justify-between">
                {TICK_INDICES.map((i) => (
                  <span
                    key={`hx-${i}`}
                    className={`block w-[1.5px] bg-[#359ce0]/85 ${i === 0 ? 'h-0' : 'h-3.5'}`}
                  />
                ))}
              </div>

              {/* Constant Vertical Blue Ticked Axis (FIXED at center 50%) */}
              <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 flex flex-col items-center justify-between">
                {TICK_INDICES.map((i) => (
                  <span
                    key={`vy-${i}`}
                    className={`block h-[1.5px] bg-[#359ce0]/85 ${i === 0 ? 'w-0' : 'w-3.5'}`}
                  />
                ))}
              </div>

              {/* Subtle concentric speed guide rings (slow inner -> fast outer) */}
              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-[34%] w-auto aspect-square rounded-full border border-dashed border-[#359ce0]/20" />
              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-[66%] w-auto aspect-square rounded-full border border-dashed border-[#359ce0]/16" />

              {/* Constant Center Crosshair Ring (FIXED at 50%, 50%) */}
              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#359ce0]/90 bg-[#359ce0]/12 shadow-[0_0_14px_rgba(53,156,224,0.3)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#4fb4f5]/85" />
              </div>

              {/* MOVING Proportional Speed Arrow (ONLY this arrow moves — distance sets exact speed!) */}
              {isMoving && (
                <svg
                  className="absolute inset-0 h-full w-full"
                  viewBox="0 0 100 100"
                  preserveAspectRatio="xMidYMid meet"
                >
                  <g transform={`translate(50 50) rotate(${arrowAngleDeg})`}>
                    <line
                      x1="0"
                      y1="0"
                      x2={shaftLen}
                      y2="0"
                      stroke={arrowColor}
                      strokeWidth={1.3 + joyVector.speed * 1.1}
                      strokeLinecap="round"
                    />
                    <polygon
                      points={`${shaftLen + 4.8},0 ${shaftLen - 2.2},-3.4 ${shaftLen - 0.8},0 ${shaftLen - 2.2},3.4`}
                      fill={arrowColor}
                      stroke="#051829"
                      strokeWidth="0.35"
                    />
                    <circle cx={shaftLen + 1} cy="0" r="1.05" fill="#ffffff" />
                  </g>
                  <g transform={`translate(${Math.max(12, Math.min(88, tipX))} ${Math.max(16, Math.min(86, tipY))})`}>
                    <rect
                      x="-6.2"
                      y="-3.1"
                      width="12.4"
                      height="6.2"
                      rx="3"
                      fill="rgba(5,16,24,0.82)"
                      stroke={arrowColor}
                      strokeWidth="0.4"
                    />
                    <text
                      x="0"
                      y="1.2"
                      textAnchor="middle"
                      fontSize="3.4"
                      fontWeight="700"
                      fill={arrowColor}
                      fontFamily="monospace"
                    >
                      {speedPct}%
                    </text>
                  </g>
                </svg>
              )}

              {/* Subtle Directional Edge Chevrons showing active pan/tilt target side */}
              {joyVector.pan < -0.08 && (
                <div className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[18px] font-bold leading-none drop-shadow-[0_0_6px_rgba(53,156,224,0.9)]" style={{ color: arrowColor }}>
                  ‹
                </div>
              )}
              {joyVector.pan > 0.08 && (
                <div className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[18px] font-bold leading-none drop-shadow-[0_0_6px_rgba(53,156,224,0.9)]" style={{ color: arrowColor }}>
                  ›
                </div>
              )}
              {joyVector.tilt > 0.08 && (
                <div className="absolute top-8 left-1/2 -translate-x-1/2 drop-shadow-[0_0_6px_rgba(53,156,224,0.9)]" style={{ color: arrowColor }}>
                  <span className="block -rotate-90 text-[18px] font-bold leading-none">›</span>
                </div>
              )}
              {joyVector.tilt < -0.08 && (
                <div className="absolute bottom-11 left-1/2 -translate-x-1/2 drop-shadow-[0_0_6px_rgba(53,156,224,0.9)]" style={{ color: arrowColor }}>
                  <span className="block rotate-90 text-[18px] font-bold leading-none">›</span>
                </div>
              )}

              {/* Constant + / - Optical PTZ Lens Buttons Flanking Center (FIXED position, spotless frame!) */}
              <div className="pointer-events-auto absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    startOpticalZoom(1);
                  }}
                  onPointerUp={(e) => {
                    e.stopPropagation();
                    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                      e.currentTarget.releasePointerCapture(e.pointerId);
                    }
                    stopOpticalZoom();
                  }}
                  onPointerCancel={stopOpticalZoom}
                  onPointerLeave={stopOpticalZoom}
                  onDoubleClick={(e) => e.stopPropagation()}
                  className={`absolute -left-14 -top-12 flex h-8 w-8 items-center justify-center rounded-full border-[1.5px] backdrop-blur-[2px] cursor-pointer transition-colors ${
                    zoomAction === 'in'
                      ? 'border-[#7cd4ff] bg-[#359ce0]/80 text-[#03121e]'
                      : 'border-[#359ce0]/90 bg-black/40 text-white/95 hover:bg-[#359ce0]/45'
                  }`}
                  title="Hold for optical PTZ lens zoom in (+ / =)"
                  aria-label="Optical PTZ zoom in"
                >
                  <Plus size={16} strokeWidth={2.4} />
                </button>

                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    startOpticalZoom(-1);
                  }}
                  onPointerUp={(e) => {
                    e.stopPropagation();
                    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                      e.currentTarget.releasePointerCapture(e.pointerId);
                    }
                    stopOpticalZoom();
                  }}
                  onPointerCancel={stopOpticalZoom}
                  onPointerLeave={stopOpticalZoom}
                  onDoubleClick={(e) => e.stopPropagation()}
                  className={`absolute left-6 -top-12 flex h-8 w-8 items-center justify-center rounded-full border-[1.5px] backdrop-blur-[2px] cursor-pointer transition-colors ${
                    zoomAction === 'out'
                      ? 'border-[#7cd4ff] bg-[#359ce0]/80 text-[#03121e]'
                      : 'border-[#359ce0]/90 bg-black/40 text-white/95 hover:bg-[#359ce0]/45'
                  }`}
                  title="Hold for optical PTZ lens zoom out (-)"
                  aria-label="Optical PTZ zoom out"
                >
                  <Minus size={16} strokeWidth={2.4} />
                </button>
              </div>

              {/* Optical PTZ Direction / Speed / Lens Status Readout */}
              {(isMoving || zoomAction || ptzLensStatus) && (
                <div className="absolute left-1/2 top-11 -translate-x-1/2 flex items-center gap-1.5 rounded-full border border-white/15 bg-black/70 px-2.5 py-0.5 font-mono-tech text-[9px] text-white/95 backdrop-blur-sm whitespace-nowrap">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      ptzBackend === 'digital' ? 'bg-amber-400' : 'bg-emerald-400'
                    }`}
                  />
                  <span>
                    {ptzLensStatus ||
                      (ptzBackend === 'digital'
                        ? 'NO OPTICAL PTZ'
                        : 'OPTICAL PTZ')}
                  </span>
                  {isMoving && (
                    <span style={{ color: arrowColor }} className="font-semibold">
                      · {dirLabel || 'PAN'} · {speedPct}%
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })()}

        {/* AI Target Selection Prompt */}
        {trackArming && camera.online && (
          <div className="pointer-events-none absolute inset-x-0 top-9 z-30 flex justify-center">
            <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-emerald-400/75 bg-black/80 px-3 py-1 text-[10px] font-medium text-emerald-300 shadow-lg">
              <Crosshair size={11} />
              <span>Drag a box around the person or object to track with AI</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setTrackArming(false);
                }}
                className="text-white/70 hover:text-white cursor-pointer"
              >
                <X size={11} />
              </button>
            </div>
          </div>
        )}

        {/* Drag Selection Box (Area Zoom or AI Track) */}
        {dragBox && (
          <div
            style={{
              left: `${Math.min(dragBox.startX, dragBox.currX)}%`,
              top: `${Math.min(dragBox.startY, dragBox.currY)}%`,
              width: `${Math.abs(dragBox.currX - dragBox.startX)}%`,
              height: `${Math.abs(dragBox.currY - dragBox.startY)}%`,
            }}
            className={`pointer-events-none absolute z-30 border-2 ${
              dragBox.kind === 'track'
                ? 'border-emerald-400 bg-emerald-400/15'
                : 'border-[#359ce0] bg-[#359ce0]/15'
            }`}
          />
        )}

        {/* Active AI Auto-Track Lock-On Reticle */}
        {trackedTarget && camera.online && (
          <div
            style={{
              left: `${trackedTarget.xPct - trackedTarget.wPct / 2}%`,
              top: `${trackedTarget.yPct - trackedTarget.hPct / 2}%`,
              width: `${trackedTarget.wPct}%`,
              height: `${trackedTarget.hPct}%`,
            }}
            className="pointer-events-none absolute z-28 border-2 border-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.5)] transition-all duration-100 ease-linear"
          >
            <div className="absolute -top-5 left-0 flex items-center gap-1 bg-emerald-500 px-1.5 py-0.5 font-mono-tech text-[9px] font-bold text-[#03130c] whitespace-nowrap">
              {trackAnalyzing ? <Loader2 size={9} className="animate-spin" /> : <Crosshair size={9} />}
              <span>{trackedTarget.label}</span>
            </div>
            {trackedTarget.detail && (
              <div className="absolute -bottom-5 left-0 max-w-[200px] truncate bg-black/80 px-1.5 py-0.5 text-[9px] text-emerald-200">
                {trackedTarget.detail}
              </div>
            )}
            <span className="absolute -left-0.5 -top-0.5 h-2.5 w-2.5 border-l-2 border-t-2 border-white" />
            <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 border-r-2 border-t-2 border-white" />
            <span className="absolute -bottom-0.5 -left-0.5 h-2.5 w-2.5 border-b-2 border-l-2 border-white" />
            <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 border-b-2 border-r-2 border-white" />
          </div>
        )}

        {trackError && (
          <div className="pointer-events-auto absolute bottom-12 left-1/2 z-30 -translate-x-1/2 flex items-center gap-1.5 border border-red-400/60 bg-black/85 px-2.5 py-1 text-[10px] text-red-200">
            <span>{trackError}</span>
            <button onClick={() => setTrackError(null)} className="cursor-pointer"><X size={10} /></button>
          </div>
        )}

        {/* Motion / AI Zone Overlay */}
        {camera.online && motionActive && !compact && (
          <svg
            className="pointer-events-none absolute inset-0 h-full w-full"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
          >
            <rect
              x="24"
              y="36"
              width="19"
              height="38"
              fill="rgba(245, 158, 11, 0.08)"
              stroke="#f59e0b"
              strokeWidth="0.45"
              strokeDasharray="2 1"
            />
            <rect
              x="60"
              y="46"
              width="17"
              height="30"
              fill="rgba(46, 168, 230, 0.08)"
              stroke="#2ea8e6"
              strokeWidth="0.45"
            />
          </svg>
        )}

        {/* Clickable Nx Witness Hotspot Pins */}
        {activeHotspots.map((hs) => (
          <button
            key={hs.id}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClickHotspot(hs);
            }}
            onDoubleClick={(e) => e.stopPropagation()}
            style={{ left: `${hs.xPct}%`, top: `${hs.yPct}%`, backgroundColor: hs.color }}
            className="absolute z-20 -translate-x-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white/90 text-[#071018] shadow-xl hover:scale-110 transition-transform cursor-pointer"
            title={`Jump to ${hs.targetType}: ${hs.label}`}
          >
            <MapPin size={13} />
          </button>
        ))}

        {/* Digital Zoom Drag Hint & One-Click Reset Badge */}
        {camera.online && ptz.zoom > 1 && !compact && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onResetPtz();
            }}
            onDoubleClick={(e) => e.stopPropagation()}
            className={`absolute left-2 z-20 flex items-center gap-1.5 border border-amber-400/55 bg-black/75 px-1.5 py-0.5 font-mono-tech text-[10px] text-amber-300 hover:bg-amber-500/25 cursor-pointer ${
              dewarpOn ? 'bottom-16' : 'bottom-9'
            }`}
            title="Drag video to pan around · Click to reset digital zoom (1.0×)"
          >
            <span>{ptz.zoom.toFixed(1)}×</span>
            <span className="text-white/70">· Reset</span>
          </button>
        )}

        {/* Dewarping Panoramic Mode Badge */}
        {camera.online && dewarpOn && !compact && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setDewarpMode((m) => (m === 90 ? 180 : m === 180 ? 360 : 90));
            }}
            onDoubleClick={(e) => e.stopPropagation()}
            className="absolute left-2 bottom-9 z-20 border border-sky-400/50 bg-black/70 px-1.5 py-0.5 font-mono-tech text-[10px] text-sky-300 hover:bg-sky-600/40 cursor-pointer"
            title="Cycle dewarping panoramic angle"
          >
            {dewarpMode}° Dewarp
          </button>
        )}

        {/* Security Username Watermark */}
        {watermarkText && camera.online && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center overflow-hidden">
            <span className="-rotate-18 select-none font-mono-tech text-[18px] font-semibold tracking-[0.22em] text-white/18">
              {watermarkText}
            </span>
          </div>
        )}
      </div>

      {/* Top Scrim OSD Header */}
      {(settings.showOsd || !compact) && (
        <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-center justify-between gap-2 bg-gradient-to-b from-black/80 via-black/40 to-transparent px-2 py-1.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${recDotClass}`}
              title={
                camera.recording
                  ? `Recording: ${camera.recordingMode}`
                  : 'Not recording'
              }
            />
            <span className="truncate text-[11px] font-semibold text-white drop-shadow-sm">
              {camera.name}
            </span>
            {camera.hasPtz && !compact && (
              <span className="text-[9px] font-mono-tech text-sky-300/95">PTZ</span>
            )}
            {ptz.zoom > 1 && !compact && (
              <span className="font-mono-tech text-[10px] text-amber-300">
                {ptz.zoom.toFixed(1)}×
              </span>
            )}
            {!canModifyLayout && !compact && (
              <Lock size={10} className="text-white/60 shrink-0" />
            )}
          </div>

          <div className="pointer-events-auto flex shrink-0 items-center gap-1">
            {!compact && camera.online && (
              <div
                onClick={(e) => e.stopPropagation()}
                onDoubleClick={(e) => e.stopPropagation()}
                className={`flex items-center gap-0.5 transition-opacity ${
                  selected || ptzActive
                    ? 'opacity-100'
                    : 'opacity-0 group-hover:opacity-100'
                }`}
              >
                {onTogglePtzActive && (
                  <button
                    type="button"
                    onClick={() => {
                      onSelect({ stopPropagation: () => {} } as React.MouseEvent);
                      onTogglePtzActive();
                    }}
                    className={`flex h-5 items-center gap-0.5 px-1.5 text-[9px] font-bold transition-colors cursor-pointer ${
                      ptzActive && selected
                        ? 'bg-[#359ce0] text-[#051018]'
                        : 'bg-black/55 text-sky-300 hover:bg-[#359ce0] hover:text-[#051018]'
                    }`}
                    title={ptzActive && selected ? 'Hide PTZ reticle' : 'Enable PTZ reticle'}
                  >
                    <Move size={10} />
                    <span>PTZ</span>
                  </button>
                )}
                {mode === 'playback' && onOpenAiSearch && (
                  <button
                    type="button"
                    onClick={() => {
                      onSelect({ stopPropagation: () => {} } as React.MouseEvent);
                      onOpenAiSearch();
                    }}
                    className="flex h-5 w-5 items-center justify-center text-white/85 hover:bg-white/20 hover:text-emerald-300 cursor-pointer"
                    title="Playback AI Find Person / Object across all cameras"
                  >
                    <ScanSearch size={12} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onToggleMotion}
                  className={`flex h-5 w-5 items-center justify-center transition-colors cursor-pointer ${
                    motionActive
                      ? 'bg-amber-500/80 text-black'
                      : 'text-white/85 hover:bg-white/20 hover:text-white'
                  }`}
                  title="Motion / Smart Search"
                >
                  <Activity size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => onSnapshot(camera)}
                  className="flex h-5 w-5 items-center justify-center text-white/85 hover:bg-white/20 hover:text-white cursor-pointer"
                  title="Snapshot"
                >
                  <Camera size={12} />
                </button>
                <button
                  type="button"
                  onClick={onRotate}
                  className="flex h-5 w-5 items-center justify-center text-white/85 hover:bg-white/20 hover:text-white cursor-pointer"
                  title="Rotate 90°"
                >
                  <RotateCw size={12} />
                </button>
                <button
                  type="button"
                  onClick={onToggleInfoHud}
                  className={`flex h-5 w-5 items-center justify-center cursor-pointer ${
                    settings.showInfoHud
                      ? 'bg-sky-500/80 text-black'
                      : 'text-white/85 hover:bg-white/20 hover:text-white'
                  }`}
                  title="Camera Info HUD (Alt+I)"
                >
                  <Info size={12} />
                </button>
              </div>
            )}
            {canModifyLayout && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onRemoveFromSlot();
                }}
                className={`flex h-5 w-5 items-center justify-center text-white/85 transition-opacity hover:bg-red-600/85 hover:text-white cursor-pointer ${
                  selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                }`}
                title="Remove from layout (Del)"
                aria-label={`Remove ${camera.name} from layout`}
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Bottom-Right LIVE / Clock Badge */}
      {!compact && settings.showOsd && (
        <div className="pointer-events-none absolute right-2 bottom-2 z-15 flex items-center gap-1 bg-black/70 px-1.5 py-0.5 font-mono-tech text-[10px] font-semibold tracking-wide text-white/95">
          {adaptive.downgraded && camera.online && (
            <span className="text-amber-300 flex items-center gap-0.5 mr-1">
              <Wifi size={9} />
              {adaptive.label}
            </span>
          )}
          <span>{mode === 'live' ? 'LIVE' : clockLabel}</span>
        </div>
      )}

      {/* Stream Info HUD (Alt+I) */}
      {settings.showInfoHud && camera.online && !compact && (
        <div className="pointer-events-none absolute left-2 bottom-9 z-20 border border-white/15 bg-black/75 px-2 py-1.5 font-mono-tech text-[10px] leading-snug text-white/90">
          <div>{adaptive.resolution}</div>
          <div>{adaptive.fps}.00 fps</div>
          <div>{adaptive.downgraded ? '0.62 Mbps' : '3.84 Mbps'} (D)</div>
          <div>{camera.codec}</div>
          <div className="text-sky-300">{adaptive.downgraded ? 'Lo-Res' : 'Hi-Res'}</div>
        </div>
      )}

      {/* Floating Bottom Hover Bar */}
      {!compact && (
        <div
          onClick={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
          className={`absolute bottom-2 left-1/2 -translate-x-1/2 z-30 flex items-center gap-0.5 rounded-sm bg-[#10141a]/92 backdrop-blur-sm border border-white/20 p-0.5 shadow-lg transition-opacity duration-150 ${
            selected || ptzActive || ptz.zoom > 1 ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
          }`}
        >
          <button
            onClick={onToggleMotion}
            className={`flex h-7 w-7 items-center justify-center rounded-sm hover:bg-white/15 cursor-pointer ${
              motionActive ? 'text-amber-400 bg-amber-500/15' : 'text-[#d1dae5] hover:text-white'
            }`}
            title="Toggle motion smart search overlay"
          >
            <Activity size={13} />
          </button>
          <button
            onClick={() => setDewarpOn((v) => !v)}
            className={`flex h-7 w-7 items-center justify-center rounded-sm hover:bg-white/15 cursor-pointer ${
              dewarpOn ? 'text-sky-400 bg-sky-500/15' : 'text-[#d1dae5] hover:text-white'
            }`}
            title="Toggle dewarping controls"
          >
            <Scan size={13} />
          </button>
          <button
            onClick={onOpenEnhancement}
            className={`flex h-7 w-7 items-center justify-center rounded-sm hover:bg-white/15 cursor-pointer ${
              enh?.enabled ? 'text-sky-400 bg-sky-500/15' : 'text-[#d1dae5] hover:text-white'
            }`}
            title="Image Enhancement (Alt+J)"
          >
            <SlidersHorizontal size={13} />
          </button>
          <button
            onClick={onRotate}
            className="flex h-7 w-7 items-center justify-center rounded-sm text-[#d1dae5] hover:bg-white/15 hover:text-white cursor-pointer"
            title="Rotate 90°"
          >
            <RotateCw size={13} />
          </button>
          <button
            onClick={onToggleInfoHud}
            className={`flex h-7 w-7 items-center justify-center rounded-sm hover:bg-white/15 cursor-pointer ${
              settings.showInfoHud ? 'text-sky-400 bg-sky-500/15' : 'text-[#d1dae5] hover:text-white'
            }`}
            title="Stream Info HUD (Alt+I)"
          >
            <Info size={13} />
          </button>
          <button
            onClick={onToggleMute}
            className="flex h-7 w-7 items-center justify-center rounded-sm text-[#d1dae5] hover:bg-white/15 hover:text-white cursor-pointer"
            title={muted ? 'Unmute audio' : 'Mute audio'}
          >
            {muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
          </button>
          <button
            onClick={() => onSnapshot(camera)}
            className="flex h-7 w-7 items-center justify-center rounded-sm text-[#d1dae5] hover:bg-white/15 hover:text-white cursor-pointer"
            title="Save PNG snapshot"
          >
            <Camera size={13} />
          </button>
          <button
            onClick={onBookmark}
            className="flex h-7 w-7 items-center justify-center rounded-sm text-[#d1dae5] hover:bg-white/15 hover:text-amber-300 cursor-pointer"
            title="Add bookmark"
          >
            <Bookmark size={13} />
          </button>
          <button
            onClick={onExportCamera}
            className="flex h-7 w-7 items-center justify-center rounded-sm text-[#d1dae5] hover:bg-white/15 hover:text-sky-300 cursor-pointer"
            title="Export video clip"
          >
            <Download size={13} />
          </button>
          {mode === 'playback' && onOpenAiSearch && (
            <button
              type="button"
              onClick={() => {
                onSelect({ stopPropagation: () => {} } as React.MouseEvent);
                onOpenAiSearch();
              }}
              className="flex h-7 w-7 items-center justify-center rounded-sm text-[#d1dae5] hover:bg-white/15 hover:text-emerald-300 cursor-pointer"
              title="Playback AI Find Person / Object across all cameras"
            >
              <ScanSearch size={13} />
            </button>
          )}
          {camera.online && (
            <button
              type="button"
              onClick={() => {
                onSelect({ stopPropagation: () => {} } as React.MouseEvent);
                setTrackError(null);
                if (trackedTarget) {
                  setTrackedTarget(null);
                } else {
                  setTrackArming((v) => !v);
                }
              }}
              className={`flex h-7 items-center gap-1 rounded-sm px-1.5 text-[10px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                trackedTarget || trackArming
                  ? 'bg-emerald-500 text-[#03120b]'
                  : 'text-[#d1dae5] hover:bg-white/15 hover:text-emerald-300'
              }`}
              title={
                trackedTarget
                  ? 'Stop AI target tracking'
                  : 'AI Track: drag a box around a person or object to auto-follow'
              }
              aria-label="Toggle AI Auto-Tracking"
            >
              <Crosshair size={12} />
              <span>{trackedTarget ? 'Stop' : 'AI Track'}</span>
            </button>
          )}
          <div className="mx-0.5 h-4 w-px bg-white/15" />
          {onTogglePtzActive && (
            <button
              type="button"
              onClick={() => {
                onSelect({ stopPropagation: () => {} } as React.MouseEvent);
                onTogglePtzActive();
              }}
              className={`flex h-7 w-7 items-center justify-center rounded-sm transition-colors cursor-pointer ${
                ptzActive && selected
                  ? 'bg-[#359ce0] text-[#051018]'
                  : 'text-[#d1dae5] hover:bg-white/15 hover:text-sky-300'
              }`}
              title={ptzActive && selected ? 'Hide PTZ reticle' : 'PTZ crosshair control'}
              aria-label="Toggle PTZ reticle"
            >
              <Move size={13} />
            </button>
          )}
          <button
            onClick={onToggleSolo}
            className="flex h-7 w-7 items-center justify-center rounded-sm text-[#d1dae5] hover:bg-white/15 hover:text-white cursor-pointer"
            title={isSolo ? 'Restore grid' : 'Expand camera'}
          >
            {isSolo ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
          </button>
        </div>
      )}
    </div>
  );
}
