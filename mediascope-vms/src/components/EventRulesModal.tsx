import React, { useMemo, useState } from 'react';
import { BellRing, ListOrdered, Plus, RotateCcw, Search, Trash2, X } from 'lucide-react';
import type { EventRule } from '../types/vms';

interface EventRulesModalProps {
  rules: EventRule[];
  isAdmin: boolean;
  onSaveRules: (next: EventRule[]) => void;
  onResetDefaults: () => void;
  onOpenEventLog: () => void;
  onClose: () => void;
}

const EVENT_OPTIONS = [
  'Camera Disconnected',
  'Motion on Camera',
  'AI Person / Vehicle Detected',
  'Storage Issue',
  'Server Failure',
  'Camera IP Conflict',
  'Network Issue',
  'License Issue',
  'LDAP Sync Issue',
  'Server Certificate Error',
  'Server Started',
  'Services Issue',
  'Server Conflict',
];

const ACTION_OPTIONS = [
  'Show Desktop Notification',
  'Send Email',
  'Send Mobile Notification',
  'Start Recording',
  'Bookmark Event',
  'Play Sound Alert',
  'Open Layout / Alarm Popup',
  'Trigger Webhook / HTTP',
];

const TARGET_OPTIONS = [
  'All Users',
  'Administrators',
  'Administrators, Power Users',
  'Operators',
];

export function EventRulesModal({
  rules,
  isAdmin,
  onSaveRules,
  onResetDefaults,
  onOpenEventLog,
  onClose,
}: EventRulesModalProps) {
  const [draft, setDraft] = useState<EventRule[]>(rules);
  const [query, setQuery] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [newEvent, setNewEvent] = useState(EVENT_OPTIONS[1]);
  const [newSource, setNewSource] = useState('Any Camera');
  const [newAction, setNewAction] = useState(ACTION_OPTIONS[0]);
  const [newTarget, setNewTarget] = useState(TARGET_OPTIONS[0]);
  const [newComment, setNewComment] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return draft;
    return draft.filter((r) =>
      `${r.event} ${r.source} ${r.action} ${r.target} ${r.comment}`.toLowerCase().includes(q)
    );
  }, [draft, query]);

  const addRule = (e: React.FormEvent) => {
    e.preventDefault();
    const created: EventRule = {
      id: `r-${Date.now()}`,
      enabled: true,
      event: newEvent,
      source: newSource.trim() || 'Site',
      action: newAction,
      target: newTarget,
      comment: newComment.trim(),
    };
    setDraft((prev) => [created, ...prev]);
    setNewComment('');
    setShowAdd(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
    >
      <div
        className="flex h-[min(660px,92vh)] w-full max-w-[960px] flex-col border border-[#3e4856] bg-[#1e242c] text-[#e6edf3] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex h-9 shrink-0 items-center justify-between border-b border-[#343e4a] bg-[#252c36] px-3 text-[12px] font-medium">
          <span className="flex items-center gap-2">
            <BellRing size={14} className="text-[#2ea8e6]" />
            Event Rules (Ctrl+E) - MediaScope Client
          </span>
          <button onClick={onClose} className="text-[#9aa7b5] hover:text-white cursor-pointer">
            <X size={15} />
          </button>
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#343e4a] bg-[#202630] p-3">
          {isAdmin ? (
            <button
              onClick={() => setShowAdd((v) => !v)}
              className="flex h-8 items-center gap-1.5 bg-[#2a333f] border border-[#3a4554] px-3 text-[12px] text-white hover:border-[#2ea8e6] cursor-pointer"
            >
              <Plus size={13} />
              Add Rule
            </button>
          ) : (
            <span className="text-[11px] text-[#9aa7b5]">Read-only (Admin required to edit rules)</span>
          )}
          <div className="flex h-8 w-64 items-center gap-2 bg-[#151a20] border border-[#3a4554] px-2.5">
            <Search size={13} className="text-[#7c8a9a]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search rules..."
              className="flex-1 bg-transparent text-[12px] text-white outline-none"
            />
          </div>
        </div>

        {showAdd && isAdmin && (
          <form
            onSubmit={addRule}
            className="grid shrink-0 grid-cols-1 sm:grid-cols-6 gap-2 border-b border-[#343e4a] bg-[#19222c] p-3 text-[11px]"
          >
            <select
              value={newEvent}
              onChange={(e) => setNewEvent(e.target.value)}
              className="h-8 bg-[#12171d] border border-[#3a4554] px-2 text-white"
            >
              {EVENT_OPTIONS.map((o) => <option key={o}>{o}</option>)}
            </select>
            <input
              value={newSource}
              onChange={(e) => setNewSource(e.target.value)}
              placeholder="Source (Site / Camera)"
              className="h-8 bg-[#12171d] border border-[#3a4554] px-2 text-white"
            />
            <select
              value={newAction}
              onChange={(e) => setNewAction(e.target.value)}
              className="h-8 bg-[#12171d] border border-[#3a4554] px-2 text-white"
            >
              {ACTION_OPTIONS.map((o) => <option key={o}>{o}</option>)}
            </select>
            <select
              value={newTarget}
              onChange={(e) => setNewTarget(e.target.value)}
              className="h-8 bg-[#12171d] border border-[#3a4554] px-2 text-white"
            >
              {TARGET_OPTIONS.map((o) => <option key={o}>{o}</option>)}
            </select>
            <input
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              placeholder="Comment"
              className="h-8 bg-[#12171d] border border-[#3a4554] px-2 text-white"
            />
            <button
              type="submit"
              className="h-8 bg-[#2ea8e6] font-semibold text-white hover:bg-[#3cb7f5] cursor-pointer"
            >
              Save Rule
            </button>
          </form>
        )}

        <div className="min-h-0 flex-1 overflow-auto vms-scroll">
          <table className="w-full text-left border-collapse text-[12px]">
            <thead>
              <tr className="sticky top-0 border-b border-[#343e4a] bg-[#222933] text-[#9aa7b5]">
                <th className="py-2 px-3 w-10">On</th>
                <th className="py-2 px-3">Event</th>
                <th className="py-2 px-3">Source</th>
                <th className="py-2 px-3">Action</th>
                <th className="py-2 px-3">Target</th>
                <th className="py-2 px-3">Comment</th>
                {isAdmin && <th className="py-2 px-3 w-12 text-right">Del</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#2a333f]">
              {filtered.map((r) => (
                <tr key={r.id} className="hover:bg-[#252d38]">
                  <td className="py-2 px-3">
                    <input
                      type="checkbox"
                      disabled={!isAdmin}
                      checked={r.enabled}
                      onChange={() =>
                        setDraft((prev) =>
                          prev.map((x) => (x.id === r.id ? { ...x, enabled: !x.enabled } : x))
                        )
                      }
                      className="accent-[#2ea8e6] cursor-pointer"
                    />
                  </td>
                  <td className="py-2 px-3 font-medium text-white">{r.event}</td>
                  <td className="py-2 px-3 text-[#c5d0dc]">{r.source}</td>
                  <td className="py-2 px-3 text-[#42b3ec]">{r.action}</td>
                  <td className="py-2 px-3 text-[#c5d0dc]">{r.target}</td>
                  <td className="py-2 px-3 text-[#8f9eae]">{r.comment || '—'}</td>
                  {isAdmin && (
                    <td className="py-2 px-3 text-right">
                      <button
                        onClick={() => setDraft((prev) => prev.filter((x) => x.id !== r.id))}
                        className="text-[#7c8a9a] hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 size={13} />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex h-12 shrink-0 items-center justify-between border-t border-[#343e4a] bg-[#202630] px-4 text-[12px]">
          <div className="flex items-center gap-3">
            <button
              onClick={onOpenEventLog}
              className="flex items-center gap-1.5 text-[#c5d0dc] hover:text-white cursor-pointer"
            >
              <ListOrdered size={13} />
              Event Log...
            </button>
            {isAdmin && (
              <button
                onClick={() => {
                  onResetDefaults();
                  onClose();
                }}
                className="flex items-center gap-1.5 text-[#c5d0dc] hover:text-amber-300 cursor-pointer"
              >
                <RotateCcw size={13} />
                Reset To Defaults...
              </button>
            )}
          </div>
          <div className="flex gap-2">
            {isAdmin && (
              <button
                onClick={() => {
                  onSaveRules(draft);
                  onClose();
                }}
                className="h-8 min-w-[78px] bg-[#2ea8e6] font-semibold text-white hover:bg-[#3cb7f5] cursor-pointer"
              >
                OK
              </button>
            )}
            <button
              onClick={onClose}
              className="h-8 min-w-[78px] border border-[#3a4554] bg-[#2a333f] text-white cursor-pointer"
            >
              {isAdmin ? 'Cancel' : 'Close'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
