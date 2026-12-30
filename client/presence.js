// Tells the server while someone is looking at this page, so the owner knows how many people are here. It sends a random
// number that is new every time the page loads, the day this device was here last, and what sent you here: TikTok, a game
// site and so on. Nothing about who you are.
import { FROM } from './source.js';
import { load, save } from './store.js';
import { SERVER } from './where.js';

export function announce(profile) {
  const page = Math.random().toString(36).slice(2, 12).padEnd(4, '0');
  const stay = async () => {
    if (document.hidden) return;
    try {
      const last = load('day', 0),
        { day, from } = await profile.ask('here', { page, last, from: FROM });
      if (!day || day === last) return;
      save('day', day);
      save('from', from); // the first visit of a day counts, also for sailing
    } catch {
      // Without a connection there is nobody to tell.
    }
  };
  const leave = () => navigator.sendBeacon(new URL('api/here', SERVER), JSON.stringify({ page, gone: true }));
  stay();
  setInterval(stay, 60e3);
  document.addEventListener('visibilitychange', () => (document.hidden ? leave() : stay()));
}
