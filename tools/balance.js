// Bot matches on every core, to see whether ships and modes are fair.
//   node tools/balance.js ships 2 200    every tier 2 ship against the others, 200 matches
//   node tools/balance.js ffa 40         40 normal matches, also: teams, royale
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { SHIPS, TIERS } from '../shared/ships.js';
import { Sim } from '../shared/sim/index.js';

const STEP = 0.05,
  LEVEL = [1, 10, 23, 42, 70], // what each tier fights at
  MINUTES = { ships: 5, ffa: 15, teams: 15, royale: 9 };

/** Play matches and count what happened to every kind of ship. */
function play({ mode, tier, matches }) {
  const kinds = {},
    ends = {},
    levels = {},
    royale = { long: [], half: [], first: [] },
    tides = [0, 0, 0],
    of = k => (kinds[k] ??= { min: 0, sinks: 0, sunk: 0, gold: 0, wins: 0 }),
    field = Object.keys(SHIPS).filter(k => SHIPS[k].tier === tier && k !== 'trader');
  let turn = Math.floor(Math.random() * 99),
    broken = 0;
  for (let m = 0; m < matches; m++) {
    const sim =
        mode === 'ships'
          ? new Sim({
              mode: 'ffa',
              level: LEVEL[tier],
              ships: 20,
              traders: 0,
              kind: () => field[turn++ % field.length],
            })
          : new Sim({ mode }),
      gold = new Map();
    if (mode === 'royale') sim.startRoyale();
    for (let i = 0; i < (MINUTES[mode] * 60) / STEP; i++) {
      sim.step(STEP);
      for (const e of sim.events.splice(0)) {
        if (e.t === 'sink' && !e.s.npc) {
          of(e.s.kind).sunk++;
          ends[e.s.how] = (ends[e.s.how] || 0) + 1;
          if (e.by && !e.by.npc) of(e.by.kind).sinks++;
          if (mode === 'royale' && royale.first.length <= m) royale.first.push(sim.t);
          if (mode === 'royale' && sim.afloat() === 10) royale.half.push(sim.t);
        }
        if (e.t === 'level' && e.s.bot && e.s.began <= 2 && [...TIERS, 45, 75].includes(e.s.level))
          (levels[e.s.level] ??= []).push((sim.t - e.s.born) / 60);
        if (e.t === 'tide') tides[e.win || 0]++;
        if (e.t === 'win' && e.s) {
          of(e.s.kind).wins++;
          royale.long.push(sim.t);
        }
      }
      if (sim.storm?.state === 'over') break;
      if (i % 20) continue;
      for (const s of sim.ships) {
        if (!s.alive || s.npc) continue;
        s.began ??= s.level;
        if (!Number.isFinite(s.x + s.z + s.h + s.hp + s.xp)) broken++;
        const k = of(s.kind);
        k.min += (STEP * 20) / 60;
        k.gold += s.xp - (gold.get(s.id) ?? s.xp);
        gold.set(s.id, s.xp);
      }
    }
  }
  return { kinds, ends, levels, royale, tides, broken };
}

/** Add up the numbers from every core. */
function merge(a, b) {
  for (const [k, v] of Object.entries(b))
    if (typeof v === 'number') a[k] = (a[k] || 0) + v;
    else if (Array.isArray(v) && typeof v[0] === 'number' && v.length === 3 && k === 'tides')
      a[k] = v.map((n, i) => n + (a[k]?.[i] || 0));
    else if (Array.isArray(v)) a[k] = [...(a[k] || []), ...v];
    else a[k] = merge(a[k] || {}, v);
  return a;
}

const middle = list => (list.length ? list.sort((x, y) => x - y)[list.length >> 1] : 0);

function report({ kinds, ends, levels, royale, tides, broken }) {
  const rows = Object.entries(kinds)
    .filter(([, k]) => k.min > 0)
    .map(([kind, k]) => ({ kind, tier: SHIPS[kind].tier, ...k, score: (k.sinks + 3) / (k.sunk + 3) }))
    .sort((a, b) => a.tier - b.tier || b.score - a.score);
  for (const r of rows)
    console.log(
      `tier ${r.tier}  ${r.kind.padEnd(13)} sinks per loss ${r.score.toFixed(2)}  sinks/min ${(r.sinks / r.min).toFixed(2)}` +
        `  gold/min ${String(Math.round(r.gold / r.min)).padStart(5)}  minutes ${Math.round(r.min)}${r.wins ? `  wins ${r.wins}` : ''}`,
    );
  console.log('lost to', ends, broken ? `BROKEN NUMBERS: ${broken}` : '');
  for (const [l, t] of Object.entries(levels))
    console.log(`level ${l} after ${middle(t).toFixed(1)} min (${t.length})`);
  if (tides.some(Boolean)) console.log('tides won by red, blue', tides.slice(1));
  if (royale.long.length)
    console.log(
      `matches last ${Math.round(middle(royale.long))} s; first ship lost at ${Math.round(middle(royale.first))} s, half gone by ${Math.round(middle(royale.half))} s`,
    );
}

if (isMainThread) {
  const [mode = 'ffa', a, b] = process.argv.slice(2),
    tier = mode === 'ships' ? +a : 0,
    matches = +(mode === 'ships' ? b : a) || 40,
    cores = Math.min(availableParallelism(), matches);
  let sum = {};
  await Promise.all(
    Array.from(
      { length: cores },
      (_, i) =>
        new Promise((done, fail) => {
          const share = Math.floor(matches / cores) + (i < matches % cores ? 1 : 0),
            w = new Worker(fileURLToPath(import.meta.url), { workerData: { mode, tier, matches: share } });
          w.on('message', out => (sum = merge(sum, out)));
          w.on('error', fail);
          w.on('exit', done);
        }),
    ),
  );
  if (process.env.JSON_OUT) console.log(JSON.stringify(sum));
  else report(sum);
} else parentPort.postMessage(play(workerData));
