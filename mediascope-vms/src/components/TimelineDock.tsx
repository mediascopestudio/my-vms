import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Calendar as CalendarIcon,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Crosshair,
  Download,
  FastForward,
  Film,
  Pause,
  Play,
  Rewind,
  ScanSearch,
  Scissors,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { formatMinuteToTime, RECORDING_SEGMENTS, TODAY_ISO } from '../data/seedData';
import { fetchRecordedDates, fetchRecordingSegments, type TimelineSegment } from '../services/vmsApi';
import type { BookmarkItem, CameraItem, ServerConfig, VmsEvent } from '../types/vms';

interface TimelineDockProps {
  selectedCamera: CameraItem | null;
  serverConfig?: ServerConfig;
  mode: 'live' | 'playback';
  playing: boolean;
  syncAll: boolean;
  date: string;
  playheadMinute: number;
  playbackSpeed: number;
  zoomHours: 24 | 6 | 1;
  showFilmstrip: boolean;
  volume: number;
  muted: boolean;
  events: VmsEvent[];
  bookmarks: BookmarkItem[];
  collapsed: boolean;
  rangeActive: boolean;
  rangeStart: number;
  rangeEnd: number;
  onToggleCollapse: () => void;
  onTogglePlay: () => void;
  onSetLive: () => void;
  onToggleSync: () => void;
  onChangeDate: (date: string) => void;
  onSeek: (minuteOfDay: number) => void;
  onStepMinute: (delta: number) => void;
  onJumpPrevEvent: () => void;
  onJumpNextEvent: () => void;
  onChangeSpeed: (speed: number) => void;
  onChangeZoom: (hours: 24 | 6 | 1) => void;
  onToggleFilmstrip: () => void;
  onChangeVolume: (vol: number) => void;
  onToggleMute: () => void;
  onAddBookmark: () => void;
  onToggleRangeMode: () => void;
  onSetRangeActive?: (active: boolean) => void;
  onChangeRange: (start: number, end: number) => void;
  onOpenExportModal: () => void;
  onOpenExportVms?: () => void;
  ptzPanelOpen?: boolean;
  ptzPhysicalSupported?: boolean;
  onTogglePtzPanel?: () => void;
  onOpenAiSearch?: () => void;
}

// Supports reverse & forward speeds for << / >> buttons and spring-back shuttle slider
const SPEED_STEPS = [-16, -8, -4, -2, -1, -0.5, 0.25, 0.5, 1, 2, 4, 8, 16];
const NEUTRAL_SPEED_INDEX = SPEED_STEPS.indexOf(1);

// Continuous wheel-zoom presets from 1 day (1440m) down to 10 seconds (10/60m) and 1 second (1/60m)
const ZOOM_WINDOWS_MIN = [1440, 720, 360, 180, 60, 30, 15, 5, 2, 1, 0.5, 1 / 6, 1 / 12, 1 / 60];

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function getLocalDemoRecordedDates(year: number, monthIndex: number): Set<string> {
  const result = new Set<string>();
  const [todayY, todayM, todayD] = TODAY_ISO.split('-').map(Number);
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (year > todayY || (year === todayY && monthIndex + 1 > todayM)) continue;
    if (year === todayY && monthIndex + 1 === todayM && d > todayD) continue;
    const hash = (year * 31 + (monthIndex + 1) * 17 + d * 7) % 11;
    if (iso === TODAY_ISO || hash !== 0) {
      result.add(iso);
    }
  }
  return result;
}

function formatShortDate(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${Number(parts[1])}/${Number(parts[2])}/${parts[0]}`;
}

function format12HourClock(minuteOfDay: number): string {
  const clamped = Math.max(0, Math.min(1439.999, minuteOfDay));
  const totalSec = Math.floor(clamped * 60);
  const h24 = Math.floor((totalSec / 3600) % 24);
  const mm = Math.floor((totalSec % 3600) / 60);
  const ss = totalSec % 60;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')} ${suffix}`;
}

function minuteToTimeInput(min: number): string {
  const clamped = Math.max(0, Math.min(1439.999, min));
  const totalSec = Math.floor(clamped * 60);
  const hh = Math.floor((totalSec / 3600) % 24);
  const mm = Math.floor((totalSec % 3600) / 60);
  const ss = totalSec % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

function timeInputToMinute(val: string): number | null {
  const parts = val.split(':').map(Number);
  if (parts.length < 2 || parts.some((n) => !Number.isFinite(n))) return null;
  const h = Math.max(0, Math.min(23, parts[0]));
  const m = Math.max(0, Math.min(59, parts[1]));
  const s = parts.length >= 3 ? Math.max(0, Math.min(59, parts[2])) : 0;
  return h * 60 + m + s / 60;
}

function formatWindowLabel(winMin: number): string {
  if (winMin >= 60) return `${Math.round(winMin / 60)}h`;
  if (winMin >= 1) return `${Math.round(winMin)}m`;
  return `${Math.round(winMin * 60)}s`;
}

export function TimelineDock({
  selectedCamera,
  serverConfig,
  mode,
  playing,
  syncAll,
  date,
  playheadMinute,
  playbackSpeed,
  zoomHours,
  showFilmstrip,
  volume,
  muted,
  events,
  bookmarks,
  collapsed,
  rangeActive,
  rangeStart,
  rangeEnd,
  onToggleCollapse,
  onTogglePlay,
  onSetLive,
  onToggleSync,
  onChangeDate,
  onSeek,
  onJumpPrevEvent,
  onJumpNextEvent,
  onChangeSpeed,
  onChangeZoom,
  onToggleFilmstrip,
  onChangeVolume,
  onToggleMute,
  onAddBookmark,
  onToggleRangeMode,
  onSetRangeActive,
  onChangeRange,
  onOpenExportModal,
  onOpenExportVms,
  ptzPanelOpen = false,
  ptzPhysicalSupported = false,
  onTogglePtzPanel,
  onOpenAiSearch,
}: TimelineDockProps) {
  const railRef = useRef<HTMLDivElement>(null);
  const calendarRef = useRef<HTMLDivElement>(null);
  const contextMenuRef = useRef<HTMLDivElement>(null);
  const dragOriginRef = useRef<{ x: number; minute: number; moved: boolean } | null>(null);
  const [dragTarget, setDragTarget] = useState<null | 'playhead' | 'start' | 'end' | 'range-draw'>(null);
  const [hoverMinute, setHoverMinute] = useState<number | null>(null);
  const [hoverPct, setHoverPct] = useState(0);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; minute: number } | null>(null);

  // Smooth mouse-wheel zoom window in minutes (1440 = 1 day down to 1/60 = 1 second!)
  const [windowMinutes, setWindowMinutes] = useState<number>(zoomHours * 60);
  const [viewCenterMin, setViewCenterMin] = useState<number>(playheadMinute);

  // Spring-back jog-shuttle slider state
  const [shuttleHolding, setShuttleHolding] = useState(false);
  const [shuttleIdx, setShuttleIdx] = useState<number>(NEUTRAL_SPEED_INDEX);

  // Real-time current clock for growing LIVE recording bar & real-time headline
  const [liveNowMinute, setLiveNowMinute] = useState(() => {
    const now = new Date();
    return now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  });

  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = new Date();
      setLiveNowMinute(now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60);
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Sync windowMinutes if parent zoom button changes externally
  useEffect(() => {
    setWindowMinutes(zoomHours * 60);
  }, [zoomHours]);

  // Keep playhead in view when playing real-time
  useEffect(() => {
    if (windowMinutes >= 1440) {
      setViewCenterMin(720);
      return;
    }
    const half = windowMinutes / 2;
    const min = Math.max(half, Math.min(1440 - half, playheadMinute));
    if (Math.abs(playheadMinute - viewCenterMin) > half * 0.85) {
      setViewCenterMin(min);
    }
  }, [playheadMinute, viewCenterMin, windowMinutes]);

  const initialParts = date.split('-').map(Number);
  const [calYear, setCalYear] = useState(initialParts[0] || 2026);
  const [calMonth, setCalMonth] = useState((initialParts[1] || 12) - 1);
  const [remoteRecordedDates, setRemoteRecordedDates] = useState<Set<string> | null>(null);
  const [remoteSegments, setRemoteSegments] = useState<TimelineSegment[] | null>(null);

  useEffect(() => {
    const [y, m] = date.split('-').map(Number);
    if (y && m) {
      setCalYear(y);
      setCalMonth(m - 1);
    }
  }, [date]);

  useEffect(() => {
    if (!calendarOpen) return;
    const onDown = (e: MouseEvent) => {
      if (calendarRef.current && !calendarRef.current.contains(e.target as Node)) {
        setCalendarOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCalendarOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [calendarOpen]);

  useEffect(() => {
    if (!contextMenu) return;
    const onDown = (e: MouseEvent) => {
      if (contextMenuRef.current && !contextMenuRef.current.contains(e.target as Node)) {
        setContextMenu(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setContextMenu(null);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [contextMenu]);

  useEffect(() => {
    if (!serverConfig?.connected) {
      setRemoteRecordedDates(null);
      return;
    }
    const ym = `${calYear}-${String(calMonth + 1).padStart(2, '0')}`;
    let active = true;
    void fetchRecordedDates(serverConfig, ym, selectedCamera?.id ?? null).then((res) => {
      if (!active) return;
      if (res.ok && res.data) {
        setRemoteRecordedDates(new Set(res.data));
      } else {
        setRemoteRecordedDates(null);
      }
    });
    return () => {
      active = false;
    };
  }, [serverConfig, calYear, calMonth, selectedCamera?.id]);

  useEffect(() => {
    if (!serverConfig?.connected || !selectedCamera) {
      setRemoteSegments(null);
      return;
    }
    let active = true;
    void fetchRecordingSegments(serverConfig, selectedCamera.id, date).then((res) => {
      if (!active) return;
      if (res.ok && res.data) {
        setRemoteSegments(res.data);
      } else {
        setRemoteSegments(null);
      }
    });
    return () => {
      active = false;
    };
  }, [serverConfig, selectedCamera, date]);

  const recordedDates = useMemo(() => {
    if (remoteRecordedDates) return remoteRecordedDates;
    return getLocalDemoRecordedDates(calYear, calMonth);
  }, [remoteRecordedDates, calYear, calMonth]);

  // If camera is actively recording today in LIVE mode, show real-time green tail advancing live
  const activeSegments: TimelineSegment[] = useMemo(() => {
    if (remoteSegments) return remoteSegments;
    const [y, m] = date.split('-').map(Number);
    if (!getLocalDemoRecordedDates(y, m - 1).has(date)) return [];
    if (date === TODAY_ISO && selectedCamera?.recording) {
      const livePct = Math.max(0, Math.min(100, (liveNowMinute / 1440) * 100));
      const base = RECORDING_SEGMENTS.map((seg) => {
        if (seg.startPct > livePct) return null;
        return {
          startPct: seg.startPct,
          widthPct: Math.min(seg.widthPct, Math.max(0.2, livePct - seg.startPct)),
        };
      }).filter((x): x is TimelineSegment => x !== null);
      if (base.length > 0) {
        const last = base[base.length - 1];
        if (livePct > last.startPct + last.widthPct && livePct - (last.startPct + last.widthPct) < 5) {
          last.widthPct = livePct - last.startPct;
        }
      }
      return base;
    }
    return RECORDING_SEGMENTS;
  }, [remoteSegments, date, liveNowMinute, selectedCamera?.recording]);

  const startMinute =
    windowMinutes >= 1440
      ? 0
      : Math.max(0, Math.min(1440 - windowMinutes, viewCenterMin - windowMinutes / 2));
  const endMinute = startMinute + windowMinutes;

  const minuteToPct = (min: number) => ((min - startMinute) / windowMinutes) * 100;

  const clientXToMinute = (clientX: number) => {
    const rect = railRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return playheadMinute;
    const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return startMinute + pct * windowMinutes;
  };

  // Mouse-wheel zoom centered under the cursor (from 24h all the way down to 1 second!)
  const handleWheelZoom = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const rect = railRef.current?.getBoundingClientRect();
    const cursorPct =
      rect && rect.width > 0 ? Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) : 0.5;
    const cursorMinute = startMinute + cursorPct * windowMinutes;

    // Pick closest preset index
    let idx = ZOOM_WINDOWS_MIN.reduce(
      (best, val, i) => (Math.abs(val - windowMinutes) < Math.abs(ZOOM_WINDOWS_MIN[best] - windowMinutes) ? i : best),
      0
    );
    idx = e.deltaY < 0
      ? Math.min(ZOOM_WINDOWS_MIN.length - 1, idx + 1)
      : Math.max(0, idx - 1);
    const nextWin = ZOOM_WINDOWS_MIN[idx];
    const nextStart = Math.max(0, Math.min(1440 - nextWin, cursorMinute - cursorPct * nextWin));
    setWindowMinutes(nextWin);
    setViewCenterMin(nextStart + nextWin / 2);
  };

  const stepZoom = (dir: 'in' | 'out') => {
    let idx = ZOOM_WINDOWS_MIN.reduce(
      (best, val, i) => (Math.abs(val - windowMinutes) < Math.abs(ZOOM_WINDOWS_MIN[best] - windowMinutes) ? i : best),
      0
    );
    idx = dir === 'in'
      ? Math.min(ZOOM_WINDOWS_MIN.length - 1, idx + 1)
      : Math.max(0, idx - 1);
    const nextWin = ZOOM_WINDOWS_MIN[idx];
    setWindowMinutes(nextWin);
    setViewCenterMin(Math.max(nextWin / 2, Math.min(1440 - nextWin / 2, playheadMinute)));
  };

  // Step speed slower / faster (<< / >> buttons)
  const stepPlaybackSpeed = (delta: -1 | 1) => {
    const currIdx = SPEED_STEPS.indexOf(playbackSpeed);
    const baseIdx = currIdx === -1 ? NEUTRAL_SPEED_INDEX : currIdx;
    const nextIdx = Math.max(0, Math.min(SPEED_STEPS.length - 1, baseIdx + delta));
    const nextSpeed = SPEED_STEPS[nextIdx];
    onChangeSpeed(nextSpeed);
    setShuttleIdx(nextIdx);
  };

  // Spring-back jog-shuttle slider release -> automatically returns to 1× initial state!
  const releaseShuttle = () => {
    if (!shuttleHolding) return;
    setShuttleHolding(false);
    setShuttleIdx(NEUTRAL_SPEED_INDEX);
    onChangeSpeed(1);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = railRef.current?.getBoundingClientRect();
    if (rect && rect.width > 0) {
      const pct = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
      setHoverPct(pct);
      setHoverMinute(startMinute + (pct / 100) * windowMinutes);
    }
    if (!dragTarget) return;
    const min = clientXToMinute(e.clientX);
    if (dragTarget === 'playhead') {
      const origin = dragOriginRef.current;
      // Smoothly switch into mouse drag-to-select export range once user drags horizontally (> 6px)
      if (origin && Math.abs(e.clientX - origin.x) > 6) {
        origin.moved = true;
        setDragTarget('range-draw');
        onSetRangeActive?.(true);
        const s = Math.max(0, Math.min(origin.minute, min));
        const end = Math.min(1439.99, Math.max(origin.minute, min));
        onChangeRange(s, Math.max(s + 1 / 60, end));
        return;
      }
      onSeek(min);
    } else if (dragTarget === 'range-draw') {
      const origin = dragOriginRef.current;
      if (origin) {
        origin.moved = true;
        const s = Math.max(0, Math.min(origin.minute, min));
        const end = Math.min(1439.99, Math.max(origin.minute, min));
        onChangeRange(s, Math.max(s + 1 / 60, end));
      }
    } else if (dragTarget === 'start') {
      onChangeRange(Math.max(0, Math.min(min, rangeEnd - 1 / 60)), rangeEnd);
    } else if (dragTarget === 'end') {
      onChangeRange(rangeStart, Math.min(1439.99, Math.max(min, rangeStart + 1 / 60)));
    }
  };

  const handlePointerUp = () => {
    setDragTarget(null);
    dragOriginRef.current = null;
  };

  const handleTimelineContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const min = clientXToMinute(e.clientX);
    if (!rangeActive) {
      onSetRangeActive?.(true);
      onChangeRange(Math.max(0, min - 5), Math.min(1439.99, min + 5));
    }
    setContextMenu({
      x: Math.min(window.innerWidth - 236, Math.max(8, e.clientX)),
      y: Math.min(window.innerHeight - 170, Math.max(8, e.clientY)),
      minute: min,
    });
  };

  const showSeconds = windowMinutes <= 15;
  const majorTickCount = windowMinutes < 1 ? 10 : 12;
  const ticks = Array.from({ length: majorTickCount + 1 }, (_, i) => {
    const minute = startMinute + (i / majorTickCount) * windowMinutes;
    const totalSec = Math.floor(Math.max(0, Math.min(1440 * 60, minute * 60)));
    const hh = Math.floor((totalSec / 3600) % 24);
    const mm = Math.floor((totalSec % 3600) / 60);
    const ss = totalSec % 60;
    const label =
      windowMinutes >= 1440 && i === majorTickCount
        ? '24:00'
        : showSeconds
        ? `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`
        : `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    return { pct: (i / majorTickCount) * 100, label };
  });

  const minorTicks = Array.from({ length: majorTickCount * 2 + 1 }, (_, i) => (i / (majorTickCount * 2)) * 100);

  const effectivePlayheadMin = mode === 'live' ? liveNowMinute : playheadMinute;
  const playheadPct = Math.max(0, Math.min(100, minuteToPct(effectivePlayheadMin)));
  const rangeStartPct = Math.max(0, Math.min(100, minuteToPct(rangeStart)));
  const rangeEndPct = Math.max(0, Math.min(100, minuteToPct(rangeEnd)));
  const durationSec = Math.max(0, Math.round((rangeEnd - rangeStart) * 60));
  const durationLabel =
    durationSec >= 3600
      ? `${(durationSec / 3600).toFixed(1)}h`
      : durationSec >= 60
      ? `${Math.round(durationSec / 60)}m`
      : `${durationSec}s`;

  const visibleEvents = events.filter(
    (ev) => ev.date === date && (!selectedCamera || syncAll || ev.cameraId === selectedCamera.id)
  );
  const visibleBookmarks = bookmarks.filter(
    (bm) => bm.date === date && (!selectedCamera || syncAll || bm.cameraId === selectedCamera.id)
  );

  // Calendar grid generation
  const firstDayWeekday = new Date(calYear, calMonth, 1).getDay();
  const daysInCalMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const calCells: Array<{ day: number | null; iso: string | null }> = [];
  for (let i = 0; i < firstDayWeekday; i++) calCells.push({ day: null, iso: null });
  for (let d = 1; d <= daysInCalMonth; d++) {
    const iso = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    calCells.push({ day: d, iso });
  }

  const prevMonth = () => {
    if (calMonth === 0) {
      setCalMonth(11);
      setCalYear((y) => y - 1);
    } else {
      setCalMonth((m) => m - 1);
    }
  };
  const nextMonth = () => {
    if (calMonth === 11) {
      setCalMonth(0);
      setCalYear((y) => y + 1);
    } else {
      setCalMonth((m) => m + 1);
    }
  };

  const monthHeading = `${MONTH_NAMES[(Number(date.split('-')[1]) || 12) - 1]} ${date.split('-')[0]}`;

  return (
    <section className="relative shrink-0 bg-[#171c22] border-t border-[#2a333e] select-none">
      {/* Iconic Nx Witness Bottom Center Collapse / Expand Handle */}
      <button
        onClick={onToggleCollapse}
        className="absolute -top-4 left-1/2 -translate-x-1/2 z-30 flex h-4 w-12 items-center justify-center border border-b-0 border-[#36414f] bg-[#212832] text-[#9fb0c3] hover:bg-[#2ea8e6]/20 hover:text-white transition-colors cursor-pointer"
        title={collapsed ? 'Show playback controls' : 'Hide playback controls'}
        aria-label={collapsed ? 'Show playback controls' : 'Hide playback controls'}
      >
        {collapsed ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
      </button>

      {!collapsed && (
        <div className="flex flex-col">
          {/* Top strip: Camera info, Zoom scale, Exact Time Interval Export Inputs, Bookmark */}
          <div className="flex flex-wrap min-h-[26px] items-center justify-between gap-2 px-3 py-0.5 bg-[#13171d] border-b border-[#252d37] text-[11px]">
            <div className="flex min-w-0 items-center gap-2 text-[#8d9bab]">
              <span className="font-medium text-[#d8e2ee] truncate">
                {selectedCamera ? selectedCamera.name : 'No camera selected'}
              </span>
              <span className="text-[#4a5664]">·</span>
              <span className="font-mono-tech text-[10px] tabular-nums text-[#9fb0c3]">{date}</span>
              <span className="text-[#4a5664]">·</span>
              <span
                className="font-mono-tech text-[10px] tabular-nums text-[#53b8f2]"
                title="Scroll mouse wheel on timeline to zoom from 1 second to 24 hours"
              >
                Window: {formatWindowLabel(windowMinutes)}
              </span>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
              {rangeActive ? (
                <div className="flex items-center gap-1.5 bg-[#1b232c] border border-[#2ea8e6]/50 px-2 py-0.5">
                  <span className="text-[10px] text-[#9fb0c3]">From</span>
                  <input
                    type="time"
                    step="1"
                    value={minuteToTimeInput(rangeStart)}
                    onChange={(e) => {
                      const val = timeInputToMinute(e.target.value);
                      if (val !== null) onChangeRange(Math.min(val, rangeEnd - 1 / 60), rangeEnd);
                    }}
                    aria-label="Export start time"
                    className="h-5 bg-[#11161c] border border-[#323d4b] px-1 font-mono-tech text-[10px] text-white outline-none focus:border-[#2ea8e6]"
                  />
                  <span className="text-[10px] text-[#9fb0c3]">To</span>
                  <input
                    type="time"
                    step="1"
                    value={minuteToTimeInput(rangeEnd)}
                    onChange={(e) => {
                      const val = timeInputToMinute(e.target.value);
                      if (val !== null) onChangeRange(rangeStart, Math.max(val, rangeStart + 1 / 60));
                    }}
                    aria-label="Export end time"
                    className="h-5 bg-[#11161c] border border-[#323d4b] px-1 font-mono-tech text-[10px] text-white outline-none focus:border-[#2ea8e6]"
                  />
                  <span className="font-mono-tech text-[10px] text-[#53b8f2] tabular-nums">
                    ({durationLabel})
                  </span>
                  <button
                    onClick={onOpenExportModal}
                    className="flex h-5 items-center gap-1 bg-[#2ea8e6] px-2 text-[10px] font-semibold text-[#051018] hover:brightness-110 cursor-pointer"
                  >
                    <Download size={11} />
                    Export
                  </button>
                  <button
                    onClick={onToggleRangeMode}
                    className="flex h-5 w-5 items-center justify-center text-[#9fb0c3] hover:text-white cursor-pointer"
                    title="Clear range selection"
                  >
                    <X size={12} />
                  </button>
                </div>
              ) : (
                <>
                  <button
                    onClick={onAddBookmark}
                    className="flex h-5 items-center gap-1 px-2 text-[10px] text-[#9fb0c3] hover:bg-[#232b36] hover:text-white cursor-pointer"
                    title="Add bookmark at playhead"
                  >
                    <Bookmark size={11} />
                    <span className="hidden sm:inline">Bookmark</span>
                  </button>
                  <button
                    onClick={onToggleRangeMode}
                    className="flex h-5 items-center gap-1 px-2 text-[10px] text-[#9fb0c3] hover:bg-[#232b36] hover:text-white cursor-pointer"
                    title="Select time range in hours/minutes/seconds to export footage"
                  >
                    <Scissors size={11} />
                    <span className="hidden sm:inline">Select range</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Authentic Nx Witness 3-Column Playback Panel */}
          <div className="flex flex-col md:flex-row md:items-stretch min-h-[80px]">
            {/* LEFT BLOCK: Spring-back Shuttle Speed Slider + 5 Transport Buttons (<< / >> control speed!) + Real-time Clock */}
            <div className="flex shrink-0 flex-col justify-between gap-1 px-2.5 py-1.5 bg-[#1b2129] border-b md:border-b-0 md:border-r border-[#2b3440] md:w-[202px]">
              {/* Spring-Back Jog Shuttle Speed Slider (holds while pressed, returns to 1× on release!) */}
              <div className="flex items-center gap-1.5 px-0.5">
                <input
                  type="range"
                  min={0}
                  max={SPEED_STEPS.length - 1}
                  step={1}
                  value={shuttleHolding ? shuttleIdx : SPEED_STEPS.indexOf(playbackSpeed) >= 0 ? SPEED_STEPS.indexOf(playbackSpeed) : NEUTRAL_SPEED_INDEX}
                  onPointerDown={() => setShuttleHolding(true)}
                  onChange={(e) => {
                    const idx = Number(e.target.value);
                    setShuttleHolding(true);
                    setShuttleIdx(idx);
                    onChangeSpeed(SPEED_STEPS[idx] ?? 1);
                  }}
                  onPointerUp={releaseShuttle}
                  onMouseUp={releaseShuttle}
                  onTouchEnd={releaseShuttle}
                  onPointerCancel={releaseShuttle}
                  aria-label="Speed shuttle slider (hold to change speed, release to reset to 1x)"
                  title="Hold & drag to adjust speed — auto-returns to 1× when released"
                  className="h-1 flex-1 accent-[#53b8f2] cursor-pointer"
                />
                <span className="w-10 text-right font-mono-tech text-[10px] tabular-nums text-[#d8e2ee]">
                  {playbackSpeed}×
                </span>
              </div>

              {/* 5 Nx-style Transport Buttons: |<  << (slower)  ||/>  >> (faster)  >| */}
              <div className="grid grid-cols-5 gap-0.5">
                <button
                  onClick={onJumpPrevEvent}
                  className="flex h-6 items-center justify-center bg-[#252d38] text-[#c7d3e0] hover:bg-[#333f4e] hover:text-white cursor-pointer"
                  title="Previous event"
                  aria-label="Previous event"
                >
                  <SkipBack size={12} />
                </button>
                <button
                  onClick={() => stepPlaybackSpeed(-1)}
                  className="flex h-6 items-center justify-center bg-[#252d38] text-[#c7d3e0] hover:bg-[#333f4e] hover:text-white cursor-pointer"
                  title="Decrease playback speed / reverse (<<)"
                  aria-label="Decrease playback speed"
                >
                  <Rewind size={12} />
                </button>
                <button
                  onClick={onTogglePlay}
                  className={`flex h-6 items-center justify-center transition-colors cursor-pointer ${
                    playing
                      ? 'bg-[#2ea8e6] text-[#061018]'
                      : 'bg-[#2f3946] text-white hover:bg-[#2ea8e6] hover:text-[#061018]'
                  }`}
                  title="Play / Pause (Space)"
                  aria-label="Play or pause"
                >
                  {playing ? <Pause size={12} /> : <Play size={12} className="ml-0.5" />}
                </button>
                <button
                  onClick={() => stepPlaybackSpeed(1)}
                  className="flex h-6 items-center justify-center bg-[#252d38] text-[#c7d3e0] hover:bg-[#333f4e] hover:text-white cursor-pointer"
                  title="Increase playback speed (>>)"
                  aria-label="Increase playback speed"
                >
                  <FastForward size={12} />
                </button>
                <button
                  onClick={onJumpNextEvent}
                  className="flex h-6 items-center justify-center bg-[#252d38] text-[#c7d3e0] hover:bg-[#333f4e] hover:text-white cursor-pointer"
                  title="Next event"
                  aria-label="Next event"
                >
                  <SkipForward size={12} />
                </button>
              </div>

              {/* Real-time Current Time Readout (updates live every second!) */}
              <div className="flex items-center justify-between px-0.5">
                <span className="font-mono-tech text-[12px] font-semibold tabular-nums text-[#53b8f2]">
                  {format12HourClock(effectivePlayheadMin)}
                </span>
                <span className="font-mono-tech text-[9px] text-[#7a8b9e]">
                  {mode === 'live' ? 'LIVE REC' : playbackSpeed < 0 ? 'REV' : 'PLAYBACK'}
                </span>
              </div>
            </div>

            {/* CENTER BLOCK: Mouse-wheel zoomable Timeline + Thumbnails + Solid Green/Gray Recording Track */}
            <div
              onWheel={handleWheelZoom}
              className="relative flex min-w-0 flex-1 flex-col justify-end bg-[#151a20] px-2 pt-1 pb-1"
            >
              {/* Optional Thumbnails Filmstrip with -/+ zoom & Floating Playhead Callout */}
              {showFilmstrip && (
                <div className="relative mb-1 flex h-[48px] items-stretch gap-1">
                  <div className="flex shrink-0 flex-col justify-between gap-0.5">
                    <button
                      type="button"
                      onClick={() => stepZoom('in')}
                      className="flex h-[22px] w-5 items-center justify-center border border-[#323c48] bg-[#202730] text-[12px] text-[#c9d4e0] hover:bg-[#2d3744] cursor-pointer"
                      title="Zoom in (or scroll mouse wheel up)"
                    >
                      +
                    </button>
                    <button
                      type="button"
                      onClick={() => stepZoom('out')}
                      className="flex h-[22px] w-5 items-center justify-center border border-[#323c48] bg-[#202730] text-[12px] text-[#c9d4e0] hover:bg-[#2d3744] cursor-pointer"
                      title="Zoom out (or scroll mouse wheel down)"
                    >
                      −
                    </button>
                  </div>

                  <div className="relative grid flex-1 grid-cols-8 gap-px bg-black border border-[#2b3440] overflow-hidden">
                    {Array.from({ length: 8 }).map((_, i) =>
                      selectedCamera?.imageUrl ? (
                        <img
                          key={i}
                          src={selectedCamera.imageUrl}
                          alt=""
                          aria-hidden="true"
                          className="h-full w-full object-cover opacity-80"
                        />
                      ) : (
                        <div key={i} className="h-full w-full bg-[#1b222a]" />
                      )
                    )}
                    <div
                      style={{ left: `${playheadPct}%` }}
                      className="pointer-events-none absolute inset-y-0 z-10 w-[2px] -translate-x-1/2 bg-white shadow-[0_0_6px_rgba(255,255,255,0.65)]"
                    />
                  </div>

                  {/* Floating Nx Witness Timestamp Callout above playhead */}
                  <div
                    style={{ left: `calc(24px + (100% - 24px) * ${playheadPct / 100})` }}
                    className="pointer-events-none absolute -top-10 z-30 -translate-x-1/2 bg-[#dce3ea] text-[#11161c] px-2 py-0.5 text-center shadow-lg border border-black/30"
                  >
                    <div className="font-mono-tech text-[9px] leading-tight text-[#415060]">
                      {formatShortDate(date)}
                    </div>
                    <div className="font-mono-tech text-[10px] font-bold leading-tight tabular-nums">
                      {format12HourClock(effectivePlayheadMin)}
                    </div>
                  </div>
                </div>
              )}

              {/* Month Header + Ruler Ticks (switches automatically to HH:MM:SS when zoomed close!) */}
              <div className="relative h-[28px] w-full border-t border-[#242c36]">
                <div className="text-center text-[10px] font-medium text-[#b6c3d1] leading-[14px]">
                  {monthHeading}
                </div>
                <div className="relative h-[14px] w-full">
                  {minorTicks.map((pct, i) => (
                    <span
                      key={`m-${i}`}
                      style={{ left: `${pct}%` }}
                      className={`absolute bottom-0 w-px bg-[#586575] ${i % 2 === 0 ? 'h-2.5' : 'h-1.5 opacity-60'}`}
                    />
                  ))}
                  {ticks.map((t, idx) => (
                    <span
                      key={`t-${idx}`}
                      style={{ left: `${t.pct}%` }}
                      className={`absolute -top-[1px] font-mono-tech text-[9px] tabular-nums text-[#8e9cae] leading-none whitespace-nowrap ${
                        idx === 0
                          ? ''
                          : idx === ticks.length - 1
                          ? '-translate-x-full'
                          : '-translate-x-1/2 hidden sm:inline'
                      }`}
                    >
                      {t.label}
                    </span>
                  ))}
                </div>
              </div>

              {/* Primary Recording Track Bar (Solid Gray = No Record, Solid Green = Recorded) */}
              <div
                ref={railRef}
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  setContextMenu(null);
                  const min = clientXToMinute(e.clientX);
                  e.currentTarget.setPointerCapture(e.pointerId);
                  dragOriginRef.current = { x: e.clientX, minute: min, moved: false };
                  setDragTarget('playhead');
                  onSeek(min);
                }}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onPointerLeave={() => {
                  setHoverMinute(null);
                  if (!dragTarget) dragOriginRef.current = null;
                }}
                onContextMenu={handleTimelineContextMenu}
                title="Click to seek · Drag horizontally to select export range · Right-click selection to export · Scroll wheel to zoom (1s–24h)"
                className="relative h-[22px] w-full cursor-crosshair bg-[#4e5864] border border-[#2c343e] overflow-visible"
              >
                {/* Solid Green Recorded Footage Segments */}
                {activeSegments.map((seg, idx) => {
                  const segStart = (seg.startPct / 100) * 1440;
                  const segEnd = ((seg.startPct + seg.widthPct) / 100) * 1440;
                  if (segEnd < startMinute || segStart > endMinute) return null;
                  const left = Math.max(0, minuteToPct(segStart));
                  const right = Math.min(100, minuteToPct(segEnd));
                  return (
                    <div
                      key={idx}
                      style={{ left: `${left}%`, width: `${Math.max(0.4, right - left)}%` }}
                      className="absolute inset-y-0 bg-[#40c057] border-r border-[#2b6b36]/70"
                    />
                  );
                })}

                {/* Live Recording Advancing Edge when camera is writing real-time */}
                {date === TODAY_ISO && selectedCamera?.recording && liveNowMinute >= startMinute && liveNowMinute <= endMinute && (
                  <div
                    style={{ left: `${minuteToPct(liveNowMinute)}%` }}
                    className="pointer-events-none absolute inset-y-0 w-[2px] bg-[#b2f2bb] z-[6]"
                    title={`Live recording: ${formatMinuteToTime(liveNowMinute)}`}
                  />
                )}

                {/* Camera name overlaid cleanly on left edge of timeline bar like Nx Witness */}
                {selectedCamera && (
                  <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 z-[5] text-[10px] font-medium text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] truncate max-w-[260px]">
                    {selectedCamera.name}
                    {selectedCamera.model ? ` (${selectedCamera.model})` : ''}
                  </span>
                )}

                {/* Export Range Selection Overlay (right-click to export!) */}
                {rangeActive && (
                  <div
                    onContextMenu={handleTimelineContextMenu}
                    style={{
                      left: `${rangeStartPct}%`,
                      width: `${Math.max(1, rangeEndPct - rangeStartPct)}%`,
                    }}
                    title="Right-click to Export Selection or Save .vms Archive"
                    className="absolute inset-y-0 z-15 bg-sky-400/35 border-y-2 border-sky-300 cursor-context-menu"
                  >
                    <button
                      type="button"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        railRef.current?.setPointerCapture(e.pointerId);
                        setDragTarget('start');
                      }}
                      className="absolute -left-1.5 -top-1 -bottom-1 w-2.5 bg-sky-300 cursor-ew-resize hover:bg-white"
                      title="Drag export start time"
                    />
                    <button
                      type="button"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        railRef.current?.setPointerCapture(e.pointerId);
                        setDragTarget('end');
                      }}
                      className="absolute -right-1.5 -top-1 -bottom-1 w-2.5 bg-sky-300 cursor-ew-resize hover:bg-white"
                      title="Drag export end time"
                    />
                  </div>
                )}

                {/* Event Markers */}
                {visibleEvents.map((ev) => {
                  if (ev.minuteOfDay < startMinute || ev.minuteOfDay > endMinute) return null;
                  const left = minuteToPct(ev.minuteOfDay);
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        onSeek(ev.minuteOfDay);
                      }}
                      style={{ left: `${left}%` }}
                      title={`${ev.timestampLabel} · ${ev.title}`}
                      className={`absolute inset-y-0 w-[3px] -translate-x-1/2 z-10 cursor-pointer ${
                        ev.type === 'warning' ? 'bg-red-500' : 'bg-amber-400'
                      }`}
                    />
                  );
                })}

                {/* Bookmark Pins */}
                {visibleBookmarks.map((bm) => {
                  if (bm.minuteOfDay < startMinute || bm.minuteOfDay > endMinute) return null;
                  const left = minuteToPct(bm.minuteOfDay);
                  return (
                    <button
                      key={bm.id}
                      type="button"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        onSeek(bm.minuteOfDay);
                      }}
                      style={{ left: `${left}%` }}
                      title={`Bookmark: ${bm.title}`}
                      className="absolute -top-1.5 z-20 h-3 w-2 -translate-x-1/2 bg-sky-400 border border-black/60 cursor-pointer"
                    />
                  );
                })}

                {/* Real-time Hover Timestamp (always exact HH:MM:SS as you scroll over green/gray bar!) */}
                {hoverMinute !== null && (
                  <div
                    style={{ left: `${hoverPct}%` }}
                    className="pointer-events-none absolute -top-7 z-30 -translate-x-1/2 bg-black/95 border border-white/25 px-1.5 py-0.5 font-mono-tech text-[10px] tabular-nums text-white whitespace-nowrap"
                  >
                    {formatMinuteToTime(hoverMinute)}
                  </div>
                )}

                {/* Playhead White Vertical Needle */}
                <div
                  style={{ left: `${playheadPct}%` }}
                  className="pointer-events-none absolute -top-3.5 -bottom-1 z-20 w-[2px] -translate-x-1/2 bg-white shadow-[0_0_8px_rgba(255,255,255,0.65)]"
                />
              </div>

              {/* Thin Secondary Full-Day Overview / Scrollbar Lane (click to jump view window!) */}
              <div
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  if (rect.width <= 0) return;
                  const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                  setViewCenterMin(pct * 1440);
                }}
                className="relative mt-[3px] h-[7px] w-full bg-[#242b33] overflow-hidden cursor-pointer"
                title="Overview bar — click to reposition zoomed timeline"
              >
                {activeSegments.map((seg, idx) => (
                  <div
                    key={`ov-${idx}`}
                    style={{ left: `${seg.startPct}%`, width: `${Math.max(0.3, seg.widthPct)}%` }}
                    className="absolute inset-y-0 bg-[#2e8b43]/75"
                  />
                ))}
                <div
                  style={{
                    left: `${(startMinute / 1440) * 100}%`,
                    width: `${Math.max(1.2, (windowMinutes / 1440) * 100)}%`,
                  }}
                  className="absolute inset-y-0 border border-[#8fa2b8] bg-white/15"
                />
              </div>
            </div>

            {/* RIGHT BLOCK: Volume Slider + 2x2 Display Buttons */}
            <div className="relative flex shrink-0 flex-col justify-between gap-1 px-2.5 py-1.5 bg-[#1b2129] border-t md:border-t-0 md:border-l border-[#2b3440] md:w-[172px]">
              <div className="flex items-center gap-1.5">
                <button
                  onClick={onToggleMute}
                  className="text-[#a8b6c7] hover:text-white cursor-pointer"
                  aria-label="Toggle mute"
                  title={muted ? 'Unmute audio' : 'Mute audio'}
                >
                  {muted || volume === 0 ? <VolumeX size={13} /> : <Volume2 size={13} />}
                </button>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={muted ? 0 : volume}
                  onChange={(e) => onChangeVolume(Number(e.target.value))}
                  aria-label="Audio volume"
                  className="h-1 flex-1 accent-[#d8e2ee] cursor-pointer"
                />
                {mode === 'playback' && onOpenAiSearch && (
                  <button
                    type="button"
                    onClick={onOpenAiSearch}
                    className="flex h-5 shrink-0 items-center gap-1 border border-emerald-500/45 bg-emerald-950/60 px-1.5 text-[9px] font-semibold text-emerald-300 hover:bg-emerald-500 hover:text-[#03120b] cursor-pointer transition-colors"
                    title="Take playback snapshot & find person/object across all cameras with AI"
                    aria-label="AI Find Person or Object in Playback"
                  >
                    <ScanSearch size={11} />
                    <span>Find</span>
                  </button>
                )}
                {onTogglePtzPanel && (
                  <button
                    type="button"
                    onClick={onTogglePtzPanel}
                    className={`relative flex h-5 shrink-0 items-center gap-1 border px-1.5 text-[9px] font-semibold tracking-wider transition-colors cursor-pointer ${
                      ptzPanelOpen
                        ? 'border-[#359ce0] bg-[#359ce0] text-[#051018]'
                        : 'border-[#333f4d] bg-[#192028] text-[#b8c6d6] hover:border-[#359ce0] hover:text-white'
                    }`}
                    title={
                      ptzPhysicalSupported
                        ? 'Toggle PTZ crosshair control (ONVIF / Native)'
                        : 'Toggle PTZ crosshair control (Digital zoom & pan)'
                    }
                    aria-label="Toggle PTZ Crosshair"
                  >
                    <Crosshair size={11} />
                    <span>PTZ</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-1">
                <button
                  onClick={onSetLive}
                  className={`relative flex h-[22px] items-center justify-center border text-[10px] font-semibold tracking-wider transition-colors cursor-pointer ${
                    mode === 'live'
                      ? 'bg-[#222c36] border-[#3d4c5c] text-white'
                      : 'bg-[#192028] border-[#2c3540] text-[#8d9bab] hover:text-white'
                  }`}
                  title="Switch to Live view (L)"
                >
                  <span
                    className={`mr-1.5 h-2.5 w-[2px] ${
                      mode === 'live' ? 'bg-[#40c057]' : 'bg-[#4e5864]'
                    }`}
                  />
                  LIVE
                </button>

                <button
                  onClick={onToggleSync}
                  className={`relative flex h-[22px] items-center justify-center border text-[10px] font-semibold tracking-wider transition-colors cursor-pointer ${
                    syncAll
                      ? 'bg-[#222c36] border-[#3d4c5c] text-white'
                      : 'bg-[#192028] border-[#2c3540] text-[#8d9bab] hover:text-white'
                  }`}
                  title="Synchronize playback across all cameras"
                >
                  <span
                    className={`mr-1.5 h-2.5 w-[2px] ${
                      syncAll ? 'bg-[#40c057]' : 'bg-[#4e5864]'
                    }`}
                  />
                  SYNC
                </button>

                <button
                  onClick={onToggleFilmstrip}
                  className={`flex h-[22px] items-center justify-center border transition-colors cursor-pointer ${
                    showFilmstrip
                      ? 'bg-[#25313e] border-[#2ea8e6] text-[#53b8f2]'
                      : 'bg-[#192028] border-[#2c3540] text-[#9fb0c3] hover:text-white'
                  }`}
                  title="Show / hide preview thumbnails"
                  aria-label="Toggle thumbnails"
                >
                  <Film size={13} />
                </button>

                <div ref={calendarRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setCalendarOpen((v) => !v)}
                    className={`flex h-[22px] w-full items-center justify-center border transition-colors cursor-pointer ${
                      calendarOpen
                        ? 'bg-[#25313e] border-[#2ea8e6] text-[#53b8f2]'
                        : 'bg-[#192028] border-[#2c3540] text-[#9fb0c3] hover:text-white'
                    }`}
                    title={`Archive Calendar (${date})`}
                    aria-label="Open archive calendar"
                  >
                    <CalendarIcon size={13} />
                  </button>

                  {calendarOpen && (
                    <div className="absolute bottom-8 right-0 z-50 w-[258px] border border-[#3a4654] bg-[#1a2028] p-3 text-[#d9e2ec] shadow-2xl">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={prevMonth}
                          className="flex h-6 w-6 items-center justify-center text-[#9fb0c3] hover:bg-[#2a333f] hover:text-white cursor-pointer"
                          aria-label="Previous month"
                        >
                          <ChevronLeft size={14} />
                        </button>
                        <span className="text-[12px] font-semibold">
                          {MONTH_NAMES[calMonth]} {calYear}
                        </span>
                        <button
                          type="button"
                          onClick={nextMonth}
                          className="flex h-6 w-6 items-center justify-center text-[#9fb0c3] hover:bg-[#2a333f] hover:text-white cursor-pointer"
                          aria-label="Next month"
                        >
                          <ChevronRight size={14} />
                        </button>
                      </div>

                      <div className="grid grid-cols-7 gap-1 text-center text-[10px] text-[#7f8fa1] mb-1">
                        {WEEKDAYS.map((w) => (
                          <div key={w}>{w}</div>
                        ))}
                      </div>

                      <div className="grid grid-cols-7 gap-1">
                        {calCells.map((cell, idx) => {
                          if (!cell.iso || cell.day === null) {
                            return <div key={`e-${idx}`} className="h-7" />;
                          }
                          const hasRec = recordedDates.has(cell.iso);
                          const isSelected = cell.iso === date;
                          const isToday = cell.iso === TODAY_ISO;
                          return (
                            <button
                              key={cell.iso}
                              type="button"
                              onClick={() => {
                                onChangeDate(cell.iso!);
                                setCalendarOpen(false);
                              }}
                              title={
                                hasRec
                                  ? `${cell.iso} — Recording available`
                                  : `${cell.iso} — No recording`
                              }
                              className={`relative flex h-7 flex-col items-center justify-center text-[11px] font-mono-tech tabular-nums transition-colors cursor-pointer ${
                                isSelected
                                  ? 'ring-2 ring-[#2ea8e6] font-bold text-white'
                                  : ''
                              } ${
                                hasRec
                                  ? 'bg-[#2b8a3e] text-white hover:bg-[#40c057]'
                                  : 'bg-[#242b34] text-[#7c8a9b] hover:bg-[#2f3844] hover:text-[#d0dae5]'
                              }`}
                            >
                              <span>{cell.day}</span>
                              {hasRec && (
                                <span className="absolute bottom-[2px] inset-x-1 h-[2px] bg-[#69db7c]" />
                              )}
                              {isToday && !isSelected && (
                                <span className="absolute top-[2px] right-[2px] h-1 w-1 bg-white" />
                              )}
                            </button>
                          );
                        })}
                      </div>

                      <div className="mt-2.5 flex items-center justify-between border-t border-[#2a333e] pt-2 text-[10px]">
                        <div className="flex items-center gap-3 text-[#9fb0c3]">
                          <span className="flex items-center gap-1">
                            <span className="inline-block h-2.5 w-2.5 bg-[#40c057]" />
                            Recorded
                          </span>
                          <span className="flex items-center gap-1">
                            <span className="inline-block h-2.5 w-2.5 bg-[#242b34] border border-[#3e4855]" />
                            None
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onChangeDate(TODAY_ISO);
                            setCalendarOpen(false);
                          }}
                          className="text-[#53b8f2] hover:underline cursor-pointer"
                        >
                          Today
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Right-click Context Menu on Selected Timeline Range */}
      {contextMenu && (
        <div
          ref={contextMenuRef}
          style={{ left: contextMenu.x, top: contextMenu.y }}
          className="fixed z-50 w-[228px] border border-[#3a4654] bg-[#1a2028] py-1 text-[11px] text-[#e2e8f0] shadow-2xl"
        >
          <div className="border-b border-[#2b3440] px-3 py-1.5 font-mono-tech text-[10px] text-[#79b8ff]">
            {formatMinuteToTime(rangeStart)} – {formatMinuteToTime(rangeEnd)}
          </div>
          <button
            type="button"
            onClick={() => {
              setContextMenu(null);
              onOpenExportModal();
            }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left font-medium text-white hover:bg-[#2f6ec4] cursor-pointer"
          >
            <Download size={12} />
            <span>Export Selection...</span>
          </button>
          {onOpenExportVms && (
            <button
              type="button"
              onClick={() => {
                setContextMenu(null);
                onOpenExportVms();
              }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[#d8e2ee] hover:bg-[#2f6ec4] hover:text-white cursor-pointer"
            >
              <Film size={12} />
              <span>Save All Cameras (.vms)...</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onSeek(contextMenu.minute);
              setContextMenu(null);
              onAddBookmark();
            }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[#d8e2ee] hover:bg-[#2a333f] hover:text-white cursor-pointer"
          >
            <Bookmark size={12} />
            <span>Add Bookmark Here</span>
          </button>
          <div className="my-1 border-t border-[#2b3440]" />
          <button
            type="button"
            onClick={() => {
              setContextMenu(null);
              onSetRangeActive ? onSetRangeActive(false) : onToggleRangeMode();
            }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[#9fb0c3] hover:bg-[#2a333f] hover:text-white cursor-pointer"
          >
            <X size={12} />
            <span>Clear Range Selection</span>
          </button>
        </div>
      )}
    </section>
  );
}
