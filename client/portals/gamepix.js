/** Their code is already in the page (tools/build.js), because it has to be there before anything is remembered. */
export async function gamepix(portal) {
  const { GamePix } = window,
    { ads, events, lifecycle, multiplayer } = GamePix;
  events.on('pause', () => portal.hold(true));
  events.on('resume', () => portal.hold(false));
  lifecycle.loading(100);
  await lifecycle.loaded();
  multiplayer.addJoinRoomListener(q => portal.follow(q.sea));
  setInterval(() => portal.room(), 3e3); // a match that has started takes nobody new
  let inRoom = false;
  return {
    invited: multiplayer.inviteParams?.sea,
    instant: multiplayer.isInstantMultiplayer,
    patience: 90e3,
    link: async code => (await multiplayer.inviteLink({ sea: code })).url,
    invite: async () => (await multiplayer.showInvite()).success,
    room(sea) {
      const roomId = sea?.online && sea.code,
        { storm } = portal.app.sim;
      if (roomId)
        multiplayer.updateRoom({
          roomId,
          isJoinable: !storm || storm.state === 'lobby', // the server knows whether it is full
          inviteParams: { sea: roomId },
        });
      else if (inRoom) multiplayer.leftRoom();
      inRoom = !!roomId;
    },
    playing: on => on && lifecycle.gameStart(),
    ad: (kind, started, end) =>
      (kind === 'reward' ? ads.reward() : ads.interstitial()).then(q => end(q.success)).catch(() => end(false)),
  };
}
