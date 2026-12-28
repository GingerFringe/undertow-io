// What you see while sailing, apart from the sea itself.
import { clamp } from '../../shared/math.js';
import { MAX_LEVEL, RELICS, STATS, STAT_MAX, TEAMS, need } from '../../shared/rules.js';
import { SHIPS } from '../../shared/ships.js';
import { KRAKEN } from '../../shared/sim/kraken.js';
import { $, button, clock, cls, css, el, num, show, text } from './dom.js';
import { SeaMap } from './map.js';
import { ABILITY } from './ships.js';
import { Signs } from './signs.js';
import { Tips } from './tips.js';

const SHORT = { charge: 'Ram', broadside: 'All', smoke: 'Smoke', harpoon: 'Hook' },
  SLOW = 0.15; // seconds between updates of the parts nobody watches closely

export class Hud {
  constructor(app) {
    this.app = app;
    this.map = new SeaMap();
    this.signs = new Signs(app);
    this.tips = new Tips(app);
    this.lines = [];
    $('menuB').onclick = () => app.pause();
    $('watchNext').onclick = () => app.sea.watchNext();
    $('watchOut').onclick = () => app.quit();
    $('upHead').onclick = () => {
      const h = $('upHead');
      h.ariaExpanded = h.ariaExpanded !== 'true';
    };
    this.reset();
  }

  /** A new voyage. */
  reset() {
    this.newsLeft = this.wait = this.hurt = this.ink = 0;
    this.keys = {}; // what is on the page now, so it is only rebuilt when it changes
    this.rank = 0;
    this.signs.clear();
    for (const l of this.lines) l.e.remove();
    this.lines = [];
    this.controls();
  }

  /** Show or hide the parts that belong to your own ship. */
  controls() {
    const { app } = this,
      p = app.sim?.player,
      own = !!app.sea && app.phase === 'play' && !!p?.alive,
      S = p && SHIPS[p.kind];
    for (const id of ['purse', 'status', 'levels', 'left']) show(id, own);
    show('ability', own && !!S.ability);
    show('watch', app.phase === 'watch');
    if (own && S.ability) {
      text($('ability').firstChild, `E  ${ABILITY[S.ability]}`);
      text($('tAbility').firstChild, SHORT[S.ability]);
    }
    app.input.buttons(own, own && S.ability, !!S?.guns.some(g => g.kind !== 'skiff'));
  }

  /* ---------- Words ---------- */

  news(big, small = '', seconds = 3.4) {
    const n = $('news');
    n.replaceChildren(big, el('small', '', small));
    css(n, 'opacity', '1');
    this.newsLeft = seconds;
  }

  /** A line in the log on the right. */
  log(line) {
    const e = el('div', '', line);
    $('feed').append(e);
    this.lines.push({ e, t: 6 });
    if (this.lines.length > 5) this.lines.shift().e.remove();
  }

  /** The screen reddens when you are hit. share: how much of your health it cost. */
  ouch(share) {
    this.hurt = Math.min(0.8, this.hurt + 0.06 + share * 2.5);
  }

  /* ---------- Every frame ---------- */

  /** p: the ship the camera follows. sec: real seconds. */
  frame(sim, p, sec) {
    const own = p === sim.player && p.alive;
    this.fade(sec);
    this.signs.frame(sim, p, sec);
    if (own) {
      this.gauges(p);
      const alarm = this.alarm(sim, p);
      this.tips.frame(p, sec, this.newsLeft > 0 || alarm || this.app.choose.isOpen);
    } else {
      show('alarm', false);
      show('tip', false);
    }
    if ((this.wait -= sec) > 0) return;
    this.wait = SLOW;
    if (own) this.sheet(sim, p);
    this.board(sim);
    this.match(sim);
    this.mood(sim);
    this.map.draw(sim, p);
    if (this.app.phase === 'watch') {
      const s = this.app.watching;
      text($('watchText'), s?.alive ? `Watching ${s.name}` : 'Waiting for the next match');
      show('watchNext', !!s?.alive);
    }
  }

  fade(sec) {
    if (this.newsLeft > 0 && (this.newsLeft -= sec) <= 0) css($('news'), 'opacity', '0');
    this.hurt = Math.max(0, this.hurt - sec * 1.4);
    show('hurt', this.hurt > 0);
    css($('hurt'), 'opacity', this.hurt.toFixed(2));
    show('ink', this.ink > 0);
    css($('ink'), 'opacity', Math.min(1, this.ink).toFixed(2));
    this.lines = this.lines.filter(l => (l.t -= sec) > 0 || l.e.remove());
  }

  gauges(p) {
    const bar = (id, v) => css($(id).firstElementChild, 'transform', `scaleX(${clamp(v, 0, 1).toFixed(3)})`),
      S = SHIPS[p.kind],
      from = need(p.level);
    bar('hp', p.hp / p.maxHp);
    cls($('hp'), p.hp < p.maxHp * 0.35 ? 'bar low' : 'bar');
    bar('wind', p.wind / 100);
    bar('level', p.level >= MAX_LEVEL ? 1 : (p.xp - from) / (need(p.level + 1) - from));
    if (!S.ability) return;
    const wait = clamp(p.cd / S.cd, 0, 1).toFixed(3);
    css($('ability').lastChild, 'transform', `scaleX(${wait})`);
    css($('tAbility').lastChild, 'transform', `scaleY(${wait})`);
  }

  /** The one thing you should do right now to stay alive. Returns whether there is one. */
  alarm(sim, p) {
    const boost = this.app.input.touch ? 'Boost!' : 'Hold Shift!',
      pull = p.danger || 0,
      words =
        p.stormy > 0 && sim.storm.state === 'fight'
          ? 'Get out of the storm!'
          : pull > 1.4
            ? 'No way back'
            : pull > 0.62
              ? `Turn out! ${boost}`
              : pull > 0.32
                ? 'Strong pull'
                : '';
    show('alarm', !!words);
    if (words) {
      text($('alarm'), words);
      cls($('alarm'), pull > 0.62 || p.stormy > 0 ? '' : 'soft');
    }
    return !!words;
  }

  /* ---------- A few times a second ---------- */

  /** True when this part of the page has to be drawn again. */
  changed(part, key) {
    if (this.keys[part] === key) return false;
    this.keys[part] = key;
    return true;
  }

  sheet(sim, p) {
    text($('gold'), num(p.xp));
    text($('hpText'), `${Math.max(0, Math.ceil(p.hp))} / ${p.maxHp}`);
    text($('levelText'), `Level ${p.level} ${SHIPS[p.kind].name}`);
    show('relics', p.relics > 0);
    for (let i = 0; i < RELICS; i++) cls($('relics').children[i], i < p.relics ? 'on' : '');
    if (this.changed('kind', p.kind + this.app.input.touch)) this.controls();
    this.app.choose.offer(p);
    this.upgrades(p);
  }

  upgrades(p) {
    if (!this.changed('up', [p.points, this.app.input.touch, ...STATS.map(s => p.stats[s.id])].join())) return;
    show('up', p.points > 0);
    if (!p.points) return;
    text($('upHead'), p.points > 1 ? `${p.points} points to spend` : '1 point to spend');
    $('upList').replaceChildren(
      ...STATS.map((s, i) => {
        const has = p.stats[s.id],
          b = button('', el('kbd', '', i + 1), () => this.app.upgrade(i));
        b.append(
          el('span', '', s.name),
          el('em', '', ...Array.from({ length: STAT_MAX }, (_, j) => el('i', j < has ? 'on' : ''))),
        );
        b.title = s.tip;
        b.disabled = has >= STAT_MAX;
        b.ariaLabel = `${s.name}, ${has} of ${STAT_MAX}. ${s.tip}`;
        return b;
      }),
    );
  }

  board(sim) {
    const me = sim.player,
      list = sim.ships.filter(s => s.alive && !s.npc).sort((a, b) => b.xp - a.xp),
      rank = list.indexOf(me) + 1;
    if (me?.alive) {
      text($('rank'), `${this.app.input.touch ? '' : 'gold, '}#${rank} of ${list.length}`);
      if (rank === 1 && this.rank > 1 && list.length > 3 && me.level > 5) this.app.reporter.firstPlace();
      this.rank = rank;
    }
    const rows = list.slice(0, 6).map((s, i) => [i + 1, s]);
    if (rank > 6) rows.push([rank, me]);
    if (!this.changed('board', rows.map(([r, s]) => r + s.name + Math.round(s.xp)).join())) return;
    $('boardList').replaceChildren(
      ...rows.map(([r, s]) => {
        const li = el(
          'li',
          s === me ? 'me' : '',
          el('span', '', r),
          el('span', '', s.name),
          el('span', 'num', num(s.xp)),
        );
        if (s.team) li.style.setProperty('--team', TEAMS[s.team].color);
        return li;
      }),
    );
  }

  /** The strip at the top: the tide in teams, the storm in battle royale. */
  match(sim) {
    const { team, storm } = sim;
    show('match', !!(team || storm));
    if (team) {
      const [, red, blue] = team.score,
        key = [Math.round(red), Math.round(blue), Math.ceil(team.t)].join();
      if (!this.changed('match', key)) return;
      const share = red + blue ? red / (red + blue) : 0.5,
        bar = el('div', 'tug', el('i'));
      bar.firstChild.style.width = share * 100 + '%';
      $('match').replaceChildren(
        el(
          'div',
          'sides',
          el('b', 'num red', num(red)),
          el('span', 'num', clock(Math.max(0, team.t))),
          el('b', 'num blue', num(blue)),
        ),
        bar,
      );
    }
    if (storm) {
      const left = sim.afloat(),
        t = Math.max(0, Math.ceil(storm.state === 'lobby' ? storm.countdown || 0 : storm.t)),
        words =
          storm.state === 'lobby'
            ? ['Starts in', t ? `${t} s` : 'a moment']
            : storm.state === 'over'
              ? ['Match over', '']
              : storm.closing
                ? ['Storm closing', `${t} s`]
                : ['Storm in', `${t} s`];
      if (!this.changed('match', words.join() + left)) return;
      $('match').replaceChildren(
        el(
          'div',
          'sides',
          el('span', '', el('b', 'num', left), left === 1 ? ' ship' : ' ships'),
          el('span', '', words[0] + ' ', el('b', 'num', words[1])),
        ),
      );
    }
  }

  mood({ kraken: K, storm }) {
    const words =
      K.state === 'awake'
        ? `Kraken hunting. Arms cut: ${K.cut} of ${KRAKEN.arms}`
        : K.state === 'stir'
          ? 'The kraken is waking!'
          : K.greed > 0.75 && !storm
            ? 'Something stirs below'
            : '';
    show('mood', !!words);
    text($('mood'), words);
  }
}
