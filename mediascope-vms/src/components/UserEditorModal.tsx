import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bookmark,
  BookmarkPlus,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  Film,
  Globe,
  LayoutGrid,
  MousePointerClick,
  Plus,
  Search,
  Settings,
  Shield,
  Users,
  UserX,
  Volume2,
  X,
} from 'lucide-react';
import type {
  CameraItem,
  GlobalPermissions,
  ResourcePermKey,
  UserAccessType,
  UserAccount,
  UserRole,
  VmsServer,
} from '../types/vms';

interface UserEditorModalProps {
  cameras: CameraItem[];
  servers: VmsServer[];
  onSave: (user: Omit<UserAccount, 'id' | 'createdAt'>) => void;
  onClose: () => void;
}

type EditorTab = 'general' | 'groups' | 'resources' | 'global';

const BUILT_IN_GROUPS = [
  'Power Users',
  'Advanced Viewers',
  'Viewers',
  'Live Viewers',
  'Site Health Viewers',
];

const LANGUAGES = [
  'English (US)',
  'English (UK)',
  'French (FR)',
  'Spanish (ES)',
  'German (DE)',
  'Swahili (KE/TZ)',
  'Arabic (AR)',
  'Chinese (ZH)',
];

const PERM_COLUMNS: Array<{
  key: ResourcePermKey;
  label: string;
  Icon: React.ComponentType<{ size?: number; className?: string }>;
}> = [
  { key: 'viewLive', label: 'View Live', Icon: Eye },
  { key: 'playAudio', label: 'Play Audio', Icon: Volume2 },
  { key: 'viewArchive', label: 'View Archive', Icon: Film },
  { key: 'exportArchive', label: 'Export Archive', Icon: Download },
  { key: 'viewBookmarks', label: 'View Bookmarks', Icon: Bookmark },
  { key: 'manageBookmarks', label: 'Manage Bookmarks', Icon: BookmarkPlus },
  { key: 'userInput', label: 'User Input', Icon: MousePointerClick },
  { key: 'editSettings', label: 'Edit Settings', Icon: Settings },
];

function computeStrength(pass: string): { label: string; color: string } | null {
  if (!pass) return null;
  let score = 0;
  if (pass.length >= 6) score++;
  if (pass.length >= 10) score++;
  if (/[A-Z]/.test(pass) && /[a-z]/.test(pass)) score++;
  if (/\d/.test(pass)) score++;
  if (/[^A-Za-z0-9]/.test(pass)) score++;
  if (score <= 1) return { label: 'WEAK', color: 'bg-red-600 text-white' };
  if (score === 2) return { label: 'FAIR', color: 'bg-amber-600 text-white' };
  if (score <= 4) return { label: 'GOOD', color: 'bg-emerald-600 text-white' };
  return { label: 'STRONG', color: 'bg-emerald-500 text-[#051b10]' };
}

function inferRoleFromGroups(groups: string[]): UserRole {
  if (groups.includes('Power Users')) return 'admin';
  if (groups.includes('Advanced Viewers') || groups.includes('Viewers')) return 'operator';
  return 'viewer';
}

export function UserEditorModal({ cameras, servers, onSave, onClose }: UserEditorModalProps) {
  const [tab, setTab] = useState<EditorTab>('general');

  // General tab state
  const [enabled, setEnabled] = useState(true);
  const [login, setLogin] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [accessType, setAccessType] = useState<UserAccessType>('local');
  const [password, setPassword] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [allowDigest, setAllowDigest] = useState(false);
  const [language, setLanguage] = useState('English (US)');
  const [groupsDropdownOpen, setGroupsDropdownOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Groups tab state
  const [groupSearch, setGroupSearch] = useState('');
  const [customGroups, setCustomGroups] = useState<string[]>([]);
  const [addingCustomGroup, setAddingCustomGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [selectedGroups, setSelectedGroups] = useState<string[]>(['Viewers']);

  // Resources matrix state
  const [resSearch, setResSearch] = useState('');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    cameras: true,
    layouts: false,
    web: true,
    health: true,
    walls: false,
  });
  const [resourcePerms, setResourcePerms] = useState<Record<string, ResourcePermKey[]>>(() => {
    const initial: Record<string, ResourcePermKey[]> = {
      'group:cameras': ['viewLive', 'viewArchive'],
      'group:layouts': ['viewLive'],
      'web:home': [],
      'web:maps': ['viewLive'],
      'web:support': [],
      'group:walls': ['editSettings'],
    };
    return initial;
  });

  // Global permissions state
  const [globalPerms, setGlobalPerms] = useState<GlobalPermissions>({
    viewEventLog: false,
    generateEvents: false,
    manageUsers: false,
    manageDevices: false,
  });

  const strength = computeStrength(password);

  const toggleGroup = (name: string) => {
    setSelectedGroups((prev) =>
      prev.includes(name) ? prev.filter((g) => g !== name) : [...prev, name]
    );
  };

  const addCustomGroup = () => {
    const trimmed = newGroupName.trim();
    if (!trimmed) return;
    if (!BUILT_IN_GROUPS.includes(trimmed) && !customGroups.includes(trimmed)) {
      setCustomGroups((prev) => [...prev, trimmed]);
    }
    if (!selectedGroups.includes(trimmed)) {
      setSelectedGroups((prev) => [...prev, trimmed]);
    }
    setNewGroupName('');
    setAddingCustomGroup(false);
  };

  const toggleResourcePerm = (resId: string, key: ResourcePermKey) => {
    setResourcePerms((prev) => {
      const current = prev[resId] ?? [];
      const next = current.includes(key)
        ? current.filter((k) => k !== key)
        : [...current, key];
      return { ...prev, [resId]: next };
    });
  };

  const allGroups = useMemo(() => [...BUILT_IN_GROUPS, ...customGroups], [customGroups]);
  const filteredBuiltIn = BUILT_IN_GROUPS.filter((g) =>
    g.toLowerCase().includes(groupSearch.trim().toLowerCase())
  );
  const filteredCustom = customGroups.filter((g) =>
    g.toLowerCase().includes(groupSearch.trim().toLowerCase())
  );

  // Build resource rows matching Nx Witness 6.1 screenshot
  const resourceRows = useMemo(() => {
    const q = resSearch.trim().toLowerCase();
    const rows: Array<{
      id: string;
      label: string;
      depth: 0 | 1;
      isGroup?: boolean;
      groupKey?: string;
      Icon: React.ComponentType<{ size?: number; className?: string }>;
    }> = [];

    const match = (label: string) => !q || label.toLowerCase().includes(q);

    rows.push({ id: 'group:cameras', label: 'Cameras & Devices', depth: 0, isGroup: true, groupKey: 'cameras', Icon: Camera });
    if (expanded.cameras) {
      cameras.slice(0, 12).forEach((c) => {
        if (match(c.name)) {
          rows.push({ id: `cam:${c.id}`, label: c.name, depth: 1, Icon: Camera });
        }
      });
    }

    rows.push({ id: 'group:layouts', label: 'Layouts', depth: 0, isGroup: true, groupKey: 'layouts', Icon: LayoutGrid });

    rows.push({ id: 'group:web', label: 'Web Pages & Integrations', depth: 0, isGroup: true, groupKey: 'web', Icon: Globe });
    if (expanded.web) {
      if (match('Home Page')) rows.push({ id: 'web:home', label: 'Home Page', depth: 1, Icon: Globe });
      if (match('Maps')) rows.push({ id: 'web:maps', label: 'Maps', depth: 1, Icon: LayoutGrid });
      if (match('Support')) rows.push({ id: 'web:support', label: 'Support', depth: 1, Icon: Globe });
    }

    rows.push({ id: 'group:health', label: 'Health Monitors', depth: 0, isGroup: true, groupKey: 'health', Icon: Activity });
    if (expanded.health) {
      servers.forEach((s) => {
        if (match(s.name)) rows.push({ id: `srv:${s.id}`, label: s.name, depth: 1, Icon: Activity });
      });
    }

    rows.push({ id: 'group:walls', label: 'Video Walls', depth: 0, isGroup: true, groupKey: 'walls', Icon: LayoutGrid });

    return rows;
  }, [cameras, expanded, resSearch, servers]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!login.trim()) {
      setTab('general');
      setError('Login username is required.');
      return;
    }
    if (!password || password.length < 4) {
      setTab('general');
      setError('Password must be at least 4 characters.');
      return;
    }
    if (password !== confirmPass) {
      setTab('general');
      setError('Passwords do not match.');
      return;
    }
    onSave({
      username: login.trim(),
      displayName: fullName.trim() || login.trim(),
      email: email.trim(),
      password,
      role: inferRoleFromGroups(selectedGroups),
      accessType,
      enabled,
      allowDigestAuth: allowDigest,
      permissionGroups: selectedGroups,
      notificationLanguage: language,
      globalPermissions: globalPerms,
      resourcePermissions: resourcePerms,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-70 flex items-center justify-center bg-black/65 p-4"
      onClick={onClose}
    >
      <div
        className="flex h-[min(640px,92vh)] w-full max-w-[780px] flex-col border border-[#3a4554] bg-[#1e242c] text-[#dce4ee] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Title Bar with Official MediaScope Logo */}
        <div className="flex h-9 shrink-0 items-center justify-between bg-[#151a20] border-b border-[#2c3642] px-3 text-[12px] font-medium text-[#e4ecf4]">
          <div className="flex items-center gap-2">
            <img
              src="/assets/aistudio/MediaScope_VMS_Surveillance_Icon_deb84c61.png"
              alt="MediaScope VMS"
              className="h-4 w-4 rounded-sm object-cover"
            />
            <span>New User - MediaScope Client</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#8e9cae] hover:text-white cursor-pointer"
            aria-label="Close"
          >
            <X size={15} />
          </button>
        </div>

        {/* 4 Nx Witness 6.1 Tabs */}
        <div className="flex shrink-0 items-center gap-1 border-b border-[#2c3642] bg-[#1a2027] px-3 text-[12px]">
          {(
            [
              { id: 'general', label: 'General' },
              { id: 'groups', label: 'Groups' },
              { id: 'resources', label: 'Resources' },
              { id: 'global', label: 'Global Permissions' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`relative px-3.5 py-2.5 transition-colors cursor-pointer whitespace-nowrap ${
                tab === t.id
                  ? 'text-[#4ab3f4] font-medium'
                  : 'text-[#9aa7b5] hover:text-white'
              }`}
            >
              {t.label}
              {tab === t.id && (
                <span className="absolute inset-x-1 bottom-0 h-[2px] bg-[#2ea8e6]" />
              )}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          {/* Tab Content Body */}
          <div className="min-h-0 flex-1 overflow-y-auto vms-scroll p-5 text-[12px]">
            {/* TAB 1: GENERAL */}
            {tab === 'general' && (
              <div className="max-w-[520px] space-y-3.5">
                <div className="text-[15px] font-semibold text-white border-b border-[#2c3642] pb-2">
                  New User
                </div>

                {/* Enabled user toggle switch */}
                <div className="pl-[132px] pt-1">
                  <button
                    type="button"
                    onClick={() => setEnabled((v) => !v)}
                    className="flex items-center gap-2.5 cursor-pointer"
                  >
                    <span
                      className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                        enabled ? 'bg-[#40c057]' : 'bg-[#47525e]'
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                          enabled ? 'translate-x-[18px]' : 'translate-x-[3px]'
                        }`}
                      />
                    </span>
                    <span className={enabled ? 'text-[#51cf66] font-medium' : 'text-[#8e9cae]'}>
                      Enabled user
                    </span>
                  </button>
                </div>

                <div className="grid grid-cols-[120px_1fr] items-center gap-x-3 gap-y-2.5">
                  <label className="text-right text-[#9aa7b5]">Login</label>
                  <input
                    autoFocus
                    value={login}
                    onChange={(e) => {
                      setLogin(e.target.value);
                      setError(null);
                    }}
                    placeholder="user"
                    className="h-8 bg-[#12161c] border border-[#343f4d] px-2.5 text-white outline-none focus:border-[#2ea8e6]"
                  />

                  <label className="text-right text-[#9aa7b5]">Full Name</label>
                  <input
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Optional full name"
                    className="h-8 bg-[#12161c] border border-[#343f4d] px-2.5 text-white outline-none focus:border-[#2ea8e6]"
                  />

                  <label className="text-right text-[#9aa7b5]">Email</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="user@company.com"
                    className="h-8 bg-[#12161c] border border-[#343f4d] px-2.5 text-white outline-none focus:border-[#2ea8e6]"
                  />

                  <label className="text-right text-[#9aa7b5]">Access</label>
                  <select
                    value={accessType}
                    onChange={(e) => setAccessType(e.target.value as UserAccessType)}
                    className="h-8 bg-[#12161c] border border-[#343f4d] px-2.5 text-white outline-none focus:border-[#2ea8e6]"
                  >
                    <option value="local">Regular user with credentials</option>
                    <option value="cloud">Cloud user</option>
                    <option value="ldap">LDAP / Active Directory user</option>
                  </select>

                  <label className="text-right text-[#9aa7b5]">Password</label>
                  <div className="flex h-8 items-center bg-[#12161c] border border-[#343f4d] px-2 focus-within:border-[#2ea8e6]">
                    <input
                      type={showPass ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        setError(null);
                      }}
                      className="min-w-0 flex-1 bg-transparent text-white outline-none"
                    />
                    {strength && (
                      <span className={`mr-2 px-1.5 py-0.5 text-[9px] font-bold ${strength.color}`}>
                        {strength.label}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      className="text-[#8d9bab] hover:text-white cursor-pointer"
                    >
                      {showPass ? <EyeOff size={13} /> : <Eye size={13} />}
                    </button>
                  </div>

                  <label className="text-right text-[#9aa7b5]">Confirm Password</label>
                  <div className="flex h-8 items-center bg-[#12161c] border border-[#343f4d] px-2 focus-within:border-[#2ea8e6]">
                    <input
                      type={showConfirm ? 'text' : 'password'}
                      value={confirmPass}
                      onChange={(e) => {
                        setConfirmPass(e.target.value);
                        setError(null);
                      }}
                      className="min-w-0 flex-1 bg-transparent text-white outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((v) => !v)}
                      className="text-[#8d9bab] hover:text-white cursor-pointer"
                    >
                      {showConfirm ? <EyeOff size={13} /> : <Eye size={13} />}
                    </button>
                  </div>

                  <div />
                  <label className="flex items-center gap-2 text-[11px] text-[#cfd8e3] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowDigest}
                      onChange={(e) => setAllowDigest(e.target.checked)}
                      className="accent-[#2ea8e6]"
                    />
                    Allow insecure (digest) authentication
                  </label>

                  {/* Permission Groups Multi-Select Dropdown */}
                  <label className="text-right text-[#9aa7b5]">Permission Groups</label>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setGroupsDropdownOpen((v) => !v)}
                      className="flex h-8 w-full items-center justify-between bg-[#12161c] border border-[#343f4d] px-2.5 text-left text-white cursor-pointer hover:border-[#4b5b6e]"
                    >
                      <span className="truncate text-[#d5dee8]">
                        {selectedGroups.length > 0 ? selectedGroups.join(', ') : 'Select'}
                      </span>
                      <ChevronDown size={13} className="text-[#8e9cae] shrink-0" />
                    </button>
                    {groupsDropdownOpen && (
                      <div className="absolute inset-x-0 top-9 z-40 max-h-52 overflow-y-auto border border-[#3e4a59] bg-[#1a2028] shadow-xl py-1">
                        <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#6e7e91]">
                          Built-in
                        </div>
                        {allGroups.map((g) => (
                          <label
                            key={g}
                            className="flex items-center justify-between px-3 py-1.5 hover:bg-[#252e3a] cursor-pointer text-[12px]"
                          >
                            <span className="flex items-center gap-2 text-[#dce4ee]">
                              <Users size={12} className="text-[#8d9bab]" />
                              {g}
                            </span>
                            <input
                              type="checkbox"
                              checked={selectedGroups.includes(g)}
                              onChange={() => toggleGroup(g)}
                              className="accent-[#2ea8e6]"
                            />
                          </label>
                        ))}
                      </div>
                    )}
                  </div>

                  <label className="text-right text-[#9aa7b5]">Notification Language</label>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="h-8 bg-[#12161c] border border-[#343f4d] px-2.5 text-white outline-none focus:border-[#2ea8e6]"
                  >
                    {LANGUAGES.map((lang) => (
                      <option key={lang} value={lang}>
                        {lang}
                      </option>
                    ))}
                  </select>
                </div>

                {error && (
                  <div className="border border-red-500/40 bg-red-500/10 px-3 py-2 text-[11px] text-red-400">
                    {error}
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: GROUPS (2-Column Built-in + Custom Creator) */}
            {tab === 'groups' && (
              <div className="grid h-full min-h-[340px] grid-cols-1 md:grid-cols-[260px_1fr] gap-4">
                <div className="flex flex-col border-r border-[#2c3642] pr-4 space-y-3">
                  <div className="flex h-8 items-center gap-2 bg-[#12161c] border border-[#343f4d] px-2">
                    <Search size={13} className="text-[#7e8e9f]" />
                    <input
                      value={groupSearch}
                      onChange={(e) => setGroupSearch(e.target.value)}
                      placeholder="Search"
                      className="flex-1 bg-transparent text-[12px] text-white outline-none"
                    />
                  </div>

                  <div>
                    <div className="mb-1.5 text-[11px] font-semibold text-[#d5dee8] border-b border-[#2c3642] pb-1">
                      Built-in
                    </div>
                    <div className="space-y-1">
                      {filteredBuiltIn.map((g) => (
                        <label
                          key={g}
                          className="flex items-center gap-2 py-1 px-1.5 hover:bg-[#252e3a] cursor-pointer text-[#d5dee8]"
                        >
                          <input
                            type="checkbox"
                            checked={selectedGroups.includes(g)}
                            onChange={() => toggleGroup(g)}
                            className="accent-[#2ea8e6]"
                          />
                          <Users size={13} className="text-[#8e9cae]" />
                          <span>{g}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between border-b border-[#2c3642] pb-1">
                      <span className="text-[11px] font-semibold text-[#d5dee8]">Custom</span>
                      <button
                        type="button"
                        onClick={() => setAddingCustomGroup((v) => !v)}
                        className="flex items-center gap-1 text-[11px] text-[#53b8f2] hover:underline cursor-pointer"
                      >
                        <Plus size={12} /> Add Group
                      </button>
                    </div>
                    {addingCustomGroup && (
                      <div className="mb-2 flex gap-1.5">
                        <input
                          value={newGroupName}
                          onChange={(e) => setNewGroupName(e.target.value)}
                          placeholder="Group name"
                          className="h-7 min-w-0 flex-1 bg-[#12161c] border border-[#343f4d] px-2 text-[11px] text-white outline-none focus:border-[#2ea8e6]"
                        />
                        <button
                          type="button"
                          onClick={addCustomGroup}
                          className="h-7 bg-[#2ea8e6] px-2.5 text-[11px] font-medium text-[#051018] cursor-pointer"
                        >
                          Add
                        </button>
                      </div>
                    )}
                    {filteredCustom.length === 0 ? (
                      <div className="py-2 text-[11px] text-[#707f91]">No custom groups yet</div>
                    ) : (
                      <div className="space-y-1">
                        {filteredCustom.map((g) => (
                          <label
                            key={g}
                            className="flex items-center gap-2 py-1 px-1.5 hover:bg-[#252e3a] cursor-pointer text-[#d5dee8]"
                          >
                            <input
                              type="checkbox"
                              checked={selectedGroups.includes(g)}
                              onChange={() => toggleGroup(g)}
                              className="accent-[#2ea8e6]"
                            />
                            <Shield size={13} className="text-[#4ab3f4]" />
                            <span>{g}</span>
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-col">
                  {selectedGroups.length === 0 ? (
                    <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center text-[#7f8f9f]">
                      <UserX size={36} className="text-[#4c5b6d]" />
                      <div className="text-[13px] font-medium text-[#b5c2d1]">No groups</div>
                      <div className="text-[11px]">Use controls on the left to add to a group</div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="text-[11px] font-semibold text-[#9aa7b5] mb-2">
                        Assigned Permission Groups ({selectedGroups.length})
                      </div>
                      {selectedGroups.map((g) => (
                        <div
                          key={g}
                          className="flex items-center justify-between border border-[#303b48] bg-[#161c23] px-3 py-2"
                        >
                          <div className="flex items-center gap-2">
                            <Users size={14} className="text-[#4ab3f4]" />
                            <span className="text-white font-medium">{g}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleGroup(g)}
                            className="text-[#8e9cae] hover:text-red-400 cursor-pointer"
                            title="Remove from group"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 3: RESOURCES (Full 8-Column Nx Witness Permission Matrix) */}
            {tab === 'resources' && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2 pb-1">
                  <div className="flex h-8 w-[240px] items-center gap-2 bg-[#12161c] border border-[#343f4d] px-2">
                    <Search size={13} className="text-[#7e8e9f]" />
                    <input
                      value={resSearch}
                      onChange={(e) => setResSearch(e.target.value)}
                      placeholder="Search resources"
                      className="flex-1 bg-transparent text-[12px] text-white outline-none"
                    />
                  </div>
                </div>

                <div className="overflow-x-auto border border-[#303b48] bg-[#151a20]">
                  <table className="w-full min-w-[680px] border-collapse text-[11px]">
                    <thead>
                      <tr className="border-b border-[#303b48] bg-[#1b222a] text-[#aebbc9]">
                        <th className="py-2 px-3 text-left font-medium w-[220px]">Resource</th>
                        {PERM_COLUMNS.map(({ key, label, Icon }) => (
                          <th key={key} className="py-2 px-1 text-center font-medium w-[58px]">
                            <div className="flex flex-col items-center gap-1">
                              <Icon size={13} className="text-[#c7d3e0]" />
                              <span className="text-[9px] leading-tight">{label}</span>
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#232b35]">
                      {resourceRows.map((row) => {
                        const rowPerms = resourcePerms[row.id] ?? [];
                        const RowIcon = row.Icon;
                        return (
                          <tr key={row.id} className="hover:bg-[#1e2630]">
                            <td className="py-1.5 px-2.5 text-[#dce4ee]">
                              <div
                                className="flex items-center gap-1.5"
                                style={{ paddingLeft: row.depth === 1 ? '18px' : '0px' }}
                              >
                                {row.isGroup && row.groupKey ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpanded((prev) => ({
                                        ...prev,
                                        [row.groupKey!]: !prev[row.groupKey!],
                                      }))
                                    }
                                    className="text-[#8e9cae] hover:text-white cursor-pointer"
                                  >
                                    {expanded[row.groupKey] ? (
                                      <ChevronDown size={13} />
                                    ) : (
                                      <ChevronRight size={13} />
                                    )}
                                  </button>
                                ) : (
                                  <span className="w-[13px]" />
                                )}
                                <RowIcon size={13} className="text-[#8e9cae] shrink-0" />
                                <span className={`truncate ${row.isGroup ? 'font-medium text-white' : ''}`}>
                                  {row.label}
                                </span>
                              </div>
                            </td>
                            {PERM_COLUMNS.map(({ key }) => {
                              const active = rowPerms.includes(key);
                              return (
                                <td key={key} className="p-0 text-center border-l border-[#232b35]">
                                  <button
                                    type="button"
                                    onClick={() => toggleResourcePerm(row.id, key)}
                                    className={`flex h-7 w-full items-center justify-center transition-colors cursor-pointer ${
                                      active
                                        ? 'text-[#42b3ec] bg-[#2ea8e6]/12 hover:bg-[#2ea8e6]/22'
                                        : 'text-transparent hover:bg-[#252e3a] hover:text-[#4e5d6e]'
                                    }`}
                                    aria-label={`Toggle ${key} for ${row.label}`}
                                  >
                                    <Check size={13} />
                                  </button>
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <p className="text-[10px] text-[#7f8e9f] pt-1">
                  Click any matrix cell to grant or revoke individual camera, layout, integration, or server permissions.
                </p>
              </div>
            )}

            {/* TAB 4: GLOBAL PERMISSIONS */}
            {tab === 'global' && (
              <div className="space-y-3 max-w-[460px]">
                <p className="text-[12px] text-[#b5c2d1] mb-3">
                  At the site level, the user has permissions to:
                </p>
                {(
                  [
                    { key: 'viewEventLog', label: 'View event log' },
                    { key: 'generateEvents', label: 'Generate events' },
                    { key: 'manageUsers', label: 'Manage users & permission groups' },
                    { key: 'manageDevices', label: 'Manage cameras, NVRs & servers' },
                  ] as const
                ).map((item) => (
                  <label
                    key={item.key}
                    className="flex items-center gap-2.5 text-[12px] text-[#dce4ee] cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={globalPerms[item.key]}
                      onChange={(e) =>
                        setGlobalPerms((prev) => ({ ...prev, [item.key]: e.target.checked }))
                      }
                      className="h-3.5 w-3.5 accent-[#2ea8e6]"
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* Amber Digest Auth Warning Banner (exact match to Nx Witness screenshot) */}
          {tab === 'general' && allowDigest && (
            <div className="flex shrink-0 items-center gap-2.5 border-t border-amber-500/35 bg-[#29261b] px-4 py-2 text-[11px] text-amber-200">
              <AlertTriangle size={15} className="shrink-0 text-amber-400" />
              <span>
                Digest authentication is deprecated and should only be used when default Bearer Authentication cannot be used.
              </span>
            </div>
          )}

          {/* Footer Buttons */}
          <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[#2c3642] bg-[#171c22] px-4 py-2.5">
            <button
              type="submit"
              className="h-8 min-w-[88px] bg-[#4193e3] px-4 text-[12px] font-semibold text-white hover:bg-[#53a2ee] cursor-pointer"
            >
              Add User
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-8 min-w-[82px] border border-[#3a4554] bg-[#2a333f] px-4 text-[12px] text-[#d6dde6] hover:bg-[#354150] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
