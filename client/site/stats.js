// The owner's page with visitors and players. Its link ends in a private key, and the device remembers it.
import { SOURCES } from '../../shared/sources.js';

const $ = id => document.getElementById(id),
  spans = document.querySelectorAll('.spans button'),
  num = n => n.toLocaleString('en-US'),
  KEY = 'undertow.stats';
let all = null, // the last answer
  span = 1; // how many days to add up, for the steps and the sources

function remembered() {
  const given = location.hash.slice(1);
  try {
    if (given) localStorage.setItem(KEY, given);
    return given || localStorage.getItem(KEY);
  } catch {
    return given;
  }
}

/** One line of a table: a name, some numbers, and two bars for visitors and players. */
function row(name, numbers, d, most) {
  const tr = document.createElement('tr');
  for (const value of [name, ...numbers]) tr.insertCell().textContent = value;
  for (const cell of [...tr.cells].slice(1)) cell.className = 'n';
  const bars = tr.insertCell();
  bars.className = 'bars';
  bars.ariaHidden = 'true'; // the numbers beside them say the same
  for (const n of [d.visitors, d.players])
    bars.appendChild(document.createElement('i')).style.width = `${(n / most) * 100}%`;
  return tr;
}

const biggest = rows => Math.max(1, ...rows.flatMap(d => [d.visitors, d.players]));

function showDays() {
  const most = biggest(all.days),
    date = day =>
      new Date(day * 864e5).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });
  $('days').replaceChildren(
    ...all.days.map(d =>
      row(d.day === all.today ? 'Today' : date(d.day), [d.visitors, d.players, d.fresh].map(num), d, most),
    ),
  );
}

const STEP_NAMES = {
  opened: 'Opened the page',
  ready: 'Waited until the game was ready',
  tapped: 'Pressed play, or took the wheel',
  sailed: 'Sailed online',
  stayed: 'Sailed for a minute or more',
};

function showSteps() {
  const sum = {};
  for (const s of all.steps) {
    if (s.day <= all.today - span) continue;
    const t = (sum[s.step] ??= { n: 0, ms: 0 });
    t.n += s.n;
    t.ms += s.ms;
    if (s.ms) t.timed = (t.timed || 0) + s.n; // how long it took to set sail is only known since January 1, 2027
  }
  const n = step => sum[step]?.n || 0,
    seconds = step => `${(sum[step].ms / (sum[step].timed || 1) / 1000).toFixed(1)} seconds on average`,
    most = Math.max(1, n('opened'));
  $('steps').replaceChildren(
    ...Object.entries(STEP_NAMES).map(([step, name]) => {
      const tr = document.createElement('tr'),
        share = Math.min(100, Math.round((n(step) / most) * 100));
      for (const value of [name, num(n(step)), `${share}%`]) tr.insertCell().textContent = value;
      for (const cell of [...tr.cells].slice(1)) cell.className = 'n';
      const bars = tr.insertCell();
      bars.className = 'bars';
      bars.ariaHidden = 'true';
      bars.appendChild(document.createElement('i')).style.width = `${share}%`;
      return tr;
    }),
  );
  $('wait').textContent = [
    n('ready') && `The game was ready after ${seconds('ready')}.`,
    sum.sailed?.timed && `Getting out to sea took ${seconds('sailed')}.`,
    n('left') && `${num(n('left'))} looked away or left before that, after ${seconds('left')}.`,
    n('failed') && `On ${num(n('failed'))} devices it did not work.`,
    n('practiced') && `${num(n('practiced'))} practiced with bots.`,
    'Counted since December 30, 2026. Apps like Instagram load pages that nobody ever looks at. Those no longer count since January 1, 2027.',
  ]
    .filter(Boolean)
    .join(' ');
}

function showSources() {
  const sums = {};
  for (const s of all.sources) {
    if (s.day <= all.today - span) continue;
    const sum = (sums[s.source] ??= { visitors: 0, players: 0 });
    sum.visitors += s.visitors;
    sum.players += s.players;
  }
  const list = Object.entries(sums).sort(([, a], [, b]) => b.visitors - a.visitors || b.players - a.players),
    most = biggest(list.map(([, d]) => d)),
    // GamePix does not let us count visitors, only players.
    rate = d => (d.visitors ? `${Math.min(100, Math.round((d.players / d.visitors) * 100))}%` : '–');
  $('sources').replaceChildren(
    ...list.map(([s, d]) => row(SOURCES[s] || s, [num(d.visitors), num(d.players), rate(d)], d, most)),
  );
  $('nobody').hidden = list.length > 0;
}

function showSpan() {
  showSteps();
  showSources();
  for (const b of spans) b.ariaPressed = String(+b.value === span);
}

function say(note) {
  $('note').textContent = note;
  $('note').hidden = !note;
}

async function look() {
  if (document.hidden) return;
  try {
    const res = await fetch('api/stats', { method: 'POST', body: JSON.stringify({ key: remembered() || '' }) }),
      answer = await res.json();
    if (answer.error === 'locked')
      return say('This page is private. Open it with the full link, the one with the long key.');
    if (answer.error) throw new Error(answer.error);
    all = answer;
    for (const k of ['here', 'sailing', 'ever', 'signed']) $(k).textContent = num(all[k]);
    $('signed').parentElement.hidden = !all.signed;
    showDays();
    showSpan();
    document.querySelector('main').hidden = false;
    say('');
  } catch {
    say('The server did not answer. Trying again in a moment.');
  }
}

for (const b of spans)
  b.onclick = () => {
    span = +b.value;
    showSpan();
  };
look();
setInterval(look, 20e3);
document.addEventListener('visibilitychange', look);
addEventListener('hashchange', look);
