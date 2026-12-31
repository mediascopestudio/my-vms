import React, { useState } from 'react';
import { Cctv, Loader2, Plus, Search, X } from 'lucide-react';
import { ALL_CAMERA_BRANDS } from '../data/seedData';
import { discoverOnvifDevices } from '../services/vmsApi';
import type { CameraBrand, CameraItem, DeviceType, ServerConfig, VmsServer } from '../types/vms';

interface AddDevicesModalProps {
  servers: VmsServer[];
  serverConfig: ServerConfig;
  onAddCamera: (cam: Omit<CameraItem, 'id'>) => Promise<boolean>;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

export function AddDevicesModal({
  servers,
  serverConfig,
  onAddCamera,
  onNotify,
  onClose,
}: AddDevicesModalProps) {
  const [tab, setTab] = useState<'known' | 'subnet'>('known');
  const [address, setAddress] = useState('');
  const [startIp, setStartIp] = useState('192.168.1.1');
  const [endIp, setEndIp] = useState('192.168.1.254');
  const [defaultPort, setDefaultPort] = useState(true);
  const [port, setPort] = useState(554);
  const [login, setLogin] = useState('admin');
  const [password, setPassword] = useState('');
  const [brand, setBrand] = useState<CameraBrand>('ONVIF Generic');
  const [scanning, setScanning] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [results, setResults] = useState<Partial<CameraItem>[]>([]);

  const handleKnownSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = address.trim();
    if (!raw) return;
    const isRtsp = raw.toLowerCase().startsWith('rtsp://') || raw.toLowerCase().startsWith('udp://');
    setResults([
      {
        name: isRtsp ? `Stream (${raw.slice(0, 22)})` : `Camera ${raw}`,
        address: raw,
        port: defaultPort ? 554 : port,
        brand,
        deviceType: 'IP Camera',
        protocol: isRtsp ? 'RTSP' : 'ONVIF',
        streamUrl: isRtsp ? raw : `rtsp://${raw}:${defaultPort ? 554 : port}/stream1`,
      },
    ]);
    setMessage(
      serverConfig.connected
        ? 'Ready to add via connected server.'
        : 'Device prepared locally. Connect PC companion bridge for live RTSP/ONVIF handshake.'
    );
  };

  const handleSubnetScan = async (e: React.FormEvent) => {
    e.preventDefault();
    setScanning(true);
    setMessage(null);
    const res = await discoverOnvifDevices(serverConfig, `${startIp}-${endIp}`);
    setScanning(false);
    setMessage(res.message);
    if (res.ok && res.data) {
      setResults(res.data);
    } else {
      setResults([]);
    }
  };

 const addResult = async (d: Partial<CameraItem>) => {
  const srv = servers[0];

  if (!srv) {
    onNotify('No VMS server is configured.');
    return;
  }

  const added = await onAddCamera({
    name: d.name || `Device ${d.address}`,
    group: 'Building A',
    serverId: srv.id,
    serverName: srv.name,
    deviceType: (d.deviceType as DeviceType) || 'IP Camera',
    online: false,
    recording: true,
    recordingMode: 'continuous',
    brand: (d.brand as CameraBrand) || brand,
    model: d.model || 'Added Manually',
    protocol: d.protocol || 'ONVIF',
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
    username: login,
  });

  if (added) {
    onNotify(`Camera added successfully to ${srv.name}.`);
  }
};


  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
    >
      <div
        className="flex h-[min(600px,90vh)] w-full max-w-[740px] flex-col border border-[#3e4856] bg-[#1e242c] text-[#e6edf3] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex h-9 shrink-0 items-center justify-between border-b border-[#343e4a] bg-[#252c36] px-3 text-[12px] font-medium">
          <span className="flex items-center gap-2">
            <Cctv size={14} className="text-[#2ea8e6]" />
            Add Devices - MediaScope Client
          </span>
          <button onClick={onClose} className="text-[#9aa7b5] hover:text-white cursor-pointer">
            <X size={15} />
          </button>
        </div>

        <div className="flex h-10 shrink-0 items-stretch border-b border-[#343e4a] bg-[#202630] px-3 gap-2 text-[13px]">
          <button
            onClick={() => {
              setTab('known');
              setResults([]);
              setMessage(null);
            }}
            className={`relative px-3 cursor-pointer ${
              tab === 'known' ? 'text-[#42b3ec] font-medium' : 'text-[#9aa7b5] hover:text-white'
            }`}
          >
            Known Address
            {tab === 'known' && <span className="absolute inset-x-1 bottom-0 h-[2px] bg-[#2ea8e6]" />}
          </button>
          <button
            onClick={() => {
              setTab('subnet');
              setResults([]);
              setMessage(null);
            }}
            className={`relative px-3 cursor-pointer ${
              tab === 'subnet' ? 'text-[#42b3ec] font-medium' : 'text-[#9aa7b5] hover:text-white'
            }`}
          >
            Subnet Scan
            {tab === 'subnet' && <span className="absolute inset-x-1 bottom-0 h-[2px] bg-[#2ea8e6]" />}
          </button>
        </div>

        <form
          onSubmit={tab === 'known' ? handleKnownSearch : handleSubnetScan}
          className="shrink-0 space-y-3 border-b border-[#343e4a] bg-[#202630] p-4 text-[12px]"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {tab === 'known' ? (
              <div className="grid grid-cols-[72px_1fr] items-center gap-2">
                <label className="text-right text-[#9aa7b5]">Address</label>
                <input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="IP / Hostname / RTSP link / UDP link"
                  className="h-8 bg-[#151a20] border border-[#3a4554] px-2.5 text-white outline-none focus:border-[#2ea8e6]"
                />
                <label className="text-right text-[#9aa7b5]">Port</label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    disabled={defaultPort}
                    value={port}
                    onChange={(e) => setPort(Number(e.target.value))}
                    className="h-8 w-24 bg-[#151a20] border border-[#3a4554] px-2 font-mono-tech text-white disabled:opacity-45"
                  />
                  <label className="flex items-center gap-1.5 cursor-pointer text-[#d6dde6]">
                    <input
                      type="checkbox"
                      checked={defaultPort}
                      onChange={(e) => setDefaultPort(e.target.checked)}
                      className="accent-[#2ea8e6]"
                    />
                    Default
                  </label>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-[72px_1fr] items-center gap-2">
                <label className="text-right text-[#9aa7b5]">Start IP</label>
                <input
                  value={startIp}
                  onChange={(e) => setStartIp(e.target.value)}
                  className="h-8 bg-[#151a20] border border-[#3a4554] px-2.5 font-mono-tech text-white"
                />
                <label className="text-right text-[#9aa7b5]">End IP</label>
                <input
                  value={endIp}
                  onChange={(e) => setEndIp(e.target.value)}
                  className="h-8 bg-[#151a20] border border-[#3a4554] px-2.5 font-mono-tech text-white"
                />
                <label className="text-right text-[#9aa7b5]">Port</label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    disabled={defaultPort}
                    value={port}
                    onChange={(e) => setPort(Number(e.target.value))}
                    className="h-8 w-24 bg-[#151a20] border border-[#3a4554] px-2 font-mono-tech text-white disabled:opacity-45"
                  />
                  <label className="flex items-center gap-1.5 cursor-pointer text-[#d6dde6]">
                    <input
                      type="checkbox"
                      checked={defaultPort}
                      onChange={(e) => setDefaultPort(e.target.checked)}
                      className="accent-[#2ea8e6]"
                    />
                    Default
                  </label>
                </div>
              </div>
            )}

            <div className="grid grid-cols-[72px_1fr] items-center gap-2">
              <label className="text-right text-[#9aa7b5]">Login</label>
              <input
                value={login}
                onChange={(e) => setLogin(e.target.value)}
                className="h-8 bg-[#151a20] border border-[#3a4554] px-2.5 text-white"
              />
              <label className="text-right text-[#9aa7b5]">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-8 bg-[#151a20] border border-[#3a4554] px-2.5 text-white"
              />
              <label className="text-right text-[#9aa7b5]">Brand</label>
              <select
                value={brand}
                onChange={(e) => setBrand(e.target.value as CameraBrand)}
                className="h-8 bg-[#151a20] border border-[#3a4554] px-2 text-white"
              >
                {ALL_CAMERA_BRANDS.map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={scanning}
            className="inline-flex h-8 min-w-[92px] items-center justify-center gap-1.5 bg-[#2ea8e6] px-4 text-[12px] font-semibold text-white hover:bg-[#3cb7f5] disabled:opacity-60 cursor-pointer"
          >
            {scanning ? <Loader2 size={13} className="animate-spin" /> : <Search size={13} />}
            {tab === 'known' ? 'Search' : scanning ? 'Scanning...' : 'Scan'}
          </button>
        </form>

        <div className="min-h-0 flex-1 overflow-y-auto vms-scroll p-4">
          {message && (
            <div className="mb-3 border border-[#343e4a] bg-[#181e26] px-3 py-2 text-[11px] text-[#c5d0dc]">
              {message}
            </div>
          )}

          {results.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-[#5c6a7a]">
              <Cctv size={64} className="opacity-30" />
              <div className="mt-2 text-[12px]">
                {tab === 'known'
                  ? 'Enter an IP, hostname, RTSP, or UDP link and click Search.'
                  : 'Enter an IP range and click Scan to find ONVIF/RTSP devices.'}
              </div>
            </div>
          ) : (
            <div className="divide-y divide-[#2a333f] border border-[#343e4a] bg-[#181e26]">
              {results.map((r, i) => (
                <div key={i} className="flex items-center justify-between px-3 py-2.5 text-[12px]">
                  <div>
                    <div className="font-medium text-white">
                      {r.name} <span className="text-[11px] text-[#42b3ec]">{r.brand}</span>
                    </div>
                    <div className="font-mono-tech text-[11px] text-[#8f9eae]">
                      {r.address}:{r.port} · {r.protocol}
                    </div>
                  </div>
                  <button
                    onClick={() => addResult(r)}
                    className="flex h-7 items-center gap-1 bg-[#2ea8e6] px-3 text-[11px] font-semibold text-white cursor-pointer"
                  >
                    <Plus size={12} />
                    Add Device
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
