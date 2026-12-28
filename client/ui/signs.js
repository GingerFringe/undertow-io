// Everything written over the sea: names, health bars, numbers, words, and arrows at the edge of the screen.
import { clamp, wrap } from '../../shared/math.js';
import { EMOTES } from '../../shared/protocol.js';
import { $, cls, css, el, num, text } from './dom.js';

const POP = 0.95; // seconds a number stays up
const WALLS = '#purse, #match, #board, #menuB, #map, #status, #levels, #pick, #up, #touch button'; // no names on top of these
const MARK = { side: 68, tall: 42, gap: 6 }; // room a name with a distance takes
const make = {
  tag: () => el('div', 'tag', el('q'), el('span'), el('u', '', el('i'))),
  foe: () => el('div', 'foe'),
  mark: () => el('div', 'mark'),
};

export class Signs {
  constructor(app) {
    this.app = app;
    this.box = $('tags');
    this.pool = { tag: [], foe: [], mark: [] };
    this.used = { tag: 0, foe: 0, mark: 0 };
    this.pops = [];
    this.at = {}; // screen point, reused
    this.walls = [];
    this.looked = 0; // when the walls were last measured
  }

  clear() {
    this.box.replaceChildren();
    this.pool = { tag: [], foe: [], mark: [] };
    this.pops = [];
  }

  take(kind) {
    const list = this.pool[kind],
      i = this.used[kind]++;
    if (!list[i]) this.box.append((list[i] = make[kind]()));
    if (list[i].hidden) list[i].hidden = false;
    return list[i];
  }

  /** p: the ship the camera follows. sec: real seconds since the last frame. */
  frame(sim, p, sec) {
    this.floatNumbers(sec);
    for (const k in this.used) this.used[k] = 0;
    const far = Math.max(240, p.reach * p.rangeK + 40),
      unseen = [];
    for (const s of sim.ships) {
      if (!s.alive) continue;
      if (s.friend && s.away) {
        this.mark(p, s.friend, s.name, sim.allies(s, p) || !s.team ? 'mark mate' : 'mark');
        continue;
      }
      const d = Math.hypot(s.x - p.x, s.z - p.z);
      if (s !== p && (d > far || (!sim.allies(s, p) && sim.hidden(s, d)))) continue;
      if (s === p) {
        if (s.words) this.name(sim, s, 1, true);
      } else if (this.onScreen(s.x, sim.height(s.x, s.z) + 4 + s.len * 1.55, s.z))
        this.name(sim, s, clamp((far + 10 - d) / 70, 0, 1));
      else if (!s.npc && !sim.allies(s, p) && d < 125) unseen.push([d, s]);
    }
    for (const l of sim.loot) {
      if (!l.maxHp || l.wait > 0 || l.hp >= l.maxHp || Math.abs(l.x - p.x) + Math.abs(l.z - p.z) > 150) continue;
      if (this.onScreen(l.x, sim.height(l.x, l.z) + 3 + l.wid * 1.2, l.z)) this.bar(l.hp / l.maxHp, 'tag cargo');
    }
    for (const a of sim.kraken.arms)
      if (a.s !== 'cut' && a.s !== 'sink' && this.onScreen(a.x, sim.height(a.x, a.z) + 24, a.z))
        this.bar(a.hp / a.maxHp, 'tag arm');
    unseen.sort((a, b) => a[0] - b[0]);
    for (const [d, s] of unseen.slice(0, 4)) {
      const [x, y, r] = this.edge(p, s, 34, 60),
        e = this.take('foe');
      css(e, 'transform', `translate(${x.toFixed(0)}px,${y.toFixed(0)}px) rotate(${r.toFixed(2)}rad)`);
      css(e, 'opacity', clamp((135 - d) / 60, 0.25, 1).toFixed(2));
    }
    if (p === sim.player) this.wayHome(sim, p);
    this.prizes(sim, p);
    for (const k in this.pool)
      for (let i = this.used[k]; i < this.pool[k].length; i++)
        if (!this.pool[k][i].hidden) this.pool[k][i].hidden = true;
  }

  onScreen(x, y, z) {
    const { view } = this.app,
      at = view.project(x, y, z, this.at);
    return at.z < 1 && at.x > 0 && at.x < view.w && at.y > -40 && at.y < view.h;
  }

  name(sim, s, opacity, own) {
    const e = this.take('tag'),
      [words, name, bar] = e.children,
      { player } = sim;
    if (own) this.onScreen(s.x, sim.height(s.x, s.z) + 4 + s.len * 1.3, s.z);
    cls(
      e,
      'tag' +
        (own
          ? ' own'
          : s === sim.leader
            ? ' first'
            : player && sim.allies(s, player)
              ? ' mate'
              : s.isPlayer
                ? ' real'
                : ''),
    );
    text(name, own ? '' : s.npc ? 'Trader' : `${s.name} · ${s.level}`);
    const said = s.words && s.words.until > performance.now() ? EMOTES[s.words.n] : '';
    if (!said) s.words = null;
    text(words, said);
    css(e, 'transform', `translate(${this.at.x.toFixed(1)}px,${this.at.y.toFixed(1)}px) translateY(-100%)`);
    css(e, 'opacity', opacity.toFixed(2));
    css(bar.firstChild, 'transform', `scaleX(${clamp(s.hp / s.maxHp, 0, 1).toFixed(3)})`);
  }

  bar(share, style) {
    const e = this.take('tag'),
      [words, name, bar] = e.children;
    cls(e, style);
    text(words, '');
    text(name, '');
    css(e, 'opacity', '1');
    css(e, 'transform', `translate(${this.at.x.toFixed(1)}px,${this.at.y.toFixed(1)}px)`);
    css(bar.firstChild, 'transform', `scaleX(${clamp(share, 0, 1).toFixed(3)})`);
  }

  /** Where the way to something crosses the edge of the screen. */
  edge(p, to, sideways, upDown) {
    const { view } = this.app,
      a = wrap(Math.atan2(to.x - p.x, to.z - p.z) - (view.rig.h ?? p.h) - view.rig.lookX),
      sx = -Math.sin(a),
      sy = -Math.cos(a),
      k = Math.min(
        (view.w / 2 - sideways) / Math.max(0.01, Math.abs(sx)),
        (view.h / 2 - upDown) / Math.max(0.01, Math.abs(sy)),
      );
    return [view.w / 2 + sx * k, view.h / 2 + sy * k, Math.atan2(sy, sx)];
  }

  /** A name with the distance: on the spot when you can see it, else at the edge. */
  mark(p, to, name, style = 'mark') {
    const { view } = this.app,
      seen = this.onScreen(to.x, 9, to.z);
    let { x, y } = this.at;
    if (!seen || this.at.x < 70 || this.at.x > view.w - 70 || this.at.y < 60) [x, y] = this.edge(p, to, 84, 110);
    [x, y] = this.dodge(x, y);
    const e = this.take('mark');
    cls(e, style);
    text(e, `${name} ${Math.round(Math.hypot(to.x - p.x, to.z - p.z) / 10) * 10} m`);
    css(e, 'transform', `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`);
  }

  /** The nearest place for a name that no box covers. */
  dodge(x, y) {
    const { w, h } = this.app.view,
      { side, tall, gap } = MARK,
      now = performance.now();
    if (now - this.looked > 400) {
      this.looked = now;
      this.walls = [...document.querySelectorAll(WALLS)].map(e => e.getBoundingClientRect()).filter(b => b.width);
    }
    const free = (X, Y) =>
      !this.walls.some(b => X + side > b.left && X - side < b.right && Y + tall > b.top && Y < b.bottom);
    if (free(x, y)) return [x, y];
    // The best spot is right next to some box, or level with where the name wanted to be.
    const across = [x, ...this.walls.flatMap(b => [b.left - side - gap, b.right + side + gap])],
      down = [y, ...this.walls.flatMap(b => [b.top - tall - gap, b.bottom + gap])];
    let best = [x, y],
      least = Infinity;
    for (const X of across)
      for (const Y of down) {
        const far = Math.hypot(X - x, Y - y);
        if (far >= least || X < side || X > w - side || Y < 0 || Y > h - tall || !free(X, Y)) continue;
        least = far;
        best = [X, Y];
      }
    return best;
  }

  /** The Kraken's Pearl, for everyone to see, and the captain who sank you last time. */
  prizes({ pearl: P, ships }, p) {
    if (P.state === 'afloat') this.mark(p, P, "Kraken's Pearl", 'mark pearl');
    else if (P.own && P.own !== p) this.mark(p, P.own, `${P.own.name} has the Pearl`, 'mark pearl');
    const foe = ships.find(s => s.id === this.app.grudge);
    if (foe?.alive && !foe.away && foe !== p) this.mark(p, foe, `Revenge: ${foe.name}`, 'mark grudge');
  }

  /** The way to the nearest harbor, only when you have a reason to go. */
  wayHome(sim, p) {
    if (!p.alive || sim.storm || !(p.relics || p.pearl || p.hp < p.maxHp * 0.45)) return;
    const far = q => Math.hypot(q.x - p.x, q.z - p.z),
      mine = sim.ports.filter(q => !q.team || q.team === p.team),
      port = mine.reduce((a, b) => (far(b) < far(a) ? b : a));
    if (far(port) > 44) this.mark(p, port, port.name);
  }

  /* ---------- Numbers ---------- */

  /** Numbers with the same key add up, so rapid fire stays readable. */
  pop(x, z, n, { color, key, sign = '-', up = 5 }) {
    const old = this.pops.find(q => q.key === key && q.t < 0.45);
    if (old) {
      Object.assign(old, { n: old.n + n, t: Math.min(old.t, 0.12), x, z });
      return text(old.e, sign + num(old.n));
    }
    if (this.pops.length > 22) this.pops.shift().e.remove();
    const e = el('div', 'pop', sign + num(n));
    e.style.color = color;
    this.box.append(e);
    this.pops.push({ e, x, y: this.app.sim.height(x, z) + up, z, t: 0, n, key });
  }

  floatNumbers(sec) {
    const { view } = this.app;
    this.pops = this.pops.filter(q => {
      if ((q.t += sec) > POP) {
        q.e.remove();
        return false;
      }
      const at = view.project(q.x, q.y + q.t * 7, q.z, this.at);
      css(q.e, 'transform', `translate(${at.x.toFixed(1)}px,${at.y.toFixed(1)}px) translate(-50%,-50%)`);
      css(q.e, 'opacity', at.z < 1 ? (1 - q.t * q.t).toFixed(2) : 0);
      return true;
    });
  }
}
