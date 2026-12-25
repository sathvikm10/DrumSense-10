import React, { useState, useEffect, useRef } from 'react';
import { Play, Square, RotateCcw, Send, Sparkles, Volume2 } from 'lucide-react';
import { DrumInstrument, NoteEvent } from '../types/drum';
import { drumSynth } from '../utils/audioSynthesizer';

interface GrooveSequencerProps {
  onLoadCustomGrooveIntoStudio: (notes: NoteEvent[], bpm: number, title: string) => void;
}

interface TrackDef {
  instrument: DrumInstrument;
  label: string;
  color: string;
}

const TRACKS: TrackDef[] = [
  { instrument: 'crash', label: 'Crash Cymbal', color: 'bg-sky-400' },
  { instrument: 'hihatOpen', label: 'Open Hi-Hat', color: 'bg-amber-300' },
  { instrument: 'hihatClosed', label: 'Closed Hi-Hat', color: 'bg-amber-400' },
  { instrument: 'tomHigh', label: 'High Tom', color: 'bg-purple-400' },
  { instrument: 'snare', label: 'Snare Drum', color: 'bg-rose-500' },
  { instrument: 'kick', label: 'Bass Drum', color: 'bg-emerald-500' },
];

const PRESETS: Record<string, { bpm: number; grid: Record<DrumInstrument, boolean[]> }> = {
  'Rock Classic': {
    bpm: 95,
    grid: {
      crash: [true, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false],
      hihatOpen: [false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, true],
      hihatClosed: [false, false, true, false, true, false, true, false, true, false, true, false, true, false, true, false],
      tomHigh: [false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false],
      snare: [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, false],
      kick: [true, false, false, false, false, false, false, false, true, false, true, false, false, false, false, false],
      tomLow: Array(16).fill(false),
      ride: Array(16).fill(false),
    }
  },
  'Funky Break': {
    bpm: 105,
    grid: {
      crash: Array(16).fill(false),
      hihatOpen: [false, false, false, false, false, false, true, false, false, false, false, false, false, false, true, false],
      hihatClosed: [true, false, true, false, true, false, false, false, true, false, true, false, true, false, false, false],
      tomHigh: Array(16).fill(false),
      snare: [false, false, false, false, true, false, false, false, false, false, false, true, true, false, false, false],
      kick: [true, false, false, true, false, false, false, false, false, true, true, false, false, false, false, false],
      tomLow: Array(16).fill(false),
      ride: Array(16).fill(false),
    }
  },
  'Four on the Floor': {
    bpm: 120,
    grid: {
      crash: [true, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false],
      hihatOpen: [false, false, true, false, false, false, true, false, false, false, true, false, false, false, true, false],
      hihatClosed: [true, false, false, false, true, false, false, false, true, false, false, false, true, false, false, false],
      tomHigh: Array(16).fill(false),
      snare: [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, false],
      kick: [true, false, false, false, true, false, false, false, true, false, false, false, true, false, false, false],
      tomLow: Array(16).fill(false),
      ride: Array(16).fill(false),
    }
  }
};

export const GrooveSequencer: React.FC<GrooveSequencerProps> = ({
  onLoadCustomGrooveIntoStudio
}) => {
  const [bpm, setBpm] = useState<number>(95);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentStep, setCurrentStep] = useState<number>(0);

  // 16-step grid state for all instruments
  const [grid, setGrid] = useState<Record<DrumInstrument, boolean[]>>(PRESETS['Rock Classic'].grid);

  const timerRef = useRef<number | null>(null);

  const toggleCell = (inst: DrumInstrument, step: number) => {
    setGrid(prev => {
      const row = [...prev[inst]];
      row[step] = !row[step];
      return { ...prev, [inst]: row };
    });
    // Audition sound
    if (!grid[inst][step]) {
      drumSynth.playInstrument(inst, undefined, 0.9);
    }
  };

  const handleClear = () => {
    const emptyGrid: Record<DrumInstrument, boolean[]> = {
      crash: Array(16).fill(false),
      hihatOpen: Array(16).fill(false),
      hihatClosed: Array(16).fill(false),
      tomHigh: Array(16).fill(false),
      tomLow: Array(16).fill(false),
      snare: Array(16).fill(false),
      kick: Array(16).fill(false),
      ride: Array(16).fill(false),
    };
    setGrid(emptyGrid);
  };

  const loadPreset = (presetName: string) => {
    if (PRESETS[presetName]) {
      setGrid(PRESETS[presetName].grid);
      setBpm(PRESETS[presetName].bpm);
    }
  };

  // Playback loop
  useEffect(() => {
    if (!isPlaying) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }

    const intervalMs = ((60 / bpm) * 1000) / 4; // 16th note steps

    timerRef.current = window.setInterval(() => {
      setCurrentStep(step => {
        const next = (step + 1) % 16;

        // Play active instruments for this step
        TRACKS.forEach(track => {
          if (grid[track.instrument][next]) {
            drumSynth.playInstrument(track.instrument, undefined, 0.9);
          }
        });

        return next;
      });
    }, intervalMs);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isPlaying, bpm, grid]);

  // Export to practice studio
  const handleExportToStudio = () => {
    const notes: NoteEvent[] = [];
    const secondsPerBeat = 60 / bpm;
    const secondsPerStep = secondsPerBeat / 4;
    const totalMeasures = 4; // generate 4 measures loop of this custom beat

    let noteIdCounter = 0;
    for (let m = 0; m < totalMeasures; m++) {
      const measureStartTime = m * 16 * secondsPerStep;

      for (let s = 0; s < 16; s++) {
        TRACKS.forEach(t => {
          if (grid[t.instrument][s]) {
            notes.push({
              id: `custom_${m}_${s}_${t.instrument}_${noteIdCounter++}`,
              instrument: t.instrument,
              step: s,
              measure: m,
              timeSeconds: measureStartTime + (s * secondsPerStep),
              sticking: t.instrument === 'snare' ? (s % 2 === 0 ? 'R' : 'L') : t.instrument === 'kick' ? 'K' : 'R',
              accent: s === 0 || s === 4 || s === 8 || s === 12
            });
          }
        });
      }
    }

    notes.sort((a, b) => a.timeSeconds - b.timeSeconds);
    onLoadCustomGrooveIntoStudio(notes, bpm, 'Custom Sequencer Beat');
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      
      {/* Header & Controls */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl">
        <div className="flex items-center justify-between flex-wrap gap-4 pb-6 border-b border-slate-800">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-purple-500/10 text-purple-400 border border-purple-500/20 text-xs font-bold mb-1">
              <Sparkles className="w-3.5 h-3.5" />
              <span>16-Step Beat Maker</span>
            </div>
            <h2 className="text-2xl font-black text-white">Groove Sequencer Lab</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Build your own drum pattern, audition it in real time, and export directly into the Practice Studio!
            </p>
          </div>

          {/* Preset Buttons */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs text-slate-400 font-semibold mr-1">Presets:</span>
            {Object.keys(PRESETS).map(name => (
              <button
                key={name}
                onClick={() => loadPreset(name)}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 border border-slate-700 cursor-pointer"
              >
                {name}
              </button>
            ))}
          </div>
        </div>

        {/* 16-Step Sequencer Grid */}
        <div className="py-6 overflow-x-auto">
          <div className="min-w-[680px]">
            {/* Step numbers header */}
            <div className="grid grid-cols-[140px_repeat(16,1fr)] gap-1.5 mb-2 px-1">
              <div className="text-[11px] font-mono font-bold text-slate-500">INSTRUMENT</div>
              {Array.from({ length: 16 }).map((_, i) => (
                <div
                  key={i}
                  className={`text-center font-mono text-[10px] font-bold py-1 rounded ${
                    currentStep === i && isPlaying
                      ? 'bg-amber-500 text-slate-950 shadow-sm shadow-amber-500/50'
                      : i % 4 === 0
                      ? 'text-amber-400 bg-slate-950'
                      : 'text-slate-500'
                  }`}
                >
                  {i + 1}
                </div>
              ))}
            </div>

            {/* Grid rows */}
            <div className="space-y-2">
              {TRACKS.map(track => (
                <div key={track.instrument} className="grid grid-cols-[140px_repeat(16,1fr)] gap-1.5 items-center">
                  {/* Track Label */}
                  <div className="flex items-center justify-between pr-3 text-xs font-bold text-slate-300 font-mono">
                    <span>{track.label}</span>
                    <button
                      onClick={() => drumSynth.playInstrument(track.instrument, undefined, 0.9)}
                      className="p-1 rounded text-slate-500 hover:text-white"
                      title="Audition sound"
                    >
                      <Volume2 className="w-3 h-3" />
                    </button>
                  </div>

                  {/* 16 Step Buttons */}
                  {Array.from({ length: 16 }).map((_, stepIdx) => {
                    const isActive = grid[track.instrument][stepIdx];
                    const isPlayhead = currentStep === stepIdx && isPlaying;

                    return (
                      <button
                        key={stepIdx}
                        onClick={() => toggleCell(track.instrument, stepIdx)}
                        className={`h-9 rounded-lg border transition-all duration-75 cursor-pointer relative ${
                          isActive
                            ? `${track.color} border-white/40 shadow-md`
                            : stepIdx % 4 === 0
                            ? 'bg-slate-950 border-slate-700/80 hover:bg-slate-800'
                            : 'bg-slate-900/60 border-slate-800/80 hover:bg-slate-800'
                        } ${isPlayhead ? 'ring-2 ring-white scale-105 z-10' : ''}`}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Sequencer Toolbar */}
        <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 flex items-center justify-between flex-wrap gap-4">
          {/* BPM & Play Controls */}
          <div className="flex items-center gap-4">
            <button
              onClick={() => setIsPlaying(!isPlaying)}
              className={`px-5 py-2.5 rounded-xl font-black text-sm flex items-center gap-2 cursor-pointer shadow-lg transition-transform active:scale-95 ${
                isPlaying
                  ? 'bg-rose-600 hover:bg-rose-500 text-white'
                  : 'bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950'
              }`}
            >
              {isPlaying ? (
                <>
                  <Square className="w-4 h-4 fill-current" />
                  <span>Stop</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  <span>Play Loop</span>
                </>
              )}
            </button>

            {/* Tempo */}
            <div className="flex items-center gap-2 bg-slate-900 px-3 py-1.5 rounded-xl border border-slate-800">
              <span className="text-xs font-mono font-bold text-slate-400">BPM:</span>
              <input
                type="number"
                min="50"
                max="200"
                value={bpm}
                onChange={(e) => setBpm(Math.max(50, Math.min(200, parseInt(e.target.value) || 95)))}
                className="w-14 bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-xs text-amber-400 font-mono font-bold text-center"
              />
            </div>

            <button
              onClick={handleClear}
              className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          </div>

          {/* Export to Studio Button */}
          <button
            onClick={handleExportToStudio}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black text-sm flex items-center gap-2 cursor-pointer shadow-lg shadow-emerald-500/20 transition-transform active:scale-95"
          >
            <Send className="w-4 h-4" />
            <span>Practice This Beat in Studio</span>
          </button>
        </div>

      </div>
    </div>
  );
};
