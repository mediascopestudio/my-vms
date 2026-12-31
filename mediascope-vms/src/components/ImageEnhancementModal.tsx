import React, { useMemo, useState } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import type { CameraItem, ImageEnhancement } from '../types/vms';

interface ImageEnhancementModalProps {
  camera: CameraItem;
  onSave: (id: number, enhancement: ImageEnhancement) => void;
  onClose: () => void;
}

const DEFAULT_ENH: ImageEnhancement = {
  enabled: false,
  auto: false,
  gamma: 1.0,
  blackLevel: 0.1,
  whiteLevel: 0.99,
};

export function ImageEnhancementModal({ camera, onSave, onClose }: ImageEnhancementModalProps) {
  const [draft, setDraft] = useState<ImageEnhancement>(camera.imageEnhancement ?? DEFAULT_ENH);

  // Build deterministic histogram curve shaped by gamma/black/white sliders
  const histogramPath = useMemo(() => {
    const pts: string[] = ['M 0 80'];
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      const shifted = Math.max(0, Math.min(1, (t - draft.blackLevel * 0.6) / Math.max(0.2, draft.whiteLevel)));
      const curve = Math.pow(shifted, 1 / Math.max(0.3, draft.gamma));
      const wave =
        Math.exp(-Math.pow((curve - 0.35) / 0.22, 2)) * 58 +
        Math.exp(-Math.pow((curve - 0.72) / 0.18, 2)) * 42 +
        Math.sin(i * 1.9) * 4;
      const y = Math.max(6, Math.min(78, 80 - wave));
      pts.push(`L ${(i * 100) / 40} ${y.toFixed(1)}`);
    }
    pts.push('L 100 80 Z');
    return pts.join(' ');
  }, [draft.blackLevel, draft.gamma, draft.whiteLevel]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[440px] border border-[#3e4856] bg-[#262d35] text-[#e6edf3] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex h-8 items-center justify-between bg-[#eef2f6] px-2.5 text-[12px] font-medium text-[#18202a]">
          <span className="flex items-center gap-1.5">
            <SlidersHorizontal size={13} className="text-[#2ea8e6]" />
            Image Enhancement (Alt+J) - {camera.name}
          </span>
          <button onClick={onClose} className="hover:text-black cursor-pointer">
            <X size={14} />
          </button>
        </div>

        <div className="p-4 space-y-4 text-[12px]">
          <label className="flex items-center gap-2 cursor-pointer text-white">
            <input
              type="checkbox"
              checked={draft.enabled}
              onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })}
              className="accent-[#2ea8e6]"
            />
            Enable image enhancement
          </label>

          <div className={`space-y-3 ${draft.enabled ? '' : 'opacity-45 pointer-events-none'}`}>
            <div className="grid grid-cols-[84px_1fr_54px_auto] items-center gap-2">
              <label className="text-right text-[#93a1b2]">Gamma</label>
              <input
                type="range"
                min={0.4}
                max={2.2}
                step={0.05}
                value={draft.gamma}
                onChange={(e) => setDraft({ ...draft, gamma: Number(e.target.value), auto: false })}
                className="accent-[#2ea8e6]"
              />
              <span className="font-mono-tech text-right text-white">{draft.gamma.toFixed(2)}</span>
              <label className="flex items-center gap-1 text-[11px] text-[#93a1b2] cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.auto}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      auto: e.target.checked,
                      gamma: e.target.checked ? 1.15 : draft.gamma,
                    })
                  }
                  className="accent-[#2ea8e6]"
                />
                Auto
              </label>
            </div>

            <div className="grid grid-cols-[84px_1fr_54px] items-center gap-2">
              <label className="text-right text-[#93a1b2]">Black level</label>
              <input
                type="range"
                min={0}
                max={0.45}
                step={0.01}
                value={draft.blackLevel}
                onChange={(e) => setDraft({ ...draft, blackLevel: Number(e.target.value) })}
                className="accent-[#2ea8e6]"
              />
              <span className="font-mono-tech text-right text-white">
                {draft.blackLevel.toFixed(2)}
              </span>
            </div>

            <div className="grid grid-cols-[84px_1fr_54px] items-center gap-2">
              <label className="text-right text-[#93a1b2]">White level</label>
              <input
                type="range"
                min={0.6}
                max={1.0}
                step={0.01}
                value={draft.whiteLevel}
                onChange={(e) => setDraft({ ...draft, whiteLevel: Number(e.target.value) })}
                className="accent-[#2ea8e6]"
              />
              <span className="font-mono-tech text-right text-white">
                {(draft.whiteLevel * 100).toFixed(1)}
              </span>
            </div>
          </div>

          {/* Histogram Preview */}
          <div className="relative h-24 w-full border border-[#343e4a] bg-[#141a21] overflow-hidden">
            <svg viewBox="0 0 100 80" preserveAspectRatio="none" className="h-full w-full">
              <path d={histogramPath} fill="rgba(46, 168, 230, 0.35)" stroke="#2ea8e6" strokeWidth="0.8" />
            </svg>
            <span className="absolute right-2 top-1.5 font-mono-tech text-[10px] text-[#9fb3c8]">
              Gamma {draft.gamma.toFixed(2)}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-[#343e4a] bg-[#21272e] px-4 py-2.5">
          <button
            type="button"
            onClick={() => setDraft({ ...DEFAULT_ENH, enabled: true })}
            className="h-8 border border-[#3e4856] bg-[#333c48] px-3 text-[12px] hover:bg-[#3d4756] cursor-pointer"
          >
            Restore Defaults
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onSave(camera.id, draft);
                onClose();
              }}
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
