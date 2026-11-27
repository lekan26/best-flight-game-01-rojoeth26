// Sunset Ring Run — sound, synthesised with WebAudio and nothing else.
// No audio files: the engine is two detuned oscillators through a low-pass
// filter, pitched and opened up with the throttle; rings chime, crashes
// thud, the UI clicks. Everything is created on the first user gesture.
export class AudioSys {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineFilter = null;
    this.engineGain = null;
    this.muted = false;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
    // Engine: a low sawtooth pair through a low-pass filter.
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 400;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc1 = this.ctx.createOscillator();
    this.engineOsc1.type = 'sawtooth';
    this.engineOsc1.frequency.value = 60;
    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'sawtooth';
    this.engineOsc2.frequency.value = 61.5;
    this.engineOsc1.connect(this.engineFilter);
    this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc1.start();
    this.engineOsc2.start();
  }

  setEngine(throttle, speed) {
    if (!this.ctx || !this.engineOsc1) return;
    const t = this.ctx.currentTime;
    const freq = 55 + throttle * 85 + speed * 0.4;
    this.engineOsc1.frequency.setTargetAtTime(freq, t, 0.1);
    this.engineOsc2.frequency.setTargetAtTime(freq * 1.02, t, 0.1);
    this.engineFilter.frequency.setTargetAtTime(300 + throttle * 1200, t, 0.1);
    this.engineGain.gain.setTargetAtTime(throttle > 0.02 ? 0.05 + throttle * 0.1 : 0, t, 0.15);
  }

  tone(freq, startAt, dur, type = 'sine', vol = 0.25) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + startAt;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  // Two-note chime for a ring, a landing, a good drop.
  chime() {
    this.tone(659, 0, 0.25);
    this.tone(880, 0.12, 0.4);
  }

  // Low thud for a crash or a hard landing.
  thud() {
    this.tone(70, 0, 0.5, 'sine', 0.5);
    this.tone(45, 0.05, 0.6, 'triangle', 0.4);
  }

  // Short blip for the UI and for dropping a crate.
  click() {
    this.tone(1200, 0, 0.08, 'square', 0.12);
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) {
      this.master.gain.value = muted ? 0 : 0.5;
    }
  }
}
