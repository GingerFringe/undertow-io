// Ads, only in copies of the game made for a site that shows them ("npm run build -- --portal crazygames").
// On the game's own page PORTAL is empty and none of this does anything.
/* global PORTAL */

const SCRIPT = { crazygames: 'https://sdk.crazygames.com/crazygames-sdk-v3.js' },
  REST = 180e3; // milliseconds between two ads nobody asked for

export class Ads {
  constructor(app) {
    this.app = app;
    this.ready = false;
    this.last = 0; // nobody sees an ad before the first few minutes are over
    if (PORTAL) this.load().catch(err => console.warn('No ads:', err));
  }

  async load() {
    await new Promise((done, fail) => {
      const s = Object.assign(document.createElement('script'), { src: SCRIPT[PORTAL], onload: done, onerror: fail });
      document.head.append(s);
    });
    this.sdk = window.CrazyGames.SDK;
    await this.sdk.init();
    this.ready = this.sdk.environment !== 'disabled';
  }

  /** The site wants to know when somebody is really playing. */
  playing(on) {
    if (!this.ready || this.on === on) return;
    this.on = on;
    this.sdk.game[on ? 'gameplayStart' : 'gameplayStop']();
  }

  /** Between two voyages, and never often. */
  async between() {
    if (this.ready && performance.now() - this.last > REST) await this.show('midgame');
  }

  /** An ad someone chose to watch. Returns whether they saw all of it. */
  reward() {
    return this.ready ? this.show('rewarded') : false;
  }

  show(kind) {
    const { sound, options } = this.app;
    this.last = performance.now();
    return new Promise(done => {
      const end = seen => {
        sound.setVolume(options.volume / 100, options.music / 100);
        done(seen);
      };
      this.sdk.ad.requestAd(kind, {
        adStarted: () => sound.setVolume(0, 0),
        adFinished: () => end(true),
        adError: () => end(false),
      });
    });
  }
}
