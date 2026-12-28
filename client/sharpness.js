// Automatic sharpness. It only changes how many pixels are drawn, a little at a time, and goes back up when there
// is room. If fewer pixels do not help (a busy processor, or a browser saving battery), it gives the sharpness back.
const SLOW = 21.5, // average milliseconds a frame that count as too slow
  GOOD = 18.5,
  LEAST = 0.3,
  LONGEST = 900000;

export class Sharpness {
  constructor(view) {
    this.view = view;
    this.reset();
  }

  reset() {
    Object.assign(this, {
      avg: 16,
      work: 4, // milliseconds of our own work in a frame
      bad: 0, // how long it has been too slow
      good: 0,
      top: 1, // do not go above this again for a while
      raised: -1e9, // when it last went up
      hold: 18000,
      before: 0, // average before the first step down
      from: 1, // sharpness before the first step down
      off: 0, // leave it alone until then
      wait: 30000,
    });
    this.view.scale(1);
  }

  /** Call once a frame. took: milliseconds since the last one. */
  frame(took, now) {
    if (took > 250 || now < this.off) return;
    const share = this.view.share,
      justRaised = now - this.raised < 9000;
    this.avg += (took - this.avg) * 0.06;
    if (this.avg > SLOW) {
      this.bad += took;
      this.good = 0;
    } else {
      this.bad = 0;
      this.good = this.avg < GOOD ? this.good + took : 0;
    }
    if (this.before && this.good > 1500) this.before = 0; // the last step down worked
    if (this.bad > (justRaised ? 400 : 1500) && this.work < this.avg * 0.6) this.down(share, justRaised, now);
    else if (this.good > 7000 && share < this.top - 0.01) {
      this.good = 0;
      this.raised = now;
      this.view.scale(Math.min(this.top, share * 1.25));
    } else if (this.good > this.hold) this.top = 1;
  }

  down(share, justRaised, now) {
    this.bad = 0;
    if (justRaised) {
      this.top = Math.max(LEAST, share * 0.8);
      this.hold = Math.min(this.hold * 2.5, LONGEST);
    }
    if (!this.before) {
      this.before = this.avg;
      this.from = share;
    }
    if (share <= LEAST + 0.01 || share < this.from * 0.45) {
      if (this.avg > this.before * 0.85) {
        this.view.scale(this.from);
        this.off = now + (this.wait = Math.min(this.wait * 3, LONGEST));
        this.before = 0;
        this.avg = 16;
        return;
      }
      this.before = this.avg;
      this.from = share;
    }
    if (share > LEAST + 0.01) this.view.scale(Math.max(LEAST, share * 0.8));
  }
}
