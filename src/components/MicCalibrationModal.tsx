import React, { useEffect, useRef, useState } from 'react';
import { 
  X, 
  Mic, 
  Sliders, 
  Wand2, 
  Volume2, 
  CheckCircle2, 
  AlertTriangle, 
  HelpCircle,
  RefreshCw,
  Target,
  Trash2
} from 'lucide-react';
import { audioDetector, DetectedTransient, MicStatus } from '../utils/audioDetector';
import { DrumInstrument, MicSettings } from '../types/drum';
import { ALL_DRUM_PARTS, DRUM_PART_META } from '../utils/drumMetadata';
import { LiveDrumPartStrip } from './LiveDrumPartStrip';

interface MicCalibrationModalProps {
  isOpen: boolean;
  onClose: () => void;
  micStatus: MicStatus;
  onRequestMic: () => Promise<boolean>;
}

export const MicCalibrationModal: React.FC<MicCalibrationModalProps> = ({
  isOpen,
  onClose,
  micStatus,
  onRequestMic
}) => {
  const [settings, setSettings] = useState<MicSettings>(audioDetector.getSettings());
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDevice, setSelectedDevice] = useState<string>(settings.inputDeviceId || '');
  const [isCalibrating, setIsCalibrating] = useState<boolean>(false);
  const [lastTransient, setLastTransient] = useState<DetectedTransient | null>(null);
  const [activeInstrument, setActiveInstrument] = useState<DrumInstrument | null>(null);
  const [testHitsCount, setTestHitsCount] = useState<number>(0);

  // "Teach My Kit" training state
  const [trainedParts, setTrainedParts] = useState<DrumInstrument[]>(audioDetector.getTrainedInstruments());
  const [trainingPart, setTrainingPart] = useState<DrumInstrument | null>(null);

  const oscCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fftCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeTimerRef = useRef<number | null>(null);

  // Load available input devices & trained profiles
  useEffect(() => {
    if (isOpen) {
      audioDetector.getAudioDevices().then(devs => {
        setDevices(devs);
      });
      setSettings(audioDetector.getSettings());
      setTrainedParts(audioDetector.getTrainedInstruments());
    } else {
      audioDetector.cancelTrainingCapture();
      setTrainingPart(null);
    }
  }, [isOpen]);

  // Listen to transients while modal is open for live feedback
  useEffect(() => {
    if (!isOpen) return;
    const unsub = audioDetector.onHit((transient) => {
      setLastTransient(transient);
      setActiveInstrument(transient.estimatedInstrument);
      setTestHitsCount(c => c + 1);

      if (activeTimerRef.current) clearTimeout(activeTimerRef.current);
      activeTimerRef.current = window.setTimeout(() => {
        setActiveInstrument(null);
      }, 220);
    });
    return () => {
      unsub();
      if (activeTimerRef.current) clearTimeout(activeTimerRef.current);
    };
  }, [isOpen]);

  // Live Canvas Oscilloscope & 2048-pt FFT spectrum loop
  useEffect(() => {
    if (!isOpen) return;

    let animId: number;
    const waveBuffer = new Uint8Array(new ArrayBuffer(2048));
    const freqBuffer = new Uint8Array(new ArrayBuffer(1024));

    const draw = () => {
      // 1. Oscilloscope Drawing
      const oscCanvas = oscCanvasRef.current;
      if (oscCanvas) {
        const ctx = oscCanvas.getContext('2d');
        if (ctx) {
          const w = oscCanvas.width;
          const h = oscCanvas.height;

          ctx.fillStyle = '#050814';
          ctx.fillRect(0, 0, w, h);

          ctx.strokeStyle = '#1e293b';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, h / 2);
          ctx.lineTo(w, h / 2);
          ctx.stroke();

          const hasData = audioDetector.getWaveformData(waveBuffer);
          if (hasData) {
            const thresholdY = (h / 2) - (settings.noiseFloor * (h / 2) * 2.2);
            ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.moveTo(0, thresholdY);
            ctx.lineTo(w, thresholdY);
            ctx.moveTo(0, h - thresholdY);
            ctx.lineTo(w, h - thresholdY);
            ctx.stroke();
            ctx.setLineDash([]);

            ctx.lineWidth = 2;
            ctx.strokeStyle = '#06b6d4';
            ctx.beginPath();

            const sliceWidth = w / waveBuffer.length;
            let x = 0;

            for (let i = 0; i < waveBuffer.length; i++) {
              const v = waveBuffer[i] / 128.0;
              const y = (v * h) / 2;

              if (i === 0) {
                ctx.moveTo(x, y);
              } else {
                ctx.lineTo(x, y);
              }
              x += sliceWidth;
            }
            ctx.stroke();
          } else {
            ctx.strokeStyle = '#334155';
            ctx.beginPath();
            ctx.moveTo(0, h / 2);
            ctx.lineTo(w, h / 2);
            ctx.stroke();
          }
        }
      }

      // 2. FFT Spectrum Drawing (Log-spaced visual slices across 2048-pt bins)
      const fftCanvas = fftCanvasRef.current;
      if (fftCanvas) {
        const ctx = fftCanvas.getContext('2d');
        if (ctx) {
          const w = fftCanvas.width;
          const h = fftCanvas.height;

          ctx.fillStyle = '#050814';
          ctx.fillRect(0, 0, w, h);

          const hasData = audioDetector.getFrequencyData(freqBuffer);
          if (hasData) {
            // Focus on first 420 bins (~0 - 9kHz) where drum fundamentals and sizzle live
            const bars = 84;
            const barWidth = w / bars;

            for (let b = 0; b < bars; b++) {
              // Logarithmic-like mapping for clearer bass/tom resolution
              const startBin = Math.floor(Math.pow(b / bars, 1.7) * 420) + 1;
              const endBin = Math.max(startBin + 1, Math.floor(Math.pow((b + 1) / bars, 1.7) * 420) + 1);
              let maxVal = 0;
              for (let k = startBin; k < endBin && k < freqBuffer.length; k++) {
                if (freqBuffer[k] > maxVal) maxVal = freqBuffer[k];
              }
              const barHeight = (maxVal / 255) * h;

              // Acoustic color bands: ~23Hz per bin
              // <165Hz (bins <8): Kick/Sub
              // 165-1800Hz (bins 8-78): Tom/Snare body
              // 1800-4800Hz (bins 78-210): Snare wires
              // >4800Hz (bins 210+): Cymbals/Hats
              if (startBin < 8) {
                ctx.fillStyle = '#10b981';
              } else if (startBin < 78) {
                ctx.fillStyle = '#f43f5e';
              } else if (startBin < 210) {
                ctx.fillStyle = '#f59e0b';
              } else {
                ctx.fillStyle = '#facc15';
              }

              ctx.fillRect(b * barWidth, h - barHeight, Math.max(1, barWidth - 1), barHeight);
            }
          }
        }
      }

      animId = requestAnimationFrame(draw);
    };

    draw();

    return () => {
      cancelAnimationFrame(animId);
    };
  }, [isOpen, settings.noiseFloor]);

  if (!isOpen) return null;

  const handleSettingChange = (key: keyof MicSettings, val: number | string | boolean) => {
    const updated = { ...settings, [key]: val };
    setSettings(updated);
    audioDetector.saveSettings(updated);
  };

  const handleAutoCalibrate = async () => {
    setIsCalibrating(true);
    const newFloor = await audioDetector.autoCalibrateNoise();
    setSettings(prev => ({ ...prev, noiseFloor: newFloor }));
    setIsCalibrating(false);
  };

  const handleDeviceChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    const id = e.target.value;
    setSelectedDevice(id);
    handleSettingChange('inputDeviceId', id);
    await audioDetector.startListening(id);
  };

  const handleTeachPart = async (part: DrumInstrument) => {
    if (micStatus !== 'active') return;
    if (trainingPart === part) {
      audioDetector.cancelTrainingCapture();
      setTrainingPart(null);
      return;
    }
    setTrainingPart(part);
    const result = await audioDetector.startTrainingCapture(part);
    setTrainingPart(null);
    if (result) {
      setTrainedParts(audioDetector.getTrainedInstruments());
    }
  };

  const handleClearTraining = () => {
    audioDetector.clearTrainedProfile();
    setTrainedParts([]);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-3xl w-full max-h-[92vh] overflow-y-auto shadow-2xl p-4 sm:p-6 text-slate-100">
        
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Acoustic Hearing & Kit Calibration Lab</h2>
              <p className="text-xs text-slate-400">Real-time 2048-pt FFT drum part recognition, acoustic monitoring & custom kit training</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Status Banner */}
        <div className="mb-4">
          {micStatus === 'active' ? (
            <div className="flex items-center justify-between p-3 rounded-xl bg-emerald-950/40 border border-emerald-500/30 text-emerald-300 text-xs">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>Microphone active — analyzing acoustic drum transients in real time.</span>
              </div>
              <span className="font-mono font-bold bg-emerald-500/20 px-2 py-0.5 rounded text-[11px]">
                {testHitsCount} Hits Logged
              </span>
            </div>
          ) : micStatus === 'denied' ? (
            <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/30 text-rose-300 text-xs space-y-2">
              <div className="flex items-center gap-2 font-bold">
                <AlertTriangle className="w-4 h-4 text-rose-400" />
                <span>Microphone Permission Denied</span>
              </div>
              <p className="text-slate-300 text-[11px]">
                To detect real drum parts, enable microphone access in your browser:
                Click the lock/settings icon next to your browser address bar and set Microphone to &quot;Allow&quot;.
              </p>
              <button
                onClick={onRequestMic}
                className="px-3 py-1 bg-rose-600 hover:bg-rose-500 text-white rounded font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry Permission</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between p-3 rounded-xl bg-slate-800/60 border border-slate-700 text-slate-300 text-xs">
              <div className="flex items-center gap-2">
                <Mic className="w-4 h-4 text-amber-400" />
                <span>Microphone not currently connected.</span>
              </div>
              <button
                onClick={onRequestMic}
                className="px-3 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded font-bold text-xs cursor-pointer"
              >
                Enable Microphone
              </button>
            </div>
          )}
        </div>

        {/* Live 8-Part Drum Recognition Strip */}
        <div className="mb-4">
          <LiveDrumPartStrip
            activeInstrument={activeInstrument}
            lastTransient={lastTransient}
            compact
          />
        </div>

        {/* Visualizers Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
          <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
            <div className="flex justify-between items-center text-[11px] font-mono font-semibold text-slate-400 mb-1.5">
              <span>WAVEFORM OSCILLOSCOPE</span>
              <span className="text-amber-400">Dashed = Noise Floor</span>
            </div>
            <canvas
              ref={oscCanvasRef}
              width={320}
              height={90}
              className="w-full h-24 rounded bg-slate-950 block"
            />
          </div>

          <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
            <div className="flex justify-between items-center text-[11px] font-mono font-semibold text-slate-400 mb-1.5">
              <span>LOG FFT SPECTRUM</span>
              <span className="flex gap-1.5">
                <span className="text-emerald-400">Kick</span>
                <span className="text-rose-400">Body</span>
                <span className="text-amber-400">Wire</span>
                <span className="text-yellow-400">Hat</span>
              </span>
            </div>
            <canvas
              ref={fftCanvasRef}
              width={320}
              height={90}
              className="w-full h-24 rounded bg-slate-950 block"
            />
          </div>
        </div>

        {/* Teach My Kit Section */}
        <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 mb-4">
          <div className="flex items-center justify-between flex-wrap gap-2 mb-2.5">
            <div>
              <div className="text-xs font-bold text-white flex items-center gap-1.5">
                <Target className="w-4 h-4 text-amber-400" />
                <span>Teach My Kit (Optional Custom Acoustic Signatures)</span>
              </div>
              <p className="text-[11px] text-slate-400">
                Click any drum part below and strike that drum/surface 2 times so DrumSense learns your room &amp; kit sound.
              </p>
            </div>
            {trainedParts.length > 0 && (
              <button
                onClick={handleClearTraining}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-rose-950/60 text-slate-300 hover:text-rose-300 border border-slate-700 text-[11px] flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                <span>Reset Learned ({trainedParts.length})</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {ALL_DRUM_PARTS.map((part) => {
              const meta = DRUM_PART_META[part];
              const isTrained = trainedParts.includes(part);
              const isTraining = trainingPart === part;

              return (
                <button
                  key={part}
                  onClick={() => handleTeachPart(part)}
                  disabled={micStatus !== 'active'}
                  className={`px-2.5 py-2 rounded-xl border text-left transition-all cursor-pointer disabled:opacity-40 ${
                    isTraining
                      ? 'bg-amber-500/20 border-amber-400 text-amber-300 animate-pulse'
                      : isTrained
                      ? `${meta.colorBg} ${meta.colorBorder} ${meta.colorText}`
                      : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span>{meta.name}</span>
                    {isTrained && !isTraining && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
                  </div>
                  <div className="text-[10px] font-mono opacity-80 mt-0.5">
                    {isTraining ? 'Strike 2 times now...' : isTrained ? 'Signature learned' : 'Click to train'}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Calibration Sliders */}
        <div className="space-y-4 bg-slate-950/40 p-4 rounded-xl border border-slate-800 mb-4">
          
          {/* Auto Calibration + Sound Replacement Monitoring */}
          <div className="flex items-center justify-between flex-wrap gap-3 pb-3 border-b border-slate-800">
            <div>
              <div className="text-xs font-bold text-slate-200">Room Background Noise Calibrator</div>
              <div className="text-[11px] text-slate-400">Remain quiet for 1 second to auto-set the detection threshold.</div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => handleSettingChange('monitoringAudio', !settings.monitoringAudio)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  settings.monitoringAudio
                    ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                    : 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
                }`}
                title="Play realistic acoustic drum sound through speakers/headphones whenever a mic hit is detected"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>Sound Replace: {settings.monitoringAudio ? 'ON' : 'OFF'}</span>
              </button>

              <button
                onClick={handleAutoCalibrate}
                disabled={isCalibrating || micStatus !== 'active'}
                className="px-3 py-1.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 disabled:opacity-40 text-slate-950 font-bold rounded-lg text-xs flex items-center gap-1.5 shadow-md shadow-amber-500/20 cursor-pointer"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>{isCalibrating ? 'Measuring Silence...' : 'Auto-Calibrate'}</span>
              </button>
            </div>
          </div>

          {/* Sensitivity Slider */}
          <div>
            <div className="flex justify-between text-xs font-semibold text-slate-300 mb-1">
              <span>Detection Sensitivity</span>
              <span className="font-mono text-amber-400">{Math.round(settings.sensitivity * 100)}%</span>
            </div>
            <input
              type="range"
              min="0.1"
              max="1.0"
              step="0.05"
              value={settings.sensitivity}
              onChange={(e) => handleSettingChange('sensitivity', parseFloat(e.target.value))}
              className="w-full h-1.5 bg-slate-800 accent-amber-500 rounded cursor-pointer"
            />
            <p className="text-[10px] text-slate-400 mt-0.5">Higher sensitivity triggers on light ghost notes and pad taps; lower requires harder hits.</p>
          </div>

          {/* Noise Floor Threshold Slider */}
          <div>
            <div className="flex justify-between text-xs font-semibold text-slate-300 mb-1">
              <span>Noise Floor Rejection</span>
              <span className="font-mono text-amber-400">{(settings.noiseFloor * 100).toFixed(1)}%</span>
            </div>
            <input
              type="range"
              min="0.005"
              max="0.25"
              step="0.005"
              value={settings.noiseFloor}
              onChange={(e) => handleSettingChange('noiseFloor', parseFloat(e.target.value))}
              className="w-full h-1.5 bg-slate-800 accent-amber-500 rounded cursor-pointer"
            />
            <p className="text-[10px] text-slate-400 mt-0.5">Lower this if soft taps or claps aren&apos;t registering; raise it to ignore fans or room noise.</p>
          </div>

          {/* Debounce Window */}
          <div>
            <div className="flex justify-between text-xs font-semibold text-slate-300 mb-1">
              <span>Acoustic Debounce (Cool-off)</span>
              <span className="font-mono text-amber-400">{settings.debounceMs}ms</span>
            </div>
            <input
              type="range"
              min="40"
              max="160"
              step="5"
              value={settings.debounceMs}
              onChange={(e) => handleSettingChange('debounceMs', parseInt(e.target.value, 10))}
              className="w-full h-1.5 bg-slate-800 accent-amber-500 rounded cursor-pointer"
            />
            <p className="text-[10px] text-slate-400 mt-0.5">Prevents double-triggering caused by drumhead ringing and acoustic room reflections.</p>
          </div>

          {/* Device Selection */}
          {devices.length > 1 && (
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Select Audio Input Device</label>
              <select
                value={selectedDevice}
                onChange={handleDeviceChange}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 font-mono"
              >
                {devices.map(d => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label || `Microphone ${d.deviceId.substring(0, 8)}...`}
                  </option>
                ))}
              </select>
            </div>
          )}

        </div>

        {/* Footer */}
        <div className="flex items-center justify-between pt-2">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <HelpCircle className="w-3.5 h-3.5" />
            <span>Custom kit profiles and mic settings are saved locally in your browser.</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs rounded-xl cursor-pointer"
          >
            Done
          </button>
        </div>

      </div>
    </div>
  );
};
