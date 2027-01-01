// Tells the server while someone is looking at this page, so the owner knows how many people are here. It sends a random
// number that is new every time the page loads, the day this device was here last, and what sent you here: TikTok, a game
// site and so on. It also tells how far you got: page opened, game ready, sailing. Nothing about who you are.
/* global PORTAL */
import { countDay } from '../shared/sources.js';
import { FROM } from './source.js';
import { load, save } from './store.js';
import { SERVER } from './where.js';

const tell = what => navigator.sendBeacon(new URL('api/here', SERVER), JSON.stringify(what)),
  // GamePix allows nobody else to count visitors, and the owner is no visitor.
  secret = () => PORTAL === 'gamepix' || load('dev', false);

/** Somebody got one step further, see STEPS in shared/sources.js. ms: how long they waited for it. */
export function count(step, ms) {
  if (secret()) return;
  const day = countDay(Date.now());
  let done = load('steps', {});
  if (done.day !== day) done = { day, from: FROM === 'typed' && load('day', 0) ? 'back' : FROM };
  if (done[step]) return;
  save('steps', { ...done, [step]: 1 });
  tell({ step, from: done.from, ms });
}

// Instagram and others load a page before anybody taps the link, and often nobody does. Such a page never draws a frame.
let seen = 0;
/** Resolves as soon as somebody really looks at this page. */
export async function look() {
  const asked = performance.now();
  await new Promise(requestAnimationFrame);
  if (performance.now() - asked > 2000) seen = performance.now(); // it was loaded in advance
}
/** Milliseconds since somebody opened this page. */
export const waited = () => performance.now() - seen;

export function announce(profile) {
  if (secret()) return;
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
  stay();
  setInterval(stay, 60e3);
  document.addEventListener('visibilitychange', () => (document.hidden ? tell({ page, gone: true }) : stay()));
}
