// A sea on your own computer with bots only. Same buttons as an online sea, so the rest of the game cannot tell.
import { COLORS, STATS, headStart, ransom } from '../../shared/rules.js';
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
  /** For the owner of the game, see shared/sim/owner.js. */
  command(order) {
    this.sim.command(this.sim.player, order);
  }
  close() {}

  again() {
    const { sim } = this,
      { name, color, skin } = this.me;
    if (sim.storm) return this.start();
    const { team, killer } = sim.player;
    this.over = false;
    sim.addPlayer(name, { color, skin }, headStart(sim.player.level), { team, grudge: killer });
    this.on.sea(sim, false);
  }

  /** Pay to have your sunk ship back, or let it go. */
  raise(yes) {
    const { sim, deal } = this;
    this.deal = null;
    if (!yes) return this.end();
    this.over = false;
    sim.raise(sim.player, deal);
  }

  step(dt) {
    const { sim } = this,
      n = Math.max(1, Math.ceil(dt / 0.034));
    for (let i = 0; i < n; i++) sim.step(dt / n);
    const p = sim.player;
    if (this.over || (p.alive && sim.storm?.state !== 'over')) return;
    this.over = true;
    this.watching = p.killer;
    this.deal = sim.storm ? 0 : ransom(p.xp, p.raised);
    if (this.deal) this.on.deal({ price: this.deal, gold: Math.round(p.xp), how: p.how, by: this.killer() });
    else this.end();
  }

  killer() {
    const { killer: k } = this.sim.player;
    return k && { n: k.name, k: k.kind, l: k.level, i: k.id };
  }

  end() {
    const { sim } = this,
      p = sim.player;
    const voyage = {
      ...p.log,
      mode: this.mode,
      name: p.name,
      total: Math.round(p.peak),
      gold: Math.round(p.log.gold),
      level: p.level,
      kind: p.kind,
      seconds: Math.round(sim.t - p.born),
      place: p.place || 0,
      field: sim.field || 0,
      rivals: 0,
    };
    this.on.over({ voyage, how: p.how, by: this.killer(), pay: null, practice: true });
  }
}
