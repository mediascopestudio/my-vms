import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Camera,
  ChevronDown,
  ChevronRight,
  Database,
  Folder,
  Globe,
  HardDrive,
  LayoutGrid,
  Lock,
  Radar,
  Search,
  Server,
  Settings,
  SlidersHorizontal,
  Stethoscope,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CameraItem,
  ServerConfig,
  UserAccount,
  VmsServer,
  WorkspaceTab,
} from '../types/vms';

interface ResourceTreeProps {
  currentUser: UserAccount;
  servers: VmsServer[];
  cameras: CameraItem[];
  tabs: WorkspaceTab[];
  activeTabId: number;
  activeCameraIds: number[];
  selectedCameraId: number | null;
  showIpInTree: boolean;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  serverConfig: ServerConfig;
  onSelectCamera: (id: number) => void;
  onOpenCameraInGrid: (id: number) => void;
  onDragStartCamera: (id: number) => void;
  onDragEndCamera: () => void;
  onMoveCameraToServer: (cameraId: number, serverId: string) => void;
  onSelectTab: (id: number) => void;
  onDeleteTab: (id: number) => void;
  onOpenGroupInTab: (group: string) => void;
  onOpenAddCamera: () => void;
  onOpenCameraSettings: (id: number) => void;
  onOpenEnhancement: (id: number) => void;
  onOpenDiagnostics: (id: number) => void;
  onOpenReplaceCamera: (id: number) => void;
  onOpenAdmin: () => void;
  onDeleteCamera: (id: number) => void;
}

export function ResourceTree({
  currentUser,
  servers,
  cameras,
  tabs,
  activeTabId,
  activeCameraIds,
  selectedCameraId,
  showIpInTree,
  searchInputRef,
  serverConfig,
  onSelectCamera,
  onOpenCameraInGrid,
  onDragStartCamera,
  onDragEndCamera,
  onMoveCameraToServer,
  onSelectTab,
  onDeleteTab,
  onOpenGroupInTab,
  onOpenAddCamera,
  onOpenCameraSettings,
  onOpenEnhancement,
  onOpenDiagnostics,
  onOpenReplaceCamera,
  onOpenAdmin,
  onDeleteCamera,
}: ResourceTreeProps) {
  const isAdmin = currentUser.role === 'admin';
  const [query, setQuery] = useState('');
  const [expandedServers, setExpandedServers] = useState<Record<string, boolean>>({});
  const [layoutsOpen, setLayoutsOpen] = useState(true);
  const [groupsOpen, setGroupsOpen] = useState(true);
  const [hoveredCam, setHoveredCam] = useState<{ cam: CameraItem; top: number } | null>(null);
  const [ctxMenu, setCtxMenu] = useState<{ cam: CameraItem; x: number; y: number } | null>(null);
  const [draggingCamId, setDraggingCamId] = useState<number | null>(null);
  const [dropServerId, setDropServerId] = useState<string | null>(null);
  const ctxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ctxRef.current && !ctxRef.current.contains(e.target as Node)) setCtxMenu(null);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const filteredCameras = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return cameras;
    return cameras.filter((cam) =>
      `${cam.name} ${cam.group} ${cam.brand} ${cam.model} ${cam.serverName} ${cam.address}`
        .toLowerCase()
        .includes(q)
    );
  }, [cameras, query]);

  const groups = useMemo(() => {
    const map = new Map<string, number>();
    cameras.forEach((c) => map.set(c.group, (map.get(c.group) ?? 0) + 1));
    return Array.from(map.entries());
  }, [cameras]);

  const onlineCount = cameras.filter((c) => c.online).length;

  const canDeleteLayout = (tab: WorkspaceTab) => {
    if (isAdmin) return true;
    return !tab.isShared && tab.createdByRole !== 'admin' && tab.ownerId === currentUser.id;
  };

  return (
    <aside className="relative flex h-full w-[248px] shrink-0 flex-col bg-[var(--vms-panel)] border-r border-[var(--vms-border)] select-none">
      {/* Search Bar */}
      <div className="p-2 border-b border-[var(--vms-border)]">
        <div className="flex h-8 items-center gap-2 bg-[var(--vms-canvas)] border border-[var(--vms-border-strong)] px-2.5 focus-within:border-[var(--vms-accent)]">
          <Search size={13} className="text-[var(--vms-text-dim)] shrink-0" />
          <input
            ref={searchInputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search cameras, NVR..."
            className="min-w-0 flex-1 bg-transparent text-[12px] text-[var(--vms-text)] outline-none"
          />
          {query && (
            <button onClick={() => setQuery('')} className="text-[var(--vms-text-dim)] hover:text-[var(--vms-text)] cursor-pointer">
              <X size={12} />
            </button>
          )}
        </div>
      </div>

      {/* Multi-Server / NVR / DVR Tree */}
      <div className="flex-1 overflow-y-auto vms-scroll py-1.5 text-[12px]">
        {servers.map((srv) => {
          const isOpen = expandedServers[srv.id] ?? true;
          const srvCams = filteredCameras.filter((c) => c.serverId === srv.id);
          const isDropTarget = dropServerId === srv.id;

          return (
            <div key={srv.id} className="px-1 mb-1">
              <div
                onDragOver={(e) => {
                  if (!isAdmin || draggingCamId === null) return;
                  e.preventDefault();
                  setDropServerId(srv.id);
                }}
                onDragLeave={() => setDropServerId((prev) => (prev === srv.id ? null : prev))}
                onDrop={(e) => {
                  e.preventDefault();
                  if (isAdmin && draggingCamId !== null) {
                    onMoveCameraToServer(draggingCamId, srv.id);
                  }
                  setDropServerId(null);
                  setDraggingCamId(null);
                }}
                className={`group flex h-8 items-center gap-1.5 px-1.5 transition-colors ${
                  isDropTarget
                    ? 'bg-[var(--vms-accent-soft)] ring-1 ring-[var(--vms-accent)]'
                    : 'hover:bg-[var(--vms-chrome-alt)]'
                }`}
                title={isAdmin ? 'Drop a camera here to move it to this server' : undefined}
              >
                <button
                  onClick={() =>
                    setExpandedServers((prev) => ({ ...prev, [srv.id]: !isOpen }))
                  }
                  className="flex flex-1 min-w-0 items-center gap-1.5 text-left cursor-pointer"
                >
                  {isOpen ? (
                    <ChevronDown size={13} className="text-[var(--vms-text-dim)] shrink-0" />
                  ) : (
                    <ChevronRight size={13} className="text-[var(--vms-text-dim)] shrink-0" />
                  )}
                  {srv.type === 'NVR' || srv.type === 'DVR' ? (
                    <HardDrive size={13} className="text-amber-400 shrink-0" />
                  ) : (
                    <Server
                      size={13}
                      className={srv.online ? 'text-emerald-400 shrink-0' : 'text-red-400 shrink-0'}
                    />
                  )}
                  <span className="truncate font-medium text-[var(--vms-text)]">
                    {srv.name}
                  </span>
                </button>
                <span className="font-mono-tech text-[10px] text-[var(--vms-text-dim)]">
                  {srvCams.length}
                </span>
              </div>

              {isOpen && (
                <div className="mt-0.5 pl-3 pr-0.5 space-y-0.5">
                  {srvCams.map((cam) => {
                    const isSelected = cam.id === selectedCameraId;
                    const onLayout = activeCameraIds.includes(cam.id);
                    const recDot = !cam.online
                      ? 'bg-red-500/80'
                      : !cam.recording || cam.recordingMode === 'off'
                      ? 'border border-[var(--vms-text-dim)] bg-transparent'
                      : cam.recordingMode === 'motion' || cam.recordingMode === 'ai-events'
                      ? 'bg-red-500'
                      : 'bg-emerald-500';

                    return (
                      <div
                        key={cam.id}
                        draggable
                        onDragStart={() => {
                          setDraggingCamId(cam.id);
                          onDragStartCamera(cam.id);
                        }}
                        onDragEnd={() => {
                          setDraggingCamId(null);
                          setDropServerId(null);
                          onDragEndCamera();
                        }}
                        onClick={() => onSelectCamera(cam.id)}
                        onDoubleClick={() => onOpenCameraInGrid(cam.id)}
                        onMouseEnter={(e) => {
                          if (cam.imageUrl && cam.online) {
                            const rect = e.currentTarget.getBoundingClientRect();
                            setHoveredCam({
                              cam,
                              top: Math.min(rect.top, window.innerHeight - 160),
                            });
                          }
                        }}
                        onMouseLeave={() => setHoveredCam(null)}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          onSelectCamera(cam.id);
                          setHoveredCam(null);
                          setCtxMenu({
                            cam,
                            x: Math.min(e.clientX, window.innerWidth - 220),
                            y: Math.min(e.clientY, window.innerHeight - 240),
                          });
                        }}
                        className={`group flex min-h-[28px] cursor-pointer items-center gap-1.5 px-2 py-0.5 transition-colors ${
                          isSelected
                            ? 'bg-[var(--vms-accent-soft)] text-[var(--vms-text)]'
                            : 'text-[var(--vms-text-muted)] hover:bg-[var(--vms-chrome-alt)] hover:text-[var(--vms-text)]'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 shrink-0 rounded-full ${recDot}`}
                          title={cam.recording ? `Recording: ${cam.recordingMode}` : 'Not recording'}
                        />
                        <Camera
                          size={12}
                          className={
                            !cam.online
                              ? 'text-red-500 shrink-0'
                              : isSelected
                              ? 'text-[var(--vms-accent)] shrink-0'
                              : 'text-[var(--vms-text-muted)] shrink-0'
                          }
                        />
                        <div className="min-w-0 flex-1">
                          <div className={`truncate ${onLayout ? 'font-semibold text-[var(--vms-text)]' : ''}`}>
                            {cam.name}
                          </div>
                          {showIpInTree && (
                            <div className="font-mono-tech text-[9px] text-[var(--vms-text-dim)] truncate">
                              {cam.address}
                            </div>
                          )}
                        </div>
                        {isAdmin && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteCamera(cam.id);
                            }}
                            className="hidden h-5 w-5 shrink-0 items-center justify-center text-[var(--vms-text-dim)] hover:text-red-400 group-hover:flex cursor-pointer"
                            title="Delete camera (Admin)"
                          >
                            <Trash2 size={11} />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}

        {isAdmin && (
          <button
            onClick={onOpenAddCamera}
            className="mx-2 mt-1 flex h-7 w-[calc(100%-16px)] items-center gap-2 px-2 text-left text-[11px] text-[var(--vms-accent)] hover:bg-[var(--vms-chrome-alt)] cursor-pointer"
          >
            <Radar size={13} />
            <span>Add camera / NVR / ONVIF</span>
          </button>
        )}

        <div className="my-2 border-t border-[var(--vms-border)]" />

        {/* Layouts Section */}
        <div className="px-1">
          <button
            onClick={() => setLayoutsOpen((v) => !v)}
            className="flex h-7 w-full items-center gap-1.5 px-1.5 text-left text-[11px] font-medium text-[var(--vms-text-dim)] hover:bg-[var(--vms-chrome-alt)] cursor-pointer"
          >
            {layoutsOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
            <span>Layouts</span>
            <span className="ml-auto font-mono-tech text-[10px]">{tabs.length}</span>
          </button>

          {layoutsOpen && (
            <div className="mt-0.5 pl-3 space-y-0.5">
              {tabs.map((tab) => {
                const active = tab.id === activeTabId;
                const deletable = canDeleteLayout(tab);
                return (
                  <div
                    key={tab.id}
                    onClick={() => onSelectTab(tab.id)}
                    className={`group flex h-7 cursor-pointer items-center gap-1.5 px-2 transition-colors ${
                      active
                        ? 'bg-[var(--vms-chrome-alt)] text-[var(--vms-text)] font-medium'
                        : 'text-[var(--vms-text-muted)] hover:bg-[var(--vms-chrome-alt)] hover:text-[var(--vms-text)]'
                    }`}
                  >
                    {tab.isShared ? (
                      <Globe size={12} className="text-[var(--vms-accent)] shrink-0" />
                    ) : (
                      <LayoutGrid size={12} className="text-[var(--vms-text-dim)] shrink-0" />
                    )}
                    <span className="truncate flex-1">{tab.name}</span>
                    {tab.isLocked && (
                      <Lock size={11} className="text-amber-400 shrink-0" />
                    )}
                    {deletable && tabs.length > 1 && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteTab(tab.id);
                        }}
                        className="hidden h-5 w-5 items-center justify-center text-[var(--vms-text-dim)] hover:text-red-400 group-hover:flex cursor-pointer"
                        title="Delete layout"
                      >
                        <Trash2 size={11} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Camera Groups */}
        <div className="mt-2 px-1">
          <button
            onClick={() => setGroupsOpen((v) => !v)}
            className="flex h-7 w-full items-center gap-1.5 px-1.5 text-left text-[11px] font-medium text-[var(--vms-text-dim)] hover:bg-[var(--vms-chrome-alt)] cursor-pointer"
          >
            {groupsOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
            <span>Camera groups</span>
          </button>
          {groupsOpen && (
            <div className="mt-0.5 pl-3 space-y-0.5">
              {groups.map(([group, count]) => (
                <button
                  key={group}
                  onClick={() => onOpenGroupInTab(group)}
                  className="flex h-7 w-full items-center gap-2 px-2 text-left text-[var(--vms-text-muted)] hover:bg-[var(--vms-chrome-alt)] hover:text-[var(--vms-text)] cursor-pointer"
                >
                  <Folder size={12} className="shrink-0" />
                  <span className="truncate flex-1">{group}</span>
                  <span className="font-mono-tech text-[10px] text-[var(--vms-text-dim)]">
                    {count}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Footer DB & Online Status */}
      <div className="shrink-0 border-t border-[var(--vms-border)] bg-[var(--vms-chrome)] px-3 py-2 text-[11px]">
        <button
          onClick={() => (isAdmin ? onOpenAdmin() : undefined)}
          className={`flex w-full items-center justify-between text-[var(--vms-text-muted)] ${
            isAdmin ? 'hover:text-[var(--vms-text)] cursor-pointer' : 'cursor-default'
          }`}
        >
          <span className="flex items-center gap-1.5 truncate">
            <Database
              size={12}
              className={serverConfig.connected ? 'text-emerald-400 shrink-0' : 'shrink-0'}
            />
            <span className="truncate">
              {serverConfig.connected ? serverConfig.dbEngine : 'Local DB mode'}
            </span>
          </span>
          <span className="font-mono-tech text-[10px]">
            {onlineCount}/{cameras.length} on
          </span>
        </button>
      </div>

      {/* Hover Thumbnail Preview Card (Nx Witness Resource Panel Feature!) */}
      {hoveredCam && hoveredCam.cam.imageUrl && (
        <div
          style={{ top: hoveredCam.top }}
          className="pointer-events-none fixed left-[256px] z-50 w-[196px] overflow-hidden border border-[var(--vms-border-strong)] bg-[#11161c] shadow-2xl"
        >
          <img
            src={hoveredCam.cam.imageUrl}
            alt=""
            className="h-[110px] w-full object-cover"
          />
          <div className="px-2 py-1 text-[10px]">
            <div className="font-medium text-white truncate">{hoveredCam.cam.name}</div>
            <div className="font-mono-tech text-[#8fa0b2] truncate">
              {hoveredCam.cam.address} · {hoveredCam.cam.resolution}
            </div>
          </div>
        </div>
      )}

      {/* Right-Click Camera Context Menu */}
      {ctxMenu && (
        <div
          ref={ctxRef}
          style={{ left: ctxMenu.x, top: ctxMenu.y }}
          className="fixed z-50 w-52 border border-[var(--vms-border-strong)] bg-[#252c35] text-[#e6edf3] shadow-2xl py-1 text-[12px]"
        >
          <div className="px-3 py-1 text-[10px] font-medium text-[#8d99a8] border-b border-[#343e4a] truncate">
            {ctxMenu.cam.name}
          </div>
          <button
            onClick={() => {
              onOpenCameraInGrid(ctxMenu.cam.id);
              setCtxMenu(null);
            }}
            className="flex w-full items-center gap-2 px-3 py-1.5 hover:bg-[#343e4a] text-left cursor-pointer"
          >
            <Camera size={13} />
            Open on layout
          </button>
          <button
            onClick={() => {
              onOpenEnhancement(ctxMenu.cam.id);
              setCtxMenu(null);
            }}
            className="flex w-full items-center gap-2 px-3 py-1.5 hover:bg-[#343e4a] text-left cursor-pointer"
          >
            <SlidersHorizontal size={13} />
            Image Enhancement...
          </button>
          {isAdmin && (
            <>
              <div className="my-1 border-t border-[#343e4a]" />
              <button
                onClick={() => {
                  onOpenDiagnostics(ctxMenu.cam.id);
                  setCtxMenu(null);
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 hover:bg-[#343e4a] text-left cursor-pointer"
              >
                <Stethoscope size={13} />
                Run Diagnostics
              </button>
              <button
                onClick={() => {
                  onOpenCameraSettings(ctxMenu.cam.id);
                  setCtxMenu(null);
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 hover:bg-[#343e4a] text-left cursor-pointer"
              >
                <Settings size={13} className="text-[#2ea8e6]" />
                Camera Settings...
              </button>
              <button
                onClick={() => {
                  onOpenReplaceCamera(ctxMenu.cam.id);
                  setCtxMenu(null);
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 hover:bg-[#343e4a] text-left cursor-pointer"
              >
                <ArrowLeftRight size={13} />
                Replace Camera...
              </button>
              <button
                onClick={() => {
                  onDeleteCamera(ctxMenu.cam.id);
                  setCtxMenu(null);
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-red-400 hover:bg-red-500/15 text-left cursor-pointer"
              >
                <Trash2 size={13} />
                Delete Camera
              </button>
            </>
          )}
        </div>
      )}
    </aside>
  );
}
