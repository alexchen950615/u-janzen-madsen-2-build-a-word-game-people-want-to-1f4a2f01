// Tiny procedural sounds: no audio files, just the Web Audio oscillator.
// A blip for a tile, a little arpeggio for a good word, a low buzz for a miss.
export class Sounds {
  constructor() {
    this.context = null;
    this.muted = false;
  }

  ensure() {
    if (!this.context) {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return false;
      this.context = new AudioContext();
    }
    if (this.context.state === 'suspended') void this.context.resume();
    return true;
  }

  tone(frequency, seconds, type = 'sine', volume = 0.12, when = 0) {
    if (this.muted || !this.ensure()) return;
    const start = this.context.currentTime + when;
    const osc = this.context.createOscillator();
    const gain = this.context.createGain();
    osc.type = type;
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    osc.connect(gain).connect(this.context.destination);
    osc.start(start);
    osc.stop(start + seconds);
  }

  tap() {
    this.tone(660, 0.06, 'triangle', 0.08);
  }

  good() {
    this.tone(523, 0.09, 'sine', 0.12);
    this.tone(659, 0.09, 'sine', 0.12, 0.08);
    this.tone(784, 0.14, 'sine', 0.12, 0.16);
  }

  fever() {
    this.tone(523, 0.08, 'square', 0.06);
    this.tone(659, 0.08, 'square', 0.06, 0.07);
    this.tone(784, 0.08, 'square', 0.06, 0.14);
    this.tone(1047, 0.16, 'square', 0.06, 0.21);
  }

  bad() {
    this.tone(160, 0.18, 'sawtooth', 0.07);
  }

  over() {
    this.tone(392, 0.14, 'sine', 0.1);
    this.tone(330, 0.14, 'sine', 0.1, 0.13);
    this.tone(262, 0.26, 'sine', 0.1, 0.26);
  }
}
