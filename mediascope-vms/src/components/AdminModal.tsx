import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Bell,
  Bookmark,
  Boxes,
  Cctv,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  HardDrive,
  List,
  ListOrdered,
  Loader2,
  Palette,
  Plus,
  Power,
  Radar,
  RefreshCw,
  Router,
  Search,
  Server,
  Settings2,
  Shield,
  Sliders,
  Trash2,
  Upload,
  Users,
  Video,
  X,
} from 'lucide-react';
import {
  ALL_CAMERA_BRANDS,
  seedLogUnits,
  seedRoutingEndpoints,
  seedStorageDrives,
  seedUserGroups,
  THEME_OPTIONS,
} from '../data/seedData';
import {
  assignDeviceIp,
  discoverOnvifDevices,
  fetchRemoteCameras,
  fetchServerHealth,
  testServerConnection,
} from '../services/vmsApi';
import { UserEditorModal } from './UserEditorModal';
import type {
  AspectRatioMode,
  CameraBrand,
  CameraItem,
  DbEngine,
  DeviceType,
  LogUnit,
  NetworkMode,
  RecordingConfig,
  RecordingMode,
  ResolutionOption,
  RoutingEndpoint,
  ServerConfig,
  ServiceState,
  ThemeId,
  UserAccount,
  UserRole,
  VmsServer,
  VmsSettings,
} from '../types/vms';

interface AdminModalProps {
  currentUser: UserAccount;
  users: UserAccount[];
  servers: VmsServer[];
  cameras: CameraItem[];
  serverConfig: ServerConfig;
  recordingConfig: RecordingConfig;
  settings: VmsSettings;
  onAddUser: (u: Omit<UserAccount, 'id' | 'createdAt'>) => void;
  onDeleteUser: (id: string) => void;
  onToggleUserEnabled: (id: string) => void;
  onChangeUserRole: (id: string, role: UserRole) => void;
  onAddServer: (srv: Omit<VmsServer, 'id'>) => void;
  onDeleteServer: (id: string) => void;
  onAddCamera: (cam: Omit<CameraItem, 'id'>) => void;
  onOpenCameraSettings: (cameraId: number) => void;
  onUpdateServerConfig: (next: ServerConfig) => void;
  onUpdateRecordingConfig: (next: RecordingConfig) => void;
  onUpdateSettings: (next: VmsSettings) => void;
  onImportCameras: (cams: CameraItem[]) => void;
  onOpenAddCamera: () => void;
  onOpenCameraList: () => void;
  onOpenEventRules: () => void;
  onOpenEventLog: () => void;
  onOpenAuditTrail: () => void;
  onOpenBookmarkLog: () => void;
  onOpenIntegrations: () => void;
  onCreateBackup: () => void;
  onRestoreBackup: (file: File) => void;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

type AdminTab =
  | 'general'
  | 'users'
  | 'updates'
  | 'security'
  | 'timesync'
  | 'routing'
  | 'discovery'
  | 'servers'
  | 'recording'
  | 'storage'
  | 'services'
  | 'advanced'
  | 'database';

const RESOLUTIONS: ResolutionOption[] = [
  '3840x2160',
  '2560x1440',
  '1920x1080',
  '1280x720',
  '640x480',
];
const DB_ENGINES: DbEngine[] = ['PostgreSQL', 'MySQL', 'SQLite', 'MongoDB', 'Custom REST'];

export function AdminModal({
  currentUser,
  users,
  servers,
  cameras,
  serverConfig,
  recordingConfig,
  settings,
  onAddUser,
  onDeleteUser,
  onToggleUserEnabled,
  onChangeUserRole,
  onAddServer,
  onDeleteServer,
  onAddCamera,
  onOpenCameraSettings,
  onUpdateServerConfig,
  onUpdateRecordingConfig,
  onUpdateSettings,
  onImportCameras,
  onOpenAddCamera,
  onOpenCameraList,
  onOpenEventRules,
  onOpenEventLog,
  onOpenAuditTrail,
  onOpenBookmarkLog,
  onOpenIntegrations,
  onCreateBackup,
  onRestoreBackup,
  onNotify,
  onClose,
}: AdminModalProps) {
  // Exact Nx Witness 6.1 horizontal top tab layout
  const [tab, setTab] = useState<AdminTab>('general');
  const [userSubTab, setUserSubTab] = useState<'users' | 'groups' | 'ldap'>('users');
  const [advSubTab, setAdvSubTab] = useState<'backup' | 'logs'>('backup');
  const [routingServerId, setRoutingServerId] = useState<string>(servers[0]?.id ?? 'srv-local');
  const [routingList, setRoutingList] = useState<RoutingEndpoint[]>(seedRoutingEndpoints);
  const [newRouteUrl, setNewRouteUrl] = useState('');
  const [logUnits, setLogUnits] = useState<LogUnit[]>(seedLogUnits);
  const [logSearch, setLogSearch] = useState('');
  const [ldapHost, setLdapHost] = useState('ldaps://ldap.company.local:636');
  const [ldapBaseDn, setLdapBaseDn] = useState('dc=company,dc=local');
  const [nowTick, setNowTick] = useState(() => new Date());
  const restoreInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (tab !== 'timesync') return;
    const t = window.setInterval(() => setNowTick(new Date()), 1000);
    return () => window.clearInterval(t);
  }, [tab]);

  // Users tab state
  const [userSearch, setUserSearch] = useState('');
  const [showNewUserDialog, setShowNewUserDialog] = useState(false);

  // Discovery & First-time IP Assignment state
  const [subnet, setSubnet] = useState('192.168.1.0/24');
  const [scanning, setScanning] = useState(false);
  const [scanMsg, setScanMsg] = useState<string | null>(null);
  const [discovered, setDiscovered] = useState<Partial<CameraItem>[]>([]);
  const [ipTarget, setIpTarget] = useState('');
  const [newIp, setNewIp] = useState('192.168.1.150');
  const [subnetMask, setSubnetMask] = useState('255.255.255.0');
  const [gateway, setGateway] = useState('192.168.1.1');
  const [ipPort, setIpPort] = useState(554);
  const [ipBrand, setIpBrand] = useState<CameraBrand>('Hikvision');
  const [ipUser, setIpUser] = useState('admin');
  const [ipPass, setIpPass] = useState('');
  const [ipStatus, setIpStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [assigningIp, setAssigningIp] = useState(false);

  // Servers & Health tab state
  const [srvName, setSrvName] = useState('');
  const [srvType, setSrvType] = useState<VmsServer['type']>('NVR');
  const [srvBrand, setSrvBrand] = useState<CameraBrand>('Hikvision');
  const [srvHost, setSrvHost] = useState('192.168.1.');
  const [srvPort, setSrvPort] = useState(554);
  const [srvChannels, setSrvChannels] = useState(32);
  const [healthTelemetry, setHealthTelemetry] = useState<
    Record<string, { cpuPct?: number; ramPct?: number; uptime?: string; online?: boolean }>
  >({});
  const [healthMsg, setHealthMsg] = useState<string | null>(null);
  const [refreshingHealth, setRefreshingHealth] = useState(false);

  // Local draft config for OK / Apply footer
  const [dbDraft, setDbDraft] = useState<ServerConfig>(serverConfig);
  const [recDraft, setRecDraft] = useState<RecordingConfig>(recordingConfig);
  const [setDraft, setSetDraft] = useState<VmsSettings>(settings);
  const [testing, setTesting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [connMsg, setConnMsg] = useState<{ ok: boolean; msg: string } | null>(null);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) =>
      `${u.username} ${u.displayName} ${u.email ?? ''} ${u.role}`.toLowerCase().includes(q)
    );
  }, [users, userSearch]);



  const applyAll = (closeAfter: boolean) => {
    onUpdateServerConfig(dbDraft);
    onUpdateRecordingConfig(recDraft);
    onUpdateSettings(setDraft);
    onNotify('System administration settings applied');
    if (closeAfter) onClose();
  };

  const handleScan = async () => {
    setScanning(true);
    setScanMsg(null);
    const res = await discoverOnvifDevices(dbDraft, subnet);
    setScanning(false);
    setScanMsg(res.message);
    if (res.ok && res.data) setDiscovered(res.data);
  };

  const handleAssignIp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ipTarget.trim() || !newIp.trim()) return;
    setAssigningIp(true);
    setIpStatus(null);
    const res = await assignDeviceIp(dbDraft, {
      currentAddress: ipTarget.trim(),
      newIp: newIp.trim(),
      subnetMask,
      gateway,
      port: ipPort,
      username: ipUser,
      password: ipPass,
      brand: ipBrand,
    });
    setAssigningIp(false);
    setIpStatus({ ok: res.ok, msg: res.message });
  };

  const handleRefreshHealth = async () => {
    setRefreshingHealth(true);
    setHealthMsg(null);
    const res = await fetchServerHealth(dbDraft);
    setRefreshingHealth(false);
    setHealthMsg(res.message);
    if (res.ok && res.data?.servers) {
      const next: typeof healthTelemetry = {};
      res.data.servers.forEach((s) => {
        next[s.id] = s;
      });
      setHealthTelemetry(next);
    }
  };

  const handleTestDb = async () => {
    setTesting(true);
    const res = await testServerConnection(dbDraft);
    setTesting(false);
    setDbDraft((prev) => ({
      ...prev,
      connected: res.ok,
      lastCheckedAt: new Date().toLocaleTimeString(),
    }));
    setConnMsg({ ok: res.ok, msg: res.message });
  };

  const handleSync = async () => {
    setSyncing(true);
    const res = await fetchRemoteCameras(dbDraft);
    setSyncing(false);
    setConnMsg({ ok: res.ok, msg: res.message });
    if (res.ok && res.data?.length) {
      onImportCameras(res.data);
      onNotify(`Synced ${res.data.length} cameras from server`);
    }
  };

  const menuGroups: Array<{
    title: string;
    items: Array<{ id: AdminTab; label: string; Icon: React.ComponentType<{ size?: number; className?: string }> }>;
  }> = [
    {
      title: 'Site',
      items: [
        { id: 'general', label: 'General', Icon: Settings2 },
        { id: 'updates', label: 'Updates', Icon: Download },
        { id: 'timesync', label: 'Time Sync', Icon: Clock },
      ],
    },
    {
      title: 'Users & Security',
      items: [
        { id: 'users', label: 'User Management', Icon: Users },
        { id: 'security', label: 'Security', Icon: Shield },
      ],
    },
    {
      title: 'Devices & Network',
      items: [
        { id: 'discovery', label: 'Discovery & IP', Icon: Radar },
        { id: 'servers', label: 'Servers & Health', Icon: Server },
        { id: 'routing', label: 'Routing', Icon: Router },
      ],
    },
    {
      title: 'Recording & System',
      items: [
        { id: 'recording', label: 'Recording', Icon: Video },
        { id: 'storage', label: 'Storage', Icon: HardDrive },
        { id: 'services', label: 'Services', Icon: Power },
        { id: 'database', label: 'Database', Icon: ListOrdered },
        { id: 'advanced', label: 'Advanced', Icon: Sliders },
      ],
    },
  ];

  const activeLabel =
    menuGroups.flatMap((g) => g.items).find((i) => i.id === tab)?.label ?? 'General';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      {/* Nx Witness Site Administration Window */}
      <div
        className="relative flex h-[min(700px,92vh)] w-full max-w-[1060px] flex-col overflow-hidden border border-[#3d4753] bg-[#222933] text-[#e4e9ef] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Classic Header Bar with Back-to-General button */}
        <div className="flex h-8 shrink-0 items-center justify-between bg-[#e6eaef] px-3 text-[12px] font-medium text-[#1b222a]">
          <div className="flex items-center gap-2">
            {tab !== 'general' && (
              <button
                type="button"
                onClick={() => setTab('general')}
                className="flex h-6 items-center gap-1 rounded-sm border border-[#c3cdd8] bg-white px-2 text-[11px] font-medium text-[#1b222a] hover:bg-[#dfe6ee] cursor-pointer"
                title="Back to General settings"
              >
                <ArrowLeft size={12} />
                Back
              </button>
            )}
            <img
              src="/assets/aistudio/MediaScope_VMS_Surveillance_Icon_deb84c61.png"
              alt="MediaScope VMS"
              className="h-4 w-4 rounded-sm object-cover"
            />
            <span>Site Administration — {activeLabel}</span>
          </div>
          <button onClick={onClose} className="hover:text-black cursor-pointer" aria-label="Close">
            <X size={15} />
          </button>
        </div>

        {/* Single Unified Left Menu + Active Configuration Panel */}
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <aside className="w-[210px] shrink-0 overflow-y-auto vms-scroll border-r border-[#343e4a] bg-[#1a2028] py-3 px-2 space-y-4">
            {menuGroups.map((group) => (
              <div key={group.title} className="space-y-0.5">
                <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#6f7e90]">
                  {group.title}
                </div>
                {group.items.map(({ id, label, Icon }) => {
                  const active = tab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setTab(id)}
                      className={`relative flex w-full items-center gap-2.5 px-2.5 py-2 text-left text-[12px] transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#1a394e] text-white font-medium'
                          : 'text-[#b5c2d1] hover:bg-[#232c37] hover:text-white'
                      }`}
                    >
                      {active && (
                        <span className="absolute inset-y-0 left-0 w-[2px] bg-[#2ea8e6]" />
                      )}
                      <Icon size={14} className={active ? 'text-[#42b3ec]' : 'text-[#7c8c9e]'} />
                      <span className="truncate">{label}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </aside>

          {/* Main Content Area */}
          <div className="min-h-0 flex-1 overflow-y-auto vms-scroll p-5 text-[12px]">
          {/* GENERAL TAB: Nx Witness 6.1 6-Tile Hub + Site Settings */}
          {tab === 'general' && (
            <div className="space-y-5 max-w-[820px]">
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex-1 min-w-[220px]">
                  <label className="mb-1 block text-[#9aa7b5]">Site Name</label>
                  <input
                    value={dbDraft.serverName}
                    onChange={(e) => setDbDraft({ ...dbDraft, serverName: e.target.value })}
                    className="h-9 w-full bg-[#181e26] border border-[#3a4554] px-3 text-[15px] font-semibold text-white outline-none focus:border-[#2ea8e6]"
                  />
                </div>
                <div className="w-56">
                  <label className="mb-1 block text-[#9aa7b5]">Default Video Aspect / Scale</label>
                  <select
                    value={setDraft.globalAspectRatio}
                    onChange={(e) =>
                      setSetDraft({
                        ...setDraft,
                        globalAspectRatio: e.target.value as AspectRatioMode,
                      })
                    }
                    className="h-9 w-full bg-[#181e26] border border-[#3a4554] px-2 text-white"
                  >
                    <option value="auto">Auto</option>
                    <option value="16:9">16:9 Widescreen</option>
                    <option value="4:3">4:3 Standard</option>
                    <option value="1:1">1:1 Square</option>
                    <option value="fill">Fill / Stretch</option>
                  </select>
                </div>
              </div>

              {/* 6 Signature Nx Witness 6.1 Quick Shortcut Tiles */}
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 border-y border-[#343e4a] py-4">
                {[
                  { label: 'Event Rules', hint: 'Ctrl+E', Icon: Bell, action: () => { onClose(); onOpenEventRules(); } },
                  { label: 'Event Log', hint: 'History', Icon: ListOrdered, action: () => { onClose(); onOpenEventLog(); } },
                  { label: 'Camera List', hint: 'Ctrl+M', Icon: Cctv, action: () => { onClose(); onOpenCameraList(); } },
                  { label: 'Audit Trail', hint: 'Security', Icon: FileText, action: () => { onClose(); onOpenAuditTrail(); } },
                  { label: 'Bookmarks', hint: 'Ctrl+B', Icon: Bookmark, action: () => { onClose(); onOpenBookmarkLog(); } },
                  { label: 'Integrations', hint: 'Plugins', Icon: Boxes, action: () => { onClose(); onOpenIntegrations(); } },
                ].map(({ label, hint, Icon, action }) => (
                  <button
                    key={label}
                    type="button"
                    onClick={action}
                    title={`Open ${label} (${hint})`}
                    className="flex flex-col items-center justify-center gap-2 border border-transparent bg-[#1b222b] px-2 py-4 text-[#d6dde6] hover:border-[#2ea8e6]/60 hover:bg-[#243140] hover:text-white transition-colors cursor-pointer"
                  >
                    <Icon size={28} strokeWidth={1.5} className="text-[#c8d4e3]" />
                    <span className="text-[12px] font-medium whitespace-nowrap">{label}</span>
                  </button>
                ))}
              </div>

              {/* Site Settings Checkboxes (exact Nx Witness 6.1 layout) */}
              <div className="space-y-2.5">
                <div className="text-[13px] font-semibold text-white">Site Settings</div>
                <label className="flex cursor-pointer items-center gap-2 text-[#d6dde6]">
                  <input
                    type="checkbox"
                    checked={setDraft.autoDiscovery}
                    onChange={(e) =>
                      setSetDraft({ ...setDraft, autoDiscovery: e.target.checked })
                    }
                    className="h-4 w-4 accent-[#2ea8e6]"
                  />
                  Enable cameras and servers autodiscovery and automated camera status check
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-[#d6dde6]">
                  <input
                    type="checkbox"
                    checked={setDraft.sendAnonymousStats}
                    onChange={(e) =>
                      setSetDraft({ ...setDraft, sendAnonymousStats: e.target.checked })
                    }
                    className="h-4 w-4 accent-[#2ea8e6]"
                  />
                  <span>
                    Send anonymous usage and crash statistics <span className="text-[#7c8a9a]">(optional)</span>
                  </span>
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-[#d6dde6]">
                  <input
                    type="checkbox"
                    checked={setDraft.allowOptimizeCamera}
                    onChange={(e) =>
                      setSetDraft({ ...setDraft, allowOptimizeCamera: e.target.checked })
                    }
                    className="h-4 w-4 accent-[#2ea8e6]"
                  />
                  <span>
                    Allow optimize camera settings <span className="text-[#7c8a9a]">(recommended)</span>
                  </span>
                </label>
              </div>

              <div className="border-t border-[#343e4a] pt-4 space-y-3">
                <div className="text-[13px] font-semibold text-white">
                  Adaptive Network Protection
                </div>
                <label className="flex cursor-pointer items-center gap-2 text-[#d6dde6]">
                  <input
                    type="checkbox"
                    checked={setDraft.adaptiveEnabled}
                    onChange={(e) =>
                      setSetDraft({ ...setDraft, adaptiveEnabled: e.target.checked })
                    }
                    className="h-4 w-4 accent-[#2ea8e6]"
                  />
                  Auto-reduce live resolution &amp; FPS on weak networks (prevent glitches/drops)
                </label>
                <div className="flex items-center gap-3">
                  <span className="text-[#9aa7b5] w-36">Network Profile</span>
                  <select
                    value={setDraft.networkMode}
                    onChange={(e) =>
                      setSetDraft({ ...setDraft, networkMode: e.target.value as NetworkMode })
                    }
                    className="h-8 w-64 bg-[#181e26] border border-[#3a4554] px-2 text-white"
                  >
                    <option value="auto">Auto (Sub in grid, Main solo)</option>
                    <option value="high">High Speed LAN (Main HD)</option>
                    <option value="medium">Balanced (720p)</option>
                    <option value="low">Low Bandwidth Safe (480p / 8 fps)</option>
                  </select>
                </div>
              </div>

              <div className="border-t border-[#343e4a] pt-4">
                <div className="flex items-center gap-1.5 text-[13px] font-semibold text-white mb-2.5">
                  <Palette size={14} className="text-[#42b3ec]" />
                  Client Theme
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {THEME_OPTIONS.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => setSetDraft({ ...setDraft, theme: t.id as ThemeId })}
                      className={`flex items-center gap-2 border px-2.5 py-2 cursor-pointer ${
                        setDraft.theme === t.id
                          ? 'border-[#2ea8e6] bg-[#1a394e] text-white'
                          : 'border-[#3a4554] bg-[#181e26] text-[#b4c0cc]'
                      }`}
                    >
                      <span
                        style={{ backgroundColor: t.swatch }}
                        className="h-3.5 w-3.5 border border-white/25"
                      />
                      <span
                        style={{ backgroundColor: t.accent }}
                        className="h-3.5 w-3.5"
                      />
                      <span className="text-[11px]">{t.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="border-t border-[#343e4a] pt-4">
                <div className="text-[13px] font-semibold text-white mb-2">
                  Supported Camera Brands (ONVIF / RTSP / Native Bridge)
                </div>
                <div className="flex flex-wrap gap-1.5 text-[11px] text-[#aebbc9]">
                  {ALL_CAMERA_BRANDS.map((b) => (
                    <span
                      key={b}
                      className="border border-[#343e4a] bg-[#181e26] px-2 py-0.5"
                    >
                      {b}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* USER MANAGEMENT TAB (Users | Groups | LDAP sub-tabs!) */}
          {tab === 'users' && (
            <div className="flex h-full flex-col gap-3">
              <div className="flex h-8 shrink-0 items-center gap-2 border-b border-[#343e4a] text-[12px]">
                {(['users', 'groups', 'ldap'] as const).map((sub) => (
                  <button
                    key={sub}
                    onClick={() => setUserSubTab(sub)}
                    className={`relative h-full px-3 uppercase tracking-wide text-[11px] cursor-pointer ${
                      userSubTab === sub
                        ? 'text-[#42b3ec] font-semibold'
                        : 'text-[#9aa7b5] hover:text-white'
                    }`}
                  >
                    {sub}
                    {userSubTab === sub && (
                      <span className="absolute inset-x-1 bottom-0 h-[2px] bg-[#2ea8e6]" />
                    )}
                  </button>
                ))}
              </div>

              {userSubTab === 'users' && (
                <>
                  <div className="flex h-9 items-center gap-2 bg-[#181e26] border border-[#3a4554] px-2.5">
                    <Search size={14} className="text-[#7c8a9a]" />
                    <input
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Search users"
                      className="flex-1 bg-transparent text-[12px] text-white outline-none"
                    />
                  </div>

                  <div className="flex-1 overflow-auto border border-[#343e4a] bg-[#1a2028]">
                <table className="w-full text-left border-collapse text-[12px]">
                  <thead>
                    <tr className="border-b border-[#343e4a] bg-[#222933] text-[#9aa7b5]">
                      <th className="py-2 px-3 w-10">On</th>
                      <th className="py-2 px-3">Login</th>
                      <th className="py-2 px-3">Name</th>
                      <th className="py-2 px-3 hidden sm:table-cell">Email</th>
                      <th className="py-2 px-3">Role</th>
                      <th className="py-2 px-3 hidden md:table-cell">Groups</th>
                      <th className="py-2 px-3 w-12 text-right">Del</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2a333f]">
                    {filteredUsers.map((u) => (
                      <tr key={u.id} className="hover:bg-[#232b36]">
                        <td className="py-2 px-3">
                          <input
                            type="checkbox"
                            checked={u.enabled ?? true}
                            disabled={u.id === currentUser.id}
                            onChange={() => onToggleUserEnabled(u.id)}
                            className="accent-[#2ea8e6] cursor-pointer"
                          />
                        </td>
                        <td className="py-2 px-3 font-medium text-white">{u.username}</td>
                        <td className="py-2 px-3 text-[#c5d0dc]">{u.displayName}</td>
                        <td className="py-2 px-3 text-[#9aa7b5] hidden sm:table-cell">
                          {u.email || '—'}
                        </td>
                        <td className="py-2 px-3">
                          <select
                            value={u.role}
                            disabled={u.id === currentUser.id}
                            onChange={(e) => onChangeUserRole(u.id, e.target.value as UserRole)}
                            className="h-7 bg-[#181e26] border border-[#3a4554] px-2 text-[11px] text-white disabled:opacity-60"
                          >
                            <option value="admin">Administrator</option>
                            <option value="operator">Operator</option>
                            <option value="viewer">Live Viewer</option>
                          </select>
                        </td>
                        <td className="py-2 px-3 text-[11px] text-[#9aa7b5] hidden md:table-cell truncate max-w-[160px]">
                          {u.permissionGroups?.length
                            ? u.permissionGroups.join(', ')
                            : u.role === 'admin'
                            ? 'Power Users'
                            : u.role === 'operator'
                            ? 'Viewers'
                            : 'Live Viewers'}
                        </td>
                        <td className="py-2 px-3 text-right">
                          <button
                            disabled={u.id === currentUser.id}
                            onClick={() => onDeleteUser(u.id)}
                            className="text-[#7c8a9a] hover:text-red-400 disabled:opacity-25 cursor-pointer"
                            title="Delete user"
                          >
                            <Trash2 size={13} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  onClick={() => setShowNewUserDialog(true)}
                  className="h-8 border border-[#3a4554] bg-[#2a333f] px-3.5 text-[12px] text-white hover:bg-[#354150] cursor-pointer"
                >
                  New User...
                </button>
              </div>
                </>
              )}

              {userSubTab === 'groups' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {seedUserGroups.map((grp) => (
                    <div key={grp.id} className="border border-[#343e4a] bg-[#1a2028] p-3.5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-white">{grp.name}</span>
                        <span className="text-[10px] uppercase tracking-wider text-[#42b3ec]">
                          {grp.builtIn ? 'Built-in' : 'Custom'}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#9aa7b5]">{grp.description}</p>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {grp.permissions.map((perm) => (
                          <span
                            key={perm}
                            className="border border-[#343e4a] bg-[#12171d] px-2 py-0.5 text-[10px] text-[#c5d0dc]"
                          >
                            {perm}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {userSubTab === 'ldap' && (
                <div className="max-w-[520px] space-y-3 border border-[#343e4a] bg-[#1a2028] p-4">
                  <div className="text-[13px] font-semibold text-white">
                    LDAP / Active Directory Integration
                  </div>
                  <p className="text-[11px] text-[#9aa7b5]">
                    Configure corporate directory sync through your connected PC companion server.
                  </p>
                  <div className="space-y-2.5">
                    <div>
                      <label className="mb-1 block text-[#9aa7b5]">Server URL</label>
                      <input
                        value={ldapHost}
                        onChange={(e) => setLdapHost(e.target.value)}
                        className="h-8 w-full bg-[#12171d] border border-[#3a4554] px-2.5 font-mono-tech text-[11px] text-white"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[#9aa7b5]">Search Base DN</label>
                      <input
                        value={ldapBaseDn}
                        onChange={(e) => setLdapBaseDn(e.target.value)}
                        className="h-8 w-full bg-[#12171d] border border-[#3a4554] px-2.5 font-mono-tech text-[11px] text-white"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onNotify(
                          dbDraft.connected
                            ? 'LDAP configuration queued on connected server.'
                            : 'LDAP saved locally. Connect PC companion server to sync directory users.'
                        )
                      }
                      className="h-8 border border-[#3a4554] bg-[#2a333f] px-3.5 text-white hover:border-[#2ea8e6] cursor-pointer"
                    >
                      Test Connection
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* UPDATES TAB (Nx Witness 6.1) */}
          {tab === 'updates' && (
            <div className="flex flex-col gap-4 max-w-[780px]">
              <div className="flex items-center justify-between border-b border-[#343e4a] pb-3">
                <span className="text-[13px] font-medium text-[#c5d0dc]">
                  Latest Available Update · Stable Channel
                </span>
                <button
                  type="button"
                  onClick={() => onNotify('Client and server versions are up to date (6.1.4).')}
                  className="h-8 border border-[#3a4554] bg-[#2a333f] px-3 text-[11px] text-white hover:border-[#2ea8e6] cursor-pointer"
                >
                  Check for Updates
                </button>
              </div>
              <div className="overflow-hidden border border-[#343e4a] bg-[#1a2028]">
                <table className="w-full text-left border-collapse text-[12px]">
                  <thead>
                    <tr className="border-b border-[#343e4a] bg-[#222933] text-[#9aa7b5]">
                      <th className="py-2 px-3">Component</th>
                      <th className="py-2 px-3">Installed Version</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2a333f]">
                    <tr>
                      <td className="py-2.5 px-3 text-white">MediaScope Client</td>
                      <td className="py-2.5 px-3 font-mono-tech text-emerald-400">6.1.4.43821</td>
                    </tr>
                    {servers.map((srv) => (
                      <tr key={srv.id}>
                        <td className="py-2.5 px-3 text-white">{srv.name}</td>
                        <td className="py-2.5 px-3 font-mono-tech text-emerald-400">6.1.4.43821</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center gap-2 border border-amber-500/40 bg-[#2b2920] px-3 py-2 text-[12px] text-amber-200">
                <AlertCircle size={15} className="shrink-0 text-amber-400" />
                Applying updates at the end of the week is not recommended.
              </div>
            </div>
          )}

          {/* SECURITY TAB (Nx Witness 6.1 Data Protection, User Activity, Archive Encryption, Remote Access) */}
          {tab === 'security' && (
            <div className="space-y-5 max-w-[680px]">
              <div className="space-y-2.5">
                <div className="flex items-center gap-1.5 text-[13px] font-semibold text-white border-b border-[#343e4a] pb-1.5">
                  <Shield size={14} className="text-[#42b3ec]" />
                  Data protection
                </div>
                <label className="flex items-center gap-2 cursor-pointer text-[#d6dde6]">
                  <input
                    type="checkbox"
                    checked={setDraft.security.httpsOnlyCameras}
                    onChange={(e) =>
                      setSetDraft({
                        ...setDraft,
                        security: { ...setDraft.security, httpsOnlyCameras: e.target.checked },
                      })
                    }
                    className="h-4 w-4 accent-[#2ea8e6]"
                  />
                  Use only HTTPS to connect to cameras
                </label>
                <label className="flex items-center gap-2 cursor-pointer text-[#d6dde6]">
                  <input
                    type="checkbox"
                    checked={setDraft.security.forceEncryptedServers}
                    onChange={(e) =>
                      setSetDraft({
                        ...setDraft,
                        security: { ...setDraft.security, forceEncryptedServers: e.target.checked },
                      })
                    }
                    className="h-4 w-4 accent-[#2ea8e6]"
                  />
                  Force servers to accept only encrypted connections
                </label>
                <label className="flex items-center gap-2 cursor-pointer text-[#d6dde6]">
                  <input
                    type="checkbox"
                    checked={setDraft.security.encryptVideoTraffic}
                    onChange={(e) =>
                      setSetDraft({
                        ...setDraft,
                        security: { ...setDraft.security, encryptVideoTraffic: e.target.checked },
                      })
                    }
                    className="h-4 w-4 accent-[#2ea8e6]"
                  />
                  Encrypt video traffic to desktop and mobile clients
                </label>
                <label className="flex items-center gap-2 cursor-pointer text-[#d6dde6]">
                  <input
                    type="checkbox"
                    checked={setDraft.security.watermarkUsername}
                    onChange={(e) =>
                      setSetDraft({
                        ...setDraft,
                        security: { ...setDraft.security, watermarkUsername: e.target.checked },
                      })
                    }
                    className="h-4 w-4 accent-[#2ea8e6]"
                  />
                  Display watermark with username over video
                </label>
              </div>

              <div className="space-y-2.5">
                <div className="text-[13px] font-semibold text-white border-b border-[#343e4a] pb-1.5">
                  User Activity
                </div>
                <label className="flex items-center gap-2 cursor-pointer text-[#d6dde6]">
                  <input
                    type="checkbox"
                    checked={setDraft.security.enableAuditTrail}
                    onChange={(e) =>
                      setSetDraft({
                        ...setDraft,
                        security: { ...setDraft.security, enableAuditTrail: e.target.checked },
                      })
                    }
                    className="h-4 w-4 accent-[#2ea8e6]"
                  />
                  Enable audit trail
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-2 cursor-pointer text-[#d6dde6]">
                    <input
                      type="checkbox"
                      checked={setDraft.security.limitSessionDuration}
                      onChange={(e) =>
                        setSetDraft({
                          ...setDraft,
                          security: { ...setDraft.security, limitSessionDuration: e.target.checked },
                        })
                      }
                      className="h-4 w-4 accent-[#2ea8e6]"
                    />
                    Limit session duration to
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={setDraft.security.sessionDurationValue}
                    onChange={(e) =>
                      setSetDraft({
                        ...setDraft,
                        security: { ...setDraft.security, sessionDurationValue: Number(e.target.value) },
                      })
                    }
                    className="h-7 w-16 bg-[#181e26] border border-[#3a4554] px-2 font-mono-tech text-white"
                  />
                  <select
                    value={setDraft.security.sessionDurationUnit}
                    onChange={(e) =>
                      setSetDraft({
                        ...setDraft,
                        security: {
                          ...setDraft.security,
                          sessionDurationUnit: e.target.value as 'Hour' | 'Day' | 'Month',
                        },
                      })
                    }
                    className="h-7 bg-[#181e26] border border-[#3a4554] px-2 text-white"
                  >
                    <option value="Hour">Hour</option>
                    <option value="Day">Day</option>
                    <option value="Month">Month</option>
                  </select>
                </div>
                <label className="flex items-center gap-2 cursor-pointer text-[#d6dde6]">
                  <input
                    type="checkbox"
                    checked={setDraft.security.showServersNonPower}
                    onChange={(e) =>
                      setSetDraft({
                        ...setDraft,
                        security: { ...setDraft.security, showServersNonPower: e.target.checked },
                      })
                    }
                    className="h-4 w-4 accent-[#2ea8e6]"
                  />
                  Display servers in tree for non-power users
                </label>
              </div>

              <div className="flex items-center justify-between border-t border-[#343e4a] pt-4">
                <div>
                  <div className="font-semibold text-white">Archive encryption</div>
                  <div className="text-[11px] text-[#8f9eae]">
                    Encrypts recorded archive chunks at rest on connected PC server drives.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={setDraft.security.archiveEncryption}
                  onChange={(e) =>
                    setSetDraft({
                      ...setDraft,
                      security: { ...setDraft.security, archiveEncryption: e.target.checked },
                    })
                  }
                  className="h-4 w-4 accent-emerald-500 cursor-pointer"
                />
              </div>

              <div className="flex items-center justify-between border-t border-[#343e4a] pt-4">
                <div>
                  <div className="font-semibold text-white">Remote Access Tool</div>
                  <div className="text-[11px] text-[#8f9eae]">
                    Available to Administrators and Power Users for remote maintenance.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={setDraft.security.remoteAccessTool}
                  onChange={(e) =>
                    setSetDraft({
                      ...setDraft,
                      security: { ...setDraft.security, remoteAccessTool: e.target.checked },
                    })
                  }
                  className="h-4 w-4 accent-emerald-500 cursor-pointer"
                />
              </div>
            </div>
          )}

          {/* TIME SYNC TAB (Nx Witness 6.1 live digital + analog clock) */}
          {tab === 'timesync' && (() => {
            const secs = nowTick.getSeconds();
            const mins = nowTick.getMinutes() + secs / 60;
            const hrs = (nowTick.getHours() % 12) + mins / 60;
            const offsetMin = -nowTick.getTimezoneOffset();
            const sign = offsetMin >= 0 ? '+' : '-';
            const offH = String(Math.floor(Math.abs(offsetMin) / 60)).padStart(2, '0');
            const offM = String(Math.abs(offsetMin) % 60).padStart(2, '0');
            return (
              <div className="flex flex-col gap-6 max-w-[680px]">
                <label className="inline-flex w-fit items-center gap-3 border border-[#3a4554] bg-[#1a2028] px-3 py-2 cursor-pointer">
                  <span className="text-[#e6edf3]">Sync Time with the Internet</span>
                  <input
                    type="checkbox"
                    checked={setDraft.syncTimeWithInternet}
                    onChange={(e) =>
                      setSetDraft({ ...setDraft, syncTimeWithInternet: e.target.checked })
                    }
                    className="h-4 w-4 accent-emerald-500"
                  />
                </label>

                <div>
                  <div className="text-[11px] text-[#8f9eae] mb-1">VMS Time</div>
                  <div className="flex flex-wrap items-baseline gap-4">
                    <span className="text-[40px] font-light tracking-tight text-white tabular-nums">
                      {nowTick.toLocaleTimeString()}
                    </span>
                    <div className="text-[13px] text-[#aebbc9]">
                      <div>{nowTick.toLocaleDateString()}</div>
                      <div className="text-[#8f9eae]">UTC{sign}{offH}:{offM}</div>
                    </div>
                  </div>
                  <div className="mt-2 inline-block border border-[#3a4554] bg-[#181e26] px-2.5 py-1 text-[11px] text-[#c5d0dc]">
                    {setDraft.syncTimeWithInternet
                      ? 'Synchronized with the Internet (NTP)'
                      : 'Local PC System Clock'}
                  </div>
                </div>

                <div className="flex items-center justify-center border border-[#343e4a] bg-[#161c23] py-10">
                  <svg viewBox="0 0 100 100" className="h-24 w-24 text-[#8fa0b5]">
                    <circle cx="50" cy="50" r="44" fill="none" stroke="currentColor" strokeWidth="2.5" />
                    <line
                      x1="50"
                      y1="50"
                      x2={50 + 22 * Math.sin((hrs * Math.PI) / 6)}
                      y2={50 - 22 * Math.cos((hrs * Math.PI) / 6)}
                      stroke="#e6edf3"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                    />
                    <line
                      x1="50"
                      y1="50"
                      x2={50 + 32 * Math.sin((mins * Math.PI) / 30)}
                      y2={50 - 32 * Math.cos((mins * Math.PI) / 30)}
                      stroke="#42b3ec"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                    <line
                      x1="50"
                      y1="50"
                      x2={50 + 36 * Math.sin((secs * Math.PI) / 30)}
                      y2={50 - 36 * Math.cos((secs * Math.PI) / 30)}
                      stroke="#ef4444"
                      strokeWidth="1.2"
                      strokeLinecap="round"
                    />
                    <circle cx="50" cy="50" r="2.8" fill="#e6edf3" />
                  </svg>
                  <div className="ml-4 text-[11px] text-[#8f9eae] flex items-center gap-1.5">
                    <Clock size={13} />
                    Synchronizes timestamps across servers and cameras.
                  </div>
                </div>
              </div>
            );
          })()}

          {/* ROUTING TAB (Nx Witness 6.1) */}
          {tab === 'routing' && (
            <div className="grid h-full grid-cols-1 sm:grid-cols-[220px_1fr] gap-4">
              <div className="border-r border-[#343e4a] pr-3 space-y-1">
                <div className="px-2 pb-1 text-[11px] font-medium text-[#9aa7b5]">Server</div>
                {servers.map((srv) => (
                  <button
                    key={srv.id}
                    onClick={() => setRoutingServerId(srv.id)}
                    className={`flex w-full items-center gap-2 px-2.5 py-2 text-left text-[12px] cursor-pointer ${
                      routingServerId === srv.id
                        ? 'bg-[#1a394e] text-white'
                        : 'text-[#c5d0dc] hover:bg-[#2a333f]'
                    }`}
                  >
                    <Server size={13} className="text-[#42b3ec]" />
                    <span className="truncate">{srv.name}</span>
                  </button>
                ))}
              </div>
              <div className="space-y-3">
                <div className="text-[11px] font-medium text-[#9aa7b5]">Address Endpoints</div>
                <div className="divide-y divide-[#2a333f] border border-[#343e4a] bg-[#1a2028]">
                  {routingList
                    .filter((r) => r.serverId === routingServerId)
                    .map((r) => (
                      <div key={r.id} className="flex items-center justify-between px-3 py-2.5">
                        <span className="font-mono-tech text-[12px] text-[#e6edf3]">{r.url}</span>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={r.enabled}
                            onChange={() =>
                              setRoutingList((prev) =>
                                prev.map((x) => (x.id === r.id ? { ...x, enabled: !x.enabled } : x))
                              )
                            }
                            className="h-4 w-4 accent-emerald-500"
                          />
                        </label>
                      </div>
                    ))}
                </div>
                <div className="flex gap-2">
                  <input
                    value={newRouteUrl}
                    onChange={(e) => setNewRouteUrl(e.target.value)}
                    placeholder="https://192.168.1.50:7001"
                    className="h-8 flex-1 max-w-[320px] bg-[#181e26] border border-[#3a4554] px-2.5 font-mono-tech text-[11px] text-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newRouteUrl.trim()) return;
                      setRoutingList((prev) => [
                        ...prev,
                        {
                          id: `rt-${Date.now()}`,
                          serverId: routingServerId,
                          url: newRouteUrl.trim(),
                          enabled: true,
                        },
                      ]);
                      setNewRouteUrl('');
                      onNotify('Added routing address.');
                    }}
                    className="h-8 border border-[#3a4554] bg-[#2a333f] px-3.5 text-white hover:border-[#2ea8e6] cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ADVANCED TAB: Backup & Restore + Logs Management (Nx Witness 6.1) */}
          {tab === 'advanced' && (
            <div className="grid h-full grid-cols-1 sm:grid-cols-[200px_1fr] gap-4">
              <div className="border-r border-[#343e4a] pr-2 space-y-1">
                <button
                  onClick={() => setAdvSubTab('backup')}
                  className={`flex w-full px-3 py-2 text-left text-[12px] cursor-pointer ${
                    advSubTab === 'backup'
                      ? 'bg-[#1a394e] text-white font-medium'
                      : 'text-[#c5d0dc] hover:bg-[#2a333f]'
                  }`}
                >
                  Backup and Restore
                </button>
                <button
                  onClick={() => setAdvSubTab('logs')}
                  className={`flex w-full px-3 py-2 text-left text-[12px] cursor-pointer ${
                    advSubTab === 'logs'
                      ? 'bg-[#1a394e] text-white font-medium'
                      : 'text-[#c5d0dc] hover:bg-[#2a333f]'
                  }`}
                >
                  Logs Management
                </button>
              </div>

              {advSubTab === 'backup' ? (
                <div className="space-y-4">
                  <p className="text-[12px] text-[#9aa7b5]">
                    Create a backup of Site management data (cameras, layouts, users, rules, settings), or restore from an existing backup file.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={onCreateBackup}
                      className="flex h-8 items-center gap-1.5 border border-[#3a4554] bg-[#2a333f] px-3.5 text-white hover:border-[#2ea8e6] cursor-pointer"
                    >
                      <Download size={13} />
                      Create Backup...
                    </button>
                    <button
                      type="button"
                      onClick={() => restoreInputRef.current?.click()}
                      className="flex h-8 items-center gap-1.5 border border-[#3a4554] bg-[#2a333f] px-3.5 text-white hover:border-[#2ea8e6] cursor-pointer"
                    >
                      <Upload size={13} />
                      Restore from Backup...
                    </button>
                    <input
                      ref={restoreInputRef}
                      type="file"
                      accept="application/json"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (f) onRestoreBackup(f);
                      }}
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setLogUnits(seedLogUnits);
                          onNotify('Reset all log levels to Info.');
                        }}
                        className="flex h-8 items-center gap-1.5 border border-[#3a4554] bg-[#2a333f] px-2.5 text-[11px] text-white cursor-pointer"
                      >
                        <RefreshCw size={12} />
                        Reset to Default
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const blob = new Blob(
                            [JSON.stringify({ generatedAt: new Date().toISOString(), units: logUnits }, null, 2)],
                            { type: 'application/json' }
                          );
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = `mediascope-logs-report-${new Date().toISOString().slice(0, 10)}.json`;
                          a.click();
                          URL.revokeObjectURL(url);
                          onNotify('Downloaded full diagnostic log report.');
                        }}
                        className="flex h-8 items-center gap-1.5 border border-[#3a4554] bg-[#2a333f] px-2.5 text-[11px] text-white cursor-pointer"
                      >
                        <Download size={12} />
                        Download Full Report
                      </button>
                    </div>
                    <input
                      value={logSearch}
                      onChange={(e) => setLogSearch(e.target.value)}
                      placeholder="Search units..."
                      className="h-8 w-44 bg-[#181e26] border border-[#3a4554] px-2 text-[11px] text-white"
                    />
                  </div>
                  <div className="border border-[#343e4a] bg-[#1a2028]">
                    <table className="w-full text-left border-collapse text-[12px]">
                      <thead>
                        <tr className="border-b border-[#343e4a] bg-[#222933] text-[#9aa7b5]">
                          <th className="py-2 px-3">Unit</th>
                          <th className="py-2 px-3 w-36">Current Level</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#2a333f]">
                        {logUnits
                          .filter((u) => u.name.toLowerCase().includes(logSearch.toLowerCase()))
                          .map((u) => (
                            <tr key={u.id}>
                              <td className="py-2 px-3 text-white">
                                {u.name}{' '}
                                {u.address && (
                                  <span className="font-mono-tech text-[11px] text-[#8f9eae]">
                                    {u.address}
                                  </span>
                                )}
                              </td>
                              <td className="py-2 px-3">
                                <select
                                  value={u.level}
                                  onChange={(e) =>
                                    setLogUnits((prev) =>
                                      prev.map((x) =>
                                        x.id === u.id
                                          ? { ...x, level: e.target.value as LogUnit['level'] }
                                          : x
                                      )
                                    )
                                  }
                                  className="h-7 w-full bg-[#181e26] border border-[#3a4554] px-2 text-[11px] text-white"
                                >
                                  <option value="Info">Info</option>
                                  <option value="Debug">Debug</option>
                                  <option value="Warning">Warning</option>
                                  <option value="Error">Error</option>
                                </select>
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* DISCOVERY & FIRST-TIME IP ASSIGNMENT TAB */}
          {tab === 'discovery' && (
            <div className="space-y-5">
              {/* Scan Network */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-[13px] font-semibold text-white">
                      Scan Network for Online Cameras, Encoders, NVRs &amp; DVRs
                    </h3>
                    <p className="text-[11px] text-[#8f9eae]">
                      Discovers Bosch, Hikvision, Dahua, Axis, Hanwha, Uniview, i-PRO, ONVIF devices, and RTSP encoders via your local bridge.
                    </p>
                  </div>
                  <button
                    onClick={onOpenAddCamera}
                    className="flex h-8 items-center gap-1.5 border border-[#3a4554] bg-[#2a333f] px-3 text-[11px] text-white hover:border-[#2ea8e6] cursor-pointer"
                  >
                    <Plus size={13} />
                    Add Manually
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={subnet}
                    onChange={(e) => setSubnet(e.target.value)}
                    placeholder="192.168.1.0/24"
                    className="h-8 w-48 bg-[#181e26] border border-[#3a4554] px-2.5 font-mono-tech text-[11px] text-white"
                  />
                  <button
                    onClick={handleScan}
                    disabled={scanning}
                    className="flex h-8 items-center gap-1.5 bg-[#2ea8e6] px-4 text-[12px] font-semibold text-white hover:bg-[#3cb7f5] disabled:opacity-60 cursor-pointer"
                  >
                    {scanning ? <Loader2 size={13} className="animate-spin" /> : <Radar size={13} />}
                    {scanning ? 'Scanning LAN...' : 'Scan All Devices'}
                  </button>
                </div>

                {scanMsg && (
                  <div className="border border-[#343e4a] bg-[#181e26] px-3 py-2 text-[11px] text-[#c5d0dc]">
                    {scanMsg}
                  </div>
                )}

                {discovered.length > 0 && (
                  <div className="border border-[#343e4a] bg-[#181e26] divide-y divide-[#2a333f]">
                    {discovered.map((d, idx) => (
                      <div key={idx} className="flex items-center justify-between px-3 py-2">
                        <div>
                          <div className="font-medium text-white">
                            {d.name || d.address}{' '}
                            <span className="text-[10px] text-[#42b3ec]">{d.brand || 'ONVIF'}</span>
                          </div>
                          <div className="font-mono-tech text-[10px] text-[#8f9eae]">
                            {d.address}:{d.port || 554} · {d.deviceType || 'IP Camera'}
                          </div>
                        </div>
                        <div className="flex gap-1.5">
                          <button
                            onClick={() => setIpTarget(d.address || '')}
                            className="h-7 border border-[#3a4554] bg-[#2a333f] px-2.5 text-[11px] text-white cursor-pointer"
                          >
                            Assign IP
                          </button>
                          <button
                            onClick={() => {
                              const srv = servers[0];
                              onAddCamera({
                                name: d.name || `Device ${d.address}`,
                                group: 'Building A',
                                serverId: srv.id,
                                serverName: srv.name,
                                deviceType: (d.deviceType as DeviceType) || 'IP Camera',
                                online: true,
                                recording: true,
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
                            className="h-7 bg-[#2ea8e6] px-2.5 text-[11px] font-semibold text-white cursor-pointer"
                          >
                            Add to VMS
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* First-Time Static IP Assignment Form */}
              <form
                onSubmit={handleAssignIp}
                className="border-t border-[#343e4a] pt-4 space-y-3"
              >
                <h3 className="text-[13px] font-semibold text-white">
                  First-Time Device IP Assignment (Cameras / Encoders / NVR)
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="mb-1 block text-[#9aa7b5]">Current IP / MAC</label>
                    <input
                      required
                      value={ipTarget}
                      onChange={(e) => setIpTarget(e.target.value)}
                      placeholder="192.168.1.64 or DHCP"
                      className="h-8 w-full bg-[#181e26] border border-[#3a4554] px-2 font-mono-tech text-[11px] text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[#9aa7b5]">New Static IP *</label>
                    <input
                      required
                      value={newIp}
                      onChange={(e) => setNewIp(e.target.value)}
                      className="h-8 w-full bg-[#181e26] border border-[#3a4554] px-2 font-mono-tech text-[11px] text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[#9aa7b5]">Subnet Mask</label>
                    <input
                      value={subnetMask}
                      onChange={(e) => setSubnetMask(e.target.value)}
                      className="h-8 w-full bg-[#181e26] border border-[#3a4554] px-2 font-mono-tech text-[11px] text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[#9aa7b5]">Gateway</label>
                    <input
                      value={gateway}
                      onChange={(e) => setGateway(e.target.value)}
                      className="h-8 w-full bg-[#181e26] border border-[#3a4554] px-2 font-mono-tech text-[11px] text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[#9aa7b5]">Brand</label>
                    <select
                      value={ipBrand}
                      onChange={(e) => setIpBrand(e.target.value as CameraBrand)}
                      className="h-8 w-full bg-[#181e26] border border-[#3a4554] px-2 text-white"
                    >
                      {ALL_CAMERA_BRANDS.map((b) => (
                        <option key={b} value={b}>{b}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[#9aa7b5]">Port</label>
                    <input
                      type="number"
                      value={ipPort}
                      onChange={(e) => setIpPort(Number(e.target.value))}
                      className="h-8 w-full bg-[#181e26] border border-[#3a4554] px-2 font-mono-tech text-[11px] text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[#9aa7b5]">Username</label>
                    <input
                      value={ipUser}
                      onChange={(e) => setIpUser(e.target.value)}
                      className="h-8 w-full bg-[#181e26] border border-[#3a4554] px-2 text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[#9aa7b5]">Password</label>
                    <input
                      type="password"
                      value={ipPass}
                      onChange={(e) => setIpPass(e.target.value)}
                      placeholder="Set / current"
                      className="h-8 w-full bg-[#181e26] border border-[#3a4554] px-2 text-white"
                    />
                  </div>
                </div>

                {ipStatus && (
                  <div
                    className={`flex items-center gap-2 border p-2 text-[11px] ${
                      ipStatus.ok
                        ? 'border-emerald-600/60 bg-emerald-500/10 text-emerald-300'
                        : 'border-amber-600/60 bg-amber-500/10 text-amber-300'
                    }`}
                  >
                    {ipStatus.ok ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
                    <span>{ipStatus.msg}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={assigningIp}
                  className="flex h-8 items-center gap-1.5 bg-[#2a333f] border border-[#3a4554] px-3.5 text-white hover:border-[#2ea8e6] cursor-pointer"
                >
                  {assigningIp && <Loader2 size={12} className="animate-spin" />}
                  Assign Static IP
                </button>
              </form>
            </div>
          )}

          {/* SERVERS, NVR, DVR & HEALTH MONITORING TAB */}
          {tab === 'servers' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-[13px] font-semibold text-white">
                  Server, NVR, DVR &amp; Encoder Health
                </h3>
                <button
                  onClick={handleRefreshHealth}
                  disabled={refreshingHealth}
                  className="flex h-8 items-center gap-1.5 border border-[#3a4554] bg-[#2a333f] px-3 text-[11px] text-white hover:border-[#2ea8e6] cursor-pointer"
                >
                  <RefreshCw size={12} className={refreshingHealth ? 'animate-spin' : ''} />
                  Refresh Health
                </button>
              </div>

              {healthMsg && (
                <div className="border border-[#343e4a] bg-[#181e26] px-3 py-2 text-[11px] text-[#aebbc9]">
                  {healthMsg}
                </div>
              )}

              <div className="overflow-x-auto border border-[#343e4a] bg-[#1a2028]">
                <table className="w-full text-left border-collapse text-[12px]">
                  <thead>
                    <tr className="border-b border-[#343e4a] bg-[#222933] text-[#9aa7b5]">
                      <th className="py-2 px-3">Server / Recorder</th>
                      <th className="py-2 px-3">Type / Brand</th>
                      <th className="py-2 px-3">Address</th>
                      <th className="py-2 px-3">Channels</th>
                      <th className="py-2 px-3">CPU / RAM</th>
                      <th className="py-2 px-3">Status</th>
                      <th className="py-2 px-3 text-right">Del</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2a333f]">
                    {servers.map((srv) => {
                      const assigned = cameras.filter((c) => c.serverId === srv.id);
                      const onlineCams = assigned.filter((c) => c.online).length;
                      const tel = healthTelemetry[srv.id];
                      const isOnline = tel?.online ?? srv.online;
                      return (
                        <tr key={srv.id} className="hover:bg-[#232b36]">
                          <td className="py-2 px-3 font-medium text-white">{srv.name}</td>
                          <td className="py-2 px-3 text-[#b5c2d1]">
                            {srv.type} · {srv.brand}
                          </td>
                          <td className="py-2 px-3 font-mono-tech text-[11px] text-[#9aa7b5]">
                            {srv.host}:{srv.port}
                          </td>
                          <td className="py-2 px-3 font-mono-tech text-[11px]">
                            {onlineCams}/{assigned.length} on (max {srv.maxChannels})
                          </td>
                          <td className="py-2 px-3 font-mono-tech text-[11px] text-[#9aa7b5]">
                            {tel?.cpuPct !== undefined ? `${tel.cpuPct}% / ${tel.ramPct ?? '--'}%` : '-- / --'}
                          </td>
                          <td className="py-2 px-3">
                            <span
                              className={`text-[11px] font-medium ${
                                isOnline ? 'text-emerald-400' : 'text-red-400'
                              }`}
                            >
                              {isOnline ? 'Online' : 'Offline'}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-right">
                            {servers.length > 1 && (
                              <button
                                onClick={() => onDeleteServer(srv.id)}
                                className="text-[#7c8a9a] hover:text-red-400 cursor-pointer"
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Quick camera settings shortcut list */}
              <div className="space-y-2">
                <div className="text-[12px] font-semibold text-[#c5d0dc]">
                  Open Nx Camera Settings Dialog
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {cameras.map((cam) => (
                    <button
                      key={cam.id}
                      onClick={() => onOpenCameraSettings(cam.id)}
                      className="h-7 border border-[#3a4554] bg-[#181e26] px-2.5 text-[11px] text-[#d6dde6] hover:border-[#2ea8e6] cursor-pointer"
                    >
                      {cam.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Add new server / NVR / DVR / Encoder */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!srvName.trim()) return;
                  onAddServer({
                    name: srvName.trim(),
                    type: srvType,
                    brand: srvBrand,
                    host: srvHost.trim() || '192.168.1.200',
                    port: srvPort,
                    maxChannels: srvChannels,
                    online: true,
                    recordingEnabled: true,
                  });
                  setSrvName('');
                }}
                className="border-t border-[#343e4a] pt-4 space-y-3"
              >
                <div className="text-[12px] font-semibold text-white">
                  Add Server / NVR / DVR / Encoder
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <input
                    required
                    value={srvName}
                    onChange={(e) => setSrvName(e.target.value)}
                    placeholder="Device name"
                    className="h-8 bg-[#181e26] border border-[#3a4554] px-2 text-white"
                  />
                  <select
                    value={srvType}
                    onChange={(e) => setSrvType(e.target.value as VmsServer['type'])}
                    className="h-8 bg-[#181e26] border border-[#3a4554] px-2 text-white"
                  >
                    <option value="MediaScope Server">MediaScope Server</option>
                    <option value="NVR">NVR</option>
                    <option value="DVR">DVR</option>
                    <option value="Encoder">Video Encoder</option>
                    <option value="ONVIF Bridge">ONVIF Bridge</option>
                  </select>
                  <select
                    value={srvBrand}
                    onChange={(e) => setSrvBrand(e.target.value as CameraBrand)}
                    className="h-8 bg-[#181e26] border border-[#3a4554] px-2 text-white"
                  >
                    {ALL_CAMERA_BRANDS.map((b) => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                  </select>
                  <input
                    value={srvHost}
                    onChange={(e) => setSrvHost(e.target.value)}
                    placeholder="IP / Host"
                    className="h-8 bg-[#181e26] border border-[#3a4554] px-2 font-mono-tech text-[11px] text-white"
                  />
                  <input
                    type="number"
                    value={srvPort}
                    onChange={(e) => setSrvPort(Number(e.target.value))}
                    className="h-8 bg-[#181e26] border border-[#3a4554] px-2 font-mono-tech text-[11px] text-white"
                  />
                  <input
                    type="number"
                    min={1}
                    max={256}
                    value={srvChannels}
                    onChange={(e) => setSrvChannels(Number(e.target.value))}
                    placeholder="Channels"
                    className="h-8 bg-[#181e26] border border-[#3a4554] px-2 font-mono-tech text-[11px] text-white"
                  />
                </div>
                <button
                  type="submit"
                  className="flex h-8 items-center gap-1.5 bg-[#2ea8e6] px-4 text-[12px] font-semibold text-white cursor-pointer"
                >
                  <Server size={13} />
                  Add Server / Recorder
                </button>
              </form>
            </div>
          )}

          {/* RECORDING TAB */}
          {tab === 'recording' && (
            <div className="space-y-4 max-w-[660px]">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1 block text-[#9aa7b5]">Recording stream mode</label>
                  <select
                    value={recDraft.defaultStream}
                    onChange={(e) =>
                      setRecDraft({
                        ...recDraft,
                        defaultStream: e.target.value as RecordingConfig['defaultStream'],
                      })
                    }
                    className="h-8 w-full bg-[#181e26] border border-[#3a4554] px-2 text-white"
                  >
                    <option value="dual">Dual Stream (Main + Second)</option>
                    <option value="main">Main Stream Only</option>
                    <option value="sub">Second (Sub) Stream Only</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[#9aa7b5]">Default mode</label>
                  <select
                    value={recDraft.mode}
                    onChange={(e) =>
                      setRecDraft({ ...recDraft, mode: e.target.value as RecordingMode })
                    }
                    className="h-8 w-full bg-[#181e26] border border-[#3a4554] px-2 text-white"
                  >
                    <option value="continuous">Continuous 24/7</option>
                    <option value="motion">Motion Only</option>
                    <option value="ai-events">AI Events</option>
                    <option value="scheduled">Scheduled</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[#9aa7b5]">Main stream resolution</label>
                  <select
                    value={recDraft.mainResolution}
                    onChange={(e) =>
                      setRecDraft({
                        ...recDraft,
                        mainResolution: e.target.value as ResolutionOption,
                      })
                    }
                    className="h-8 w-full bg-[#181e26] border border-[#3a4554] px-2 font-mono-tech text-[11px] text-white"
                  >
                    {RESOLUTIONS.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[#9aa7b5]">Second (sub) resolution</label>
                  <select
                    value={recDraft.subResolution}
                    onChange={(e) =>
                      setRecDraft({
                        ...recDraft,
                        subResolution: e.target.value as ResolutionOption,
                      })
                    }
                    className="h-8 w-full bg-[#181e26] border border-[#3a4554] px-2 font-mono-tech text-[11px] text-white"
                  >
                    {RESOLUTIONS.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[#9aa7b5]">Codec</label>
                  <select
                    value={recDraft.codec}
                    onChange={(e) =>
                      setRecDraft({ ...recDraft, codec: e.target.value as 'H.265' | 'H.264' })
                    }
                    className="h-8 w-full bg-[#181e26] border border-[#3a4554] px-2 text-white"
                  >
                    <option value="H.265">H.265 / HEVC</option>
                    <option value="H.264">H.264</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[#9aa7b5]">Retention (days)</label>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={recDraft.retentionDays}
                    onChange={(e) =>
                      setRecDraft({ ...recDraft, retentionDays: Number(e.target.value) })
                    }
                    className="h-8 w-full bg-[#181e26] border border-[#3a4554] px-2 font-mono-tech text-white"
                  />
                </div>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-[#d6dde6]">
                <input
                  type="checkbox"
                  checked={recDraft.autoOverwrite}
                  onChange={(e) =>
                    setRecDraft({ ...recDraft, autoOverwrite: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#2ea8e6]"
                />
                Auto-overwrite oldest footage when storage reaches 95%
              </label>
            </div>
          )}

          {/* STORAGE & ARCHIVE DISTRIBUTION TAB */}
          {tab === 'storage' && (
            <div className="space-y-4 max-w-[760px]">
              <div>
                <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-white">
                  <HardDrive size={14} className="text-[#42b3ec]" />
                  Archive Distribution &amp; Retention
                </h3>
                <p className="mt-1 text-[11px] text-[#9aa7b5]">
                  Each drive reserves 10% capacity that is never used for recording. When multiple drives share the same role (Main or Backup), new archive video is balanced in proportion to their available space.
                </p>
              </div>

              <div className="space-y-3">
                {seedStorageDrives.map((drive) => {
                  const srv = servers.find((s) => s.id === drive.serverId);
                  const reservedGb = Math.round(drive.totalGb * 0.1);
                  const availableGb = Math.max(0, drive.totalGb - reservedGb - drive.otherDataGb);
                  const freeGb = Math.max(0, availableGb - drive.archiveGb);
                  const otherPct = (drive.otherDataGb / drive.totalGb) * 100;
                  const archivePct = (drive.archiveGb / drive.totalGb) * 100;
                  const reservedPct = (reservedGb / drive.totalGb) * 100;

                  return (
                    <div
                      key={drive.id}
                      className="border border-[#343e4a] bg-[#1a2028] p-3 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-tech text-[12px] font-medium text-white">
                            {drive.path}
                          </span>
                          <span className="text-[11px] text-[#8f9eae]">
                            · {srv?.name ?? drive.serverId}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                              drive.role === 'main'
                                ? 'bg-[#1a394e] text-[#42b3ec] border border-[#2ea8e6]/50'
                                : 'bg-[#1f3326] text-emerald-300 border border-emerald-500/40'
                            }`}
                          >
                            {drive.role}
                          </span>
                        </div>
                        <div className="font-mono-tech text-[11px] text-[#c5d0dc]">
                          {drive.archiveGb} GB archive · {freeGb} GB free · {drive.totalGb} GB total
                        </div>
                      </div>

                      <div className="flex h-4 w-full overflow-hidden border border-[#2f3946] bg-[#12171d]">
                        <div
                          style={{ width: `${otherPct}%` }}
                          className="bg-[#5a6675]"
                          title={`Other data: ${drive.otherDataGb} GB`}
                        />
                        <div
                          style={{ width: `${archivePct}%` }}
                          className={drive.role === 'main' ? 'bg-[#2ea8e6]' : 'bg-emerald-500'}
                          title={`VMS Archive: ${drive.archiveGb} GB`}
                        />
                        <div className="flex-1 bg-transparent" title={`Free: ${freeGb} GB`} />
                        <div
                          style={{ width: `${reservedPct}%` }}
                          className="bg-amber-500/60"
                          title={`Reserved 10%: ${reservedGb} GB`}
                        />
                      </div>

                      <div className="flex flex-wrap gap-4 text-[10px] text-[#9aa7b5]">
                        <span className="flex items-center gap-1">
                          <span className="inline-block h-2 w-2 bg-[#5a6675]" />
                          Other data ({drive.otherDataGb} GB)
                        </span>
                        <span className="flex items-center gap-1">
                          <span
                            className={`inline-block h-2 w-2 ${
                              drive.role === 'main' ? 'bg-[#2ea8e6]' : 'bg-emerald-500'
                            }`}
                          />
                          Archive ({drive.archiveGb} GB)
                        </span>
                        <span className="flex items-center gap-1">
                          <span className="inline-block h-2 w-2 border border-[#4e5864] bg-[#12171d]" />
                          Free ({freeGb} GB)
                        </span>
                        <span className="flex items-center gap-1">
                          <span className="inline-block h-2 w-2 bg-amber-500/60" />
                          Reserved 10% ({reservedGb} GB)
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="border border-[#343e4a] bg-[#181e26] p-3 text-[11px] text-[#aebbc9]">
                <strong>Retention policy:</strong> Oldest footage is overwritten first when available space fills up, unless a camera sets a minimum retention lock or maximum age limit.
              </div>
            </div>
          )}

          {/* SERVICES STATUS TAB */}
          {tab === 'services' && (
            <div className="space-y-4 max-w-[660px]">
              <div>
                <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-white">
                  <Power size={14} className="text-[#42b3ec]" />
                  System Services Status
                </h3>
                <p className="mt-1 text-[11px] text-[#9aa7b5]">
                  Controls the active operating state for local recording and connected service quotas.
                </p>
              </div>

              <div className="flex items-center gap-3 border border-[#343e4a] bg-[#1a2028] p-3">
                <span className="w-32 text-[#c5d0dc]">Service State</span>
                <select
                  value={setDraft.serviceState}
                  onChange={(e) =>
                    setSetDraft({ ...setDraft, serviceState: e.target.value as ServiceState })
                  }
                  className="h-8 w-48 bg-[#181e26] border border-[#3a4554] px-2 text-white"
                >
                  <option value="Active">Active</option>
                  <option value="Suspended">Suspended</option>
                  <option value="Shutdown">Shutdown</option>
                </select>
                <span
                  className={`text-[11px] font-semibold ${
                    setDraft.serviceState === 'Active'
                      ? 'text-emerald-400'
                      : setDraft.serviceState === 'Suspended'
                      ? 'text-amber-400'
                      : 'text-red-400'
                  }`}
                >
                  {setDraft.serviceState}
                </span>
              </div>

              <div className="overflow-hidden border border-[#343e4a] bg-[#1a2028]">
                <table className="w-full text-left border-collapse text-[12px]">
                  <thead>
                    <tr className="border-b border-[#343e4a] bg-[#222933] text-[#9aa7b5]">
                      <th className="py-2 px-3">Service</th>
                      <th className="py-2 px-3">State</th>
                      <th className="py-2 px-3 text-right">Used</th>
                      <th className="py-2 px-3 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2a333f]">
                    <tr>
                      <td className="py-2 px-3 font-medium text-white">Local Recording</td>
                      <td className="py-2 px-3 text-[#c5d0dc]">{setDraft.serviceState}</td>
                      <td className="py-2 px-3 text-right font-mono-tech text-white">
                        {cameras.filter((c) => c.recording).length}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-tech text-[#9aa7b5]">
                        {cameras.length}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-medium text-white">Device Auto Discovery</td>
                      <td className="py-2 px-3 text-[#c5d0dc]">
                        {setDraft.autoDiscovery ? 'Enabled' : 'Disabled'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-tech text-white">
                        {servers.length}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-tech text-[#9aa7b5]">
                        —
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SECURITY & DATABASE TAB */}
          {tab === 'database' && (
            <div className="space-y-4 max-w-[660px]">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1 block text-[#9aa7b5]">Database Engine</label>
                  <select
                    value={dbDraft.dbEngine}
                    onChange={(e) =>
                      setDbDraft({ ...dbDraft, dbEngine: e.target.value as DbEngine })
                    }
                    className="h-8 w-full bg-[#181e26] border border-[#3a4554] px-2 text-white"
                  >
                    {DB_ENGINES.map((engine) => (
                      <option key={engine} value={engine}>{engine}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[#9aa7b5]">DB Host</label>
                  <input
                    value={dbDraft.dbHost}
                    onChange={(e) => setDbDraft({ ...dbDraft, dbHost: e.target.value })}
                    className="h-8 w-full bg-[#181e26] border border-[#3a4554] px-2 font-mono-tech text-[11px] text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[#9aa7b5]">Local REST API URL</label>
                  <input
                    value={dbDraft.apiBaseUrl}
                    onChange={(e) => setDbDraft({ ...dbDraft, apiBaseUrl: e.target.value })}
                    className="h-8 w-full bg-[#181e26] border border-[#3a4554] px-2 font-mono-tech text-[11px] text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[#9aa7b5]">go2rtc / MediaMTX Gateway</label>
                  <input
                    value={dbDraft.mediaGatewayUrl}
                    onChange={(e) =>
                      setDbDraft({ ...dbDraft, mediaGatewayUrl: e.target.value })
                    }
                    className="h-8 w-full bg-[#181e26] border border-[#3a4554] px-2 font-mono-tech text-[11px] text-white"
                  />
                </div>
              </div>

              {connMsg && (
                <div
                  className={`flex items-center gap-2 border p-2 text-[11px] ${
                    connMsg.ok
                      ? 'border-emerald-600/60 bg-emerald-500/10 text-emerald-300'
                      : 'border-amber-600/60 bg-amber-500/10 text-amber-300'
                  }`}
                >
                  {connMsg.ok ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
                  <span>{connMsg.msg}</span>
                </div>
              )}

              <div className="flex items-center gap-2">
                <button
                  onClick={handleTestDb}
                  disabled={testing}
                  className="flex h-8 items-center gap-1.5 border border-[#3a4554] bg-[#2a333f] px-3 text-white cursor-pointer"
                >
                  {testing && <Loader2 size={12} className="animate-spin" />}
                  Test connection
                </button>
                <button
                  onClick={handleSync}
                  disabled={syncing}
                  className="flex h-8 items-center gap-1.5 border border-[#3a4554] bg-[#2a333f] px-3 text-white cursor-pointer"
                >
                  {syncing ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
                  Sync cameras
                </button>
              </div>
            </div>
          )}
          </div>
        </div>

        {/* Classic Nx Witness Back / OK / Apply / Cancel Footer */}
        <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-t border-[#343e4a] bg-[#1e252e] px-4">
          <div>
            {tab !== 'general' && (
              <button
                type="button"
                onClick={() => setTab('general')}
                className="flex h-8 items-center gap-1.5 border border-[#3a4554] bg-[#2a333f] px-3 text-[12px] text-[#d6dde6] hover:bg-[#343f4e] hover:text-white cursor-pointer"
              >
                <ArrowLeft size={13} />
                Back to General
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => applyAll(true)}
              className="h-8 min-w-[82px] bg-[#2ea8e6] text-[12px] font-semibold text-white hover:bg-[#3cb7f5] cursor-pointer"
            >
              OK
            </button>
            <button
              type="button"
              onClick={() => applyAll(false)}
              className="h-8 min-w-[82px] border border-[#3a4554] bg-[#2a333f] text-[12px] text-[#d6dde6] hover:bg-[#343f4e] cursor-pointer"
            >
              Apply
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-8 min-w-[82px] border border-[#3a4554] bg-[#2a333f] text-[12px] text-[#d6dde6] hover:bg-[#343f4e] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>

        {/* Full 4-tab Nx Witness 6.1 "New User" Dialog */}
        {showNewUserDialog && (
          <UserEditorModal
            cameras={cameras}
            servers={servers}
            onSave={onAddUser}
            onClose={() => setShowNewUserDialog(false)}
          />
        )}
      </div>
    </div>
  );
}
