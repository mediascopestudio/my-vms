import React, { useMemo, useState } from 'react';
import { Bookmark, Download, Play, Search, Trash2, X } from 'lucide-react';
import { formatMinuteToTime } from '../data/seedData';
import type { BookmarkItem } from '../types/vms';

interface BookmarkLogModalProps {
  bookmarks: BookmarkItem[];
  onJumpToBookmark: (bm: BookmarkItem) => void;
  onDeleteBookmark: (id: string) => void;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

export function BookmarkLogModal({
  bookmarks,
  onJumpToBookmark,
  onDeleteBookmark,
  onNotify,
  onClose,
}: BookmarkLogModalProps) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return bookmarks;
    return bookmarks.filter((b) =>
      `${b.title} ${b.note} ${b.cameraName} ${b.tag} ${b.date}`.toLowerCase().includes(q)
    );
  }, [bookmarks, query]);

  const exportCsv = () => {
    const header = ['Date', 'Time', 'Camera', 'Title', 'Tag', 'DurationSec', 'Note'];
    const rows = filtered.map((b) => [
      b.date,
      formatMinuteToTime(b.minuteOfDay),
      b.cameraName,
      b.title,
      b.tag,
      b.durationSec,
      b.note,
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bookmark-log-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(`Exported ${filtered.length} bookmarks to CSV`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
    >
      <div
        className="flex h-[min(600px,88vh)] w-full max-w-[880px] flex-col border border-[#3e4856] bg-[#1e242c] text-[#e6edf3] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex h-9 shrink-0 items-center justify-between border-b border-[#343e4a] bg-[#252c36] px-3 text-[12px] font-medium">
          <span className="flex items-center gap-2">
            <Bookmark size={14} className="text-[#2ea8e6]" />
            Bookmark Log (Ctrl+B) - MediaScope Client
          </span>
          <button onClick={onClose} className="text-[#9aa7b5] hover:text-white cursor-pointer">
            <X size={15} />
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-2 border-b border-[#343e4a] bg-[#202630] p-3">
          <div className="flex h-8 flex-1 items-center gap-2 bg-[#151a20] border border-[#3a4554] px-2.5">
            <Search size={13} className="text-[#7c8a9a]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search bookmarks by title, camera, tag, or note..."
              className="flex-1 bg-transparent text-[12px] text-white outline-none"
            />
          </div>
          <button
            onClick={exportCsv}
            className="flex h-8 items-center gap-1.5 border border-[#3a4554] bg-[#2a333f] px-3 text-[11px] text-white hover:border-[#2ea8e6] cursor-pointer"
          >
            <Download size={12} />
            Export CSV
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-auto vms-scroll">
          <table className="w-full text-left border-collapse text-[12px]">
            <thead>
              <tr className="sticky top-0 border-b border-[#343e4a] bg-[#222933] text-[#9aa7b5]">
                <th className="py-2 px-3">Date / Time</th>
                <th className="py-2 px-3">Camera</th>
                <th className="py-2 px-3">Title</th>
                <th className="py-2 px-3">Tag</th>
                <th className="py-2 px-3">Length</th>
                <th className="py-2 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#2a333f]">
              {filtered.map((b) => (
                <tr key={b.id} className="hover:bg-[#252d38]">
                  <td className="py-2 px-3 font-mono-tech text-[11px] text-[#9aa7b5] whitespace-nowrap">
                    {b.date} {formatMinuteToTime(b.minuteOfDay)}
                  </td>
                  <td className="py-2 px-3 text-[#42b3ec]">{b.cameraName}</td>
                  <td className="py-2 px-3">
                    <div className="font-medium text-white">{b.title}</div>
                    {b.note && <div className="text-[11px] text-[#8f9eae]">{b.note}</div>}
                  </td>
                  <td className="py-2 px-3 text-[11px] text-[#c5d0dc]">{b.tag}</td>
                  <td className="py-2 px-3 font-mono-tech text-[11px] text-[#9aa7b5]">
                    {b.durationSec}s
                  </td>
                  <td className="py-2 px-3 text-right whitespace-nowrap">
                    <button
                      onClick={() => {
                        onJumpToBookmark(b);
                        onClose();
                      }}
                      className="mr-1.5 inline-flex h-6 items-center gap-1 border border-[#3a4554] bg-[#2a333f] px-2 text-[10px] text-white hover:border-[#2ea8e6] cursor-pointer"
                    >
                      <Play size={10} />
                      Play
                    </button>
                    <button
                      onClick={() => onDeleteBookmark(b.id)}
                      className="inline-flex h-6 items-center text-[#7c8a9a] hover:text-red-400 cursor-pointer"
                      title="Delete bookmark"
                    >
                      <Trash2 size={13} />
                    </button>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[#7c8a9a]">
                    No bookmarks found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
