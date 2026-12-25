import React from 'react';
import { X, Download, Puzzle, CheckCircle2, Mic, Music, ScrollText, PanelRight } from 'lucide-react';

interface ExtensionModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ExtensionModal: React.FC<ExtensionModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-lg w-full p-6 shadow-2xl relative overflow-hidden">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center">
              <Puzzle className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <h2 className="text-lg font-black text-white">DrumSense Chrome Extension</h2>
              <p className="text-xs text-slate-400">Manifest V3 • Quick Deck & Side Panel</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Included Features */}
        <div className="grid grid-cols-2 gap-2 mb-5 text-xs">
          <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-2.5 flex items-center gap-2 text-slate-200">
            <Mic className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>2048-pt FFT Mic Detection</span>
          </div>
          <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-2.5 flex items-center gap-2 text-slate-200">
            <Music className="w-4 h-4 text-amber-400 shrink-0" />
            <span>8-Pad Synth Drum Kit</span>
          </div>
          <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-2.5 flex items-center gap-2 text-slate-200">
            <PanelRight className="w-4 h-4 text-cyan-400 shrink-0" />
            <span>YouTube Side Panel</span>
          </div>
          <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-2.5 flex items-center gap-2 text-slate-200">
            <ScrollText className="w-4 h-4 text-rose-400 shrink-0" />
            <span>Saved Transcript Log</span>
          </div>
        </div>

        {/* Install Steps */}
        <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 mb-5 space-y-2 text-xs text-slate-300">
          <div className="text-[11px] font-bold uppercase tracking-wider text-amber-400 mb-1">
            Install in 30 Seconds
          </div>
          <div className="flex items-start gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 mt-0.5 shrink-0" />
            <span>Download and unzip <strong className="text-white">drumsense-chrome-extension.zip</strong>.</span>
          </div>
          <div className="flex items-start gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 mt-0.5 shrink-0" />
            <span>Open <span className="font-mono text-amber-300">chrome://extensions</span> and toggle on <strong className="text-white">Developer mode</strong>.</span>
          </div>
          <div className="flex items-start gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 mt-0.5 shrink-0" />
            <span>Click <strong className="text-white">Load unpacked</strong> and select the unzipped folder.</span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="text-[11px] font-mono text-slate-500">
            Alt+Shift+D • Alt+Shift+S
          </span>
          <a
            href="/drumsense-chrome-extension.zip"
            download="drumsense-chrome-extension.zip"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-sm shadow-lg shadow-amber-500/25 transition-transform active:scale-95"
          >
            <Download className="w-4 h-4" />
            <span>Download Extension (.zip)</span>
          </a>
        </div>
      </div>
    </div>
  );
};
