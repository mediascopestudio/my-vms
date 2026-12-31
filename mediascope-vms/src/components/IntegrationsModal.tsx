import React, { useMemo, useState } from 'react';
import { Boxes, Search, X } from 'lucide-react';
import type { IntegrationPlugin } from '../types/vms';

interface IntegrationsModalProps {
  integrations: IntegrationPlugin[];
  acceptApiIntegrations: boolean;
  isAdmin: boolean;
  onSave: (plugins: IntegrationPlugin[], acceptApi: boolean) => void;
  onClose: () => void;
}

export function IntegrationsModal({
  integrations,
  acceptApiIntegrations,
  isAdmin,
  onSave,
  onClose,
}: IntegrationsModalProps) {
  const [tab, setTab] = useState<'integrations' | 'settings'>('integrations');
  const [draft, setDraft] = useState<IntegrationPlugin[]>(integrations);
  const [apiAccept, setApiAccept] = useState(acceptApiIntegrations);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return draft;
    return draft.filter((p) =>
      `${p.name} ${p.vendor} ${p.category}`.toLowerCase().includes(q)
    );
  }, [draft, query]);

  const selected = draft.find((p) => p.id === selectedId) ?? null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
    >
      <div
        className="flex h-[min(620px,90vh)] w-full max-w-[820px] flex-col border border-[#3e4856] bg-[#1e242c] text-[#e6edf3] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex h-9 shrink-0 items-center justify-between border-b border-[#343e4a] bg-[#252c36] px-3 text-[12px] font-medium">
          <span className="flex items-center gap-2">
            <Boxes size={14} className="text-[#2ea8e6]" />
            Manage Integrations - MediaScope Client
          </span>
          <button onClick={onClose} className="text-[#9aa7b5] hover:text-white cursor-pointer">
            <X size={15} />
          </button>
        </div>

        <div className="flex h-10 shrink-0 items-stretch border-b border-[#343e4a] bg-[#202630] px-3 gap-2 text-[13px]">
          {(['integrations', 'settings'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`relative px-3 capitalize cursor-pointer ${
                tab === t ? 'text-[#42b3ec] font-medium' : 'text-[#9aa7b5] hover:text-white'
              }`}
            >
              {t}
              {tab === t && <span className="absolute inset-x-1 bottom-0 h-[2px] bg-[#2ea8e6]" />}
            </button>
          ))}
        </div>

        {tab === 'integrations' ? (
          <div className="grid min-h-0 flex-1 grid-cols-1 sm:grid-cols-[240px_1fr] divide-y sm:divide-y-0 sm:divide-x divide-[#343e4a]">
            <div className="flex min-h-0 flex-col bg-[#1a2028] p-2 gap-2">
              <div className="flex h-8 shrink-0 items-center gap-2 bg-[#12171d] border border-[#3a4554] px-2">
                <Search size={13} className="text-[#7c8a9a]" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search"
                  className="flex-1 bg-transparent text-[12px] text-white outline-none"
                />
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto vms-scroll space-y-0.5">
                {filtered.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => setSelectedId(p.id)}
                    className={`flex w-full items-center justify-between px-2.5 py-2 text-left text-[12px] cursor-pointer ${
                      selectedId === p.id
                        ? 'bg-[#1a394e] text-white'
                        : 'text-[#c5d0dc] hover:bg-[#252d38]'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Boxes size={13} className={p.enabled ? 'text-[#2ea8e6]' : 'text-[#6c7886]'} />
                      <span className="truncate">{p.name}</span>
                    </span>
                    {p.enabled && (
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                    )}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col p-6 overflow-y-auto vms-scroll">
              {selected ? (
                <div className="space-y-4 max-w-[460px] text-[12px]">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-[16px] font-semibold text-white">{selected.name}</h3>
                      <div className="text-[11px] text-[#8f9eae]">
                        {selected.vendor} · {selected.category} · v{selected.version}
                      </div>
                    </div>
                    <label className="flex items-center gap-2 cursor-pointer text-[12px]">
                      <input
                        type="checkbox"
                        disabled={!isAdmin}
                        checked={selected.enabled}
                        onChange={() =>
                          setDraft((prev) =>
                            prev.map((x) =>
                              x.id === selected.id ? { ...x, enabled: !x.enabled } : x
                            )
                          )
                        }
                        className="h-4 w-4 accent-[#2ea8e6]"
                      />
                      <span className={selected.enabled ? 'text-emerald-400 font-medium' : 'text-[#9aa7b5]'}>
                        {selected.enabled ? 'Enabled' : 'Disabled'}
                      </span>
                    </label>
                  </div>

                  <p className="text-[#c5d0dc] leading-relaxed">{selected.description}</p>

                  <div>
                    <label className="mb-1 block text-[#9aa7b5]">Plugin Endpoint / Webhook URL</label>
                    <input
                      disabled={!isAdmin}
                      value={selected.apiEndpoint ?? ''}
                      onChange={(e) =>
                        setDraft((prev) =>
                          prev.map((x) =>
                            x.id === selected.id ? { ...x, apiEndpoint: e.target.value } : x
                          )
                        )
                      }
                      placeholder="https://localhost:7001/plugins/..."
                      className="h-8 w-full bg-[#151a20] border border-[#3a4554] px-2.5 font-mono-tech text-[11px] text-white disabled:opacity-60"
                    />
                  </div>
                </div>
              ) : (
                <div className="flex flex-1 flex-col items-center justify-center text-center text-[#7c8a9a] px-6">
                  <Boxes size={46} className="mb-3 opacity-35" />
                  <p className="text-[13px] max-w-[300px]">
                    Integrations allow the seamless utilization of video analytics on various devices from the VMS.
                  </p>
                  <p className="mt-1 text-[12px] text-[#667382]">
                    Select an Integration to begin configuring its parameters.
                  </p>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 p-5 text-[13px]">
            <label className="flex items-center gap-2.5 cursor-pointer text-[#e6edf3]">
              <input
                type="checkbox"
                disabled={!isAdmin}
                checked={apiAccept}
                onChange={(e) => setApiAccept(e.target.checked)}
                className="h-4 w-4 accent-[#2ea8e6]"
              />
              Accept API Integrations registration requests
            </label>
            <p className="mt-2 pl-6 text-[11px] text-[#8f9eae]">
              Allows external analytics engines and camera plugins to request registration over the local MediaScope API.
            </p>
          </div>
        )}

        <div className="flex h-12 shrink-0 items-center justify-end gap-2 border-t border-[#343e4a] bg-[#202630] px-4 text-[12px]">
          {isAdmin && (
            <>
              <button
                onClick={() => {
                  onSave(draft, apiAccept);
                  onClose();
                }}
                className="h-8 min-w-[78px] bg-[#2ea8e6] font-semibold text-white hover:bg-[#3cb7f5] cursor-pointer"
              >
                OK
              </button>
              <button
                onClick={() => onSave(draft, apiAccept)}
                className="h-8 min-w-[78px] border border-[#3a4554] bg-[#2a333f] text-white cursor-pointer"
              >
                Apply
              </button>
            </>
          )}
          <button
            onClick={onClose}
            className="h-8 min-w-[78px] border border-[#3a4554] bg-[#2a333f] text-white cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
