import React from 'react';
import { EvaluatedHit, TimingRating } from '../types/drum';
import { DRUM_PART_META } from '../utils/drumMetadata';

interface TimingNeedleMeterProps {
  lastHit: EvaluatedHit | null;
  combo: number;
  accuracyPercent: number;
  score: number;
}

export const TimingNeedleMeter: React.FC<TimingNeedleMeterProps> = ({
  lastHit,
  combo,
  accuracyPercent,
  score
}) => {
  // Clamp delta between -100ms and +100ms for needle representation
  const rawDelta = lastHit && lastHit.rating !== 'missed' ? lastHit.deltaMs : 0;
  const clampedDelta = Math.max(-100, Math.min(100, rawDelta));
  // Convert -100..+100 to percentage 0%..100%
  const needlePercent = ((clampedDelta + 100) / 200) * 100;

  const getRatingBadge = (rating?: TimingRating) => {
    switch (rating) {
      case 'perfect':
        return { text: 'PERFECT', color: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 glow-emerald' };
      case 'great':
        return { text: 'GREAT', color: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40 glow-cyan' };
      case 'good':
        return { text: 'GOOD', color: 'bg-amber-500/20 text-amber-300 border-amber-500/40 glow-amber' };
      case 'early':
        return { text: 'TOO EARLY', color: 'bg-rose-500/20 text-rose-300 border-rose-500/40 glow-rose' };
      case 'late':
        return { text: 'TOO LATE', color: 'bg-rose-500/20 text-rose-300 border-rose-500/40 glow-rose' };
      case 'missed':
        return { text: 'MISSED', color: 'bg-slate-700/60 text-slate-400 border-slate-600' };
      case 'extra':
        return { text: 'OFF BEAT', color: 'bg-purple-500/20 text-purple-300 border-purple-500/40' };
      default:
        return { text: 'READY', color: 'bg-slate-800 text-slate-400 border-slate-700' };
    }
  };

  const badge = getRatingBadge(lastHit?.rating);
  const heardMeta = lastHit?.instrument ? DRUM_PART_META[lastHit.instrument] : null;
  const expectedMeta = lastHit?.expectedInstrument ? DRUM_PART_META[lastHit.expectedInstrument] : null;

  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 sm:p-4 shadow-xl">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3 text-center">
        {/* Score */}
        <div className="bg-slate-950/60 border border-slate-800/80 rounded-lg p-2">
          <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Score</div>
          <div className="text-xl sm:text-2xl font-black text-amber-400 font-mono">
            {score.toLocaleString()}
          </div>
        </div>

        {/* Accuracy */}
        <div className="bg-slate-950/60 border border-slate-800/80 rounded-lg p-2">
          <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Accuracy</div>
          <div className="text-xl sm:text-2xl font-black text-emerald-400 font-mono">
            {accuracyPercent}%
          </div>
        </div>

        {/* Combo */}
        <div className="bg-slate-950/60 border border-slate-800/80 rounded-lg p-2">
          <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Combo</div>
          <div className="text-xl sm:text-2xl font-black text-cyan-400 font-mono">
            {combo}x
          </div>
        </div>

        {/* Last Offset */}
        <div className="bg-slate-950/60 border border-slate-800/80 rounded-lg p-2">
          <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Timing Offset</div>
          <div className="text-xl sm:text-2xl font-black font-mono">
            {lastHit && lastHit.rating !== 'missed' ? (
              <span className={Math.abs(lastHit.deltaMs) <= 30 ? 'text-emerald-400' : Math.abs(lastHit.deltaMs) <= 60 ? 'text-cyan-400' : 'text-rose-400'}>
                {lastHit.deltaMs > 0 ? `+${Math.round(lastHit.deltaMs)}ms` : `${Math.round(lastHit.deltaMs)}ms`}
              </span>
            ) : (
              <span className="text-slate-500">0ms</span>
            )}
          </div>
        </div>
      </div>

      {/* Real-time Precision Needle Meter */}
      <div className="relative pt-2 pb-1">
        {/* Target Zone Bar */}
        <div className="h-4 bg-slate-950 rounded-full relative overflow-hidden border border-slate-700/60">
          {/* Early Red Zone */}
          <div className="absolute left-0 top-0 bottom-0 w-[20%] bg-rose-500/30" />
          {/* Early Yellow Zone */}
          <div className="absolute left-[20%] top-0 bottom-0 w-[15%] bg-amber-500/30" />
          {/* Great Cyan Zone */}
          <div className="absolute left-[35%] top-0 bottom-0 w-[15%] bg-cyan-500/30" />
          {/* Perfect Green Bullseye */}
          <div className="absolute left-[42.5%] top-0 bottom-0 w-[15%] bg-emerald-500/50 border-x border-emerald-400/60" />
          {/* Late Cyan Zone */}
          <div className="absolute left-[50%] top-0 bottom-0 w-[15%] bg-cyan-500/30" />
          {/* Late Yellow Zone */}
          <div className="absolute left-[65%] top-0 bottom-0 w-[15%] bg-amber-500/30" />
          {/* Late Red Zone */}
          <div className="absolute right-0 top-0 bottom-0 w-[20%] bg-rose-500/30" />

          {/* Center Target Zero Mark */}
          <div className="absolute left-1/2 -top-1 -bottom-1 w-0.5 bg-white shadow-sm z-10" />

          {/* Needle Indicator */}
          <div
            className="absolute top-0 bottom-0 w-2 -ml-1 bg-amber-400 rounded-full shadow-md shadow-amber-400/50 z-20 transition-all duration-75"
            style={{ left: `${needlePercent}%` }}
          />
        </div>

        {/* Labels under meter */}
        <div className="flex justify-between text-[10px] text-slate-400 mt-1 font-mono font-medium px-1">
          <span className="text-rose-400">-100ms (Rush)</span>
          <span className="text-amber-400">-50ms</span>
          <span className="text-emerald-400 font-bold">0ms (Pocket)</span>
          <span className="text-amber-400">+50ms</span>
          <span className="text-rose-400">+100ms (Drag)</span>
        </div>
      </div>

      {/* Floating Rating & Drum Part Heard Badges */}
      <div className="flex items-center justify-center flex-wrap gap-2 mt-2.5">
        <span className={`px-4 py-1 rounded-full text-xs font-black uppercase tracking-widest border transition-all ${badge.color}`}>
          {badge.text}
        </span>

        {lastHit && lastHit.rating !== 'missed' && heardMeta && (
          lastHit.wrongInstrument && expectedMeta ? (
            <span className="px-3 py-1 rounded-full text-xs font-bold border bg-rose-500/15 text-rose-300 border-rose-500/40 font-mono">
              Heard {heardMeta.shortName} (Expected {expectedMeta.shortName})
            </span>
          ) : (
            <span className={`px-3 py-1 rounded-full text-xs font-bold border font-mono ${heardMeta.colorBg} ${heardMeta.colorText} ${heardMeta.colorBorder}`}>
              Drum Hit: {heardMeta.name}
              {lastHit.confidence ? ` (${lastHit.confidence}%)` : ''}
            </span>
          )
        )}
      </div>
    </div>
  );
};
