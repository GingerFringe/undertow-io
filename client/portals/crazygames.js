import { script } from './script.js';

export async function crazygames(portal) {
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
}
