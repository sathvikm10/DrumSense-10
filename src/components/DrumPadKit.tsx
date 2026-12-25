import React, { useEffect, useState } from 'react';
import { DrumInstrument } from '../types/drum';
import { drumSynth } from '../utils/audioSynthesizer';
import { audioDetector } from '../utils/audioDetector';

interface DrumPadKitProps {
  onPadHit?: (instrument: DrumInstrument) => void;
  activeMicInstrument?: DrumInstrument | null;
}

interface PadConfig {
  id: DrumInstrument;
  label: string;
  keyLabel: string;
  keyCodes: string[];
  gradient: string;
  sizeClass: string;
  type: 'cymbal' | 'drum';
}

const PADS: PadConfig[] = [
  {
    id: 'crash',
    label: 'Crash',
    keyLabel: 'C',
    keyCodes: ['KeyC', 'c', 'C'],
    gradient: 'from-amber-300 via-yellow-400 to-amber-600',
    sizeClass: 'w-24 h-24 sm:w-28 sm:h-28',
    type: 'cymbal'
  },
  {
    id: 'tomHigh',
    label: 'Hi-Tom',
    keyLabel: 'T',
    keyCodes: ['KeyT', 't', 'T'],
    gradient: 'from-purple-900 via-indigo-950 to-slate-900',
    sizeClass: 'w-24 h-24 sm:w-28 sm:h-28',
    type: 'drum'
  },
  {
    id: 'tomLow',
    label: 'Low Tom',
    keyLabel: 'Y',
    keyCodes: ['KeyY', 'y', 'Y'],
    gradient: 'from-purple-900 via-indigo-950 to-slate-900',
    sizeClass: 'w-26 h-26 sm:w-30 sm:h-30',
    type: 'drum'
  },
  {
    id: 'ride',
    label: 'Ride Cymbal',
    keyLabel: 'R',
    keyCodes: ['KeyR', 'r', 'R'],
    gradient: 'from-amber-200 via-amber-400 to-yellow-600',
    sizeClass: 'w-28 h-28 sm:w-32 sm:h-32',
    type: 'cymbal'
  },
  {
    id: 'hihatClosed',
    label: 'Hi-Hat (Closed)',
    keyLabel: 'H',
    keyCodes: ['KeyH', 'h', 'H'],
    gradient: 'from-yellow-300 via-amber-400 to-amber-600',
    sizeClass: 'w-24 h-24 sm:w-28 sm:h-28',
    type: 'cymbal'
  },
  {
    id: 'hihatOpen',
    label: 'Hi-Hat (Open)',
    keyLabel: 'O',
    keyCodes: ['KeyO', 'o', 'O'],
    gradient: 'from-yellow-200 via-amber-300 to-amber-500',
    sizeClass: 'w-24 h-24 sm:w-28 sm:h-28',
    type: 'cymbal'
  },
  {
    id: 'snare',
    label: 'Snare Drum',
    keyLabel: 'S / D',
    keyCodes: ['KeyS', 's', 'S', 'KeyD', 'd', 'D'],
    gradient: 'from-slate-200 via-slate-300 to-slate-400',
    sizeClass: 'w-32 h-32 sm:w-36 sm:h-36',
    type: 'drum'
  },
  {
    id: 'kick',
    label: 'Bass Kick',
    keyLabel: 'B / Space',
    keyCodes: ['KeyB', 'b', 'B', 'Space'],
    gradient: 'from-emerald-950 via-slate-900 to-black',
    sizeClass: 'w-36 h-36 sm:w-44 sm:h-44',
    type: 'drum'
  }
];

export const DrumPadKit: React.FC<DrumPadKitProps> = ({
  onPadHit,
  activeMicInstrument
}) => {
  const [activePad, setActivePad] = useState<DrumInstrument | null>(null);

  const triggerPad = (inst: DrumInstrument, source: 'pad' | 'keyboard' = 'pad') => {
    drumSynth.playInstrument(inst, undefined, 1.0);
    audioDetector.simulateHit(inst, 1.0, source);
    if (onPadHit) onPadHit(inst);

    setActivePad(inst);
    setTimeout(() => {
      setActivePad(prev => prev === inst ? null : prev);
    }, 120);
  };

  // Keyboard shortcut listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      // Don't trigger if user is typing in an input
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName)) {
        return;
      }

      for (const pad of PADS) {
        if (pad.keyCodes.includes(e.code) || pad.keyCodes.includes(e.key)) {
          e.preventDefault();
          triggerPad(pad.id, 'keyboard');
          break;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 sm:p-6 shadow-2xl">
      <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-800">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <span>Virtual Drum Kit</span>
            <span className="text-xs px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20 font-mono">
              Touch, Click or Hotkeys
            </span>
          </h2>
          <p className="text-xs text-slate-400">
            Real acoustic drum sound synthesis. Hits light up in real-time when detected via microphone!
          </p>
        </div>
      </div>

      {/* Top Row: Cymbals & Toms */}
      <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-6 mb-4 sm:mb-6">
        {/* Crash */}
        {renderPad(PADS[0], activePad, activeMicInstrument, triggerPad)}
        {/* Hi-Tom */}
        {renderPad(PADS[1], activePad, activeMicInstrument, triggerPad)}
        {/* Low-Tom */}
        {renderPad(PADS[2], activePad, activeMicInstrument, triggerPad)}
        {/* Ride */}
        {renderPad(PADS[3], activePad, activeMicInstrument, triggerPad)}
      </div>

      {/* Bottom Row: Hi-Hats, Snare, Kick */}
      <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-8">
        {/* Closed Hat */}
        {renderPad(PADS[4], activePad, activeMicInstrument, triggerPad)}
        {/* Open Hat */}
        {renderPad(PADS[5], activePad, activeMicInstrument, triggerPad)}
        {/* Snare Drum (center centerpiece) */}
        {renderPad(PADS[6], activePad, activeMicInstrument, triggerPad)}
        {/* Bass Kick */}
        {renderPad(PADS[7], activePad, activeMicInstrument, triggerPad)}
      </div>
    </div>
  );
};

function renderPad(
  pad: PadConfig,
  activePad: DrumInstrument | null,
  activeMicInstrument: DrumInstrument | null | undefined,
  onTrigger: (inst: DrumInstrument) => void
) {
  const isTriggered = activePad === pad.id || activeMicInstrument === pad.id;

  return (
    <button
      key={pad.id}
      onClick={() => onTrigger(pad.id)}
      className={`relative rounded-full select-none cursor-pointer flex flex-col items-center justify-center text-center transition-all duration-75 active:scale-95 group focus:outline-none ${pad.sizeClass} ${
        isTriggered
          ? 'scale-105 ring-4 ring-amber-400 shadow-xl shadow-amber-500/40 glow-amber'
          : 'hover:scale-102 hover:shadow-lg hover:shadow-slate-800'
      }`}
    >
      {/* Outer Metal Rim */}
      <div className="absolute inset-0 rounded-full border-4 border-slate-600/80 shadow-inner" />

      {/* Cymbal / Drumhead Surface */}
      <div className={`absolute inset-1 rounded-full bg-gradient-to-br ${pad.gradient} opacity-90 transition-opacity ${
        isTriggered ? 'opacity-100 brightness-125' : ''
      }`}>
        {/* Concentric rings for realism */}
        <div className="absolute inset-2 rounded-full border border-black/20" />
        <div className="absolute inset-4 rounded-full border border-black/15" />
        <div className="absolute inset-7 rounded-full border border-black/10" />
      </div>

      {/* Label and Keycode */}
      <div className="relative z-10 flex flex-col items-center pointer-events-none px-1">
        <span className={`text-[10px] sm:text-xs font-black uppercase tracking-tight ${
          pad.id === 'snare' ? 'text-slate-900' : 'text-slate-100'
        }`}>
          {pad.label}
        </span>
        <span className={`mt-0.5 text-[9px] sm:text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full border shadow-sm ${
          pad.id === 'snare' 
            ? 'bg-slate-900 text-amber-400 border-slate-700' 
            : 'bg-black/70 text-amber-300 border-white/20'
        }`}>
          [{pad.keyLabel}]
        </span>
      </div>
    </button>
  );
}
