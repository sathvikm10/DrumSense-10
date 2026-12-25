/**
 * Core Drum App Type Definitions
 */

export type DrumInstrument = 
  | 'kick'
  | 'snare'
  | 'hihatClosed'
  | 'hihatOpen'
  | 'tomHigh'
  | 'tomLow'
  | 'crash'
  | 'ride';

export type Sticking = 'R' | 'L' | 'B' | 'K'; // Right hand, Left hand, Both hands, Kick foot

export interface NoteEvent {
  id: string;
  instrument: DrumInstrument;
  step: number;        // Step index within a measure (e.g. 0 to 15 for 16th notes)
  measure: number;     // Measure number (0-indexed)
  timeSeconds: number; // Computed exact timestamp in seconds relative to exercise start
  sticking?: Sticking;
  velocity?: number;   // 0 to 1
  accent?: boolean;
}

export interface SpectralBands {
  subBass: number;    // 35 - 95 Hz (Kick sub)
  kickPunch: number;  // 95 - 165 Hz (Kick punch / Low tom)
  lowTom: number;     // 165 - 260 Hz (Low/High tom body)
  snareBody: number;  // 260 - 550 Hz (Snare fundamental / High tom)
  midShell: number;   // 550 - 1800 Hz (Ride bell / wooden shell)
  snareWire: number;  // 1800 - 4800 Hz (Snare wires / stick attack)
  cymbalWash: number; // 4800 - 9000 Hz (Crash / Open hat)
  airSizzle: number;  // 9000 - 16000 Hz (Closed hat shimmer)
}

export interface SpectralFingerprint {
  bands: SpectralBands;
  centroidHz: number;
  peakFreqHz: number;
  zcr: number;
}

export type TimingRating = 'perfect' | 'great' | 'good' | 'early' | 'late' | 'missed' | 'extra';

export interface EvaluatedHit {
  id: string;
  timestamp: number;      // Exact performance timestamp in seconds
  instrument?: DrumInstrument;
  expectedInstrument?: DrumInstrument;
  wrongInstrument?: boolean;
  confidence?: number;    // 0 to 100
  peakFreqHz?: number;
  targetNoteId?: string;
  deltaMs: number;        // Negative = early, Positive = late
  rating: TimingRating;
  source: 'mic' | 'pad' | 'keyboard';
  energy: number;         // Input audio energy or velocity
}

export interface LessonCategory {
  id: string;
  title: string;
  description: string;
  iconName: string;
}

export interface Lesson {
  id: string;
  categoryId: string;
  title: string;
  subtitle: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced' | 'Master';
  bpm: number;
  timeSignature: [number, number]; // e.g. [4, 4]
  totalMeasures: number;
  subdivision: 4 | 8 | 12 | 16;   // 4=quarter, 8=eighth, 12=triplets, 16=sixteenths
  description: string;
  tips: string[];
  notes: NoteEvent[];
  rudimentSticking?: Sticking[];
}

export interface PracticeSessionRecord {
  id: string;
  lessonId: string;
  lessonTitle: string;
  timestamp: number;
  bpm: number;
  durationSeconds: number;
  score: number;
  accuracyPercent: number;
  totalNotes: number;
  hitsCount: {
    perfect: number;
    great: number;
    good: number;
    early: number;
    late: number;
    missed: number;
    extra: number;
  };
  averageOffsetMs: number;
  maxCombo: number;
  grade: 'S' | 'A' | 'B' | 'C' | 'D';
}

export interface UserStats {
  totalPracticeTimeSeconds: number;
  totalHitsRecorded: number;
  sessionsCompleted: number;
  currentStreakDays: number;
  lastPracticeDate: string; // YYYY-MM-DD
  highScores: Record<string, { score: number; accuracy: number; grade: string }>;
  unlockedBadges: string[];
}

export interface MicSettings {
  sensitivity: number;       // 0 to 1 (multiplier for audio input detection)
  noiseFloor: number;        // 0 to 1 (threshold below which audio is ignored)
  debounceMs: number;        // ms before another hit can be triggered (e.g. 70ms)
  frequencyFilter: 'all' | 'low' | 'mid' | 'high';
  inputDeviceId?: string;
  monitoringAudio: boolean;  // whether to play synthesized drum sound on mic trigger
}

export interface AudioDeviceOption {
  deviceId: string;
  label: string;
}

export type TranscriptContext = 'practice' | 'rudiment' | 'kit' | 'mic_listen';

export interface TranscriptEntry {
  id: string;
  timestamp: number;              // Epoch ms (Date.now())
  context: TranscriptContext;
  sessionId?: string;
  sessionTitle: string;
  instrument: DrumInstrument;
  expectedInstrument?: DrumInstrument;
  wrongInstrument?: boolean;
  rating?: TimingRating;
  deltaMs?: number;
  sticking?: 'R' | 'L';
  source: 'mic' | 'pad' | 'keyboard';
  confidence: number;             // 0 to 100
  peakFreqHz: number;
  centroidHz: number;
  peakDb: number;
  energy: number;
  matchedTrainedProfile?: boolean;
}

