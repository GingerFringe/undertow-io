// The site a copy of the game was made for ("npm run build -- --portal crazygames"): its ads, its rooms and its mute
// button. On the game's own page PORTAL is empty and none of this does anything.
/* global PORTAL */
import { linkTo } from './where.js';

const SCRIPT = { crazygames: 'https://sdk.crazygames.com/crazygames-sdk-v3.js' },
  REST = 180e3, // milliseconds between two ads nobody asked for
  PATIENCE = 10e3; // an ad that has not started by then never will

export class Portal {
  constructor(app) {
    this.app = app;
    this.sdk = null; // only once the site has answered
    this.hasAds = false; // an ad really played, so offering one is no empty promise. New games have none
    this.last = 0; // nobody sees an ad before the first few minutes are over
    if (PORTAL) this.load().catch(err => console.warn('No portal:', err));
  }

  async load() {
    await new Promise((done, fail) => {
      const s = Object.assign(document.createElement('script'), { src: SCRIPT[PORTAL], onload: done, onerror: fail });
      document.head.append(s);
    });
    const { SDK } = window.CrazyGames;
    await SDK.init();
    if (SDK.environment === 'disabled') return;
    this.sdk = SDK;
    const { game } = SDK,
      mute = q => this.app.sound.hush(q.muteAudio);
    mute(game.settings);
    game.addSettingsChangeListener(mute);
    game.addJoinRoomListener(q => this.follow(q));
    this.playing(this.app.steering);
    this.room();
    if (this.app.phase !== 'title') return;
    if (game.inviteParams?.sea) this.follow(game.inviteParams);
    else if (game.isInstantMultiplayer) this.app.sail('ffa', { secret: true });
  }

  /** Somebody accepted a friend's invitation. */
  follow({ sea }) {
    if (/^[A-Z]{5}$/.test(sea)) this.app.crew.join(sea);
  }

  /** The way into a private sea. Players of the copy get a link to the copy. */
  link(code) {
    return this.sdk ? this.sdk.game.inviteLink({ sea: code }) : linkTo(code);
  }

  /** Tell the site which sea you are on, so friends can come along. */
  room() {
    const { sea } = this.app;
    if (sea?.secret) this.sdk?.game.updateRoom({ roomId: sea.code, isJoinable: true, inviteParams: { sea: sea.code } });
    else if (this.inRoom) this.sdk?.game.leftRoom();
    this.inRoom = !!sea?.secret;
  }

  /** The site wants to know when somebody is really playing. */
  playing(on) {
    if (!this.sdk || !!this.on === on) return;
    this.on = on;
    this.sdk.game[on ? 'gameplayStart' : 'gameplayStop']();
  }

  /** An ad between two voyages, and never often. */
  async between() {
    if (this.sdk && performance.now() - this.last > REST) await this.show('midgame');
  }

  /** An ad someone chose to watch. Returns whether they saw all of it. */
  reward() {
    return this.show('rewarded');
  }

  show(kind) {
    const { sound } = this.app;
    this.last = performance.now();
    return new Promise(done => {
      const end = seen => {
          clearTimeout(late);
          sound.hush(this.sdk.game.settings.muteAudio);
          done(seen);
        },
        late = setTimeout(end, PATIENCE, false);
      this.sdk.ad.requestAd(kind, {
        adStarted: () => {
          clearTimeout(late);
          sound.hush(true);
        },
        adFinished: () => end((this.hasAds = true)),
        adError: () => end(false),
      });
    });
  }
}
