/**
 * Web Audio API Acoustic Drum Synthesizer & Metronome Engine
 * Synthesizes multi-layered, studio-grade acoustic drum sounds in-browser:
 * - Master DynamicsCompressor bus + early-reflection acoustic room ambience
 * - Multi-harmonic membrane pitch sweeps + beater/stick transients
 * - Classic 6-oscillator bronze alloy harmonic matrix for cymbals & hi-hats
 */

import { DrumInstrument } from '../types/drum';

class DrumSynthesizer {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private roomSendGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private isMuted: boolean = false;
  private volume: number = 0.85;

  public getContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      // Master bus compressor for punchy, gluey acoustic drum dynamics
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-12, this.ctx.currentTime);
      this.compressor.knee.setValueAtTime(14, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(3.5, this.ctx.currentTime);
      this.compressor.attack.setValueAtTime(0.003, this.ctx.currentTime);
      this.compressor.release.setValueAtTime(0.14, this.ctx.currentTime);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.isMuted ? 0 : this.volume, this.ctx.currentTime);

      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Subtle studio room ambience (short early reflections + warm low-pass decay)
      this.roomSendGain = this.ctx.createGain();
      this.roomSendGain.gain.setValueAtTime(0.18, this.ctx.currentTime);

      const delayL = this.ctx.createDelay();
      delayL.delayTime.setValueAtTime(0.017, this.ctx.currentTime);
      const delayR = this.ctx.createDelay();
      delayR.delayTime.setValueAtTime(0.029, this.ctx.currentTime);

      const roomFilter = this.ctx.createBiquadFilter();
      roomFilter.type = 'lowpass';
      roomFilter.frequency.setValueAtTime(3200, this.ctx.currentTime);

      const roomFeedback = this.ctx.createGain();
      roomFeedback.gain.setValueAtTime(0.28, this.ctx.currentTime);

      this.roomSendGain.connect(delayL);
      this.roomSendGain.connect(delayR);
      delayL.connect(roomFilter);
      delayR.connect(roomFilter);
      roomFilter.connect(roomFeedback);
      roomFeedback.connect(delayL);
      roomFilter.connect(this.compressor);

      // Pre-generate 2.5s white noise buffer for zero allocation during hits
      this.noiseBuffer = this.createNoiseBuffer(2.5);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    return this.ctx;
  }

  private routeToMix(node: AudioNode, roomAmount: number = 0.25) {
    if (this.compressor) {
      node.connect(this.compressor);
    }
    if (this.roomSendGain && roomAmount > 0 && this.ctx) {
      const send = this.ctx.createGain();
      send.gain.setValueAtTime(roomAmount, this.ctx.currentTime);
      node.connect(send);
      send.connect(this.roomSendGain);
    }
  }

  public setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx && !this.isMuted) {
      this.masterGain.gain.setValueAtTime(this.volume, this.ctx.currentTime);
    }
  }

  public getVolume(): number {
    return this.volume;
  }

  public toggleMute(): boolean {
    this.isMuted = !this.isMuted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(this.isMuted ? 0 : this.volume, this.ctx.currentTime);
    }
    return this.isMuted;
  }

  public isSoundMuted(): boolean {
    return this.isMuted;
  }

  public getCurrentTime(): number {
    const ctx = this.getContext();
    return ctx.currentTime;
  }

  private createNoiseBuffer(duration: number = 2.0): AudioBuffer {
    const ctx = this.ctx!;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private getNoiseBuffer(): AudioBuffer {
    const ctx = this.getContext();
    if (!this.noiseBuffer) {
      this.noiseBuffer = this.createNoiseBuffer(2.5);
    }
    return this.noiseBuffer;
  }

  /**
   * Acoustic Bass Kick: Sub fundamental + warm 85Hz shell punch + felt beater thump
   */
  public playKick(time?: number, velocity: number = 1.0) {
    const ctx = this.getContext();
    const t = time ?? ctx.currentTime;
    const vel = Math.max(0.15, Math.min(1.0, velocity));

    // 1. Deep Sub Membrane Sweep
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(145, t);
    subOsc.frequency.exponentialRampToValueAtTime(52, t + 0.065);
    subOsc.frequency.exponentialRampToValueAtTime(38, t + 0.25);

    subGain.gain.setValueAtTime(1.15 * vel, t);
    subGain.gain.exponentialRampToValueAtTime(0.001, t + 0.36);

    subOsc.connect(subGain);
    this.routeToMix(subGain, 0.12);
    subOsc.start(t);
    subOsc.stop(t + 0.38);

    // 2. Warm Shell Body Harmonic
    const bodyOsc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime(115, t);
    bodyOsc.frequency.exponentialRampToValueAtTime(62, t + 0.08);

    bodyGain.gain.setValueAtTime(0.45 * vel, t);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);

    bodyOsc.connect(bodyGain);
    this.routeToMix(bodyGain, 0.15);
    bodyOsc.start(t);
    bodyOsc.stop(t + 0.15);

    // 3. Beater Felt Attack Transient
    const beaterNoise = ctx.createBufferSource();
    beaterNoise.buffer = this.getNoiseBuffer();
    const beaterFilter = ctx.createBiquadFilter();
    beaterFilter.type = 'bandpass';
    beaterFilter.frequency.setValueAtTime(2200, t);
    beaterFilter.Q.setValueAtTime(1.4, t);

    const beaterGain = ctx.createGain();
    beaterGain.gain.setValueAtTime(0.45 * vel, t);
    beaterGain.gain.exponentialRampToValueAtTime(0.001, t + 0.028);

    beaterNoise.connect(beaterFilter);
    beaterFilter.connect(beaterGain);
    this.routeToMix(beaterGain, 0.1);
    beaterNoise.start(t);
    beaterNoise.stop(t + 0.032);
  }

  /**
   * Acoustic Snare Drum: Dual shell modes + crisp stick transient + realistic snare wire buzz
   */
  public playSnare(time?: number, velocity: number = 1.0) {
    const ctx = this.getContext();
    const t = time ?? ctx.currentTime;
    const vel = Math.max(0.15, Math.min(1.0, velocity));

    // 1. Fundamental Membrane Tone (~185Hz)
    const mode1 = ctx.createOscillator();
    const mode1Gain = ctx.createGain();
    mode1.type = 'triangle';
    mode1.frequency.setValueAtTime(255, t);
    mode1.frequency.exponentialRampToValueAtTime(175, t + 0.045);
    mode1.frequency.exponentialRampToValueAtTime(125, t + 0.14);

    mode1Gain.gain.setValueAtTime(0.75 * vel, t);
    mode1Gain.gain.exponentialRampToValueAtTime(0.005, t + 0.15);

    mode1.connect(mode1Gain);
    this.routeToMix(mode1Gain, 0.3);
    mode1.start(t);
    mode1.stop(t + 0.16);

    // 2. Overtone Mode (~320Hz)
    const mode2 = ctx.createOscillator();
    const mode2Gain = ctx.createGain();
    mode2.type = 'sine';
    mode2.frequency.setValueAtTime(360, t);
    mode2.frequency.exponentialRampToValueAtTime(280, t + 0.07);

    mode2Gain.gain.setValueAtTime(0.32 * vel, t);
    mode2Gain.gain.exponentialRampToValueAtTime(0.005, t + 0.11);

    mode2.connect(mode2Gain);
    this.routeToMix(mode2Gain, 0.25);
    mode2.start(t);
    mode2.stop(t + 0.12);

    // 3. Snare Wire Crisp Rattle (Bandpass + Highpass shimmer)
    const wireNoise = ctx.createBufferSource();
    wireNoise.buffer = this.getNoiseBuffer();

    const wireHp = ctx.createBiquadFilter();
    wireHp.type = 'highpass';
    wireHp.frequency.setValueAtTime(1100, t);

    const wirePeak = ctx.createBiquadFilter();
    wirePeak.type = 'peaking';
    wirePeak.frequency.setValueAtTime(3400, t);
    wirePeak.Q.setValueAtTime(1.1, t);
    wirePeak.gain.setValueAtTime(6, t);

    const wireGain = ctx.createGain();
    wireGain.gain.setValueAtTime(0.95 * vel, t);
    wireGain.gain.exponentialRampToValueAtTime(0.18 * vel, t + 0.07);
    wireGain.gain.exponentialRampToValueAtTime(0.004, t + 0.24);

    wireNoise.connect(wireHp);
    wireHp.connect(wirePeak);
    wirePeak.connect(wireGain);
    this.routeToMix(wireGain, 0.35);

    wireNoise.start(t);
    wireNoise.stop(t + 0.25);
  }

  /**
   * Helper: Classic Bronze Alloy Metallic Oscillator Cluster for Realistic Cymbals & Hats
   */
  private createBronzeMetallicCluster(
    t: number,
    duration: number,
    gainAmount: number,
    baseFreqScale: number = 1.0,
    hpFreq: number = 6500,
    bpFreq: number = 9000,
    roomAmount: number = 0.25
  ) {
    const ctx = this.getContext();
    // Inharmonic cymbal modal frequencies
    const ratios = [205.3, 304.4, 369.6, 522.7, 640.5, 800.0];

    const mixBus = ctx.createGain();
    mixBus.gain.setValueAtTime(gainAmount, t);
    mixBus.gain.exponentialRampToValueAtTime(0.001, t + duration);

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(hpFreq, t);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(bpFreq, t);
    bp.Q.setValueAtTime(0.9, t);

    ratios.forEach(freq => {
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq * baseFreqScale, t);
      osc.connect(hp);
      osc.start(t);
      osc.stop(t + duration + 0.02);
    });

    hp.connect(bp);
    bp.connect(mixBus);
    this.routeToMix(mixBus, roomAmount);
  }

  /**
   * Closed Hi-Hat: Tight, crisp bronze tick + short air sizzle
   */
  public playHiHatClosed(time?: number, velocity: number = 1.0) {
    const ctx = this.getContext();
    const t = time ?? ctx.currentTime;
    const vel = Math.max(0.15, Math.min(1.0, velocity));

    this.createBronzeMetallicCluster(t, 0.055, 0.38 * vel, 1.0, 6800, 9500, 0.15);

    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer();

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(7200, t);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.45 * vel, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.048);

    noise.connect(hp);
    hp.connect(gain);
    this.routeToMix(gain, 0.15);

    noise.start(t);
    noise.stop(t + 0.055);
  }

  /**
   * Open Hi-Hat: Resonant bronze sizzle wash
   */
  public playHiHatOpen(time?: number, velocity: number = 1.0) {
    const ctx = this.getContext();
    const t = time ?? ctx.currentTime;
    const vel = Math.max(0.15, Math.min(1.0, velocity));

    this.createBronzeMetallicCluster(t, 0.42, 0.42 * vel, 0.96, 5200, 7800, 0.3);

    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer();

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(7600, t);
    bp.Q.setValueAtTime(0.85, t);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.55 * vel, t);
    gain.gain.exponentialRampToValueAtTime(0.005, t + 0.44);

    noise.connect(bp);
    bp.connect(gain);
    this.routeToMix(gain, 0.3);

    noise.start(t);
    noise.stop(t + 0.46);
  }

  /**
   * Acoustic Toms (High & Floor): Warm wooden shell body + harmonic overtone + stick attack
   */
  public playTom(isHigh: boolean = true, time?: number, velocity: number = 1.0) {
    const ctx = this.getContext();
    const t = time ?? ctx.currentTime;
    const vel = Math.max(0.15, Math.min(1.0, velocity));

    const startFreq = isHigh ? 245 : 138;
    const endFreq = isHigh ? 142 : 76;
    const duration = isHigh ? 0.34 : 0.48;

    // 1. Primary Membrane Pitch Sweep
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, t);
    osc.frequency.exponentialRampToValueAtTime(endFreq, t + 0.14);

    gain.gain.setValueAtTime(0.95 * vel, t);
    gain.gain.exponentialRampToValueAtTime(0.002, t + duration);

    osc.connect(gain);
    this.routeToMix(gain, 0.32);
    osc.start(t);
    osc.stop(t + duration + 0.02);

    // 2. Shell Resonance Overtones
    const overtone = ctx.createOscillator();
    const overtoneGain = ctx.createGain();
    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(startFreq * 1.52, t);
    overtone.frequency.exponentialRampToValueAtTime(endFreq * 1.48, t + 0.11);

    overtoneGain.gain.setValueAtTime(0.28 * vel, t);
    overtoneGain.gain.exponentialRampToValueAtTime(0.002, t + duration * 0.55);

    overtone.connect(overtoneGain);
    this.routeToMix(overtoneGain, 0.25);
    overtone.start(t);
    overtone.stop(t + duration * 0.6);

    // 3. Stick Head Attack
    const attackNoise = ctx.createBufferSource();
    attackNoise.buffer = this.getNoiseBuffer();
    const attackFilter = ctx.createBiquadFilter();
    attackFilter.type = 'bandpass';
    attackFilter.frequency.setValueAtTime(isHigh ? 2400 : 1600, t);
    attackFilter.Q.setValueAtTime(1.5, t);

    const attackGain = ctx.createGain();
    attackGain.gain.setValueAtTime(0.32 * vel, t);
    attackGain.gain.exponentialRampToValueAtTime(0.001, t + 0.025);

    attackNoise.connect(attackFilter);
    attackFilter.connect(attackGain);
    this.routeToMix(attackGain, 0.2);
    attackNoise.start(t);
    attackNoise.stop(t + 0.03);
  }

  /**
   * Crash Cymbal: Explosive bronze attack + rich wide shimmer tail
   */
  public playCrash(time?: number, velocity: number = 1.0) {
    const ctx = this.getContext();
    const t = time ?? ctx.currentTime;
    const vel = Math.max(0.15, Math.min(1.0, velocity));

    this.createBronzeMetallicCluster(t, 1.35, 0.45 * vel, 0.85, 2600, 5600, 0.4);

    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer();

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(3200, t);

    const peak = ctx.createBiquadFilter();
    peak.type = 'peaking';
    peak.frequency.setValueAtTime(6200, t);
    peak.gain.setValueAtTime(5, t);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.7 * vel, t);
    gain.gain.exponentialRampToValueAtTime(0.25 * vel, t + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.003, t + 1.55);

    noise.connect(hp);
    hp.connect(peak);
    peak.connect(gain);
    this.routeToMix(gain, 0.45);

    noise.start(t);
    noise.stop(t + 1.6);
  }

  /**
   * Ride Cymbal: Crisp wooden-tip ping + crystalline bronze bell + warm sustain
   */
  public playRide(time?: number, velocity: number = 1.0) {
    const ctx = this.getContext();
    const t = time ?? ctx.currentTime;
    const vel = Math.max(0.15, Math.min(1.0, velocity));

    // 1. Metallic Bell Harmonic Core
    const bell1 = ctx.createOscillator();
    const bell2 = ctx.createOscillator();
    const bellGain = ctx.createGain();

    bell1.type = 'sine';
    bell1.frequency.setValueAtTime(685, t);
    bell2.type = 'sine';
    bell2.frequency.setValueAtTime(1490, t);

    bellGain.gain.setValueAtTime(0.3 * vel, t);
    bellGain.gain.exponentialRampToValueAtTime(0.002, t + 0.65);

    bell1.connect(bellGain);
    bell2.connect(bellGain);
    this.routeToMix(bellGain, 0.35);

    bell1.start(t);
    bell2.start(t);
    bell1.stop(t + 0.68);
    bell2.stop(t + 0.68);

    // 2. Bronze Cluster & Stick Ping
    this.createBronzeMetallicCluster(t, 0.72, 0.3 * vel, 1.15, 4500, 7800, 0.32);

    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer();

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(8600, t);
    bp.Q.setValueAtTime(2.2, t);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.4 * vel, t);
    noiseGain.gain.exponentialRampToValueAtTime(0.003, t + 0.68);

    noise.connect(bp);
    bp.connect(noiseGain);
    this.routeToMix(noiseGain, 0.3);

    noise.start(t);
    noise.stop(t + 0.7);
  }

  /**
   * Universal trigger by instrument enum
   */
  public playInstrument(instrument: DrumInstrument, time?: number, velocity: number = 1.0) {
    switch (instrument) {
      case 'kick':
        this.playKick(time, velocity);
        break;
      case 'snare':
        this.playSnare(time, velocity);
        break;
      case 'hihatClosed':
        this.playHiHatClosed(time, velocity);
        break;
      case 'hihatOpen':
        this.playHiHatOpen(time, velocity);
        break;
      case 'tomHigh':
        this.playTom(true, time, velocity);
        break;
      case 'tomLow':
        this.playTom(false, time, velocity);
        break;
      case 'crash':
        this.playCrash(time, velocity);
        break;
      case 'ride':
        this.playRide(time, velocity);
        break;
    }
  }

  /**
   * Metronome click sound (woodblock-style)
   */
  public playClick(isAccented: boolean = false, time?: number) {
    const ctx = this.getContext();
    const t = time ?? ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(isAccented ? 1480 : 960, t);
    osc.frequency.exponentialRampToValueAtTime(isAccented ? 1100 : 760, t + 0.02);

    gain.gain.setValueAtTime(isAccented ? 0.72 : 0.42, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);

    osc.connect(gain);
    if (this.compressor) {
      gain.connect(this.compressor);
    } else if (this.masterGain) {
      gain.connect(this.masterGain);
    }

    osc.start(t);
    osc.stop(t + 0.05);
  }

  /**
   * Play countdown bleep
   */
  public playCountInTone(countNumber: number, time?: number) {
    const ctx = this.getContext();
    const t = time ?? ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    const freq = countNumber === 4 ? 1320 : countNumber === 1 ? 780 : 980;
    osc.frequency.setValueAtTime(freq, t);

    gain.gain.setValueAtTime(0.55, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);

    osc.connect(gain);
    if (this.compressor) {
      gain.connect(this.compressor);
    } else if (this.masterGain) {
      gain.connect(this.masterGain);
    }

    osc.start(t);
    osc.stop(t + 0.07);
  }
}

export const drumSynth = new DrumSynthesizer();
