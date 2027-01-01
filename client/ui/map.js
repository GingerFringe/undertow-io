// The round map in the corner. North (+z) is always up.
import { BARREL, DUCK, PEARL, TEAMS, WORLD } from '../../shared/rules.js';
import { EDDY } from '../../shared/sim/weather.js';
import { $ } from './dom.js';

const SIZE = 352,
  R = SIZE / 2,
  K = R / 735, // map pixels for one step at sea
  X = x => R - x * K,
  Y = z => R - z * K;

export class SeaMap {
  constructor() {
    this.c = $('map').getContext('2d');
    this.sim = null;
  }

  /** Draw something once, to copy every time. */
  layer(draw) {
    const e = document.createElement('canvas');
    e.width = e.height = SIZE;
    draw(e.getContext('2d'));
    return e;
  }

  dot(c, x, z, r, color) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(X(x), Y(z), r, 0, 7);
    c.fill();
  }
  ring(c, r, color, width, dash = []) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.setLineDash(dash);
    c.beginPath();
    c.arc(R, R, r * K, 0, 7);
    c.stroke();
    c.setLineDash([]);
  }

  chart(sim) {
    this.sim = sim;
    this.sea = this.layer(c => {
      const g = c.createRadialGradient(R, R, 100 * K, R, R, WORLD.bowl * K);
      g.addColorStop(0, '#0a5f6f');
      g.addColorStop(1, '#0a5f6f33');
      c.fillStyle = g;
      c.beginPath();
      c.arc(R, R, WORLD.bowl * K, 0, 7);
      c.fill();
    });
    this.swirl = this.layer(c => {
      c.strokeStyle = '#8fe3dc55';
      c.lineWidth = 3;
      for (let i = 0; i < 4; i++) {
        c.beginPath();
        for (let r = 110; r < 565; r += 11.6) {
          const a = i * 1.571 + Math.log(r / 100) * 2.1;
          c.lineTo(R + Math.cos(a) * r * K, R + Math.sin(a) * r * K);
        }
        c.stroke();
      }
    });
    this.land = this.layer(c => {
      for (const o of sim.rocks) this.dot(c, o.x, o.z, 3.5, '#8d857b');
      for (const p of sim.ports) {
        c.save();
        c.translate(X(p.x), Y(p.z));
        c.rotate(0.785);
        c.fillStyle = p.team ? TEAMS[p.team].color : '#3fd9b0';
        c.fillRect(-7, -7, 14, 14);
        c.restore();
      }
    });
  }

  /** p: the ship in the middle of things. */
  draw(sim, p) {
    const { c } = this,
      hunting = sim.kraken.state === 'awake';
    if (this.sim !== sim) this.chart(sim);
    c.clearRect(0, 0, SIZE, SIZE);
    c.drawImage(this.sea, 0, 0);
    c.save();
    c.translate(R, R);
    c.rotate(-sim.t * 0.12);
    c.drawImage(this.swirl, -R, -R);
    c.restore();
    this.dot(c, 0, 0, 125 * K, sim.phase === 'calm' ? '#c2351bcc' : '#ff4a2b');
    this.dot(c, 0, 0, (sim.coreR() + 22) * K, hunting ? '#6d2bb0' : '#00090d');
    c.drawImage(this.land, 0, 0);
    c.fillStyle = '#ffc94d';
    for (const w of sim.wrecks) c.fillRect(X(w.x) - 6, Y(w.z) - 6, 12, 12);
    for (const l of sim.loot)
      if (l.k !== BARREL && l.k !== PEARL && l.ttl > 0) c.fillRect(X(l.x) - 3, Y(l.z) - 3, 6, 6);
    for (const l of sim.loot)
      if (l.k === DUCK && !(l.wait > 0)) {
        this.dot(c, l.x, l.z, 8, '#1b2a33');
        this.dot(c, l.x, l.z, 6, '#ffe02e');
      }
    for (const e of sim.eddies) {
      this.dot(c, e.x, e.z, EDDY.r * K, '#c8fff52e');
      this.dot(c, e.x, e.z, EDDY.eye * K, '#021318');
    }
    c.fillStyle = '#fff3a8';
    for (const b of sim.bolts) c.fillRect(X(b.x) - 4, Y(b.z) - 4, 8, 8);
    if (hunting) for (const a of sim.kraken.arms) this.dot(c, a.x, a.z, 6, '#c98bff');
    if (sim.storm?.state === 'fight') this.storm(c, sim.storm);
    for (const s of sim.ships) if (s.alive && s !== p) this.ship(c, sim, s, p);
    this.arrow(c, p);
    if (sim.pearl.state !== 'none' && sim.pearl.own !== p) this.pearl(c, sim);
  }

  /** It pulses, so nobody can miss it. */
  pearl(c, { pearl, t }) {
    const { x, z } = pearl.own || pearl;
    c.strokeStyle = '#ff9df0';
    c.lineWidth = 4;
    c.beginPath();
    c.arc(X(x), Y(z), 12 + 5 * Math.sin(t * 5), 0, 7);
    c.stroke();
    this.dot(c, x, z, 8, '#fff');
  }

  storm(c, S) {
    c.fillStyle = '#5b2f8c99';
    c.beginPath();
    c.arc(R, R, R, 0, 7);
    c.arc(R, R, S.r * K, 7, 0, true);
    c.fill('evenodd');
    this.ring(c, S.r, '#d9b3ff', 4);
    this.ring(c, S.to, '#ffffffcc', 3, [8, 7]);
  }

  ship(c, sim, s, p) {
    const ally = sim.allies(s, p);
    if (s.friend) {
      // Someone you know, wherever they are.
      this.dot(c, s.friend.x, s.friend.z, 10, '#fff');
      return this.dot(c, s.friend.x, s.friend.z, 7, ally || !s.team ? '#5dffb8' : TEAMS[s.team].color);
    }
    if (s.away) return;
    const d = Math.hypot(s.x - p.x, s.z - p.z);
    if (s !== sim.leader && !ally && (d > 280 || sim.hidden(s, d))) return;
    const color = s === sim.leader ? '#ffc94d' : s.npc ? '#d8c79a' : s.team ? TEAMS[s.team].color : '#ff7a5c';
    this.dot(c, s.x, s.z, s.npc ? 4 : s === sim.leader ? 7 : 5.5, color);
  }

  arrow(c, p) {
    if (p.away) return;
    c.save();
    c.translate(X(p.x), Y(p.z));
    c.rotate(-p.h);
    c.fillStyle = '#fff';
    c.strokeStyle = '#06262d';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(0, -14);
    c.lineTo(9, 10);
    c.lineTo(0, 5);
    c.lineTo(-9, 10);
    c.closePath();
    c.stroke();
    c.fill();
    c.restore();
  }
}
