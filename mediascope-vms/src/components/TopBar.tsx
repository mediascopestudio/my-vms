import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  Bookmark,
  BookOpen,
  Boxes,
  ChevronRight,
  Crosshair,
  Database,
  Download,
  FileText,
  FolderOpen,
  Globe,
  Info,
  List,
  ListOrdered,
  Lock,
  LogOut,
  Maximize2,
  Menu,
  Minimize2,
  Pencil,
  PlayCircle,
  Plus,
  Radar,
  RotateCcw,
  Save,
  Server,
  Settings,
  Shield,
  Sliders,
  Unlock,
  User,
  Video,
  Wifi,
  X,
} from 'lucide-react';
import type { NetworkMode, ServerConfig, UserAccount, WorkspaceTab } from '../types/vms';

interface TopBarProps {
  currentUser: UserAccount;
  tabs: WorkspaceTab[];
  activeTabId: number;
  fullscreen: boolean;
  serverConfig: ServerConfig;
  networkMode: NetworkMode;
  unreadEvents: number;
  isScreenRecording: boolean;
  showInfoHud: boolean;
  showHotspots: boolean;
  showreelEnabled: boolean;
  onSelectTab: (id: number) => void;
  onCreateTab: () => void;
  onCloseTab: (id: number) => void;
  onSaveTab: (id: number) => void;
  onSaveAsTab: (id: number) => void;
  onRevertTab: (id: number) => void;
  onRenameTab: (id: number, name: string) => void;
  onToggleLockTab: (id: number) => void;
  onToggleShareTab: (id: number) => void;
  onOpenLayoutSettings: (id: number) => void;
  onToggleFullscreen: () => void;
  onOpenConnectServer: () => void;
  onDisconnectServer: () => void;
  onBrowseLocalFiles: () => void;
  onToggleScreenRecording: () => void;
  onOpenCameraList: () => void;
  onOpenEventRules: () => void;
  onOpenEventLog: () => void;
  onOpenAuditTrail: () => void;
  onOpenBookmarkLog: () => void;
  onOpenIntegrations: () => void;
  onOpenAddDevices: () => void;
  onToggleShowreel: () => void;
  onToggleInfoHud: () => void;
  onToggleHotspots: () => void;
  onOpenLocalSettings: () => void;
  onOpenAbout: () => void;
  onOpenAddCamera: () => void;
  onOpenAdmin: () => void;
  onOpenEvents: () => void;
  onChangeNetworkMode: (mode: NetworkMode) => void;
  onExportWorkspace: () => void;
  onLogout: () => void;
}

export function TopBar({
  currentUser,
  tabs,
  activeTabId,
  fullscreen,
  serverConfig,
  networkMode,
  unreadEvents,
  isScreenRecording,
  showInfoHud,
  showHotspots,
  showreelEnabled,
  onSelectTab,
  onCreateTab,
  onCloseTab,
  onSaveTab,
  onSaveAsTab,
  onRevertTab,
  onRenameTab,
  onToggleLockTab,
  onToggleShareTab,
  onOpenLayoutSettings,
  onToggleFullscreen,
  onOpenConnectServer,
  onDisconnectServer,
  onBrowseLocalFiles,
  onToggleScreenRecording,
  onOpenCameraList,
  onOpenEventRules,
  onOpenEventLog,
  onOpenAuditTrail,
  onOpenBookmarkLog,
  onOpenIntegrations,
  onOpenAddDevices,
  onToggleShowreel,
  onToggleInfoHud,
  onToggleHotspots,
  onOpenLocalSettings,
  onOpenAbout,
  onOpenAddCamera,
  onOpenAdmin,
  onOpenEvents,
  onChangeNetworkMode,
  onExportWorkspace,
  onLogout,
}: TopBarProps) {
  const isAdmin = currentUser.role === 'admin';
  const [menuOpen, setMenuOpen] = useState(false);
  const [newSubOpen, setNewSubOpen] = useState(false);
  const [openSubOpen, setOpenSubOpen] = useState(false);
  const [addSubOpen, setAddSubOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [contextTab, setContextTab] = useState<{ id: number; x: number; y: number } | null>(null);
  const [editingTabId, setEditingTabId] = useState<number | null>(null);
  const [editingText, setEditingText] = useState('');
  const menuRef = useRef<HTMLDivElement>(null);
  const userRef = useRef<HTMLDivElement>(null);
  const ctxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const closeAll = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
        setNewSubOpen(false);
      }
      if (userRef.current && !userRef.current.contains(e.target as Node)) setUserMenuOpen(false);
      if (ctxRef.current && !ctxRef.current.contains(e.target as Node)) setContextTab(null);
    };
    document.addEventListener('mousedown', closeAll);
    return () => document.removeEventListener('mousedown', closeAll);
  }, []);

  const targetTab = contextTab ? tabs.find((t) => t.id === contextTab.id) : null;

  const isDirty = (tab: WorkspaceTab) =>
    tab.cameraIds.length !== tab.savedCameraIds.length ||
    tab.cameraIds.some((id, idx) => id !== tab.savedCameraIds[idx]);

  const canDeleteOrUnlock = (tab: WorkspaceTab) => {
    if (isAdmin) return true;
    if (tab.isShared || tab.createdByRole === 'admin') return false;
    return tab.ownerId === currentUser.id;
  };

  const commitRename = () => {
    if (editingTabId !== null && editingText.trim()) {
      onRenameTab(editingTabId, editingText.trim());
    }
    setEditingTabId(null);
  };

  return (
    <header className="relative z-30 flex h-10 shrink-0 items-center bg-[var(--vms-chrome)] border-b border-[var(--vms-border)] select-none">
      {/* Left System Menu */}
      <div ref={menuRef} className="relative flex h-full items-center shrink-0">
        <button
          onClick={() => setMenuOpen((v) => !v)}
          className={`flex h-full w-10 items-center justify-center border-r border-[var(--vms-border)] transition-colors cursor-pointer ${
            menuOpen
              ? 'bg-[var(--vms-chrome-alt)] text-[var(--vms-text)]'
              : 'text-[var(--vms-text-muted)] hover:bg-[var(--vms-chrome-alt)] hover:text-[var(--vms-text)]'
          }`}
          title="System menu"
          aria-label="System menu"
        >
          <Menu size={16} />
        </button>
        <div
          className="hidden sm:flex h-full items-center gap-1.5 border-r border-[var(--vms-border)] px-2.5 shrink-0"
          title="MediaScope VMS"
        >
          <img
            src="/assets/aistudio/MediaScope_VMS_Surveillance_Icon_deb84c61.png"
            alt="MediaScope VMS"
            className="h-6 w-6 rounded-sm object-cover"
          />
          <span className="text-[11px] font-semibold tracking-tight text-[var(--vms-text)] whitespace-nowrap">
            MediaScope
          </span>
        </div>

        {menuOpen && (
          <div className="absolute left-0 top-10 z-50 w-72 border border-[var(--vms-border-strong)] bg-[#2b3139] text-[#e6edf3] shadow-2xl py-1 text-[12px]">
            <button
              onClick={() => {
                setMenuOpen(false);
                setNewSubOpen(false);
                setOpenSubOpen(false);
                setAddSubOpen(false);
                onOpenConnectServer();
              }}
              className="flex w-full items-center justify-between px-3.5 py-2 hover:bg-[#3a424d] text-left cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <Server size={14} className="text-[#2ea8e6]" />
                Connect to Another Server...
              </span>
              <span className="text-[11px] font-mono-tech text-[#8d99a8]">Ctrl+Shift+C</span>
            </button>

            <button
              onClick={() => {
                setMenuOpen(false);
                onDisconnectServer();
              }}
              className="flex w-full items-center justify-between px-3.5 py-2 hover:bg-[#3a424d] text-left cursor-pointer"
            >
              <span className="flex items-center gap-2.5 pl-[22px] text-[#c5d0dc]">
                Disconnect from Server
              </span>
              <span className="text-[11px] font-mono-tech text-[#8d99a8]">Ctrl+Shift+D</span>
            </button>

            <div className="my-1 border-t border-[#3e4652]" />

            {/* Submenu: New > */}
            <div
              className="relative"
              onMouseEnter={() => setNewSubOpen(true)}
              onMouseLeave={() => setNewSubOpen(false)}
            >
              <button
                type="button"
                onClick={() => setNewSubOpen((v) => !v)}
                className="flex w-full items-center justify-between px-3.5 py-2 hover:bg-[#3a424d] text-left cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Plus size={14} className="text-[#9fb0c2]" />
                  New
                </span>
                <ChevronRight size={13} className="text-[#8d99a8]" />
              </button>

              {newSubOpen && (
                <div className="absolute left-full top-0 z-50 w-56 border border-[var(--vms-border-strong)] bg-[#2b3139] shadow-2xl py-1 text-[12px]">
                  <button
                    onClick={() => {
                      setMenuOpen(false);
                      setNewSubOpen(false);
                      onCreateTab();
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2 hover:bg-[#3a424d] text-left cursor-pointer"
                  >
                    <Plus size={13} />
                    Layout Tab
                  </button>
                  <button
                    onClick={() => {
                      setMenuOpen(false);
                      setNewSubOpen(false);
                      onSaveTab(activeTabId);
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2 hover:bg-[#3a424d] text-left cursor-pointer"
                  >
                    <Save size={13} />
                    Save current layout
                  </button>
                  <button
                    onClick={() => {
                      setMenuOpen(false);
                      setNewSubOpen(false);
                      onSaveAsTab(activeTabId);
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2 hover:bg-[#3a424d] text-left cursor-pointer"
                  >
                    <Save size={13} />
                    Save layout as...
                  </button>
                  <button
                    onClick={() => {
                      setMenuOpen(false);
                      setNewSubOpen(false);
                      onOpenLayoutSettings(activeTabId);
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2 hover:bg-[#3a424d] text-left cursor-pointer"
                  >
                    <Sliders size={13} />
                    Layout settings...
                  </button>
                  {isAdmin && (
                    <>
                      <div className="my-1 border-t border-[#3e4652]" />
                      <button
                        onClick={() => {
                          setMenuOpen(false);
                          setNewSubOpen(false);
                          onOpenAddCamera();
                        }}
                        className="flex w-full items-center gap-2 px-3 py-2 hover:bg-[#3a424d] text-left cursor-pointer"
                      >
                        <Radar size={13} className="text-[#2ea8e6]" />
                        Camera / ONVIF Scan
                      </button>
                      <button
                        onClick={() => {
                          setMenuOpen(false);
                          setNewSubOpen(false);
                          onOpenAdmin();
                        }}
                        className="flex w-full items-center gap-2 px-3 py-2 hover:bg-[#3a424d] text-left cursor-pointer"
                      >
                        <Shield size={13} className="text-emerald-400" />
                        System Administration
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Submenu: Open > */}
            <div
              className="relative"
              onMouseEnter={() => setOpenSubOpen(true)}
              onMouseLeave={() => setOpenSubOpen(false)}
            >
              <button
                type="button"
                onClick={() => setOpenSubOpen((v) => !v)}
                className="flex w-full items-center justify-between px-3.5 py-2 hover:bg-[#3a424d] text-left cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <FolderOpen size={14} className="text-[#9fb0c2]" />
                  Open
                </span>
                <ChevronRight size={13} className="text-[#8d99a8]" />
              </button>
              {openSubOpen && (
                <div className="absolute left-full top-0 z-50 w-60 border border-[var(--vms-border-strong)] bg-[#2b3139] shadow-2xl py-1 text-[12px]">
                  {isAdmin && (
                    <>
                      <button
                        onClick={() => { setMenuOpen(false); setOpenSubOpen(false); onOpenEventRules(); }}
                        className="flex w-full items-center justify-between px-3 py-2 hover:bg-[#3a424d] text-left cursor-pointer"
                      >
                        <span className="flex items-center gap-2"><BellRing size={13} />Event Rules</span>
                        <span className="text-[10px] font-mono-tech text-[#8d99a8]">Ctrl+E</span>
                      </button>
                      <button
                        onClick={() => { setMenuOpen(false); setOpenSubOpen(false); onOpenEventLog(); }}
                        className="flex w-full items-center gap-2 px-3 py-2 hover:bg-[#3a424d] text-left cursor-pointer"
                      >
                        <ListOrdered size={13} />Event Log
                      </button>
                      <button
                        onClick={() => { setMenuOpen(false); setOpenSubOpen(false); onOpenCameraList(); }}
                        className="flex w-full items-center justify-between px-3 py-2 hover:bg-[#3a424d] text-left cursor-pointer"
                      >
                        <span className="flex items-center gap-2"><List size={13} />Camera List</span>
                        <span className="text-[10px] font-mono-tech text-[#8d99a8]">Ctrl+M</span>
                      </button>
                      <div className="my-1 border-t border-[#3e4652]" />
                    </>
                  )}
                  <button
                    onClick={() => { setMenuOpen(false); setOpenSubOpen(false); onBrowseLocalFiles(); }}
                    className="flex w-full items-center gap-2 px-3 py-2 hover:bg-[#3a424d] text-left cursor-pointer"
                  >
                    <FolderOpen size={13} />Browse Local / .VMS Files
                  </button>
                </div>
              )}
            </div>

            <div className="my-1 border-t border-[#3e4652]" />

            <button
              onClick={() => {
                setMenuOpen(false);
                setNewSubOpen(false);
                onToggleScreenRecording();
              }}
              className="flex w-full items-center justify-between px-3.5 py-2 hover:bg-[#3a424d] text-left cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <Video
                  size={14}
                  className={isScreenRecording ? 'text-red-400' : 'text-[#9fb0c2]'}
                />
                {isScreenRecording ? 'Stop Screen Recording' : 'Start Screen Recording'}
              </span>
              <span className="text-[11px] font-mono-tech text-[#8d99a8]">Alt+R</span>
            </button>

            <button
              onClick={() => { setMenuOpen(false); onOpenBookmarkLog(); }}
              className="flex w-full items-center justify-between px-3.5 py-2 hover:bg-[#3a424d] text-left cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <Bookmark size={14} className="text-[#9fb0c2]" />
                Bookmark Log...
              </span>
              <span className="text-[11px] font-mono-tech text-[#8d99a8]">Ctrl+B</span>
            </button>

            <button
              onClick={() => { setMenuOpen(false); onToggleShowreel(); }}
              className="flex w-full items-center gap-2.5 px-3.5 py-2 hover:bg-[#3a424d] text-left cursor-pointer"
            >
              <PlayCircle size={14} className={showreelEnabled ? 'text-emerald-400' : 'text-[#9fb0c2]'} />
              {showreelEnabled ? 'Stop Showreel Tour' : 'Start Showreel Tour'}
            </button>

            {isAdmin && (
              <>
                <div className="my-1 border-t border-[#3e4652]" />
                <button
                  onClick={() => { setMenuOpen(false); onOpenAdmin(); }}
                  className="flex w-full items-center justify-between px-3.5 py-2 hover:bg-[#3a424d] text-left cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <Shield size={14} className="text-emerald-400" />
                    Site Administration...
                  </span>
                  <span className="text-[11px] font-mono-tech text-[#8d99a8]">Ctrl+Alt+A</span>
                </button>

                <button
                  onClick={() => { setMenuOpen(false); onOpenIntegrations(); }}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 hover:bg-[#3a424d] text-left cursor-pointer"
                >
                  <Boxes size={14} className="text-[#9fb0c2]" />
                  Integrations...
                </button>

                <button
                  onClick={() => { setMenuOpen(false); onOpenAuditTrail(); }}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 hover:bg-[#3a424d] text-left cursor-pointer"
                >
                  <FileText size={14} className="text-[#9fb0c2]" />
                  Audit Trail...
                </button>

                {/* Submenu: Add > (Admin Only) */}
                <div
                  className="relative"
                  onMouseEnter={() => setAddSubOpen(true)}
                  onMouseLeave={() => setAddSubOpen(false)}
                >
                  <button
                    type="button"
                    onClick={() => setAddSubOpen((v) => !v)}
                    className="flex w-full items-center justify-between px-3.5 py-2 hover:bg-[#3a424d] text-left cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <Plus size={14} className="text-[#9fb0c2]" />
                      Add
                    </span>
                    <ChevronRight size={13} className="text-[#8d99a8]" />
                  </button>
                  {addSubOpen && (
                    <div className="absolute left-full top-0 z-50 w-56 border border-[var(--vms-border-strong)] bg-[#2b3139] shadow-2xl py-1 text-[12px]">
                      <button
                        onClick={() => { setMenuOpen(false); setAddSubOpen(false); onOpenAddDevices(); }}
                        className="flex w-full items-center gap-2 px-3 py-2 hover:bg-[#3a424d] text-left cursor-pointer"
                      >
                        <Radar size={13} className="text-[#2ea8e6]" />
                        Device... (IP / Subnet)
                      </button>
                      <button
                        onClick={() => { setMenuOpen(false); setAddSubOpen(false); onOpenIntegrations(); }}
                        className="flex w-full items-center gap-2 px-3 py-2 hover:bg-[#3a424d] text-left cursor-pointer"
                      >
                        <Boxes size={13} />
                        Integration...
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}

            <div className="my-1 border-t border-[#3e4652]" />

            <button
              onClick={() => {
                setMenuOpen(false);
                setNewSubOpen(false);
                onToggleInfoHud();
              }}
              className="flex w-full items-center justify-between px-3.5 py-2 hover:bg-[#3a424d] text-left cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <Info size={14} className={showInfoHud ? 'text-[#2ea8e6]' : 'text-[#9fb0c2]'} />
                {showInfoHud ? 'Hide Info HUD' : 'Show Info HUD'}
              </span>
              <span className="text-[11px] font-mono-tech text-[#8d99a8]">Alt+I</span>
            </button>

            <button
              onClick={() => {
                setMenuOpen(false);
                setNewSubOpen(false);
                onToggleHotspots();
              }}
              className="flex w-full items-center justify-between px-3.5 py-2 hover:bg-[#3a424d] text-left cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <Crosshair size={14} className={showHotspots ? 'text-[#2ea8e6]' : 'text-[#9fb0c2]'} />
                {showHotspots ? 'Hide Camera Hotspots' : 'Show Camera Hotspots'}
              </span>
              <span className="text-[11px] font-mono-tech text-[#8d99a8]">H</span>
            </button>

            <div className="my-1 border-t border-[#3e4652]" />

            <button
              onClick={() => {
                setMenuOpen(false);
                setNewSubOpen(false);
                onOpenLocalSettings();
              }}
              className="flex w-full items-center gap-2.5 px-3.5 py-2 hover:bg-[#3a424d] text-left cursor-pointer"
            >
              <Settings size={14} className="text-[#9fb0c2]" />
              Local Settings...
            </button>

            {isAdmin && (
              <>
                <div className="my-1 border-t border-[#3e4652] px-3.5 pt-1.5">
                  <div className="mb-1 flex items-center gap-1.5 text-[10px] font-medium text-[#8d99a8]">
                    <Wifi size={11} />
                    Network adaptive mode
                  </div>
                  <div className="grid grid-cols-4 gap-1 pb-1">
                    {(['auto', 'high', 'medium', 'low'] as const).map((m) => (
                      <button
                        key={m}
                        onClick={() => onChangeNetworkMode(m)}
                        className={`h-6 text-[10px] capitalize border cursor-pointer ${
                          networkMode === m
                            ? 'bg-[#193b52] border-[#2ea8e6] text-white'
                            : 'bg-[#1f242c] border-[#3e4652] text-[#9fb0c2]'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  onClick={() => {
                    setMenuOpen(false);
                    setNewSubOpen(false);
                    onExportWorkspace();
                  }}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 hover:bg-[#3a424d] text-left cursor-pointer"
                >
                  <Download size={14} className="text-[#9fb0c2]" />
                  Export workspace backup
                </button>
              </>
            )}

            <div className="my-1 border-t border-[#3e4652]" />

            <button
              onClick={() => {
                setMenuOpen(false);
                setNewSubOpen(false);
                onOpenAbout();
              }}
              className="flex w-full items-center justify-between px-3.5 py-2 hover:bg-[#3a424d] text-left cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <Info size={14} className="text-[#9fb0c2]" />
                About...
              </span>
              <span className="text-[11px] font-mono-tech text-[#8d99a8]">F1</span>
            </button>
            <button
              onClick={() => {
                setMenuOpen(false);
                setNewSubOpen(false);
                onOpenAbout();
              }}
              className="flex w-full items-center gap-2.5 px-3.5 py-2 hover:bg-[#3a424d] text-left cursor-pointer"
            >
              <BookOpen size={14} className="text-[#9fb0c2]" />
              User Manual...
            </button>

            <div className="my-1 border-t border-[#3e4652]" />

            <button
              onClick={() => {
                setMenuOpen(false);
                setNewSubOpen(false);
                onLogout();
              }}
              className="flex w-full items-center justify-between px-3.5 py-2 text-red-400 hover:bg-red-500/10 text-left cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <LogOut size={14} />
                Exit / Sign out ({currentUser.username})
              </span>
              <span className="text-[11px] font-mono-tech text-red-300/70">Alt+F4</span>
            </button>
          </div>
        )}
      </div>

      {/* Layout Tabs (Right-click for Save / Save As / Lock / Share / Settings!) */}
      <nav
        aria-label="Layout tabs"
        className="flex h-full min-w-0 flex-1 items-stretch overflow-x-auto vms-scroll"
      >
        {tabs.map((tab) => {
          const active = tab.id === activeTabId;
          const dirty = isDirty(tab);
          const isEditing = editingTabId === tab.id;
          const deletable = canDeleteOrUnlock(tab);

          return (
            <div
              key={tab.id}
              onClick={() => onSelectTab(tab.id)}
              onContextMenu={(e) => {
                e.preventDefault();
                onSelectTab(tab.id);
                setContextTab({
                  id: tab.id,
                  x: Math.min(e.clientX, window.innerWidth - 230),
                  y: 42,
                });
              }}
              onDoubleClick={() => {
                if (canDeleteOrUnlock(tab)) {
                  setEditingTabId(tab.id);
                  setEditingText(tab.name);
                }
              }}
              role="tab"
              aria-selected={active}
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') onSelectTab(tab.id);
              }}
              className={`group relative flex h-full min-w-[110px] max-w-[210px] shrink-0 items-center gap-1.5 px-2.5 border-r border-[var(--vms-border)] text-[12px] cursor-pointer transition-colors ${
                active
                  ? 'bg-[var(--vms-chrome-alt)] text-[var(--vms-text)] font-medium'
                  : 'bg-[var(--vms-chrome)] text-[var(--vms-text-muted)] hover:bg-[var(--vms-panel)] hover:text-[var(--vms-text)]'
              }`}
              title="Right-click for Save, Save As, Lock, Share & Layout Settings"
            >
              {active && (
                <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--vms-accent)]" />
              )}

              {tab.isShared && (
                <Globe size={11} className="shrink-0 text-[var(--vms-accent)]" />
              )}
              {tab.isLocked && (
                <Lock size={11} className="shrink-0 text-amber-400" />
              )}

              {isEditing ? (
                <input
                  autoFocus
                  value={editingText}
                  onChange={(e) => setEditingText(e.target.value)}
                  onBlur={commitRename}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitRename();
                    if (e.key === 'Escape') setEditingTabId(null);
                  }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full bg-[var(--vms-canvas)] px-1 py-0.5 text-[12px] text-[var(--vms-text)] border border-[var(--vms-accent)] outline-none"
                />
              ) : (
                <span className="truncate whitespace-nowrap flex-1">
                  {tab.name}
                  {dirty ? ' *' : ''}
                </span>
              )}

              {tabs.length > 1 && deletable && !isEditing && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseTab(tab.id);
                  }}
                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-sm hover:bg-[var(--vms-border-strong)] cursor-pointer ${
                    active ? 'opacity-70 hover:opacity-100' : 'opacity-0 group-hover:opacity-70'
                  }`}
                  title="Close layout"
                >
                  <X size={11} />
                </button>
              )}
            </div>
          );
        })}

        <button
          onClick={onCreateTab}
          className="flex h-full w-9 shrink-0 items-center justify-center text-[var(--vms-text-muted)] hover:bg-[var(--vms-chrome-alt)] hover:text-[var(--vms-text)] border-r border-[var(--vms-border)] cursor-pointer"
          title="New layout tab"
          aria-label="New layout tab"
        >
          <Plus size={15} />
        </button>
      </nav>

      {/* Right Utility Controls (Clean, NO layout size buttons!) */}
      <div className="flex h-full shrink-0 items-center border-l border-[var(--vms-border)]">
        {isAdmin && (
          <button
            onClick={onOpenAdmin}
            className="hidden md:flex h-full items-center gap-1.5 px-3 text-[12px] text-[var(--vms-text)] hover:bg-[var(--vms-chrome-alt)] border-r border-[var(--vms-border)] whitespace-nowrap cursor-pointer"
            title="Admin settings (Users, Servers, Recording, DB, Theme)"
          >
            <Settings size={14} className="text-[var(--vms-accent)]" />
            <span>Admin</span>
          </button>
        )}

        <button
          onClick={onOpenEvents}
          className="relative flex h-full w-9 items-center justify-center text-[var(--vms-text-muted)] hover:bg-[var(--vms-chrome-alt)] hover:text-[var(--vms-text)] cursor-pointer"
          title="Events & notifications"
        >
          <Bell size={15} />
          {unreadEvents > 0 && (
            <span className="absolute right-2 top-2.5 h-1.5 w-1.5 rounded-full bg-amber-400" />
          )}
        </button>

        <div
          className="hidden sm:flex h-full items-center px-2.5 border-l border-[var(--vms-border)] text-[var(--vms-text-muted)]"
          title={`Network adaptive mode: ${networkMode.toUpperCase()} · Server ${serverConfig.connected ? 'connected' : 'local'}`}
        >
          <Database
            size={14}
            className={serverConfig.connected ? 'text-emerald-400' : 'text-[var(--vms-text-dim)]'}
          />
        </div>

        {/* User Account Menu */}
        <div ref={userRef} className="relative flex h-full items-center">
          <button
            onClick={() => setUserMenuOpen((v) => !v)}
            className="flex h-full items-center gap-1.5 px-2.5 border-l border-[var(--vms-border)] text-[11px] text-[var(--vms-text)] hover:bg-[var(--vms-chrome-alt)] whitespace-nowrap cursor-pointer"
            title="Account menu"
          >
            {isAdmin ? (
              <Shield size={13} className="text-[var(--vms-accent)]" />
            ) : (
              <User size={13} className="text-[var(--vms-text-muted)]" />
            )}
            <span className="hidden sm:inline">{currentUser.username}</span>
          </button>

          {userMenuOpen && (
            <div className="absolute right-0 top-10 z-50 w-52 border border-[var(--vms-border-strong)] bg-[var(--vms-panel)] shadow-2xl py-1.5 text-[12px]">
              <div className="px-3 py-1.5 border-b border-[var(--vms-border)]">
                <div className="font-medium text-[var(--vms-text)]">
                  {currentUser.displayName}
                </div>
                <div className="text-[11px] text-[var(--vms-text-dim)] capitalize">
                  Role: {currentUser.role}
                </div>
              </div>
              {isAdmin && (
                <button
                  onClick={() => {
                    setUserMenuOpen(false);
                    onOpenAdmin();
                  }}
                  className="flex w-full items-center gap-2 px-3 py-2 text-[var(--vms-text)] hover:bg-[var(--vms-chrome-alt)] cursor-pointer"
                >
                  <Settings size={13} />
                  Open Admin Console
                </button>
              )}
              <button
                onClick={() => {
                  setUserMenuOpen(false);
                  onLogout();
                }}
                className="flex w-full items-center gap-2 px-3 py-2 text-red-400 hover:bg-red-500/10 cursor-pointer"
              >
                <LogOut size={13} />
                Sign out / Switch user
              </button>
            </div>
          )}
        </div>

        <button
          onClick={onToggleFullscreen}
          className="flex h-full w-9 items-center justify-center text-[var(--vms-text-muted)] hover:bg-[var(--vms-chrome-alt)] hover:text-[var(--vms-text)] border-l border-[var(--vms-border)] cursor-pointer"
          title={fullscreen ? 'Exit fullscreen (F)' : 'Fullscreen (F)'}
        >
          {fullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
        </button>
      </div>

      {/* Right-Click Context Menu for Layout Tabs */}
      {contextTab && targetTab && (
        <div
          ref={ctxRef}
          style={{ left: contextTab.x, top: contextTab.y }}
          className="fixed z-50 w-56 border border-[var(--vms-border-strong)] bg-[var(--vms-panel)] shadow-2xl py-1 text-[12px]"
        >
          <div className="px-3 py-1 text-[10px] font-medium text-[var(--vms-text-dim)] border-b border-[var(--vms-border)] truncate">
            {targetTab.name}
            {targetTab.isShared ? ' (Shared)' : ''}
          </div>

          <button
            disabled={!canDeleteOrUnlock(targetTab)}
            onClick={() => {
              onSaveTab(targetTab.id);
              setContextTab(null);
            }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[var(--vms-text)] hover:bg-[var(--vms-chrome-alt)] disabled:opacity-40 cursor-pointer"
          >
            <Save size={13} />
            Save layout
          </button>

          <button
            onClick={() => {
              onSaveAsTab(targetTab.id);
              setContextTab(null);
            }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[var(--vms-text)] hover:bg-[var(--vms-chrome-alt)] cursor-pointer"
          >
            <Plus size={13} />
            Save layout as...
          </button>

          {isDirty(targetTab) && canDeleteOrUnlock(targetTab) && (
            <button
              onClick={() => {
                onRevertTab(targetTab.id);
                setContextTab(null);
              }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-amber-400 hover:bg-[var(--vms-chrome-alt)] cursor-pointer"
            >
              <RotateCcw size={13} />
              Revert unsaved changes
            </button>
          )}

          <button
            disabled={!canDeleteOrUnlock(targetTab)}
            onClick={() => {
              setEditingTabId(targetTab.id);
              setEditingText(targetTab.name);
              setContextTab(null);
            }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[var(--vms-text)] hover:bg-[var(--vms-chrome-alt)] disabled:opacity-40 cursor-pointer"
          >
            <Pencil size={13} />
            Rename layout
          </button>

          <div className="my-1 border-t border-[var(--vms-border)]" />

          <button
            disabled={!canDeleteOrUnlock(targetTab)}
            onClick={() => {
              onToggleLockTab(targetTab.id);
              setContextTab(null);
            }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[var(--vms-text)] hover:bg-[var(--vms-chrome-alt)] disabled:opacity-40 cursor-pointer"
          >
            {targetTab.isLocked ? <Unlock size={13} /> : <Lock size={13} />}
            {targetTab.isLocked ? 'Unlock layout' : 'Lock layout'}
          </button>

          {isAdmin && (
            <button
              onClick={() => {
                onToggleShareTab(targetTab.id);
                setContextTab(null);
              }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[var(--vms-text)] hover:bg-[var(--vms-chrome-alt)] cursor-pointer"
            >
              <Globe size={13} className="text-[var(--vms-accent)]" />
              {targetTab.isShared ? 'Make personal (Unshare)' : 'Share with all users'}
            </button>
          )}

          <button
            disabled={!canDeleteOrUnlock(targetTab)}
            onClick={() => {
              onOpenLayoutSettings(targetTab.id);
              setContextTab(null);
            }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[var(--vms-text)] hover:bg-[var(--vms-chrome-alt)] disabled:opacity-40 cursor-pointer"
          >
            <Sliders size={13} />
            Layout settings...
          </button>

          {tabs.length > 1 && canDeleteOrUnlock(targetTab) && (
            <>
              <div className="my-1 border-t border-[var(--vms-border)]" />
              <button
                onClick={() => {
                  onCloseTab(targetTab.id);
                  setContextTab(null);
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-red-400 hover:bg-red-500/10 cursor-pointer"
              >
                <X size={13} />
                Delete / Close layout
              </button>
            </>
          )}
        </div>
      )}
    </header>
  );
}
