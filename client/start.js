// The first code that runs. The title page is already on screen, so it has to work at once. Name, sails and mode can be
// chosen right away. Any other button remembers the tap, and does its work as soon as the game has loaded.
/* global PORTAL */
import { lookAhead } from './ahead.js';
import { moveIn, moveOut } from './moving.js';
import { count, look, waited } from './presence.js';
import { load, save } from './store.js';

const $ = id => document.getElementById(id),
  page = document.body.classList;
// waiting: when somebody asked to set sail. tapped: another button. install: the browser's question about the home screen.
// straight: their first visit, by a link. They go to sea at once, and see this page after their first voyage.
// finger: steering already, before there is a ship. Where it went down, and where it is
const early = { waiting: 0, tapped: null, install: null, straight: page.contains('straight'), finger: null };

/** The game reads the choices from the same place, client/store.js, and then takes over. */
function choices(id, name, mark) {
  const all = [...$(id).children],
    choose = one => {
      for (const b of all) b[mark] = b === one;
      if (one.dataset.tip) $('modeTip').textContent = one.dataset.tip;
    },
    last = all.find(b => b.dataset[name] === load(name, ''));
  for (const b of all)
    b.onclick = () => {
      save(name, b.dataset[name]);
      choose(b);
    };
  if (last) choose(last);
}
if (early.straight) {
  if (!load('color', '')) save('color', '#e8452f'); // like the boat in the picture
  const sea = $('sea');
  sea.addEventListener('pointerdown', e => e.pointerType === 'touch' && (early.finger ??= { down: e, last: e }));
  sea.addEventListener('pointermove', e => early.finger?.down.pointerId === e.pointerId && (early.finger.last = e));
  for (const t of ['pointerup', 'pointercancel'])
    sea.addEventListener(t, e => early.finger?.down.pointerId === e.pointerId && (early.finger = null));
}
choices('flags', 'color', 'ariaPressed');
choices('modes', 'mode', 'ariaChecked');
$('name').value = load('name', '');
$('name').oninput = () => save('name', $('name').value.trim());

for (const b of document.querySelectorAll('#top button, .more button, #dareX'))
  b.onclick = () => {
    early.tapped?.classList.remove('asked');
    early.tapped = b;
    b.classList.add('asked');
  };

function hurry() {
  if (early.waiting) return;
  early.waiting = performance.now();
  page.add('eager');
  $('play').textContent = 'Raising the sails';
  if (!location.hash) lookAhead(load('mode', 'ffa')); // otherwise they are on the way to a friend's sea
}
if (history.state?.waiting) hurry(); // they tapped before the page had to start over

$('papers').onsubmit = e => {
  e.preventDefault();
  if (early.waiting) return;
  hurry();
  count('tapped');
};

// The browser would like to offer the home screen right now. Better after a voyage, see client/ui/home.js.
addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  early.install = e;
});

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
  history.replaceState({ again: true, waiting: !!early.waiting }, '');
  location.reload();
  return new Promise(() => {}); // nothing more to do on this page
}

async function start() {
  if (await moveOut()) return;
  await moveIn();
  if (!PORTAL && location.hash.startsWith('#dev/')) await (await import('./owner/enter.js')).enter();
  const seen = look().then(() => {
    count('opened');
    const left = () => document.hidden && page.contains('wait') && count('left', waited());
    document.addEventListener('visibilitychange', left);
  });
  if (early.straight) {
    await seen; // apps load pages that nobody may ever look at
    save('new', true);
    hurry();
  }
  const { open } = await import('./main.js').catch(again);
  if (history.state?.again) history.replaceState(null, '');
  await open(early);
}

start().catch(err => {
  console.error(err);
  count('failed', waited());
  $('failText').textContent = history.state?.again
    ? 'A part of it did not arrive. Check your connection and open this page again.'
    : `${err.message} Try another browser, or update this one.`;
  $('fail').hidden = false;
});
