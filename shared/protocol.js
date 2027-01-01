// The binary messages of an online sea. Rare things (joining, results, news) travel as JSON text instead.
// Everything that moves is packed small: positions to 2.5 cm in two bytes, directions in two, health in one.
import { clamp, wrap } from './math.js';
import { DUCK, HULK } from './rules.js';
import { KINDS } from './ships.js';

export const VERSION = 3; // raise when old pages can no longer talk to the server
export const TICK = 0.05; // seconds the server moves the sea at a time
export const SEND_EVERY = 2; // steps between messages

const POS = 40;
const ANGLE = 32767 / Math.PI;

export class Writer {
  constructor(size = 4096) {
    this.bytes = new Uint8Array(size);
    this.view = new DataView(this.bytes.buffer);
    this.n = 0;
  }
  clear() {
    this.n = 0;
    return this;
  }
  room(k) {
    if (this.n + k <= this.bytes.length) return;
    const old = this.bytes;
    this.bytes = new Uint8Array(Math.max(old.length * 2, this.n + k));
    this.bytes.set(old);
    this.view = new DataView(this.bytes.buffer);
  }
  u8(v) {
    this.room(1);
    this.bytes[this.n++] = clamp(Math.round(v), 0, 255);
  }
  i8(v) {
    this.room(1);
    this.view.setInt8(this.n++, clamp(Math.round(v), -127, 127));
  }
  u16(v) {
    this.room(2);
    this.view.setUint16(this.n, clamp(Math.round(v), 0, 65535));
    this.n += 2;
  }
  i16(v) {
    this.room(2);
    this.view.setInt16(this.n, clamp(Math.round(v), -32767, 32767));
    this.n += 2;
  }
  u32(v) {
    this.room(4);
    this.view.setUint32(this.n, clamp(Math.round(v), 0, 4294967295));
    this.n += 4;
  }
  pos(o) {
    this.i16(o.x * POS);
    this.i16(o.z * POS);
  }
  angle(a) {
    this.i16(wrap(a) * ANGLE);
  }
  add(w) {
    this.room(w.n);
    this.bytes.set(w.bytes.subarray(0, w.n), this.n);
    this.n += w.n;
  }
  /** A copy that is safe to send. */
  done() {
    return this.bytes.slice(0, this.n);
  }
}

export class Reader {
  constructor(buffer) {
    this.view = new DataView(buffer);
    this.n = 0;
  }
  get more() {
    return this.n < this.view.byteLength;
  }
  u8() {
    return this.view.getUint8(this.n++);
  }
  i8() {
    return this.view.getInt8(this.n++);
  }
  u16() {
    this.n += 2;
    return this.view.getUint16(this.n - 2);
  }
  i16() {
    this.n += 2;
    return this.view.getInt16(this.n - 2);
  }
  u32() {
    this.n += 4;
    return this.view.getUint32(this.n - 4);
  }
  pos() {
    return this.i16() / POS;
  }
  angle() {
    return this.i16() / ANGLE;
  }
}

/** How cargo travels: its kind, 16 when it lies still, 32 for the duck. Pages from before the duck see a hulk there. */
export const cargoByte = l => (l.k === DUCK ? HULK | 32 : l.k) | (l.still > 0 ? 16 : 0);
export const cargoKind = n => (n & 32 ? DUCK : n & 15);

// Sections of a server message. Each starts with its number, in any order, until the message ends.
export const S = {
  OWN: 1, // your own ship, exactly
  SHEET: 2, // your level, points and upgrades, when they change
  SHIPS: 3, // ships around you
  LOOT: 4, // cargo that changed, plus a few more in turn
  MINES: 5,
  SKIFFS: 6,
  ARMS: 7, // the kraken
  BOARD: 8, // everyone's gold
  EVENTS: 9,
  FRIENDS: 10, // where people you know are: your team, or everyone on a private sea
};
// Things that happened, inside the EVENTS section.
export const E = {
  SHOT: 1,
  DEALT: 2, // damage you did
  TOOK: 3, // damage done to you
  SINK: 4,
  GREW: 5, // someone's level or kind changed
  GOLD: 6, // gold you got
  BOOM: 7,
  SMOKE: 8,
  HARPOON: 9,
  RAM: 10,
  BREAK: 11,
  RELIC: 12,
  DELIVER: 13,
  KILL: 14,
  MEND: 15,
  EMOTE: 16,
  BOLT: 17, // lightning is about to strike here
  // Only for pages that asked for them when joining, because older ones do not know these:
  FIRED: 18, // your own gun went off
  HIT: 19, // a shot of yours hit a ship, or a shot hit you
  STEP: 20, // everything before this happened a step earlier
  END: 0,
};
export const RELOAD = 40; // parts of a second a gun's reload is told in
export const HULL = 4; // parts of a unit a hit's place on the hull is told in
export const HOW = ['guns', 'kraken', 'storm', 'bolt', 'eddy'];
export const ARM_STATES = ['rise', 'idle', 'windup', 'slam', 'sink', 'cut'];
export const kindNumber = Object.fromEntries(KINDS.map((k, i) => [k, i]));

// What the browser sends.
export const C = { INPUT: 1, ABILITY: 2, UPGRADE: 3, CHOOSE: 4, EMOTE: 5, WATCH: 6 };
export const STEER_STEPS = 15;
export const EMOTES = ['Ahoy!', 'Help!', 'Thanks!', 'Ha ha!', 'Truce?', 'Nice shot!'];
/** A ship's steering and state in 16 bits. */
export function packState(s, safe) {
  return (
    (Math.round(clamp(s.input.steer, -1, 1) * STEER_STEPS) + STEER_STEPS) |
    (s.boosting ? 32 : 0) |
    (s.input.brake ? 64 : 0) |
    (s.charge > 0 ? 128 : 0) |
    (safe ? 256 : 0) |
    (s.slow > 0 ? 512 : 0) |
    (Math.round(s.cloak * 3) << 10)
  );
}
