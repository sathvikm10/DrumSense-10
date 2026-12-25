import React, { useState } from 'react';
import { 
  Trophy, 
  Flame, 
  Clock, 
  Award, 
  BarChart2, 
  Calendar, 
  Trash2, 
  CheckCircle2, 
  Lock,
  ArrowUpRight,
  ScrollText
} from 'lucide-react';
import { UserStats, PracticeSessionRecord } from '../types/drum';
import { BADGES, StorageService } from '../utils/storage';
import { LESSONS } from '../data/lessons';

interface ProgressDashboardProps {
  stats: UserStats;
  sessions: PracticeSessionRecord[];
  onSelectLessonToPractice: (lessonId: string) => void;
  onRefreshData: () => void;
  onViewSessionTranscript?: (sessionId: string) => void;
}

export const ProgressDashboard: React.FC<ProgressDashboardProps> = ({
  stats,
  sessions,
  onSelectLessonToPractice,
  onRefreshData,
  onViewSessionTranscript
}) => {
  const [showClearConfirm, setShowClearConfirm] = useState(false);

  // Format total practice time into hours and minutes
  const totalMinutes = Math.floor(stats.totalPracticeTimeSeconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const timeFormatted = hours > 0 ? `${hours}h ${minutes}m` : `${minutes} mins`;

  const handleClearData = () => {
    StorageService.clearAllData();
    setShowClearConfirm(false);
    onRefreshData();
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      
      {/* Top Stats Overview */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        {/* Total Time */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl relative overflow-hidden">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Total Practice</span>
            <Clock className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl sm:text-3xl font-black text-white font-mono">{timeFormatted}</div>
          <div className="text-[10px] text-slate-500 mt-1">Recorded playtime</div>
        </div>

        {/* Streak */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl relative overflow-hidden">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Daily Streak</span>
            <Flame className="w-4 h-4 text-orange-400" />
          </div>
          <div className="text-2xl sm:text-3xl font-black text-orange-400 font-mono">{stats.currentStreakDays} <span className="text-base">Days</span></div>
          <div className="text-[10px] text-slate-500 mt-1">Consistency habit</div>
        </div>

        {/* Hits Recorded */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl relative overflow-hidden">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Drum Hits</span>
            <Award className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl sm:text-3xl font-black text-emerald-400 font-mono">
            {stats.totalHitsRecorded.toLocaleString()}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">Audio transients detected</div>
        </div>

        {/* Sessions Completed */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl relative overflow-hidden">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Sessions</span>
            <BarChart2 className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-2xl sm:text-3xl font-black text-cyan-400 font-mono">
            {stats.sessionsCompleted}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">Completed exercises</div>
        </div>
      </div>

      {/* Badges & Achievements */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-400" />
              <span>Drumming Badges & Masteries</span>
            </h3>
            <p className="text-xs text-slate-400">Milestones unlocked through real precision practice</p>
          </div>
          <span className="text-xs font-mono font-bold text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2.5 py-1 rounded-full">
            {stats.unlockedBadges.length} / {BADGES.length} Unlocked
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {BADGES.map(badge => {
            const isUnlocked = stats.unlockedBadges.includes(badge.id);
            return (
              <div
                key={badge.id}
                className={`p-3.5 rounded-2xl border transition-all ${
                  isUnlocked
                    ? 'bg-slate-950/80 border-amber-500/30 shadow-lg shadow-amber-500/5'
                    : 'bg-slate-950/40 border-slate-800 opacity-50'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-2xl">{badge.icon}</span>
                  {isUnlocked ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-slate-600" />
                  )}
                </div>
                <div className={`text-xs font-bold mb-0.5 ${isUnlocked ? 'text-white' : 'text-slate-500'}`}>
                  {badge.title}
                </div>
                <div className="text-[10px] text-slate-400 leading-tight">
                  {badge.description}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Lesson Mastery & High Scores */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl">
        <h3 className="text-lg font-bold text-white mb-4">Lesson High Scores & Ranks</h3>
        
        <div className="space-y-2">
          {LESSONS.map(lesson => {
            const high = stats.highScores[lesson.id];
            return (
              <div
                key={lesson.id}
                className="bg-slate-950/60 border border-slate-800/80 rounded-2xl p-3.5 flex items-center justify-between flex-wrap gap-2 hover:border-slate-700 transition-colors"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-white">{lesson.title}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 font-mono">
                      {lesson.bpm} BPM
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400">{lesson.subtitle}</div>
                </div>

                <div className="flex items-center gap-4">
                  {high ? (
                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <div className="text-xs font-mono font-bold text-amber-400">{high.score.toLocaleString()} pts</div>
                        <div className="text-[10px] font-mono text-emerald-400">{high.accuracy}% Accuracy</div>
                      </div>
                      <div className={`w-8 h-8 rounded-xl font-mono font-black text-sm flex items-center justify-center border ${
                        high.grade === 'S' ? 'bg-amber-500/20 text-amber-400 border-amber-500/40 glow-amber' :
                        high.grade === 'A' ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40' :
                        'bg-cyan-500/20 text-cyan-400 border-cyan-500/40'
                      }`}>
                        {high.grade}
                      </div>
                    </div>
                  ) : (
                    <span className="text-xs text-slate-500 italic">Not attempted</span>
                  )}

                  <button
                    onClick={() => onSelectLessonToPractice(lesson.id)}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
                    title="Practice this lesson"
                  >
                    <ArrowUpRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Recent Practice Sessions Log */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-white flex items-center gap-2">
            <Calendar className="w-5 h-5 text-cyan-400" />
            <span>Practice Session History</span>
          </h3>
          <span className="text-xs text-slate-400 font-mono">{sessions.length} Sessions Logged</span>
        </div>

        {sessions.length === 0 ? (
          <div className="text-center py-8 text-slate-500 text-xs italic">
            No practice sessions recorded yet. Start practicing in the Studio to view your history and timing metrics!
          </div>
        ) : (
          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {sessions.map(s => (
              <div
                key={s.id}
                className="bg-slate-950/60 border border-slate-800/80 rounded-xl p-3 flex items-center justify-between flex-wrap gap-2 text-xs"
              >
                <div>
                  <div className="font-bold text-white">{s.lessonTitle}</div>
                  <div className="text-[10px] text-slate-400 font-mono">
                    {new Date(s.timestamp).toLocaleDateString()} at {new Date(s.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • {s.bpm} BPM
                  </div>
                </div>

                <div className="flex items-center gap-3 font-mono">
                  <div className="text-right">
                    <div className="text-emerald-400 font-bold">{s.accuracyPercent}% Acc</div>
                    <div className="text-[10px] text-slate-400">
                      Offset: {s.averageOffsetMs > 0 ? `+${s.averageOffsetMs}ms` : `${s.averageOffsetMs}ms`}
                    </div>
                  </div>
                  <div className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 font-black text-amber-400">
                    {s.grade}
                  </div>
                  {onViewSessionTranscript && (
                    <button
                      onClick={() => onViewSessionTranscript(s.id)}
                      className="flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[10px] font-bold transition-colors cursor-pointer"
                      title="Open hit-by-hit transcript for this session"
                    >
                      <ScrollText className="w-3 h-3 text-amber-400" />
                      <span className="hidden sm:inline">Transcript</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Reset Data Footer */}
      <div className="flex justify-end pt-2">
        {showClearConfirm ? (
          <div className="flex items-center gap-2 bg-rose-950/60 border border-rose-500/40 p-2 rounded-xl">
            <span className="text-xs text-rose-300">Reset all stats and history?</span>
            <button
              onClick={handleClearData}
              className="px-2.5 py-1 bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs rounded-lg"
            >
              Confirm Reset
            </button>
            <button
              onClick={() => setShowClearConfirm(false)}
              className="px-2.5 py-1 bg-slate-800 text-slate-300 text-xs rounded-lg"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            onClick={() => setShowClearConfirm(true)}
            className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-rose-400 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Reset Local Practice History</span>
          </button>
        )}
      </div>

    </div>
  );
};
