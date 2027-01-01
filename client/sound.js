// Every sound is made on the spot, so there are no audio files to download. Starts on the first click.
import { clamp } from '../shared/math.js';
import { Music } from './music.js';

// The shortest time between two of the same, in seconds.
const GAP = {
  quack: 0.16,
  cannon: 0.035,
  volley: 0.05,
  pop: 0.055,
  rattle: 0.05,
  flame: 0.12,
  hit: 0.05,
  tick: 0.06,
  splash: 0.07,
  pick: 0.04,
};
const LOUD = 0.8; // room for a whole fleet firing at once
const off = (f, by = 0.07) => f * (1 + (Math.random() * 2 - 1) * by); // never exactly the same twice

// name: (sound, loudness, size) => what it is made of. b: a burst of noise. t: a tone.
const RECIPES = {
  // Guns. A plain broadside cannon.
  cannon(s, v, size) {
    const d = Math.sqrt(size);
    s.burst(0.7 * v, 0.5 * d, off(1900) / d, 70 / d);
    s.tone(0.65 * v, 0.3 * d, off(130) / d, 34 / d);
  },
  // A long row of cannons going off one after the other.
  volley(s, v) {
    for (let i = 0; i < 4; i++) {
      const at = i * 0.055;
      s.burst(0.55 * v, 0.45, off(1800, 0.2), 70, 'lowpass', 0.7, at);
      s.tone(0.45 * v, 0.3, off(120, 0.12), 34, 'sine', at);
    }
    s.burst(0.3 * v, 1.3, 420, 50, 'lowpass', 0.7, 0.15);
  },
  // One enormous gun.
  giant(s, v) {
    s.burst(0.7 * v, 0.09, 6000, 900);
    s.burst(1.1 * v, 1.7, 1100, 34);
    s.tone(1 * v, 1.1, off(78), 20);
  },
  // Small deck guns.
  pop(s, v) {
    s.burst(0.4 * v, 0.1, off(3200), 420);
    s.tone(0.28 * v, 0.07, off(285, 0.1), 90, 'triangle');
  },
  // Rapid fire: dry and short.
  rattle(s, v) {
    s.burst(0.42 * v, 0.045, off(5200), 1300, 'bandpass', 0.9);
    s.tone(0.2 * v, 0.05, off(420, 0.06), 170, 'square', 0, 1500);
  },
  // Long guns: a crack.
  rifle(s, v) {
    s.burst(0.7 * v, 0.6, off(5200), 160);
    s.tone(0.4 * v, 0.18, off(320), 60, 'triangle');
  },
  // The longest guns: a whip crack, then its echo over the sea.
  snipe(s, v) {
    s.burst(1.3 * v, 0.07, 9500, 2600, 'highpass', 0.7);
    s.tone(0.75 * v, 0.15, off(980, 0.05), 90, 'triangle');
    s.burst(0.65 * v, 1.1, 2200, 130, 'lowpass', 0.7, 0.03);
    s.burst(0.2 * v, 0.9, 1300, 160, 'bandpass', 0.6, 0.38);
    s.burst(0.1 * v, 0.9, 900, 150, 'bandpass', 0.6, 0.72);
  },
  // A handful of scrap at once.
  scatter(s, v) {
    for (let i = 0; i < 6; i++) s.burst(0.34 * v, 0.13, off(3400, 0.3), 260, 'bandpass', 0.8, Math.random() * 0.07);
    s.burst(0.6 * v, 0.35, 900, 80);
    s.tone(0.5 * v, 0.2, off(155), 48);
  },
  // Shells thrown high: a hollow thump and a falling whistle.
  mortar(s, v) {
    s.tone(0.8 * v, 0.3, off(165), 46);
    s.burst(0.35 * v, 0.22, 520, 120, 'bandpass', 1.4);
    s.tone(0.045 * v, 1.1, off(1750), 520, 'sine', 0.3);
  },
  mine(s, v) {
    s.tone(0.35 * v, 0.16, off(330), 80);
    s.burst(0.3 * v, 0.35, 1500, 400, 'bandpass', 0.7, 0.05);
  },
  launch(s, v) {
    s.tone(0.1 * v, 0.22, off(190), 270, 'sawtooth', 0, 700);
    s.burst(0.35 * v, 0.5, 700, 2100, 'bandpass', 0.8, 0.16);
  },
  harpoon(s, v) {
    s.burst(0.6 * v, 0.28, 900, 5200, 'bandpass', 1.2);
    for (let i = 0; i < 5; i++) s.burst(0.22 * v, 0.03, off(4200, 0.2), 2600, 'bandpass', 3, 0.05 + i * 0.045);
    s.tone(0.4 * v, 0.2, 140, 55, 'square', 0.26, 900);
  },
  flame: (s, v) => s.burst(0.5 * v, 0.34, 900, 300, 'bandpass', 0.5),
  firework: (s, v) => {
    s.burst(0.5 * v, 0.5, 900, 90);
    for (let i = 0; i < 5; i++) s.burst(0.1 * v, 0.08, 5200, 2600, 'bandpass', 1, 0.3 + i * 0.09);
  },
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
  // The kraken wakes: a ship's bell, and something rising from very far down.
  rising(s, v) {
    for (const at of [0, 0.85, 1.7]) {
      s.tone(0.17 * v, 1.6, 830, 826, 'sine', at);
      s.tone(0.09 * v, 1.1, 1990, 1980, 'sine', at);
    }
    s.tone(0.42 * v, 4.6, 27, 74, 'sawtooth', 0.4, 210);
    s.burst(0.5 * v, 4.4, 70, 520, 'lowpass', 2, 0.4);
  },
  // And comes up: the big roar.
  roar(s, v) {
    for (const [f, at, dark] of [
      [52, 0, 260],
      [78, 0.05, 420],
      [205, 0.12, 1300],
      [221, 0.12, 1300],
    ])
      s.tone(0.45 * v, 2.6, f * 1.35, f * 0.55, 'sawtooth', at, dark);
    s.burst(0.8 * v, 2.4, 700, 90, 'bandpass', 0.8);
    s.burst(0.9 * v, 1.4, 260, 40, 'lowpass', 0.7, 0.1);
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
  // A rubber duck: a squeeze of air, then two quacks through the nose.
  quack(s, v) {
    const f = 1 + (Math.random() - 0.5) * 0.16;
    s.tone(0.1 * v, 0.07, 1150 * f, 1750 * f, 'triangle');
    s.tone(0.3 * v, 0.11, 560 * f, 430 * f, 'sawtooth', 0.02, 1900);
    s.tone(0.34 * v, 0.2, 600 * f, 330 * f, 'sawtooth', 0.14, 1500);
  },
  relic: (s, v) => [988, 1319, 1976].forEach((f, i) => s.tone(0.12 * v, 0.4, f, f, 'sine', i * 0.08)),
  bank: (s, v) => [784, 988, 1175, 1568].forEach((f, i) => s.tone(0.13 * v, 0.5, f, f, 'triangle', i * 0.07)),
  level: (s, v) => [392, 523, 659, 784].forEach((f, i) => s.tone(0.15 * v, 0.42, f, f, 'sawtooth', i * 0.09, 2600)),
  // Lightning right here, and the buzz before it.
  strike(s, v) {
    s.burst(1 * v, 0.1, 9000, 2200, 'highpass', 0.7);
    s.burst(0.9 * v, 0.4, 5200, 200);
    s.burst(0.8 * v, 2.4, 300, 45, 'lowpass', 0.7, 0.1);
  },
  buzz: (s, v) => s.tone(0.1 * v, 1.3, 190, 760, 'sawtooth', 0, 1700),
  pearl: (s, v) =>
    [1319, 1661, 1976, 2637, 3322].forEach((f, i) => s.tone(0.09 * v, 0.9 - i * 0.08, f, f, 'sine', i * 0.11)),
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
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
      return;
    }
    // Nobody has touched the page yet, so it would stay silent, and then play everything it missed at once.
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    const A = (this.ctx = new AudioContext()),
      soft = A.createDynamicsCompressor(),
      all = (this.all = A.createGain()),
      seconds = 3;
    all.gain.value = this.silent ? 0 : LOUD;
    soft.connect(all).connect(A.destination);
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
    this.rain = this.loop(3600, 0.4, 'bandpass');
    this.band = new Music(A, this.tune, this.noise);
    this.setVolume(this.volume, this.music);
  }

  /** Quiet while nobody is looking at the page. */
  sleep(on) {
    if (this.ctx) this.ctx[on ? 'suspend' : 'resume']().catch(() => {});
  }

  /** Both from 0 to 1. */
  setVolume(volume, music) {
    this.volume = volume;
    this.music = music;
    if (!this.ctx) return;
    this.out.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.05);
    this.tune.gain.setTargetAtTime(music * 0.8, this.ctx.currentTime, 0.1);
  }

  /** No sound at all for a while, whatever the volume is. */
  hush(on) {
    this.silent = on;
    this.all?.gain.setTargetAtTime(on ? 0 : LOUD, this.ctx.currentTime, 0.05);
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

  /**
   * The sound that is always there. danger: how near the hole. speed, storm, rain, fight: 0 to 1.
   * dread: the kraken, '' while it sleeps, else 'stir' or 'awake'.
   */
  bed({ danger = 0, speed = 0, storm = 0, rain = 0, fight = 0, dread = '', title = false }) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime,
      ease = (p, v) => p.setTargetAtTime(v, now, 0.3);
    ease(this.sea.g.gain, 0.09 + 0.03 * Math.sin(now * 0.5));
    ease(this.roar.g.gain, 0.06 + danger * 0.85);
    ease(this.roar.f.frequency, 90 + danger * 130);
    ease(this.wash.g.gain, 0.022 * speed);
    ease(this.gale.g.gain, storm * 0.3);
    ease(this.gale.f.frequency, 620 + 260 * Math.sin(now * 0.9));
    ease(this.rain.g.gain, rain * 0.11);
    if (this.music > 0) this.band.play(title ? 1 : 0.55, clamp(fight, 0, 1), dread);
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
