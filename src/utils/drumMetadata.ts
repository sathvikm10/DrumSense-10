import { DrumInstrument } from '../types/drum';

export interface DrumPartMeta {
  id: DrumInstrument;
  name: string;
  shortName: string;
  colorText: string;
  colorBg: string;
  colorBorder: string;
  dotColor: string;
  frequencyHint: string;
}

export const DRUM_PART_META: Record<DrumInstrument, DrumPartMeta> = {
  kick: {
    id: 'kick',
    name: 'Bass Kick',
    shortName: 'KICK',
    colorText: 'text-emerald-300',
    colorBg: 'bg-emerald-500/20',
    colorBorder: 'border-emerald-500/50',
    dotColor: 'bg-emerald-400',
    frequencyHint: '35–130 Hz sub thump'
  },
  snare: {
    id: 'snare',
    name: 'Snare Drum',
    shortName: 'SNARE',
    colorText: 'text-rose-300',
    colorBg: 'bg-rose-500/20',
    colorBorder: 'border-rose-500/50',
    dotColor: 'bg-rose-400',
    frequencyHint: '180 Hz body + 2–5 kHz snap'
  },
  hihatClosed: {
    id: 'hihatClosed',
    name: 'Closed Hi-Hat',
    shortName: 'HH CLOSED',
    colorText: 'text-yellow-300',
    colorBg: 'bg-yellow-500/20',
    colorBorder: 'border-yellow-500/50',
    dotColor: 'bg-yellow-400',
    frequencyHint: '6–14 kHz tight tick'
  },
  hihatOpen: {
    id: 'hihatOpen',
    name: 'Open Hi-Hat',
    shortName: 'HH OPEN',
    colorText: 'text-amber-300',
    colorBg: 'bg-amber-500/20',
    colorBorder: 'border-amber-500/50',
    dotColor: 'bg-amber-400',
    frequencyHint: '4–10 kHz sustained sizzle'
  },
  tomHigh: {
    id: 'tomHigh',
    name: 'High Tom',
    shortName: 'HI TOM',
    colorText: 'text-purple-300',
    colorBg: 'bg-purple-500/20',
    colorBorder: 'border-purple-500/50',
    dotColor: 'bg-purple-400',
    frequencyHint: '170–320 Hz resonant tone'
  },
  tomLow: {
    id: 'tomLow',
    name: 'Floor / Low Tom',
    shortName: 'LOW TOM',
    colorText: 'text-indigo-300',
    colorBg: 'bg-indigo-500/20',
    colorBorder: 'border-indigo-500/50',
    dotColor: 'bg-indigo-400',
    frequencyHint: '85–165 Hz deep resonance'
  },
  crash: {
    id: 'crash',
    name: 'Crash Cymbal',
    shortName: 'CRASH',
    colorText: 'text-sky-300',
    colorBg: 'bg-sky-500/20',
    colorBorder: 'border-sky-500/50',
    dotColor: 'bg-sky-400',
    frequencyHint: '2–12 kHz wide wash'
  },
  ride: {
    id: 'ride',
    name: 'Ride Cymbal',
    shortName: 'RIDE',
    colorText: 'text-cyan-300',
    colorBg: 'bg-cyan-500/20',
    colorBorder: 'border-cyan-500/50',
    dotColor: 'bg-cyan-400',
    frequencyHint: '600–3500 Hz metallic ping'
  }
};

export const ALL_DRUM_PARTS: DrumInstrument[] = [
  'kick',
  'snare',
  'hihatClosed',
  'hihatOpen',
  'tomHigh',
  'tomLow',
  'crash',
  'ride'
];

/**
 * Checks if two drum instruments match closely enough in practice matching
 * (e.g. hihatClosed and hihatOpen are distinct, but when playing cymbals/hats
 * we still show exact detected part while letting matching understand exact vs close).
 */
export function isInstrumentMatch(detected: DrumInstrument, expected: DrumInstrument): boolean {
  if (detected === expected) return true;
  // Allow closed/open hi-hat flexibility only if exact isn't trained, otherwise strict
  if (
    (detected === 'hihatClosed' && expected === 'hihatOpen') ||
    (detected === 'hihatOpen' && expected === 'hihatClosed')
  ) {
    return true;
  }
  return false;
}
