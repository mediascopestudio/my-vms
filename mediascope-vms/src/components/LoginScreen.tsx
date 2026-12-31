import React, { useMemo, useState } from 'react';
import { Cloud, Lock, Server, X } from 'lucide-react';
import type { UserAccount } from '../types/vms';

interface LoginScreenProps {
  users: UserAccount[];
  serverName: string;
  onLogin: (user: UserAccount) => void;
}

const REMEMBER_KEY = 'mediascope-login-pref';
const SAVED_SERVERS_KEY = 'mediascope-saved-servers';
const LOGO_SRC = '/assets/aistudio/MediaScope_VMS_Surveillance_Icon_deb84c61.png';

function loadSavedPref(): { address: string; username: string; remember: boolean } {
  try {
    const raw = localStorage.getItem(REMEMBER_KEY);
    if (!raw) return { address: 'localhost', username: 'admin', remember: false };
    const parsed = JSON.parse(raw);
    return {
      address: typeof parsed.address === 'string' && parsed.address ? parsed.address : 'localhost',
      username: typeof parsed.username === 'string' && parsed.username ? parsed.username : 'admin',
      remember: Boolean(parsed.remember),
    };
  } catch {
    return { address: 'localhost', username: 'admin', remember: false };
  }
}

function loadSavedServers(): string[] {
  try {
    const raw = localStorage.getItem(SAVED_SERVERS_KEY);
    const custom: string[] = raw ? JSON.parse(raw) : [];
    const safeCustom = Array.isArray(custom) ? custom.filter((s) => typeof s === 'string' && s.trim()) : [];
    return Array.from(new Set(['localhost', '127.0.0.1:8080', ...safeCustom, '192.168.1.10:8080', 'cloud.local']));
  } catch {
    return ['localhost', '127.0.0.1:8080', '192.168.1.10:8080', 'cloud.local'];
  }
}

export function LoginScreen({ users, serverName, onLogin }: LoginScreenProps) {
  const savedPref = loadSavedPref();
  const savedServers = useMemo(() => loadSavedServers(), []);
  const [modalOpen, setModalOpen] = useState(true);
  const [address, setAddress] = useState(savedPref.address);
  const [username, setUsername] = useState(savedPref.username);
  const [password, setPassword] = useState('admin');
  const [rememberMe, setRememberMe] = useState(savedPref.remember);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const match = users.find(
      (u) =>
        u.username.toLowerCase() === username.trim().toLowerCase() &&
        u.password === password
    );
    if (!match) {
      setError('Invalid username or password.');
      return;
    }
    if (match.enabled === false) {
      setError('This user account has been disabled by an administrator.');
      return;
    }
    try {
      if (rememberMe) {
        localStorage.setItem(REMEMBER_KEY, JSON.stringify({ address, username: match.username, remember: true }));
      } else {
        localStorage.removeItem(REMEMBER_KEY);
      }
    } catch {
      // Ignore storage errors
    }
    setError(null);
    onLogin(match);
  };

  const openCard = (nextAddress?: string) => {
    if (nextAddress) setAddress(nextAddress);
    setError(null);
    setModalOpen(true);
  };

  return (
    <div className="relative flex h-screen w-screen flex-col items-center justify-center overflow-hidden bg-[#0a0c10] text-[#dce4ee] select-none">
      {/* Official MediaScope VMS App Icon / Logo */}
      <div className="mb-8 flex flex-col items-center gap-3">
        <img
          src={LOGO_SRC}
          alt="MediaScope VMS"
          className="h-24 w-24 rounded-2xl object-cover shadow-[0_12px_40px_rgba(0,0,0,0.65)]"
        />
        <div className="text-[13px] font-medium tracking-wide text-[#95a4b8]">
          MediaScope VMS · Windows Client
        </div>
      </div>

      {/* 3 Centered Site / Connection Tiles (Nx Witness 6.1 layout) */}
      <div className="grid w-full max-w-[740px] grid-cols-1 gap-3 px-6 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => openCard('cloud.local')}
          className="flex h-[108px] flex-col items-center justify-center gap-2 border border-[#232b35] bg-[#12161c] text-[#9fb0c3] hover:border-[#3b4a5d] hover:bg-[#171d26] hover:text-white transition-colors cursor-pointer"
        >
          <Cloud size={24} className="text-[#7890a8]" />
          <span className="text-[12px] font-medium">Site Cloud Sync</span>
        </button>

        <button
          type="button"
          onClick={() => openCard('localhost')}
          className="flex h-[108px] flex-col items-start justify-between border border-[#2f3b49] bg-[#1b222c] p-3.5 text-left hover:border-[#2ea8e6] transition-colors cursor-pointer"
        >
          <div>
            <div className="text-[13px] font-semibold text-white truncate">{serverName}</div>
            <div className="mt-0.5 text-[11px] text-[#8d9bab]">localhost</div>
          </div>
          <div className="flex w-full items-center justify-between text-[#6e7e91]">
            <Lock size={12} />
            <span className="text-[10px] text-[#53b8f2]">Click to sign in</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => openCard(savedServers.find((s) => s !== 'localhost' && s !== 'cloud.local') || '127.0.0.1:8080')}
          className="flex h-[108px] flex-col items-center justify-center gap-2 border border-[#232b35] bg-[#12161c] text-[#9fb0c3] hover:border-[#3b4a5d] hover:bg-[#171d26] hover:text-white transition-colors cursor-pointer"
        >
          <Server size={22} className="text-[#7890a8]" />
          <span className="text-[12px] font-medium">Connect to Server</span>
        </button>
      </div>

      {/* Floating Nx Witness 6.1 Login Dialog Card */}
      {modalOpen && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-[360px] border border-[#2d3744] bg-[#1f252e] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#2c3642] px-5 py-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={LOGO_SRC}
                  alt="MediaScope VMS"
                  className="h-6 w-6 rounded-sm object-cover shrink-0"
                />
                <h1 className="text-[15px] font-semibold text-white truncate">
                  {serverName}
                </h1>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-[#8e9cae] hover:text-white cursor-pointer"
                aria-label="Close login card"
                title="Back to sites"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5 p-5">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#8d9bab]">
                  Address
                </label>
                <select
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="h-9 w-full border border-[#343f4d] bg-[#15191f] px-2.5 text-[12px] text-white outline-none focus:border-[#2ea8e6]"
                >
                  {savedServers.map((srv) => (
                    <option key={srv} value={srv}>
                      {srv === 'localhost' ? 'localhost (local workspace)' : srv}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#8d9bab]">
                  Login
                </label>
                <input
                  list="vms-login-users"
                  autoFocus
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    setError(null);
                  }}
                  placeholder="Enter username"
                  className="h-9 w-full border border-[#343f4d] bg-[#15191f] px-2.5 text-[12px] text-white outline-none focus:border-[#2ea8e6]"
                />
                <datalist id="vms-login-users">
                  {users.map((u) => (
                    <option key={u.id} value={u.username}>
                      {u.displayName} ({u.role})
                    </option>
                  ))}
                </datalist>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#8d9bab]">
                  Password
                </label>
                <div className="flex h-9 items-center border border-[#343f4d] bg-[#15191f] focus-within:border-[#2ea8e6]">
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setError(null);
                    }}
                    placeholder="Enter password"
                    className="h-full min-w-0 flex-1 bg-transparent px-2.5 text-[12px] text-white outline-none"
                  />
                  {password && (
                    <button
                      type="button"
                      onClick={() => setPassword('')}
                      className="px-2 text-[#7f8e9f] hover:text-white cursor-pointer"
                      aria-label="Clear password"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
              </div>

              <label className="flex items-center gap-2 text-[12px] text-[#aebbc9] cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#2ea8e6]"
                />
                <span>Remember me</span>
              </label>

              {error && (
                <div className="border border-red-500/40 bg-red-500/10 px-3 py-2 text-[11px] text-red-400">
                  {error}
                </div>
              )}

              <button
                type="submit"
                className="h-9 w-full bg-[#4193e3] text-[13px] font-semibold text-white hover:bg-[#53a2ee] transition-colors cursor-pointer"
              >
                Connect
              </button>

              <div className="flex items-center justify-between border-t border-[#2c3642] pt-3 text-[11px] text-[#7f8e9f]">
                <span>Local quick fill:</span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setUsername('admin');
                      setPassword('admin');
                      setError(null);
                    }}
                    className="text-[#53b8f2] hover:underline cursor-pointer"
                  >
                    Admin
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUsername('operator');
                      setPassword('user');
                      setError(null);
                    }}
                    className="text-[#aebbc9] hover:text-white hover:underline cursor-pointer"
                  >
                    Operator
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Subtle Footer matching Nx Witness */}
      <footer className="fixed inset-x-0 bottom-0 flex items-center justify-between px-5 py-3 text-[11px] text-[#5e6c7d]">
        <span className="font-mono-tech tabular-nums">6.1.0 · Windows PC Edition</span>
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => {
              setUsername('admin');
              setPassword('admin');
              setModalOpen(true);
            }}
            className="hover:text-[#aebbc9] cursor-pointer"
          >
            Admin Sign-In
          </button>
          <button
            type="button"
            onClick={() => {
              setUsername('operator');
              setPassword('user');
              setModalOpen(true);
            }}
            className="hover:text-[#aebbc9] cursor-pointer"
          >
            Operator Sign-In
          </button>
        </div>
      </footer>
    </div>
  );
}
