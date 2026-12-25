import React from 'react';
import { 
  Volume2, 
  VolumeX, 
  Mic, 
  MicOff, 
  Flame, 
  Sliders, 
  PlaySquare, 
  Dumbbell, 
  Grid, 
  Music, 
  BarChart2,
  AlertCircle,
  ScrollText
} from 'lucide-react';
import { drumSynth } from '../utils/audioSynthesizer';
import { MicStatus } from '../utils/audioDetector';

export type ActiveTab = 'studio' | 'rudiments' | 'kit' | 'sequencer' | 'transcript' | 'calibration' | 'progress';

interface HeaderProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  micStatus: MicStatus;
  micVuLevel: number;
  onOpenMicLab: () => void;
  streakDays: number;
  transcriptCount?: number;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  micStatus,
  micVuLevel,
  onOpenMicLab,
  streakDays,
  transcriptCount = 0
}) => {
  const [isMuted, setIsMuted] = React.useState(drumSynth.isSoundMuted());
  const [volume, setVolume] = React.useState(drumSynth.getVolume());

  const handleMuteToggle = () => {
    const muted = drumSynth.toggleMute();
    setIsMuted(muted);
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    setVolume(val);
    drumSynth.setVolume(val);
    if (isMuted && val > 0) {
      drumSynth.toggleMute();
      setIsMuted(false);
    }
  };

  return (
    <header className="sticky top-0 z-40 bg-slate-900/95 backdrop-blur-md border-b border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5">
        <div className="flex items-center justify-between gap-2 sm:gap-4 flex-wrap">
          
          {/* Logo & Brand */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white p-1 flex items-center justify-center shadow-lg shadow-amber-500/20 overflow-hidden border border-amber-400/30">
              <img
                src="/assets/aistudio/R10Xcin6TMK6eSAl_0f018383.png"
                alt="DrumSense Logo"
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-lg sm:text-xl tracking-tight bg-gradient-to-r from-amber-400 via-orange-300 to-rose-400 bg-clip-text text-transparent">
                  DrumSense
                </span>
                <span className="hidden sm:inline-block text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 uppercase tracking-wider">
                  Audio AI
                </span>
              </div>
              <p className="text-xs text-slate-400 hidden sm:block">Acoustic Drum Timing & Rhythm Sense</p>
            </div>
          </div>

          {/* Navigation Tabs */}
          <nav className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto py-1 max-w-full">
            <button
              onClick={() => setActiveTab('studio')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'studio'
                  ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/25'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
              }`}
            >
              <PlaySquare className="w-4 h-4" />
              <span>Practice</span>
            </button>

            <button
              onClick={() => setActiveTab('rudiments')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'rudiments'
                  ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/25'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
              }`}
            >
              <Dumbbell className="w-4 h-4" />
              <span>Rudiment Gym</span>
            </button>

            <button
              onClick={() => setActiveTab('kit')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'kit'
                  ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/25'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
              }`}
            >
              <Music className="w-4 h-4" />
              <span>Virtual Kit</span>
            </button>

            <button
              onClick={() => setActiveTab('sequencer')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'sequencer'
                  ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/25'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
              }`}
            >
              <Grid className="w-4 h-4" />
              <span>Sequencer</span>
            </button>

            <button
              onClick={() => setActiveTab('transcript')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'transcript'
                  ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/25'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
              }`}
            >
              <ScrollText className="w-4 h-4" />
              <span>Transcript</span>
              {transcriptCount > 0 && (
                <span
                  className={`text-[10px] font-mono font-bold px-1.5 py-0.2 rounded-full ${
                    activeTab === 'transcript'
                      ? 'bg-slate-950/20 text-slate-950'
                      : 'bg-slate-800 text-amber-400'
                  }`}
                >
                  {transcriptCount > 99 ? '99+' : transcriptCount}
                </span>
              )}
            </button>

            <button
              onClick={() => setActiveTab('progress')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'progress'
                  ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/25'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
              }`}
            >
              <BarChart2 className="w-4 h-4" />
              <span>Progress</span>
            </button>
          </nav>

          {/* Quick Actions: Mic Status, Streak, Volume */}
          <div className="flex items-center gap-2 sm:gap-3 ml-auto sm:ml-0">
            {/* Streak Badge */}
            <div className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-orange-500/10 border border-orange-500/20 text-orange-400 text-xs font-bold" title="Current Practice Streak">
              <Flame className="w-3.5 h-3.5 fill-orange-400" />
              <span>{streakDays}d</span>
            </div>

            {/* Mic Status & Lab Button */}
            <button
              onClick={onOpenMicLab}
              className={`flex items-center gap-2 px-2.5 py-1 rounded-lg border text-xs font-semibold transition-all ${
                micStatus === 'active'
                  ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-400 hover:bg-emerald-900/60'
                  : micStatus === 'denied' || micStatus === 'error'
                  ? 'bg-rose-950/60 border-rose-500/40 text-rose-400 hover:bg-rose-900/60'
                  : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-700/80'
              }`}
              title="Configure real microphone input, sensitivity, and calibration"
            >
              {micStatus === 'active' ? (
                <>
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                  </span>
                  <Mic className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="hidden sm:inline">Mic Active</span>
                  {/* Miniature VU bar */}
                  <div className="w-10 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-emerald-400 transition-all duration-75"
                      style={{ width: `${Math.min(100, Math.round(micVuLevel * 100))}%` }}
                    />
                  </div>
                </>
              ) : micStatus === 'denied' || micStatus === 'error' ? (
                <>
                  <AlertCircle className="w-3.5 h-3.5 text-rose-400" />
                  <span className="hidden sm:inline">Mic Blocked</span>
                </>
              ) : (
                <>
                  <MicOff className="w-3.5 h-3.5 text-slate-400" />
                  <span className="hidden sm:inline">Mic Setup</span>
                </>
              )}
              <Sliders className="w-3 h-3 text-slate-400" />
            </button>

            {/* Master Volume Controls */}
            <div className="flex items-center gap-1.5 bg-slate-800/60 border border-slate-700/60 rounded-lg px-2 py-1">
              <button
                onClick={handleMuteToggle}
                className="text-slate-400 hover:text-white transition-colors"
                title={isMuted ? 'Unmute Sound' : 'Mute Sound'}
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="w-4 h-4 text-rose-400" />
                ) : (
                  <Volume2 className="w-4 h-4 text-slate-300" />
                )}
              </button>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={isMuted ? 0 : volume}
                onChange={handleVolumeChange}
                className="w-14 sm:w-20 h-1 accent-amber-500 bg-slate-700 rounded-lg cursor-pointer"
                title={`Volume: ${Math.round(volume * 100)}%`}
              />
            </div>

          </div>

        </div>
      </div>
    </header>
  );
};
