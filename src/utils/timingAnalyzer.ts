/**
 * Drum Timing Precision & Evaluation Analyzer
 * Compares detected transients or pad strikes with target groove notes in real-time.
 */

import { DrumInstrument, EvaluatedHit, NoteEvent, TimingRating } from '../types/drum';
import { isInstrumentMatch } from './drumMetadata';

export interface EvaluationState {
  score: number;
  combo: number;
  maxCombo: number;
  evaluatedHits: EvaluatedHit[];
  processedNoteIds: Set<string>;
  ratingCounts: Record<TimingRating, number>;
}

export class TimingAnalyzer {
  public static readonly WINDOW_PERFECT_MS = 30;
  public static readonly WINDOW_GREAT_MS = 60;
  public static readonly WINDOW_GOOD_MS = 100;
  public static readonly WINDOW_TOLERANCE_MS = 180; // Maximum window to match a target note

  /**
   * Determine rating and score for a delta offset
   */
  public static rateDelta(deltaMs: number): { rating: TimingRating; points: number } {
    const abs = Math.abs(deltaMs);

    if (abs <= this.WINDOW_PERFECT_MS) {
      return { rating: 'perfect', points: 100 };
    }
    if (abs <= this.WINDOW_GREAT_MS) {
      return { rating: 'great', points: 75 };
    }
    if (abs <= this.WINDOW_GOOD_MS) {
      return { rating: 'good', points: 50 };
    }
    if (deltaMs < 0 && abs <= this.WINDOW_TOLERANCE_MS) {
      return { rating: 'early', points: 25 };
    }
    if (deltaMs > 0 && abs <= this.WINDOW_TOLERANCE_MS) {
      return { rating: 'late', points: 25 };
    }
    return { rating: 'extra', points: 0 };
  }

  /**
   * Find nearest unmatched target note within timing tolerance.
   * When detectedInstrument is provided, strongly prefers matching the drum part
   * so simultaneous notes (e.g. Kick + Hi-Hat on Beat 1) match the right instrument.
   */
  public static matchHitToTargetNote(
    hitSec: number,
    targetNotes: NoteEvent[],
    processedNoteIds: Set<string>,
    detectedInstrument?: DrumInstrument
  ): { targetNote: NoteEvent | null; deltaMs: number; wrongInstrument: boolean } {
    let closestMatchedNote: NoteEvent | null = null;
    let minMatchedDeltaMs = Infinity;

    let closestAnyNote: NoteEvent | null = null;
    let minAnyDeltaMs = Infinity;

    for (const note of targetNotes) {
      if (processedNoteIds.has(note.id)) continue;

      const deltaMs = (hitSec - note.timeSeconds) * 1000;
      const absDelta = Math.abs(deltaMs);

      if (absDelta <= this.WINDOW_TOLERANCE_MS) {
        if (detectedInstrument && isInstrumentMatch(detectedInstrument, note.instrument)) {
          if (absDelta < Math.abs(minMatchedDeltaMs)) {
            minMatchedDeltaMs = deltaMs;
            closestMatchedNote = note;
          }
        }
        if (absDelta < Math.abs(minAnyDeltaMs)) {
          minAnyDeltaMs = deltaMs;
          closestAnyNote = note;
        }
      }
    }

    if (closestMatchedNote) {
      return {
        targetNote: closestMatchedNote,
        deltaMs: minMatchedDeltaMs,
        wrongInstrument: false
      };
    }

    if (closestAnyNote) {
      const wrongInstrument = detectedInstrument
        ? !isInstrumentMatch(detectedInstrument, closestAnyNote.instrument)
        : false;
      return {
        targetNote: closestAnyNote,
        deltaMs: minAnyDeltaMs,
        wrongInstrument
      };
    }

    return {
      targetNote: null,
      deltaMs: 0,
      wrongInstrument: false
    };
  }

  /**
   * Process any target notes that were completely missed as time moves forward
   */
  public static checkMissedNotes(
    currentSec: number,
    targetNotes: NoteEvent[],
    state: EvaluationState,
    onMissedCallback?: (missedNote: NoteEvent) => void
  ) {
    for (const note of targetNotes) {
      if (state.processedNoteIds.has(note.id)) continue;

      // If current time has passed the note time + tolerance window, note is missed
      if (currentSec > note.timeSeconds + (this.WINDOW_TOLERANCE_MS / 1000)) {
        state.processedNoteIds.add(note.id);
        state.ratingCounts.missed++;
        state.combo = 0; // Combo breaks on miss

        const evaluatedHit: EvaluatedHit = {
          id: `miss_${note.id}_${Date.now()}`,
          timestamp: note.timeSeconds,
          instrument: note.instrument,
          targetNoteId: note.id,
          deltaMs: 999,
          rating: 'missed',
          source: 'mic',
          energy: 0
        };

        state.evaluatedHits.push(evaluatedHit);
        if (onMissedCallback) onMissedCallback(note);
      }
    }
  }

  /**
   * Calculate final performance statistics
   */
  public static calculateSummary(
    totalExpectedNotes: number,
    evaluatedHits: EvaluatedHit[],
    maxCombo: number,
    score: number
  ) {
    const validHits = evaluatedHits.filter(h => h.rating !== 'missed' && h.rating !== 'extra');
    
    // Average timing offset (tendency to rush vs drag)
    const totalOffset = validHits.reduce((acc, h) => acc + h.deltaMs, 0);
    const averageOffsetMs = validHits.length > 0 ? Math.round(totalOffset / validHits.length) : 0;

    // Standard deviation / timing jitter
    let variance = 0;
    if (validHits.length > 1) {
      const sumDiffSq = validHits.reduce((acc, h) => acc + Math.pow(h.deltaMs - averageOffsetMs, 2), 0);
      variance = Math.sqrt(sumDiffSq / validHits.length);
    }
    const timingJitterMs = Math.round(variance);

    // Accuracy percentage based on hit quality vs total expected notes
    // perfect = 100%, great = 85%, good = 65%, early/late = 40%, missed = 0%
    const counts = {
      perfect: evaluatedHits.filter(h => h.rating === 'perfect').length,
      great: evaluatedHits.filter(h => h.rating === 'great').length,
      good: evaluatedHits.filter(h => h.rating === 'good').length,
      early: evaluatedHits.filter(h => h.rating === 'early').length,
      late: evaluatedHits.filter(h => h.rating === 'late').length,
      missed: evaluatedHits.filter(h => h.rating === 'missed').length,
      extra: evaluatedHits.filter(h => h.rating === 'extra').length,
    };

    const denominator = Math.max(1, totalExpectedNotes);
    const weightedPoints = 
      (counts.perfect * 1.0) +
      (counts.great * 0.85) +
      (counts.good * 0.65) +
      ((counts.early + counts.late) * 0.4);

    const accuracyPercent = Math.min(100, Math.max(0, Math.round((weightedPoints / denominator) * 100)));

    // Assign letter grade
    let grade: 'S' | 'A' | 'B' | 'C' | 'D' = 'D';
    if (accuracyPercent >= 93 && timingJitterMs <= 35) {
      grade = 'S';
    } else if (accuracyPercent >= 84) {
      grade = 'A';
    } else if (accuracyPercent >= 68) {
      grade = 'B';
    } else if (accuracyPercent >= 50) {
      grade = 'C';
    }

    return {
      accuracyPercent,
      averageOffsetMs,
      timingJitterMs,
      grade,
      maxCombo,
      score,
      counts
    };
  }
}
