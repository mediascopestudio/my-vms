import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bell,
  Bookmark,
  Camera,
  Check,
  Info,
  Lock,
  Plus,
  Save,
  Search,
  Sparkles,
  Trash2,
  Wifi,
} from 'lucide-react';
import { ALL_CAMERA_BRANDS, CAMERA_GROUPS, formatMinuteToTime } from '../data/seedData';
import type {
  BookmarkItem,
  CameraBrand,
  CameraItem,
  EventCategory,
  RecordingMode,
  ResolutionOption,
  RightPanelTab,
  StreamProtocol,
  VmsEvent,
} from '../types/vms';

interface InspectorPanelProps {
  activeTab: RightPanelTab;
  isAdmin: boolean;
  events: VmsEvent[];
  bookmarks: BookmarkItem[];
  selectedCamera: CameraItem | null;
  cameras: CameraItem[];
  onChangeTab: (tab: RightPanelTab) => void;
  onJumpToTime: (cameraId: number, minuteOfDay: number, date: string) => void;
  onOpenBookmarkModal: () => void;
  onDeleteBookmark: (id: string) => void;
  onUpdateCamera: (id: number, patch: Partial<CameraItem>) => void;
  onDeleteCamera: (id: number) => void;
}

const PROTOCOLS: StreamProtocol[] = ['ONVIF', 'RTSP', 'WebRTC', 'HLS', 'MJPEG', 'HTTP'];
const RESOLUTIONS: ResolutionOption[] = [
  '3840x2160',
  '2560x1440',
  '1920x1080',
  '1280x720',
  '640x480',
];

export function InspectorPanel({
  activeTab,
  isAdmin,
  events,
  bookmarks,
  selectedCamera,
  cameras,
  onChangeTab,
  onJumpToTime,
  onOpenBookmarkModal,
  onDeleteBookmark,
  onUpdateCamera,
  onDeleteCamera,
}: InspectorPanelProps) {
  const [eventFilter, setEventFilter] = useState<'all' | EventCategory>('all');
  const [eventQuery, setEventQuery] = useState('');
  const [draft, setDraft] = useState<Partial<CameraItem>>({});
  const [savedFlag, setSavedFlag] = useState(false);

  useEffect(() => {
    if (selectedCamera) {
      setDraft({ ...selectedCamera });
    }
  }, [selectedCamera]);

  const filteredEvents = useMemo(() => {
    const q = eventQuery.trim().toLowerCase();
    return events.filter((e) => {
      if (eventFilter !== 'all' && e.type !== eventFilter) return false;
      if (!q) return true;
      return `${e.title} ${e.detail} ${e.cameraName}`.toLowerCase().includes(q);
    });
  }, [events, eventFilter, eventQuery]);

  const handleSaveDetails = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !selectedCamera || !draft.name?.trim()) return;
    onUpdateCamera(selectedCamera.id, { ...draft, name: draft.name.trim() });
    setSavedFlag(true);
    window.setTimeout(() => setSavedFlag(false), 1800);
  };

  const tabItems: Array<{ id: RightPanelTab; label: string; icon: React.ReactNode }> = [
    { id: 'events', label: 'Events', icon: <Bell size={13} /> },
    { id: 'bookmarks', label: 'Bookmarks', icon: <Bookmark size={13} /> },
    { id: 'details', label: 'Camera', icon: <Info size={13} /> },
  ];

  return (
    <aside className="flex h-full w-[268px] shrink-0 flex-col bg-[var(--vms-panel)] border-l border-[var(--vms-border)] select-none">
      <div className="grid h-10 shrink-0 grid-cols-3 border-b border-[var(--vms-border)] bg-[var(--vms-chrome)]">
        {tabItems.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => onChangeTab(tab.id)}
              className={`relative flex h-full items-center justify-center gap-1.5 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'text-[var(--vms-text)] bg-[var(--vms-chrome-alt)]'
                  : 'text-[var(--vms-text-muted)] hover:text-[var(--vms-text)]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {active && (
                <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--vms-accent)]" />
              )}
            </button>
          );
        })}
      </div>

      <div className="flex-1 overflow-y-auto vms-scroll">
        {activeTab === 'events' && (
          <div className="p-2.5 space-y-2.5">
            <div className="flex h-8 items-center gap-2 bg-[var(--vms-canvas)] border border-[var(--vms-border-strong)] px-2 focus-within:border-[var(--vms-accent)]">
              <Search size={12} className="text-[var(--vms-text-dim)]" />
              <input
                value={eventQuery}
                onChange={(e) => setEventQuery(e.target.value)}
                placeholder="Filter events..."
                className="min-w-0 flex-1 bg-transparent text-[11px] text-[var(--vms-text)] outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-1">
              {(
                [
                  ['all', 'All'],
                  ['motion', 'Motion'],
                  ['ai', 'AI'],
                  ['warning', 'Alerts'],
                  ['system', 'System'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setEventFilter(id)}
                  className={`h-6 px-2 text-[11px] border cursor-pointer ${
                    eventFilter === id
                      ? 'bg-[var(--vms-accent-soft)] border-[var(--vms-accent)] text-[var(--vms-text)]'
                      : 'bg-[var(--vms-chrome)] border-[var(--vms-border)] text-[var(--vms-text-muted)] hover:text-[var(--vms-text)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="divide-y divide-[var(--vms-border)] border-t border-[var(--vms-border)]">
              {filteredEvents.map((ev) => {
                const thumb = cameras.find((c) => c.id === ev.cameraId)?.imageUrl;
                return (
                  <button
                    key={ev.id}
                    onClick={() => onJumpToTime(ev.cameraId, ev.minuteOfDay, ev.date)}
                    className="flex w-full items-start gap-2.5 py-2.5 text-left hover:bg-[var(--vms-chrome-alt)] px-1.5 -mx-1.5 transition-colors cursor-pointer"
                  >
                    <div className="h-10 w-14 shrink-0 overflow-hidden bg-black border border-[var(--vms-border)]">
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={ev.cameraName}
                          className="h-full w-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[var(--vms-text-dim)]">
                          <Camera size={13} />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        {ev.type === 'warning' ? (
                          <AlertTriangle size={11} className="text-red-400 shrink-0" />
                        ) : ev.type === 'ai' ? (
                          <Sparkles size={11} className="text-[var(--vms-accent)] shrink-0" />
                        ) : ev.type === 'system' ? (
                          <Wifi size={11} className="text-emerald-400 shrink-0" />
                        ) : (
                          <Activity size={11} className="text-amber-400 shrink-0" />
                        )}
                        <span className="truncate text-[12px] font-medium text-[var(--vms-text)]">
                          {ev.title}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-[var(--vms-text-muted)]">
                        {ev.cameraName} · {ev.detail}
                      </div>
                      <div className="mt-0.5 font-mono-tech text-[10px] text-[var(--vms-text-dim)]">
                        {ev.timestampLabel}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'bookmarks' && (
          <div className="p-2.5 space-y-2.5">
            <button
              onClick={onOpenBookmarkModal}
              className="flex h-8 w-full items-center justify-center gap-1.5 border border-[var(--vms-accent)] bg-[var(--vms-accent-soft)] text-[12px] font-medium text-[var(--vms-text)] cursor-pointer"
            >
              <Plus size={14} />
              Add bookmark
            </button>

            <div className="divide-y divide-[var(--vms-border)] border-t border-[var(--vms-border)]">
              {bookmarks.map((bm) => (
                <div key={bm.id} className="flex items-start justify-between gap-2 py-2.5">
                  <button
                    onClick={() => onJumpToTime(bm.cameraId, bm.minuteOfDay, bm.date)}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <div className="truncate text-[12px] font-medium text-[var(--vms-text)]">
                      {bm.title}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[var(--vms-text-muted)]">
                      {bm.cameraName} · {bm.tag}
                    </div>
                    <div className="mt-1 font-mono-tech text-[10px] text-[var(--vms-accent)]">
                      {bm.date} · {formatMinuteToTime(bm.minuteOfDay)} ({bm.durationSec}s)
                    </div>
                  </button>
                  <button
                    onClick={() => onDeleteBookmark(bm.id)}
                    className="flex h-6 w-6 shrink-0 items-center justify-center text-[var(--vms-text-dim)] hover:text-red-400 cursor-pointer"
                    title="Delete bookmark"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'details' && (
          <div className="p-3">
            {!selectedCamera ? (
              <div className="py-10 text-center text-[12px] text-[var(--vms-text-dim)]">
                Select a camera to view details.
              </div>
            ) : !isAdmin ? (
              <div className="space-y-2.5 text-[12px]">
                <div className="flex items-center gap-2 border-b border-[var(--vms-border)] pb-2 text-[var(--vms-text-muted)]">
                  <Lock size={13} />
                  <span className="text-[11px]">Read-only (Admin required to edit)</span>
                </div>
                {[
                  ['Camera', selectedCamera.name],
                  ['Server', selectedCamera.serverName],
                  ['Brand / Model', `${selectedCamera.brand} ${selectedCamera.model}`],
                  ['Protocol', `${selectedCamera.protocol} · Ch. ${selectedCamera.channel}`],
                  ['Address', `${selectedCamera.address}:${selectedCamera.port}`],
                  ['Main Stream', `${selectedCamera.resolution} · ${selectedCamera.fps} fps`],
                  ['Sub Stream', `${selectedCamera.subResolution} · ${selectedCamera.subFps} fps`],
                  ['PTZ Support', selectedCamera.hasPtz ? 'Enabled (on-camera)' : 'Fixed lens'],
                ].map(([k, v]) => (
                  <div
                    key={k}
                    className="flex items-center justify-between gap-2 border-b border-[var(--vms-border)] py-1.5 text-[11px]"
                  >
                    <span className="text-[var(--vms-text-muted)]">{k}</span>
                    <span className="text-right font-mono-tech text-[var(--vms-text)]">{v}</span>
                  </div>
                ))}
              </div>
            ) : (
              <form onSubmit={handleSaveDetails} className="space-y-2.5 text-[11px]">
                <div>
                  <label className="mb-1 block text-[var(--vms-text-muted)]">Name</label>
                  <input
                    value={draft.name ?? ''}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    className="h-8 w-full bg-[var(--vms-canvas)] border border-[var(--vms-border-strong)] px-2 text-[var(--vms-text)] outline-none focus:border-[var(--vms-accent)]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[var(--vms-text-muted)]">Group</label>
                    <select
                      value={draft.group ?? 'Building A'}
                      onChange={(e) => setDraft({ ...draft, group: e.target.value })}
                      className="h-8 w-full bg-[var(--vms-canvas)] border border-[var(--vms-border-strong)] px-1.5 text-[var(--vms-text)]"
                    >
                      {CAMERA_GROUPS.map((g) => (
                        <option key={g} value={g}>{g}</option>
                      ))}
                      <option value="Custom">Custom</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[var(--vms-text-muted)]">Protocol</label>
                    <select
                      value={draft.protocol ?? 'ONVIF'}
                      onChange={(e) =>
                        setDraft({ ...draft, protocol: e.target.value as StreamProtocol })
                      }
                      className="h-8 w-full bg-[var(--vms-canvas)] border border-[var(--vms-border-strong)] px-1.5 text-[var(--vms-text)]"
                    >
                      {PROTOCOLS.map((p) => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[var(--vms-text-muted)]">Brand</label>
                  <select
                    value={draft.brand ?? 'ONVIF Generic'}
                    onChange={(e) =>
                      setDraft({ ...draft, brand: e.target.value as CameraBrand })
                    }
                    className="h-8 w-full bg-[var(--vms-canvas)] border border-[var(--vms-border-strong)] px-1.5 text-[var(--vms-text)]"
                  >
                    {ALL_CAMERA_BRANDS.map((b) => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[var(--vms-text-muted)]">Main Resolution</label>
                    <select
                      value={draft.resolution ?? '1920x1080'}
                      onChange={(e) =>
                        setDraft({ ...draft, resolution: e.target.value as ResolutionOption })
                      }
                      className="h-8 w-full bg-[var(--vms-canvas)] border border-[var(--vms-border-strong)] px-1.5 font-mono-tech text-[10px] text-[var(--vms-text)]"
                    >
                      {RESOLUTIONS.map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[var(--vms-text-muted)]">Sub Resolution</label>
                    <select
                      value={draft.subResolution ?? '640x480'}
                      onChange={(e) =>
                        setDraft({ ...draft, subResolution: e.target.value as ResolutionOption })
                      }
                      className="h-8 w-full bg-[var(--vms-canvas)] border border-[var(--vms-border-strong)] px-1.5 font-mono-tech text-[10px] text-[var(--vms-text)]"
                    >
                      {RESOLUTIONS.map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[var(--vms-text-muted)]">Recording mode</label>
                  <select
                    value={draft.recordingMode ?? 'continuous'}
                    onChange={(e) =>
                      setDraft({ ...draft, recordingMode: e.target.value as RecordingMode })
                    }
                    className="h-8 w-full bg-[var(--vms-canvas)] border border-[var(--vms-border-strong)] px-1.5 text-[var(--vms-text)]"
                  >
                    <option value="continuous">Continuous 24/7</option>
                    <option value="motion">Motion Only</option>
                    <option value="ai-events">AI Events Only</option>
                    <option value="scheduled">Scheduled</option>
                    <option value="off">Disabled</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[var(--vms-text-muted)]">Main Stream URL</label>
                  <input
                    value={draft.streamUrl ?? ''}
                    onChange={(e) => setDraft({ ...draft, streamUrl: e.target.value })}
                    placeholder="http://localhost:1984/api/stream.mp4?src=cam"
                    className="h-8 w-full bg-[var(--vms-canvas)] border border-[var(--vms-border-strong)] px-2 font-mono-tech text-[10px] text-[var(--vms-text)]"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-4 pt-1">
                  <label className="flex cursor-pointer items-center gap-1.5 text-[var(--vms-text)]">
                    <input
                      type="checkbox"
                      checked={Boolean(draft.hasPtz)}
                      onChange={(e) => setDraft({ ...draft, hasPtz: e.target.checked })}
                      className="accent-[var(--vms-accent)]"
                    />
                    PTZ capable
                  </label>
                  <label className="flex cursor-pointer items-center gap-1.5 text-[var(--vms-text)]">
                    <input
                      type="checkbox"
                      checked={Boolean(draft.online)}
                      onChange={(e) => setDraft({ ...draft, online: e.target.checked })}
                      className="accent-[var(--vms-accent)]"
                    />
                    Online
                  </label>
                  <label className="flex cursor-pointer items-center gap-1.5 text-[var(--vms-text)]">
                    <input
                      type="checkbox"
                      checked={Boolean(draft.recording)}
                      onChange={(e) => setDraft({ ...draft, recording: e.target.checked })}
                      className="accent-emerald-500"
                    />
                    Record
                  </label>
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="submit"
                    className="flex h-8 flex-1 items-center justify-center gap-1.5 bg-[var(--vms-accent)] text-[12px] font-medium text-[#061018] hover:brightness-110 cursor-pointer"
                  >
                    {savedFlag ? <Check size={14} /> : <Save size={13} />}
                    {savedFlag ? 'Saved' : 'Save changes'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteCamera(selectedCamera.id)}
                    className="flex h-8 w-8 items-center justify-center border border-red-500/40 bg-red-500/10 text-red-400 hover:bg-red-500/20 cursor-pointer"
                    title="Delete camera"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
