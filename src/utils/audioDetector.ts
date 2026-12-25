/**
 * Real-time Microphone Audio Input & Acoustic Drum Part Classifier
 * Uses Web Audio API (2048-pt FFT), 1-frame peak transient capture,
 * 8-band bin-normalized spectral fingerprinting, spectral centroid,
 * zero-crossing rate (ZCR), and optional custom kit training profiles
 * to identify which exact drum part is being struck in real time.
 */

import { DrumInstrument, MicSettings, SpectralBands, SpectralFingerprint } from '../types/drum';
import { drumSynth } from './audioSynthesizer';

export type MicStatus = 'uninitialized' | 'requesting' | 'active' | 'denied' | 'error' | 'stopped';

export interface DetectedTransient {
  timestamp: number;      // AudioContext current time at exact onset start
  epochTime: number;      // Date.now()
  energy: number;         // 0 to 1
  peakDb: number;         // decibels
  frequencyBand: 'low' | 'mid' | 'high';
  estimatedInstrument: DrumInstrument;
  confidence: number;     // 0 to 100
  peakFreqHz: number;
  centroidHz: number;
  fingerprint: SpectralFingerprint;
  matchedTrainedProfile: boolean;
  source?: 'mic' | 'pad' | 'keyboard';
}

export type HitCallback = (transient: DetectedTransient) => void;

interface PendingOnset {
  onsetTimestamp: number;
  onsetMs: number;
  maxRms: number;
  maxFreqData: Float32Array;
  bestTimeData: Uint8Array;
  framesCaptured: number;
}

const MIC_SETTINGS_KEY = 'drumsense_mic_settings_v2';
const KIT_PROFILES_KEY = 'drumsense_kit_profiles_v1';

class AudioDetector {
  private audioCtx: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private analyserNode: AnalyserNode | null = null;
  private filterNode: BiquadFilterNode | null = null;
  private silentGainNode: GainNode | null = null;

  private animationFrameId: number | null = null;
  private isListening: boolean = false;
  private status: MicStatus = 'uninitialized';
  private errorMessage: string | null = null;

  // Analysis buffers
  private timeData: Uint8Array<ArrayBuffer> | null = null;
  private freqData: Uint8Array<ArrayBuffer> | null = null;
  private prevFreqData: Float32Array<ArrayBuffer> | null = null;

  // Settings
  private settings: MicSettings = {
    sensitivity: 0.75,      // 0 to 1
    noiseFloor: 0.02,       // 0.005 to 0.25
    debounceMs: 75,         // Prevent acoustic echo double-trigger
    frequencyFilter: 'all',
    monitoringAudio: false
  };

  // Learned per-instrument fingerprints from "Teach My Kit"
  private trainedProfiles: Partial<Record<DrumInstrument, SpectralFingerprint>> = {};
  private trainingTarget: DrumInstrument | null = null;
  private trainingSamples: SpectralFingerprint[] = [];
  private trainingResolve: ((profile: SpectralFingerprint | null) => void) | null = null;

  // State
  private lastHitTime: number = 0;
  private speakerEchoGuardUntil: number = 0;
  private currentVuLevel: number = 0;
  private hitListeners: Set<HitCallback> = new Set();
  private backgroundNoiseAverage: number = 0.005;
  private recentRmsAverage: number = 0.005;
  private pendingOnset: PendingOnset | null = null;

  constructor() {
    this.loadSettings();
    this.loadTrainedProfiles();
  }

  private loadSettings() {
    try {
      const saved = localStorage.getItem(MIC_SETTINGS_KEY);
      if (saved) {
        this.settings = { ...this.settings, ...JSON.parse(saved) };
      }
    } catch {
      // Ignore storage errors
    }
  }

  private loadTrainedProfiles() {
    try {
      const saved = localStorage.getItem(KIT_PROFILES_KEY);
      if (saved) {
        this.trainedProfiles = JSON.parse(saved);
      }
    } catch {
      this.trainedProfiles = {};
    }
  }

  public saveSettings(newSettings: Partial<MicSettings>) {
    this.settings = { ...this.settings, ...newSettings };
    try {
      localStorage.setItem(MIC_SETTINGS_KEY, JSON.stringify(this.settings));
    } catch {
      // Ignore
    }
  }

  public getSettings(): MicSettings {
    return { ...this.settings };
  }

  public getStatus(): MicStatus {
    return this.status;
  }

  public getErrorMessage(): string | null {
    return this.errorMessage;
  }

  public getVuLevel(): number {
    return this.currentVuLevel;
  }

  public getTrainedInstruments(): DrumInstrument[] {
    return Object.keys(this.trainedProfiles) as DrumInstrument[];
  }

  public clearTrainedProfile(instrument?: DrumInstrument) {
    if (instrument) {
      delete this.trainedProfiles[instrument];
    } else {
      this.trainedProfiles = {};
    }
    try {
      localStorage.setItem(KIT_PROFILES_KEY, JSON.stringify(this.trainedProfiles));
    } catch {
      // Ignore
    }
  }

  /**
   * Capture 2 strikes for a specific drum part to learn its exact acoustic signature
   */
  public startTrainingCapture(instrument: DrumInstrument): Promise<SpectralFingerprint | null> {
    if (!this.isListening) {
      return Promise.resolve(null);
    }
    this.trainingTarget = instrument;
    this.trainingSamples = [];

    return new Promise((resolve) => {
      this.trainingResolve = resolve;
      // Safety timeout after 10 seconds
      setTimeout(() => {
        if (this.trainingTarget === instrument) {
          this.cancelTrainingCapture();
        }
      }, 10000);
    });
  }

  public cancelTrainingCapture() {
    this.trainingTarget = null;
    this.trainingSamples = [];
    if (this.trainingResolve) {
      this.trainingResolve(null);
      this.trainingResolve = null;
    }
  }

  public onHit(callback: HitCallback): () => void {
    this.hitListeners.add(callback);
    return () => this.hitListeners.delete(callback);
  }

  /**
   * Request microphone stream and setup audio processing graph
   */
  public async startListening(deviceId?: string): Promise<boolean> {
    if (this.isListening && this.mediaStream && !deviceId) {
      return true;
    }
    if (deviceId && this.isListening) {
      this.stopListening();
    }

    this.status = 'requesting';
    this.errorMessage = null;

    try {
      const constraints: MediaStreamConstraints = {
        audio: {
          deviceId: deviceId ? { exact: deviceId } : undefined,
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        }
      };

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraints);
      } catch (firstErr) {
        console.warn('Fallback standard mic constraints:', firstErr);
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      }

      this.mediaStream = stream;

      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.audioCtx = new AudioCtx();
      if (this.audioCtx.state === 'suspended') {
        await this.audioCtx.resume();
      }

      // Create Audio Nodes
      this.sourceNode = this.audioCtx.createMediaStreamSource(stream);

      // High-pass filter to reject subsonic handling rumble (<30Hz) while keeping deep Kick fundamentals (40-80Hz)
      this.filterNode = this.audioCtx.createBiquadFilter();
      this.filterNode.type = 'highpass';
      this.filterNode.frequency.setValueAtTime(30, this.audioCtx.currentTime);

      // 2048-pt FFT (~21.5 Hz per bin) with 0 smoothing for razor-sharp transient analysis
      this.analyserNode = this.audioCtx.createAnalyser();
      this.analyserNode.fftSize = 2048;
      this.analyserNode.smoothingTimeConstant = 0.0;

      // Silent sink node so all browsers continuously pull audio frames
      this.silentGainNode = this.audioCtx.createGain();
      this.silentGainNode.gain.setValueAtTime(0, this.audioCtx.currentTime);

      this.sourceNode.connect(this.filterNode);
      this.filterNode.connect(this.analyserNode);
      this.analyserNode.connect(this.silentGainNode);
      this.silentGainNode.connect(this.audioCtx.destination);

      // Allocate buffers
      const bufferLength = this.analyserNode.frequencyBinCount; // 1024 bins
      this.timeData = new Uint8Array(new ArrayBuffer(this.analyserNode.fftSize));
      this.freqData = new Uint8Array(new ArrayBuffer(bufferLength));
      this.prevFreqData = new Float32Array(new ArrayBuffer(bufferLength * 4));

      this.isListening = true;
      this.status = 'active';

      this.loop();
      return true;
    } catch (err: unknown) {
      console.error('Microphone access failed:', err);
      const error = err as Error;
      if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
        this.status = 'denied';
        this.errorMessage = 'Microphone permission was denied. Please allow microphone access in your browser settings to detect your drumming.';
      } else if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
        this.status = 'error';
        this.errorMessage = 'No microphone device was detected on your system. You can still play using the on-screen pads or keyboard!';
      } else {
        this.status = 'error';
        this.errorMessage = `Microphone setup failed: ${error.message || 'Unknown error'}. You can still use the virtual drum pads.`;
      }
      this.isListening = false;
      return false;
    }
  }

  /**
   * Stop microphone audio capture
   */
  public stopListening() {
    this.isListening = false;
    this.pendingOnset = null;
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach(track => track.stop());
      this.mediaStream = null;
    }
    if (this.sourceNode) {
      this.sourceNode.disconnect();
      this.sourceNode = null;
    }
    if (this.silentGainNode) {
      this.silentGainNode.disconnect();
      this.silentGainNode = null;
    }
    if (this.audioCtx && this.audioCtx.state !== 'closed') {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    this.status = 'stopped';
    this.currentVuLevel = 0;
  }

  /**
   * Compute 8-band bin-normalized spectral fingerprint, centroid, peak freq, and ZCR
   */
  private extractFingerprint(
    freqMag: ArrayLike<number>,
    timeBytes: ArrayLike<number>,
    sampleRate: number,
    fftSize: number
  ): SpectralFingerprint {
    const binWidth = sampleRate / fftSize;
    const binCount = freqMag.length;

    const bandAccum = {
      subBass: { sum: 0, count: 0 },     // 35 - 95 Hz
      kickPunch: { sum: 0, count: 0 },   // 95 - 165 Hz
      lowTom: { sum: 0, count: 0 },      // 165 - 260 Hz
      snareBody: { sum: 0, count: 0 },   // 260 - 550 Hz
      midShell: { sum: 0, count: 0 },    // 550 - 1800 Hz
      snareWire: { sum: 0, count: 0 },   // 1800 - 4800 Hz
      cymbalWash: { sum: 0, count: 0 },  // 4800 - 9000 Hz
      airSizzle: { sum: 0, count: 0 },   // 9000 - 16000 Hz
    };

    let weightedFreqSum = 0;
    let totalWeight = 0;
    let peakBinVal = -1;
    let peakFreqHz = 200;

    for (let i = 1; i < binCount; i++) {
      const freq = i * binWidth;
      if (freq < 35 || freq > 16000) continue;

      const mag = freqMag[i];
      // Use squared magnitude for true acoustic energy weighting
      const energy = mag * mag;
      weightedFreqSum += freq * energy;
      totalWeight += energy;

      if (mag > peakBinVal) {
        peakBinVal = mag;
        peakFreqHz = Math.round(freq);
      }

      if (freq < 95) {
        bandAccum.subBass.sum += energy;
        bandAccum.subBass.count++;
      } else if (freq < 165) {
        bandAccum.kickPunch.sum += energy;
        bandAccum.kickPunch.count++;
      } else if (freq < 260) {
        bandAccum.lowTom.sum += energy;
        bandAccum.lowTom.count++;
      } else if (freq < 550) {
        bandAccum.snareBody.sum += energy;
        bandAccum.snareBody.count++;
      } else if (freq < 1800) {
        bandAccum.midShell.sum += energy;
        bandAccum.midShell.count++;
      } else if (freq < 4800) {
        bandAccum.snareWire.sum += energy;
        bandAccum.snareWire.count++;
      } else if (freq < 9000) {
        bandAccum.cymbalWash.sum += energy;
        bandAccum.cymbalWash.count++;
      } else {
        bandAccum.airSizzle.sum += energy;
        bandAccum.airSizzle.count++;
      }
    }

    // Mean energy per bin in each band (prevents wide high-freq bands from dominating narrow bass bands)
    const rawBands: SpectralBands = {
      subBass: bandAccum.subBass.count > 0 ? Math.sqrt(bandAccum.subBass.sum / bandAccum.subBass.count) : 0,
      kickPunch: bandAccum.kickPunch.count > 0 ? Math.sqrt(bandAccum.kickPunch.sum / bandAccum.kickPunch.count) : 0,
      lowTom: bandAccum.lowTom.count > 0 ? Math.sqrt(bandAccum.lowTom.sum / bandAccum.lowTom.count) : 0,
      snareBody: bandAccum.snareBody.count > 0 ? Math.sqrt(bandAccum.snareBody.sum / bandAccum.snareBody.count) : 0,
      midShell: bandAccum.midShell.count > 0 ? Math.sqrt(bandAccum.midShell.sum / bandAccum.midShell.count) : 0,
      snareWire: bandAccum.snareWire.count > 0 ? Math.sqrt(bandAccum.snareWire.sum / bandAccum.snareWire.count) : 0,
      cymbalWash: bandAccum.cymbalWash.count > 0 ? Math.sqrt(bandAccum.cymbalWash.sum / bandAccum.cymbalWash.count) : 0,
      airSizzle: bandAccum.airSizzle.count > 0 ? Math.sqrt(bandAccum.airSizzle.sum / bandAccum.airSizzle.count) : 0,
    };

    const bandTotal =
      rawBands.subBass +
      rawBands.kickPunch +
      rawBands.lowTom +
      rawBands.snareBody +
      rawBands.midShell +
      rawBands.snareWire +
      rawBands.cymbalWash +
      rawBands.airSizzle +
      0.0001;

    const bands: SpectralBands = {
      subBass: rawBands.subBass / bandTotal,
      kickPunch: rawBands.kickPunch / bandTotal,
      lowTom: rawBands.lowTom / bandTotal,
      snareBody: rawBands.snareBody / bandTotal,
      midShell: rawBands.midShell / bandTotal,
      snareWire: rawBands.snareWire / bandTotal,
      cymbalWash: rawBands.cymbalWash / bandTotal,
      airSizzle: rawBands.airSizzle / bandTotal,
    };

    const centroidHz = totalWeight > 0 ? Math.round(weightedFreqSum / totalWeight) : 400;

    // Zero-Crossing Rate (distinguishes smooth low-freq waves from noisy wires/cymbals)
    let zeroCrossings = 0;
    for (let i = 1; i < timeBytes.length; i++) {
      const prev = timeBytes[i - 1] - 128;
      const curr = timeBytes[i] - 128;
      if ((prev >= 0 && curr < 0) || (prev < 0 && curr >= 0)) {
        zeroCrossings++;
      }
    }
    const zcr = zeroCrossings / timeBytes.length;

    return { bands, centroidHz, peakFreqHz, zcr };
  }

  /**
   * Classify which drum part was hit using custom trained profiles (if any) + acoustic scoring
   */
  private classifyDrumPart(fp: SpectralFingerprint, rms: number): {
    instrument: DrumInstrument;
    confidence: number;
    band: 'low' | 'mid' | 'high';
    matchedTrainedProfile: boolean;
  } {
    const trainedKeys = Object.keys(this.trainedProfiles) as DrumInstrument[];

    // 1. Check custom trained kit profiles first using cosine similarity + centroid proximity
    if (trainedKeys.length >= 2) {
      let bestTrained: DrumInstrument | null = null;
      let bestScore = -1;
      let secondScore = -1;

      const vecA = Object.values(fp.bands);

      for (const inst of trainedKeys) {
        const profile = this.trainedProfiles[inst];
        if (!profile) continue;
        const vecB = Object.values(profile.bands);

        let dot = 0;
        let normA = 0;
        let normB = 0;
        for (let i = 0; i < vecA.length; i++) {
          dot += vecA[i] * vecB[i];
          normA += vecA[i] * vecA[i];
          normB += vecB[i] * vecB[i];
        }
        const cosineSim = dot / (Math.sqrt(normA * normB) + 0.0001);
        const centroidDiff = Math.abs(Math.log2((fp.centroidHz + 50) / (profile.centroidHz + 50)));
        const centroidScore = Math.max(0, 1 - centroidDiff * 0.25);
        const zcrDiff = Math.abs(fp.zcr - profile.zcr);
        const zcrScore = Math.max(0, 1 - zcrDiff * 2.0);

        const combined = cosineSim * 0.65 + centroidScore * 0.25 + zcrScore * 0.10;
        if (combined > bestScore) {
          secondScore = bestScore;
          bestScore = combined;
          bestTrained = inst;
        } else if (combined > secondScore) {
          secondScore = combined;
        }
      }

      if (bestTrained && bestScore > 0.78) {
        const margin = Math.max(0, bestScore - Math.max(0, secondScore));
        const confidence = Math.min(99, Math.round(bestScore * 82 + margin * 60));
        const band: 'low' | 'mid' | 'high' =
          bestTrained === 'kick' || bestTrained === 'tomLow' ? 'low' :
          bestTrained === 'hihatClosed' || bestTrained === 'hihatOpen' || bestTrained === 'crash' || bestTrained === 'ride' ? 'high' : 'mid';
        return {
          instrument: bestTrained,
          confidence,
          band,
          matchedTrainedProfile: true
        };
      }
    }

    // 2. Acoustic Physics Multi-Feature Classifier (works out of the box on drums, pads, or desks)
    const b = fp.bands;
    const lowMass = b.subBass + b.kickPunch;
    const tomMass = b.kickPunch + b.lowTom + b.snareBody;
    const wireAndSizzle = b.snareWire + b.cymbalWash + b.airSizzle;
    const metallicTop = b.cymbalWash + b.airSizzle;

    const scores: Record<DrumInstrument, number> = {
      kick:
        b.subBass * 2.6 +
        b.kickPunch * 1.4 -
        wireAndSizzle * 1.1 +
        (fp.centroidHz < 420 ? 0.35 : 0) +
        (fp.peakFreqHz < 125 ? 0.35 : 0) +
        (fp.zcr < 0.08 ? 0.2 : -0.2),

      tomLow:
        b.kickPunch * 1.7 +
        b.lowTom * 1.9 +
        b.snareBody * 0.4 -
        metallicTop * 1.2 +
        (fp.peakFreqHz >= 85 && fp.peakFreqHz < 165 ? 0.35 : 0) +
        (fp.centroidHz >= 160 && fp.centroidHz < 650 ? 0.25 : 0) +
        (fp.zcr < 0.11 ? 0.15 : 0),

      tomHigh:
        b.lowTom * 1.4 +
        b.snareBody * 1.7 +
        b.midShell * 0.5 -
        b.cymbalWash * 1.0 -
        b.snareWire * 0.55 +
        (fp.peakFreqHz >= 165 && fp.peakFreqHz < 340 ? 0.35 : 0) +
        (fp.zcr < 0.14 ? 0.18 : 0),

      snare:
        (b.lowTom + b.snareBody) * 1.15 +
        b.snareWire * 1.55 +
        b.midShell * 0.7 +
        // Snare signature: simultaneous body AND crisp wire sizzle
        (tomMass > 0.20 && b.snareWire > 0.12 ? 0.42 : 0) +
        (fp.centroidHz >= 550 && fp.centroidHz <= 3200 ? 0.25 : 0) +
        (fp.zcr >= 0.08 && fp.zcr <= 0.28 ? 0.15 : 0),

      hihatClosed:
        b.airSizzle * 2.1 +
        b.cymbalWash * 1.2 -
        lowMass * 1.6 -
        b.snareBody * 0.9 +
        (fp.centroidHz > 4200 ? 0.38 : 0) +
        (fp.zcr > 0.22 ? 0.25 : 0) +
        (rms < 0.22 ? 0.12 : 0),

      hihatOpen:
        b.cymbalWash * 1.7 +
        b.airSizzle * 1.3 +
        b.snareWire * 0.7 -
        lowMass * 1.4 +
        (fp.centroidHz >= 2800 && fp.centroidHz <= 5500 ? 0.30 : 0) +
        (fp.zcr > 0.18 ? 0.15 : 0) +
        (rms >= 0.12 && rms < 0.32 ? 0.12 : 0),

      ride:
        b.midShell * 1.45 +
        b.snareWire * 1.15 +
        b.cymbalWash * 0.9 -
        b.subBass * 1.4 +
        (fp.peakFreqHz >= 500 && fp.peakFreqHz <= 3500 ? 0.32 : 0) +
        (fp.centroidHz >= 1800 && fp.centroidHz <= 4200 ? 0.22 : 0),

      crash:
        b.snareWire * 1.35 +
        b.cymbalWash * 1.75 +
        b.midShell * 0.65 -
        b.subBass * 1.1 +
        (rms >= 0.20 ? 0.30 : -0.1) +
        (fp.centroidHz >= 2400 && fp.centroidHz <= 6200 ? 0.22 : 0) +
        (fp.zcr > 0.16 ? 0.15 : 0)
    };

    let bestInst: DrumInstrument = 'snare';
    let bestVal = -Infinity;
    let secondVal = -Infinity;

    for (const inst of Object.keys(scores) as DrumInstrument[]) {
      if (scores[inst] > bestVal) {
        secondVal = bestVal;
        bestVal = scores[inst];
        bestInst = inst;
      } else if (scores[inst] > secondVal) {
        secondVal = scores[inst];
      }
    }

    const margin = Math.max(0, bestVal - secondVal);
    const confidence = Math.max(58, Math.min(98, Math.round(66 + margin * 75)));

    const band: 'low' | 'mid' | 'high' =
      bestInst === 'kick' || bestInst === 'tomLow' ? 'low' :
      bestInst === 'hihatClosed' || bestInst === 'hihatOpen' || bestInst === 'crash' || bestInst === 'ride' ? 'high' : 'mid';

    return {
      instrument: bestInst,
      confidence,
      band,
      matchedTrainedProfile: false
    };
  }

  /**
   * Main real-time onset detection frame loop with 1-frame peak transient capture
   */
  private loop = () => {
    if (!this.isListening || !this.analyserNode || !this.audioCtx) {
      return;
    }

    this.analyserNode.getByteTimeDomainData(this.timeData!);
    this.analyserNode.getByteFrequencyData(this.freqData!);

    const nowSeconds = this.audioCtx.currentTime;
    const nowMs = performance.now();

    // 1. Calculate RMS Time-Domain Energy
    let sumSquares = 0;
    const timeLength = this.timeData!.length;
    for (let i = 0; i < timeLength; i++) {
      const normalized = (this.timeData![i] - 128) / 128;
      sumSquares += normalized * normalized;
    }
    const rms = Math.sqrt(sumSquares / timeLength);
    this.currentVuLevel = Math.min(1, rms * 8);

    // 2. Calculate Positive Spectral Flux
    const binCount = this.analyserNode.frequencyBinCount;
    let spectralFlux = 0;
    for (let i = 0; i < binCount; i++) {
      const currentVal = this.freqData![i] / 255;
      const prevVal = this.prevFreqData![i];
      const diff = currentVal - prevVal;
      if (diff > 0) {
        spectralFlux += diff;
      }
      this.prevFreqData![i] = currentVal;
    }

    // 3. Handle 1-frame peak capture if an onset started on the previous frame
    if (this.pendingOnset) {
      const p = this.pendingOnset;
      if (rms > p.maxRms) {
        p.maxRms = rms;
        p.bestTimeData.set(this.timeData!);
      }
      for (let i = 0; i < binCount; i++) {
        const val = this.freqData![i] / 255;
        if (val > p.maxFreqData[i]) {
          p.maxFreqData[i] = val;
        }
      }
      p.framesCaptured++;

      // After capturing peak across 2 frames (~16ms), classify the full drum body + wires!
      if (p.framesCaptured >= 2) {
        this.finalizeOnset(p);
        this.pendingOnset = null;
      }

      this.recentRmsAverage = 0.85 * this.recentRmsAverage + 0.15 * rms;
      this.animationFrameId = requestAnimationFrame(this.loop);
      return;
    }

    // 4. Adaptively track ambient noise floor
    if (rms < Math.max(0.015, this.settings.noiseFloor)) {
      this.backgroundNoiseAverage = 0.96 * this.backgroundNoiseAverage + 0.04 * rms;
    }

    // 5. Transient Spike Evaluation
    const adaptiveFloor = Math.max(
      this.settings.noiseFloor * 0.55,
      this.backgroundNoiseAverage * 1.8,
      0.008
    );
    const triggerThreshold = adaptiveFloor + (1.05 - this.settings.sensitivity) * 0.085;
    const fluxThreshold = 2.0 + (1.0 - this.settings.sensitivity) * 6.5;
    const onsetRatio = 1.75 - this.settings.sensitivity * 0.45;
    const isSharpOnset = rms > this.recentRmsAverage * onsetRatio;

    this.recentRmsAverage = 0.85 * this.recentRmsAverage + 0.15 * rms;

    const isRmsSpike = rms > triggerThreshold && (isSharpOnset || rms > triggerThreshold * 1.5);
    const isFluxSpike = rms > adaptiveFloor * 1.35 && isSharpOnset && spectralFlux > fluxThreshold;
    const timeSinceLastHit = nowMs - this.lastHitTime;
    const inEchoGuard = nowMs < this.speakerEchoGuardUntil;

    if ((isRmsSpike || isFluxSpike) && timeSinceLastHit > this.settings.debounceMs && !inEchoGuard) {
      this.lastHitTime = nowMs;

      const maxFreqCopy = new Float32Array(binCount);
      for (let i = 0; i < binCount; i++) {
        maxFreqCopy[i] = this.freqData![i] / 255;
      }

      this.pendingOnset = {
        onsetTimestamp: nowSeconds,
        onsetMs: nowMs,
        maxRms: rms,
        maxFreqData: maxFreqCopy,
        bestTimeData: new Uint8Array(this.timeData!),
        framesCaptured: 1
      };
    }

    this.animationFrameId = requestAnimationFrame(this.loop);
  };

  /**
   * Finalize peak-captured transient, run acoustic classification, and dispatch event
   */
  private finalizeOnset(p: PendingOnset) {
    if (!this.audioCtx || !this.analyserNode) return;

    const fingerprint = this.extractFingerprint(
      p.maxFreqData,
      p.bestTimeData,
      this.audioCtx.sampleRate,
      this.analyserNode.fftSize
    );

    // If user is currently training a specific drum part in Calibration Lab
    if (this.trainingTarget) {
      this.trainingSamples.push(fingerprint);
      if (this.trainingSamples.length >= 2) {
        const avgProfile = this.averageFingerprints(this.trainingSamples);
        this.trainedProfiles[this.trainingTarget] = avgProfile;
        try {
          localStorage.setItem(KIT_PROFILES_KEY, JSON.stringify(this.trainedProfiles));
        } catch {
          // Ignore
        }
        const resolveFn = this.trainingResolve;
        this.trainingTarget = null;
        this.trainingSamples = [];
        this.trainingResolve = null;
        if (resolveFn) resolveFn(avgProfile);
      }
    }

    const classification = this.classifyDrumPart(fingerprint, p.maxRms);

    const passesFilter =
      this.settings.frequencyFilter === 'all' ||
      this.settings.frequencyFilter === classification.band;

    if (!passesFilter) return;

    const peakDb = 20 * Math.log10(Math.max(0.00001, p.maxRms));
    const energy = Math.min(1, p.maxRms * 5);

    const transient: DetectedTransient = {
      timestamp: p.onsetTimestamp,
      epochTime: Date.now(),
      energy,
      peakDb: Math.round(peakDb),
      frequencyBand: classification.band,
      estimatedInstrument: classification.instrument,
      confidence: classification.confidence,
      peakFreqHz: fingerprint.peakFreqHz,
      centroidHz: fingerprint.centroidHz,
      fingerprint,
      matchedTrainedProfile: classification.matchedTrainedProfile
    };

    // Optional acoustic drum monitor playback (with echo guard so speaker doesn't re-trigger mic)
    if (this.settings.monitoringAudio) {
      this.speakerEchoGuardUntil = performance.now() + 150;
      drumSynth.playInstrument(classification.instrument, undefined, Math.max(0.4, energy));
    }

    this.hitListeners.forEach(cb => {
      try {
        cb(transient);
      } catch (e) {
        console.error('Error in hit listener callback:', e);
      }
    });
  }

  private averageFingerprints(samples: SpectralFingerprint[]): SpectralFingerprint {
    const n = samples.length;
    const sumBands: SpectralBands = {
      subBass: 0,
      kickPunch: 0,
      lowTom: 0,
      snareBody: 0,
      midShell: 0,
      snareWire: 0,
      cymbalWash: 0,
      airSizzle: 0
    };
    let sumCentroid = 0;
    let sumPeak = 0;
    let sumZcr = 0;

    for (const s of samples) {
      (Object.keys(sumBands) as (keyof SpectralBands)[]).forEach(k => {
        sumBands[k] += s.bands[k];
      });
      sumCentroid += s.centroidHz;
      sumPeak += s.peakFreqHz;
      sumZcr += s.zcr;
    }

    (Object.keys(sumBands) as (keyof SpectralBands)[]).forEach(k => {
      sumBands[k] /= n;
    });

    return {
      bands: sumBands,
      centroidHz: Math.round(sumCentroid / n),
      peakFreqHz: Math.round(sumPeak / n),
      zcr: sumZcr / n
    };
  }

  /**
   * Manually trigger a hit (from keyboard, touch pad, or MIDI)
   */
  public simulateHit(
    instrument: DrumInstrument = 'snare',
    velocity: number = 0.9,
    source: 'pad' | 'keyboard' = 'pad'
  ) {
    const nowSec = this.audioCtx ? this.audioCtx.currentTime : performance.now() / 1000;
    const band: 'low' | 'mid' | 'high' =
      instrument === 'kick' || instrument === 'tomLow' ? 'low' :
      instrument === 'hihatClosed' || instrument === 'hihatOpen' || instrument === 'crash' || instrument === 'ride' ? 'high' : 'mid';

    const hit: DetectedTransient = {
      timestamp: nowSec,
      epochTime: Date.now(),
      energy: velocity,
      peakDb: -6,
      frequencyBand: band,
      estimatedInstrument: instrument,
      confidence: 100,
      peakFreqHz: instrument === 'kick' ? 68 : instrument === 'snare' ? 210 : instrument === 'tomLow' ? 115 : instrument === 'tomHigh' ? 200 : 6500,
      centroidHz: instrument === 'kick' ? 180 : instrument === 'snare' ? 1450 : 5200,
      fingerprint: {
        bands: {
          subBass: instrument === 'kick' ? 0.55 : 0.05,
          kickPunch: instrument === 'kick' || instrument === 'tomLow' ? 0.35 : 0.08,
          lowTom: instrument === 'tomLow' ? 0.45 : 0.08,
          snareBody: instrument === 'snare' || instrument === 'tomHigh' ? 0.35 : 0.08,
          midShell: instrument === 'ride' ? 0.35 : 0.1,
          snareWire: instrument === 'snare' ? 0.35 : 0.1,
          cymbalWash: instrument === 'crash' || instrument === 'hihatOpen' ? 0.45 : 0.1,
          airSizzle: instrument === 'hihatClosed' ? 0.55 : 0.08
        },
        centroidHz: instrument === 'kick' ? 180 : 1800,
        peakFreqHz: instrument === 'kick' ? 68 : 220,
        zcr: instrument === 'kick' ? 0.04 : 0.22
      },
      matchedTrainedProfile: false,
      source
    };

    this.hitListeners.forEach(cb => cb(hit));
  }

  /**
   * Get raw time-domain audio data for oscilloscope visualizer
   */
  public getWaveformData(outputArray: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyserNode || !this.isListening) return false;
    this.analyserNode.getByteTimeDomainData(outputArray);
    return true;
  }

  /**
   * Get raw frequency spectrum data for FFT visualizer
   */
  public getFrequencyData(outputArray: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyserNode || !this.isListening) return false;
    this.analyserNode.getByteFrequencyData(outputArray);
    return true;
  }

  /**
   * Enumerate available microphone devices
   */
  public async getAudioDevices(): Promise<MediaDeviceInfo[]> {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      return devices.filter(d => d.kind === 'audioinput');
    } catch {
      return [];
    }
  }

  /**
   * Auto-calibrate room noise floor over 1 second
   */
  public async autoCalibrateNoise(): Promise<number> {
    if (!this.analyserNode || !this.isListening) return this.settings.noiseFloor;

    const samples: number[] = [];
    const testBuffer = new Uint8Array(new ArrayBuffer(this.analyserNode.fftSize));

    return new Promise((resolve) => {
      let count = 0;
      const interval = setInterval(() => {
        if (!this.analyserNode) {
          clearInterval(interval);
          resolve(this.settings.noiseFloor);
          return;
        }
        this.analyserNode.getByteTimeDomainData(testBuffer);
        let sumSq = 0;
        for (let i = 0; i < testBuffer.length; i++) {
          const val = (testBuffer[i] - 128) / 128;
          sumSq += val * val;
        }
        samples.push(Math.sqrt(sumSq / testBuffer.length));
        count++;

        if (count >= 20) {
          clearInterval(interval);
          samples.sort((a, b) => a - b);
          const p85 = samples[Math.floor(samples.length * 0.85)] || 0.008;
          const calibratedFloor = Math.max(0.01, Math.min(0.20, p85 * 1.8));
          this.saveSettings({ noiseFloor: Number(calibratedFloor.toFixed(3)) });
          resolve(calibratedFloor);
        }
      }, 50);
    });
  }
}

export const audioDetector = new AudioDetector();
