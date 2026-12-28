// A little sea tune in six-eight time, played live by a squeezebox, a plucked bass and, in a fight, a drum.
// While the kraken is about, the band stops and something much darker takes over.
import { pick } from '../shared/math.js';

const BEAT = 0.2, // seconds for one eighth note
  AHEAD = 0.35;
const hz = note => 440 * 2 ** ((note - 69) / 12);

// Eight bars of chords: root and the notes above it (D minor).
const CHORDS = [
  [38, 62, 65, 69],
  [36, 60, 64, 67],
  [38, 62, 65, 69],
  [33, 57, 60, 64],
  [41, 60, 65, 69],
  [36, 60, 64, 67],
  [34, 58, 62, 65],
  [38, 57, 62, 65],
];
// Tunes: one note for each eighth, six to a bar. 0 holds the note before it, -1 is silence.
const TUNES = [
  [
    [74, 0, 72, 69, 0, 65],
    [67, 0, 69, 72, 0, 0],
    [74, 0, 77, 76, 0, 74],
    [72, 0, 69, 69, 0, 0],
    [77, 0, 76, 74, 0, 72],
    [76, 0, 72, 67, 0, 0],
    [70, 0, 72, 74, 0, 70],
    [69, 0, 0, 62, 0, -1],
  ],
  [
    [62, 0, 65, 69, 0, 69],
    [67, 0, 64, 60, 0, 0],
    [62, 0, 65, 69, 72, 74],
    [76, 0, 72, 69, 0, 0],
    [77, 0, 77, 74, 0, 72],
    [72, 0, 67, 64, 0, 67],
    [65, 0, 70, 74, 0, 72],
    [69, 0, 65, 62, 0, -1],
  ],
];

// The kraken's four bars: what the bass hammers, what the low horns play, and the chord that hangs above.
const DREAD = [
  { root: 26, horn: [50, 0, 51, 50, 0, 45], hang: [62, 65, 68] },
  { root: 26, horn: [50, 0, 53, 51, 0, 50], hang: [62, 65, 70] },
  { root: 27, horn: [51, 0, 55, 53, 0, 51], hang: [63, 66, 70] },
  { root: 24, horn: [48, 0, 51, 49, 0, 44], hang: [60, 64, 67] },
];

export class Music {
  constructor(ctx, out, noise) {
    Object.assign(this, { ctx, noise, step: 0, at: 0, tune: null });
    this.soft = ctx.createBiquadFilter();
    this.soft.frequency.value = 1500;
    this.soft.connect(out);
    this.low = ctx.createGain();
    this.low.connect(out);
    this.deep = ctx.createBiquadFilter();
    this.deep.frequency.value = 520;
    this.deep.connect(out);
    this.dread = '';
  }

  /** Call every frame. full: how much of the band plays, 0 to 1. fight: how loud the drum is, 0 to 1. dread: see Sound.bed. */
  play(full, fight, dread) {
    const now = this.ctx.currentTime;
    if (dread !== this.dread) {
      this.dread = dread;
      this.step = 0;
    }
    if (this.at < now) this.at = now + 0.1; // just started, or the tab was asleep
    while (this.at < now + AHEAD) {
      if (dread) this.doom(this.step++, this.at, dread === 'awake');
      else this.eighth(this.step++, this.at, full, fight);
      this.at += dread === 'stir' ? BEAT * 1.3 : BEAT;
    }
  }

  eighth(step, at, full, fight) {
    const bar = (step / 6) | 0,
      beat = step % 6,
      round = (bar / 8) | 0,
      chord = CHORDS[bar % 8];
    // At sea the tune comes and goes, so it never wears out its welcome.
    if (step % 48 === 0) this.tune = Math.random() < full ? pick(TUNES) : null;
    if (beat === 0) this.pluck(chord[0], at, 0.32);
    if (beat === 3) this.pluck(chord[0] + 7, at, 0.2);
    if (beat % 3 && round % 2 === 0) this.pluck(chord[1 + ((beat + bar) % 3)] + 12, at, 0.05);
    if (beat === 0 && (this.tune || full > 0.9)) for (const n of chord.slice(1)) this.squeeze(n, at, BEAT * 5.6, 0.028);
    const note = this.tune?.[bar % 8][beat];
    if (note > 0) this.squeeze(note, at, BEAT * this.length(bar % 8, beat), 0.085);
    if (fight > 0.05) {
      if (beat === 0 || beat === 3) this.drum(at, 0.5 * fight, 68);
      if (beat === 2 || beat === 5) this.drum(at, 0.22 * fight, 105);
    }
  }

  /** One eighth of the kraken's music. awake: all of it, not just the heartbeat. */
  doom(step, at, awake) {
    const bar = (step / 6) | 0,
      beat = step % 6,
      { root, horn, hang } = DREAD[bar % 4],
      loud = awake ? 0.6 : Math.min(0.75, 0.25 + step / 50); // it grows while the kraken wakes
    if (beat === 0) this.drum(at, 0.85 * loud, 52);
    if (beat === 1 && !awake) this.drum(at, 0.5 * loud, 48); // the second half of a heartbeat
    if (beat === 0) this.squeeze(root + 12, at, BEAT * 6.4, 0.16 * loud, this.deep);
    if (!awake) {
      if (beat === 0 && bar > 1) for (const n of hang) this.squeeze(n, at, BEAT * 7, 0.012 * loud);
      return;
    }
    this.pluck(root + (beat === 2 ? 24 : 12), at, beat % 3 ? 0.1 : 0.18);
    if (beat === 3) this.drum(at, 0.42, 64);
    if (beat === 2 || beat === 5) this.drum(at, 0.22, 96);
    if (bar % 4 === 3 && beat > 2) this.drum(at + BEAT / 2, 0.26, 84);
    if (horn[beat] > 0) this.squeeze(horn[beat], at, BEAT * (horn[beat + 1] ? 0.95 : 1.9), 0.1, this.deep);
    if (beat === 0) for (const n of hang) this.squeeze(n, at, BEAT * 5, 0.026);
    if (bar % 8 > 3 && horn[beat] > 0) this.squeeze(horn[beat] + 24, at, BEAT * 0.9, 0.03);
  }

  /** How many eighths a note lasts. */
  length(bar, beat) {
    let n = 1;
    while (beat + n < 6 && this.tune[bar][beat + n] === 0) n++;
    return n * 0.95;
  }

  squeeze(note, at, dur, vol, out = this.soft) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vol, at + 0.04);
    g.gain.setValueAtTime(vol, at + dur * 0.7);
    g.gain.linearRampToValueAtTime(0, at + dur);
    g.connect(out);
    for (const detune of [-6, 7]) {
      const o = this.ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = hz(note);
      o.detune.value = detune;
      o.connect(g);
      o.start(at);
      o.stop(at + dur + 0.02);
    }
  }

  pluck(note, at, vol) {
    const o = this.ctx.createOscillator(),
      g = this.ctx.createGain();
    o.type = 'triangle';
    o.frequency.value = hz(note);
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0008, at + 0.7);
    o.connect(g).connect(this.low);
    o.start(at);
    o.stop(at + 0.72);
  }

  drum(at, vol, freq) {
    const o = this.ctx.createOscillator(),
      g = this.ctx.createGain();
    o.frequency.setValueAtTime(freq * 1.8, at);
    o.frequency.exponentialRampToValueAtTime(freq, at + 0.06);
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + 0.26);
    o.connect(g).connect(this.low);
    o.start(at);
    o.stop(at + 0.28);
  }
}
