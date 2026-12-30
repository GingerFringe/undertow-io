// The owner's page with visitors and players. Its link ends in a private key, and the device remembers it.
import { SOURCES } from '../../shared/sources.js';

const $ = id => document.getElementById(id),
  num = n => n.toLocaleString('en-US'),
  KEY = 'undertow.stats';
let all = null, // the last answer
  span = 7; // how many days of sources to show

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
  for (const b of $('spans').children) b.ariaPressed = String(+b.value === span);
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
    for (const k of ['here', 'sailing', 'ever']) $(k).textContent = num(all[k]);
    showDays();
    showSources();
    document.querySelector('main').hidden = false;
    say('');
  } catch {
    say('The server did not answer. Trying again in a moment.');
  }
}

$('spans').addEventListener('click', e => {
  if (!e.target.value) return;
  span = +e.target.value;
  showSources();
});
look();
setInterval(look, 20e3);
document.addEventListener('visibilitychange', look);
addEventListener('hashchange', look);
