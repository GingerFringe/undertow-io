// A sea on your own computer with bots only. Same buttons as an online sea, so the rest of the game cannot tell.
import { COLORS, STATS, headStart } from '../../shared/rules.js';
import { Sim } from '../../shared/sim/index.js';

export class PracticeSea {
  constructor(mode, me, on) {
    this.online = false;
    this.mode = mode;
    this.me = { color: COLORS[0], ...me };
    this.on = on;
    this.start();
  }

  start(xp = 0) {
    const sim = (this.sim = new Sim({ mode: this.mode })),
      { name, color, skin } = this.me;
    if (sim.rules.oneLife || sim.team) sim.drop(sim.ships.find(s => s.bot && !s.npc)); // make room
    sim.addPlayer(name, { color, skin }, xp, { team: sim.team ? sim.teamForPerson() : 0 });
    if (sim.storm) sim.startRoyale();
    this.over = false;
    this.on.sea(sim, true);
  }

  steer(want) {
    Object.assign(this.sim.player.input, want);
  }
  ability() {
    return this.sim.useAbility(this.sim.player);
  }
  upgrade(i) {
    this.sim.upgrade(this.sim.player, STATS[i].id);
  }
  choose(kind) {
    this.sim.become(this.sim.player, kind);
  }
  emote(n) {
    this.sim.ev('emote', { s: this.sim.player, n });
  }
  watchNext() {
    const alive = this.sim.ships.filter(s => s.alive && !s.npc);
    this.watching = alive[(alive.indexOf(this.watching) + 1) % alive.length];
    this.on.watch({ id: this.watching?.id });
  }
  close() {}

  again() {
    const { sim } = this,
      { name, color, skin } = this.me;
    if (sim.storm) return this.start();
    const team = sim.player.team;
    this.over = false;
    sim.addPlayer(name, { color, skin }, headStart(sim.player.level), { team });
    this.on.sea(sim, false);
  }

  step(dt) {
    const { sim } = this,
      n = Math.max(1, Math.ceil(dt / 0.034));
    for (let i = 0; i < n; i++) sim.step(dt / n);
    const p = sim.player;
    if (this.over || (p.alive && sim.storm?.state !== 'over')) return;
    this.over = true;
    const voyage = {
      ...p.log,
      mode: this.mode,
      name: p.name,
      total: Math.round(p.xp),
      gold: Math.round(p.log.gold),
      level: p.level,
      kind: p.kind,
      seconds: Math.round(sim.t - p.born),
      place: p.place || 0,
      field: sim.field || 0,
      rivals: 0,
    };
    const by = p.killer && { n: p.killer.name, k: p.killer.kind, l: p.killer.level, i: p.killer.id };
    this.watching = p.killer;
    this.on.over({ voyage, how: p.how, by, pay: null, practice: true });
  }
}
