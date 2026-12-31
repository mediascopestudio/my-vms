import React, { useState } from 'react';
import { HelpCircle, Info, Settings, X } from 'lucide-react';
import { THEME_OPTIONS } from '../data/seedData';
import type { AspectRatioMode, LocalSettings, VmsSettings } from '../types/vms';

interface LocalSettingsModalProps {
  localSettings: LocalSettings;
  settings: VmsSettings;
  onSaveLocal: (next: LocalSettings) => void;
  onSaveSettings: (patch: Partial<VmsSettings>) => void;
  onResetWorkspace: () => void;
  onClose: () => void;
}

type LocalTab = 'general' | 'look' | 'recording' | 'advanced';

export function LocalSettingsModal({
  localSettings,
  settings,
  onSaveLocal,
  onSaveSettings,
  onResetWorkspace,
  onClose,
}: LocalSettingsModalProps) {
  const [tab, setTab] = useState<LocalTab>('general');
  const [draft, setDraft] = useState<LocalSettings>(localSettings);
  const [uiDraft, setUiDraft] = useState<VmsSettings>(settings);
  const [selectedFolderIdx, setSelectedFolderIdx] = useState<number>(0);
  const [newFolderInput, setNewFolderInput] = useState('');
  const [addingFolder, setAddingFolder] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [dirty, setDirty] = useState(false);

  const patchLocal = (patch: Partial<LocalSettings>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
    setDirty(true);
  };

  const patchUi = (patch: Partial<VmsSettings>) => {
    setUiDraft((prev) => ({ ...prev, ...patch }));
    setDirty(true);
  };

  const handleApply = () => {
    onSaveLocal(draft);
    onSaveSettings(uiDraft);
    setDirty(false);
  };

  const handleOk = () => {
    handleApply();
    onClose();
  };

  const handleAddFolder = () => {
    const val = newFolderInput.trim();
    if (!val) return;
    if (!draft.mediaFolders.includes(val)) {
      patchLocal({ mediaFolders: [...draft.mediaFolders, val] });
      setSelectedFolderIdx(draft.mediaFolders.length);
    }
    setNewFolderInput('');
    setAddingFolder(false);
  };

  const handleRemoveFolder = () => {
    if (draft.mediaFolders.length === 0) return;
    const next = draft.mediaFolders.filter((_, i) => i !== selectedFolderIdx);
    patchLocal({ mediaFolders: next });
    setSelectedFolderIdx(Math.max(0, selectedFolderIdx - 1));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-[660px] flex-col border border-[#3e4856] bg-[#262d35] text-[#e6edf3] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Title Bar */}
        <div className="flex h-8 shrink-0 items-center justify-between bg-[#eef2f6] px-2.5 text-[#18202a] select-none">
          <div className="flex items-center gap-2 text-[12px] font-medium">
            <Settings size={13} className="text-[#2ea8e6]" />
            <span>Local Settings - MediaScope VMS</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setTab('advanced')}
              className="flex h-6 w-6 items-center justify-center hover:bg-black/10 cursor-pointer"
              title="Advanced options"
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

        {/* Horizontal Tabs */}
        <div className="flex shrink-0 items-center border-b border-[#343e4a] bg-[#21272e] px-4">
          {(
            [
              { id: 'general', label: 'General' },
              { id: 'look', label: 'Look and Feel' },
              { id: 'recording', label: 'Screen Recording' },
              { id: 'advanced', label: 'Advanced' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`relative px-3.5 py-2.5 text-[12px] cursor-pointer transition-colors ${
                tab === item.id ? 'text-[#2ea8e6] font-medium' : 'text-[#93a1b2] hover:text-white'
              }`}
            >
              {item.label}
              {tab === item.id && (
                <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#2ea8e6]" />
              )}
            </button>
          ))}
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto vms-scroll px-6 py-5 text-[12px] space-y-5">
          {tab === 'general' && (
            <>
              {/* Local Media Folders */}
              <section className="space-y-2">
                <h3 className="text-[13px] font-medium text-white border-b border-[#343e4a] pb-1">
                  Local Media Folders
                </h3>
                <div className="grid grid-cols-[1fr_92px] gap-3">
                  <div className="min-h-[84px] border border-[#14191f] bg-[#161b21] p-1 space-y-0.5">
                    {draft.mediaFolders.length === 0 ? (
                      <div className="px-2 py-1.5 text-[11px] text-[#677586]">
                        No local media folders configured.
                      </div>
                    ) : (
                      draft.mediaFolders.map((folder, idx) => (
                        <button
                          key={folder}
                          type="button"
                          onClick={() => setSelectedFolderIdx(idx)}
                          className={`w-full px-2 py-1 text-left text-[11px] font-mono-tech truncate cursor-pointer ${
                            idx === selectedFolderIdx
                              ? 'bg-[#2ea8e6]/25 text-white'
                              : 'text-[#cbd5e1] hover:bg-white/5'
                          }`}
                        >
                          {folder}
                        </button>
                      ))
                    )}
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <button
                      type="button"
                      onClick={() => setAddingFolder(true)}
                      className="h-7 border border-[#3e4856] bg-[#333c48] text-[12px] hover:bg-[#3d4756] cursor-pointer"
                    >
                      Add...
                    </button>
                    <button
                      type="button"
                      disabled={draft.mediaFolders.length === 0}
                      onClick={handleRemoveFolder}
                      className="h-7 border border-[#3e4856] bg-[#333c48] text-[12px] hover:bg-[#3d4756] disabled:opacity-40 cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </div>
                {addingFolder && (
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      autoFocus
                      value={newFolderInput}
                      onChange={(e) => setNewFolderInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleAddFolder();
                        if (e.key === 'Escape') setAddingFolder(false);
                      }}
                      placeholder="e.g. D:\CCTV\Exports"
                      className="h-7 flex-1 border border-[#2ea8e6] bg-[#161b21] px-2 text-[11px] font-mono-tech text-white outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleAddFolder}
                      className="h-7 bg-[#2ea8e6] px-3 text-[11px] font-medium text-white cursor-pointer"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddingFolder(false)}
                      className="h-7 border border-[#3e4856] bg-[#333c48] px-3 text-[11px] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </section>

              {/* Audio Input */}
              <section className="space-y-2.5">
                <h3 className="text-[13px] font-medium text-white border-b border-[#343e4a] pb-1">
                  Audio Input
                </h3>
                <div className="grid grid-cols-[110px_1fr] items-center gap-2.5">
                  <label className="text-right text-[#93a1b2]">First Source</label>
                  <select
                    value={draft.audioInputPrimary}
                    onChange={(e) => patchLocal({ audioInputPrimary: e.target.value })}
                    className="h-8 border border-[#14191f] bg-[#161b21] px-2.5 text-[12px] text-[#e6edf3] outline-none"
                  >
                    <option value="Auto (Default Microphone)">Auto (Default Microphone)</option>
                    <option value="Disabled">Disabled</option>
                  </select>
                  <label className="text-right text-[#93a1b2]">Second Source</label>
                  <select
                    value={draft.audioInputSecondary}
                    onChange={(e) => patchLocal({ audioInputSecondary: e.target.value })}
                    className="h-8 border border-[#14191f] bg-[#161b21] px-2.5 text-[12px] text-[#e6edf3] outline-none"
                  >
                    <option value="Auto (None)">Auto (None)</option>
                    <option value="Auto (Default Microphone)">Auto (Default Microphone)</option>
                  </select>
                  <div />
                  <label className="flex items-center gap-2 text-[#d8e1eb] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.muteWhenMicActive}
                      onChange={(e) => patchLocal({ muteWhenMicActive: e.target.checked })}
                      className="accent-[#2ea8e6]"
                    />
                    Mute audio when the mic is active
                  </label>
                </div>
              </section>

              {/* Startup */}
              <section className="space-y-2">
                <h3 className="text-[13px] font-medium text-white border-b border-[#343e4a] pb-1">
                  Startup
                </h3>
                <div className="space-y-1.5 pl-1">
                  <label className="flex items-center gap-2 text-[#d8e1eb] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.runOnBoot}
                      onChange={(e) => patchLocal({ runOnBoot: e.target.checked })}
                      className="accent-[#2ea8e6]"
                    />
                    Run Application when PC Boots up
                  </label>
                  <label className="flex items-center gap-2 text-[#d8e1eb] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.connectPreviousOnStartup}
                      onChange={(e) => patchLocal({ connectPreviousOnStartup: e.target.checked })}
                      className="accent-[#2ea8e6]"
                    />
                    Connect to the previous site on startup
                  </label>
                </div>
              </section>

              {/* Misc */}
              <section className="space-y-2">
                <h3 className="text-[13px] font-medium text-white border-b border-[#343e4a] pb-1">
                  Misc
                </h3>
                <div className="space-y-2 pl-1">
                  <label className="flex items-center gap-2 text-[#d8e1eb] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.autoPauseInactive}
                      onChange={(e) => patchLocal({ autoPauseInactive: e.target.checked })}
                      className="accent-[#2ea8e6]"
                    />
                    <span>Auto Pause Video after</span>
                    <input
                      type="number"
                      min={1}
                      max={180}
                      disabled={!draft.autoPauseInactive}
                      value={draft.autoPauseMinutes}
                      onChange={(e) =>
                        patchLocal({ autoPauseMinutes: Math.max(1, Number(e.target.value) || 15) })
                      }
                      className="h-7 w-14 border border-[#14191f] bg-[#161b21] px-2 text-center font-mono-tech disabled:opacity-40"
                    />
                    <span className={draft.autoPauseInactive ? '' : 'text-[#6c7b8c]'}>
                      Minutes of Inactivity
                    </span>
                  </label>
                  <label className="flex items-center gap-2 text-[#d8e1eb] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.playAudioAllCameras}
                      onChange={(e) => patchLocal({ playAudioAllCameras: e.target.checked })}
                      className="accent-[#2ea8e6]"
                    />
                    Play audio from all cameras on layout
                  </label>
                  <label className="flex items-center gap-2 text-[#d8e1eb] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.restoreWindowConfig}
                      onChange={(e) => patchLocal({ restoreWindowConfig: e.target.checked })}
                      className="accent-[#2ea8e6]"
                    />
                    Automatically restore saved windows configuration
                  </label>
                  <label className="flex items-center gap-2 text-[#d8e1eb] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.allowSleepOnIdle}
                      onChange={(e) => patchLocal({ allowSleepOnIdle: e.target.checked })}
                      className="accent-[#2ea8e6]"
                    />
                    Allow the computer to enter sleep mode on idle
                  </label>
                </div>
              </section>

              <div className="flex items-center gap-2 pt-1 text-[11px] text-[#93a1b2]">
                <Info size={14} className="text-[#2ea8e6] shrink-0" />
                <span>Notifications filters are available in the right Events panel.</span>
              </div>
            </>
          )}

          {tab === 'look' && (
            <section className="space-y-4">
              <div>
                <h3 className="text-[13px] font-medium text-white border-b border-[#343e4a] pb-1 mb-3">
                  Interface Theme
                </h3>
                <div className="grid grid-cols-2 gap-2.5">
                  {THEME_OPTIONS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => patchUi({ theme: t.id })}
                      className={`flex items-center gap-3 border p-2.5 text-left cursor-pointer ${
                        uiDraft.theme === t.id
                          ? 'border-[#2ea8e6] bg-[#2ea8e6]/15'
                          : 'border-[#343e4a] bg-[#1c2229] hover:border-[#4b5868]'
                      }`}
                    >
                      <span
                        className="h-6 w-6 shrink-0 border border-white/20"
                        style={{ backgroundColor: t.swatch }}
                      />
                      <div>
                        <div className="text-[12px] font-medium text-white">{t.name}</div>
                        <div className="text-[10px] font-mono-tech text-[#93a1b2]">{t.accent}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5">
                <h3 className="text-[13px] font-medium text-white border-b border-[#343e4a] pb-1">
                  Video Wall Display
                </h3>
                <div className="grid grid-cols-[150px_1fr] items-center gap-2.5">
                  <label className="text-[#93a1b2]">Default Aspect Ratio</label>
                  <select
                    value={uiDraft.globalAspectRatio}
                    onChange={(e) =>
                      patchUi({ globalAspectRatio: e.target.value as AspectRatioMode })
                    }
                    className="h-8 border border-[#14191f] bg-[#161b21] px-2.5 text-[12px] text-[#e6edf3] outline-none"
                  >
                    <option value="auto">Auto</option>
                    <option value="16:9">16:9</option>
                    <option value="4:3">4:3</option>
                    <option value="1:1">1:1</option>
                    <option value="fill">Fill cell</option>
                  </select>
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={uiDraft.showOsd}
                    onChange={(e) => patchUi({ showOsd: e.target.checked })}
                    className="accent-[#2ea8e6]"
                  />
                  Show camera name & clock overlay on video tiles
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={uiDraft.showFilmstrip}
                    onChange={(e) => patchUi({ showFilmstrip: e.target.checked })}
                    className="accent-[#2ea8e6]"
                  />
                  Show thumbnail strip above playback timeline
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={uiDraft.motionBoxesDefault}
                    onChange={(e) => patchUi({ motionBoxesDefault: e.target.checked })}
                    className="accent-[#2ea8e6]"
                  />
                  Enable motion detection boxes by default
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={uiDraft.showInfoHud}
                    onChange={(e) => patchUi({ showInfoHud: e.target.checked })}
                    className="accent-[#2ea8e6]"
                  />
                  Show stream Info HUD (Alt+I) in bottom-left corner
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.showIpInTree}
                    onChange={(e) => patchLocal({ showIpInTree: e.target.checked })}
                    className="accent-[#2ea8e6]"
                  />
                  Show device IP addresses in Resource Panel
                </label>
              </div>
            </section>
          )}

          {tab === 'recording' && (
            <section className="space-y-3">
              <h3 className="text-[13px] font-medium text-white border-b border-[#343e4a] pb-1">
                Client Screen Recording Defaults
              </h3>
              <div className="grid grid-cols-[140px_1fr] items-center gap-3">
                <label className="text-right text-[#93a1b2]">Format</label>
                <select
                  value={draft.screenRecFormat}
                  onChange={(e) =>
                    patchLocal({ screenRecFormat: e.target.value as 'WebM' | 'MP4' })
                  }
                  className="h-8 border border-[#14191f] bg-[#161b21] px-2.5 text-[12px]"
                >
                  <option value="WebM">WebM (Browser native)</option>
                  <option value="MP4">MP4 (Via PC FFmpeg bridge)</option>
                </select>
                <label className="text-right text-[#93a1b2]">Resolution</label>
                <select
                  value={draft.screenRecResolution}
                  onChange={(e) =>
                    patchLocal({
                      screenRecResolution: e.target.value as LocalSettings['screenRecResolution'],
                    })
                  }
                  className="h-8 border border-[#14191f] bg-[#161b21] px-2.5 text-[12px]"
                >
                  <option value="Native">Native monitor resolution</option>
                  <option value="1920x1080">1920 x 1080 (Full HD)</option>
                  <option value="1280x720">1280 x 720 (HD)</option>
                </select>
                <label className="text-right text-[#93a1b2]">Frame Rate</label>
                <select
                  value={draft.screenRecFps}
                  onChange={(e) =>
                    patchLocal({ screenRecFps: Number(e.target.value) as 15 | 25 | 30 })
                  }
                  className="h-8 border border-[#14191f] bg-[#161b21] px-2.5 text-[12px]"
                >
                  <option value={15}>15 FPS</option>
                  <option value={25}>25 FPS</option>
                  <option value={30}>30 FPS</option>
                </select>
              </div>
              <p className="pt-2 text-[11px] text-[#93a1b2]">
                Start or stop screen recording anytime from the top-left menu or press{' '}
                <span className="font-mono-tech text-white">Alt+R</span>.
              </p>
            </section>
          )}

          {tab === 'advanced' && (
            <section className="space-y-4">
              <div className="space-y-2.5">
                <h3 className="text-[13px] font-medium text-white border-b border-[#343e4a] pb-1">
                  Server Certificate Validation
                </h3>
                <div className="grid grid-cols-[180px_1fr] items-center gap-3">
                  <label className="text-[#93a1b2]">Validation Level</label>
                  <select
                    value={draft.certValidation}
                    onChange={(e) =>
                      patchLocal({
                        certValidation: e.target.value as LocalSettings['certValidation'],
                      })
                    }
                    className="h-8 border border-[#14191f] bg-[#161b21] px-2.5 text-[12px] text-[#e6edf3]"
                  >
                    <option value="disabled">Disabled (skip SSL check)</option>
                    <option value="recommended">Recommended (pin &amp; warn on mismatch)</option>
                    <option value="strict">Strict (require trusted CA certificate)</option>
                  </select>
                </div>
                <p className="text-[11px] text-[#8d99a8]">
                  Matches Nx Witness TLS pinning policy when connecting to remote servers over HTTPS.
                </p>
              </div>

              <div className="space-y-2.5">
                <h3 className="text-[13px] font-medium text-white border-b border-[#343e4a] pb-1">
                  Decoder & Adaptive Streaming
                </h3>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.hardwareDecode}
                    onChange={(e) => patchLocal({ hardwareDecode: e.target.checked })}
                    className="accent-[#2ea8e6]"
                  />
                  Prefer hardware video decoding when available
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={uiDraft.adaptiveEnabled}
                    onChange={(e) => patchUi({ adaptiveEnabled: e.target.checked })}
                    className="accent-[#2ea8e6]"
                  />
                  Auto-switch multi-camera tiles to sub-stream to save bandwidth
                </label>
              </div>

              <div className="space-y-2.5 pt-2">
                <h3 className="text-[13px] font-medium text-white border-b border-[#343e4a] pb-1">
                  Reset Local Browser Workspace
                </h3>
                <p className="text-[11px] text-[#93a1b2]">
                  Restores default demo layouts, cameras, and local settings stored in this browser.
                  Does not delete anything on your PC database.
                </p>
                {!confirmReset ? (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="h-8 border border-red-500/60 bg-red-950/30 px-3 text-[12px] text-red-300 hover:bg-red-900/40 cursor-pointer"
                  >
                    Reset local workspace data
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-amber-300">Confirm reset?</span>
                    <button
                      type="button"
                      onClick={() => {
                        onResetWorkspace();
                        setConfirmReset(false);
                        onClose();
                      }}
                      className="h-7 bg-red-600 px-3 text-[11px] font-medium text-white cursor-pointer"
                    >
                      Yes, Reset
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="h-7 border border-[#3e4856] bg-[#333c48] px-3 text-[11px] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </section>
          )}
        </div>

        {/* Footer Buttons (OK / Apply / Cancel) */}
        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[#343e4a] bg-[#21272e] px-5 py-3">
          <button
            type="button"
            onClick={handleOk}
            className="h-8 min-w-[82px] bg-[#2ea8e6] px-4 text-[12px] font-medium text-white hover:bg-[#38b4f2] cursor-pointer"
          >
            OK
          </button>
          <button
            type="button"
            disabled={!dirty}
            onClick={handleApply}
            className="h-8 min-w-[82px] border border-[#3e4856] bg-[#333c48] px-4 text-[12px] text-[#e6edf3] hover:bg-[#3d4756] disabled:opacity-40 cursor-pointer"
          >
            Apply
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
    </div>
  );
}
