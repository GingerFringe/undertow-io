// The first code that runs. The title page is already on screen, so its big button has to work at once: whoever taps it
// before the game has loaded sets sail as soon as it has.
/* global PORTAL */
import { moveIn, moveOut } from './moving.js';
import { count, look, waited } from './presence.js';
import { load } from './store.js';

const $ = id => document.getElementById(id),
  page = document.body.classList;
let waiting = false; // to set sail

function hurry() {
  waiting = true;
  page.add('eager');
  $('play').textContent = 'Raising the sails';
}
if (history.state?.waiting) hurry(); // they tapped before the page had to start over

$('papers').onsubmit = e => {
  e.preventDefault();
  if (waiting) return;
  hurry();
  count('tapped');
};

const pause = ms => new Promise(done => setTimeout(done, ms));

/** While an update goes online, or on a bad connection, a file can be missing. Wait for it, then start over, once. */
async function again(err) {
  if (history.state?.again) throw err;
  const files = [...document.querySelectorAll('link[rel=modulepreload]')].map(link => link.href),
    here = file =>
      fetch(file, { cache: 'reload' }).then(
        res => res.ok,
        () => false,
      );
  for (let i = 0; i < 10; i++) {
    await pause(2000);
    if ((await Promise.all(files.map(here))).every(Boolean)) break;
  }
  history.replaceState({ again: true, waiting }, '');
  location.reload();
  return new Promise(() => {}); // nothing more to do on this page
}

async function start() {
  if (await moveOut()) return;
  await moveIn();
  if (!PORTAL && location.hash.startsWith('#dev/')) await (await import('./owner/enter.js')).enter();
  // Someone who was here before gets everything. Everyone else gets one big button.
  const known = load('name', '') || load('seen', []).length;
  page.toggle('new', !known);
  if (known && !waiting) $('play').textContent = 'Set sail';
  look().then(() => {
    count('opened');
    const left = () => document.hidden && page.contains('wait') && count('left', waited());
    document.addEventListener('visibilitychange', left);
  });
  const { open } = await import('./main.js').catch(again);
  if (history.state?.again) history.replaceState(null, '');
  await open(() => waiting);
}

start().catch(err => {
  console.error(err);
  count('failed', waited());
  $('failText').textContent = history.state?.again
    ? 'A part of it did not arrive. Check your connection and open this page again.'
    : `${err.message} Try another browser, or update this one.`;
  $('fail').hidden = false;
});
