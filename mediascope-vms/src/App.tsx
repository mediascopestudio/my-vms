import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, ExternalLink, HelpCircle, Lock, MousePointerSquareDashed, Plus, Trash2, X } from 'lucide-react';
import { AboutModal } from './components/AboutModal';
import { AddDevicesModal } from './components/AddDevicesModal';
import { AdminModal } from './components/AdminModal';
import { AuditTrailModal } from './components/AuditTrailModal';
import { BookmarkLogModal } from './components/BookmarkLogModal';
import { CameraListModal } from './components/CameraListModal';
import { CameraSettingsModal } from './components/CameraSettingsModal';
import { AiVisualSearchModal, type AiSearchMatch } from './components/AiVisualSearchModal';
import { CameraTile, type ExternalTrackTarget } from './components/CameraTile';
import { ConnectServerModal } from './components/ConnectServerModal';
import { DiagnosticsModal } from './components/DiagnosticsModal';
import { EventLogModal } from './components/EventLogModal';
import { EventRulesModal } from './components/EventRulesModal';
import { ExportModal } from './components/ExportModal';
import { ImageEnhancementModal } from './components/ImageEnhancementModal';
import { InspectorPanel } from './components/InspectorPanel';
import { IntegrationsModal } from './components/IntegrationsModal';
import { LayoutSettingsModal } from './components/LayoutSettingsModal';
import { LocalSettingsModal } from './components/LocalSettingsModal';
import { LoginScreen } from './components/LoginScreen';
import { Modals } from './components/Modals';
import { ReplaceCameraModal } from './components/ReplaceCameraModal';
import { ResourceTree } from './components/ResourceTree';
import { TimelineDock } from './components/TimelineDock';
import { TopBar } from './components/TopBar';
import {
  computeAutoGrid,
  defaultLocalSettings,
  defaultRecordingConfig,
  defaultSecuritySettings,
  defaultServerConfig,
  defaultSettings,
  formatMinuteToTime,
  seedAuditEntries,
  seedBookmarks,
  seedCameras,
  seedEventRules,
  seedEvents,
  seedIntegrations,
  seedServers,
  seedTabs,
  seedUsers,
  TODAY_ISO,
} from './data/seedData';
import {
  computeAreaZoomState,
  createPtzController,
  detectPtzCapabilities,
} from './services/ptz/ptzBackends';
import {
  exportWorkspaceBundle,
  createRemoteCamera
} from './services/vmsApi';
import type {
  AuditCategory,
  AuditEntry,
  BookmarkItem,
  CameraItem,
  EventRule,
  ExportRequest,
  HotspotItem,
  IntegrationPlugin,
  LocalSettings,
  ModalType,
  PtzState,
  RecordingConfig,
  RightPanelTab,
  ServerConfig,
  UserAccount,
  VmsEvent,
  VmsRecordingPackage,
  VmsServer,
  VmsSettings,
  WorkspaceTab,
} from './types/vms';

const STORAGE_KEY = 'mediascope-vms-v3';
const DEFAULT_PTZ: PtzState = { zoom: 1, panX: 0, panY: 0 };

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export default function App() {
  const saved = useMemo(() => loadState(), []);

  // Auth & RBAC
  const [users, setUsers] = useState<UserAccount[]>(saved?.users ?? seedUsers);
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);

  // Core data
  const [servers, setServers] = useState<VmsServer[]>(saved?.servers ?? seedServers);
  const [cameras, setCameras] = useState<CameraItem[]>(saved?.cameras ?? seedCameras);
  const [tabs, setTabs] = useState<WorkspaceTab[]>(saved?.tabs ?? seedTabs);
  const [activeTabId, setActiveTabId] = useState<number>(saved?.activeTabId ?? seedTabs[0].id);
  const [selectedCameraId, setSelectedCameraId] = useState<number | null>(1);
  const [events] = useState<VmsEvent[]>(seedEvents);
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>(saved?.bookmarks ?? seedBookmarks);
  const [serverConfig, setServerConfig] = useState<ServerConfig>(() => ({
    ...(saved?.serverConfig ?? defaultServerConfig),
    authToken: '',
    connected: false,
  }));
  const [recordingConfig, setRecordingConfig] = useState<RecordingConfig>(
    saved?.recordingConfig ?? defaultRecordingConfig
  );
  const [settings, setSettings] = useState<VmsSettings>(() => ({
    ...defaultSettings,
    ...(saved?.settings ?? {}),
    security: {
      ...defaultSecuritySettings,
      ...(saved?.settings?.security ?? {}),
    },
  }));
  const [localSettings, setLocalSettings] = useState<LocalSettings>(() => ({
    ...defaultLocalSettings,
    ...(saved?.localSettings ?? {}),
  }));
  const [eventRules, setEventRules] = useState<EventRule[]>(saved?.eventRules ?? seedEventRules);
  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>(
    saved?.auditEntries ?? seedAuditEntries
  );
  const [integrations, setIntegrations] = useState<IntegrationPlugin[]>(
    saved?.integrations ?? seedIntegrations
  );
  const [multiSelectedIds, setMultiSelectedIds] = useState<number[]>([]);
  const [isScreenRecording, setIsScreenRecording] = useState(false);
  const screenRecorderRef = useRef<MediaRecorder | null>(null);
  const screenChunksRef = useRef<Blob[]>([]);
  const localFileInputRef = useRef<HTMLInputElement>(null);

  // Layout panels
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [rightTab, setRightTab] = useState<RightPanelTab>('events');
  const [timelineCollapsed, setTimelineCollapsed] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  // Modals
  const [openModal, setOpenModal] = useState<ModalType>(null);
  const [targetLayoutId, setTargetLayoutId] = useState<number | null>(null);
  const [exportRequest, setExportRequest] = useState<ExportRequest | null>(null);

  // Playback & timeline range selection
  const [mode, setMode] = useState<'live' | 'playback'>('live');
  const [playing, setPlaying] = useState(false);
  const [syncAll, setSyncAll] = useState(true);
  const [date, setDate] = useState(TODAY_ISO);
  const [playheadMinute, setPlayheadMinute] = useState(14 * 60 + 22);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [zoomHours, setZoomHours] = useState<24 | 6 | 1>(24);
  const [volume, setVolume] = useState(70);
  const [muted, setMuted] = useState(true);
  const [rangeActive, setRangeActive] = useState(false);
  const [rangeStart, setRangeStart] = useState(13 * 60 + 40);
  const [rangeEnd, setRangeEnd] = useState(14 * 60 + 30);

  // Per-camera interactive states
  const [motionMap, setMotionMap] = useState<Record<number, boolean>>({});
  const [ptzMap, setPtzMap] = useState<Record<number, PtzState>>({});

  // Drag & drop
  const [dragCameraId, setDragCameraId] = useState<number | null>(null);
  const [dragFromSlot, setDragFromSlot] = useState<number | null>(null);
  const [dragOverSlot, setDragOverSlot] = useState<number | null>(null);

  // Live wall mouse marquee multi-selection
  const wallRef = useRef<HTMLDivElement>(null);
  const [selectMode, setSelectMode] = useState(false);
  const [marquee, setMarquee] = useState<{
    startX: number;
    startY: number;
    currentX: number;
    currentY: number;
    additive: boolean;
    baseIds: number[];
  } | null>(null);

  const [toast, setToast] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Nx Witness Right-Click Camera Context Menu
  const [camCtxMenu, setCamCtxMenu] = useState<{
    x: number;
    y: number;
    cameraIds: number[];
    primaryCameraId: number;
  } | null>(null);
  const [camCtxSub, setCamCtxSub] = useState<null | 'open-in' | 'show-on' | 'rotate' | 'resolution'>(null);
  const camCtxRef = useRef<HTMLDivElement>(null);

  // Remove-from-layout confirmation modal ("Do not show this message again")
  const [removeConfirmIds, setRemoveConfirmIds] = useState<number[] | null>(null);
  const [dontAskRemoveAgain, setDontAskRemoveAgain] = useState<boolean>(() => {
    try {
      return localStorage.getItem('mediascope-skip-remove-confirm') === '1';
    } catch {
      return false;
    }
  });
  const [skipRemoveConfirm, setSkipRemoveConfirm] = useState<boolean>(() => {
    try {
      return localStorage.getItem('mediascope-skip-remove-confirm') === '1';
    } catch {
      return false;
    }
  });

  // In-app detached "New Window" viewer
  const [floatingWindowIds, setFloatingWindowIds] = useState<number[] | null>(null);

  // Minimal Nx Witness on-video PTZ crosshair reticle & AI search/tracking state
  const [ptzActive, setPtzActive] = useState(false);
  const [aiSearchOpen, setAiSearchOpen] = useState(false);
  const [externalTrack, setExternalTrack] = useState<{
    cameraId: number;
    target: ExternalTrackTarget;
  } | null>(null);

  const activePtzCamera = useMemo(
    () => cameras.find((c) => c.id === selectedCameraId) ?? null,
    [cameras, selectedCameraId]
  );

  const ptzCaps = useMemo(
    () => detectPtzCapabilities(activePtzCamera, serverConfig),
    [activePtzCamera, serverConfig]
  );

  const ptzController = useMemo(
    () => createPtzController(activePtzCamera, serverConfig),
    [activePtzCamera, serverConfig]
  );

  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 2800);
  }, []);

  // Persist workspace (never store authToken in localStorage; keep session token strictly in memory)
  useEffect(() => {
    try {
      const persistedServerConfig: ServerConfig = {
        ...serverConfig,
        authToken: '',
      };
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          users,
          servers,
          cameras,
          tabs,
          activeTabId,
          bookmarks,
          serverConfig: persistedServerConfig,
          recordingConfig,
          settings,
          localSettings,
          eventRules,
          auditEntries: auditEntries.slice(0, 200),
          integrations,
        })
      );
    } catch {
      // Ignore storage errors
    }
  }, [users, servers, cameras, tabs, activeTabId, bookmarks, serverConfig, recordingConfig, settings, localSettings, eventRules, auditEntries, integrations]);

  const logAudit = useCallback(
    (
      category: AuditCategory,
      activity: string,
      description: string,
      status: AuditEntry['status'] = 'ok',
      overrideUser?: string
    ) => {
      if (!settings.security.enableAuditTrail) return;
      const now = new Date();
      const entry: AuditEntry = {
        id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        date: now.toISOString().slice(0, 10),
        time: now.toLocaleTimeString(),
        user: overrideUser ?? currentUser?.username ?? 'system',
        userIp: serverConfig.connected ? serverConfig.apiBaseUrl.replace(/^https?:\/\//, '').split('/')[0] : '127.0.0.1',
        category,
        activity,
        description,
        server: serverConfig.serverName,
        status,
      };
      setAuditEntries((prev) => [entry, ...prev].slice(0, 200));
    },
    [currentUser, serverConfig.apiBaseUrl, serverConfig.connected, serverConfig.serverName, settings.security.enableAuditTrail]
  );

  // Showreel Auto-Tour cycles through layout tabs automatically
  useEffect(() => {
    if (!currentUser || !settings.showreelEnabled || tabs.length < 2) return;
    const ms = Math.max(3, settings.showreelIntervalSec || 10) * 1000;
    const id = window.setInterval(() => {
      setActiveTabId((curr) => {
        const idx = tabs.findIndex((t) => t.id === curr);
        return tabs[(idx + 1) % tabs.length].id;
      });
    }, ms);
    return () => window.clearInterval(id);
  }, [currentUser, settings.showreelEnabled, settings.showreelIntervalSec, tabs]);

  // Smooth real-time playback loop (100ms ticks, supports reverse & forward speeds)
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setPlayheadMinute((prev) => {
        const next = prev + (playbackSpeed / 60) * 0.1;
        if (next >= 1439.99) return 0;
        if (next < 0) return 1439.99;
        return next;
      });
    }, 100);
    return () => window.clearInterval(id);
  }, [playing, playbackSpeed]);

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) ?? tabs[0],
    [tabs, activeTabId]
  );

  const isAdmin = currentUser?.role === 'admin';

  // Strict RBAC check for editing a layout's cameras
  const canModifyTab = useCallback(
    (tab: WorkspaceTab) => {
      if (!currentUser) return false;
      if (tab.isLocked) return false;
      if (currentUser.role === 'admin') return true;
      if (tab.isShared || tab.createdByRole === 'admin') return false;
      return currentUser.role !== 'viewer' && tab.ownerId === currentUser.id;
    },
    [currentUser]
  );

  const canManageTab = useCallback(
    (tab: WorkspaceTab) => {
      if (!currentUser) return false;
      if (currentUser.role === 'admin') return true;
      if (tab.isShared || tab.createdByRole === 'admin') return false;
      return tab.ownerId === currentUser.id;
    },
    [currentUser]
  );

  const updateTab = useCallback((id: number, patch: Partial<WorkspaceTab>) => {
    setTabs((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  }, []);

  const toggleScreenRecording = useCallback(async () => {
    if (isScreenRecording && screenRecorderRef.current) {
      screenRecorderRef.current.stop();
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      notify('Screen recording is not supported in this browser view.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: localSettings.screenRecFps },
        audio: false,
      });
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      const recorder = new MediaRecorder(stream, { mimeType });
      screenChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) screenChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(screenChunksRef.current, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `mediascope-screen-${new Date().toISOString().replace(/[:.]/g, '-')}.webm`;
        a.click();
        URL.revokeObjectURL(url);
        setIsScreenRecording(false);
        screenRecorderRef.current = null;
        notify('Screen recording saved.');
      };
      recorder.start();
      screenRecorderRef.current = recorder;
      setIsScreenRecording(true);
      notify('Screen recording started (Alt+R to stop).');
    } catch {
      notify('Screen recording cancelled or blocked by browser permissions.');
    }
  }, [isScreenRecording, localSettings.screenRecFps, notify]);

  const handleBrowseLocalFiles = useCallback(() => {
    localFileInputRef.current?.click();
  }, []);

  const handleLocalFilePicked = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      if (file.name.toLowerCase().endsWith('.vms')) {
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const parsed = JSON.parse(String(reader.result || '')) as Partial<VmsRecordingPackage>;
            if (parsed.format !== 'mediascope-vms-archive' || !Array.isArray(parsed.cameras)) {
              notify(`"${file.name}" is not a valid MediaScope .vms archive.`);
              return;
            }
            const restoredIds: number[] = [];
            setCameras((prev) => {
              const next = [...prev];
              for (const savedCam of parsed.cameras!) {
                if (typeof savedCam.id !== 'number') continue;
                restoredIds.push(savedCam.id);
                if (!next.some((c) => c.id === savedCam.id)) {
                  next.push({
                    id: savedCam.id,
                    name: savedCam.name || `Camera ${savedCam.id}`,
                    group: savedCam.group || 'Restored Archive',
                    serverId: savedCam.serverId || 'srv-1',
                    serverName: savedCam.serverName || serverConfig.serverName,
                    deviceType: savedCam.deviceType || 'IP Camera',
                    online: true,
                    recording: true,
                    recordingMode: savedCam.recordingMode || 'continuous',
                    brand: savedCam.brand || 'ONVIF Generic',
                    model: savedCam.model || 'Archived Stream',
                    protocol: savedCam.protocol || 'RTSP',
                    address: savedCam.address || '127.0.0.1',
                    port: savedCam.port || 554,
                    channel: savedCam.channel || 1,
                    streamUrl: savedCam.streamUrl || '',
                    subStreamUrl: savedCam.subStreamUrl || '',
                    resolution: savedCam.resolution || '1920x1080',
                    subResolution: savedCam.subResolution || '640x480',
                    codec: savedCam.codec || 'H.265',
                    fps: savedCam.fps || 25,
                    subFps: savedCam.subFps || 15,
                    imageUrl: savedCam.imageUrl,
                    hasPtz: savedCam.hasPtz,
                    audioEnabled: savedCam.audioEnabled,
                  });
                }
              }
              return next;
            });

            const uniqueIds = Array.from(new Set(restoredIds));
            if (uniqueIds.length > 0) {
              const newTabId = Date.now();
              const baseLabel = file.name.replace(/\.vms$/i, '');
              setTabs((prev) => [
                ...prev,
                {
                  id: newTabId,
                  name: parsed.layoutName ? `${parsed.layoutName} (.vms)` : baseLabel,
                  cameraIds: uniqueIds,
                  savedCameraIds: uniqueIds,
                  ownerId: currentUser?.id ?? 'u-admin',
                  createdByRole: currentUser?.role ?? 'admin',
                  isShared: false,
                  isLocked: false,
                  cellSpacing: parsed.layout?.cellSpacing ?? 2,
                  aspectRatio: parsed.layout?.aspectRatio ?? 'auto',
                  backgroundImage: '',
                  backgroundOpacity: 0.25,
                  soloCameraId: null,
                },
              ]);
              setActiveTabId(newTabId);
              setSelectedCameraId(uniqueIds[0]);
            }

            if (typeof parsed.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date)) {
              setDate(parsed.date);
            }
            const sMin = typeof parsed.startMinute === 'number' ? Math.max(0, Math.min(1439, parsed.startMinute)) : 0;
            const eMin = typeof parsed.endMinute === 'number' ? Math.max(sMin + 1 / 60, Math.min(1439.99, parsed.endMinute)) : Math.min(1439.99, sMin + 30);
            const pMin = typeof parsed.playheadMinute === 'number' ? Math.max(0, Math.min(1439.99, parsed.playheadMinute)) : sMin;
            setRangeStart(sMin);
            setRangeEnd(eMin);
            setRangeActive(true);
            setPlayheadMinute(pMin);
            setMode('playback');
            setPlaying(false);
            logAudit('Watching archive', 'Opened .vms archive', `${file.name} (${uniqueIds.length} cams)`, 'ok');
            notify(
              `Restored "${file.name}" · ${uniqueIds.length} camera${uniqueIds.length === 1 ? '' : 's'} at ${formatMinuteToTime(sMin)}–${formatMinuteToTime(eMin)}`
            );
          } catch {
            notify(`Could not read "${file.name}".`);
          }
        };
        reader.readAsText(file);
        return;
      }
      notify(`Loaded local file "${file.name}" (${Math.round(file.size / 1024)} KB)`);
    },
    [currentUser, logAudit, notify, serverConfig.serverName]
  );

  const handleResetWorkspace = useCallback(() => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    setUsers(seedUsers);
    setServers(seedServers);
    setCameras(seedCameras);
    setTabs(seedTabs);
    setActiveTabId(seedTabs[0].id);
    setBookmarks(seedBookmarks);
    setServerConfig(defaultServerConfig);
    setRecordingConfig(defaultRecordingConfig);
    setSettings(defaultSettings);
    setLocalSettings(defaultLocalSettings);
    notify('Local workspace restored to defaults.');
  }, [notify]);

  // Keyboard shortcuts
  useEffect(() => {
    if (!currentUser) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const typing = el?.tagName === 'INPUT' || el?.tagName === 'TEXTAREA' || el?.tagName === 'SELECT';
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setLeftOpen(true);
        window.setTimeout(() => searchInputRef.current?.focus(), 40);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        setOpenModal('connect-server');
        return;
      }
      if (e.key === 'F1') {
        e.preventDefault();
        setOpenModal('about');
        return;
      }
      if (e.altKey && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        void toggleScreenRecording();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        if (currentUser.role === 'admin') setOpenModal('camera-list');
        else notify('Admin permission required for Camera List.');
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        if (currentUser.role === 'admin') setOpenModal('event-rules');
        else notify('Admin permission required for Event Rules.');
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setOpenModal('bookmark-log');
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.altKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        if (currentUser.role === 'admin') setOpenModal('admin');
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        setServerConfig((prev) => ({ ...prev, connected: false, authToken: '' }));
        notify('Disconnected from remote server (switched to local mode).');
        return;
      }
      if (e.altKey && e.key.toLowerCase() === 'j' && selectedCameraId !== null) {
        e.preventDefault();
        setOpenModal('enhancement');
        return;
      }
      if (e.altKey && e.key.toLowerCase() === 'i') {
        e.preventDefault();
        setSettings((prev) => ({ ...prev, showInfoHud: !prev.showInfoHud }));
        return;
      }
      if (e.key === 'Escape') {
        if (camCtxMenu) {
          setCamCtxMenu(null);
          setCamCtxSub(null);
        } else if (removeConfirmIds) setRemoveConfirmIds(null);
        else if (floatingWindowIds) setFloatingWindowIds(null);
        else if (openModal) setOpenModal(null);
        else if (activeTab.soloCameraId) updateTab(activeTab.id, { soloCameraId: null });
        else if (fullscreen) setFullscreen(false);
        else if (multiSelectedIds.length > 0) setMultiSelectedIds([]);
        return;
      }
      if (typing || openModal) return;
      if (e.key === 'Delete' && (multiSelectedIds.length > 0 || selectedCameraId !== null)) {
        const targets =
          multiSelectedIds.length > 0
            ? multiSelectedIds.filter((id) => activeTab.cameraIds.includes(id))
            : selectedCameraId !== null && activeTab.cameraIds.includes(selectedCameraId)
            ? [selectedCameraId]
            : [];
        if (targets.length > 0) {
          e.preventDefault();
          if (!canModifyTab(activeTab)) {
            notify('This layout cannot be modified.');
            return;
          }
          if (skipRemoveConfirm) {
            const idSet = new Set(targets);
            updateTab(activeTab.id, {
              cameraIds: activeTab.cameraIds.filter((id) => !idSet.has(id)),
              soloCameraId: activeTab.soloCameraId && idSet.has(activeTab.soloCameraId) ? null : activeTab.soloCameraId,
            });
            setMultiSelectedIds([]);
            notify(`Removed ${targets.length} item${targets.length === 1 ? '' : 's'} from "${activeTab.name}"`);
          } else {
            setDontAskRemoveAgain(false);
            setRemoveConfirmIds(targets);
          }
          return;
        }
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setMultiSelectedIds(activeTab.cameraIds);
        return;
      }
      if (e.key.toLowerCase() === 'h') {
        setSettings((prev) => ({ ...prev, showHotspots: !prev.showHotspots }));
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setMode('playback');
        setPlaying((p) => !p);
      } else if (e.key.toLowerCase() === 'l') {
        setMode('live');
        setPlaying(false);
      } else if (e.key.toLowerCase() === 'f') {
        setFullscreen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, camCtxMenu, canModifyTab, currentUser, floatingWindowIds, fullscreen, multiSelectedIds, notify, openModal, removeConfirmIds, selectedCameraId, skipRemoveConfirm, toggleScreenRecording, updateTab]);

  // Close camera right-click context menu on outside click
  useEffect(() => {
    if (!camCtxMenu) return;
    const onDown = (e: MouseEvent) => {
      if (camCtxRef.current && !camCtxRef.current.contains(e.target as Node)) {
        setCamCtxMenu(null);
        setCamCtxSub(null);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [camCtxMenu]);

  // Require Login before accessing VMS workspace
  if (!currentUser) {
    return (
      <div className={`theme-${settings.theme}`}>
        <LoginScreen
          users={users}
          serverName={serverConfig.serverName}
          onLogin={(user) => {
            setCurrentUser(user);
            logAudit('Login/logout', 'Login', `Signed in (${user.role})`, 'ok', user.username);
            notify(`Signed in as ${user.displayName} (${user.role})`);
          }}
        />
      </div>
    );
  }

  const activeCanModify = canModifyTab(activeTab);
  const selectedCamera = cameras.find((c) => c.id === selectedCameraId) ?? null;

  const denyModifyNotice = () => {
    if (activeTab.isLocked) {
      notify('This layout is locked. Unlock it first to change cameras.');
    } else if (activeTab.isShared || activeTab.createdByRole === 'admin') {
      notify('Shared / Admin layouts cannot be modified by standard users.');
    } else {
      notify('Read-only permission.');
    }
  };

  // Drag / double-click auto-adds or reorders cameras (grid size auto-adapts!)
  const handleAddCameraToActiveTab = (camId: number) => {
    setSelectedCameraId(camId);
    if (activeTab.cameraIds.includes(camId)) {
      updateTab(activeTab.id, { soloCameraId: null });
      return;
    }
    if (!activeCanModify) {
      denyModifyNotice();
      return;
    }
    updateTab(activeTab.id, {
      cameraIds: [...activeTab.cameraIds, camId],
      soloCameraId: null,
    });
  };

  const handleDropOnSlot = (targetIdx: number) => {
    setDragOverSlot(null);
    if (!activeCanModify) {
      setDragCameraId(null);
      setDragFromSlot(null);
      denyModifyNotice();
      return;
    }
    const next = [...activeTab.cameraIds];
    if (dragFromSlot !== null && dragFromSlot !== targetIdx && targetIdx < next.length) {
      const temp = next[targetIdx];
      next[targetIdx] = next[dragFromSlot];
      next[dragFromSlot] = temp;
      updateTab(activeTab.id, { cameraIds: next });
    } else if (dragCameraId !== null) {
      const existing = next.indexOf(dragCameraId);
      if (existing >= 0 && existing !== targetIdx) {
        const temp = next[targetIdx];
        next[targetIdx] = dragCameraId;
        next[existing] = temp;
      } else if (existing < 0) {
        next.splice(targetIdx, 0, dragCameraId);
      }
      updateTab(activeTab.id, { cameraIds: next, soloCameraId: null });
      setSelectedCameraId(dragCameraId);
    }
    setDragCameraId(null);
    setDragFromSlot(null);
  };

  const handleDropOnWall = (e: React.DragEvent) => {
    e.preventDefault();
    if (dragCameraId !== null && dragFromSlot === null) {
      handleAddCameraToActiveTab(dragCameraId);
    }
    setDragCameraId(null);
    setDragFromSlot(null);
    setDragOverSlot(null);
  };

  const handleSaveTab = (id: number) => {
    const t = tabs.find((x) => x.id === id);
    if (!t) return;
    if (!canManageTab(t)) {
      notify('You can only save layouts you own. Use "Save layout as..." to copy.');
      return;
    }
    updateTab(id, { savedCameraIds: [...t.cameraIds] });
    notify(`Saved layout "${t.name}"`);
  };

  const handleRevertTab = (id: number) => {
    const t = tabs.find((x) => x.id === id);
    if (!t) return;
    updateTab(id, { cameraIds: [...t.savedCameraIds], soloCameraId: null });
    notify(`Reverted "${t.name}" to saved state`);
  };

  const handleCreateTab = () => {
    const id = Date.now();
    const next: WorkspaceTab = {
      id,
      name: `New Layout ${tabs.length + 1}`,
      cameraIds: [],
      savedCameraIds: [],
      ownerId: currentUser.id,
      createdByRole: currentUser.role,
      isShared: false,
      isLocked: false,
      cellSpacing: 2,
      aspectRatio: 'auto',
      backgroundImage: '',
      backgroundOpacity: 0.25,
      soloCameraId: null,
    };
    setTabs((prev) => [...prev, next]);
    setActiveTabId(id);
  };

  const handleCloseOrDeleteTab = (id: number) => {
    const t = tabs.find((x) => x.id === id);
    if (!t) return;
    if (!canManageTab(t)) {
      notify('Only an Admin can delete shared or admin-created layouts.');
      return;
    }
    if (tabs.length <= 1) return;
    const remaining = tabs.filter((x) => x.id !== id);
    setTabs(remaining);
    if (activeTabId === id) setActiveTabId(remaining[0].id);
    notify(`Deleted layout "${t.name}"`);
  };

  const handleSaveAsLayout = (name: string) => {
    const src = tabs.find((t) => t.id === (targetLayoutId ?? activeTab.id)) ?? activeTab;
    const id = Date.now();
    const copy: WorkspaceTab = {
      ...src,
      id,
      name,
      cameraIds: [...src.cameraIds],
      savedCameraIds: [...src.cameraIds],
      ownerId: currentUser.id,
      createdByRole: currentUser.role,
      isShared: false,
      isLocked: false,
      soloCameraId: null,
    };
    setTabs((prev) => [...prev, copy]);
    setActiveTabId(id);
    notify(`Saved new layout "${name}"`);
  };

  const handleAddCamera = async (
  camData: Omit<CameraItem, 'id'>
): Promise<boolean> => {
  if (!isAdmin) {
    notify('Administrator permission is required to add cameras.');
    return false;
  }

  const normalizedName = camData.name.trim().toLowerCase();
  const normalizedAddress = camData.address.trim().toLowerCase();

  const existing = cameras.find(
    (camera) =>
      camera.name.trim().toLowerCase() === normalizedName ||
      camera.address.trim().toLowerCase() === normalizedAddress
  );

  if (existing) {
    notify(
      `Duplicate camera: "${existing.name}" already exists at ${existing.address}.`
    );
    return false;
  }

  const result = await createRemoteCamera(serverConfig, camData);

  if (!result.ok || !result.data) {
    notify(result.message || 'Unable to save camera.');
    return false;
  }

  const created: CameraItem = result.data;
  const id = created.id;

  setCameras((prev) => {
    if (
      prev.some(
        (camera) =>
          camera.id === id ||
          camera.name.trim().toLowerCase() === normalizedName ||
          camera.address.trim().toLowerCase() === normalizedAddress
      )
    ) {
      return prev;
    }

    return [...prev, created];
  });

  if (canModifyTab(activeTab)) {
    updateTab(activeTab.id, {
      cameraIds: [...activeTab.cameraIds, id],
    });
  }

  setSelectedCameraId(id);
  notify(`Camera "${created.name}" successfully saved.`);

  return true;
};
  const handleDeleteCamera = (id: number) => {
    if (!isAdmin) return;
    const target = cameras.find((c) => c.id === id);
    setCameras((prev) => prev.filter((c) => c.id !== id));
    setTabs((prev) =>
      prev.map((t) => ({
        ...t,
        cameraIds: t.cameraIds.filter((cid) => cid !== id),
        savedCameraIds: t.savedCameraIds.filter((cid) => cid !== id),
        soloCameraId: t.soloCameraId === id ? null : t.soloCameraId,
      }))
    );
    setMultiSelectedIds((prev) => prev.filter((cid) => cid !== id));
    if (target) notify(`Deleted "${target.name}"`);
  };

  const handleDeleteSelectedCameras = () => {
    if (!isAdmin || multiSelectedIds.length === 0) return;
    const idSet = new Set(multiSelectedIds);
    const count = idSet.size;
    setCameras((prev) => prev.filter((c) => !idSet.has(c.id)));
    setTabs((prev) =>
      prev.map((t) => ({
        ...t,
        cameraIds: t.cameraIds.filter((cid) => !idSet.has(cid)),
        savedCameraIds: t.savedCameraIds.filter((cid) => !idSet.has(cid)),
        soloCameraId: t.soloCameraId && idSet.has(t.soloCameraId) ? null : t.soloCameraId,
      }))
    );
    if (selectedCameraId && idSet.has(selectedCameraId)) {
      setSelectedCameraId(null);
    }
    logAudit('Camera actions', 'Bulk delete cameras', `Deleted ${count} camera${count === 1 ? '' : 's'}`, 'warn');
    setMultiSelectedIds([]);
    notify(`Deleted ${count} selected camera${count === 1 ? '' : 's'}`);
  };

  const executeRemoveCameras = (ids: number[]) => {
    const idSet = new Set(ids);
    const count = activeTab.cameraIds.filter((id) => idSet.has(id)).length;
    updateTab(activeTab.id, {
      cameraIds: activeTab.cameraIds.filter((id) => !idSet.has(id)),
      soloCameraId: activeTab.soloCameraId && idSet.has(activeTab.soloCameraId) ? null : activeTab.soloCameraId,
    });
    setMultiSelectedIds([]);
    notify(`Removed ${count} camera${count === 1 ? '' : 's'} from "${activeTab.name}"`);
  };

  const requestRemoveFromLayout = (ids: number[]) => {
    if (!activeCanModify) {
      denyModifyNotice();
      return;
    }
    const valid = ids.filter((id) => activeTab.cameraIds.includes(id));
    if (valid.length === 0) return;
    if (skipRemoveConfirm) {
      executeRemoveCameras(valid);
    } else {
      setDontAskRemoveAgain(false);
      setRemoveConfirmIds(valid);
    }
  };

  const handleRemoveSelectedFromLayout = () => {
    requestRemoveFromLayout(multiSelectedIds);
  };

  const openIdsInNewTab = (ids: number[]) => {
    const validIds = ids.filter((id) => cameras.some((c) => c.id === id));
    if (validIds.length === 0) return;
    const id = Date.now();
    const label =
      validIds.length === 1
        ? cameras.find((c) => c.id === validIds[0])?.name ?? 'Selected Camera'
        : `Selection (${validIds.length})`;
    const next: WorkspaceTab = {
      id,
      name: label,
      cameraIds: validIds,
      savedCameraIds: validIds,
      ownerId: currentUser.id,
      createdByRole: currentUser.role,
      isShared: false,
      isLocked: false,
      cellSpacing: 2,
      aspectRatio: 'auto',
      backgroundImage: '',
      backgroundOpacity: 0.25,
      soloCameraId: null,
    };
    setTabs((prev) => [...prev, next]);
    setActiveTabId(id);
    setMultiSelectedIds([]);
    setSelectMode(false);
    notify(`Opened ${validIds.length} camera${validIds.length === 1 ? '' : 's'} in "${label}"`);
  };

  const openCameraContextMenu = (e: React.MouseEvent, cam: CameraItem) => {
    e.preventDefault();
    e.stopPropagation();
    const ids =
      multiSelectedIds.length > 0 && multiSelectedIds.includes(cam.id)
        ? multiSelectedIds
        : [cam.id];
    if (!multiSelectedIds.includes(cam.id)) {
      setMultiSelectedIds([cam.id]);
    }
    setSelectedCameraId(cam.id);
    setCamCtxSub(null);
    setCamCtxMenu({
      x: Math.min(window.innerWidth - 245, Math.max(8, e.clientX)),
      y: Math.min(window.innerHeight - 280, Math.max(8, e.clientY)),
      cameraIds: ids,
      primaryCameraId: cam.id,
    });
  };

  const handleOpenSelectedInNewTab = () => {
    if (multiSelectedIds.length === 0) return;
    const validIds = multiSelectedIds.filter((id) => cameras.some((c) => c.id === id));
    if (validIds.length === 0) return;
    const id = Date.now();
    const label =
      validIds.length === 1
        ? cameras.find((c) => c.id === validIds[0])?.name ?? 'Selected Camera'
        : `Selection (${validIds.length})`;
    const next: WorkspaceTab = {
      id,
      name: label,
      cameraIds: validIds,
      savedCameraIds: validIds,
      ownerId: currentUser.id,
      createdByRole: currentUser.role,
      isShared: false,
      isLocked: false,
      cellSpacing: 2,
      aspectRatio: 'auto',
      backgroundImage: '',
      backgroundOpacity: 0.25,
      soloCameraId: null,
    };
    setTabs((prev) => [...prev, next]);
    setActiveTabId(id);
    setMultiSelectedIds([]);
    setSelectMode(false);
    notify(`Opened ${validIds.length} camera${validIds.length === 1 ? '' : 's'} in "${label}"`);
  };

  const computeMarqueeIds = (
    startX: number,
    startY: number,
    currentX: number,
    currentY: number
  ): number[] => {
    const container = wallRef.current;
    if (!container) return [];
    const rect = container.getBoundingClientRect();
    const left = Math.min(startX, currentX) + rect.left;
    const right = Math.max(startX, currentX) + rect.left;
    const top = Math.min(startY, currentY) + rect.top;
    const bottom = Math.max(startY, currentY) + rect.top;
    const matched: number[] = [];
    container.querySelectorAll<HTMLElement>('[data-cam-tile-id]').forEach((el) => {
      const box = el.getBoundingClientRect();
      const intersects = box.right >= left && box.left <= right && box.bottom >= top && box.top <= bottom;
      if (intersects) {
        const cid = Number(el.dataset.camTileId);
        if (Number.isFinite(cid)) matched.push(cid);
      }
    });
    return matched;
  };

  const handleWallPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !wallRef.current) return;
    const target = e.target as HTMLElement;
    if (target.closest('[data-multiselect-ui]')) return;
    const clickedTile = Boolean(target.closest('[data-cam-tile-id]'));
    const shouldStartMarquee = selectMode || e.shiftKey || !clickedTile;
    if (!shouldStartMarquee) return;
    if (target.closest('button') && !selectMode) return;
    e.preventDefault();
    const rect = wallRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const additive = e.ctrlKey || e.metaKey || e.shiftKey;
    const baseIds = additive ? [...multiSelectedIds] : [];
    e.currentTarget.setPointerCapture(e.pointerId);
    setMarquee({ startX: x, startY: y, currentX: x, currentY: y, additive, baseIds });
  };

  const handleWallPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!marquee || !wallRef.current) return;
    const rect = wallRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const y = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
    const next = { ...marquee, currentX: x, currentY: y };
    setMarquee(next);
    const moved = Math.abs(x - marquee.startX) > 4 || Math.abs(y - marquee.startY) > 4;
    if (moved) {
      const hitIds = computeMarqueeIds(marquee.startX, marquee.startY, x, y);
      const merged = marquee.additive
        ? Array.from(new Set([...marquee.baseIds, ...hitIds]))
        : hitIds;
      setMultiSelectedIds(merged);
    }
  };

  const handleWallPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!marquee) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const moved =
      Math.abs(marquee.currentX - marquee.startX) > 4 ||
      Math.abs(marquee.currentY - marquee.startY) > 4;
    if (!moved && !marquee.additive && e.target === e.currentTarget) {
      setMultiSelectedIds([]);
    }
    setMarquee(null);
  };

  const handleMoveCameraToServer = (cameraId: number, serverId: string) => {
    if (!isAdmin) return;
    const srv = servers.find((s) => s.id === serverId);
    if (!srv) return;
    setCameras((prev) =>
      prev.map((c) => (c.id === cameraId ? { ...c, serverId: srv.id, serverName: srv.name } : c))
    );
    notify(`Moved camera to ${srv.name}`);
  };

  const handleReplaceCamera = (sourceId: number, targetId: number) => {
    if (!isAdmin) return;
    const src = cameras.find((c) => c.id === sourceId);
    const tgt = cameras.find((c) => c.id === targetId);
    if (!src || !tgt) return;
    setCameras((prev) =>
      prev
        .filter((c) => c.id !== sourceId)
        .map((c) =>
          c.id === targetId
            ? {
                ...c,
                name: src.name,
                group: src.group,
                recording: src.recording,
                recordingMode: src.recordingMode,
                logicalId: src.logicalId,
                serverId: src.serverId,
                serverName: src.serverName,
              }
            : c
        )
    );
    setTabs((prev) =>
      prev.map((t) => ({
        ...t,
        cameraIds: t.cameraIds.map((id) => (id === sourceId ? targetId : id)),
        savedCameraIds: t.savedCameraIds.map((id) => (id === sourceId ? targetId : id)),
        soloCameraId: t.soloCameraId === sourceId ? targetId : t.soloCameraId,
      }))
    );
    setSelectedCameraId(targetId);
    setOpenModal(null);
    notify(`Replaced "${src.name}" with "${tgt.model}"`);
  };

  const handleBulkUpdateCameras = (ids: number[], patch: Partial<CameraItem>) => {
    if (!isAdmin || ids.length === 0) return;
    setCameras((prev) => prev.map((c) => (ids.includes(c.id) ? { ...c, ...patch } : c)));
    notify(`Updated ${ids.length} camera${ids.length === 1 ? '' : 's'}`);
  };

  const handleClickHotspot = (hotspot: HotspotItem) => {
    if (hotspot.targetType === 'layout') {
      const targetTab = tabs.find((t) => t.id === hotspot.targetId);
      if (targetTab) {
        setActiveTabId(targetTab.id);
        notify(`Opened layout "${targetTab.name}"`);
      }
      return;
    }
    handleAddCameraToActiveTab(hotspot.targetId);
  };

  const handleSnapshot = (cam: CameraItem) => {
    if (!cam.imageUrl) {
      notify(`No live frame available for ${cam.name}`);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || 1280;
      canvas.height = img.naturalHeight || 720;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0);
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(16, canvas.height - 44, 380, 28);
        ctx.fillStyle = '#fff';
        ctx.font = '14px monospace';
        ctx.fillText(
          `${cam.name} · ${date} ${formatMinuteToTime(playheadMinute)}`,
          24,
          canvas.height - 25
        );
        const a = document.createElement('a');
        a.href = canvas.toDataURL('image/png');
        a.download = `${cam.name.toLowerCase().replace(/\s+/g, '-')}-${date}.png`;
        a.click();
      }
    };
    img.src = cam.imageUrl;
    notify(`Snapshot saved for ${cam.name}`);
  };

  const adjustPtz = (camId: number, fn: (p: PtzState) => PtzState) => {
    setPtzMap((prev) => ({ ...prev, [camId]: fn(prev[camId] ?? DEFAULT_PTZ) }));
  };

  const handleOpenExport = (camId?: number, initialFormat?: 'MP4' | 'MKV' | 'AVI' | 'WebM' | 'VMS') => {
    const id = camId ?? selectedCameraId ?? activeTab.cameraIds[0] ?? 1;
    setExportRequest({
      cameraId: id,
      cameraIds: initialFormat === 'VMS' ? [...activeTab.cameraIds] : undefined,
      layoutName: activeTab.name,
      date,
      startMinute: rangeActive ? rangeStart : Math.max(0, playheadMinute - 15),
      endMinute: rangeActive ? rangeEnd : Math.min(1439, playheadMinute + 15),
      playheadMinute,
      initialFormat,
    });
    setOpenModal('export');
  };

  // Compute dynamic auto-grid directly from cameras placed in the active layout!
  const isSolo = Boolean(activeTab.soloCameraId);
  const displayCamIds = isSolo ? [activeTab.soloCameraId!] : activeTab.cameraIds;
  const { cols, rows } = computeAutoGrid(displayCamIds.length);
  const compactTiles = !isSolo && displayCamIds.length >= 16;
  const clockLabel = formatMinuteToTime(playheadMinute);
  const settingsTargetTab =
    tabs.find((t) => t.id === (targetLayoutId ?? activeTab.id)) ?? activeTab;

  return (
    <div
      className={`theme-${settings.theme} flex h-screen w-screen flex-col overflow-hidden bg-[var(--vms-canvas)] text-[var(--vms-text)]`}
    >
      {!fullscreen && (
        <TopBar
          currentUser={currentUser}
          tabs={tabs}
          activeTabId={activeTab.id}
          fullscreen={fullscreen}
          serverConfig={serverConfig}
          networkMode={settings.networkMode}
          unreadEvents={events.filter((e) => e.type === 'warning').length}
          isScreenRecording={isScreenRecording}
          showInfoHud={settings.showInfoHud}
          showHotspots={settings.showHotspots}
          showreelEnabled={settings.showreelEnabled}
          onSelectTab={(id) => setActiveTabId(id)}
          onCreateTab={handleCreateTab}
          onCloseTab={handleCloseOrDeleteTab}
          onSaveTab={handleSaveTab}
          onSaveAsTab={(id) => {
            setTargetLayoutId(id);
            setOpenModal('save-as');
          }}
          onRevertTab={handleRevertTab}
          onRenameTab={(id, name) => updateTab(id, { name })}
          onToggleLockTab={(id) => {
            const t = tabs.find((x) => x.id === id);
            if (!t) return;
            if (!canManageTab(t)) {
              notify('Only an Admin can unlock shared/admin layouts.');
              return;
            }
            updateTab(id, { isLocked: !t.isLocked });
            notify(t.isLocked ? `Unlocked "${t.name}"` : `Locked "${t.name}"`);
          }}
          onToggleShareTab={(id) => {
            if (!isAdmin) return;
            const t = tabs.find((x) => x.id === id);
            if (!t) return;
            updateTab(id, { isShared: !t.isShared });
            notify(
              !t.isShared ? `"${t.name}" shared to all users` : `"${t.name}" set to personal`
            );
          }}
          onOpenLayoutSettings={(id) => {
            setTargetLayoutId(id);
            setOpenModal('layout-settings');
          }}
          onToggleFullscreen={() => setFullscreen((v) => !v)}
          onOpenConnectServer={() => setOpenModal('connect-server')}
          onDisconnectServer={() => {
            setServerConfig((prev) => ({ ...prev, connected: false, authToken: '' }));
            logAudit('Server actions', 'Disconnected from server', serverConfig.serverName, 'warn');
            notify('Disconnected from server (local mode active).');
          }}
          onBrowseLocalFiles={handleBrowseLocalFiles}
          onToggleScreenRecording={() => void toggleScreenRecording()}
          onOpenCameraList={() => setOpenModal('camera-list')}
          onOpenEventRules={() => setOpenModal('event-rules')}
          onOpenEventLog={() => setOpenModal('event-log')}
          onOpenAuditTrail={() => setOpenModal('audit-trail')}
          onOpenBookmarkLog={() => setOpenModal('bookmark-log')}
          onOpenIntegrations={() => setOpenModal('integrations')}
          onOpenAddDevices={() => setOpenModal('add-devices')}
          onToggleShowreel={() =>
            setSettings((prev) => {
              const next = !prev.showreelEnabled;
              notify(next ? `Showreel tour started (${prev.showreelIntervalSec}s)` : 'Showreel tour stopped');
              return { ...prev, showreelEnabled: next };
            })
          }
          onToggleInfoHud={() =>
            setSettings((prev) => ({ ...prev, showInfoHud: !prev.showInfoHud }))
          }
          onToggleHotspots={() =>
            setSettings((prev) => ({ ...prev, showHotspots: !prev.showHotspots }))
          }
          onOpenLocalSettings={() => setOpenModal('local-settings')}
          onOpenAbout={() => setOpenModal('about')}
          onOpenAddCamera={() => setOpenModal('add-camera')}
          onOpenAdmin={() => setOpenModal('admin')}
          onOpenEvents={() => {
            setRightOpen(true);
            setRightTab('events');
          }}
          onChangeNetworkMode={(networkMode) => {
            setSettings((prev) => ({ ...prev, networkMode }));
            notify(`Network adaptive mode: ${networkMode.toUpperCase()}`);
          }}
          onExportWorkspace={() => {
            exportWorkspaceBundle({ cameras, tabs, bookmarks, serverConfig });
            notify('Workspace backup exported');
          }}
          onLogout={() => setCurrentUser(null)}
        />
      )}

      {/* Middle 3-Pane Control Room with Nx Witness Center Edge Toggles */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Left Resource Tree */}
        {leftOpen && !fullscreen && (
          <div className="fixed inset-y-10 left-0 z-30 flex h-[calc(100vh-40px)] shrink-0 shadow-2xl sm:static sm:z-auto sm:h-full sm:shadow-none">
            <ResourceTree
              currentUser={currentUser}
              servers={servers}
              cameras={cameras}
              tabs={tabs}
              activeTabId={activeTab.id}
              activeCameraIds={activeTab.cameraIds}
              selectedCameraId={selectedCameraId}
              showIpInTree={localSettings.showIpInTree}
              searchInputRef={searchInputRef}
              serverConfig={serverConfig}
              onSelectCamera={(id) => setSelectedCameraId(id)}
              onOpenCameraInGrid={handleAddCameraToActiveTab}
              onMoveCameraToServer={handleMoveCameraToServer}
              onOpenCameraSettings={(id) => {
                setSelectedCameraId(id);
                setOpenModal('camera-settings');
              }}
              onOpenEnhancement={(id) => {
                setSelectedCameraId(id);
                setOpenModal('enhancement');
              }}
              onOpenDiagnostics={(id) => {
                setSelectedCameraId(id);
                setOpenModal('diagnostics');
              }}
              onOpenReplaceCamera={(id) => {
                setSelectedCameraId(id);
                setOpenModal('replace-camera');
              }}
              onDragStartCamera={(id) => {
                setDragCameraId(id);
                setDragFromSlot(null);
              }}
              onDragEndCamera={() => {
                setDragCameraId(null);
                setDragOverSlot(null);
              }}
              onSelectTab={(id) => setActiveTabId(id)}
              onDeleteTab={handleCloseOrDeleteTab}
              onOpenGroupInTab={(group) => {
                const ids = cameras.filter((c) => c.group === group).map((c) => c.id);
                const id = Date.now();
                setTabs((prev) => [
                  ...prev,
                  {
                    id,
                    name: group,
                    cameraIds: ids,
                    savedCameraIds: ids,
                    ownerId: currentUser.id,
                    createdByRole: currentUser.role,
                    isShared: false,
                    isLocked: false,
                    cellSpacing: 2,
                    aspectRatio: 'auto',
                    backgroundImage: '',
                    backgroundOpacity: 0.25,
                    soloCameraId: null,
                  },
                ]);
                setActiveTabId(id);
              }}
              onOpenAddCamera={() => setOpenModal('add-camera')}
              onOpenAdmin={() => setOpenModal('admin')}
              onDeleteCamera={handleDeleteCamera}
            />
          </div>
        )}

        {/* Main Center Video Wall */}
        <main className="relative flex min-h-0 min-w-0 flex-1 flex-col bg-[var(--vms-canvas)]">
          {/* Iconic Nx Witness Left Edge Center Toggle Button */}
          {!fullscreen && (
            <button
              onClick={() => setLeftOpen((v) => !v)}
              className="absolute left-0 top-1/2 -translate-y-1/2 z-30 flex h-12 w-4 items-center justify-center border border-l-0 border-[var(--vms-border-strong)] bg-[var(--vms-chrome-alt)]/90 text-[var(--vms-text-muted)] hover:bg-[var(--vms-accent-soft)] hover:text-[var(--vms-text)] transition-colors cursor-pointer"
              title={leftOpen ? 'Hide left resource panel' : 'Show left resource panel'}
              aria-label="Toggle left panel"
            >
              {leftOpen ? <ChevronLeft size={12} /> : <ChevronRight size={12} />}
            </button>
          )}

          {/* Iconic Nx Witness Right Edge Center Toggle Button */}
          {!fullscreen && (
            <button
              onClick={() => setRightOpen((v) => !v)}
              className="absolute right-0 top-1/2 -translate-y-1/2 z-30 flex h-12 w-4 items-center justify-center border border-r-0 border-[var(--vms-border-strong)] bg-[var(--vms-chrome-alt)]/90 text-[var(--vms-text-muted)] hover:bg-[var(--vms-accent-soft)] hover:text-[var(--vms-text)] transition-colors cursor-pointer"
              title={rightOpen ? 'Hide right panel' : 'Show right panel'}
              aria-label="Toggle right panel"
            >
              {rightOpen ? <ChevronRight size={12} /> : <ChevronLeft size={12} />}
            </button>
          )}

          {fullscreen && (
            <button
              onClick={() => setFullscreen(false)}
              className="absolute right-3 top-3 z-40 border border-white/25 bg-black/75 px-2.5 py-1 text-[11px] text-white cursor-pointer"
            >
              Exit fullscreen (Esc)
            </button>
          )}

          {/* Dynamic Auto-Grid Canvas with Background Image & Marquee Select */}
          <div className="relative flex flex-1 min-h-0 min-w-0 overflow-hidden bg-[var(--vms-canvas)]">
          <div
            ref={wallRef}
            onPointerDown={handleWallPointerDown}
            onPointerMove={handleWallPointerMove}
            onPointerUp={handleWallPointerUp}
            onPointerCancel={handleWallPointerUp}
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDropOnWall}
            style={{
              gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
              gap: `${activeTab.cellSpacing}px`,
              padding: `${activeTab.cellSpacing}px`,
            }}
            className={`relative grid flex-1 min-h-0 min-w-0 bg-[var(--vms-canvas)] overflow-hidden select-none ${
              selectMode ? 'cursor-crosshair' : ''
            }`}
          >
            {/* Optional Layout Background Image */}
            {activeTab.backgroundImage && (
              <img
                src={activeTab.backgroundImage}
                alt=""
                aria-hidden="true"
                style={{ opacity: activeTab.backgroundOpacity }}
                className="pointer-events-none absolute inset-0 h-full w-full object-cover"
              />
            )}

            {/* Mouse Marquee Selection Rectangle */}
            {marquee && (Math.abs(marquee.currentX - marquee.startX) > 3 || Math.abs(marquee.currentY - marquee.startY) > 3) && (
              <div
                style={{
                  left: Math.min(marquee.startX, marquee.currentX),
                  top: Math.min(marquee.startY, marquee.currentY),
                  width: Math.abs(marquee.currentX - marquee.startX),
                  height: Math.abs(marquee.currentY - marquee.startY),
                }}
                className="pointer-events-none absolute z-40 border border-[#5ba3ff] bg-[#4a90e2]/20"
              />
            )}

            {/* Live Wall Quick Select Toggle & Batch Action Bar */}
            {displayCamIds.length > 0 && !fullscreen && (
              <div
                data-multiselect-ui
                className="pointer-events-none absolute left-3 right-3 top-2.5 z-40 flex items-center justify-between gap-2"
              >
                <div className="pointer-events-auto flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setSelectMode((v) => !v)}
                    className={`flex items-center gap-1 border px-2 py-1 text-[10px] font-semibold backdrop-blur-sm transition-colors cursor-pointer ${
                      selectMode
                        ? 'border-[#5ba3ff] bg-[#2f6ec4]/90 text-white shadow'
                        : 'border-white/15 bg-black/55 text-[#d4dce6] hover:border-white/35 hover:text-white'
                    }`}
                    title="Drag across cameras to select multiple (or hold Shift + Drag anytime)"
                  >
                    <MousePointerSquareDashed size={12} />
                    <span>{selectMode ? 'Drag to Select' : 'Select'}</span>
                  </button>
                  {selectMode && (
                    <button
                      type="button"
                      onClick={() => setMultiSelectedIds(displayCamIds)}
                      className="border border-white/15 bg-black/55 px-2 py-1 text-[10px] text-[#d4dce6] hover:border-white/35 hover:text-white cursor-pointer"
                    >
                      All ({displayCamIds.length})
                    </button>
                  )}
                </div>

                {multiSelectedIds.length > 0 && (
                  <div className="pointer-events-auto flex items-center gap-1.5 border border-[#4a90e2]/60 bg-[#141a22]/95 px-2.5 py-1 text-[11px] text-[#eef2f6] shadow-2xl backdrop-blur-sm">
                    <span className="font-semibold text-[#79b8ff]">
                      {multiSelectedIds.length} selected
                    </span>
                    <span className="h-3.5 w-px bg-white/15" />
                    {multiSelectedIds.length < displayCamIds.length && (
                      <button
                        type="button"
                        onClick={() => setMultiSelectedIds(displayCamIds)}
                        className="px-1.5 py-0.5 text-[10px] text-[#cfd8e3] hover:bg-white/10 hover:text-white cursor-pointer"
                      >
                        Select All
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleOpenSelectedInNewTab}
                      className="flex items-center gap-1 bg-[#2f6ec4] px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-[#3d7dd6] cursor-pointer"
                      title="Open selected cameras in a new layout tab"
                    >
                      <ExternalLink size={11} />
                      <span>Open in New Tab</span>
                    </button>
                    {activeCanModify && !isSolo && (
                      <button
                        type="button"
                        onClick={handleRemoveSelectedFromLayout}
                        className="border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] text-[#e2e8f0] hover:bg-white/15 cursor-pointer"
                        title="Remove selected cameras from this layout"
                      >
                        Remove
                      </button>
                    )}
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={handleDeleteSelectedCameras}
                        className="flex items-center gap-1 border border-red-500/50 bg-red-900/50 px-2 py-0.5 text-[10px] font-semibold text-red-200 hover:bg-red-800/80 cursor-pointer"
                        title="Delete selected cameras permanently"
                      >
                        <Trash2 size={11} />
                        <span>Delete</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setMultiSelectedIds([])}
                      className="p-0.5 text-[#9ca8b8] hover:text-white cursor-pointer"
                      title="Clear selection (Esc)"
                    >
                      <X size={12} />
                    </button>
                  </div>
                )}

                <div className="w-12" />
              </div>
            )}

            {displayCamIds.length === 0 ? (
              <div className="relative z-10 col-span-full row-span-full flex flex-col items-center justify-center gap-3 text-[var(--vms-text-muted)]">
                {activeTab.isLocked ? (
                  <>
                    <Lock size={26} className="text-amber-400" />
                    <div className="text-[14px] font-medium text-[var(--vms-text)]">
                      This layout is locked
                    </div>
                  </>
                ) : (
                  <>
                    <Plus size={28} className="text-[var(--vms-accent)]" />
                    <div className="text-[14px] font-medium text-[var(--vms-text)]">
                      Drag or double-click any camera to add it here
                    </div>
                    <p className="text-[12px] text-[var(--vms-text-dim)]">
                      The grid automatically resizes as you add cameras. Right-click the tab to save.
                    </p>
                  </>
                )}
              </div>
            ) : (
              displayCamIds.map((camId, idx) => {
                const camera = cameras.find((c) => c.id === camId);
                if (!camera) return null;
                const ptz = ptzMap[camera.id] ?? DEFAULT_PTZ;
                const motionActive =
                  motionMap[camera.id] ?? settings.motionBoxesDefault;

                return (
                  <div
                    key={`${activeTab.id}-${camera.id}`}
                    data-cam-tile-id={camera.id}
                    onContextMenu={(e) => openCameraContextMenu(e, camera)}
                    className={`relative min-h-0 min-w-0 ${
                      camera.id === selectedCameraId && (ptz.zoom > 1 || ptzActive) && !isSolo
                        ? 'z-30'
                        : 'z-10'
                    } ${selectMode ? 'cursor-crosshair' : ''}`}
                  >
                    <CameraTile
                      slotIndex={idx}
                      camera={camera}
                      selected={camera.id === selectedCameraId}
                      multiSelected={multiSelectedIds.includes(camera.id)}
                      isSolo={isSolo}
                      canModifyLayout={activeCanModify}
                      mode={mode}
                      clockLabel={clockLabel}
                      settings={settings}
                      aspectRatio={activeTab.aspectRatio}
                      ptz={ptz}
                      ptzActive={camera.id === selectedCameraId && ptzActive}
                      ptzBackend={camera.id === selectedCameraId ? ptzCaps.backend : 'digital'}
                      externalTrackTarget={
                        externalTrack?.cameraId === camera.id ? externalTrack.target : null
                      }
                      onClearExternalTrack={() =>
                        setExternalTrack((curr) => (curr?.cameraId === camera.id ? null : curr))
                      }
                      motionActive={motionActive}
                      muted={muted}
                      dragOver={dragOverSlot === idx}
                      compact={compactTiles}
                      watermarkText={settings.security.watermarkUsername ? currentUser.username : undefined}
                      serverConfig={serverConfig}
                      onSelect={(e) => {
                        if (e.ctrlKey || e.metaKey) {
                          setMultiSelectedIds((prev) =>
                            prev.includes(camera.id)
                              ? prev.filter((id) => id !== camera.id)
                              : [...prev, camera.id]
                          );
                        } else {
                          setMultiSelectedIds([]);
                        }
                        setSelectedCameraId(camera.id);
                      }}
                      onToggleInfoHud={() =>
                        setSettings((prev) => ({ ...prev, showInfoHud: !prev.showInfoHud }))
                      }
                      onRotate={() =>
                        setCameras((prev) =>
                          prev.map((c) =>
                            c.id === camera.id
                              ? { ...c, rotation: (((c.rotation ?? 0) + 90) % 360) as 0 | 90 | 180 | 270 }
                              : c
                          )
                        )
                      }
                      onOpenEnhancement={() => {
                        setSelectedCameraId(camera.id);
                        setOpenModal('enhancement');
                      }}
                      onOpenDiagnostics={() => {
                        setSelectedCameraId(camera.id);
                        setOpenModal('diagnostics');
                      }}
                      onClickHotspot={handleClickHotspot}
                      onToggleSolo={() => {
                        updateTab(activeTab.id, { soloCameraId: isSolo ? null : camera.id });
                        setSelectedCameraId(camera.id);
                      }}
                      onRemoveFromSlot={() => {
                        if (!activeCanModify) {
                          denyModifyNotice();
                          return;
                        }
                        if (isSolo) {
                          updateTab(activeTab.id, { soloCameraId: null });
                          return;
                        }
                        updateTab(activeTab.id, {
                          cameraIds: activeTab.cameraIds.filter((id) => id !== camera.id),
                        });
                      }}
                      onToggleMotion={() =>
                        setMotionMap((prev) => ({ ...prev, [camera.id]: !motionActive }))
                      }
                      onToggleMute={() => setMuted((v) => !v)}
                      onZoomPtz={(delta) =>
                        adjustPtz(camera.id, (prev) => {
                          const nextZoom = Math.max(1, Math.min(6, Number((prev.zoom + delta).toFixed(3))));
                          if (nextZoom === 1) return DEFAULT_PTZ;
                          const limit = (nextZoom - 1) * 48;
                          return {
                            zoom: nextZoom,
                            panX: Math.max(-limit, Math.min(limit, prev.panX)),
                            panY: Math.max(-limit, Math.min(limit, prev.panY)),
                          };
                        })
                      }
                      onPanPtz={(dx, dy) =>
                        adjustPtz(camera.id, (prev) => {
                          const effectiveZoom = prev.zoom > 1 ? prev.zoom : 1.5;
                          const limit = (effectiveZoom - 1) * 48;
                          return {
                            zoom: effectiveZoom,
                            panX: Math.max(-limit, Math.min(limit, prev.panX + dx)),
                            panY: Math.max(-limit, Math.min(limit, prev.panY + dy)),
                          };
                        })
                      }
                      onResetPtz={() => {
                        setPtzMap((prev) => ({ ...prev, [camera.id]: DEFAULT_PTZ }));
                        if (camera.id === selectedCameraId && ptzCaps.supportsPhysical) {
                          void ptzController.home();
                        }
                      }}
                      onAreaZoom={(xPct, yPct, wPct, hPct) => {
                        setSelectedCameraId(camera.id);
                        if (ptzActive && ptzCaps.supportsPhysical) {
                          void ptzController.areaZoom({ xPct, yPct, wPct, hPct });
                          return;
                        }
                        adjustPtz(camera.id, (prev) =>
                          computeAreaZoomState(prev, xPct, yPct, wPct, hPct)
                        );
                      }}
                      onTogglePtzActive={() => {
                        setSelectedCameraId(camera.id);
                        setPtzActive((v) => (camera.id === selectedCameraId ? !v : true));
                      }}
                      onOpenAiSearch={
                        mode === 'playback'
                          ? () => {
                              setSelectedCameraId(camera.id);
                              setAiSearchOpen(true);
                            }
                          : undefined
                      }
                      onBookmark={() => {
                        setSelectedCameraId(camera.id);
                        setOpenModal('bookmark');
                      }}
                      onExportCamera={() => handleOpenExport(camera.id)}
                      onSnapshot={handleSnapshot}
                      onDragStartTile={() => {
                        if (!activeCanModify || isSolo) return;
                        setDragFromSlot(idx);
                        setDragCameraId(camera.id);
                      }}
                      onDragOverTile={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setDragOverSlot(idx);
                      }}
                      onDragLeaveTile={() => {
                        if (dragOverSlot === idx) setDragOverSlot(null);
                      }}
                      onDropOnTile={() => handleDropOnSlot(idx)}
                      onContextMenuTile={openCameraContextMenu}
                    />
                  </div>
                );
              })
            )}
          </div>
          </div>

          {/* Nx Witness Bottom Playback Dock */}
          {!fullscreen && (
            <TimelineDock
              selectedCamera={selectedCamera}
              serverConfig={serverConfig}
              mode={mode}
              playing={playing}
              syncAll={syncAll}
              date={date}
              playheadMinute={playheadMinute}
              playbackSpeed={playbackSpeed}
              zoomHours={zoomHours}
              showFilmstrip={settings.showFilmstrip}
              volume={volume}
              muted={muted}
              events={events}
              bookmarks={bookmarks}
              collapsed={timelineCollapsed}
              rangeActive={rangeActive}
              rangeStart={rangeStart}
              rangeEnd={rangeEnd}
              onToggleCollapse={() => setTimelineCollapsed((v) => !v)}
              onTogglePlay={() => {
                setMode('playback');
                setPlaying((p) => !p);
              }}
              onSetLive={() => {
                setMode('live');
                setPlaying(false);
              }}
              onToggleSync={() => setSyncAll((v) => !v)}
              onChangeDate={setDate}
              onSeek={(min) => {
                setMode('playback');
                setPlayheadMinute(min);
              }}
              onStepMinute={(delta) => {
                setMode('playback');
                setPlayheadMinute((p) => Math.max(0, Math.min(1439.9, p + delta)));
              }}
              onJumpPrevEvent={() => {
                const sorted = [...events].sort((a, b) => a.minuteOfDay - b.minuteOfDay);
                const match =
                  [...sorted].reverse().find((e) => e.minuteOfDay < playheadMinute - 0.5) ??
                  sorted[sorted.length - 1];
                if (match) {
                  setMode('playback');
                  setPlayheadMinute(match.minuteOfDay);
                  setSelectedCameraId(match.cameraId);
                }
              }}
              onJumpNextEvent={() => {
                const sorted = [...events].sort((a, b) => a.minuteOfDay - b.minuteOfDay);
                const match = sorted.find((e) => e.minuteOfDay > playheadMinute + 0.5) ?? sorted[0];
                if (match) {
                  setMode('playback');
                  setPlayheadMinute(match.minuteOfDay);
                  setSelectedCameraId(match.cameraId);
                }
              }}
              onChangeSpeed={(speed) => {
                setPlaybackSpeed(speed);
                if (speed !== 1) {
                  setMode('playback');
                  setPlaying(true);
                }
              }}
              onChangeZoom={setZoomHours}
              onToggleFilmstrip={() =>
                setSettings((prev) => ({ ...prev, showFilmstrip: !prev.showFilmstrip }))
              }
              onChangeVolume={(v) => {
                setVolume(v);
                if (v > 0 && muted) setMuted(false);
              }}
              onToggleMute={() => setMuted((v) => !v)}
              onAddBookmark={() => setOpenModal('bookmark')}
              onToggleRangeMode={() => {
                if (!rangeActive) {
                  setRangeStart(Math.max(0, playheadMinute - 25));
                  setRangeEnd(Math.min(1439, playheadMinute + 25));
                }
                setRangeActive((v) => !v);
              }}
              onSetRangeActive={setRangeActive}
              onChangeRange={(s, e) => {
                setRangeStart(s);
                setRangeEnd(e);
              }}
              onOpenExportModal={() => handleOpenExport()}
              onOpenExportVms={() => handleOpenExport(undefined, 'VMS')}
              ptzPanelOpen={ptzActive}
              ptzPhysicalSupported={ptzCaps.supportsPhysical}
              onTogglePtzPanel={() => setPtzActive((v) => !v)}
              onOpenAiSearch={
                mode === 'playback' ? () => setAiSearchOpen(true) : undefined
              }
            />
          )}
        </main>

        {/* AI Cross-Camera Snapshot Search Modal (Playback Only) */}
        <AiVisualSearchModal
          open={aiSearchOpen && mode === 'playback'}
          cameras={cameras}
          sourceCamera={selectedCamera}
          clockLabel={clockLabel}
          onClose={() => setAiSearchOpen(false)}
          onMatchesFound={(found: AiSearchMatch[]) => {
            if (found.length === 0) return;
            setMode('playback');
            const matchedIds = Array.from(new Set(found.map((m) => m.cameraId)));
            const missingIds = matchedIds.filter((id) => !activeTab.cameraIds.includes(id));
            if (missingIds.length > 0 || activeTab.soloCameraId) {
              const merged = [...activeTab.cameraIds, ...missingIds];
              updateTab(activeTab.id, {
                cameraIds: merged,
                soloCameraId: null,
              });
            }
            notify(
              missingIds.length > 0
                ? `Auto-added ${missingIds.length} matching camera${missingIds.length === 1 ? '' : 's'} to playback layout`
                : `${matchedIds.length} matching camera${matchedIds.length === 1 ? '' : 's'} already on playback layout`
            );
          }}
          onJumpToMatch={(match: AiSearchMatch) => {
            const matchedCam = cameras.find((c) => c.id === match.cameraId);
            setMode('playback');
            setSelectedCameraId(match.cameraId);
            if (!activeTab.cameraIds.includes(match.cameraId) || activeTab.soloCameraId) {
              updateTab(activeTab.id, {
                cameraIds: activeTab.cameraIds.includes(match.cameraId)
                  ? activeTab.cameraIds
                  : [...activeTab.cameraIds, match.cameraId],
                soloCameraId: null,
              });
            }
            setPtzActive(true);
            setExternalTrack({
              cameraId: match.cameraId,
              target: {
                xPct: match.xPct,
                yPct: match.yPct,
                wPct: match.wPct,
                hPct: match.hPct,
                label: match.summary || matchedCam?.name || 'AI Match',
              },
            });
            setAiSearchOpen(false);
            notify(
              `Locked onto ${matchedCam?.name ?? `Camera ${match.cameraId}`} (${Math.round(
                match.confidence
              )}% match)`
            );
          }}
        />

        {/* Right Inspector Panel (Events, Bookmarks, Camera Details) */}
        {rightOpen && !fullscreen && (
          <div className="fixed inset-y-10 right-0 z-30 flex h-[calc(100vh-40px)] shrink-0 shadow-2xl lg:static lg:z-auto lg:h-full lg:shadow-none">
            <InspectorPanel
              activeTab={rightTab}
              isAdmin={Boolean(isAdmin)}
              events={events}
              bookmarks={bookmarks}
              selectedCamera={selectedCamera}
              cameras={cameras}
              onChangeTab={setRightTab}
              onJumpToTime={(camId, minute, evDate) => {
                setSelectedCameraId(camId);
                setDate(evDate);
                setPlayheadMinute(minute);
                setMode('playback');
              }}
              onOpenBookmarkModal={() => setOpenModal('bookmark')}
              onDeleteBookmark={(id) => {
                setBookmarks((prev) => prev.filter((b) => b.id !== id));
                notify('Bookmark deleted');
              }}
              onUpdateCamera={(id, patch) => {
                setCameras((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
                notify('Camera configuration updated');
              }}
              onDeleteCamera={handleDeleteCamera}
            />
          </div>
        )}
      </div>

      {/* Admin Console (Nx Witness System Administration) */}
      {openModal === 'admin' && isAdmin && (
        <AdminModal
          currentUser={currentUser}
          users={users}
          servers={servers}
          cameras={cameras}
          serverConfig={serverConfig}
          recordingConfig={recordingConfig}
          settings={settings}
          onAddUser={(u) => {
            setUsers((prev) => [
              ...prev,
              { id: `u-${Date.now()}`, createdAt: TODAY_ISO, ...u },
            ]);
            notify(`User "${u.username}" added`);
          }}
          onDeleteUser={(id) => {
            setUsers((prev) => prev.filter((u) => u.id !== id));
            notify('User removed');
          }}
          onToggleUserEnabled={(id) => {
            setUsers((prev) =>
              prev.map((u) =>
                u.id === id ? { ...u, enabled: !(u.enabled ?? true) } : u
              )
            );
          }}
          onChangeUserRole={(id, role) => {
            setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, role } : u)));
            notify('User role updated');
          }}
          onAddServer={(srv) => {
            setServers((prev) => [...prev, { id: `srv-${Date.now()}`, ...srv }]);
            notify(`Connected server "${srv.name}"`);
          }}
          onDeleteServer={(id) => {
            setServers((prev) => prev.filter((s) => s.id !== id));
            notify('Server removed');
          }}
          onAddCamera={handleAddCamera}
          onOpenCameraSettings={(camId) => {
            setSelectedCameraId(camId);
            setOpenModal('camera-settings');
          }}
          onUpdateServerConfig={setServerConfig}
          onUpdateRecordingConfig={setRecordingConfig}
          onUpdateSettings={setSettings}
          onImportCameras={(remote) => setCameras(remote)}
          onOpenAddCamera={() => setOpenModal('add-camera')}
          onOpenCameraList={() => setOpenModal('camera-list')}
          onOpenEventRules={() => setOpenModal('event-rules')}
          onOpenEventLog={() => setOpenModal('event-log')}
          onOpenAuditTrail={() => setOpenModal('audit-trail')}
          onOpenBookmarkLog={() => setOpenModal('bookmark-log')}
          onOpenIntegrations={() => setOpenModal('integrations')}
          onCreateBackup={() => {
            exportWorkspaceBundle({ cameras, tabs, bookmarks, serverConfig });
            logAudit('Site actions', 'Backup created', `${cameras.length} cameras, ${tabs.length} layouts`, 'ok');
            notify('Site backup downloaded.');
          }}
          onRestoreBackup={(file) => {
            const reader = new FileReader();
            reader.onload = () => {
              try {
                const parsed = JSON.parse(String(reader.result));
                if (Array.isArray(parsed.cameras)) setCameras(parsed.cameras);
                if (Array.isArray(parsed.tabs) && parsed.tabs.length > 0) setTabs(parsed.tabs);
                if (Array.isArray(parsed.bookmarks)) setBookmarks(parsed.bookmarks);
                logAudit('Site actions', 'Backup restored', file.name, 'warn');
                notify(`Restored backup "${file.name}"`);
              } catch {
                notify('Invalid backup JSON file.');
              }
            };
            reader.readAsText(file);
          }}
          onNotify={(msg) => {
            logAudit('Site actions', 'Administration updated', msg, 'ok');
            notify(msg);
          }}
          onClose={() => setOpenModal(null)}
        />
      )}

      {/* Nx Witness Camera Settings Dialog */}
      {openModal === 'camera-settings' && isAdmin && selectedCamera && (
        <CameraSettingsModal
          camera={selectedCamera}
          allCameras={cameras}
          layouts={tabs}
          onSave={(id, patch) => {
            setCameras((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
            logAudit('Camera actions', 'Camera settings saved', patch.name ?? selectedCamera.name, 'ok');
            notify(`Saved settings for "${patch.name ?? selectedCamera.name}"`);
          }}
          onNotify={notify}
          onClose={() => setOpenModal(null)}
        />
      )}

      {/* Full Camera List (Ctrl+M) - Admin Only */}
      {openModal === 'camera-list' && isAdmin && (
        <CameraListModal
          cameras={cameras}
          isAdmin={Boolean(isAdmin)}
          onBulkUpdate={(ids, patch) => {
            handleBulkUpdateCameras(ids, patch);
            logAudit('Camera actions', 'Bulk camera update', `${ids.length} cameras`, 'ok');
          }}
          onOpenCameraSettings={(id) => {
            setSelectedCameraId(id);
            setOpenModal('camera-settings');
          }}
          onOpenAddDevices={() => setOpenModal('add-devices')}
          onNotify={notify}
          onClose={() => setOpenModal(null)}
        />
      )}

      {/* Event Rules (Ctrl+E) - Admin Only */}
      {openModal === 'event-rules' && isAdmin && (
        <EventRulesModal
          rules={eventRules}
          isAdmin={Boolean(isAdmin)}
          onSaveRules={(next) => {
            setEventRules(next);
            logAudit('Event Rules', 'Event rules updated', `${next.length} rules`, 'ok');
            notify('Event rules saved.');
          }}
          onResetDefaults={() => {
            setEventRules(seedEventRules);
            logAudit('Event Rules', 'Event rules reset', 'Restored defaults', 'warn');
            notify('Event rules reset to defaults.');
          }}
          onOpenEventLog={() => setOpenModal('event-log')}
          onClose={() => setOpenModal(null)}
        />
      )}

      {/* Event Log - Admin Only */}
      {openModal === 'event-log' && isAdmin && (
        <EventLogModal
          events={events}
          onJumpToEvent={(ev) => {
            setSelectedCameraId(ev.cameraId);
            setDate(ev.date);
            setPlayheadMinute(ev.minuteOfDay);
            setMode('playback');
          }}
          onClose={() => setOpenModal(null)}
        />
      )}

      {/* Audit Trail - Admin Only */}
      {openModal === 'audit-trail' && isAdmin && (
        <AuditTrailModal
          entries={auditEntries}
          onRefresh={() => notify('Audit trail refreshed.')}
          onNotify={notify}
          onClose={() => setOpenModal(null)}
        />
      )}

      {/* Manage Integrations - Admin Only */}
      {openModal === 'integrations' && isAdmin && (
        <IntegrationsModal
          integrations={integrations}
          acceptApiIntegrations={settings.acceptApiIntegrations}
          isAdmin={Boolean(isAdmin)}
          onSave={(plugins, acceptApi) => {
            setIntegrations(plugins);
            setSettings((prev) => ({ ...prev, acceptApiIntegrations: acceptApi }));
            logAudit('Site actions', 'Integrations updated', `${plugins.filter((p) => p.enabled).length} enabled`, 'ok');
            notify('Integration settings saved.');
          }}
          onClose={() => setOpenModal(null)}
        />
      )}

      {/* Bookmark Log (Ctrl+B) */}
      {openModal === 'bookmark-log' && (
        <BookmarkLogModal
          bookmarks={bookmarks}
          onJumpToBookmark={(bm) => {
            setSelectedCameraId(bm.cameraId);
            setDate(bm.date);
            setPlayheadMinute(bm.minuteOfDay);
            setMode('playback');
            logAudit('Watching archive', 'Opened bookmark', bm.title, 'ok');
          }}
          onDeleteBookmark={(id) => {
            setBookmarks((prev) => prev.filter((b) => b.id !== id));
            notify('Bookmark deleted.');
          }}
          onNotify={notify}
          onClose={() => setOpenModal(null)}
        />
      )}

      {/* Add Devices (Known Address / Subnet Scan) */}
      {openModal === 'add-devices' && isAdmin && (
        <AddDevicesModal
          servers={servers}
          serverConfig={serverConfig}
          onAddCamera={async (cam) => {
            const added = await handleAddCamera(cam);

            if (added) {
              logAudit('Camera actions', 'Device added', cam.name, 'ok');
            }
          }}
          onNotify={notify}
          onClose={() => setOpenModal(null)}
        />
      )}

      {/* Offline Camera Diagnostics */}
      {openModal === 'diagnostics' && selectedCamera && (
        <DiagnosticsModal
          camera={selectedCamera}
          serverConfig={serverConfig}
          onClose={() => setOpenModal(null)}
        />
      )}

      {/* Image Enhancement (Alt+J) */}
      {openModal === 'enhancement' && selectedCamera && (
        <ImageEnhancementModal
          camera={selectedCamera}
          onSave={(id, imageEnhancement) => {
            setCameras((prev) =>
              prev.map((c) => (c.id === id ? { ...c, imageEnhancement } : c))
            );
            notify(`Updated image enhancement for "${selectedCamera.name}"`);
          }}
          onClose={() => setOpenModal(null)}
        />
      )}

      {/* Replace Camera Wizard */}
      {openModal === 'replace-camera' && isAdmin && selectedCamera && (
        <ReplaceCameraModal
          sourceCamera={selectedCamera}
          allCameras={cameras}
          onReplace={handleReplaceCamera}
          onClose={() => setOpenModal(null)}
        />
      )}

      {/* Export Video & .VMS Playback Archive with Watermark / Logo / Directory Controls */}
      {openModal === 'export' && exportRequest && (
        <ExportModal
          request={exportRequest}
          camera={cameras.find((c) => c.id === exportRequest.cameraId) ?? selectedCamera}
          playbackCameras={activeTab.cameraIds
            .map((id) => cameras.find((c) => c.id === id))
            .filter((c): c is CameraItem => Boolean(c))}
          layoutName={activeTab.name}
          layoutCellSpacing={activeTab.cellSpacing}
          layoutAspectRatio={activeTab.aspectRatio}
          serverConfig={serverConfig}
          onClose={() => setOpenModal(null)}
          onNotify={notify}
        />
      )}

      {/* Layout Settings Modal (Spacing, Aspect Ratio, Background Image, Lock, Share) */}
      {openModal === 'layout-settings' && (
        <LayoutSettingsModal
          tab={settingsTargetTab}
          isAdmin={Boolean(isAdmin)}
          onSave={(patch) => {
            updateTab(settingsTargetTab.id, patch);
            notify(`Updated settings for "${settingsTargetTab.name}"`);
          }}
          onClose={() => setOpenModal(null)}
        />
      )}

      {/* Optional Nx Witness Connect to Server Dialog (Ctrl+Shift+C) */}
      {openModal === 'connect-server' && (
        <ConnectServerModal
          serverConfig={serverConfig}
          defaultUsername={currentUser.username}
          onSaveConfig={(patch) => setServerConfig((prev) => ({ ...prev, ...patch }))}
          onNotify={notify}
          onClose={() => setOpenModal(null)}
        />
      )}

      {/* Nx Witness Local Settings Dialog */}
      {openModal === 'local-settings' && (
        <LocalSettingsModal
          localSettings={localSettings}
          settings={settings}
          onSaveLocal={(next) => {
            setLocalSettings(next);
            notify('Local settings saved.');
          }}
          onSaveSettings={(patch) => setSettings((prev) => ({ ...prev, ...patch }))}
          onResetWorkspace={handleResetWorkspace}
          onClose={() => setOpenModal(null)}
        />
      )}

      {/* About & User Guide Dialog (F1) */}
      {openModal === 'about' && <AboutModal onClose={() => setOpenModal(null)} />}

      {/* Hidden input for Browse Local / .VMS Archive Files menu item */}
      <input
        ref={localFileInputRef}
        type="file"
        accept=".vms,video/*,image/*"
        onChange={handleLocalFilePicked}
        className="hidden"
      />

      {/* Add Camera / Bookmark / Save Layout As */}
      <Modals
        openModal={openModal}
        servers={servers}
        serverConfig={serverConfig}
        selectedCamera={selectedCamera}
        currentDate={date}
        playheadTimeLabel={clockLabel}
        defaultSaveAsName={`${activeTab.name} Copy`}
        onClose={() => setOpenModal(null)}
        onAddCamera={handleAddCamera}
        onCreateBookmark={(bm) => {
          setBookmarks((prev) => [{ id: `bm-${Date.now()}`, ...bm }, ...prev]);
          setRightOpen(true);
          setRightTab('bookmarks');
          notify(`Bookmark "${bm.title}" saved`);
        }}
        onSaveLayoutAs={handleSaveAsLayout}
      />

      {/* Nx Witness Right-Click Context Menu on Single / Multi-Selected Cameras */}
      {camCtxMenu && (
        <div
          ref={camCtxRef}
          style={{ left: camCtxMenu.x, top: camCtxMenu.y }}
          className="fixed z-50 w-[224px] border border-[#454d56] bg-[#2a2f36] py-1 text-[12px] text-[#e6ebf0] shadow-2xl select-none"
        >
          {/* Open in ▸ */}
          <div
            className="relative"
            onMouseEnter={() => setCamCtxSub('open-in')}
            onMouseLeave={() => setCamCtxSub(null)}
          >
            <button
              type="button"
              className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-[#4a90e2] hover:text-white cursor-pointer"
            >
              <span>Open in</span>
              <ChevronRight size={12} />
            </button>
            {camCtxSub === 'open-in' && (
              <div className="absolute left-full top-0 w-[160px] border border-[#454d56] bg-[#2a2f36] py-1 shadow-2xl">
                <button
                  type="button"
                  onClick={() => {
                    const ids = camCtxMenu.cameraIds;
                    setCamCtxMenu(null);
                    setCamCtxSub(null);
                    openIdsInNewTab(ids);
                  }}
                  className="block w-full px-3 py-1.5 text-left hover:bg-[#4a90e2] hover:text-white cursor-pointer"
                >
                  New Tab
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const ids = camCtxMenu.cameraIds;
                    setCamCtxMenu(null);
                    setCamCtxSub(null);
                    setFloatingWindowIds(ids);
                    notify(`Opened ${ids.length} camera${ids.length === 1 ? '' : 's'} in detached window`);
                  }}
                  className="block w-full px-3 py-1.5 text-left hover:bg-[#4a90e2] hover:text-white cursor-pointer"
                >
                  New Window
                </button>
              </div>
            )}
          </div>

          <div className="my-1 border-t border-[#3b424b]" />

          {/* Show on Items ▸ */}
          <div
            className="relative"
            onMouseEnter={() => setCamCtxSub('show-on')}
            onMouseLeave={() => setCamCtxSub(null)}
          >
            <button
              type="button"
              className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-[#4a90e2] hover:text-white cursor-pointer"
            >
              <span>Show on Items</span>
              <ChevronRight size={12} />
            </button>
            {camCtxSub === 'show-on' && (
              <div className="absolute left-full top-0 w-[176px] border border-[#454d56] bg-[#2a2f36] py-1 shadow-2xl">
                <button
                  type="button"
                  onClick={() => {
                    setSettings((prev) => ({ ...prev, showInfoHud: !prev.showInfoHud }));
                    setCamCtxMenu(null);
                  }}
                  className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-[#4a90e2] hover:text-white cursor-pointer"
                >
                  <span>Information</span>
                  {settings.showInfoHud && <Check size={12} />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSettings((prev) => ({ ...prev, showHotspots: !prev.showHotspots }));
                    setCamCtxMenu(null);
                  }}
                  className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-[#4a90e2] hover:text-white cursor-pointer"
                >
                  <span>Hotspots</span>
                  {settings.showHotspots && <Check size={12} />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCameraId(camCtxMenu.primaryCameraId);
                    setPtzActive((v) => !v);
                    setCamCtxMenu(null);
                  }}
                  className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-[#4a90e2] hover:text-white cursor-pointer"
                >
                  <span>PTZ Controls</span>
                  {ptzActive && <Check size={12} />}
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              const ids = camCtxMenu.cameraIds;
              setMotionMap((prev) => {
                const next = { ...prev };
                ids.forEach((id) => {
                  next[id] = !(prev[id] ?? settings.motionBoxesDefault);
                });
                return next;
              });
              setCamCtxMenu(null);
            }}
            className="block w-full px-3 py-1.5 text-left hover:bg-[#4a90e2] hover:text-white cursor-pointer"
          >
            Show Motion/Smart Search
          </button>

          {/* Rotate to ▸ */}
          <div
            className="relative"
            onMouseEnter={() => setCamCtxSub('rotate')}
            onMouseLeave={() => setCamCtxSub(null)}
          >
            <button
              type="button"
              className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-[#4a90e2] hover:text-white cursor-pointer"
            >
              <span>Rotate to</span>
              <ChevronRight size={12} />
            </button>
            {camCtxSub === 'rotate' && (
              <div className="absolute left-full top-0 w-[120px] border border-[#454d56] bg-[#2a2f36] py-1 shadow-2xl">
                {([0, 90, 180, 270] as const).map((deg) => (
                  <button
                    key={deg}
                    type="button"
                    onClick={() => {
                      const ids = new Set(camCtxMenu.cameraIds);
                      setCameras((prev) =>
                        prev.map((c) => (ids.has(c.id) ? { ...c, rotation: deg } : c))
                      );
                      setCamCtxMenu(null);
                    }}
                    className="block w-full px-3 py-1.5 text-left hover:bg-[#4a90e2] hover:text-white cursor-pointer"
                  >
                    {deg}°
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Resolution ▸ */}
          <div
            className="relative"
            onMouseEnter={() => setCamCtxSub('resolution')}
            onMouseLeave={() => setCamCtxSub(null)}
          >
            <button
              type="button"
              className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-[#4a90e2] hover:text-white cursor-pointer"
            >
              <span>Resolution</span>
              <ChevronRight size={12} />
            </button>
            {camCtxSub === 'resolution' && (
              <div className="absolute left-full top-0 w-[140px] border border-[#454d56] bg-[#2a2f36] py-1 shadow-2xl">
                {(['auto', 'high', 'low'] as const).map((nm) => (
                  <button
                    key={nm}
                    type="button"
                    onClick={() => {
                      setSettings((prev) => ({ ...prev, networkMode: nm }));
                      notify(`Stream resolution: ${nm.toUpperCase()}`);
                      setCamCtxMenu(null);
                    }}
                    className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-[#4a90e2] hover:text-white cursor-pointer capitalize"
                  >
                    <span>{nm === 'high' ? 'High (Main)' : nm === 'low' ? 'Low (Sub)' : 'Auto'}</span>
                    {settings.networkMode === nm && <Check size={12} />}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="my-1 border-t border-[#3b424b]" />

          <button
            type="button"
            onClick={() => {
              const ids = camCtxMenu.cameraIds;
              setCamCtxMenu(null);
              requestRemoveFromLayout(ids);
            }}
            className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-[#4a90e2] hover:text-white cursor-pointer"
          >
            <span>Remove from Layout</span>
            <span className="text-[10px] opacity-70">Del</span>
          </button>

          <div className="my-1 border-t border-[#3b424b]" />

          <button
            type="button"
            onClick={() => {
              setSelectedCameraId(camCtxMenu.primaryCameraId);
              setCamCtxMenu(null);
              setOpenModal('diagnostics');
            }}
            className="block w-full px-3 py-1.5 text-left hover:bg-[#4a90e2] hover:text-white cursor-pointer"
          >
            Check Camera Issues...
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setSelectedCameraId(camCtxMenu.primaryCameraId);
                setCamCtxMenu(null);
                setOpenModal('camera-settings');
              }}
              className="block w-full px-3 py-1.5 text-left hover:bg-[#4a90e2] hover:text-white cursor-pointer"
            >
              Camera Settings...
            </button>
          )}
        </div>
      )}

      {/* Nx Witness Remove Confirmation Dialog */}
      {removeConfirmIds && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setRemoveConfirmIds(null)}
        >
          <div
            className="w-full max-w-[420px] border border-[#3d4550] bg-[#1e2329] shadow-2xl text-[#e2e8f0]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#2e353f] bg-[#181c22] px-3.5 py-2 text-[12px]">
              <span className="font-medium text-[#cfd8e3]">MediaScope VMS Client</span>
              <button
                type="button"
                onClick={() => setRemoveConfirmIds(null)}
                className="text-[#9fb0c3] hover:text-white cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
            <div className="flex gap-4 p-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center border border-[#4a5360] bg-[#262c34] text-[#cfd8e3]">
                <HelpCircle size={26} />
              </div>
              <div className="min-w-0 flex-1 space-y-2.5 text-[12px]">
                <div className="text-[14px] font-semibold text-white">
                  Remove {removeConfirmIds.length} item{removeConfirmIds.length === 1 ? '' : 's'} from layout?
                </div>
                <div className="max-h-28 space-y-1 overflow-y-auto vms-scroll pr-1">
                  {removeConfirmIds.map((id) => {
                    const cam = cameras.find((c) => c.id === id);
                    if (!cam) return null;
                    return (
                      <div key={id} className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="truncate font-medium text-[#e2e8f0]">{cam.name}</span>
                        <span className="shrink-0 font-mono-tech text-[#7b8998]">{cam.address}</span>
                      </div>
                    );
                  })}
                </div>
                <label className="flex cursor-pointer items-center gap-2 pt-1 text-[11px] text-[#cfd8e3]">
                  <input
                    type="checkbox"
                    checked={dontAskRemoveAgain}
                    onChange={(e) => setDontAskRemoveAgain(e.target.checked)}
                    className="accent-[#4a90e2]"
                  />
                  Do not show this message again
                </label>
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-[#2e353f] bg-[#181c22] px-4 py-2.5 text-[12px]">
              <button
                type="button"
                onClick={() => {
                  if (dontAskRemoveAgain) {
                    setSkipRemoveConfirm(true);
                    try {
                      localStorage.setItem('mediascope-skip-remove-confirm', '1');
                    } catch {
                      // ignore storage error
                    }
                  }
                  const ids = removeConfirmIds;
                  setRemoveConfirmIds(null);
                  executeRemoveCameras(ids);
                }}
                className="h-7 bg-[#ef5350] px-4 font-semibold text-white hover:bg-[#e53935] cursor-pointer"
              >
                Remove
              </button>
              <button
                type="button"
                onClick={() => setRemoveConfirmIds(null)}
                className="h-7 border border-[#3e4652] bg-[#2a313b] px-4 text-[#e2e8f0] hover:bg-[#343d49] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Detached In-App Floating "New Window" Camera Viewer */}
      {floatingWindowIds && floatingWindowIds.length > 0 && (
        <div className="fixed inset-10 z-50 flex flex-col border border-[#4a90e2]/70 bg-[#101419] shadow-2xl">
          <div className="flex items-center justify-between border-b border-[#2b3440] bg-[#181d24] px-3 py-2 text-[12px]">
            <span className="font-semibold text-white">
              Detached View · {floatingWindowIds.length} Camera{floatingWindowIds.length === 1 ? '' : 's'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const ids = floatingWindowIds;
                  setFloatingWindowIds(null);
                  openIdsInNewTab(ids);
                }}
                className="border border-[#3d4a5a] bg-[#232b36] px-2.5 py-0.5 text-[11px] text-[#cfd8e3] hover:bg-[#4a90e2] hover:text-white cursor-pointer"
              >
                Move to Tab
              </button>
              <button
                type="button"
                onClick={() => setFloatingWindowIds(null)}
                className="text-[#9fb0c3] hover:text-white cursor-pointer"
                title="Close window (Esc)"
              >
                <X size={15} />
              </button>
            </div>
          </div>
          <div
            className={`grid flex-1 gap-1 p-1 bg-black overflow-hidden ${
              floatingWindowIds.length === 1
                ? 'grid-cols-1'
                : floatingWindowIds.length <= 4
                ? 'grid-cols-2'
                : 'grid-cols-3'
            }`}
          >
            {floatingWindowIds.map((id) => {
              const cam = cameras.find((c) => c.id === id);
              if (!cam) return null;
              return (
                <div key={id} className="relative overflow-hidden bg-[#0c0f13]">
                  {cam.online && cam.imageUrl ? (
                    <img src={cam.imageUrl} alt={cam.name} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-red-400">
                      <X size={28} />
                    </div>
                  )}
                  <div className="absolute left-2 top-2 bg-black/75 px-2 py-0.5 text-[11px] text-white">
                    {cam.name}
                  </div>
                  <div className="absolute bottom-2 right-2 bg-black/75 px-1.5 py-0.5 font-mono-tech text-[10px] text-white">
                    {mode === 'live' ? 'LIVE' : clockLabel}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-28 right-5 z-50 flex items-center gap-2 border border-emerald-600/60 bg-[#12261b] px-3 py-2 text-[12px] text-emerald-200 shadow-xl">
          <Check size={14} />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
