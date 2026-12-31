import React, { useMemo, useState } from 'react';
import { Download, RefreshCw, Search, ShieldCheck, X } from 'lucide-react';
import type { AuditCategory, AuditEntry } from '../types/vms';

interface AuditTrailModalProps {
  entries: AuditEntry[];
  onRefresh: () => void;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

const ALL_CATEGORIES: Array<{ id: AuditCategory; color: string }> = [
  { id: 'Login/logout', color: 'text-emerald-400' },
  { id: 'Watching live', color: 'text-sky-400' },
  { id: 'Exporting video', color: 'text-cyan-400' },
  { id: 'Site actions', color: 'text-amber-400' },
  { id: 'Event Rules', color: 'text-indigo-400' },
  { id: 'User actions', color: 'text-purple-400' },
  { id: 'Watching archive', color: 'text-pink-400' },
  { id: 'Camera actions', color: 'text-orange-400' },
  { id: 'Server actions', color: 'text-yellow-400' },
  { id: 'Email settings', color: 'text-teal-400' },
];

export function AuditTrailModal({ entries, onRefresh, onNotify, onClose }: AuditTrailModalProps) {
  const [query, setQuery] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [leftTab, setLeftTab] = useState<'sessions' | 'cameras'>('sessions');
  const [selectedCategories, setSelectedCategories] = useState<AuditCategory[]>(
    ALL_CATEGORIES.map((c) => c.id)
  );
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const allChecked = selectedCategories.length === ALL_CATEGORIES.length;

  const toggleCategory = (cat: AuditCategory) => {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((e) => {
      if (!selectedCategories.includes(e.category)) return false;
      if (dateFrom && e.date < dateFrom) return false;
      if (dateTo && e.date > dateTo) return false;
      if (!q) return true;
      return `${e.user} ${e.userIp} ${e.activity} ${e.description} ${e.server} ${e.category}`
        .toLowerCase()
        .includes(q);
    });
  }, [dateFrom, dateTo, entries, query, selectedCategories]);

  // Group into Sessions or Cameras on the left pane
  const groups = useMemo(() => {
    const map = new Map<string, { key: string; label: string; sub: string; ip: string; count: number; items: AuditEntry[]; status: 'ok' | 'warn' | 'error' }>();
    filtered.forEach((e) => {
      const key =
        leftTab === 'sessions'
          ? `${e.date} ${e.user} ${e.userIp}`
          : e.description || e.server;
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
        existing.items.push(e);
        if (e.status === 'error') existing.status = 'error';
      } else {
        map.set(key, {
          key,
          label: leftTab === 'sessions' ? `${e.date} ${e.time}` : e.description || e.server,
          sub: leftTab === 'sessions' ? e.user : `${e.category}`,
          ip: e.userIp,
          count: 1,
          items: [e],
          status: e.status,
        });
      }
    });
    return Array.from(map.values());
  }, [filtered, leftTab]);

  const details = useMemo(() => {
    if (!selectedKey) return filtered;
    const found = groups.find((g) => g.key === selectedKey);
    return found ? found.items : filtered;
  }, [filtered, groups, selectedKey]);

  const exportCsv = () => {
    const header = ['Date', 'Time', 'User', 'User IP', 'Category', 'Activity', 'Description', 'Server'];
    const rows = details.map((d) => [d.date, d.time, d.user, d.userIp, d.category, d.activity, d.description, d.server]);
    const csv = [header, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `audit-trail-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(`Exported ${details.length} audit entries to CSV`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
    >
      <div
        className="flex h-[min(680px,92vh)] w-full max-w-[1060px] flex-col border border-[#3e4856] bg-[#1e242c] text-[#e6edf3] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Title bar */}
        <div className="flex h-9 shrink-0 items-center justify-between border-b border-[#343e4a] bg-[#252c36] px-3 text-[12px] font-medium">
          <span className="flex items-center gap-2">
            <ShieldCheck size={14} className="text-[#2ea8e6]" />
            Audit Trail - MediaScope Client
          </span>
          <button onClick={onClose} className="text-[#9aa7b5] hover:text-white cursor-pointer">
            <X size={15} />
          </button>
        </div>

        {/* Filter bar */}
        <div className="shrink-0 space-y-2.5 border-b border-[#343e4a] bg-[#202630] p-3 text-[12px]">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="h-8 bg-[#151a20] border border-[#3a4554] px-2 text-[11px] text-white"
            />
            <span className="text-[#7c8a9a]">—</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="h-8 bg-[#151a20] border border-[#3a4554] px-2 text-[11px] text-white"
            />
            <div className="flex h-8 min-w-[200px] flex-1 items-center gap-2 bg-[#151a20] border border-[#3a4554] px-2.5">
              <Search size={13} className="text-[#7c8a9a]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search user, IP, activity..."
                className="flex-1 bg-transparent text-[12px] text-white outline-none"
              />
            </div>
            <button
              onClick={() => {
                setQuery('');
                setDateFrom('');
                setDateTo('');
                setSelectedKey(null);
                setSelectedCategories(ALL_CATEGORIES.map((c) => c.id));
              }}
              className="h-8 border border-[#3a4554] bg-[#2a333f] px-2.5 text-[11px] text-[#c5d0dc] hover:text-white cursor-pointer"
            >
              Clear Filter
            </button>
            <button
              onClick={exportCsv}
              className="flex h-8 items-center gap-1.5 border border-[#3a4554] bg-[#2a333f] px-2.5 text-[11px] text-white hover:border-[#2ea8e6] cursor-pointer"
            >
              <Download size={12} />
              CSV
            </button>
            <button
              onClick={onRefresh}
              className="flex h-8 items-center gap-1.5 border border-[#3a4554] bg-[#2a333f] px-2.5 text-[11px] text-white hover:border-[#2ea8e6] cursor-pointer"
            >
              <RefreshCw size={12} />
              Refresh
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-x-3 gap-y-1.5 text-[11px]">
            {ALL_CATEGORIES.map((c) => (
              <label key={c.id} className={`flex items-center gap-1.5 cursor-pointer ${c.color}`}>
                <input
                  type="checkbox"
                  checked={selectedCategories.includes(c.id)}
                  onChange={() => toggleCategory(c.id)}
                  className="accent-[#2ea8e6]"
                />
                <span>{c.id}</span>
              </label>
            ))}
            <label className="flex items-center gap-1.5 cursor-pointer text-white font-medium">
              <input
                type="checkbox"
                checked={allChecked}
                onChange={() =>
                  setSelectedCategories(allChecked ? [] : ALL_CATEGORIES.map((c) => c.id))
                }
                className="accent-[#2ea8e6]"
              />
              Select all
            </label>
          </div>
        </div>

        {/* Split body: Sessions/Cameras left, Details right */}
        <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[44%_1fr] divide-y md:divide-y-0 md:divide-x divide-[#343e4a]">
          <div className="flex min-h-0 flex-col">
            <div className="flex h-9 shrink-0 items-stretch border-b border-[#343e4a] bg-[#222933] px-2 gap-1 text-[12px]">
              {(['sessions', 'cameras'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => {
                    setLeftTab(t);
                    setSelectedKey(null);
                  }}
                  className={`relative px-3 capitalize cursor-pointer ${
                    leftTab === t ? 'text-[#42b3ec] font-medium' : 'text-[#9aa7b5] hover:text-white'
                  }`}
                >
                  {t}
                  {leftTab === t && <span className="absolute inset-x-1 bottom-0 h-[2px] bg-[#2ea8e6]" />}
                </button>
              ))}
            </div>
            <div className="min-h-0 flex-1 overflow-auto vms-scroll">
              <table className="w-full text-left border-collapse text-[11px]">
                <thead>
                  <tr className="sticky top-0 border-b border-[#343e4a] bg-[#202630] text-[#9aa7b5]">
                    <th className="py-2 px-2.5">{leftTab === 'sessions' ? 'Session begins' : 'Camera / Resource'}</th>
                    <th className="py-2 px-2">{leftTab === 'sessions' ? 'User' : 'Category'}</th>
                    <th className="py-2 px-2">User IP</th>
                    <th className="py-2 px-2 w-16">Activity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2a333f]">
                  {groups.map((g) => (
                    <tr
                      key={g.key}
                      onClick={() => setSelectedKey((prev) => (prev === g.key ? null : g.key))}
                      className={`cursor-pointer ${
                        selectedKey === g.key ? 'bg-[#1a394e]' : 'hover:bg-[#252d38]'
                      }`}
                    >
                      <td className="py-1.5 px-2.5 font-mono-tech text-[#d6dde6]">{g.label}</td>
                      <td className="py-1.5 px-2 text-white">{g.sub}</td>
                      <td className="py-1.5 px-2 font-mono-tech text-[#9aa7b5]">{g.ip}</td>
                      <td className="py-1.5 px-2">
                        <div className="h-3.5 w-full bg-[#151a20] overflow-hidden">
                          <div
                            style={{ width: `${Math.min(100, g.count * 25)}%` }}
                            className={`h-full ${
                              g.status === 'error' ? 'bg-red-500/80' : 'bg-[#2ea8e6]'
                            }`}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                  {groups.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-[#7c8a9a]">
                        No matching audit records.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex min-h-0 flex-col">
            <div className="flex h-9 shrink-0 items-center justify-between border-b border-[#343e4a] bg-[#222933] px-3 text-[12px]">
              <span className="font-medium text-[#42b3ec]">Details</span>
              <span className="text-[11px] text-[#9aa7b5]">
                {details.length} event{details.length === 1 ? '' : 's'}
              </span>
            </div>
            <div className="min-h-0 flex-1 overflow-auto vms-scroll">
              <table className="w-full text-left border-collapse text-[11px]">
                <thead>
                  <tr className="sticky top-0 border-b border-[#343e4a] bg-[#202630] text-[#9aa7b5]">
                    <th className="py-2 px-2">Time</th>
                    <th className="py-2 px-2">User</th>
                    <th className="py-2 px-2">Activity</th>
                    <th className="py-2 px-2">Description</th>
                    <th className="py-2 px-2">Server</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2a333f]">
                  {details.map((d) => (
                    <tr key={d.id} className="hover:bg-[#252d38]">
                      <td className="py-1.5 px-2 font-mono-tech text-[#9aa7b5] whitespace-nowrap">
                        {d.time}
                      </td>
                      <td className="py-1.5 px-2 text-white">{d.user}</td>
                      <td
                        className={`py-1.5 px-2 font-medium ${
                          d.status === 'error'
                            ? 'text-red-400'
                            : d.status === 'warn'
                            ? 'text-amber-300'
                            : 'text-emerald-400'
                        }`}
                      >
                        {d.activity}
                      </td>
                      <td className="py-1.5 px-2 text-[#c5d0dc]">{d.description}</td>
                      <td className="py-1.5 px-2 text-[#8f9eae]">{d.server}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
