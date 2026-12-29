// Tells the server while someone is looking at this page, so the owner knows how many people are here. It sends a random
// number that is new every time the page loads, and the day this device was here last. Nothing about who you are.
import { load, save } from './store.js';
import { SERVER } from './where.js';

export function announce(profile) {
  const page = Math.random().toString(36).slice(2, 12).padEnd(4, '0');
  const stay = async () => {
    if (document.hidden) return;
    try {
      const { day } = await profile.ask('here', { page, last: load('day', 0) });
      if (day) save('day', day);
    } catch {
      // Without a connection there is nobody to tell.
    }
  };
  const leave = () => navigator.sendBeacon(new URL('api/here', SERVER), JSON.stringify({ page, gone: true }));
  stay();
  setInterval(stay, 60e3);
  document.addEventListener('visibilitychange', () => (document.hidden ? leave() : stay()));
}
