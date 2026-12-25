/**
 * Drum Curriculum, Rudiments, and Beat Patterns
 */

import { Lesson, LessonCategory, NoteEvent, Sticking } from '../types/drum';

export const LESSON_CATEGORIES: LessonCategory[] = [
  {
    id: 'fundamentals',
    title: 'Drumming Fundamentals',
    description: 'Build core internal clock, steady pulse, and basic hand coordination.',
    iconName: 'Sparkles'
  },
  {
    id: 'grooves',
    title: 'Essential Rock & Funk Grooves',
    description: 'Learn foundational beats played by every professional drummer.',
    iconName: 'Disc'
  },
  {
    id: 'rudiments',
    title: 'Percussive Arts Rudiments',
    description: 'Single strokes, double strokes, paradiddles, and hand independence.',
    iconName: 'Flame'
  },
  {
    id: 'advanced',
    title: 'Advanced Timing & Shuffles',
    description: 'Syncopated funk, ghost notes, and triplet shuffle coordination.',
    iconName: 'Zap'
  }
];

/**
 * Utility to generate timing accurate NoteEvents for a grid pattern
 */
export function generatePatternNotes(
  bpm: number,
  measures: number,
  subdivision: 4 | 8 | 12 | 16,
  pattern: { step: number; instrument: 'kick' | 'snare' | 'hihatClosed' | 'hihatOpen' | 'tomHigh' | 'tomLow' | 'crash' | 'ride'; sticking?: Sticking; accent?: boolean }[]
): NoteEvent[] {
  const notes: NoteEvent[] = [];
  const secondsPerBeat = 60 / bpm;
  // Steps per beat: 4-subdivision has 1 step/beat, 8 has 2, 12 has 3, 16 has 4
  const stepsPerBeat = subdivision === 4 ? 1 : subdivision === 8 ? 2 : subdivision === 12 ? 3 : 4;
  const secondsPerStep = secondsPerBeat / stepsPerBeat;
  const stepsPerMeasure = subdivision;

  let noteCounter = 0;
  for (let m = 0; m < measures; m++) {
    const measureStartTime = m * stepsPerMeasure * secondsPerStep;

    for (const item of pattern) {
      if (item.step < stepsPerMeasure) {
        const timeSeconds = measureStartTime + (item.step * secondsPerStep);
        notes.push({
          id: `note_${m}_${item.step}_${item.instrument}_${noteCounter++}`,
          instrument: item.instrument,
          step: item.step,
          measure: m,
          timeSeconds,
          sticking: item.sticking,
          accent: item.accent,
          velocity: item.accent ? 1.0 : 0.8
        });
      }
    }
  }

  return notes.sort((a, b) => a.timeSeconds - b.timeSeconds);
}

export const LESSONS: Lesson[] = [
  // 1. Fundamentals
  {
    id: 'fund_quarter_pulse',
    categoryId: 'fundamentals',
    title: 'Quarter Note Pulse',
    subtitle: 'The Root of All Rhythm',
    difficulty: 'Beginner',
    bpm: 75,
    timeSignature: [4, 4],
    totalMeasures: 4,
    subdivision: 4,
    description: 'Lock in with the metronome on every downbeat (1, 2, 3, 4). Focus on relaxed grip, rebound, and hitting right in the pocket.',
    tips: [
      'Listen closely to the metronome click and let your stick hit at the exact same millisecond.',
      'Practice alternating hands: Right on 1 & 3, Left on 2 & 4.',
      'Relax your wrists and breathe naturally.'
    ],
    rudimentSticking: ['R', 'L', 'R', 'L'],
    notes: generatePatternNotes(75, 4, 4, [
      { step: 0, instrument: 'snare', sticking: 'R', accent: true },
      { step: 1, instrument: 'snare', sticking: 'L' },
      { step: 2, instrument: 'snare', sticking: 'R' },
      { step: 3, instrument: 'snare', sticking: 'L' }
    ])
  },
  {
    id: 'fund_eighth_notes',
    categoryId: 'fundamentals',
    title: 'Eighth Note Subdivision',
    subtitle: 'Counting 1 & 2 & 3 & 4 &',
    difficulty: 'Beginner',
    bpm: 80,
    timeSignature: [4, 4],
    totalMeasures: 4,
    subdivision: 8,
    description: 'Double your note density by playing eighth notes. Keep the spacing between downbeats and upbeats perfectly even.',
    tips: [
      'Count out loud: "One - and - Two - and - Three - and - Four - and".',
      'Ensure the sound volume of both hands is balanced evenly.'
    ],
    rudimentSticking: ['R', 'L', 'R', 'L', 'R', 'L', 'R', 'L'],
    notes: generatePatternNotes(80, 4, 8, [
      { step: 0, instrument: 'snare', sticking: 'R', accent: true },
      { step: 1, instrument: 'snare', sticking: 'L' },
      { step: 2, instrument: 'snare', sticking: 'R' },
      { step: 3, instrument: 'snare', sticking: 'L' },
      { step: 4, instrument: 'snare', sticking: 'R', accent: true },
      { step: 5, instrument: 'snare', sticking: 'L' },
      { step: 6, instrument: 'snare', sticking: 'R' },
      { step: 7, instrument: 'snare', sticking: 'L' },
    ])
  },

  // 2. Grooves
  {
    id: 'groove_rock_foundation',
    categoryId: 'grooves',
    title: 'The Rock Foundation',
    subtitle: 'Standard 4/4 Backbeat Groove',
    difficulty: 'Beginner',
    bpm: 90,
    timeSignature: [4, 4],
    totalMeasures: 4,
    subdivision: 8,
    description: 'The most recorded beat in modern music history. Steady 8th-note hi-hat, punchy kick drum on beats 1 and 3, and a crisp snare on 2 and 4.',
    tips: [
      'Make sure the snare backbeat on 2 and 4 lands dead-center with the hi-hat.',
      'Kick on 1 and 3 provides the driving low-end anchor.'
    ],
    notes: generatePatternNotes(90, 4, 8, [
      // Hi-Hats on every 8th note
      { step: 0, instrument: 'hihatClosed', sticking: 'R' },
      { step: 1, instrument: 'hihatClosed', sticking: 'R' },
      { step: 2, instrument: 'hihatClosed', sticking: 'R' },
      { step: 3, instrument: 'hihatClosed', sticking: 'R' },
      { step: 4, instrument: 'hihatClosed', sticking: 'R' },
      { step: 5, instrument: 'hihatClosed', sticking: 'R' },
      { step: 6, instrument: 'hihatClosed', sticking: 'R' },
      { step: 7, instrument: 'hihatClosed', sticking: 'R' },
      // Kicks on 1 and 3
      { step: 0, instrument: 'kick', sticking: 'K', accent: true },
      { step: 4, instrument: 'kick', sticking: 'K', accent: true },
      // Snares on 2 and 4
      { step: 2, instrument: 'snare', sticking: 'L', accent: true },
      { step: 6, instrument: 'snare', sticking: 'L', accent: true },
    ])
  },
  {
    id: 'groove_four_on_floor',
    categoryId: 'grooves',
    title: 'Four on the Floor',
    subtitle: 'Club, Disco & Funk Pulse',
    difficulty: 'Intermediate',
    bpm: 115,
    timeSignature: [4, 4],
    totalMeasures: 4,
    subdivision: 8,
    description: 'Kick drum hits on every single beat (1, 2, 3, 4) with open hi-hats sizzling on the off-beats (&). High energy dance drive.',
    tips: [
      'Keep the bass drum solid like an unmovable clock.',
      'Open the hi-hat on the upbeat and choke it shut promptly on the downbeat.'
    ],
    notes: generatePatternNotes(115, 4, 8, [
      // Four on the floor kicks
      { step: 0, instrument: 'kick', sticking: 'K', accent: true },
      { step: 2, instrument: 'kick', sticking: 'K' },
      { step: 4, instrument: 'kick', sticking: 'K', accent: true },
      { step: 6, instrument: 'kick', sticking: 'K' },
      // Snares on 2 and 4
      { step: 2, instrument: 'snare', sticking: 'L', accent: true },
      { step: 6, instrument: 'snare', sticking: 'L', accent: true },
      // Offbeat hi-hats
      { step: 0, instrument: 'hihatClosed', sticking: 'R' },
      { step: 1, instrument: 'hihatOpen', sticking: 'R' },
      { step: 2, instrument: 'hihatClosed', sticking: 'R' },
      { step: 3, instrument: 'hihatOpen', sticking: 'R' },
      { step: 4, instrument: 'hihatClosed', sticking: 'R' },
      { step: 5, instrument: 'hihatOpen', sticking: 'R' },
      { step: 6, instrument: 'hihatClosed', sticking: 'R' },
      { step: 7, instrument: 'hihatOpen', sticking: 'R' }
    ])
  },

  // 3. Rudiments
  {
    id: 'rudi_single_stroke',
    categoryId: 'rudiments',
    title: 'Single Stroke Roll',
    subtitle: 'R L R L Alternating 16ths',
    difficulty: 'Beginner',
    bpm: 85,
    timeSignature: [4, 4],
    totalMeasures: 4,
    subdivision: 16,
    description: 'The foundation of stick control. Alternating right and left strokes played as sixteenth notes. Maintain equal volume and tone between hands.',
    tips: [
      'Focus on mirror-image hand height.',
      'Do not rush when playing with your weaker hand.'
    ],
    rudimentSticking: ['R', 'L', 'R', 'L', 'R', 'L', 'R', 'L', 'R', 'L', 'R', 'L', 'R', 'L', 'R', 'L'],
    notes: generatePatternNotes(85, 4, 16, [
      { step: 0, instrument: 'snare', sticking: 'R', accent: true },
      { step: 1, instrument: 'snare', sticking: 'L' },
      { step: 2, instrument: 'snare', sticking: 'R' },
      { step: 3, instrument: 'snare', sticking: 'L' },
      { step: 4, instrument: 'snare', sticking: 'R', accent: true },
      { step: 5, instrument: 'snare', sticking: 'L' },
      { step: 6, instrument: 'snare', sticking: 'R' },
      { step: 7, instrument: 'snare', sticking: 'L' },
      { step: 8, instrument: 'snare', sticking: 'R', accent: true },
      { step: 9, instrument: 'snare', sticking: 'L' },
      { step: 10, instrument: 'snare', sticking: 'R' },
      { step: 11, instrument: 'snare', sticking: 'L' },
      { step: 12, instrument: 'snare', sticking: 'R', accent: true },
      { step: 13, instrument: 'snare', sticking: 'L' },
      { step: 14, instrument: 'snare', sticking: 'R' },
      { step: 15, instrument: 'snare', sticking: 'L' }
    ])
  },
  {
    id: 'rudi_paradiddle',
    categoryId: 'rudiments',
    title: 'The Single Paradiddle',
    subtitle: 'R L R R  -  L R L L',
    difficulty: 'Intermediate',
    bpm: 90,
    timeSignature: [4, 4],
    totalMeasures: 4,
    subdivision: 16,
    description: 'The holy grail of rudiments combining single strokes and double strokes. Accent the first note of each four-note grouping: "PARA-did-dle, PARA-did-dle".',
    tips: [
      'Accent the first "R" and first "L", keeping the double "RR" and "LL" lower in velocity.',
      'Stay loose on the doubles; let the stick rebound naturally off the head.'
    ],
    rudimentSticking: ['R', 'L', 'R', 'R', 'L', 'R', 'L', 'L', 'R', 'L', 'R', 'R', 'L', 'R', 'L', 'L'],
    notes: generatePatternNotes(90, 4, 16, [
      // Beat 1: R L R R
      { step: 0, instrument: 'snare', sticking: 'R', accent: true },
      { step: 1, instrument: 'snare', sticking: 'L' },
      { step: 2, instrument: 'snare', sticking: 'R' },
      { step: 3, instrument: 'snare', sticking: 'R' },
      // Beat 2: L R L L
      { step: 4, instrument: 'snare', sticking: 'L', accent: true },
      { step: 5, instrument: 'snare', sticking: 'R' },
      { step: 6, instrument: 'snare', sticking: 'L' },
      { step: 7, instrument: 'snare', sticking: 'L' },
      // Beat 3: R L R R
      { step: 8, instrument: 'snare', sticking: 'R', accent: true },
      { step: 9, instrument: 'snare', sticking: 'L' },
      { step: 10, instrument: 'snare', sticking: 'R' },
      { step: 11, instrument: 'snare', sticking: 'R' },
      // Beat 4: L R L L
      { step: 12, instrument: 'snare', sticking: 'L', accent: true },
      { step: 13, instrument: 'snare', sticking: 'R' },
      { step: 14, instrument: 'snare', sticking: 'L' },
      { step: 15, instrument: 'snare', sticking: 'L' }
    ])
  },
  {
    id: 'rudi_double_stroke',
    categoryId: 'rudiments',
    title: 'Double Stroke Roll',
    subtitle: 'R R L L Controlled Bounce',
    difficulty: 'Intermediate',
    bpm: 80,
    timeSignature: [4, 4],
    totalMeasures: 4,
    subdivision: 16,
    description: 'Two strokes per hand (diddles). The second stroke should sound just as clear and articulate as the initial stroke.',
    tips: [
      'Use the back fingers to snap the second stroke so it does not fade away.',
      'Avoid rushing the transition between hands.'
    ],
    rudimentSticking: ['R', 'R', 'L', 'L', 'R', 'R', 'L', 'L', 'R', 'R', 'L', 'L', 'R', 'R', 'L', 'L'],
    notes: generatePatternNotes(80, 4, 16, [
      { step: 0, instrument: 'snare', sticking: 'R', accent: true },
      { step: 1, instrument: 'snare', sticking: 'R' },
      { step: 2, instrument: 'snare', sticking: 'L' },
      { step: 3, instrument: 'snare', sticking: 'L' },
      { step: 4, instrument: 'snare', sticking: 'R', accent: true },
      { step: 5, instrument: 'snare', sticking: 'R' },
      { step: 6, instrument: 'snare', sticking: 'L' },
      { step: 7, instrument: 'snare', sticking: 'L' },
      { step: 8, instrument: 'snare', sticking: 'R', accent: true },
      { step: 9, instrument: 'snare', sticking: 'R' },
      { step: 10, instrument: 'snare', sticking: 'L' },
      { step: 11, instrument: 'snare', sticking: 'L' },
      { step: 12, instrument: 'snare', sticking: 'R', accent: true },
      { step: 13, instrument: 'snare', sticking: 'R' },
      { step: 14, instrument: 'snare', sticking: 'L' },
      { step: 15, instrument: 'snare', sticking: 'L' }
    ])
  },

  // 4. Advanced
  {
    id: 'adv_syncopated_funk',
    categoryId: 'advanced',
    title: 'Syncopated Funk Groove',
    subtitle: 'Displaced Kicks & Offbeats',
    difficulty: 'Advanced',
    bpm: 96,
    timeSignature: [4, 4],
    totalMeasures: 4,
    subdivision: 16,
    description: 'James Brown and Tower of Power style syncopation. The kick anticipates beat 3 on the sixteenth note upbeat.',
    tips: [
      'Subdivide sixteenth notes in your head throughout the bar.',
      'Keep the hi-hat tight and closed for funky definition.'
    ],
    notes: generatePatternNotes(96, 4, 16, [
      // Hi-Hats on every 8th step (0, 2, 4, 6, 8, 10, 12, 14)
      { step: 0, instrument: 'hihatClosed', sticking: 'R' },
      { step: 2, instrument: 'hihatClosed', sticking: 'R' },
      { step: 4, instrument: 'hihatClosed', sticking: 'R' },
      { step: 6, instrument: 'hihatClosed', sticking: 'R' },
      { step: 8, instrument: 'hihatClosed', sticking: 'R' },
      { step: 10, instrument: 'hihatClosed', sticking: 'R' },
      { step: 12, instrument: 'hihatClosed', sticking: 'R' },
      { step: 14, instrument: 'hihatClosed', sticking: 'R' },
      // Kicks: 1, "e" of 2 (step 5), "and" of 3 (step 10)
      { step: 0, instrument: 'kick', sticking: 'K', accent: true },
      { step: 5, instrument: 'kick', sticking: 'K' },
      { step: 10, instrument: 'kick', sticking: 'K' },
      // Snares: 2 (step 4), 4 (step 12), and ghost snare at step 15
      { step: 4, instrument: 'snare', sticking: 'L', accent: true },
      { step: 12, instrument: 'snare', sticking: 'L', accent: true },
      { step: 15, instrument: 'snare', sticking: 'L' }
    ])
  },
  {
    id: 'adv_purdie_shuffle',
    categoryId: 'advanced',
    title: 'The Half-Time Shuffle',
    subtitle: 'Triplet Feel & Ghost Note Flow',
    difficulty: 'Master',
    bpm: 82,
    timeSignature: [4, 4],
    totalMeasures: 4,
    subdivision: 12, // 12 triplet steps per measure
    description: 'Inspired by legendary drummer Bernard Purdie and John Bonham (Led Zeppelin "Fool in the Rain"). Triplet hi-hat swing with a heavy backbeat on beat 3.',
    tips: [
      'Feel the triplet bounce: "1-trip-let, 2-trip-let, 3-trip-let, 4-trip-let".',
      'The big accent lands on beat 3 while quiet ghost notes decorate the space.'
    ],
    notes: generatePatternNotes(82, 4, 12, [
      // Triplet hats
      { step: 0, instrument: 'hihatClosed', sticking: 'R', accent: true },
      { step: 2, instrument: 'hihatClosed', sticking: 'R' },
      { step: 3, instrument: 'hihatClosed', sticking: 'R', accent: true },
      { step: 5, instrument: 'hihatClosed', sticking: 'R' },
      { step: 6, instrument: 'hihatClosed', sticking: 'R', accent: true },
      { step: 8, instrument: 'hihatClosed', sticking: 'R' },
      { step: 9, instrument: 'hihatClosed', sticking: 'R', accent: true },
      { step: 11, instrument: 'hihatClosed', sticking: 'R' },
      // Kick on 1 and offbeat
      { step: 0, instrument: 'kick', sticking: 'K', accent: true },
      { step: 5, instrument: 'kick', sticking: 'K' },
      // Snare ghost notes and half-time backbeat on 3 (step 6)
      { step: 4, instrument: 'snare', sticking: 'L' },
      { step: 6, instrument: 'snare', sticking: 'L', accent: true },
      { step: 10, instrument: 'snare', sticking: 'L' }
    ])
  }
];
