import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  Play, 
  Square, 
  RotateCcw, 
  Repeat, 
  Volume2, 
  VolumeX, 
  Headphones, 
  Sliders, 
  ChevronDown, 
  ChevronRight, 
  Flame, 
  Lightbulb, 
  Sparkles,
  Mic,
  MicOff,
  AlertTriangle
} from 'lucide-react';
import { 
  Lesson, 
  NoteEvent, 
  EvaluatedHit, 
  TimingRating, 
  DrumInstrument,
  PracticeSessionRecord,
  TranscriptEntry
} from '../types/drum';
import { LESSONS, LESSON_CATEGORIES } from '../data/lessons';
import { drumSynth } from '../utils/audioSynthesizer';
import { audioDetector, DetectedTransient, MicStatus } from '../utils/audioDetector';
import { TimingAnalyzer, EvaluationState } from '../utils/timingAnalyzer';
import { NotationCanvas } from './NotationCanvas';
import { TimingNeedleMeter } from './TimingNeedleMeter';
import { LiveDrumPartStrip } from './LiveDrumPartStrip';
import { ScoreModal } from './ScoreModal';
import { StorageService } from '../utils/storage';
import { DRUM_PART_META } from '../utils/drumMetadata';

interface PracticeStudioProps {
  currentLessonId: string;
  onSelectLesson: (id: string) => void;
  customGrooveNotes?: NoteEvent[] | null;
  customGrooveBpm?: number | null;
  customGrooveTitle?: string | null;
  micStatus: MicStatus;
  onRequestMic: () => Promise<boolean>;
  onOpenMicLab: () => void;
  onSessionFinished: () => void;
  onLogTranscript?: (entry: TranscriptEntry) => void;
  onPracticeActiveChange?: (active: boolean) => void;
}

export const PracticeStudio: React.FC<PracticeStudioProps> = ({
  currentLessonId,
  onSelectLesson,
  customGrooveNotes,
  customGrooveBpm,
  customGrooveTitle,
  micStatus,
  onRequestMic,
  onOpenMicLab,
  onSessionFinished,
  onLogTranscript,
  onPracticeActiveChange
}) => {
  // Find current lesson or use custom groove
  const activeLesson = LESSONS.find(l => l.id === currentLessonId) || LESSONS[0];

  // Effective notes and settings
  const [bpm, setBpm] = useState<number>(customGrooveBpm || activeLesson.bpm);
  const [isLooping, setIsLooping] = useState<boolean>(false);
  const [metronomeEnabled, setMetronomeEnabled] = useState<boolean>(true);
  const [guideAudioEnabled, setGuideAudioEnabled] = useState<boolean>(true);
  const [countInEnabled, setCountInEnabled] = useState<boolean>(true);
  const [matchDrumPart, setMatchDrumPart] = useState<boolean>(true);

  // Playback state
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isCountingIn, setIsCountingIn] = useState<boolean>(false);
  const [countInNumber, setCountInNumber] = useState<number>(0);
  const [currentPlayTime, setCurrentPlayTime] = useState<number>(0);

  // Evaluation state
  const [evalState, setEvalState] = useState<EvaluationState>({
    score: 0,
    combo: 0,
    maxCombo: 0,
    evaluatedHits: [],
    processedNoteIds: new Set<string>(),
    ratingCounts: {
      perfect: 0,
      great: 0,
      good: 0,
      early: 0,
      late: 0,
      missed: 0,
      extra: 0
    }
  });
  const [lastHit, setLastHit] = useState<EvaluatedHit | null>(null);

  // Modal completion
  const [completedSession, setCompletedSession] = useState<PracticeSessionRecord | null>(null);
  const [isScoreModalOpen, setIsScoreModalOpen] = useState<boolean>(false);

  // Drawer & live mic drum part monitor
  const [isLessonSelectorOpen, setIsLessonSelectorOpen] = useState<boolean>(false);
  const [micDetectedFlash, setMicDetectedFlash] = useState<string | null>(null);
  const [lastMicTransient, setLastMicTransient] = useState<DetectedTransient | null>(null);
  const [activeMicPart, setActiveMicPart] = useState<DrumInstrument | null>(null);
  const micFlashTimerRef = useRef<number | null>(null);

  // Timing & state references (prevent stale closures inside RAF/intervals)
  const animFrameRef = useRef<number | null>(null);
  const countIntervalRef = useRef<number | null>(null);
  const sessionStartTimeRef = useRef<number>(0);
  const evalStateRef = useRef<EvaluationState>(evalState);
  evalStateRef.current = evalState;
  const isPlayingRef = useRef<boolean>(isPlaying);
  isPlayingRef.current = isPlaying;
  const isCountingInRef = useRef<boolean>(isCountingIn);
  isCountingInRef.current = isCountingIn;
  const currentPlayTimeRef = useRef<number>(currentPlayTime);
  currentPlayTimeRef.current = currentPlayTime;
  const isLoopingRef = useRef<boolean>(isLooping);
  isLoopingRef.current = isLooping;
  const metronomeEnabledRef = useRef<boolean>(metronomeEnabled);
  metronomeEnabledRef.current = metronomeEnabled;
  const guideAudioEnabledRef = useRef<boolean>(guideAudioEnabled);
  guideAudioEnabledRef.current = guideAudioEnabled;
  const matchDrumPartRef = useRef<boolean>(matchDrumPart);
  matchDrumPartRef.current = matchDrumPart;
  const bpmRef = useRef<number>(bpm);
  bpmRef.current = bpm;
  const scheduledGuideNotesRef = useRef<Set<string>>(new Set());
  const activeSessionIdRef = useRef<string>(`session_${Date.now()}`);
  const onLogTranscriptRef = useRef(onLogTranscript);
  onLogTranscriptRef.current = onLogTranscript;
  const sessionTitleRef = useRef<string>(customGrooveTitle || activeLesson.title);
  sessionTitleRef.current = customGrooveTitle || activeLesson.title;

  // Notes to play: custom or lesson
  const notesToPlay: NoteEvent[] = React.useMemo(() => {
    if (customGrooveNotes && customGrooveNotes.length > 0) {
      return customGrooveNotes;
    }
    // Re-scale note timestamps if user changed BPM
    const speedRatio = activeLesson.bpm / bpm;
    return activeLesson.notes.map(n => ({
      ...n,
      timeSeconds: n.timeSeconds * speedRatio
    }));
  }, [customGrooveNotes, activeLesson, bpm]);

  const notesToPlayRef = useRef<NoteEvent[]>(notesToPlay);
  notesToPlayRef.current = notesToPlay;

  // Duration of one complete cycle
  const totalDuration = React.useMemo(() => {
    if (notesToPlay.length === 0) return 4;
    const lastNote = notesToPlay[notesToPlay.length - 1];
    const secondsPerBeat = 60 / bpm;
    return Math.max(lastNote.timeSeconds + secondsPerBeat * 2, 4);
  }, [notesToPlay, bpm]);

  const totalDurationRef = useRef<number>(totalDuration);
  totalDurationRef.current = totalDuration;

  // Handle Playback Stop (clears all timers, count-ins, and animation loops)
  const handleStop = useCallback(() => {
    isPlayingRef.current = false;
    isCountingInRef.current = false;
    currentPlayTimeRef.current = 0;

    setIsPlaying(false);
    setIsCountingIn(false);
    setCountInNumber(0);
    setCurrentPlayTime(0);
    scheduledGuideNotesRef.current.clear();

    if (countIntervalRef.current !== null) {
      clearInterval(countIntervalRef.current);
      countIntervalRef.current = null;
    }
    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
  }, []);

  // Cleanup on unmount (e.g. switching tabs) so playback never keeps running in background
  useEffect(() => {
    return () => {
      handleStop();
      onPracticeActiveChange?.(false);
    };
  }, [handleStop, onPracticeActiveChange]);

  // Report whether PracticeStudio is actively capturing hits (so App doesn't double-log)
  useEffect(() => {
    onPracticeActiveChange?.(isPlaying && !isCountingIn);
  }, [isPlaying, isCountingIn, onPracticeActiveChange]);

  // Sync BPM when lesson changes
  useEffect(() => {
    if (!customGrooveBpm) {
      setBpm(activeLesson.bpm);
    }
    handleStop();
  }, [currentLessonId, customGrooveBpm, activeLesson.bpm, handleStop]);

  // Hit Evaluation Logic (from microphone, pad, or keyboard)
  const processHit = useCallback((
    instrument: DrumInstrument = 'snare',
    source: 'mic' | 'pad' | 'keyboard' = 'mic',
    energy: number = 0.9,
    confidence?: number,
    peakFreqHz?: number,
    centroidHz?: number,
    peakDb?: number,
    matchedTrainedProfile?: boolean
  ) => {
    if (!isPlayingRef.current || isCountingInRef.current) return;

    const currentSec = currentPlayTimeRef.current;
    const { targetNote, deltaMs, wrongInstrument } = TimingAnalyzer.matchHitToTargetNote(
      currentSec,
      notesToPlayRef.current,
      evalStateRef.current.processedNoteIds,
      matchDrumPartRef.current ? instrument : undefined
    );

    const { rating: rawRating, points: rawPoints } = TimingAnalyzer.rateDelta(deltaMs);
    const isWrongDrum = Boolean(targetNote && matchDrumPartRef.current && wrongInstrument);
    const rating: TimingRating = !targetNote ? 'extra' : isWrongDrum ? 'good' : rawRating;
    const points = isWrongDrum ? Math.round(rawPoints * 0.4) : rawPoints;

    const hitId = `hit_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const newHit: EvaluatedHit = {
      id: hitId,
      timestamp: currentSec,
      instrument,
      expectedInstrument: targetNote?.instrument,
      wrongInstrument: isWrongDrum,
      confidence,
      peakFreqHz,
      targetNoteId: targetNote?.id,
      deltaMs: targetNote ? deltaMs : 0,
      rating,
      source,
      energy
    };

    onLogTranscriptRef.current?.({
      id: `tx_${hitId}`,
      timestamp: Date.now(),
      context: 'practice',
      sessionId: activeSessionIdRef.current,
      sessionTitle: sessionTitleRef.current,
      instrument,
      expectedInstrument: targetNote?.instrument,
      wrongInstrument: isWrongDrum,
      rating,
      deltaMs: targetNote ? Math.round(deltaMs) : undefined,
      source,
      confidence: confidence ?? 100,
      peakFreqHz: peakFreqHz ?? 0,
      centroidHz: centroidHz ?? 0,
      peakDb: peakDb ?? -6,
      energy,
      matchedTrainedProfile
    });

    setEvalState(prev => {
      const nextProcessed = new Set(prev.processedNoteIds);
      if (targetNote) {
        nextProcessed.add(targetNote.id);
      }

      const isComboHit = !isWrongDrum && (rating === 'perfect' || rating === 'great' || rating === 'good');
      const newCombo = isComboHit ? prev.combo + 1 : 0;
      const newMaxCombo = Math.max(prev.maxCombo, newCombo);

      const nextCounts = { ...prev.ratingCounts };
      nextCounts[targetNote ? rating : 'extra']++;

      return {
        score: prev.score + points + (isComboHit ? prev.combo * 10 : 0),
        combo: newCombo,
        maxCombo: newMaxCombo,
        evaluatedHits: [...prev.evaluatedHits, newHit],
        processedNoteIds: nextProcessed,
        ratingCounts: nextCounts
      };
    });

    setLastHit(newHit);
  }, []);

  // Hook into real microphone audio detector
  useEffect(() => {
    const unsub = audioDetector.onHit((transient: DetectedTransient) => {
      const meta = DRUM_PART_META[transient.estimatedInstrument];
      setLastMicTransient(transient);
      setActiveMicPart(transient.estimatedInstrument);
      setMicDetectedFlash(`${meta.shortName} (${transient.confidence}% • ${transient.peakFreqHz} Hz)`);

      if (micFlashTimerRef.current) clearTimeout(micFlashTimerRef.current);
      micFlashTimerRef.current = window.setTimeout(() => {
        setMicDetectedFlash(null);
        setActiveMicPart(null);
      }, 450);

      processHit(
        transient.estimatedInstrument,
        transient.source || 'mic',
        transient.energy,
        transient.confidence,
        transient.peakFreqHz,
        transient.centroidHz,
        transient.peakDb,
        transient.matchedTrainedProfile
      );
    });
    return () => {
      unsub();
      if (micFlashTimerRef.current) clearTimeout(micFlashTimerRef.current);
    };
  }, [processHit]);

  // Complete session and calculate score
  const finishSession = useCallback(() => {
    handleStop();

    const currentNotes = notesToPlayRef.current;
    const summary = TimingAnalyzer.calculateSummary(
      currentNotes.length,
      evalStateRef.current.evaluatedHits,
      evalStateRef.current.maxCombo,
      evalStateRef.current.score
    );

    const sessionRecord: PracticeSessionRecord = {
      id: activeSessionIdRef.current,
      lessonId: customGrooveTitle ? 'custom_groove' : activeLesson.id,
      lessonTitle: customGrooveTitle || activeLesson.title,
      timestamp: Date.now(),
      bpm: bpmRef.current,
      durationSeconds: totalDurationRef.current,
      score: summary.score,
      accuracyPercent: summary.accuracyPercent,
      totalNotes: currentNotes.length,
      hitsCount: summary.counts,
      averageOffsetMs: summary.averageOffsetMs,
      maxCombo: summary.maxCombo,
      grade: summary.grade
    };

    StorageService.saveSession(sessionRecord);
    setCompletedSession(sessionRecord);
    setIsScoreModalOpen(true);
    onSessionFinished();
  }, [handleStop, customGrooveTitle, activeLesson, onSessionFinished]);

  const finishSessionRef = useRef(finishSession);
  finishSessionRef.current = finishSession;

  // Main Playhead Animation Loop
  const startPlayLoop = useCallback(() => {
    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }

    isPlayingRef.current = true;
    setIsPlaying(true);
    const startTime = performance.now();
    sessionStartTimeRef.current = startTime;

    let lastMetronomeBeat = -1;

    const tick = () => {
      if (!isPlayingRef.current) return;

      const now = performance.now();
      const elapsedSec = (now - sessionStartTimeRef.current) / 1000;
      const curTotalDuration = totalDurationRef.current;
      const curNotes = notesToPlayRef.current;
      const secondsPerBeat = 60 / bpmRef.current;

      // Handle cycle looping or completion
      if (elapsedSec >= curTotalDuration) {
        if (isLoopingRef.current) {
          // Restart loop
          sessionStartTimeRef.current = performance.now();
          scheduledGuideNotesRef.current.clear();
          currentPlayTimeRef.current = 0;
          setCurrentPlayTime(0);
          lastMetronomeBeat = -1;
        } else {
          finishSessionRef.current();
          return;
        }
      } else {
        currentPlayTimeRef.current = elapsedSec;
        setCurrentPlayTime(elapsedSec);
      }

      // Check for missed notes
      TimingAnalyzer.checkMissedNotes(
        elapsedSec,
        curNotes,
        evalStateRef.current,
        (missedNote) => {
          setLastHit({
            id: `miss_${missedNote.id}`,
            timestamp: missedNote.timeSeconds,
            instrument: missedNote.instrument,
            deltaMs: 999,
            rating: 'missed',
            source: 'mic',
            energy: 0
          });
          onLogTranscriptRef.current?.({
            id: `tx_miss_${Date.now()}_${missedNote.id}`,
            timestamp: Date.now(),
            context: 'practice',
            sessionId: activeSessionIdRef.current,
            sessionTitle: sessionTitleRef.current,
            instrument: missedNote.instrument,
            expectedInstrument: missedNote.instrument,
            rating: 'missed',
            deltaMs: 999,
            source: 'mic',
            confidence: 0,
            peakFreqHz: 0,
            centroidHz: 0,
            peakDb: 0,
            energy: 0
          });
        }
      );

      // Metronome audio clicks
      if (metronomeEnabledRef.current) {
        const currentBeat = Math.floor(elapsedSec / secondsPerBeat);
        if (currentBeat !== lastMetronomeBeat) {
          lastMetronomeBeat = currentBeat;
          const isAccent = currentBeat % 4 === 0;
          drumSynth.playClick(isAccent);
        }
      }

      // Guide drum playback
      if (guideAudioEnabledRef.current) {
        curNotes.forEach(note => {
          if (!scheduledGuideNotesRef.current.has(note.id)) {
            if (elapsedSec >= note.timeSeconds) {
              scheduledGuideNotesRef.current.add(note.id);
              drumSynth.playInstrument(note.instrument, undefined, note.velocity || 0.8);
            }
          }
        });
      }

      if (isPlayingRef.current) {
        animFrameRef.current = requestAnimationFrame(tick);
      }
    };

    animFrameRef.current = requestAnimationFrame(tick);
  }, []);

  // Master Start Sequence (with Count-in)
  const handleStart = useCallback(() => {
    // Stop any previous run first to prevent overlapping timers/loops
    handleStop();
    drumSynth.getContext(); // Unlock audio context

    // Automatically activate microphone if not yet started
    if (micStatus === 'uninitialized' || micStatus === 'stopped') {
      void onRequestMic();
    }

    // Reset evaluation state
    const initialEval: EvaluationState = {
      score: 0,
      combo: 0,
      maxCombo: 0,
      evaluatedHits: [],
      processedNoteIds: new Set<string>(),
      ratingCounts: {
        perfect: 0,
        great: 0,
        good: 0,
        early: 0,
        late: 0,
        missed: 0,
        extra: 0
      }
    };
    activeSessionIdRef.current = `session_${Date.now()}`;
    evalStateRef.current = initialEval;
    setEvalState(initialEval);
    setLastHit(null);
    scheduledGuideNotesRef.current.clear();

    const secondsPerBeat = 60 / bpmRef.current;

    if (countInEnabled) {
      isCountingInRef.current = true;
      setIsCountingIn(true);
      setCountInNumber(1);
      drumSynth.playCountInTone(1);

      let count = 1;
      countIntervalRef.current = window.setInterval(() => {
        if (!isCountingInRef.current) {
          if (countIntervalRef.current !== null) {
            clearInterval(countIntervalRef.current);
            countIntervalRef.current = null;
          }
          return;
        }
        count++;
        if (count <= 4) {
          setCountInNumber(count);
          drumSynth.playCountInTone(count);
        } else {
          if (countIntervalRef.current !== null) {
            clearInterval(countIntervalRef.current);
            countIntervalRef.current = null;
          }
          isCountingInRef.current = false;
          setIsCountingIn(false);
          setCountInNumber(0);
          startPlayLoop();
        }
      }, secondsPerBeat * 1000);
    } else {
      startPlayLoop();
    }
  }, [handleStop, countInEnabled, startPlayLoop, micStatus, onRequestMic]);

  // Keyboard shortcut listener for all drum kit parts
  useEffect(() => {
    const keyMap: Record<string, DrumInstrument> = {
      KeyB: 'kick',
      KeyS: 'snare',
      KeyD: 'snare',
      KeyH: 'hihatClosed',
      KeyO: 'hihatOpen',
      KeyT: 'tomHigh',
      KeyY: 'tomLow',
      KeyC: 'crash',
      KeyR: 'ride'
    };

    const handleKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName)) return;

      if (e.code === 'Space') {
        e.preventDefault();
        if (!isPlayingRef.current && !isCountingInRef.current) {
          handleStart();
        } else if (isPlayingRef.current) {
          drumSynth.playKick(undefined, 1.0);
          processHit('kick', 'keyboard', 1.0, 100);
        }
        return;
      }

      const inst = keyMap[e.code];
      if (inst && isPlayingRef.current) {
        drumSynth.playInstrument(inst, undefined, 1.0);
        processHit(inst, 'keyboard', 1.0, 100);
      }
    };

    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [handleStart, processHit]);

  // Next lesson handler
  const handleNextLesson = () => {
    setIsScoreModalOpen(false);
    const currentIndex = LESSONS.findIndex(l => l.id === currentLessonId);
    if (currentIndex >= 0 && currentIndex < LESSONS.length - 1) {
      onSelectLesson(LESSONS[currentIndex + 1].id);
    }
  };

  // Accuracy display
  const summaryAccuracy = TimingAnalyzer.calculateSummary(
    notesToPlay.length,
    evalState.evaluatedHits,
    evalState.maxCombo,
    evalState.score
  ).accuracyPercent;

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      
      {/* Top Banner: Lesson Selector Drawer */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsLessonSelectorOpen(!isLessonSelectorOpen)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs border border-slate-700 cursor-pointer transition-colors"
            >
              <span>{customGrooveTitle ? 'Custom Sequencer Beat' : activeLesson.title}</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isLessonSelectorOpen ? 'rotate-180' : ''}`} />
            </button>

            <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border uppercase tracking-wider ${
              activeLesson.difficulty === 'Beginner' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' :
              activeLesson.difficulty === 'Intermediate' ? 'bg-amber-500/10 text-amber-400 border-amber-500/30' :
              activeLesson.difficulty === 'Advanced' ? 'bg-orange-500/10 text-orange-400 border-orange-500/30' :
              'bg-purple-500/10 text-purple-400 border-purple-500/30'
            }`}>
              {activeLesson.difficulty}
            </span>
          </div>

          {/* Quick Audio Input Info */}
          <div className="flex items-center gap-2">
            {micDetectedFlash && (
              <span className="text-[11px] font-mono font-bold px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/50 text-amber-300 animate-pulse">
                Heard: {micDetectedFlash}
              </span>
            )}
            {micStatus === 'active' ? (
              <button
                onClick={onOpenMicLab}
                className="flex items-center gap-1.5 text-xs text-emerald-400 bg-emerald-950/40 border border-emerald-500/30 px-2.5 py-1 rounded-lg hover:bg-emerald-900/40 transition-colors cursor-pointer"
              >
                <Mic className="w-3.5 h-3.5" />
                <span>Listening for real hits</span>
              </button>
            ) : micStatus === 'denied' ? (
              <button
                onClick={onRequestMic}
                className="flex items-center gap-1.5 text-xs text-rose-400 bg-rose-950/40 border border-rose-500/30 px-2.5 py-1 rounded-lg hover:bg-rose-900/40 transition-colors"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Mic Blocked (Tap to Enable)</span>
              </button>
            ) : (
              <button
                onClick={onRequestMic}
                className="flex items-center gap-1.5 text-xs text-slate-400 bg-slate-800 border border-slate-700 px-2.5 py-1 rounded-lg hover:text-white transition-colors"
              >
                <MicOff className="w-3.5 h-3.5" />
                <span>Connect Microphone</span>
              </button>
            )}
          </div>
        </div>

        {/* Collapsible Lesson Selection Tray */}
        {isLessonSelectorOpen && (
          <div className="mt-4 pt-4 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 animate-in fade-in duration-150">
            {LESSONS.map(lesson => (
              <button
                key={lesson.id}
                onClick={() => {
                  onSelectLesson(lesson.id);
                  setIsLessonSelectorOpen(false);
                }}
                className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                  lesson.id === currentLessonId && !customGrooveTitle
                    ? 'bg-amber-500/15 border-amber-500/50 shadow-md shadow-amber-500/10'
                    : 'bg-slate-950/60 border-slate-800 hover:bg-slate-800/60 hover:border-slate-700'
                }`}
              >
                <div className="text-xs font-bold text-white mb-0.5">{lesson.title}</div>
                <div className="text-[10px] text-slate-400 mb-1 line-clamp-1">{lesson.subtitle}</div>
                <div className="flex items-center justify-between text-[9px] font-mono">
                  <span className="text-amber-400">{lesson.bpm} BPM</span>
                  <span className="text-slate-500">{lesson.difficulty}</span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Live Acoustic Drum Part Recognition Strip */}
      <LiveDrumPartStrip
        activeInstrument={activeMicPart}
        lastTransient={lastMicTransient}
      />

      {/* Real-time Timing Needle Meter */}
      <TimingNeedleMeter
        lastHit={lastHit}
        combo={evalState.combo}
        accuracyPercent={summaryAccuracy}
        score={evalState.score}
      />

      {/* Main Rhythm Highway / Sheet Music Canvas */}
      <div className="relative">
        <NotationCanvas
          notes={notesToPlay}
          currentPlayTime={currentPlayTime}
          bpm={bpm}
          lastHit={lastHit}
          isPlaying={isPlaying}
          timeSignature={activeLesson.timeSignature}
        />

        {/* Big Count-In Overlay */}
        {isCountingIn && (
          <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-sm flex flex-col items-center justify-center rounded-xl z-30 animate-in fade-in duration-100">
            <div className="text-7xl font-black font-mono text-amber-400 animate-bounce tracking-tighter">
              {countInNumber}
            </div>
            <div className="text-xs uppercase tracking-widest font-bold text-slate-300 mt-2">
              Get Ready to Strike...
            </div>
          </div>
        )}
      </div>

      {/* Master Control Deck & Audio Toggles */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl">
        <div className="flex items-center justify-between flex-wrap gap-4">
          
          {/* Main Action Buttons */}
          <div className="flex items-center gap-2.5">
            <button
              onClick={isPlaying || isCountingIn ? handleStop : handleStart}
              className={`px-6 py-3 rounded-xl font-black text-sm flex items-center gap-2 cursor-pointer shadow-lg transition-transform active:scale-95 ${
                isPlaying || isCountingIn
                  ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-rose-600/30'
                  : 'bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 shadow-amber-500/30'
              }`}
            >
              {isPlaying || isCountingIn ? (
                <>
                  <Square className="w-4 h-4 fill-current" />
                  <span>Stop Practice</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  <span>Start Practice</span>
                </>
              )}
            </button>

            <button
              onClick={handleStop}
              className="p-3 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl transition-colors cursor-pointer"
              title="Reset playhead to beginning"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>

          {/* Tempo Controls (BPM) */}
          <div className="flex items-center gap-2 bg-slate-950/80 border border-slate-800 rounded-xl px-3 py-1.5">
            <span className="text-xs font-mono font-bold text-slate-400">Tempo:</span>
            <button
              onClick={() => setBpm(b => Math.max(40, b - 5))}
              className="w-6 h-6 rounded bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 cursor-pointer"
            >
              -
            </button>
            <span className="text-sm font-mono font-black text-amber-400 w-12 text-center">{bpm}</span>
            <button
              onClick={() => setBpm(b => Math.min(220, b + 5))}
              className="w-6 h-6 rounded bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 cursor-pointer"
            >
              +
            </button>
            <span className="text-[10px] font-mono text-slate-500">BPM</span>
          </div>

          {/* Audio & Practice Toggles */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Guide Drum Audio */}
            <button
              onClick={() => setGuideAudioEnabled(!guideAudioEnabled)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                guideAudioEnabled
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-400'
                  : 'bg-slate-800 text-slate-400 border-slate-700'
              }`}
              title="Guide Drum Sound: Turn on to hear reference drums, or off to play solo"
            >
              <Headphones className="w-3.5 h-3.5" />
              <span>Guide Drums: {guideAudioEnabled ? 'ON' : 'MUTED'}</span>
            </button>

            {/* Metronome Click */}
            <button
              onClick={() => setMetronomeEnabled(!metronomeEnabled)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                metronomeEnabled
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-400'
                  : 'bg-slate-800 text-slate-400 border-slate-700'
              }`}
            >
              {metronomeEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span>Click</span>
            </button>

            {/* Kit Part Matching Toggle */}
            <button
              onClick={() => setMatchDrumPart(!matchDrumPart)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                matchDrumPart
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-slate-800 text-slate-300 border-slate-700'
              }`}
              title="Kit Match ON checks whether you hit the right drum part (Kick vs Snare vs Hi-Hat). Turn OFF for single-pad timing practice."
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{matchDrumPart ? 'Kit Match: ON' : 'Any Surface'}</span>
            </button>

            {/* Loop Toggle */}
            <button
              onClick={() => setIsLooping(!isLooping)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                isLooping
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-400'
                  : 'bg-slate-800 text-slate-400 border-slate-700'
              }`}
              title="Loop Mode: Repeat exercise continuously"
            >
              <Repeat className="w-3.5 h-3.5" />
              <span>Loop: {isLooping ? 'ON' : 'OFF'}</span>
            </button>

            {/* Finish Early Button */}
            {isPlaying && (
              <button
                onClick={finishSession}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold border border-slate-700 cursor-pointer"
              >
                Grade Session
              </button>
            )}
          </div>

        </div>
      </div>

      {/* Pro Drummer Lesson Tips & Sticking Guidance */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4">
        <div className="flex items-center gap-2 mb-2 text-xs font-bold text-amber-400">
          <Lightbulb className="w-4 h-4 text-amber-400" />
          <span>Lesson Focus & Technique Tips</span>
        </div>
        <p className="text-xs text-slate-300 mb-2 leading-relaxed">{activeLesson.description}</p>
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-slate-400">
          {activeLesson.tips.map((tip, i) => (
            <li key={i} className="flex items-start gap-1.5">
              <span className="text-amber-500 font-bold">•</span>
              <span>{tip}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Score Modal on Finish */}
      <ScoreModal
        isOpen={isScoreModalOpen}
        session={completedSession}
        onRetry={() => {
          setIsScoreModalOpen(false);
          handleStart();
        }}
        onNextLesson={customGrooveTitle ? undefined : handleNextLesson}
        onClose={() => setIsScoreModalOpen(false)}
      />

    </div>
  );
};
