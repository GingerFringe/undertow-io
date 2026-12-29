// The owner's page with visitors and players. Its link ends in a private key, and the device remembers it.
const $ = id => document.getElementById(id),
  num = n => n.toLocaleString('en-US'),
  KEY = 'undertow.stats';

function remembered() {
  const given = location.hash.slice(1);
  try {
    if (given) localStorage.setItem(KEY, given);
    return given || localStorage.getItem(KEY);
  } catch {
    return given;
  }
}

function row(d, today, most) {
  const tr = document.createElement('tr'),
    date = new Date(d.day * 864e5).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });
  for (const value of [d.day === today ? 'Today' : date, num(d.visitors), num(d.players), num(d.fresh)])
    tr.insertCell().textContent = value;
  for (const cell of [...tr.cells].slice(1)) cell.className = 'n';
  const bars = tr.insertCell();
  bars.className = 'bars';
  bars.ariaHidden = 'true'; // the numbers beside them say the same
  for (const n of [d.visitors, d.players])
    bars.appendChild(document.createElement('i')).style.width = `${(n / most) * 100}%`;
  return tr;
}

function say(note) {
  $('note').textContent = note;
  $('note').hidden = !note;
}

async function look() {
  if (document.hidden) return;
  try {
    const res = await fetch('api/stats', { method: 'POST', body: JSON.stringify({ key: remembered() || '' }) }),
      all = await res.json();
    if (all.error === 'locked')
      return say('This page is private. Open it with the full link, the one with the long key.');
    if (all.error) throw new Error(all.error);
    for (const k of ['here', 'sailing', 'ever']) $(k).textContent = num(all[k]);
    const most = Math.max(1, ...all.days.flatMap(d => [d.visitors, d.players]));
    $('days').replaceChildren(...all.days.map(d => row(d, all.today, most)));
    document.querySelector('main').hidden = false;
    say('');
  } catch {
    say('The server did not answer. Trying again in a moment.');
  }
}

look();
setInterval(look, 20e3);
document.addEventListener('visibilitychange', look);
addEventListener('hashchange', look);
