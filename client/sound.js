// Every sound is made on the spot, so there are no audio files to download. Starts on the first click.
import { clamp } from '../shared/math.js';
import { Music } from './music.js';

const GAP = { fire: 0.035, tap: 0.055, flame: 0.12, hit: 0.05, tick: 0.06, splash: 0.07, pick: 0.04, rifle: 0.05 };

// name: (sound, loudness, size) => what it is made of. b: a burst of noise. t: a tone.
const RECIPES = {
  fire(s, v, size) {
    const d = Math.sqrt(size);
    s.burst(0.7 * v, 0.5 * d, 1900 / d, 70 / d);
    s.tone(0.65 * v, 0.3 * d, 130 / d, 34 / d);
  },
  tap(s, v) {
    s.burst(0.4 * v, 0.1, 3200, 420);
    s.tone(0.28 * v, 0.07, 260 + Math.random() * 50, 90, 'triangle');
  },
  rifle(s, v) {
    s.burst(0.7 * v, 0.7, 5200, 160);
    s.tone(0.4 * v, 0.18, 320, 60, 'triangle');
  },
  flame: (s, v) => s.burst(0.5 * v, 0.34, 900, 300, 'bandpass', 0.5),
  tick: (s, v) => s.burst(0.5 * v, 0.07, 2200, 700, 'bandpass', 1),
  splash: (s, v) => s.burst(0.3 * v, 0.5, 2400, 500, 'bandpass', 0.6),
  boost: (s, v) => s.burst(0.5 * v, 0.6, 500, 2600, 'bandpass', 0.8),
  break(s, v) {
    s.burst(0.5 * v, 0.32, 1700, 240, 'bandpass', 0.7);
    s.tone(0.3 * v, 0.16, 170, 60, 'triangle');
  },
  hit(s, v) {
    s.burst(0.6 * v, 0.2, 2600, 320, 'bandpass', 0.8);
    s.tone(0.35 * v, 0.14, 210, 70, 'triangle');
  },
  boom(s, v) {
    s.burst(1.1 * v, 1.5, 1300, 40);
    s.tone(0.9 * v, 0.8, 95, 24);
  },
  ram(s, v) {
    s.burst(0.8 * v, 0.4, 900, 90);
    s.tone(0.5 * v, 0.25, 90, 45, 'square');
  },
  crack(s, v) {
    for (let i = 0; i < 4; i++) s.burst(0.7 * v, 0.12 + i * 0.05, 2800 - i * 500, 200, 'bandpass', 1.4, i * 0.11);
    s.tone(0.5 * v, 0.5, 120, 40, 'sawtooth');
  },
  thunder(s, v) {
    s.burst(0.5 * v, 0.25, 3000, 300);
    s.burst(0.9 * v, 3.2, 240, 45, 'lowpass', 0.7, 0.15);
  },
  growl(s, v) {
    for (const [f, at] of [
      [46, 0],
      [61, 0.25],
      [38, 0.7],
    ])
      s.tone(0.5 * v, 2.2, f, f * 0.62, 'sawtooth', at, 240);
    s.burst(0.35 * v, 2.6, 180, 60, 'lowpass', 3);
  },
  slam(s, v) {
    s.burst(1.1 * v, 1.1, 900, 60);
    s.tone(0.8 * v, 0.5, 70, 26);
    s.burst(0.3 * v, 1.4, 2600, 500, 'bandpass', 0.6, 0.12);
  },
  pick(s, v) {
    const f = 760 + Math.random() * 180;
    s.tone(0.17 * v, 0.12, f, f * 1.01, 'triangle');
    s.tone(0.15 * v, 0.2, f * 1.5, f * 1.5, 'triangle', 0.05);
  },
  coins(s, v) {
    for (let i = 0; i < 9; i++) s.tone(0.12 * v, 0.14, 1500 + Math.random() * 900, 1500, 'triangle', i * 0.075);
  },
  relic: (s, v) => [988, 1319, 1976].forEach((f, i) => s.tone(0.12 * v, 0.4, f, f, 'sine', i * 0.08)),
  bank: (s, v) => [784, 988, 1175, 1568].forEach((f, i) => s.tone(0.13 * v, 0.5, f, f, 'triangle', i * 0.07)),
  level: (s, v) => [392, 523, 659, 784].forEach((f, i) => s.tone(0.15 * v, 0.42, f, f, 'sawtooth', i * 0.09, 2600)),
  win(s, v) {
    [392, 523, 659, 784, 659, 784, 1047].forEach((f, i) =>
      s.tone(0.17 * v, i > 5 ? 1.4 : 0.34, f, f, 'sawtooth', i * 0.15, 2400),
    );
  },
  dock(s, v) {
    s.tone(0.2 * v, 1.5, 660, 655);
    s.tone(0.09 * v, 1.1, 1650, 1640);
  },
  warn(s, v) {
    for (const at of [0, 0.75]) {
      s.tone(0.3 * v, 0.7, 98, 92, 'sawtooth', at, 900);
      s.tone(0.22 * v, 0.7, 147, 139, 'sawtooth', at, 900);
    }
  },
  lose: (s, v) => [330, 294, 247, 165].forEach((f, i) => s.tone(0.17 * v, 0.6, f, f * 0.98, 'triangle', i * 0.2)),
};

export class Sound {
  constructor() {
    this.ctx = null;
    this.last = {};
    this.volume = 0.7;
    this.music = 0.5;
  }

  /** Browsers only allow sound after the first click or key. */
  start() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const A = (this.ctx = new AudioContext()),
      soft = A.createDynamicsCompressor(),
      last = A.createGain(),
      seconds = 3;
    last.gain.value = 0.8; // room for a whole fleet firing at once
    soft.connect(last).connect(A.destination);
    this.out = A.createGain();
    this.out.connect(soft);
    this.tune = A.createGain();
    this.tune.connect(soft);
    this.noise = A.createBuffer(1, A.sampleRate * seconds, A.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.sea = this.loop(480, 0.4, 'lowpass');
    this.roar = this.loop(110, 0.9, 'lowpass');
    this.wash = this.loop(1500, 0.5, 'bandpass');
    this.gale = this.loop(620, 1.6, 'bandpass');
    this.band = new Music(A, this.tune, this.noise);
    this.setVolume(this.volume, this.music);
  }

  /** Both from 0 to 1. */
  setVolume(volume, music) {
    this.volume = volume;
    this.music = music;
    if (!this.ctx) return;
    this.out.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.05);
    this.tune.gain.setTargetAtTime(music * 0.8, this.ctx.currentTime, 0.1);
  }

  loop(freq, q, type) {
    const A = this.ctx,
      s = A.createBufferSource(),
      f = A.createBiquadFilter(),
      g = A.createGain();
    Object.assign(s, { buffer: this.noise, loop: true });
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    g.gain.value = 0;
    s.connect(f).connect(g).connect(this.out);
    s.start();
    return { f, g };
  }

  /** The sound that is always there. danger: how near the hole. speed, storm, fight: 0 to 1. */
  bed({ danger = 0, speed = 0, storm = 0, fight = 0, title = false }) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime,
      ease = (p, v) => p.setTargetAtTime(v, now, 0.3);
    ease(this.sea.g.gain, 0.09 + 0.03 * Math.sin(now * 0.5));
    ease(this.roar.g.gain, 0.06 + danger * 0.85);
    ease(this.roar.f.frequency, 90 + danger * 130);
    ease(this.wash.g.gain, 0.022 * speed);
    ease(this.gale.g.gain, storm * 0.3);
    ease(this.gale.f.frequency, 620 + 260 * Math.sin(now * 0.9));
    if (this.music > 0) this.band.play(title ? 1 : 0.55, clamp(fight, 0, 1));
  }

  burst(vol, dur, f0, f1, type = 'lowpass', q = 0.7, at = 0) {
    const A = this.ctx,
      n = A.currentTime + at,
      s = A.createBufferSource(),
      f = A.createBiquadFilter(),
      g = A.createGain();
    s.buffer = this.noise;
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, n);
    f.frequency.exponentialRampToValueAtTime(f1, n + dur);
    g.gain.setValueAtTime(vol, n);
    g.gain.exponentialRampToValueAtTime(0.0005, n + dur);
    s.connect(f).connect(g).connect(this.out);
    s.start(n, Math.random() * 2, dur + 0.05);
  }

  /** dark: cut everything above this frequency, for harsh waves. */
  tone(vol, dur, f0, f1, type = 'sine', at = 0, dark = 0) {
    const A = this.ctx,
      n = A.currentTime + at,
      o = A.createOscillator(),
      g = A.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, n);
    o.frequency.exponentialRampToValueAtTime(f1, n + dur);
    g.gain.setValueAtTime(0.0005, n);
    g.gain.linearRampToValueAtTime(vol, n + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0005, n + dur);
    if (dark) {
      const f = A.createBiquadFilter();
      f.frequency.value = dark;
      o.connect(f).connect(g);
    } else o.connect(g);
    g.connect(this.out);
    o.start(n);
    o.stop(n + dur + 0.02);
  }

  play(name, v = 1, size = 1) {
    if (!this.ctx || !this.volume || v < 0.03) return;
    const now = this.ctx.currentTime;
    if (now - (this.last[name] ?? -9) < (GAP[name] || 0.02)) return;
    this.last[name] = now;
    RECIPES[name](this, v, size);
  }
}
