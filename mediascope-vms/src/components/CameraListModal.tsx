import React, { useMemo, useState } from 'react';
import { ArrowUpDown, Check, Copy, Download, List, Search, Settings, X } from 'lucide-react';
import type { AspectRatioMode, CameraItem, RecordingMode } from '../types/vms';

interface CameraListModalProps {
  cameras: CameraItem[];
  isAdmin: boolean;
  onBulkUpdate: (ids: number[], patch: Partial<CameraItem>) => void;
  onOpenCameraSettings: (id: number) => void;
  onOpenAddDevices?: () => void;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

type SortKey = 'recordingMode' | 'name' | 'brand' | 'model' | 'address' | 'serverName' | 'logicalId';

export function CameraListModal({
  cameras,
  isAdmin,
  onBulkUpdate,
  onOpenCameraSettings,
  onOpenAddDevices,
  onNotify,
  onClose,
}: CameraListModalProps) {
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [sortAsc, setSortAsc] = useState(true);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkRecMode, setBulkRecMode] = useState<RecordingMode>('continuous');
  const [bulkRotation, setBulkRotation] = useState<0 | 90 | 180 | 270>(0);
  const [bulkAudio, setBulkAudio] = useState(true);
  const [bulkAspect, setBulkAspect] = useState<AspectRatioMode>('auto');
  const [copied, setCopied] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? cameras.filter((c) =>
          `${c.name} ${c.brand} ${c.model} ${c.address} ${c.macAddress ?? ''} ${c.serverName} ${c.firmware ?? ''}`
            .toLowerCase()
            .includes(q)
        )
      : cameras;
    return [...list].sort((a, b) => {
      const av = String(a[sortKey] ?? '');
      const bv = String(b[sortKey] ?? '');
      return sortAsc ? av.localeCompare(bv, undefined, { numeric: true }) : bv.localeCompare(av, undefined, { numeric: true });
    });
  }, [cameras, query, sortAsc, sortKey]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((v) => !v);
    else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  const toggleSelect = (id: number, multi: boolean) => {
    setSelectedIds((prev) => {
      if (!multi) return prev.length === 1 && prev[0] === id ? [] : [id];
      return prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
    });
  };

  const exportCsv = () => {
    const rows = (selectedIds.length ? filtered.filter((c) => selectedIds.includes(c.id)) : filtered);
    const header = 'Recording,Name,Vendor,Model,Firmware,IP,MAC,Logical ID,Server';
    const body = rows.map((c) =>
      [
        c.recording ? c.recordingMode : 'off',
        `"${c.name.replace(/"/g, '""')}"`,
        c.brand,
        `"${c.model.replace(/"/g, '""')}"`,
        c.firmware ?? '—',
        c.address,
        c.macAddress ?? '—',
        c.logicalId ?? c.id,
        `"${c.serverName.replace(/"/g, '""')}"`,
      ].join(',')
    );
    const blob = new Blob([[header, ...body].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mediascope-cameras-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(`Exported ${rows.length} device(s) to CSV`);
  };

  const copyClipboard = () => {
    const rows = selectedIds.length ? filtered.filter((c) => selectedIds.includes(c.id)) : filtered;
    const text = rows.map((c) => `${c.name}\t${c.brand}\t${c.model}\t${c.address}\t${c.serverName}`).join('\n');
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
    >
      <div
        className="flex h-[min(640px,92vh)] w-full max-w-[980px] flex-col border border-[#3e4856] bg-[#222933] text-[#e6edf3] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex h-8 shrink-0 items-center justify-between bg-[#eef2f6] px-2.5 text-[12px] font-medium text-[#18202a]">
          <span className="flex items-center gap-1.5">
            <List size={13} className="text-[#2ea8e6]" />
            Camera List (Ctrl+M) - {filtered.length} Devices
          </span>
          <button onClick={onClose} className="hover:text-black cursor-pointer">
            <X size={14} />
          </button>
        </div>

        {/* Search & Bulk Actions */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[#343e4a] bg-[#1d232b] px-3 py-2 text-[12px]">
          <div className="flex h-8 min-w-[220px] flex-1 items-center gap-2 border border-[#3a4554] bg-[#141a21] px-2.5">
            <Search size={13} className="text-[#7c8a9a]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, vendor, model, IP, MAC, server..."
              className="flex-1 bg-transparent text-white outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() =>
              setSelectedIds(selectedIds.length === filtered.length ? [] : filtered.map((c) => c.id))
            }
            className="h-8 border border-[#3e4856] bg-[#2c3440] px-2.5 text-[11px] hover:bg-[#374252] cursor-pointer"
          >
            {selectedIds.length === filtered.length && filtered.length > 0 ? 'Clear Selection' : 'Select All'}
          </button>
          <button
            type="button"
            onClick={copyClipboard}
            className="flex h-8 items-center gap-1 border border-[#3e4856] bg-[#2c3440] px-2.5 text-[11px] hover:bg-[#374252] cursor-pointer"
          >
            {copied ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
            Copy
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="flex h-8 items-center gap-1 border border-[#3e4856] bg-[#2c3440] px-2.5 text-[11px] hover:bg-[#374252] cursor-pointer"
          >
            <Download size={12} />
            CSV
          </button>
        </div>

        {/* Sortable Table */}
        <div className="flex-1 overflow-auto vms-scroll bg-[#171c23]">
          <table className="w-full text-left border-collapse text-[11px]">
            <thead className="sticky top-0 bg-[#222933] border-b border-[#343e4a] text-[#9aa7b5]">
              <tr>
                <th className="w-8 px-2 py-2" />
                {(
                  [
                    ['recordingMode', 'Recording'],
                    ['name', 'Name'],
                    ['brand', 'Vendor'],
                    ['model', 'Model'],
                    ['address', 'IP / Host'],
                    ['logicalId', 'ID'],
                    ['serverName', 'Server'],
                  ] as const
                ).map(([key, label]) => (
                  <th key={key} className="px-2 py-2 font-medium whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort(key)}
                      className="flex items-center gap-1 hover:text-white cursor-pointer"
                    >
                      {label}
                      <ArrowUpDown size={10} className="opacity-60" />
                    </button>
                  </th>
                ))}
                <th className="px-2 py-2 font-medium">MAC</th>
                <th className="px-2 py-2 w-10" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((cam) => {
                const isSel = selectedIds.includes(cam.id);
                const dotColor = !cam.online
                  ? 'bg-red-500'
                  : !cam.recording || cam.recordingMode === 'off'
                  ? 'border border-gray-400 bg-transparent'
                  : cam.recordingMode === 'motion'
                  ? 'bg-red-500'
                  : 'bg-emerald-500';

                return (
                  <tr
                    key={cam.id}
                    onClick={(e) => toggleSelect(cam.id, e.ctrlKey || e.metaKey || e.shiftKey)}
                    onDoubleClick={() => {
                      if (isAdmin) {
                        onClose();
                        onOpenCameraSettings(cam.id);
                      }
                    }}
                    className={`border-b border-[#252c36] cursor-pointer ${
                      isSel ? 'bg-[#1a3a52] text-white' : 'hover:bg-[#1f2630] text-[#cbd5e1]'
                    }`}
                  >
                    <td className="px-2 py-1.5 text-center">
                      <input
                        type="checkbox"
                        checked={isSel}
                        onChange={() => toggleSelect(cam.id, true)}
                        onClick={(e) => e.stopPropagation()}
                        className="accent-[#2ea8e6]"
                      />
                    </td>
                    <td className="px-2 py-1.5 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 capitalize">
                        <span className={`h-2 w-2 rounded-full ${dotColor}`} />
                        {cam.recording ? cam.recordingMode : 'off'}
                      </span>
                    </td>
                    <td className="px-2 py-1.5 font-medium text-white whitespace-nowrap">
                      {cam.name}
                    </td>
                    <td className="px-2 py-1.5 whitespace-nowrap">{cam.brand}</td>
                    <td className="px-2 py-1.5 whitespace-nowrap text-[#9aa7b5]">{cam.model}</td>
                    <td className="px-2 py-1.5 font-mono-tech whitespace-nowrap">{cam.address}</td>
                    <td className="px-2 py-1.5 font-mono-tech text-[#9aa7b5]">
                      {cam.logicalId ?? cam.id}
                    </td>
                    <td className="px-2 py-1.5 whitespace-nowrap">{cam.serverName}</td>
                    <td className="px-2 py-1.5 font-mono-tech text-[#8d99a8] whitespace-nowrap">
                      {cam.macAddress ?? '—'}
                    </td>
                    <td className="px-2 py-1.5 text-right">
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onClose();
                            onOpenCameraSettings(cam.id);
                          }}
                          className="text-[#9aa7b5] hover:text-[#2ea8e6] cursor-pointer"
                          title="Camera Settings"
                        >
                          <Settings size={13} />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Bulk Multi-Device Configuration Bar (Admin only when 1+ selected) */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#343e4a] bg-[#21272e] px-4 py-2.5 text-[11px]">
          {isAdmin && selectedIds.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-[#2ea8e6]">
                Configure {selectedIds.length} selected:
              </span>
              <select
                value={bulkRecMode}
                onChange={(e) => setBulkRecMode(e.target.value as RecordingMode)}
                className="h-7 border border-[#3a4554] bg-[#161b21] px-1.5 text-white"
              >
                <option value="continuous">Record Always</option>
                <option value="motion">Motion Only</option>
                <option value="ai-events">AI Events</option>
                <option value="off">Do Not Record</option>
              </select>
              <select
                value={bulkRotation}
                onChange={(e) => setBulkRotation(Number(e.target.value) as 0 | 90 | 180 | 270)}
                className="h-7 border border-[#3a4554] bg-[#161b21] px-1.5 text-white"
              >
                <option value={0}>0°</option>
                <option value={90}>90°</option>
                <option value={180}>180°</option>
                <option value={270}>270°</option>
              </select>
              <select
                value={bulkAspect}
                onChange={(e) => setBulkAspect(e.target.value as AspectRatioMode)}
                className="h-7 border border-[#3a4554] bg-[#161b21] px-1.5 text-white"
                title="Aspect ratio note"
              >
                <option value="auto">Auto</option>
                <option value="16:9">16:9</option>
                <option value="4:3">4:3</option>
                <option value="1:1">1:1</option>
              </select>
              <label className="flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bulkAudio}
                  onChange={(e) => setBulkAudio(e.target.checked)}
                  className="accent-[#2ea8e6]"
                />
                Audio
              </label>
              <button
                type="button"
                onClick={() => {
                  onBulkUpdate(selectedIds, {
                    recording: bulkRecMode !== 'off',
                    recordingMode: bulkRecMode,
                    rotation: bulkRotation,
                    audioEnabled: bulkAudio,
                  });
                  onNotify(`Updated ${selectedIds.length} selected camera(s) (${bulkAspect})`);
                }}
                className="h-7 bg-[#2ea8e6] px-3 font-medium text-white cursor-pointer"
              >
                Apply to Selected
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              {isAdmin && onOpenAddDevices && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAddDevices();
                  }}
                  className="h-8 border border-[#3e4856] bg-[#333c48] px-3 text-[12px] text-white hover:border-[#2ea8e6] cursor-pointer"
                >
                  Add Device...
                </button>
              )}
              <span className="text-[#8d99a8]">
                Tip: Ctrl+Click multiple cameras to bulk-configure recording, rotation, or audio.
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={onClose}
            className="h-8 min-w-[78px] border border-[#3e4856] bg-[#333c48] text-[12px] cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
