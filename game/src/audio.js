// All sound is synthesised with WebAudio oscillators and filtered noise: no audio files,
// no network, and the crowd roar swells with the excitement value the match reports.
export class SoundBank {
  constructor() {
    this.context = null;
    this.master = null;
    this.muted = false;
  }

  /** Create the context on the first real gesture; browsers block audio before one. */
  unlock() {
    if (this.context) {
      if (this.context.state === 'suspended') this.context.resume();
      return;
    }
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      this.context = new AudioContext();
      this.master = this.context.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.context.destination);
    } catch {
      this.context = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(frequency, seconds, type, volume, slideTo) {
    if (!this.context || this.muted) return;
    const now = this.context.currentTime;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(slideTo, now + seconds);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    oscillator.connect(gain);
    gain.connect(this.master);
    oscillator.start(now);
    oscillator.stop(now + seconds + 0.02);
  }

  kick(power) {
    this.tone(95 + power * 40, 0.09, 'sine', 0.35 + power * 0.3, 45);
  }

  pass() {
    this.tone(170, 0.07, 'triangle', 0.22, 110);
  }

  whistle(long) {
    this.tone(2350, long ? 0.55 : 0.18, 'square', 0.12);
    this.tone(2480, long ? 0.55 : 0.18, 'square', 0.08);
  }

  /** A burst of filtered noise that reads as a crowd roaring after a goal. */
  roar(strength) {
    if (!this.context || this.muted) return;
    const seconds = 1.4;
    const buffer = this.context.createBuffer(1, Math.floor(this.context.sampleRate * seconds), this.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    const filter = this.context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 700;
    filter.Q.value = 0.6;
    const gain = this.context.createGain();
    gain.gain.value = 0.25 + strength * 0.35;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start();
  }
}
