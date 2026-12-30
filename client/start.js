// The first code that runs. The title page is already on screen, so its big button has to work at once: whoever taps it
// before the game has loaded sets sail as soon as it has.
import { moveIn, moveOut } from './moving.js';
import { count } from './presence.js';
import { load } from './store.js';

const $ = id => document.getElementById(id),
  page = document.body.classList;
let waiting = false; // to set sail

$('papers').onsubmit = e => {
  e.preventDefault();
  if (waiting) return;
  waiting = true;
  count('tapped');
  page.add('eager');
  $('play').textContent = 'Raising the sails';
};

async function start() {
  if (await moveOut()) return;
  await moveIn();
  // Someone who was here before gets everything. Everyone else gets one big button.
  const known = load('name', '') || load('seen', []).length;
  page.toggle('new', !known);
  if (known && !waiting) $('play').textContent = 'Set sail';
  count('opened');
  const { open } = await import('./main.js');
  await open(() => waiting);
}

start().catch(err => {
  console.error(err);
  $('failText').textContent = `${err.message} Try another browser, or update this one.`;
  $('fail').hidden = false;
});
