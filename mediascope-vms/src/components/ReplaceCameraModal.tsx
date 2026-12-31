import React, { useState } from 'react';
import { AlertTriangle, ArrowLeftRight, CheckCircle2, X, XCircle } from 'lucide-react';
import type { CameraItem } from '../types/vms';

interface ReplaceCameraModalProps {
  sourceCamera: CameraItem;
  allCameras: CameraItem[];
  onReplace: (sourceId: number, targetId: number) => void;
  onClose: () => void;
}

export function ReplaceCameraModal({
  sourceCamera,
  allCameras,
  onReplace,
  onClose,
}: ReplaceCameraModalProps) {
  const candidates = allCameras.filter(
    (c) =>
      c.id !== sourceCamera.id &&
      c.serverId === sourceCamera.serverId &&
      c.deviceType !== 'NVR' &&
      c.deviceType !== 'DVR'
  );
  const [targetId, setTargetId] = useState<number>(candidates[0]?.id ?? 0);
  const targetCam = candidates.find((c) => c.id === targetId);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[520px] border border-[#3e4856] bg-[#262d35] text-[#e6edf3] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex h-8 items-center justify-between bg-[#eef2f6] px-2.5 text-[12px] font-medium text-[#18202a]">
          <span className="flex items-center gap-1.5">
            <ArrowLeftRight size={13} className="text-[#2ea8e6]" />
            Replace Camera - {sourceCamera.name}
          </span>
          <button onClick={onClose} className="hover:text-black cursor-pointer">
            <X size={14} />
          </button>
        </div>

        <div className="p-5 space-y-4 text-[12px]">
          <div>
            <div className="text-[11px] text-[#93a1b2] mb-1">
              Select replacement single-channel camera on {sourceCamera.serverName}
            </div>
            {candidates.length === 0 ? (
              <div className="border border-amber-600/50 bg-amber-950/30 p-3 text-amber-200 text-[11px]">
                No eligible replacement cameras found on the same server. Add the new camera first,
                then replace the offline one.
              </div>
            ) : (
              <select
                value={targetId}
                onChange={(e) => setTargetId(Number(e.target.value))}
                className="h-9 w-full border border-[#3a4554] bg-[#161b21] px-2.5 text-white outline-none"
              >
                {candidates.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.brand} · {c.address})
                  </option>
                ))}
              </select>
            )}
          </div>

          {targetCam && (
            <div className="border border-[#343e4a] bg-[#1b222a] p-3.5 space-y-2.5 text-[11px]">
              <div className="text-[13px] font-semibold text-white text-center pb-1 border-b border-[#343e4a]">
                Data for Transfer Summary
              </div>

              <div className="flex items-start gap-2 text-emerald-300">
                <CheckCircle2 size={14} className="shrink-0 mt-0.5" />
                <div>
                  <span className="font-medium">Will transfer:</span> Archive history, Camera name (
                  {sourceCamera.name}), General settings, Recording schedule &amp; Access rights.
                </div>
              </div>

              <div className="flex items-start gap-2 text-amber-300">
                <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                <div>
                  <span className="font-medium">Partial transfer:</span> Codec/FPS &amp; PTZ
                  capabilities depend on {targetCam.brand} hardware ({targetCam.hasPtz ? 'PTZ supported' : 'no PTZ'}).
                </div>
              </div>

              <div className="flex items-start gap-2 text-red-300">
                <XCircle size={14} className="shrink-0 mt-0.5" />
                <div>
                  <span className="font-medium">Will not transfer:</span> Motion detection grid &amp;
                  two-way audio calibration.
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-[#343e4a] bg-[#21272e] px-4 py-2.5">
          <button
            type="button"
            disabled={!targetCam}
            onClick={() => {
              if (targetCam) {
                onReplace(sourceCamera.id, targetCam.id);
                onClose();
              }
            }}
            className="h-8 min-w-[100px] bg-[#2ea8e6] px-4 text-[12px] font-medium text-white disabled:opacity-40 cursor-pointer"
          >
            Replace Camera
          </button>
          <button
            type="button"
            onClick={onClose}
            className="h-8 min-w-[78px] border border-[#3e4856] bg-[#333c48] text-[12px] cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
