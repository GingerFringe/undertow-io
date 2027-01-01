// Mouse, keyboard and touch, turned into what the captain wants.
import { clamp, lerp } from '../shared/math.js';
import { $, show } from './ui/dom.js';

const RING = 46, // how far the knob is drawn from the middle, in pixels
  SLACK = 9, // the thumb may rest this far off without steering
  RUDDER = 7, // how fast the ship answers the thumb. Higher is snappier
  STEER_KEYS = ['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'],
  GAME_KEYS = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'];

export class Input {
  constructor(app) {
    this.app = app;
    this.touch = matchMedia('(pointer: coarse)').matches;
    this.held = new Set();
    this.mouse = 0; // -1 left edge, 1 right edge
    this.byKeys = false; // steering with keys, not the mouse
    this.auto = false;
    this.fire = this.boost = false; // held buttons
    this.look = null; // the finger or button that is looking around
    this.stick = null; // { id, x, y } of the thumb that steers
    this.push = 0; // where the thumb is, -1 to 1
    this.steer = 0; // where the rudder is: it follows the thumb
    this.brake = false;
    document.body.classList.toggle('touch', this.touch);
    this.listenKeys();
    this.listenPointer();
    this.listenButtons();
  }

  /** What the ship should do right now. */
  want() {
    const k = (...codes) => codes.some(c => this.held.has(c)),
      m = this.mouse,
      still = 0.05, // a small dead spot in the middle of the screen
      gain = lerp(0.7, 3.1, this.app.options.steering / 100),
      byMouse = Math.abs(m) < still ? 0 : (m - Math.sign(m) * still) * gain,
      byKeys = +k('KeyD', 'ArrowRight') - +k('KeyA', 'ArrowLeft');
    return {
      steer: clamp(this.touch ? this.steer : this.byKeys ? byKeys : byMouse, -1, 1),
      fire: this.fire || this.auto || k('Space'),
      boost: this.boost || k('ShiftLeft', 'ShiftRight', 'KeyW', 'ArrowUp'),
      brake: this.brake || k('KeyS', 'ArrowDown'),
    };
  }

  /** Let go of everything. */
  release() {
    this.held.clear();
    this.fire = this.boost = this.brake = false;
    this.look = null;
    this.dropStick();
  }

  reset() {
    this.release();
    this.steer = 0;
    this.mouse = 0;
    this.byKeys = false;
    this.setAuto(this.app.options.autofire);
  }

  setAuto(on) {
    this.auto = on;
    $('tAuto').ariaPressed = on;
    $('touch').classList.toggle('auto', on); // no need for a fire button then
  }

  setTouch(on) {
    if (this.touch === on) return;
    this.touch = on;
    document.body.classList.toggle('touch', on);
    this.app.hud.controls();
  }

  /* ---------- Keys ---------- */

  listenKeys() {
    addEventListener('keydown', e => this.key(e));
    addEventListener('keyup', e => this.held.delete(e.code));
    addEventListener('blur', () => this.release());
  }

  key(e) {
    const { app } = this,
      { code } = e;
    if (!app.sea || document.querySelector('dialog[open]') || /INPUT|SELECT/.test(e.target.tagName)) return;
    if (GAME_KEYS.includes(code)) e.preventDefault();
    if (e.repeat) return;
    if (code === 'Escape' || code === 'KeyP') {
      e.preventDefault(); // the same key press must not close the menu it opens
      return app.back();
    }
    if (!app.steering) {
      app.hurry();
      return code === 'Space' && app.watching && app.sea.watchNext();
    }
    this.held.add(code);
    if (STEER_KEYS.includes(code)) this.byKeys = true;
    if (!e.ctrlKey && !e.metaKey) this.setTouch(false);
    const digit = /^Digit([1-9])$/.exec(code);
    if (digit) app.digit(digit[1] - 1);
    if (code === 'KeyE') app.ability();
    if (code === 'KeyC') app.choose.isOpen ? app.choose.close() : app.choose.open();
    if (code === 'KeyT') app.speech.toggle();
    if (code === 'KeyF') {
      this.setAuto(!this.auto);
      app.hud.news('', this.auto ? 'Auto fire on' : 'Auto fire off', 1.4);
    }
  }

  /* ---------- Mouse and fingers ---------- */

  listenPointer() {
    const sea = $('sea');
    sea.addEventListener('contextmenu', e => e.preventDefault());
    sea.addEventListener('pointerdown', e => this.down(e));
    sea.addEventListener('pointermove', e => this.move(e));
    for (const t of ['pointerup', 'pointercancel']) sea.addEventListener(t, e => this.up(e));
    // Over the buttons and panels the mouse still steers.
    addEventListener('pointermove', e => {
      if (e.pointerType === 'touch') return;
      const m = (e.clientX / innerWidth) * 2 - 1;
      if (Math.abs(m - this.mouse) > 0.004) this.byKeys = false;
      this.mouse = m;
    });
  }

  down(e) {
    if (!this.app.sea) return;
    this.app.sound.start();
    this.app.hurry();
    $('sea').setPointerCapture(e.pointerId);
    if (e.pointerType === 'touch') {
      this.setTouch(true);
      const { left, stick } = this.app.options,
        half = left ? e.clientX > innerWidth * 0.45 : e.clientX < innerWidth * 0.55,
        anywhere = this.app.maiden?.waits; // they do not know yet which side steers
      if (!this.stick && this.app.steering && (half || anywhere)) {
        const b = $('stick').getBoundingClientRect();
        this.stick =
          stick === 'fixed'
            ? { id: e.pointerId, x: b.x + b.width / 2, y: b.y + b.height / 2 }
            : { id: e.pointerId, x: e.clientX, y: e.clientY };
        this.moveStick(e);
      } else this.look = { id: e.pointerId, x: e.clientX, y: e.clientY };
      return;
    }
    this.setTouch(false);
    if (e.button === 2) this.look = { id: e.pointerId, x: e.clientX, y: e.clientY };
    if (e.button === 0) this.fire = true;
  }

  move(e) {
    if (this.stick?.id === e.pointerId) return this.moveStick(e);
    if (this.look?.id !== e.pointerId) return;
    const { rig } = this.app.view,
      k = lerp(0.001, 0.009, this.app.options.looking / 100);
    rig.lookX = clamp(rig.lookX - (e.clientX - this.look.x) * k, -2.9, 2.9);
    rig.lookY = clamp(rig.lookY + (e.clientY - this.look.y) * k * 0.8, -0.4, 1.8);
    this.look.x = e.clientX;
    this.look.y = e.clientY;
  }

  up(e) {
    if (this.stick?.id === e.pointerId) this.dropStick();
    if (this.look?.id === e.pointerId) this.look = null;
    if (e.pointerType !== 'touch' && e.button === 0) this.fire = false;
  }

  /** Small pushes turn gently, and full rudder takes a long push: the setting says how long. */
  moveStick(e) {
    const s = $('stick'),
      { steering, stick } = this.app.options,
      far = lerp(150, 45, steering / 100),
      dx = e.clientX - this.stick.x,
      dy = e.clientY - this.stick.y,
      d = Math.hypot(dx, dy),
      shown = Math.min(1, d / far) * RING * (d ? 1 / d : 0),
      push = clamp((Math.abs(dx) - SLACK) / (far - SLACK), 0, 1);
    if (stick === 'follow') s.style.cssText = `left:${this.stick.x}px;top:${this.stick.y}px;right:auto;bottom:auto`;
    s.firstChild.style.transform = `translate(${dx * shown}px,${dy * shown}px)`;
    this.push = Math.sign(dx) * push ** 1.5;
    this.brake = dy > far * 0.6 && dy > Math.abs(dx) * 1.7;
  }

  dropStick() {
    this.stick = null;
    this.push = 0;
    this.brake = false;
    $('stick').style.cssText = $('stick').firstChild.style.transform = '';
  }

  listenButtons() {
    const hold = (id, down, up = () => {}) => {
      const b = $(id);
      b.addEventListener('pointerdown', e => {
        e.preventDefault();
        this.app.sound.start();
        b.classList.add('on');
        down();
      });
      for (const t of ['pointerup', 'pointercancel', 'pointerleave'])
        b.addEventListener(t, () => {
          b.classList.remove('on');
          up();
        });
    };
    const flag = key => [() => (this[key] = true), () => (this[key] = false)];
    hold('tFire', ...flag('fire'));
    hold('tBoost', ...flag('boost'));
    hold('tAbility', () => this.app.ability());
    hold('tAuto', () => this.setAuto(!this.auto));
  }

  /** The rudder follows the thumb, and the view swings back once you let go. */
  frame(dt) {
    this.steer += (this.push - this.steer) * Math.min(1, dt * RUDDER);
    if (Math.abs(this.steer) < 0.004) this.steer = 0;
    if (this.look) return;
    const { rig } = this.app.view,
      k = Math.exp(-dt * 2.6);
    rig.lookX *= k;
    rig.lookY *= k;
  }

  /** Show the buttons this ship can use. */
  buttons(on, ability, guns) {
    $('touch').classList.toggle('unarmed', !guns);
    show('touch', on && this.touch);
    show('tAbility', !!ability);
    show('tFire', guns);
    show('tAuto', guns);
  }
}
