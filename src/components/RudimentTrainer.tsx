import React, { useState, useEffect, useRef } from 'react';
import { 
  Play, 
  Square, 
  RotateCcw, 
  TrendingUp, 
  Flame, 
  Zap, 
  Award, 
  Check, 
  Volume2, 
  VolumeX, 
  Hand,
  Settings2
} from 'lucide-react';
import { Sticking, EvaluatedHit, TimingRating, TranscriptEntry } from '../types/drum';
import { drumSynth } from '../utils/audioSynthesizer';
import { audioDetector } from '../utils/audioDetector';

interface RudimentExercise {
  id: string;
  name: string;
  sticking: Sticking[];
  description: string;
  recommendedStartingBpm: number;
}

const RUDIMENTS: RudimentExercise[] = [
  {
    id: 'single_stroke',
    name: 'Single Stroke Roll',
    sticking: ['R', 'L', 'R', 'L', 'R', 'L', 'R', 'L'],
    description: 'Even alternating strokes. Keep both sticks at equal height.',
    recommendedStartingBpm: 80
  },
  {
    id: 'double_stroke',
    name: 'Double Stroke Roll',
    sticking: ['R', 'R', 'L', 'L', 'R', 'R', 'L', 'L'],
    description: 'Controlled bounce and finger snap on the second stroke.',
    recommendedStartingBpm: 75
  },
  {
    id: 'paradiddle',
    name: 'Single Paradiddle',
    sticking: ['R', 'L', 'R', 'R', 'L', 'R', 'L', 'L'],
    description: 'Accent the first note of each four: "PA-ra-did-dle, PA-ra-did-dle".',
    recommendedStartingBpm: 80
  },
  {
    id: 'paradiddle_diddle',
    name: 'Paradiddle-Diddle',
    sticking: ['R', 'L', 'R', 'R', 'L', 'L'],
    description: 'Six-note phrasing combining a paradiddle with an extra diddle.',
    recommendedStartingBpm: 85
  }
];

interface RudimentTrainerProps {
  onLogTranscript?: (entry: TranscriptEntry) => void;
  onRudimentActiveChange?: (active: boolean) => void;
}

export const RudimentTrainer: React.FC<RudimentTrainerProps> = ({
  onLogTranscript,
  onRudimentActiveChange
}) => {
  const [selectedRudiment, setSelectedRudiment] = useState<RudimentExercise>(RUDIMENTS[2]); // Paradiddle default
  const [bpm, setBpm] = useState<number>(80);
  const [targetBpm, setTargetBpm] = useState<number>(130);
  const [autoRamp, setAutoRamp] = useState<boolean>(true);
  const [rampIntervalMeasures, setRampIntervalMeasures] = useState<number>(2); // every 2 bars
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [measureCount, setMeasureCount] = useState<number>(0);
  const [metronomeAudio, setMetronomeAudio] = useState<boolean>(true);
  const [soundFeedback, setSoundFeedback] = useState<boolean>(true);

  // Performance tracking
  const [totalHits, setTotalHits] = useState<number>(0);
  const [handStats, setHandStats] = useState<{ rightOffset: number[]; leftOffset: number[] }>({
    rightOffset: [],
    leftOffset: []
  });
  const [currentRating, setCurrentRating] = useState<TimingRating | null>(null);

  const isPlayingRef = useRef<boolean>(false);
  isPlayingRef.current = isPlaying;
  const bpmRef = useRef<number>(bpm);
  bpmRef.current = bpm;
  const timerRef = useRef<number | null>(null);
  const expectedHitTimeRef = useRef<number>(0);
  const sessionIdRef = useRef<string>(`rudiment_${Date.now()}`);
  const onLogTranscriptRef = useRef(onLogTranscript);
  onLogTranscriptRef.current = onLogTranscript;

  // Inform parent whether RudimentTrainer is actively logging hits
  useEffect(() => {
    onRudimentActiveChange?.(isPlaying);
    return () => {
      onRudimentActiveChange?.(false);
    };
  }, [isPlaying, onRudimentActiveChange]);

  // Setup hit listener for timing check
  useEffect(() => {
    const unsub = audioDetector.onHit((transient) => {
      if (!isPlayingRef.current) return;

      const now = performance.now();
      const expected = expectedHitTimeRef.current;
      const deltaMs = now - expected;

      // Rate hit
      let rating: TimingRating = 'good';
      if (Math.abs(deltaMs) <= 30) rating = 'perfect';
      else if (Math.abs(deltaMs) <= 60) rating = 'great';
      else if (deltaMs < 0) rating = 'early';
      else rating = 'late';

      setCurrentRating(rating);
      setTotalHits(h => h + 1);

      // Track right vs left hand consistency
      const expectedSticking = selectedRudiment.sticking[currentStep % selectedRudiment.sticking.length];
      setHandStats(prev => {
        if (expectedSticking === 'R') {
          return { ...prev, rightOffset: [...prev.rightOffset.slice(-20), deltaMs] };
        } else {
          return { ...prev, leftOffset: [...prev.leftOffset.slice(-20), deltaMs] };
        }
      });

      onLogTranscriptRef.current?.({
        id: `tx_rud_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        timestamp: Date.now(),
        context: 'rudiment',
        sessionId: sessionIdRef.current,
        sessionTitle: selectedRudiment.name,
        instrument: transient.estimatedInstrument,
        rating,
        deltaMs: Math.round(deltaMs),
        sticking: expectedSticking === 'R' || expectedSticking === 'L' ? expectedSticking : undefined,
        source: transient.source || 'mic',
        confidence: transient.confidence,
        peakFreqHz: transient.peakFreqHz,
        centroidHz: transient.centroidHz,
        peakDb: transient.peakDb,
        energy: transient.energy,
        matchedTrainedProfile: transient.matchedTrainedProfile
      });
    });

    return unsub;
  }, [currentStep, selectedRudiment]);

  // Sequencer clock loop
  useEffect(() => {
    if (!isPlaying) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }

    const intervalMs = (60 / bpm) * 1000 / 2; // eighth or sixteenth note steps
    expectedHitTimeRef.current = performance.now() + intervalMs;

    const intervalId = window.setInterval(() => {
      expectedHitTimeRef.current = performance.now();

      setCurrentStep(prev => {
        const next = (prev + 1) % selectedRudiment.sticking.length;

        // If looped full pattern
        if (next === 0) {
          setMeasureCount(m => {
            const newM = m + 1;
            // Check auto tempo ramp
            if (autoRamp && newM % rampIntervalMeasures === 0) {
              setBpm(curBpm => {
                const nextBpm = Math.min(targetBpm, curBpm + 5);
                return nextBpm;
              });
            }
            return newM;
          });
        }

        const isBeatOne = next === 0;
        if (metronomeAudio) {
          drumSynth.playClick(isBeatOne);
        }
        if (soundFeedback) {
          drumSynth.playSnare(undefined, 0.7);
        }

        return next;
      });
    }, intervalMs);

    timerRef.current = intervalId;

    return () => clearInterval(intervalId);
  }, [isPlaying, bpm, selectedRudiment, autoRamp, rampIntervalMeasures, targetBpm, metronomeAudio, soundFeedback]);

  const handleStartStop = () => {
    if (isPlaying) {
      setIsPlaying(false);
    } else {
      drumSynth.getContext(); // unlock audio
      sessionIdRef.current = `rudiment_${Date.now()}`;
      setCurrentStep(0);
      setMeasureCount(0);
      setHandStats({ rightOffset: [], leftOffset: [] });
      setTotalHits(0);
      setIsPlaying(true);
    }
  };

  const handleReset = () => {
    setIsPlaying(false);
    setCurrentStep(0);
    setMeasureCount(0);
    setBpm(selectedRudiment.recommendedStartingBpm);
  };

  // Calculate hand average offsets
  const avgRightOffset = handStats.rightOffset.length > 0 
    ? Math.round(handStats.rightOffset.reduce((a, b) => a + b, 0) / handStats.rightOffset.length) 
    : 0;

  const avgLeftOffset = handStats.leftOffset.length > 0 
    ? Math.round(handStats.leftOffset.reduce((a, b) => a + b, 0) / handStats.leftOffset.length) 
    : 0;

  const activeSticking = selectedRudiment.sticking[currentStep % selectedRudiment.sticking.length];

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      
      {/* Exercise Picker Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {RUDIMENTS.map(r => (
          <button
            key={r.id}
            onClick={() => {
              if (isPlaying) setIsPlaying(false);
              setSelectedRudiment(r);
              setBpm(r.recommendedStartingBpm);
              setCurrentStep(0);
            }}
            className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
              selectedRudiment.id === r.id
                ? 'bg-amber-500/10 border-amber-500/50 shadow-lg shadow-amber-500/10'
                : 'bg-slate-900/60 border-slate-800 hover:bg-slate-800/60 hover:border-slate-700'
            }`}
          >
            <div className="text-xs font-bold text-white mb-1 flex items-center justify-between">
              <span>{r.name}</span>
              {selectedRudiment.id === r.id && (
                <Check className="w-3.5 h-3.5 text-amber-400" />
              )}
            </div>
            <div className="text-[11px] font-mono text-amber-400/90 tracking-widest font-semibold">
              {r.sticking.join(' ')}
            </div>
          </button>
        ))}
      </div>

      {/* Main Rudiment Stage */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl relative overflow-hidden">
        
        {/* Header and Tempo Controls */}
        <div className="flex items-center justify-between flex-wrap gap-4 pb-6 border-b border-slate-800">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20 text-xs font-bold mb-1">
              <Zap className="w-3.5 h-3.5" />
              <span>Speed & Sticking Trainer</span>
            </div>
            <h2 className="text-2xl font-black text-white">{selectedRudiment.name}</h2>
            <p className="text-xs text-slate-400 mt-0.5">{selectedRudiment.description}</p>
          </div>

          {/* Big Tempo Display */}
          <div className="flex items-center gap-4 bg-slate-950/80 border border-slate-800 rounded-2xl p-2 px-4">
            <div className="text-right">
              <div className="text-[10px] uppercase font-bold text-slate-400">Tempo</div>
              <div className="text-3xl font-black text-amber-400 font-mono tracking-tight">{bpm} <span className="text-xs text-slate-500 font-normal">BPM</span></div>
            </div>
            <div className="flex flex-col gap-1">
              <button
                onClick={() => setBpm(b => Math.min(220, b + 5))}
                className="w-7 h-7 bg-slate-800 hover:bg-slate-700 rounded-lg text-white font-bold text-xs flex items-center justify-center cursor-pointer"
              >
                +5
              </button>
              <button
                onClick={() => setBpm(b => Math.max(40, b - 5))}
                className="w-7 h-7 bg-slate-800 hover:bg-slate-700 rounded-lg text-white font-bold text-xs flex items-center justify-center cursor-pointer"
              >
                -5
              </button>
            </div>
          </div>
        </div>

        {/* Dynamic Sticking Visualizer (Big Hands & Pattern) */}
        <div className="py-8 flex flex-col items-center justify-center">
          
          {/* Pattern Sequence Badges */}
          <div className="flex items-center justify-center gap-2 sm:gap-3 flex-wrap mb-8">
            {selectedRudiment.sticking.map((hand, idx) => {
              const isCurrent = currentStep % selectedRudiment.sticking.length === idx;
              const isRight = hand === 'R';
              return (
                <div
                  key={idx}
                  className={`w-12 h-14 sm:w-14 sm:h-16 rounded-2xl flex flex-col items-center justify-center font-mono font-black text-xl sm:text-2xl transition-all duration-75 border-2 ${
                    isCurrent
                      ? isRight
                        ? 'bg-amber-500 text-slate-950 border-amber-400 scale-110 shadow-xl shadow-amber-500/40 glow-amber'
                        : 'bg-cyan-500 text-slate-950 border-cyan-400 scale-110 shadow-xl shadow-cyan-500/40 glow-cyan'
                      : isRight
                      ? 'bg-slate-950/80 text-amber-400/70 border-slate-800'
                      : 'bg-slate-950/80 text-cyan-400/70 border-slate-800'
                  }`}
                >
                  <span>{hand}</span>
                  <span className="text-[9px] font-bold tracking-widest opacity-80 -mt-1">
                    {isRight ? 'RIGHT' : 'LEFT'}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Interactive Dual Hand Visualizer */}
          <div className="flex items-center justify-center gap-12 sm:gap-20">
            {/* Left Hand */}
            <div className={`flex flex-col items-center transition-all duration-100 ${
              activeSticking === 'L' && isPlaying ? 'scale-110 -translate-y-2' : 'opacity-70'
            }`}>
              <div className={`w-28 h-28 sm:w-36 sm:h-36 rounded-3xl border-4 flex flex-col items-center justify-center ${
                activeSticking === 'L' && isPlaying
                  ? 'bg-cyan-500/20 border-cyan-400 shadow-2xl shadow-cyan-500/50 glow-cyan'
                  : 'bg-slate-950 border-slate-800'
              }`}>
                <Hand className={`w-12 h-12 sm:w-16 sm:h-16 -scale-x-100 ${
                  activeSticking === 'L' && isPlaying ? 'text-cyan-300' : 'text-slate-600'
                }`} />
                <span className="text-xs font-mono font-black text-cyan-400 mt-2">LEFT HAND</span>
              </div>
              <div className="mt-2 text-xs font-mono text-slate-400">
                Avg: <span className={Math.abs(avgLeftOffset) <= 30 ? 'text-emerald-400' : 'text-amber-400'}>
                  {avgLeftOffset > 0 ? `+${avgLeftOffset}ms` : `${avgLeftOffset}ms`}
                </span>
              </div>
            </div>

            {/* Right Hand */}
            <div className={`flex flex-col items-center transition-all duration-100 ${
              activeSticking === 'R' && isPlaying ? 'scale-110 -translate-y-2' : 'opacity-70'
            }`}>
              <div className={`w-28 h-28 sm:w-36 sm:h-36 rounded-3xl border-4 flex flex-col items-center justify-center ${
                activeSticking === 'R' && isPlaying
                  ? 'bg-amber-500/20 border-amber-400 shadow-2xl shadow-amber-500/50 glow-amber'
                  : 'bg-slate-950 border-slate-800'
              }`}>
                <Hand className={`w-12 h-12 sm:w-16 sm:h-16 ${
                  activeSticking === 'R' && isPlaying ? 'text-amber-300' : 'text-slate-600'
                }`} />
                <span className="text-xs font-mono font-black text-amber-400 mt-2">RIGHT HAND</span>
              </div>
              <div className="mt-2 text-xs font-mono text-slate-400">
                Avg: <span className={Math.abs(avgRightOffset) <= 30 ? 'text-emerald-400' : 'text-amber-400'}>
                  {avgRightOffset > 0 ? `+${avgRightOffset}ms` : `${avgRightOffset}ms`}
                </span>
              </div>
            </div>
          </div>

          {/* Real-time hit feedback */}
          {isPlaying && currentRating && (
            <div className="mt-6">
              <span className={`px-4 py-1 rounded-full text-xs font-black tracking-widest border uppercase ${
                currentRating === 'perfect' ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40 glow-emerald' :
                currentRating === 'great' ? 'bg-cyan-500/20 text-cyan-400 border-cyan-500/40' :
                currentRating === 'good' ? 'bg-amber-500/20 text-amber-400 border-amber-500/40' :
                'bg-rose-500/20 text-rose-400 border-rose-500/40'
              }`}>
                {currentRating}
              </span>
            </div>
          )}
        </div>

        {/* Speed Ramp Settings & Controls Bar */}
        <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 flex items-center justify-between flex-wrap gap-4">
          
          {/* Auto Ramp Toggle */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => setAutoRamp(!autoRamp)}
              className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors ${
                autoRamp
                  ? 'bg-amber-500/20 text-amber-400 border-amber-500/40'
                  : 'bg-slate-800 text-slate-400 border-slate-700'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Auto-Accelerate (+5 BPM every {rampIntervalMeasures} bars)</span>
            </button>

            <button
              onClick={() => setMetronomeAudio(!metronomeAudio)}
              className="p-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
              title="Metronome click toggle"
            >
              {metronomeAudio ? <Volume2 className="w-4 h-4 text-amber-400" /> : <VolumeX className="w-4 h-4 text-slate-500" />}
            </button>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2">
            <button
              onClick={handleReset}
              className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>

            <button
              onClick={handleStartStop}
              className={`px-6 py-2.5 rounded-xl font-black text-sm flex items-center gap-2 cursor-pointer shadow-lg transition-transform active:scale-95 ${
                isPlaying
                  ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-rose-600/30'
                  : 'bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 shadow-amber-500/30'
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
                  <span>Start Practice</span>
                </>
              )}
            </button>
          </div>

        </div>

      </div>
    </div>
  );
};
