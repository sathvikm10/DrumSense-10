import React from 'react';
import { DrumInstrument } from '../types/drum';
import { ALL_DRUM_PARTS, DRUM_PART_META } from '../utils/drumMetadata';
import { DetectedTransient } from '../utils/audioDetector';

interface LiveDrumPartStripProps {
  activeInstrument: DrumInstrument | null;
  lastTransient: DetectedTransient | null;
  compact?: boolean;
}

export const LiveDrumPartStrip: React.FC<LiveDrumPartStripProps> = ({
  activeInstrument,
  lastTransient,
  compact = false
}) => {
  const activeMeta = activeInstrument ? DRUM_PART_META[activeInstrument] : null;
  const bands = lastTransient?.fingerprint?.bands;

  const bassLevel = bands ? Math.min(100, Math.round((bands.subBass + bands.kickPunch) * 140)) : 0;
  const bodyLevel = bands ? Math.min(100, Math.round((bands.lowTom + bands.snareBody + bands.midShell) * 120)) : 0;
  const sizzleLevel = bands ? Math.min(100, Math.round((bands.snareWire + bands.cymbalWash + bands.airSizzle) * 120)) : 0;

  return (
    <div className="bg-slate-900/85 border border-slate-800 rounded-2xl p-3 sm:p-4 shadow-xl">
      <div className="flex items-center justify-between flex-wrap gap-2 mb-2.5">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Detected Drum Part
          </span>
          {activeMeta ? (
            <span className={`px-2.5 py-0.5 rounded-full text-xs font-black border ${activeMeta.colorBg} ${activeMeta.colorText} ${activeMeta.colorBorder}`}>
              {activeMeta.name}
              {lastTransient?.confidence ? ` • ${lastTransient.confidence}%` : ''}
            </span>
          ) : (
            <span className="text-xs text-slate-500 font-mono">
              {lastTransient ? `Last: ${DRUM_PART_META[lastTransient.estimatedInstrument].name}` : 'Waiting for drum hit...'}
            </span>
          )}
        </div>

        {/* Acoustic telemetry readout */}
        {lastTransient && (
          <div className="flex items-center gap-3 text-[10px] font-mono text-slate-400">
            <span>Peak: <strong className="text-slate-200">{lastTransient.peakFreqHz} Hz</strong></span>
            <span>Centroid: <strong className="text-slate-200">{lastTransient.centroidHz} Hz</strong></span>
            <span>{lastTransient.peakDb} dB</span>
            {lastTransient.matchedTrainedProfile && (
              <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-bold">
                KIT MATCH
              </span>
            )}
          </div>
        )}
      </div>

      {/* 8 Drum Part Indicators */}
      <div className={`grid ${compact ? 'grid-cols-4 sm:grid-cols-8' : 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-8'} gap-1.5`}>
        {ALL_DRUM_PARTS.map((part) => {
          const meta = DRUM_PART_META[part];
          const isActive = activeInstrument === part;
          const isLast = !activeInstrument && lastTransient?.estimatedInstrument === part;

          return (
            <div
              key={part}
              className={`rounded-xl px-2 py-2 border text-center transition-all duration-75 ${
                isActive
                  ? `${meta.colorBg} ${meta.colorBorder} scale-[1.03] shadow-lg ring-2 ring-amber-400/70`
                  : isLast
                  ? `${meta.colorBg} ${meta.colorBorder} opacity-80`
                  : 'bg-slate-950/70 border-slate-800/80 opacity-65'
              }`}
            >
              <div className="flex items-center justify-center gap-1.5 mb-0.5">
                <span className={`w-2 h-2 rounded-full ${isActive ? `${meta.dotColor} animate-ping` : meta.dotColor}`} />
                <span className={`text-[10px] font-mono font-black tracking-tight ${isActive || isLast ? meta.colorText : 'text-slate-400'}`}>
                  {meta.shortName}
                </span>
              </div>
              {!compact && (
                <div className="text-[9px] text-slate-500 truncate">{meta.frequencyHint}</div>
              )}
            </div>
          );
        })}
      </div>

      {/* Bass / Body / Sizzle Spectral Balance Strip */}
      {lastTransient && (
        <div className="grid grid-cols-3 gap-2 mt-2.5 pt-2 border-t border-slate-800/80">
          <div>
            <div className="flex justify-between text-[9px] font-mono text-slate-400 mb-0.5">
              <span>SUB / KICK (35–165Hz)</span>
              <span className="text-emerald-400">{bassLevel}%</span>
            </div>
            <div className="h-1 bg-slate-950 rounded-full overflow-hidden">
              <div className="h-full bg-emerald-400 transition-all duration-100" style={{ width: `${bassLevel}%` }} />
            </div>
          </div>
          <div>
            <div className="flex justify-between text-[9px] font-mono text-slate-400 mb-0.5">
              <span>SHELL / BODY (165–1.8kHz)</span>
              <span className="text-rose-400">{bodyLevel}%</span>
            </div>
            <div className="h-1 bg-slate-950 rounded-full overflow-hidden">
              <div className="h-full bg-rose-400 transition-all duration-100" style={{ width: `${bodyLevel}%` }} />
            </div>
          </div>
          <div>
            <div className="flex justify-between text-[9px] font-mono text-slate-400 mb-0.5">
              <span>WIRE / CYMBAL (1.8–16kHz)</span>
              <span className="text-yellow-400">{sizzleLevel}%</span>
            </div>
            <div className="h-1 bg-slate-950 rounded-full overflow-hidden">
              <div className="h-full bg-yellow-400 transition-all duration-100" style={{ width: `${sizzleLevel}%` }} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
