import React, { useState } from 'react';
import { HelpCircle, Loader2, X } from 'lucide-react';
import { loginToRemoteServer, testServerConnection } from '../services/vmsApi';
import type { ServerConfig } from '../types/vms';

const SAVED_SERVERS_KEY = 'mediascope-saved-servers';

function rememberServerAddress(addr: string) {
  const clean = addr.trim();
  if (!clean) return;
  try {
    const raw = localStorage.getItem(SAVED_SERVERS_KEY);
    const list: string[] = raw ? JSON.parse(raw) : [];
    const next = Array.from(new Set([clean, ...list.filter((x) => typeof x === 'string')])).slice(0, 12);
    localStorage.setItem(SAVED_SERVERS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
}

interface ConnectServerModalProps {
  serverConfig: ServerConfig;
  defaultUsername: string;
  onSaveConfig: (patch: Partial<ServerConfig>) => void;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

function parseInitialHostPort(apiBaseUrl: string): { host: string; port: string; scheme: 'http' | 'https' } {
  try {
    const u = new URL(apiBaseUrl);
    return {
      scheme: u.protocol === 'https:' ? 'https' : 'http',
      host: u.hostname || '127.0.0.1',
      port: u.port || (u.protocol === 'https:' ? '443' : '8080'),
    };
  } catch {
    return { scheme: 'http', host: '127.0.0.1', port: '8080' };
  }
}

export function ConnectServerModal({
  serverConfig,
  defaultUsername,
  onSaveConfig,
  onNotify,
  onClose,
}: ConnectServerModalProps) {
  const initial = parseInitialHostPort(serverConfig.apiBaseUrl);
  const [tab, setTab] = useState<'credentials' | 'link'>('credentials');
  const [host, setHost] = useState(initial.host);
  const [port, setPort] = useState(initial.port);
  const [scheme, setScheme] = useState<'http' | 'https'>(initial.scheme);
  const [login, setLogin] = useState(defaultUsername || 'admin');
  const [password, setPassword] = useState('');
  const [linkUrl, setLinkUrl] = useState(serverConfig.apiBaseUrl);
  const [mediaUrl, setMediaUrl] = useState(serverConfig.mediaGatewayUrl);
  const [testing, setTesting] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [showHelp, setShowHelp] = useState(false);

  const resolvedApiUrl = () => {
    if (tab === 'link') {
      return linkUrl.trim().replace(/\/+$/, '');
    }
    const cleanHost = host.trim();
    const cleanPort = Number(port);
    if (!cleanHost || !Number.isInteger(cleanPort) || cleanPort < 1 || cleanPort > 65535) {
      return '';
    }
    return `${scheme}://${cleanHost}:${cleanPort}/api`;
  };

  const handleTest = async () => {
    const apiBaseUrl = resolvedApiUrl();
    if (!apiBaseUrl) {
      setStatus({ ok: false, text: 'Enter a valid host IP/hostname and port (1–65535).' });
      return;
    }
    setTesting(true);
    setStatus(null);
    const res = await testServerConnection({
      ...serverConfig,
      apiBaseUrl,
      authToken: '',
    });
    setTesting(false);
    setStatus({
      ok: res.ok,
      text: res.ok
        ? `Reachable${res.data?.version ? ` · Server v${res.data.version}` : ''}. Ready to connect.`
        : res.message,
    });
  };

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    const apiBaseUrl = resolvedApiUrl();
    if (!apiBaseUrl) {
      setStatus({ ok: false, text: 'Enter a valid server address before connecting.' });
      return;
    }
    setConnecting(true);
    setStatus(null);

    if (tab === 'credentials' && login.trim() && password) {
      const authRes = await loginToRemoteServer(apiBaseUrl, login.trim(), password);
      setConnecting(false);
      if (authRes.ok && authRes.data?.token) {
        rememberServerAddress(`${host.trim()}:${port}`);
        onSaveConfig({
          apiBaseUrl,
          mediaGatewayUrl: mediaUrl.trim() || `${scheme}://${host.trim()}:1984`,
          authToken: authRes.data.token,
          connected: true,
          lastCheckedAt: new Date().toISOString(),
        });
        onNotify(`Connected to ${host.trim()}:${port}`);
        onClose();
        return;
      }
      // Save URL preference without locking out local mode
      onSaveConfig({
        apiBaseUrl,
        connected: false,
        authToken: '',
        lastCheckedAt: new Date().toISOString(),
      });
      setStatus({
        ok: false,
        text: `${authRes.message} You can keep working in local mode.`,
      });
      return;
    }

    const res = await testServerConnection({ ...serverConfig, apiBaseUrl });
    setConnecting(false);
    try {
      const u = new URL(apiBaseUrl);
      rememberServerAddress(u.port ? `${u.hostname}:${u.port}` : u.hostname);
    } catch {
      // Ignore invalid URL
    }
    onSaveConfig({
      apiBaseUrl,
      mediaGatewayUrl: mediaUrl.trim() || serverConfig.mediaGatewayUrl,
      connected: res.ok,
      lastCheckedAt: new Date().toISOString(),
    });
    if (res.ok) {
      onNotify('Connected to MediaScope server.');
      onClose();
    } else {
      setStatus({
        ok: false,
        text: `${res.message} Server address saved — local mode remains active.`,
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[500px] border border-[#3e4856] bg-[#262d35] text-[#e6edf3] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Nx-style Light Window Title Bar */}
        <div className="flex h-8 items-center justify-between bg-[#eef2f6] px-2.5 text-[#18202a] select-none">
          <div className="flex items-center gap-2 text-[12px] font-medium">
            <img
              src="/assets/aistudio/MediaScope_VMS_Surveillance_Icon_deb84c61.png"
              alt="MediaScope VMS"
              className="h-4 w-4 rounded-sm object-cover"
            />
            <span>Connect to Server... - MediaScope VMS</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setShowHelp((v) => !v)}
              className="flex h-6 w-6 items-center justify-center hover:bg-black/10 cursor-pointer"
              title="Help"
            >
              <HelpCircle size={13} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-6 w-6 items-center justify-center hover:bg-red-500 hover:text-white cursor-pointer"
              title="Close"
            >
              <X size={14} />
            </button>
          </div>
        </div>

        {/* Horizontal Mode Tabs */}
        <div className="flex items-center border-b border-[#343e4a] bg-[#21272e] px-4">
          <button
            type="button"
            onClick={() => {
              setTab('credentials');
              setStatus(null);
            }}
            className={`relative px-3 py-2.5 text-[12px] cursor-pointer transition-colors ${
              tab === 'credentials' ? 'text-[#2ea8e6] font-medium' : 'text-[#93a1b2] hover:text-white'
            }`}
          >
            Use Credentials
            {tab === 'credentials' && (
              <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#2ea8e6]" />
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('link');
              setStatus(null);
            }}
            className={`relative px-3 py-2.5 text-[12px] cursor-pointer transition-colors ${
              tab === 'link' ? 'text-[#2ea8e6] font-medium' : 'text-[#93a1b2] hover:text-white'
            }`}
          >
            Use Link
            {tab === 'link' && (
              <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#2ea8e6]" />
            )}
          </button>
        </div>

        <form onSubmit={handleConnect} className="px-6 pt-5 pb-4 space-y-3.5 text-[12px]">
          {showHelp && (
            <div className="border border-[#384657] bg-[#1b222a] p-2.5 text-[11px] text-[#b4c2d1]">
              Connecting to a server is optional. You can always work in local mode without a live
              server. When your PC companion bridge (<span className="font-mono-tech">pc-server</span>)
              is running, enter its LAN IP and port (default <span className="font-mono-tech">8080</span>).
            </div>
          )}

          {tab === 'credentials' ? (
            <>
              <div className="grid grid-cols-[72px_1fr_auto_84px] items-center gap-2.5">
                <label className="text-right text-[#93a1b2]">Host</label>
                <div className="flex items-center border border-[#14191f] bg-[#161b21] focus-within:border-[#2ea8e6]">
                  <select
                    value={scheme}
                    onChange={(e) => setScheme(e.target.value as 'http' | 'https')}
                    className="h-8 bg-transparent pl-2 pr-1 text-[11px] text-[#93a1b2] outline-none border-r border-[#2c3440]"
                    aria-label="Protocol"
                  >
                    <option value="http">http</option>
                    <option value="https">https</option>
                  </select>
                  <input
                    value={host}
                    onChange={(e) => setHost(e.target.value)}
                    placeholder="127.0.0.1"
                    className="h-8 w-full bg-transparent px-2.5 text-[12px] font-mono-tech text-[#e6edf3] outline-none"
                  />
                </div>
                <label className="text-[#93a1b2]">Port</label>
                <input
                  type="number"
                  min={1}
                  max={65535}
                  value={port}
                  onChange={(e) => setPort(e.target.value)}
                  className="h-8 w-full border border-[#14191f] bg-[#161b21] px-2.5 text-[12px] font-mono-tech text-[#e6edf3] outline-none focus:border-[#2ea8e6]"
                />
              </div>

              <div className="grid grid-cols-[72px_1fr] items-center gap-2.5">
                <label className="text-right text-[#93a1b2]">Login</label>
                <input
                  value={login}
                  onChange={(e) => setLogin(e.target.value)}
                  placeholder="admin"
                  className="h-8 w-full border border-[#14191f] bg-[#161b21] px-2.5 text-[12px] text-[#e6edf3] outline-none focus:border-[#2ea8e6]"
                />
              </div>

              <div className="grid grid-cols-[72px_1fr_76px] items-center gap-2.5">
                <label className="text-right text-[#93a1b2]">Password</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Optional for health test"
                  className="h-8 w-full border border-[#14191f] bg-[#161b21] px-2.5 text-[12px] text-[#e6edf3] outline-none focus:border-[#2ea8e6]"
                />
                <button
                  type="button"
                  onClick={handleTest}
                  disabled={testing}
                  className="flex h-8 items-center justify-center gap-1 border border-[#3e4856] bg-[#333c48] text-[12px] text-[#e6edf3] hover:bg-[#3d4756] disabled:opacity-50 cursor-pointer"
                >
                  {testing ? <Loader2 size={13} className="animate-spin" /> : 'Test'}
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-[88px_1fr_76px] items-center gap-2.5">
                <label className="text-right text-[#93a1b2]">API Link</label>
                <input
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder="http://192.168.1.10:8080/api"
                  className="h-8 w-full border border-[#14191f] bg-[#161b21] px-2.5 text-[12px] font-mono-tech text-[#e6edf3] outline-none focus:border-[#2ea8e6]"
                />
                <button
                  type="button"
                  onClick={handleTest}
                  disabled={testing}
                  className="flex h-8 items-center justify-center gap-1 border border-[#3e4856] bg-[#333c48] text-[12px] text-[#e6edf3] hover:bg-[#3d4756] disabled:opacity-50 cursor-pointer"
                >
                  {testing ? <Loader2 size={13} className="animate-spin" /> : 'Test'}
                </button>
              </div>
              <div className="grid grid-cols-[88px_1fr] items-center gap-2.5">
                <label className="text-right text-[#93a1b2]">Stream URL</label>
                <input
                  value={mediaUrl}
                  onChange={(e) => setMediaUrl(e.target.value)}
                  placeholder="http://192.168.1.10:1984"
                  className="h-8 w-full border border-[#14191f] bg-[#161b21] px-2.5 text-[12px] font-mono-tech text-[#e6edf3] outline-none focus:border-[#2ea8e6]"
                />
              </div>
            </>
          )}

          {status && (
            <div
              className={`border px-3 py-2 text-[11px] ${
                status.ok
                  ? 'border-emerald-600/60 bg-emerald-950/50 text-emerald-200'
                  : 'border-amber-600/60 bg-amber-950/40 text-amber-200'
              }`}
            >
              {status.text}
            </div>
          )}

          <div className="flex items-center justify-between border-t border-[#343e4a] pt-3.5 mt-4">
            <span className="text-[11px] font-mono-tech text-[#6c7b8c]">
              Version 1.0.0 · Local Ready
            </span>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={connecting}
                className="flex h-8 min-w-[82px] items-center justify-center gap-1.5 bg-[#2ea8e6] px-4 text-[12px] font-medium text-white hover:bg-[#38b4f2] disabled:opacity-50 cursor-pointer"
              >
                {connecting ? <Loader2 size={13} className="animate-spin" /> : 'OK'}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="h-8 min-w-[82px] border border-[#3e4856] bg-[#333c48] px-4 text-[12px] text-[#e6edf3] hover:bg-[#3d4756] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
