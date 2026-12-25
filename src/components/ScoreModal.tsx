import React, { useEffect } from 'react';
import confetti from 'canvas-confetti';
import { 
  Trophy, 
  RotateCcw, 
  ArrowRight, 
  Award, 
  Activity, 
  Clock, 
  Flame,
  CheckCircle,
  XCircle,
  AlertCircle
} from 'lucide-react';
import { PracticeSessionRecord } from '../types/drum';

interface ScoreModalProps {
  isOpen: boolean;
  session: PracticeSessionRecord | null;
  onRetry: () => void;
  onNextLesson?: () => void;
  onClose: () => void;
}

export const ScoreModal: React.FC<ScoreModalProps> = ({
  isOpen,
  session,
  onRetry,
  onNextLesson,
  onClose
}) => {
  useEffect(() => {
    if (isOpen && session && (session.grade === 'S' || session.grade === 'A')) {
      confetti({
        particleCount: 80,
        spread: 70,
        origin: { y: 0.6 }
      });
    }
  }, [isOpen, session]);

  if (!isOpen || !session) return null;

  const getGradeStyle = (grade: string) => {
    switch (grade) {
      case 'S':
        return 'text-amber-400 bg-amber-500/10 border-amber-500/40 glow-amber';
      case 'A':
        return 'text-emerald-400 bg-emerald-500/10 border-emerald-500/40 glow-emerald';
      case 'B':
        return 'text-cyan-400 bg-cyan-500/10 border-cyan-500/40 glow-cyan';
      case 'C':
        return 'text-orange-400 bg-orange-500/10 border-orange-500/40';
      default:
        return 'text-rose-400 bg-rose-500/10 border-rose-500/40';
    }
  };

  const totalHits = 
    session.hitsCount.perfect + 
    session.hitsCount.great + 
    session.hitsCount.good + 
    session.hitsCount.early + 
    session.hitsCount.late + 
    session.hitsCount.missed;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-xl w-full p-6 sm:p-8 shadow-2xl relative overflow-hidden">
        
        {/* Glow backdrop */}
        <div className="absolute -top-24 -left-24 w-48 h-48 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -right-24 w-48 h-48 bg-rose-500/10 rounded-full blur-3xl pointer-events-none" />

        {/* Header / Grade */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-800/80 border border-slate-700 text-slate-300 text-xs font-semibold mb-3">
            <Trophy className="w-3.5 h-3.5 text-amber-400" />
            <span>SESSION COMPLETE</span>
          </div>

          <h2 className="text-xl sm:text-2xl font-black text-white">{session.lessonTitle}</h2>
          <p className="text-xs text-slate-400 font-mono mt-0.5">Tempo: {session.bpm} BPM</p>

          {/* Big Grade Badge */}
          <div className="my-5 flex justify-center">
            <div className={`w-24 h-24 rounded-3xl border-2 flex flex-col items-center justify-center ${getGradeStyle(session.grade)} shadow-2xl`}>
              <span className="text-5xl font-black font-mono tracking-tighter leading-none">{session.grade}</span>
              <span className="text-[10px] font-bold uppercase tracking-widest mt-1">RANK</span>
            </div>
          </div>
        </div>

        {/* Primary Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-6 text-center">
          <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3">
            <div className="text-[10px] uppercase font-bold text-slate-400 mb-1 flex items-center justify-center gap-1">
              <Award className="w-3 h-3 text-amber-400" />
              <span>Accuracy</span>
            </div>
            <div className="text-2xl font-black text-emerald-400 font-mono">
              {session.accuracyPercent}%
            </div>
          </div>

          <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3">
            <div className="text-[10px] uppercase font-bold text-slate-400 mb-1 flex items-center justify-center gap-1">
              <Flame className="w-3 h-3 text-orange-400" />
              <span>Max Combo</span>
            </div>
            <div className="text-2xl font-black text-cyan-400 font-mono">
              {session.maxCombo}x
            </div>
          </div>

          <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3">
            <div className="text-[10px] uppercase font-bold text-slate-400 mb-1 flex items-center justify-center gap-1">
              <Clock className="w-3 h-3 text-rose-400" />
              <span>Avg Timing</span>
            </div>
            <div className="text-2xl font-black font-mono">
              <span className={Math.abs(session.averageOffsetMs) <= 25 ? 'text-emerald-400' : 'text-amber-400'}>
                {session.averageOffsetMs > 0 ? `+${session.averageOffsetMs}ms` : `${session.averageOffsetMs}ms`}
              </span>
            </div>
            <div className="text-[9px] text-slate-500 font-medium">
              {session.averageOffsetMs < -15 ? 'Rushing (Early)' : session.averageOffsetMs > 15 ? 'Dragging (Late)' : 'In Pocket!'}
            </div>
          </div>

          <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3">
            <div className="text-[10px] uppercase font-bold text-slate-400 mb-1 flex items-center justify-center gap-1">
              <Activity className="w-3 h-3 text-purple-400" />
              <span>Score</span>
            </div>
            <div className="text-2xl font-black text-amber-400 font-mono">
              {session.score.toLocaleString()}
            </div>
          </div>
        </div>

        {/* Hit Breakdown Bars */}
        <div className="bg-slate-950/50 border border-slate-800 rounded-2xl p-4 mb-6">
          <div className="text-xs font-bold text-slate-300 mb-3 flex items-center justify-between">
            <span>Hit Precision Distribution</span>
            <span className="text-[10px] text-slate-500 font-mono">{totalHits} Total Hits</span>
          </div>

          <div className="space-y-2">
            {renderStatRow('Perfect (±30ms)', session.hitsCount.perfect, totalHits, 'bg-emerald-500', 'text-emerald-400')}
            {renderStatRow('Great (±60ms)', session.hitsCount.great, totalHits, 'bg-cyan-500', 'text-cyan-400')}
            {renderStatRow('Good (±100ms)', session.hitsCount.good, totalHits, 'bg-amber-500', 'text-amber-400')}
            {renderStatRow('Early / Late', session.hitsCount.early + session.hitsCount.late, totalHits, 'bg-orange-500', 'text-orange-400')}
            {renderStatRow('Missed', session.hitsCount.missed, totalHits, 'bg-rose-500', 'text-rose-400')}
          </div>
        </div>

        {/* Buttons / Actions */}
        <div className="flex items-center gap-3">
          <button
            onClick={onRetry}
            className="flex-1 py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors border border-slate-700"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Practice Again</span>
          </button>

          {onNextLesson && (
            <button
              onClick={onNextLesson}
              className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-amber-500/25 transition-transform active:scale-95"
            >
              <span>Next Lesson</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}

          <button
            onClick={onClose}
            className="py-3 px-4 rounded-xl bg-slate-800/60 hover:bg-slate-800 text-slate-300 text-sm font-semibold transition-colors"
          >
            Done
          </button>
        </div>

      </div>
    </div>
  );
};

function renderStatRow(label: string, count: number, total: number, barColor: string, textColor: string) {
  const percent = total > 0 ? Math.round((count / total) * 100) : 0;
  return (
    <div>
      <div className="flex justify-between text-xs font-mono mb-0.5">
        <span className="text-slate-400">{label}</span>
        <span className={`font-bold ${textColor}`}>{count} <span className="text-slate-500 font-normal">({percent}%)</span></span>
      </div>
      <div className="h-1.5 w-full bg-slate-900 rounded-full overflow-hidden">
        <div className={`h-full ${barColor}`} style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}
