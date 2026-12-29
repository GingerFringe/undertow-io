// The site a copy of the game was made for ("npm run build -- --portal y8"): its ads, its rooms and its mute button.
// On the game's own page PORTAL is empty and none of this does anything.
/* global PORTAL */
import { linkTo } from './where.js';

const REST = 180e3, // milliseconds between two ads nobody asked for
  PATIENCE = 10e3; // an ad that has not started by then never will

const script = src =>
  new Promise((done, fail) =>
    document.head.append(Object.assign(document.createElement('script'), { src, onload: done, onerror: fail })),
  );

/*
 * What each site can do. load(portal) waits for the site's own code and returns:
 *   ad(kind, started, end)  play an ad: "between" voyages or as a "reward". end(true) once somebody saw all of it
 *   link(code)              the way into a private sea, or nothing when there is no such link
 *   room(sea), playing(on)  what is going on, for sites that want to know
 *   muted                   the site's own mute button is on
 */
const SITES = {
  async crazygames(portal) {
    await script('https://sdk.crazygames.com/crazygames-sdk-v3.js');
    const { SDK } = window.CrazyGames;
    await SDK.init();
    if (SDK.environment === 'disabled') return null;
    const { game, ad } = SDK;
    let inRoom = false;
    game.addSettingsChangeListener(q => portal.app.sound.hush(q.muteAudio));
    game.addJoinRoomListener(q => portal.follow(q.sea));
    return {
      invited: game.inviteParams?.sea,
      instant: game.isInstantMultiplayer,
      get muted() {
        return game.settings.muteAudio;
      },
      link: code => game.inviteLink({ sea: code }),
      room(sea) {
        if (sea?.secret) game.updateRoom({ roomId: sea.code, isJoinable: true, inviteParams: { sea: sea.code } });
        else if (inRoom) game.leftRoom();
        inRoom = !!sea?.secret;
      },
      playing: on => game[on ? 'gameplayStart' : 'gameplayStop'](),
      ad: (kind, started, end) =>
        ad.requestAd(kind === 'reward' ? 'rewarded' : 'midgame', {
          adStarted: started,
          adFinished: () => end(true),
          adError: () => end(false),
        }),
    };
  },

  async y8(portal) {
    await script('https://cdn.y8.com/minimal-sdk/2-0/y8.min.js');
    const sdk = window.y8.sdk();
    // Captains are kept on the device, so nobody has to sign in.
    await new Promise((onReady, fail) =>
      sdk.init({ appId: '6b341c9a2b159d31b6298802', autoLogin: false }, { gameId: '316631', onReady }).catch(fail),
    );
    return {
      ad(kind, started, end) {
        let seen = false;
        sdk
          .showAd({
            type: kind === 'reward' ? 'reward' : 'next',
            name: kind === 'reward' ? 'save-ship' : 'next-voyage',
            beforeAd: started,
            beforeReward: play => portal.waiting && play(), // the captain already said yes
            adViewed: () => (seen = true),
            adBreakDone: () => end(seen),
          })
          .catch(() => end(false));
      },
    };
  },
};

export class Portal {
  constructor(app) {
    this.app = app;
    this.site = null; // only once the site has answered
    this.hasAds = false; // an ad really played, so offering one is no empty promise. New games have none
    this.waiting = false; // for an ad, or for its end
    this.last = 0; // nobody sees an ad before the first few minutes are over
    if (PORTAL) this.load().catch(err => console.warn('No portal:', err));
  }

  async load() {
    const site = (this.site = await SITES[PORTAL](this));
    if (!site) return;
    this.app.sound.hush(!!site.muted);
    this.playing(this.app.steering);
    this.room();
    if (this.app.phase !== 'title') return;
    if (site.invited) this.follow(site.invited);
    else if (site.instant) this.app.sail('ffa', { secret: true });
  }

  /** Somebody accepted a friend's invitation. */
  follow(code) {
    if (/^[A-Z]{5}$/.test(code)) this.app.crew.join(code);
  }

  /** The way into a private sea. Players of a copy get a link to the copy, or none: the code is enough. */
  link(code) {
    return PORTAL ? this.site?.link?.(code) || '' : linkTo(code);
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
          app.sound.hush(!!this.site.muted);
          app.takeFocus(); // the ad had it
          done(seen);
        },
        late = setTimeout(end, PATIENCE, false);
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
