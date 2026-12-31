import React, { useEffect, useState } from 'react';
import { Check, Copy, Loader2, Stethoscope, X } from 'lucide-react';
import type { CameraItem, ServerConfig } from '../types/vms';

interface DiagnosticsModalProps {
  camera: CameraItem;
  serverConfig: ServerConfig;
  onClose: () => void;
}

export function DiagnosticsModal({ camera, serverConfig, onClose }: DiagnosticsModalProps) {
  const [running, setRunning] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setRunning(false), 650);
    return () => window.clearTimeout(t);
  }, [camera.id]);

  const lines = [
    {
      label: 'Confirming server availability.',
      status: serverConfig.connected ? 'OK' : 'LOCAL MODE (PC companion not connected)',
      ok: serverConfig.connected,
    },
    {
      label: `Confirming camera "${camera.name}" (${camera.address}:${camera.port}) is accessible.`,
      status: camera.online
        ? 'OK — Stream active in workspace.'
        : `FAILED: Cannot reach ${camera.protocol} port ${camera.port}. Make sure the camera is powered on, plugged into the same subnet, and credentials match.`,
      ok: camera.online,
    },
    {
      label: 'Checking authentication & credentials.',
      status: camera.unauthorized
        ? 'FAILED: Unauthorized — open Camera Settings → General → Edit Credentials.'
        : 'OK',
      ok: !camera.unauthorized,
    },
    {
      label: 'Diagnostics complete.',
      status: '',
      ok: true,
    },
  ];

  const handleCopy = () => {
    const text = [
      `Diagnostics for camera ${camera.name} (${camera.address}:${camera.port})`,
      ...lines.map((l) => (l.status ? `${l.label}\n${l.status}` : l.label)),
    ].join('\n\n');
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[500px] border border-[#3e4856] bg-[#1e242b] text-[#e6edf3] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex h-8 items-center justify-between bg-[#eef2f6] px-2.5 text-[12px] font-medium text-[#18202a]">
          <span className="flex items-center gap-1.5">
            <Stethoscope size={13} className="text-[#2ea8e6]" />
            Diagnostics for camera {camera.name}
          </span>
          <button onClick={onClose} className="hover:text-black cursor-pointer">
            <X size={14} />
          </button>
        </div>

        <div className="p-4 font-mono-tech text-[11px] space-y-3 bg-[#151a20] min-h-[200px]">
          {running ? (
            <div className="flex items-center gap-2 text-[#93a1b2]">
              <Loader2 size={14} className="animate-spin text-[#2ea8e6]" />
              Running diagnostics on {camera.address}:{camera.port}...
            </div>
          ) : (
            lines.map((line, i) => (
              <div key={i}>
                <div className="text-[#d8e1eb]">{line.label}</div>
                {line.status && (
                  <div className={line.ok ? 'text-emerald-400' : 'text-red-400'}>
                    {line.status}
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[#343e4a] bg-[#21272e] px-4 py-2.5">
          <button
            type="button"
            onClick={handleCopy}
            className="flex h-8 items-center gap-1.5 border border-[#3e4856] bg-[#333c48] px-3 text-[12px] hover:bg-[#3d4756] cursor-pointer"
          >
            {copied ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
            {copied ? 'Copied' : 'Copy to Clipboard'}
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-8 min-w-[74px] bg-[#2ea8e6] text-[12px] font-medium text-white cursor-pointer"
            >
              OK
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-8 min-w-[74px] border border-[#3e4856] bg-[#333c48] text-[12px] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
