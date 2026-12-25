/**
 * LocalStorage Persistence for Drumming History, Stats, and Badges
 */

import { PracticeSessionRecord, UserStats, TranscriptEntry } from '../types/drum';

const STATS_KEY = 'beatcraft_user_stats';
const SESSIONS_KEY = 'beatcraft_practice_sessions';
const TRANSCRIPT_KEY = 'drumsense_transcript_history_v1';
const MAX_TRANSCRIPT_ENTRIES = 600;

const INITIAL_STATS: UserStats = {
  totalPracticeTimeSeconds: 0,
  totalHitsRecorded: 0,
  sessionsCompleted: 0,
  currentStreakDays: 1,
  lastPracticeDate: new Date().toISOString().split('T')[0],
  highScores: {},
  unlockedBadges: ['first_beat']
};

export const BADGES: { id: string; title: string; description: string; icon: string }[] = [
  { id: 'first_beat', title: 'First Strike', description: 'Started your drumming journey with DrumSense.', icon: '🥁' },
  { id: 'streak_3', title: 'Rhythm Habit', description: 'Practiced 3 days in a row.', icon: '🔥' },
  { id: 'streak_7', title: 'Drum Machine', description: 'Maintained a 7-day practice streak.', icon: '⚡' },
  { id: 'perfect_50', title: 'Metronome Precision', description: 'Scored 50 Perfect hits in a single session.', icon: '🎯' },
  { id: 'combo_100', title: 'Unstoppable Flow', description: 'Achieved a 100+ note combo streak.', icon: '💫' },
  { id: 'grade_s', title: 'S-Tier Groover', description: 'Earned an S-Rank on any lesson.', icon: '👑' },
  { id: 'speed_demon', title: 'Speed Demon', description: 'Completed an exercise at 140+ BPM.', icon: '🚀' },
  { id: 'rudiment_master', title: 'Rudiment Master', description: 'Completed Paradiddle with >90% accuracy.', icon: '🥢' }
];

export class StorageService {
  public static getStats(): UserStats {
    try {
      const data = localStorage.getItem(STATS_KEY);
      if (!data) return INITIAL_STATS;
      return { ...INITIAL_STATS, ...JSON.parse(data) };
    } catch {
      return INITIAL_STATS;
    }
  }

  public static getSessions(): PracticeSessionRecord[] {
    try {
      const data = localStorage.getItem(SESSIONS_KEY);
      if (!data) return [];
      return JSON.parse(data);
    } catch {
      return [];
    }
  }

  public static saveSession(session: PracticeSessionRecord): UserStats {
    const sessions = this.getSessions();
    sessions.unshift(session);
    // Keep last 100 sessions
    if (sessions.length > 100) sessions.pop();
    try {
      localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));
    } catch (e) {
      console.warn('Failed to save session to storage', e);
    }

    // Update overall stats
    const stats = this.getStats();
    stats.totalPracticeTimeSeconds += Math.round(session.durationSeconds);
    stats.totalHitsRecorded += (session.hitsCount.perfect + session.hitsCount.great + session.hitsCount.good + session.hitsCount.early + session.hitsCount.late);
    stats.sessionsCompleted += 1;

    // Check streak
    const today = new Date().toISOString().split('T')[0];
    if (stats.lastPracticeDate !== today) {
      const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
      if (stats.lastPracticeDate === yesterday) {
        stats.currentStreakDays += 1;
      } else {
        stats.currentStreakDays = 1;
      }
      stats.lastPracticeDate = today;
    }

    // Update high scores
    const currentHigh = stats.highScores[session.lessonId];
    if (!currentHigh || session.score > currentHigh.score) {
      stats.highScores[session.lessonId] = {
        score: session.score,
        accuracy: session.accuracyPercent,
        grade: session.grade
      };
    }

    // Evaluate badges
    const newBadges = new Set(stats.unlockedBadges);
    newBadges.add('first_beat');
    if (stats.currentStreakDays >= 3) newBadges.add('streak_3');
    if (stats.currentStreakDays >= 7) newBadges.add('streak_7');
    if (session.hitsCount.perfect >= 50) newBadges.add('perfect_50');
    if (session.maxCombo >= 100) newBadges.add('combo_100');
    if (session.grade === 'S') newBadges.add('grade_s');
    if (session.bpm >= 140) newBadges.add('speed_demon');
    if (session.lessonId.includes('paradiddle') && session.accuracyPercent >= 90) newBadges.add('rudiment_master');

    stats.unlockedBadges = Array.from(newBadges);

    try {
      localStorage.setItem(STATS_KEY, JSON.stringify(stats));
    } catch (e) {
      console.warn('Failed to save stats to storage', e);
    }

    return stats;
  }

  public static getTranscript(): TranscriptEntry[] {
    try {
      const data = localStorage.getItem(TRANSCRIPT_KEY);
      if (!data) return [];
      const parsed = JSON.parse(data);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  public static appendTranscriptEntry(entry: TranscriptEntry): TranscriptEntry[] {
    const current = this.getTranscript();
    const updated = [entry, ...current].slice(0, MAX_TRANSCRIPT_ENTRIES);
    try {
      localStorage.setItem(TRANSCRIPT_KEY, JSON.stringify(updated));
    } catch (e) {
      console.warn('Failed to save transcript entry', e);
    }
    return updated;
  }

  public static deleteTranscriptEntry(id: string): TranscriptEntry[] {
    const updated = this.getTranscript().filter(item => item.id !== id);
    try {
      localStorage.setItem(TRANSCRIPT_KEY, JSON.stringify(updated));
    } catch (e) {
      console.warn('Failed to delete transcript entry', e);
    }
    return updated;
  }

  public static clearTranscript(): void {
    localStorage.removeItem(TRANSCRIPT_KEY);
  }

  public static clearAllData() {
    localStorage.removeItem(STATS_KEY);
    localStorage.removeItem(SESSIONS_KEY);
    localStorage.removeItem(TRANSCRIPT_KEY);
    localStorage.removeItem('beatcraft_mic_settings');
    localStorage.removeItem('drumsense_mic_settings_v2');
    localStorage.removeItem('drumsense_kit_profiles_v1');
  }
}
