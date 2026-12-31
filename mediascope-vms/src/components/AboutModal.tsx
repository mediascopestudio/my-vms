import React from 'react';
import { BookOpen, X } from 'lucide-react';

interface AboutModalProps {
  onClose: () => void;
}

export function AboutModal({ onClose }: AboutModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[540px] border border-[#3e4856] bg-[#262d35] text-[#e6edf3] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex h-8 items-center justify-between bg-[#eef2f6] px-2.5 text-[#18202a] select-none">
          <div className="flex items-center gap-2 text-[12px] font-medium">
            <img
              src="/assets/aistudio/MediaScope_VMS_Surveillance_Icon_deb84c61.png"
              alt="MediaScope VMS"
              className="h-4 w-4 rounded-sm object-cover"
            />
            <span>About & User Guide - MediaScope VMS</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-6 w-6 items-center justify-center hover:bg-red-500 hover:text-white cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>

        <div className="p-5 space-y-4 text-[12px]">
          <div className="flex items-center gap-3 border-b border-[#343e4a] pb-3">
            <img
              src="/assets/aistudio/MediaScope_VMS_Surveillance_Icon_deb84c61.png"
              alt="MediaScope VMS"
              className="h-14 w-14 rounded-lg object-cover shrink-0 shadow-md"
            />
            <div>
              <div className="text-[15px] font-semibold text-white">MediaScope VMS Client</div>
              <div className="text-[11px] font-mono-tech text-[#93a1b2]">
                Version 6.1.0 · Windows PC Desktop & Multi-Brand IP/ONVIF VMS
              </div>
            </div>
          </div>

          <section className="space-y-1.5">
            <div className="flex items-center gap-1.5 font-medium text-white">
              <BookOpen size={13} className="text-[#2ea8e6]" />
              Keyboard Shortcuts
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[11px] text-[#cbd5e1] bg-[#1b2129] border border-[#343e4a] p-2.5 font-mono-tech">
              <span>Ctrl+Shift+C</span><span className="text-[#93a1b2]">Connect to Server</span>
              <span>Ctrl+K</span><span className="text-[#93a1b2]">Search cameras</span>
              <span>Space</span><span className="text-[#93a1b2]">Play / Pause playback</span>
              <span>L</span><span className="text-[#93a1b2]">Jump to Live</span>
              <span>F</span><span className="text-[#93a1b2]">Fullscreen video wall</span>
              <span>F1</span><span className="text-[#93a1b2]">Open this guide</span>
              <span>Alt+R</span><span className="text-[#93a1b2]">Screen recording</span>
              <span>Esc</span><span className="text-[#93a1b2]">Close dialog / Exit solo</span>
            </div>
          </section>

          <section className="space-y-1.5">
            <div className="font-medium text-white">PC Companion Backend Folder</div>
            <p className="text-[11px] text-[#b4c2d1] leading-relaxed">
              Starter files for live RTSP cameras, ONVIF discovery, recording segments, PostgreSQL
              storage, and FFmpeg exports are included in the{' '}
              <span className="font-mono-tech text-[#2ea8e6]">pc-server/</span> folder of this
              project. Run it on your local PC alongside <span className="font-mono-tech">go2rtc</span>{' '}
              and connect optionally via <span className="text-white">Menu → Connect to Server...</span>
            </p>
          </section>

          <div className="flex justify-end border-t border-[#343e4a] pt-3">
            <button
              type="button"
              onClick={onClose}
              className="h-8 min-w-[82px] bg-[#2ea8e6] px-4 text-[12px] font-medium text-white hover:bg-[#38b4f2] cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
