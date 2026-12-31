import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Crosshair,
  Loader2,
  ScanSearch,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  blobToResizedJpeg,
  captureCameraTileFrame,
  cropDataUrl,
  imageUrlToCaptured,
  type CapturedImage,
} from '../utils/frameCapture';
import type { CameraItem } from '../types/vms';

export interface AiSearchMatch {
  cameraId: number;
  confidence: number;
  matchedBy: string[];
  summary: string;
  xPct: number;
  yPct: number;
  wPct: number;
  hPct: number;
}

interface AiVisualSearchModalProps {
  open: boolean;
  cameras: CameraItem[];
  sourceCamera: CameraItem | null;
  clockLabel: string;
  initialSnapshot?: CapturedImage | null;
  onClose: () => void;
  onMatchesFound?: (matches: AiSearchMatch[]) => void;
  onJumpToMatch: (match: AiSearchMatch) => void;
}

const MATCH_MODES: Array<{ id: 'face' | 'clothing' | 'color' | 'object'; label: string }> = [
  { id: 'face', label: 'Face' },
  { id: 'clothing', label: 'Clothing' },
  { id: 'color', label: 'Color' },
  { id: 'object', label: 'Object' },
];

export function AiVisualSearchModal({
  open,
  cameras,
  sourceCamera,
  clockLabel,
  initialSnapshot = null,
  onClose,
  onMatchesFound,
  onJumpToMatch,
}: AiVisualSearchModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cropImgWrapRef = useRef<HTMLDivElement>(null);

  const [reference, setReference] = useState<CapturedImage | null>(initialSnapshot);
  const [cropRect, setCropRect] = useState<{
    startX: number;
    startY: number;
    currX: number;
    currY: number;
  } | null>(null);
  const [matchModes, setMatchModes] = useState<Array<'face' | 'clothing' | 'color' | 'object'>>([
    'face',
    'clothing',
    'color',
    'object',
  ]);
  const [notes, setNotes] = useState('');
  const [searching, setSearching] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [referenceSummary, setReferenceSummary] = useState('');
  const [matches, setMatches] = useState<AiSearchMatch[]>([]);
  const [candidatePreviews, setCandidatePreviews] = useState<Record<number, string>>({});
  const [hasSearched, setHasSearched] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setHasSearched(false);
    setMatches([]);
    setReferenceSummary('');
    if (initialSnapshot) {
      setReference(initialSnapshot);
    } else if (sourceCamera) {
      const snap = captureCameraTileFrame(sourceCamera.id);
      if (snap) {
        setReference(snap);
      } else if (sourceCamera.imageUrl) {
        void imageUrlToCaptured(sourceCamera.imageUrl).then((img) => {
          if (img) setReference(img);
        });
      }
    }
  }, [open, initialSnapshot, sourceCamera]);

  if (!open) return null;

  const toggleMode = (mode: 'face' | 'clothing' | 'color' | 'object') => {
    setMatchModes((prev) =>
      prev.includes(mode)
        ? prev.length > 1
          ? prev.filter((m) => m !== mode)
          : prev
        : [...prev, mode]
    );
  };

  const handleCaptureSource = async () => {
    setErrorMsg(null);
    if (!sourceCamera) {
      setErrorMsg('Select an active camera first.');
      return;
    }
    const snap = captureCameraTileFrame(sourceCamera.id);
    if (snap) {
      setReference(snap);
      return;
    }
    if (sourceCamera.imageUrl) {
      const fromUrl = await imageUrlToCaptured(sourceCamera.imageUrl);
      if (fromUrl) {
        setReference(fromUrl);
        return;
      }
    }
    setErrorMsg('Unable to capture this camera frame (try uploading a snapshot image).');
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    const img = await blobToResizedJpeg(file);
    if (img) {
      setReference(img);
    } else {
      setErrorMsg('Could not read the selected image file.');
    }
    e.target.value = '';
  };

  const handleCropDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!reference || !cropImgWrapRef.current || e.button !== 0) return;
    e.preventDefault();
    const r = cropImgWrapRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - r.top) / r.height) * 100));
    e.currentTarget.setPointerCapture(e.pointerId);
    setCropRect({ startX: x, startY: y, currX: x, currY: y });
  };

  const handleCropMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!cropRect || !cropImgWrapRef.current) return;
    const r = cropImgWrapRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - r.top) / r.height) * 100));
    setCropRect({ ...cropRect, currX: x, currY: y });
  };

  const handleCropUp = async (e: React.PointerEvent<HTMLDivElement>) => {
    if (!cropRect || !reference) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const w = Math.abs(cropRect.currX - cropRect.startX);
    const h = Math.abs(cropRect.currY - cropRect.startY);
    const cx = (cropRect.startX + cropRect.currX) / 2;
    const cy = (cropRect.startY + cropRect.currY) / 2;
    setCropRect(null);
    if (w > 6 && h > 6) {
      const cropped = await cropDataUrl(reference.dataUrl, {
        xPct: cx,
        yPct: cy,
        wPct: w,
        hPct: h,
      });
      if (cropped) setReference(cropped);
    }
  };

  const runSearch = async () => {
    if (!reference) {
      setErrorMsg('Capture a snapshot from playback or upload an image first.');
      return;
    }
    setSearching(true);
    setErrorMsg(null);
    setHasSearched(false);
    setMatches([]);

    try {
      const previews: Record<number, string> = {};
      const candidates: Array<{
        cameraId: number;
        cameraName: string;
        timestampLabel: string;
        image: { mimeType: string; data: string };
      }> = [];

      const onlineCams = cameras.filter((c) => c.online).slice(0, 12);
      for (const cam of onlineCams) {
        let cap = captureCameraTileFrame(cam.id);
        if (!cap && cam.imageUrl) {
          cap = await imageUrlToCaptured(cam.imageUrl);
        }
        if (cap) {
          previews[cam.id] = cap.dataUrl;
          candidates.push({
            cameraId: cam.id,
            cameraName: cam.name,
            timestampLabel: clockLabel || 'LIVE',
            image: { mimeType: cap.mimeType, data: cap.data },
          });
        }
      }

      setCandidatePreviews(previews);

      if (candidates.length === 0) {
        setErrorMsg('No readable online camera frames were available to scan.');
        setSearching(false);
        return;
      }

      const res = await fetch('/api/ai/visual-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          referenceImage: { mimeType: reference.mimeType, data: reference.data },
          candidates,
          matchModes,
          notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'AI search failed.');
        setSearching(false);
        return;
      }
      const found: AiSearchMatch[] = Array.isArray(data.matches) ? data.matches : [];
      setReferenceSummary(String(data.referenceSummary || ''));
      setMatches(found);
      setHasSearched(true);
      if (found.length > 0) {
        onMatchesFound?.(found);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach AI search service.');
    } finally {
      setSearching(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex h-[min(680px,90vh)] w-[min(980px,96vw)] flex-col overflow-hidden border border-[#3a4654] bg-[#181e26] text-[#dce5ef] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#2c3542] bg-[#1e252f] px-4 py-2.5">
          <div className="flex items-center gap-2">
            <ScanSearch size={16} className="text-[#38bdf8]" />
            <span className="text-[13px] font-semibold text-white">
              AI Find Person / Object Across All Cameras
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center text-[#9cb0c4] hover:bg-white/10 hover:text-white cursor-pointer"
            aria-label="Close AI Search"
          >
            <X size={15} />
          </button>
        </div>

        {/* Body: Left Reference Snapshot + Criteria | Right Matches */}
        <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[360px_1fr]">
          {/* Left Panel */}
          <div className="flex flex-col gap-3 overflow-y-auto border-b border-[#2c3542] bg-[#151a22] p-4 md:border-b-0 md:border-r">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#90a3b7]">
                Reference Target
              </span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={handleCaptureSource}
                  className="flex h-6 items-center gap-1 border border-[#3a4858] bg-[#212a35] px-2 text-[10px] text-[#e2eaf3] hover:border-[#38bdf8] cursor-pointer"
                  title="Capture current frame from selected camera"
                >
                  <Camera size={11} />
                  Snapshot
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex h-6 items-center gap-1 border border-[#3a4858] bg-[#212a35] px-2 text-[10px] text-[#e2eaf3] hover:border-[#38bdf8] cursor-pointer"
                  title="Upload a reference photo from PC"
                >
                  <Upload size={11} />
                  Upload
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleUpload}
                  className="hidden"
                />
              </div>
            </div>

            {/* Interactive Reference Crop Box */}
            <div
              ref={cropImgWrapRef}
              onPointerDown={handleCropDown}
              onPointerMove={handleCropMove}
              onPointerUp={handleCropUp}
              onPointerCancel={handleCropUp}
              className="relative flex aspect-video w-full items-center justify-center overflow-hidden border border-[#2f3946] bg-black select-none cursor-crosshair"
            >
              {reference ? (
                <>
                  <img
                    src={reference.dataUrl}
                    alt="Reference snapshot"
                    draggable={false}
                    className="h-full w-full object-contain"
                  />
                  {cropRect && (
                    <div
                      style={{
                        left: `${Math.min(cropRect.startX, cropRect.currX)}%`,
                        top: `${Math.min(cropRect.startY, cropRect.currY)}%`,
                        width: `${Math.abs(cropRect.currX - cropRect.startX)}%`,
                        height: `${Math.abs(cropRect.currY - cropRect.startY)}%`,
                      }}
                      className="pointer-events-none absolute border-2 border-[#38bdf8] bg-[#38bdf8]/20"
                    />
                  )}
                </>
              ) : (
                <div className="flex flex-col items-center gap-1.5 text-[11px] text-[#6d7f93]">
                  <Camera size={22} />
                  <span>Capture a snapshot or upload a photo</span>
                </div>
              )}
            </div>
            {reference && (
              <p className="-mt-1.5 text-[10px] text-[#7c90a6]">
                Drag on the image above to crop tightly around a face, outfit, or object.
              </p>
            )}

            {/* Match Criteria */}
            <div>
              <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#90a3b7]">
                Match By
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {MATCH_MODES.map((m) => {
                  const active = matchModes.includes(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => toggleMode(m.id)}
                      className={`flex h-7 items-center justify-between border px-2.5 text-[11px] transition-colors cursor-pointer ${
                        active
                          ? 'border-[#38bdf8] bg-[#2ea8e6]/20 text-white'
                          : 'border-[#2f3946] bg-[#1c232d] text-[#8fa1b5] hover:text-white'
                      }`}
                    >
                      <span>{m.label}</span>
                      {active && <Check size={12} className="text-[#38bdf8]" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#90a3b7]">
                Optional Clue
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. blue jacket, white sedan, backpack"
                className="h-8 w-full border border-[#323d4b] bg-[#1c232d] px-2.5 text-[11px] text-white outline-none focus:border-[#38bdf8]"
              />
            </div>

            {errorMsg && (
              <div className="border border-red-500/50 bg-red-950/50 px-2.5 py-2 text-[11px] text-red-200">
                {errorMsg}
              </div>
            )}

            <button
              type="button"
              disabled={searching || !reference}
              onClick={runSearch}
              className="mt-auto flex h-9 w-full items-center justify-center gap-2 border border-[#38bdf8] bg-[#2ea8e6] text-[12px] font-semibold text-[#04111a] hover:bg-[#49b8f0] disabled:opacity-45 cursor-pointer transition-colors"
            >
              {searching ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
              {searching ? 'Scanning All Cameras...' : 'Search All Cameras'}
            </button>
          </div>

          {/* Right Panel: Matches */}
          <div className="flex min-h-0 flex-col p-4 overflow-y-auto">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#90a3b7]">
                Camera Matches {hasSearched ? `(${matches.length})` : ''}
              </span>
              {referenceSummary && (
                <span className="max-w-[60%] truncate text-[10px] text-[#7dd3fc]" title={referenceSummary}>
                  Target: {referenceSummary}
                </span>
              )}
            </div>

            {searching ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 text-[12px] text-[#8fa1b5]">
                <Loader2 size={24} className="animate-spin text-[#38bdf8]" />
                <span>Analyzing frames across all cameras for face, clothing, color, and object matches...</span>
              </div>
            ) : !hasSearched ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center text-[12px] text-[#75889c]">
                <ScanSearch size={30} className="text-[#3e4c5c]" />
                <p className="max-w-[340px]">
                  Capture a snapshot from playback or upload a reference image, choose what to match, and search every camera at once.
                </p>
              </div>
            ) : matches.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center text-[12px] text-[#8fa1b5]">
                <span>No strong matches found across the current camera frames.</span>
                <span className="text-[11px] text-[#6d7f93]">
                  Try cropping closer around the person or adjusting the match criteria.
                </span>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <div className="border border-emerald-500/40 bg-emerald-950/40 px-2.5 py-1.5 text-[11px] text-emerald-200">
                  Auto-added {new Set(matches.map((m) => m.cameraId)).size} matching camera
                  {new Set(matches.map((m) => m.cameraId)).size === 1 ? '' : 's'} to the playback layout so you can trace where the target passed.
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {matches.map((m, idx) => {
                  const cam = cameras.find((c) => c.id === m.cameraId);
                  const preview = candidatePreviews[m.cameraId] || cam?.imageUrl;
                  return (
                    <div
                      key={`${m.cameraId}-${idx}`}
                      className="flex flex-col overflow-hidden border border-[#2f3a47] bg-[#141920] hover:border-[#38bdf8] transition-colors"
                    >
                      <div className="relative aspect-video w-full overflow-hidden bg-black">
                        {preview && (
                          <img
                            src={preview}
                            alt={cam?.name || `Camera ${m.cameraId}`}
                            className="h-full w-full object-cover"
                          />
                        )}
                        <div
                          style={{
                            left: `${Math.max(0, m.xPct - m.wPct / 2)}%`,
                            top: `${Math.max(0, m.yPct - m.hPct / 2)}%`,
                            width: `${Math.max(8, Math.min(95, m.wPct))}%`,
                            height: `${Math.max(8, Math.min(95, m.hPct))}%`,
                          }}
                          className="pointer-events-none absolute border-2 border-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.5)]"
                        />
                        <span className="absolute right-1.5 top-1.5 bg-emerald-500 px-1.5 py-0.5 font-mono-tech text-[10px] font-bold text-[#04140c]">
                          {Math.round(m.confidence)}%
                        </span>
                      </div>
                      <div className="flex flex-1 flex-col gap-1.5 p-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-[12px] font-semibold text-white">
                            {cam?.name || `Camera ${m.cameraId}`}
                          </span>
                          <span className="shrink-0 font-mono-tech text-[10px] text-[#7dd3fc]">
                            {clockLabel || 'LIVE'}
                          </span>
                        </div>
                        <p className="text-[11px] leading-snug text-[#9eb0c3]">{m.summary}</p>
                        <div className="mt-auto flex items-center justify-between gap-2 pt-1">
                          <div className="flex flex-wrap gap-1">
                            {m.matchedBy.slice(0, 3).map((tag) => (
                              <span
                                key={tag}
                                className="border border-[#334252] bg-[#1e2732] px-1.5 py-0.5 text-[9px] uppercase text-[#a8bcd1]"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() => onJumpToMatch(m)}
                            className="flex h-6 shrink-0 items-center gap-1 bg-[#2ea8e6] px-2 text-[10px] font-semibold text-[#04111a] hover:bg-[#52bef5] cursor-pointer"
                          >
                            <Crosshair size={11} />
                            Jump & Track
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
