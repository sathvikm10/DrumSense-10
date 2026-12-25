/**
 * DrumSense Chrome Extension — Real Web Audio API Drum Synth & 2048-pt FFT Detector
 * Zero external dependencies. Runs completely offline inside MV3 extension pages.
 */

(function () {
  const DRUM_META = {
    kick: { id: 'kick', name: 'Bass Kick', short: 'KICK', color: '#34d399', key: 'B' },
    snare: { id: 'snare', name: 'Snare Drum', short: 'SNARE', color: '#fb7185', key: 'S' },
    hihatClosed: { id: 'hihatClosed', name: 'Closed Hi-Hat', short: 'HH CL', color: '#facc15', key: 'H' },
    hihatOpen: { id: 'hihatOpen', name: 'Open Hi-Hat', short: 'HH OP', color: '#fbbf24', key: 'O' },
    tomHigh: { id: 'tomHigh', name: 'High Tom', short: 'HI TOM', color: '#c084fc', key: 'T' },
    tomLow: { id: 'tomLow', name: 'Low Tom', short: 'LO TOM', color: '#818cf8', key: 'Y' },
    crash: { id: 'crash', name: 'Crash Cymbal', short: 'CRASH', color: '#38bdf8', key: 'C' },
    ride: { id: 'ride', name: 'Ride Cymbal', short: 'RIDE', color: '#22d3ee', key: 'R' }
  };

  const ALL_PARTS = ['kick', 'snare', 'hihatClosed', 'hihatOpen', 'tomHigh', 'tomLow', 'crash', 'ride'];

  class ExtensionDrumSynth {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.noiseBuffer = null;
      this.volume = 0.8;
    }

    getContext() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AudioCtx();
        const compressor = this.ctx.createDynamicsCompressor();
        compressor.threshold.value = -14;
        compressor.knee.value = 18;
        compressor.ratio.value = 4;
        compressor.attack.value = 0.003;
        compressor.release.value = 0.14;

        this.master = this.ctx.createGain();
        this.master.gain.value = this.volume;
        this.master.connect(compressor);
        compressor.connect(this.ctx.destination);

        // Pre-bake 1.5s white noise buffer
        const len = Math.floor(this.ctx.sampleRate * 1.5);
        this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    setVolume(v) {
      this.volume = Math.max(0, Math.min(1, v));
      if (this.master) this.master.gain.value = this.volume;
    }

    play(part, vel = 0.9) {
      const ctx = this.getContext();
      const now = ctx.currentTime;
      switch (part) {
        case 'kick': return this.playKick(now, vel);
        case 'snare': return this.playSnare(now, vel);
        case 'hihatClosed': return this.playHat(now, vel, 0.065, 8200);
        case 'hihatOpen': return this.playHat(now, vel, 0.34, 6500);
        case 'tomHigh': return this.playTom(now, vel, 210, 128, 0.28);
        case 'tomLow': return this.playTom(now, vel, 130, 74, 0.36);
        case 'crash': return this.playCymbal(now, vel, 0.95, 5200);
        case 'ride': return this.playRide(now, vel);
        default: return this.playSnare(now, vel);
      }
    }

    playKick(t, v) {
      const ctx = this.ctx;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(165, t);
      osc.frequency.exponentialRampToValueAtTime(48, t + 0.065);
      osc.frequency.exponentialRampToValueAtTime(36, t + 0.34);
      gain.gain.setValueAtTime(v * 1.15, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.4);

      // Beater click
      const click = ctx.createBufferSource();
      click.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 3200;
      bp.Q.value = 1.2;
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(v * 0.25, t);
      cg.gain.exponentialRampToValueAtTime(0.001, t + 0.018);
      click.connect(bp);
      bp.connect(cg);
      cg.connect(this.master);
      click.start(t);
      click.stop(t + 0.025);
    }

    playSnare(t, v) {
      const ctx = this.ctx;
      // Snare shell body
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(245, t);
      osc.frequency.exponentialRampToValueAtTime(155, t + 0.09);
      og.gain.setValueAtTime(v * 0.55, t);
      og.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(og);
      og.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.18);

      // Snare wires
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 1750;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(v * 0.72, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      noise.connect(hp);
      hp.connect(ng);
      ng.connect(this.master);
      noise.start(t);
      noise.stop(t + 0.22);
    }

    playTom(t, v, startHz, endHz, decay) {
      const ctx = this.ctx;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(startHz, t);
      osc.frequency.exponentialRampToValueAtTime(endHz, t + decay * 0.7);
      g.gain.setValueAtTime(v * 0.85, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + decay);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + decay + 0.02);
    }

    playHat(t, v, decay, cutoff) {
      const ctx = this.ctx;
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = cutoff;
      const g = ctx.createGain();
      g.gain.setValueAtTime(v * 0.48, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + decay);
      noise.connect(hp);
      hp.connect(g);
      g.connect(this.master);
      noise.start(t);
      noise.stop(t + decay + 0.02);
    }

    playCymbal(t, v, decay, cutoff) {
      const ctx = this.ctx;
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = cutoff;
      const g = ctx.createGain();
      g.gain.setValueAtTime(v * 0.55, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + decay);
      noise.connect(hp);
      hp.connect(g);
      g.connect(this.master);
      noise.start(t);
      noise.stop(t + decay + 0.05);

      const ratios = [205.3, 304.4, 369.6, 522.7, 640.5, 800.0];
      ratios.forEach((f) => {
        const osc = ctx.createOscillator();
        const og = ctx.createGain();
        osc.type = 'square';
        osc.frequency.value = f * 1.1;
        og.gain.setValueAtTime(v * 0.025, t);
        og.gain.exponentialRampToValueAtTime(0.0005, t + decay * 0.7);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 6500;
        osc.connect(bp);
        bp.connect(og);
        og.connect(this.master);
        osc.start(t);
        osc.stop(t + decay);
      });
    }

    playRide(t, v) {
      const ctx = this.ctx;
      const freqs = [334, 498, 742, 1180];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = idx === 0 ? 'triangle' : 'sine';
        osc.frequency.value = f;
        g.gain.setValueAtTime(v * (idx === 0 ? 0.14 : 0.07), t);
        g.gain.exponentialRampToValueAtTime(0.0008, t + (idx === 0 ? 0.65 : 0.45));
        osc.connect(g);
        g.connect(this.master);
        osc.start(t);
        osc.stop(t + 0.7);
      });
      this.playHat(t, v * 0.35, 0.25, 7200);
    }

    playClick(accent) {
      const ctx = this.getContext();
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(accent ? 1320 : 880, t);
      osc.frequency.exponentialRampToValueAtTime(accent ? 660 : 440, t + 0.03);
      g.gain.setValueAtTime(accent ? 0.42 : 0.26, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.055);
    }
  }

  class ExtensionMicDetector {
    constructor(synth) {
      this.synth = synth;
      this.ctx = null;
      this.stream = null;
      this.analyser = null;
      this.timeData = null;
      this.freqData = null;
      this.isListening = false;
      this.rafId = null;
      this.sensitivity = 0.75;
      this.noiseFloor = 0.025;
      this.soundReplace = false;
      this.debounceMs = 80;
      this.lastHitMs = 0;
      this.echoGuardUntil = 0;
      this.recentRms = 0.006;
      this.vuLevel = 0;
      this.listeners = new Set();
      this.pending = null;
    }

    onHit(cb) {
      this.listeners.add(cb);
      return () => this.listeners.delete(cb);
    }

    emit(hit) {
      this.listeners.forEach((cb) => cb(hit));
    }

    async start() {
      if (this.isListening) return { ok: true };
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false
          }
        });
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AudioCtx();
        if (this.ctx.state === 'suspended') await this.ctx.resume();

        this.stream = stream;
        const src = this.ctx.createMediaStreamSource(stream);
        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = 2048;
        this.analyser.smoothingTimeConstant = 0.0;

        // Silent sink keeps frames actively pulled across Chrome builds
        const sink = this.ctx.createGain();
        sink.gain.value = 0;
        src.connect(this.analyser);
        this.analyser.connect(sink);
        sink.connect(this.ctx.destination);

        this.timeData = new Uint8Array(this.analyser.fftSize);
        this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
        this.isListening = true;
        this.loop();
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          errorName: err && err.name ? err.name : 'Error',
          message: err && err.message ? err.message : 'Microphone access failed.'
        };
      }
    }

    stop() {
      this.isListening = false;
      this.pending = null;
      this.vuLevel = 0;
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      if (this.stream) {
        this.stream.getTracks().forEach((t) => t.stop());
        this.stream = null;
      }
      if (this.ctx) {
        this.ctx.close().catch(() => {});
        this.ctx = null;
      }
      this.analyser = null;
    }

    bandRms(freq, sampleRate, loHz, hiHz) {
      const binHz = sampleRate / 2048;
      const start = Math.max(0, Math.floor(loHz / binHz));
      const end = Math.min(freq.length - 1, Math.ceil(hiHz / binHz));
      let sum = 0;
      let count = 0;
      for (let i = start; i <= end; i++) {
        const v = freq[i] / 255;
        sum += v * v;
        count++;
      }
      return count > 0 ? Math.sqrt(sum / count) : 0;
    }

    classify(freq, time, rms) {
      const sr = this.ctx ? this.ctx.sampleRate : 48000;
      const binHz = sr / 2048;

      const b = {
        subBass: this.bandRms(freq, sr, 35, 95),
        kickPunch: this.bandRms(freq, sr, 95, 165),
        lowTom: this.bandRms(freq, sr, 165, 260),
        snareBody: this.bandRms(freq, sr, 260, 550),
        midShell: this.bandRms(freq, sr, 550, 1800),
        snareWire: this.bandRms(freq, sr, 1800, 4800),
        cymbalWash: this.bandRms(freq, sr, 4800, 9000),
        airSizzle: this.bandRms(freq, sr, 9000, 16000)
      };

      let weightedSum = 0;
      let totalMag = 0;
      let peakBin = 0;
      let peakMag = 0;
      for (let i = 1; i < freq.length; i++) {
        const m = freq[i] / 255;
        const hz = i * binHz;
        weightedSum += m * hz;
        totalMag += m;
        if (hz >= 35 && hz <= 15000 && m > peakMag) {
          peakMag = m;
          peakBin = i;
        }
      }
      const centroidHz = totalMag > 0 ? Math.round(weightedSum / totalMag) : 0;
      const peakFreqHz = Math.round(peakBin * binHz);

      let crossings = 0;
      for (let i = 1; i < time.length; i++) {
        const a = time[i - 1] - 128;
        const c = time[i] - 128;
        if ((a >= 0 && c < 0) || (a < 0 && c >= 0)) crossings++;
      }
      const zcr = crossings / time.length;

      const lowMass = b.subBass + b.kickPunch;
      const scores = {
        kick: b.subBass * 2.1 + b.kickPunch * 1.4 - (b.cymbalWash + b.airSizzle) * 0.9 + (peakFreqHz < 130 ? 0.35 : 0),
        tomLow: b.kickPunch * 1.55 + b.lowTom * 1.65 - b.airSizzle * 0.8 + (peakFreqHz >= 85 && peakFreqHz <= 185 ? 0.32 : 0),
        tomHigh: b.lowTom * 1.45 + b.snareBody * 1.65 - b.snareWire * 0.65 + (peakFreqHz >= 165 && peakFreqHz <= 350 ? 0.32 : 0),
        snare: b.snareBody * 1.15 + b.snareWire * 1.55 + b.midShell * 0.5 - b.subBass * 0.6 + (centroidHz >= 900 && centroidHz <= 3800 ? 0.25 : 0),
        hihatClosed: b.airSizzle * 1.9 + b.cymbalWash * 1.25 - lowMass * 1.5 + (centroidHz > 4200 ? 0.35 : 0) + (zcr > 0.22 ? 0.22 : 0),
        hihatOpen: b.cymbalWash * 1.65 + b.airSizzle * 1.25 + b.snareWire * 0.65 - lowMass * 1.3 + (centroidHz >= 2800 && centroidHz <= 5500 ? 0.28 : 0),
        ride: b.midShell * 1.45 + b.snareWire * 1.1 + b.cymbalWash * 0.85 - b.subBass * 1.4 + (peakFreqHz >= 500 && peakFreqHz <= 3500 ? 0.3 : 0),
        crash: b.snareWire * 1.3 + b.cymbalWash * 1.75 + b.midShell * 0.6 - b.subBass * 1.1 + (rms >= 0.2 ? 0.28 : -0.1)
      };

      let best = 'snare';
      let bestVal = -Infinity;
      let secondVal = -Infinity;
      for (const part of ALL_PARTS) {
        if (scores[part] > bestVal) {
          secondVal = bestVal;
          bestVal = scores[part];
          best = part;
        } else if (scores[part] > secondVal) {
          secondVal = scores[part];
        }
      }
      const confidence = Math.max(58, Math.min(98, Math.round(66 + Math.max(0, bestVal - secondVal) * 72)));
      return { instrument: best, confidence, peakFreqHz, centroidHz };
    }

    loop = () => {
      if (!this.isListening || !this.analyser) return;

      this.analyser.getByteTimeDomainData(this.timeData);
      this.analyser.getByteFrequencyData(this.freqData);

      let sumSq = 0;
      for (let i = 0; i < this.timeData.length; i++) {
        const n = (this.timeData[i] - 128) / 128;
        sumSq += n * n;
      }
      const rms = Math.sqrt(sumSq / this.timeData.length);
      this.vuLevel = Math.min(1, rms * 4.5);

      const nowMs = performance.now();
      const sensScale = Math.max(0.25, 1.5 - this.sensitivity * 1.15);
      const effectiveThreshold = this.noiseFloor * sensScale;
      const isSharpOnset = rms > effectiveThreshold && rms > this.recentRms * 1.55;

      if (nowMs >= this.echoGuardUntil) {
        if (this.pending) {
          if (rms > this.pending.maxRms) {
            this.pending.maxRms = rms;
            this.pending.freq.set(this.freqData);
            this.pending.time.set(this.timeData);
          }
          this.pending.frames++;
          if (this.pending.frames >= 2) {
            const p = this.pending;
            this.pending = null;
            const info = this.classify(p.freq, p.time, p.maxRms);
            const peakDb = Math.max(-60, Math.round(20 * Math.log10(Math.max(p.maxRms, 0.001))));
            this.lastHitMs = nowMs;

            if (this.soundReplace) {
              this.echoGuardUntil = nowMs + 160;
              this.synth.play(info.instrument, Math.min(1, p.maxRms * 3.5));
            }

            this.emit({
              id: `ext_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              timestamp: Date.now(),
              instrument: info.instrument,
              confidence: info.confidence,
              peakFreqHz: info.peakFreqHz,
              centroidHz: info.centroidHz,
              peakDb,
              source: 'mic'
            });
          }
        } else if (isSharpOnset && nowMs - this.lastHitMs >= this.debounceMs) {
          this.pending = {
            maxRms: rms,
            freq: new Uint8Array(this.freqData),
            time: new Uint8Array(this.timeData),
            frames: 1
          };
        }
      }

      this.recentRms = this.recentRms * 0.88 + rms * 0.12;
      this.rafId = requestAnimationFrame(this.loop);
    };
  }

  const synth = new ExtensionDrumSynth();
  const detector = new ExtensionMicDetector(synth);

  window.DrumSenseAudio = {
    DRUM_META,
    ALL_PARTS,
    synth,
    detector
  };
})();
