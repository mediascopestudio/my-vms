import React, { useState } from 'react';
import { Sliders, Upload, X } from 'lucide-react';
import type { AspectRatioMode, WorkspaceTab } from '../types/vms';

interface LayoutSettingsModalProps {
  tab: WorkspaceTab;
  isAdmin: boolean;
  onSave: (patch: Partial<WorkspaceTab>) => void;
  onClose: () => void;
}

export function LayoutSettingsModal({
  tab,
  isAdmin,
  onSave,
  onClose,
}: LayoutSettingsModalProps) {
  const [name, setName] = useState(tab.name);
  const [cellSpacing, setCellSpacing] = useState(tab.cellSpacing);
  const [aspectRatio, setAspectRatio] = useState<AspectRatioMode>(tab.aspectRatio);
  const [backgroundImage, setBackgroundImage] = useState(tab.backgroundImage);
  const [backgroundOpacity, setBackgroundOpacity] = useState(tab.backgroundOpacity);
  const [isLocked, setIsLocked] = useState(tab.isLocked);
  const [isShared, setIsShared] = useState(tab.isShared);

  const handleUploadBg = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setBackgroundImage(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[460px] border border-[var(--vms-border-strong)] bg-[var(--vms-panel)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--vms-border)] bg-[var(--vms-chrome)] px-4 py-3">
          <div className="flex items-center gap-2">
            <Sliders size={15} className="text-[var(--vms-accent)]" />
            <h2 className="font-display text-[14px] font-semibold text-[var(--vms-text)]">
              Layout Settings
            </h2>
          </div>
          <button onClick={onClose} className="text-[var(--vms-text-muted)] hover:text-[var(--vms-text)] cursor-pointer">
            <X size={16} />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSave({
              name: name.trim() || tab.name,
              cellSpacing,
              aspectRatio,
              backgroundImage,
              backgroundOpacity,
              isLocked,
              isShared: isAdmin ? isShared : tab.isShared,
            });
            onClose();
          }}
          className="p-4 space-y-4 text-[12px]"
        >
          <div>
            <label className="mb-1 block text-[var(--vms-text-muted)]">Layout name</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-9 w-full bg-[var(--vms-canvas)] border border-[var(--vms-border-strong)] px-2.5 text-[var(--vms-text)]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 flex justify-between text-[var(--vms-text-muted)]">
                <span>Camera spacing</span>
                <span className="font-mono-tech">{cellSpacing} px</span>
              </label>
              <input
                type="range"
                min={0}
                max={16}
                value={cellSpacing}
                onChange={(e) => setCellSpacing(Number(e.target.value))}
                className="mt-2 w-full accent-[var(--vms-accent)] cursor-pointer"
              />
            </div>

            <div>
              <label className="mb-1 block text-[var(--vms-text-muted)]">Camera view ratio</label>
              <select
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value as AspectRatioMode)}
                className="h-9 w-full bg-[var(--vms-canvas)] border border-[var(--vms-border-strong)] px-2 text-[var(--vms-text)]"
              >
                <option value="auto">Auto fit</option>
                <option value="16:9">16:9 Widescreen</option>
                <option value="4:3">4:3 Standard</option>
                <option value="1:1">1:1 Square</option>
                <option value="fill">Stretch fill</option>
              </select>
            </div>
          </div>

          <div className="space-y-2 border-t border-[var(--vms-border)] pt-3">
            <label className="block text-[var(--vms-text-muted)]">
              Background image (floorplan or logo URL / upload)
            </label>
            <div className="flex gap-2">
              <input
                value={backgroundImage.startsWith('data:') ? 'Uploaded image' : backgroundImage}
                onChange={(e) => setBackgroundImage(e.target.value)}
                placeholder="https://... or upload an image"
                className="h-9 flex-1 bg-[var(--vms-canvas)] border border-[var(--vms-border-strong)] px-2.5 text-[11px] text-[var(--vms-text)]"
              />
              <label className="flex h-9 shrink-0 cursor-pointer items-center gap-1.5 border border-[var(--vms-border-strong)] bg-[var(--vms-chrome)] px-2.5 text-[11px] text-[var(--vms-text)] hover:border-[var(--vms-accent)]">
                <Upload size={12} />
                Upload
                <input type="file" accept="image/*" onChange={handleUploadBg} className="hidden" />
              </label>
            </div>

            {backgroundImage && (
              <div className="flex items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-2 text-[11px] text-[var(--vms-text-muted)]">
                  <span>Opacity</span>
                  <input
                    type="range"
                    min={0.05}
                    max={0.85}
                    step={0.05}
                    value={backgroundOpacity}
                    onChange={(e) => setBackgroundOpacity(Number(e.target.value))}
                    className="w-28 accent-[var(--vms-accent)]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setBackgroundImage('')}
                  className="text-[11px] text-red-400 hover:underline cursor-pointer"
                >
                  Clear image
                </button>
              </div>
            )}
          </div>

          <div className="space-y-2 border-t border-[var(--vms-border)] pt-3">
            <label className="flex cursor-pointer items-center justify-between py-1">
              <span className="text-[var(--vms-text)]">Lock layout (prevent add/remove/drag)</span>
              <input
                type="checkbox"
                checked={isLocked}
                onChange={(e) => setIsLocked(e.target.checked)}
                className="h-4 w-4 accent-[var(--vms-accent)]"
              />
            </label>
            {isAdmin && (
              <label className="flex cursor-pointer items-center justify-between py-1">
                <span className="text-[var(--vms-text)]">Share layout with all users</span>
                <input
                  type="checkbox"
                  checked={isShared}
                  onChange={(e) => setIsShared(e.target.checked)}
                  className="h-4 w-4 accent-[var(--vms-accent)]"
                />
              </label>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t border-[var(--vms-border)] pt-3">
            <button
              type="button"
              onClick={onClose}
              className="h-8 border border-[var(--vms-border-strong)] bg-[var(--vms-chrome)] px-3.5 text-[var(--vms-text)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-8 bg-[var(--vms-accent)] px-4 font-semibold text-[#061018] hover:brightness-110 cursor-pointer"
            >
              Apply settings
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
