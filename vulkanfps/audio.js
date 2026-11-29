const ROOT = typeof window !== "undefined" ? window : globalThis;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export class VulkanAudio {
  constructor() {
    this.context = null;
    this.master = null;
    this.musicBus = null;
    this.sfxBus = null;
    this.reverb = null;
    this.delay = null;
    this.delayFeedback = null;
    this.musicTimer = null;
    this.nextStepTime = 0;
    this.step = 0;
    this.started = false;
    this.noiseBuffer = null;
    this.lastSfx = new Map();
  }

  async unlock() {
    if (!this.context) {
      const AudioContextClass = ROOT.AudioContext || ROOT.webkitAudioContext;
      if (!AudioContextClass) return false;
      this.context = new AudioContextClass({ latencyHint: "interactive" });
      this.master = this.context.createGain();
      this.musicBus = this.context.createGain();
      this.sfxBus = this.context.createGain();
      this.reverb = this.context.createConvolver();
      this.delay = this.context.createDelay(1.2);
      this.delayFeedback = this.context.createGain();
      const compressor = this.context.createDynamicsCompressor();
      compressor.threshold.value = -22;
      compressor.knee.value = 22;
      compressor.ratio.value = 3.2;
      compressor.attack.value = 0.006;
      compressor.release.value = 0.25;
      this.master.gain.value = 0.62;
      this.musicBus.gain.value = 0.34;
      this.sfxBus.gain.value = 0.76;
      this.reverb.buffer = this.createImpulse(2.6, 2.4);
      this.delay.delayTime.value = 0.31;
      this.delayFeedback.gain.value = 0.19;
      this.delay.connect(this.delayFeedback);
      this.delayFeedback.connect(this.delay);
      this.delay.connect(this.musicBus);
      this.musicBus.connect(this.reverb);
      this.reverb.connect(this.master);
      this.musicBus.connect(this.master);
      this.sfxBus.connect(this.master);
      this.master.connect(compressor);
      compressor.connect(this.context.destination);
      this.noiseBuffer = this.createNoiseBuffer();
    }
    if (this.context.state === "suspended") await this.context.resume();
    return true;
  }

  createImpulse(seconds, decay) {
    const rate = this.context.sampleRate;
    const length = Math.floor(rate * seconds);
    const buffer = this.context.createBuffer(2, length, rate);
    for (let channel = 0; channel < 2; channel++) {
      const data = buffer.getChannelData(channel);
      for (let i = 0; i < length; i++) {
        const envelope = Math.pow(1 - i / length, decay);
        data[i] = (Math.random() * 2 - 1) * envelope;
      }
    }
    return buffer;
  }

  createNoiseBuffer() {
    const length = this.context.sampleRate * 2;
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * 0.8;
    return buffer;
  }

  startMusic() {
    this.unlock().then(ok => {
      if (!ok || this.started) return;
      this.started = true;
      const now = this.context.currentTime;
      this.musicBus.gain.cancelScheduledValues(now);
      this.musicBus.gain.setTargetAtTime(0.34, now, 0.12);
      this.step = 0;
      this.nextStepTime = this.context.currentTime + 0.12;
      this.scheduleAhead();
      this.musicTimer = setInterval(() => this.scheduleAhead(), 24);
      this.startVolcanicDrone();
    }).catch(() => {});
  }

  stopMusic() {
    if (this.musicTimer) clearInterval(this.musicTimer);
    this.musicTimer = null;
    this.started = false;
    if (this.musicBus && this.context) {
      const now = this.context.currentTime;
      this.musicBus.gain.cancelScheduledValues(now);
      this.musicBus.gain.setTargetAtTime(0, now, 0.35);
    }
  }

  scheduleAhead() {
    if (!this.context || !this.started) return;
    const stepDuration = (60 / 104) / 4;
    const horizon = this.context.currentTime + 0.14;
    while (this.nextStepTime < horizon) {
      this.scheduleStep(this.step, this.nextStepTime);
      this.nextStepTime += stepDuration;
      this.step = (this.step + 1) % 64;
    }
  }

  scheduleStep(step, time) {
    const chordIndex = Math.floor(step / 16) % 4;
    const chords = [
      [73.42, 110.0, 146.83, 174.61],
      [58.27, 87.31, 116.54, 146.83],
      [65.41, 98.0, 130.81, 164.81],
      [55.0, 82.41, 110.0, 138.59],
    ];
    const chord = chords[chordIndex];
    const beat = step % 16;
    if (step % 16 === 0) {
      this.pad(chord[1], time, 3.7, 0.16);
      this.pad(chord[2] * 2, time + 0.012, 3.4, 0.085);
      this.pad(chord[3] * 2, time + 0.025, 3.0, 0.06);
      this.bass(chord[0], time, 0.82);
    }
    if (step % 8 === 0 && step % 16 !== 0) this.bass(chord[0] * 2, time, 0.46);
    if (beat === 0 || beat === 8) this.kick(time, beat === 0 ? 0.75 : 0.54);
    if (beat === 4 || beat === 12) this.snare(time, beat === 4 ? 0.27 : 0.34);
    if (step % 2 === 1) this.hat(time, step % 8 === 7 ? 0.15 : 0.075);

    const motif = [
      293.66, 0, 349.23, 440.0, 0, 523.25, 440.0, 0,
      311.13, 0, 392.0, 466.16, 0, 587.33, 466.16, 0,
      261.63, 0, 329.63, 392.0, 0, 493.88, 392.0, 0,
      220.0, 0, 329.63, 415.3, 0, 523.25, 415.3, 0,
    ];
    const note = motif[step % motif.length];
    if (note > 0) this.lead(note, time, step % 8 === 5 ? 0.38 : 0.25, step % 8 === 5 ? 0.12 : 0.075);
  }

  oscillator(frequency, time, duration, type, volume, destination, endFrequency) {
    if (!this.context || !destination) return;
    const osc = this.context.createOscillator();
    const gain = this.context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(12, frequency), time);
    if (endFrequency) osc.frequency.exponentialRampToValueAtTime(Math.max(12, endFrequency), time + duration);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), time + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    osc.connect(gain);
    gain.connect(destination);
    osc.start(time);
    osc.stop(time + duration + 0.035);
  }

  pad(frequency, time, duration, volume) {
    const destination = this.delay || this.musicBus;
    this.oscillator(frequency, time, duration, "sawtooth", volume, this.musicBus);
    this.oscillator(frequency * 1.003, time + 0.01, duration * 0.96, "triangle", volume * 0.48, destination);
  }

  bass(frequency, time, volume) {
    this.oscillator(frequency, time, 0.62, "sawtooth", volume * 0.45, this.musicBus, frequency * 0.985);
    this.oscillator(frequency * 0.5, time, 0.7, "sine", volume * 0.34, this.musicBus, frequency * 0.47);
  }

  lead(frequency, time, duration, volume) {
    this.oscillator(frequency, time, duration, "triangle", volume, this.delay);
    this.oscillator(frequency * 2, time + 0.008, duration * 0.48, "sine", volume * 0.18, this.musicBus);
  }

  noise(time, duration, volume, filterType, frequency, destination = this.sfxBus) {
    if (!this.context || !this.noiseBuffer) return;
    const source = this.context.createBufferSource();
    const filter = this.context.createBiquadFilter();
    const gain = this.context.createGain();
    source.buffer = this.noiseBuffer;
    filter.type = filterType;
    filter.frequency.setValueAtTime(frequency, time);
    gain.gain.setValueAtTime(Math.max(0.0001, volume), time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(destination);
    source.start(time);
    source.stop(time + duration + 0.02);
  }

  kick(time, volume) {
    this.oscillator(105, time, 0.23, "sine", volume, this.musicBus, 37);
    this.noise(time, 0.045, volume * 0.13, "lowpass", 180, this.musicBus);
  }

  snare(time, volume) {
    this.noise(time, 0.19, volume * 0.43, "bandpass", 1750, this.musicBus);
    this.oscillator(184, time, 0.12, "triangle", volume * 0.22, this.musicBus, 105);
  }

  hat(time, volume) {
    this.noise(time, 0.055, volume, "highpass", 6800, this.musicBus);
  }

  startVolcanicDrone() {
    const time = this.context.currentTime + 0.04;
    this.oscillator(36.7, time, 7.8, "sine", 0.12, this.musicBus);
    this.oscillator(55, time + 0.03, 7.4, "triangle", 0.035, this.musicBus);
    this.noise(time, 6.5, 0.012, "lowpass", 210, this.musicBus);
    if (this.started) {
      setTimeout(() => {
        if (this.started) this.startVolcanicDrone();
      }, 7000);
    }
  }

  playScythe(combo = 1) {
    this.unlock().then(ok => {
      if (!ok) return;
      const t = this.context.currentTime;
      this.noise(t, 0.23, 0.28, "bandpass", 1150, this.sfxBus);
      this.oscillator(520 + combo * 80, t, 0.17, "sawtooth", 0.12, this.sfxBus, 120);
      this.oscillator(94, t + 0.035, 0.19, "sine", 0.16, this.sfxBus, 42);
      this.noise(t + 0.16, 0.12, 0.09, "highpass", 5200, this.sfxBus);
    }).catch(() => {});
  }

  playDash() {
    this.unlock().then(ok => {
      if (!ok) return;
      const t = this.context.currentTime;
      this.noise(t, 0.31, 0.32, "bandpass", 700, this.sfxBus);
      this.oscillator(180, t, 0.34, "sawtooth", 0.12, this.sfxBus, 48);
      this.oscillator(52, t + 0.02, 0.28, "sine", 0.22, this.sfxBus, 27);
    }).catch(() => {});
  }

  playGun(weapon = 1) {
    this.unlock().then(ok => {
      if (!ok) return;
      const t = this.context.currentTime;
      const bass = weapon === 3 ? 0.34 : weapon === 2 ? 0.23 : 0.18;
      this.noise(t, 0.12, 0.3, "bandpass", weapon === 3 ? 520 : 1100, this.sfxBus);
      this.oscillator(weapon === 3 ? 92 : weapon === 2 ? 138 : 175, t, 0.18, "sawtooth", bass, this.sfxBus, 32);
      this.noise(t + 0.055, 0.09, 0.075, "highpass", 4400, this.sfxBus);
    }).catch(() => {});
  }

  playReload() {
    this.unlock().then(ok => {
      if (!ok) return;
      const t = this.context.currentTime;
      this.noise(t, 0.075, 0.12, "highpass", 3100, this.sfxBus);
      this.oscillator(690, t + 0.08, 0.07, "triangle", 0.08, this.sfxBus, 210);
      this.noise(t + 0.62, 0.11, 0.19, "bandpass", 1800, this.sfxBus);
      this.oscillator(115, t + 1.08, 0.11, "sine", 0.11, this.sfxBus, 58);
    }).catch(() => {});
  }

  playHit() {
    this.unlock().then(ok => {
      if (!ok) return;
      const t = this.context.currentTime;
      this.oscillator(880, t, 0.09, "triangle", 0.12, this.sfxBus, 220);
      this.noise(t, 0.06, 0.1, "highpass", 4300, this.sfxBus);
    }).catch(() => {});
  }

  playDamage() {
    this.unlock().then(ok => {
      if (!ok) return;
      const t = this.context.currentTime;
      this.oscillator(88, t, 0.22, "sawtooth", 0.18, this.sfxBus, 42);
      this.noise(t, 0.2, 0.13, "lowpass", 380, this.sfxBus);
    }).catch(() => {});
  }

  dispose() {
    this.stopMusic();
    if (this.context) this.context.close().catch(() => {});
    this.context = null;
  }
}

export const audio = new VulkanAudio();