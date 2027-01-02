// The first voyage of somebody who followed a link. No page came before it, so nobody has asked to sail yet. Until they
// take the wheel, a hand shows how to steer, and they do not count as a player. If nobody does, the home page opens.
import { count } from '../presence.js';
import { save } from '../store.js';
import { $, show, text } from './dom.js';

const PATIENCE = 45, // seconds
  NUDGE = 0.12; // a mouse that only passes by is not steering. The whole window is 2

export class Maiden {
  constructor(app, early) {
    this.app = app;
    this.early = early; // see client/start.js
    this.waits = true;
    this.alone = 0;
    this.mouse = null; // where it was first seen
  }

  /** The ship is on the water. ms: how long that took. */
  arrive(ms) {
    this.took = ms;
    document.body.classList.remove('straight');
  }

  /** Somebody who was dragging before the ship was there has the wheel right away. */
  hold() {
    const { finger } = this.early,
      { input } = this.app;
    if (!finger || !this.waits) return;
    input.down(finger.down);
    input.move(finger.last);
  }

  /** want: what the captain does right now, see client/input.js. Before they take the wheel, nothing of it counts. */
  steer(want) {
    if (!this.waits) return want;
    text($('wheelText'), this.app.input.touch ? 'Drag to steer' : 'Move the mouse to steer');
    this.lesson(true);
    if (!this.takes(want)) return { ...want, steer: 0, boost: false, brake: false };
    this.begin();
    return want;
  }

  /** Is that somebody steering? */
  takes({ steer, boost, brake, fire }) {
    const { input } = this.app;
    if (boost || brake || (fire && !input.auto)) return true;
    if (input.touch || input.byKeys) return steer !== 0;
    if (input.mouse) this.mouse ??= input.mouse;
    return this.mouse !== null && Math.abs(input.mouse - this.mouse) > NUDGE;
  }

  lesson(on) {
    show('wheel', on);
    document.body.classList.toggle('lesson', on);
  }

  begin() {
    const { hud, sound } = this.app;
    this.waits = false;
    this.lesson(false);
    save('new', false);
    count('tapped');
    count('sailed', this.took);
    hud.tips.learned('steer');
    sound.start();
    hud.news('Set sail!', 'Break things to earn gold. Gold makes your ship grow.');
  }

  /** sec: real seconds. */
  wait(sec) {
    if (this.waits && (this.alone += sec) > PATIENCE) this.app.quit();
  }

  /** On to the home page, for whatever reason. */
  end() {
    save('new', false);
    this.lesson(false);
    document.body.classList.remove('straight');
  }
}
