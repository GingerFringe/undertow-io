import { script } from './script.js';

export async function y8(portal) {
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
}
