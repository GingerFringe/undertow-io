// The site a copy of the game was made for ("npm run build -- --portal y8"): its ads, its rooms and its mute button.
// On the game's own page PORTAL is empty and none of this does anything.
/* global PORTAL */
import { crazygames } from './portals/crazygames.js';
import { gamepix } from './portals/gamepix.js';
import { y8 } from './portals/y8.js';
import { linkTo } from './where.js';

// Written out like this, a copy only carries the code of its own site. Some sites insist on that.
const connect = PORTAL === 'crazygames' ? crazygames : PORTAL === 'y8' ? y8 : PORTAL === 'gamepix' ? gamepix : null;

const REST = 180e3, // milliseconds between two ads nobody asked for
  PATIENCE = 10e3; // an ad that has not started by then never will

/*
 * What each site can do is in portals/. Its function waits for the site's own code and returns:
 *   ad(kind, started, end)  play an ad: "between" voyages or as a "reward". end(true) once somebody saw all of it
 *   patience                how long to wait for an ad, when the site never says that one has started
 *   link(code)              the way into a sea, or nothing when there is no such link
 *   invite()                open the site's own list of friends. Returns whether that worked
 *   room(sea), playing(on)  what is going on, for sites that want to know
 *   muted                   the site's own mute button is on
 */
export class Portal {
  constructor(app) {
    this.app = app;
    this.site = null; // only once the site has answered
    this.hasAds = false; // an ad really played, so offering one is no empty promise. New games have none
    this.waiting = false; // for an ad, or for its end
    this.held = false; // the site asked for a break
    this.last = 0; // nobody sees an ad before the first few minutes are over
  }

  /** The page is ready to be shown. */
  open() {
    if (connect) this.load().catch(err => console.warn('No portal:', err));
  }

  async load() {
    const site = (this.site = await connect(this));
    if (!site) return;
    this.quiet();
    this.playing(this.app.steering);
    this.room();
    if (this.app.phase !== 'title') return;
    if (site.invited) this.follow(site.invited);
    else if (site.instant) this.app.sail('ffa', { secret: true });
  }

  /** Somebody accepted a friend's invitation. The window with the code says so when that sea is gone. */
  follow(code) {
    if (!/^[A-Z]{5}$/.test(code)) return;
    this.app.crew.open(code);
    this.app.crew.join(code);
  }

  /** The way into a private sea. Players of a copy get a link to the copy, or none: the code is enough. */
  async link(code) {
    return PORTAL ? (await this.site?.link?.(code)) || '' : linkTo(code);
  }

  /** Let the site do the inviting, if it can. */
  async invite() {
    return !!(await this.site?.invite?.());
  }

  /** The site asks for a break: an ad, or a menu of its own. Practice waits. An online sea cannot, so let go of the wheel. */
  hold(on) {
    if (this.held === on) return;
    this.held = on;
    this.quiet();
    this.app.input.release();
    if (on && this.app.sea?.online) this.app.sea.drift();
  }

  quiet() {
    this.app.sound.hush(this.held || !!this.site?.muted);
  }

  /** Tell the site which sea you are on, so friends can come along. */
  room() {
    this.site?.room?.(this.app.sea);
  }

  /** The site wants to know when somebody is really playing. */
  playing(on) {
    if (!this.site || !!this.on === on) return;
    this.on = on;
    this.site.playing?.(on);
  }

  /** An ad between two voyages, and never often. */
  async between() {
    if (this.site && performance.now() - this.last > REST) await this.show('between');
  }

  /** An ad someone chose to watch. Returns whether they saw all of it. */
  reward() {
    return this.show('reward');
  }

  show(kind) {
    const { app } = this;
    return new Promise(done => {
      const end = seen => {
          clearTimeout(late);
          this.waiting = false;
          if (seen) this.hasAds = true;
          this.hold(false); // even when the site forgot to say so
          this.quiet();
          app.takeFocus(); // the ad had it
          done(seen);
        },
        late = setTimeout(end, this.site.patience || PATIENCE, false);
      this.last = performance.now();
      this.waiting = true;
      this.site.ad(
        kind,
        () => {
          clearTimeout(late);
          this.hasAds = true;
          app.sound.hush(true);
        },
        end,
      );
    });
  }
}
