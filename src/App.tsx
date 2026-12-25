/**
 * BeatCraft - Interactive Drum Learning & Audio Timing Analyzer
 * Main Application Root
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Header, ActiveTab } from './components/Header';
import { PracticeStudio } from './components/PracticeStudio';
import { RudimentTrainer } from './components/RudimentTrainer';
import { DrumPadKit } from './components/DrumPadKit';
import { GrooveSequencer } from './components/GrooveSequencer';
import { ProgressDashboard } from './components/ProgressDashboard';
import { MicCalibrationModal } from './components/MicCalibrationModal';
import { LiveDrumPartStrip } from './components/LiveDrumPartStrip';
import { TranscriptHistory } from './components/TranscriptHistory';
import { ExtensionModal } from './components/ExtensionModal';
import { audioDetector, MicStatus, DetectedTransient } from './utils/audioDetector';
import { drumSynth } from './utils/audioSynthesizer';
import { StorageService } from './utils/storage';
import { LESSONS } from './data/lessons';
import { NoteEvent, UserStats, PracticeSessionRecord, DrumInstrument, TranscriptEntry } from './types/drum';
import { Mic, Keyboard, Puzzle } from 'lucide-react';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('studio');
  const [micStatus, setMicStatus] = useState<MicStatus>(audioDetector.getStatus());
  const [micVuLevel, setMicVuLevel] = useState<number>(0);
  const [isMicLabOpen, setIsMicLabOpen] = useState<boolean>(false);
  const [isExtensionModalOpen, setIsExtensionModalOpen] = useState<boolean>(false);
  const [activeMicInstrument, setActiveMicInstrument] = useState<DrumInstrument | null>(null);
  const [lastMicTransient, setLastMicTransient] = useState<DetectedTransient | null>(null);

  // Lesson & custom groove state
  const [currentLessonId, setCurrentLessonId] = useState<string>(LESSONS[0].id);
  const [customGrooveNotes, setCustomGrooveNotes] = useState<NoteEvent[] | null>(null);
  const [customGrooveBpm, setCustomGrooveBpm] = useState<number | null>(null);
  const [customGrooveTitle, setCustomGrooveTitle] = useState<string | null>(null);

  // Progress & LocalStorage state
  const [stats, setStats] = useState<UserStats>(StorageService.getStats());
  const [sessions, setSessions] = useState<PracticeSessionRecord[]>(StorageService.getSessions());
  const [transcript, setTranscript] = useState<TranscriptEntry[]>(StorageService.getTranscript());
  const [isTranscriptRecording, setIsTranscriptRecording] = useState<boolean>(true);
  const [selectedSessionTranscriptId, setSelectedSessionTranscriptId] = useState<string | null>(null);

  // Refs to prevent duplicate logging when PracticeStudio or RudimentTrainer owns the active session
  const isTranscriptRecordingRef = useRef<boolean>(true);
  isTranscriptRecordingRef.current = isTranscriptRecording;
  const activeTabRef = useRef<ActiveTab>(activeTab);
  activeTabRef.current = activeTab;
  const practiceActiveRef = useRef<boolean>(false);
  const rudimentActiveRef = useRef<boolean>(false);

  const handleLogTranscript = useCallback((entry: TranscriptEntry) => {
    if (!isTranscriptRecordingRef.current) return;
    setTranscript(StorageService.appendTranscriptEntry(entry));
  }, []);

  const handleDeleteTranscriptEntry = useCallback((id: string) => {
    setTranscript(StorageService.deleteTranscriptEntry(id));
  }, []);

  const handleClearTranscript = useCallback(() => {
    StorageService.clearTranscript();
    setTranscript([]);
    setSelectedSessionTranscriptId(null);
  }, []);

  const handlePracticeActiveChange = useCallback((active: boolean) => {
    practiceActiveRef.current = active;
  }, []);

  const handleRudimentActiveChange = useCallback((active: boolean) => {
    rudimentActiveRef.current = active;
  }, []);

  // Refresh stats helper
  const reloadStats = useCallback(() => {
    setStats(StorageService.getStats());
    setSessions(StorageService.getSessions());
    setTranscript(StorageService.getTranscript());
  }, []);

  // Request microphone input
  const handleRequestMic = useCallback(async (): Promise<boolean> => {
    drumSynth.getContext(); // Ensure Web Audio context is started
    const success = await audioDetector.startListening();
    setMicStatus(audioDetector.getStatus());
    return success;
  }, []);

  // VU Meter polling and mic instrument tracking
  useEffect(() => {
    let animId: number;

    const pollVu = () => {
      setMicVuLevel(audioDetector.getVuLevel());
      animId = requestAnimationFrame(pollVu);
    };

    animId = requestAnimationFrame(pollVu);

    const unsubHit = audioDetector.onHit((transient) => {
      setActiveMicInstrument(transient.estimatedInstrument);
      setLastMicTransient(transient);
      setTimeout(() => {
        setActiveMicInstrument(prev => (prev === transient.estimatedInstrument ? null : prev));
      }, 150);

      // Log Virtual Kit hits and free-play mic hits (skip if Practice/Rudiment is actively logging enriched entries)
      const hitSource = transient.source || 'mic';
      if (isTranscriptRecordingRef.current && !practiceActiveRef.current && !rudimentActiveRef.current) {
        const isKit = activeTabRef.current === 'kit' || hitSource !== 'mic';
        handleLogTranscript({
          id: `tx_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          timestamp: transient.epochTime || Date.now(),
          context: isKit ? 'kit' : 'mic_listen',
          sessionTitle: isKit ? 'Virtual Drum Kit' : 'Free Play Microphone',
          instrument: transient.estimatedInstrument,
          source: hitSource,
          confidence: transient.confidence,
          peakFreqHz: transient.peakFreqHz,
          centroidHz: transient.centroidHz,
          peakDb: transient.peakDb,
          energy: transient.energy,
          matchedTrainedProfile: transient.matchedTrainedProfile
        });
      }
    });

    return () => {
      cancelAnimationFrame(animId);
      unsubHit();
    };
  }, [handleLogTranscript]);

  // Handle groove export from sequencer to practice studio
  const handleLoadCustomGrooveIntoStudio = (notes: NoteEvent[], bpm: number, title: string) => {
    setCustomGrooveNotes(notes);
    setCustomGrooveBpm(bpm);
    setCustomGrooveTitle(title);
    setActiveTab('studio');
  };

  // Handle switching lesson from progress dashboard
  const handleSelectLessonFromDashboard = (lessonId: string) => {
    setCustomGrooveNotes(null);
    setCustomGrooveBpm(null);
    setCustomGrooveTitle(null);
    setCurrentLessonId(lessonId);
    setActiveTab('studio');
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col selection:bg-amber-500 selection:text-black">
      
      {/* Global Header */}
      <Header
        activeTab={activeTab}
        setActiveTab={(tab) => {
          if (tab !== 'transcript') setSelectedSessionTranscriptId(null);
          setActiveTab(tab);
          drumSynth.getContext(); // Unlock audio on interaction
        }}
        micStatus={micStatus}
        micVuLevel={micVuLevel}
        onOpenMicLab={() => setIsMicLabOpen(true)}
        streakDays={stats.currentStreakDays}
        transcriptCount={transcript.length}
      />

      {/* Main Content View Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8">
        
        {/* Practice Studio */}
        {activeTab === 'studio' && (
          <PracticeStudio
            currentLessonId={currentLessonId}
            onSelectLesson={(id) => {
              setCustomGrooveNotes(null);
              setCustomGrooveBpm(null);
              setCustomGrooveTitle(null);
              setCurrentLessonId(id);
            }}
            customGrooveNotes={customGrooveNotes}
            customGrooveBpm={customGrooveBpm}
            customGrooveTitle={customGrooveTitle}
            micStatus={micStatus}
            onRequestMic={handleRequestMic}
            onOpenMicLab={() => setIsMicLabOpen(true)}
            onSessionFinished={reloadStats}
            onLogTranscript={handleLogTranscript}
            onPracticeActiveChange={handlePracticeActiveChange}
          />
        )}

        {/* Rudiment Gym */}
        {activeTab === 'rudiments' && (
          <RudimentTrainer
            onLogTranscript={handleLogTranscript}
            onRudimentActiveChange={handleRudimentActiveChange}
          />
        )}

        {/* Virtual Drum Kit */}
        {activeTab === 'kit' && (
          <div className="max-w-4xl mx-auto space-y-6">
            <LiveDrumPartStrip
              activeInstrument={activeMicInstrument}
              lastTransient={lastMicTransient}
            />
            <DrumPadKit activeMicInstrument={activeMicInstrument} />
          </div>
        )}

        {/* Groove Sequencer */}
        {activeTab === 'sequencer' && (
          <GrooveSequencer
            onLoadCustomGrooveIntoStudio={handleLoadCustomGrooveIntoStudio}
          />
        )}

        {/* Transcript History */}
        {activeTab === 'transcript' && (
          <TranscriptHistory
            entries={transcript}
            isRecording={isTranscriptRecording}
            onToggleRecording={() => setIsTranscriptRecording(r => !r)}
            onDeleteEntry={handleDeleteTranscriptEntry}
            onClearAll={handleClearTranscript}
            selectedSessionFilter={selectedSessionTranscriptId}
            onClearSessionFilter={() => setSelectedSessionTranscriptId(null)}
          />
        )}

        {/* Progress & Badges Dashboard */}
        {activeTab === 'progress' && (
          <ProgressDashboard
            stats={stats}
            sessions={sessions}
            onSelectLessonToPractice={handleSelectLessonFromDashboard}
            onRefreshData={reloadStats}
            onViewSessionTranscript={(sessionId) => {
              setSelectedSessionTranscriptId(sessionId);
              setActiveTab('transcript');
            }}
          />
        )}

      </main>

      {/* Quick Input Help Dock Footer */}
      <footer className="border-t border-slate-900 bg-slate-950/90 py-3 px-4 text-center text-xs text-slate-500">
        <div className="max-w-7xl mx-auto flex items-center justify-between flex-wrap gap-2 text-[11px]">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1 text-slate-400">
              <Mic className="w-3.5 h-3.5 text-emerald-400" />
              <span>Real Microphone Input: Web Audio API FFT & Spectral Transient Analysis</span>
            </span>
            <span className="hidden sm:flex items-center gap-1 text-slate-400">
              <Keyboard className="w-3.5 h-3.5 text-amber-400" />
              <span>Keyboard Controls: Space/B (Kick), S/D (Snare), H (Hi-Hat), C (Crash), R (Ride)</span>
            </span>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsExtensionModalOpen(true)}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-amber-300 font-semibold transition-colors cursor-pointer"
            >
              <Puzzle className="w-3.5 h-3.5" />
              <span>Chrome Extension</span>
            </button>
            <span className="text-slate-500">DrumSense Audio Engine v2.4</span>
          </div>
        </div>
      </footer>

      {/* Mic Calibration Lab Modal */}
      <MicCalibrationModal
        isOpen={isMicLabOpen}
        onClose={() => setIsMicLabOpen(false)}
        micStatus={micStatus}
        onRequestMic={handleRequestMic}
      />

      {/* Chrome Extension Download & Install Modal */}
      <ExtensionModal
        isOpen={isExtensionModalOpen}
        onClose={() => setIsExtensionModalOpen(false)}
      />

    </div>
  );
}
