import React, { useMemo, useState } from 'react';
import { ListOrdered, Play, Search, X } from 'lucide-react';
import type { EventCategory, VmsEvent } from '../types/vms';

interface EventLogModalProps {
  events: VmsEvent[];
  onJumpToEvent: (ev: VmsEvent) => void;
  onClose: () => void;
}

const CATS: Array<'all' | EventCategory> = ['all', 'motion', 'ai', 'warning', 'record', 'system'];

export function EventLogModal({ events, onJumpToEvent, onClose }: EventLogModalProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | EventCategory>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return events.filter((e) => {
      if (category !== 'all' && e.type !== category) return false;
      if (!q) return true;
      return `${e.title} ${e.detail} ${e.cameraName} ${e.timestampLabel}`.toLowerCase().includes(q);
    });
  }, [category, events, query]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
    >
      <div
        className="flex h-[min(600px,88vh)] w-full max-w-[840px] flex-col border border-[#3e4856] bg-[#1e242c] text-[#e6edf3] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex h-9 shrink-0 items-center justify-between border-b border-[#343e4a] bg-[#252c36] px-3 text-[12px] font-medium">
          <span className="flex items-center gap-2">
            <ListOrdered size={14} className="text-[#2ea8e6]" />
            Event Log - MediaScope Client
          </span>
          <button onClick={onClose} className="text-[#9aa7b5] hover:text-white cursor-pointer">
            <X size={15} />
          </button>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-[#343e4a] bg-[#202630] p-3">
          <div className="flex h-8 flex-1 min-w-[200px] items-center gap-2 bg-[#151a20] border border-[#3a4554] px-2.5">
            <Search size={13} className="text-[#7c8a9a]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search events..."
              className="flex-1 bg-transparent text-[12px] text-white outline-none"
            />
          </div>
          <div className="flex gap-1">
            {CATS.map((c) => (
              <button
                key={c}
                onClick={() => setCategory(c)}
                className={`h-8 px-2.5 text-[11px] capitalize border cursor-pointer ${
                  category === c
                    ? 'border-[#2ea8e6] bg-[#1a394e] text-white'
                    : 'border-[#3a4554] bg-[#2a333f] text-[#9aa7b5]'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-auto vms-scroll">
          <table className="w-full text-left border-collapse text-[12px]">
            <thead>
              <tr className="sticky top-0 border-b border-[#343e4a] bg-[#222933] text-[#9aa7b5]">
                <th className="py-2 px-3">Date / Time</th>
                <th className="py-2 px-3">Event</th>
                <th className="py-2 px-3">Camera</th>
                <th className="py-2 px-3">Detail</th>
                <th className="py-2 px-3 w-20 text-right">Play</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#2a333f]">
              {filtered.map((ev) => (
                <tr key={ev.id} className="hover:bg-[#252d38]">
                  <td className="py-2 px-3 font-mono-tech text-[11px] text-[#9aa7b5] whitespace-nowrap">
                    {ev.date} {ev.timestampLabel}
                  </td>
                  <td className="py-2 px-3 font-medium text-white">{ev.title}</td>
                  <td className="py-2 px-3 text-[#42b3ec]">{ev.cameraName}</td>
                  <td className="py-2 px-3 text-[#c5d0dc]">{ev.detail}</td>
                  <td className="py-2 px-3 text-right">
                    <button
                      onClick={() => {
                        onJumpToEvent(ev);
                        onClose();
                      }}
                      className="inline-flex h-6 items-center gap-1 border border-[#3a4554] bg-[#2a333f] px-2 text-[10px] text-white hover:border-[#2ea8e6] cursor-pointer"
                    >
                      <Play size={10} />
                      View
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
