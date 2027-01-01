// What you see while sailing, apart from the sea itself.
import { clamp, pick } from '../../shared/math.js';
import { RELICS, STATS, TEAMS, gives, need, statCap } from '../../shared/rules.js';
import { SHIPS, TIERS, next } from '../../shared/ships.js';
import { KRAKEN } from '../../shared/sim/kraken.js';
import { LIKES } from '../../shared/sim/ships.js';
import { $, button, clock, cls, css, el, num, show, text } from './dom.js';
import { SeaMap } from './map.js';
import { ABILITY } from './ships.js';
import { Signs } from './signs.js';
import { Tips } from './tips.js';

const SHORT = { charge: 'Ram', broadside: 'All', smoke: 'Smoke', harpoon: 'Hook' },
  SLOW = 0.15, // seconds between updates of the parts nobody watches closely
  POP = 400, // ms an upgrade you bought lights up
  TRAY = 5, // on phones the upgrades fold away this long after the last tap
  SKY = { rain: 'Rain: faster wind', thunder: 'Thunderstorm', rough: 'Dangerous waters' };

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
    $('upHead').onclick = () => this.tray($('upHead').ariaExpanded !== 'true');
    $('map').onclick = () => $('map').classList.toggle('big'); // only fingers can reach it
    this.reset();
  }

  /** A new voyage. */
  reset() {
    this.newsLeft = this.wait = this.hurt = this.ink = 0;
    this.keys = {}; // what is on the page now, so it is only rebuilt when it changes
    this.rank = 0;
    this.had = null; // your upgrades when last drawn
    this.gotAt = -POP;
    this.passed = false; // the score of the friend you are after
    this.tray(!this.app.input.touch);
    $('map').classList.remove('big');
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
    for (const id of ['strip', 'left']) show(id, own);
    show('ability', own && !!S.ability);
    show('watch', app.phase === 'watch');
    if (own && S.ability) {
      text($('ability').firstChild, `E  ${ABILITY[S.ability]}`);
      text($('tAbility').firstChild, SHORT[S.ability]);
    }
    app.input.buttons(own, own && S.ability, !!S?.guns.some(g => g.kind !== 'skiff'));
  }

  /** Unfold the upgrades. With a mouse they stay as you leave them; on a phone they get out of the way again. */
  tray(open) {
    $('upHead').ariaExpanded = open;
    this.trayLeft = TRAY;
    this.keys.up = null;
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
      if (this.app.input.touch && (this.trayLeft -= sec) <= 0 && $('upHead').ariaExpanded === 'true') this.tray(false);
      this.gauges(p);
      const alarm = this.alarm(sim, p);
      this.tips.frame(
        p,
        sec,
        this.newsLeft > 0 ||
          alarm ||
          this.app.maiden?.waits ||
          this.app.choose.isOpen ||
          (this.app.input.touch && $('upHead').ariaExpanded === 'true' && p.points > 0),
      );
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
    this.ink = Math.max(0, this.ink - sec);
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
    bar('level', (p.xp - from) / (need(p.level + 1) - from));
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
    text($('ahead'), this.ahead(p));
    show('relics', p.relics > 0);
    for (let i = 0; i < RELICS; i++) cls($('relics').children[i], i < p.relics ? 'on' : '');
    if (this.changed('kind', p.kind + this.app.input.touch)) this.controls();
    this.app.choose.offer(p);
    if (this.app.options.spend) this.spend(p);
    this.upgrades(p);
  }

  /** What the next levels bring: a new ship, or a point. */
  ahead(p) {
    const tier = SHIPS[p.kind].tier + 1;
    if (p.choose) return 'A new ship is ready';
    if (tier < TIERS.length && next(p.kind).length) return `New ship at level ${TIERS[tier]}`;
    let n = p.level + 1;
    while (!gives(n)) n++;
    return n > p.level + 1 ? `Next point at level ${n}` : '';
  }

  /** Points that spend themselves, the way a sensible captain of this ship would. */
  spend(p) {
    const now = performance.now(),
      free = LIKES[SHIPS[p.kind].role].filter(id => p.stats[id] < statCap(p.level));
    if (!p.points || !free.length || now - (this.spentAt || 0) < 700) return; // the server needs a moment to answer
    this.spentAt = now;
    const id = pick(free);
    this.app.upgrade(STATS.findIndex(s => s.id === id));
  }

  upgrades(p) {
    const { touch } = this.app.input,
      most = statCap(p.level),
      got = STATS.find(s => p.stats[s.id] > this.had?.[s.id])?.id;
    this.had = { ...p.stats };
    if (got) this.gotAt = performance.now();
    // The last point still gets its moment before the list goes away.
    const on = (p.points > 0 || performance.now() - this.gotAt < POP) && !this.app.options.spend;
    if (!this.changed('up', [on && p.points, touch, most, ...STATS.map(s => p.stats[s.id])].join())) return;
    show('up', on);
    if (!on) return;
    text(
      $('upHead'),
      !p.points
        ? 'Upgraded!'
        : touch
          ? `Upgrade ${p.points}`
          : `${p.points} ${p.points > 1 ? 'points' : 'point'} to spend`,
    );
    $('upList').replaceChildren(
      ...STATS.map((s, i) => {
        const has = p.stats[s.id],
          b = button('', el('kbd', '', i + 1), () => {
            this.trayLeft = TRAY;
            this.app.upgrade(i);
          });
        b.append(
          el('span', '', s.name),
          el(
            'em',
            '',
            ...Array.from({ length: most }, (_, j) =>
              el('i', j >= has ? '' : s.id === got && j === has - 1 ? 'on new' : 'on'),
            ),
          ),
        );
        if (s.id === got) b.className = 'got';
        b.title = s.tip;
        b.disabled = has >= most;
        b.ariaLabel = `${s.name}, ${has} of ${most}. ${s.tip}`;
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
    const rival = this.rival(me),
      rows = list.slice(0, 6).map((s, i) => [i + 1, s]);
    if (rank > 6) rows.push([rank, me]);
    if (!this.changed('board', rows.map(([r, s]) => r + s.name + Math.round(s.xp)).join() + rival?.gold)) return;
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
      ...(rival
        ? [
            el(
              'li',
              'rival',
              el('span', '', '⚑'),
              el('span', '', `Beat ${rival.name}`),
              el('span', 'num', num(rival.gold)),
            ),
          ]
        : []),
    );
  }

  /** The score you are after, until you have it. */
  rival(me) {
    const { rival } = this.app;
    if (!rival || this.passed) return null;
    if (!me?.alive || Math.round(me.xp) <= rival.gold) return rival;
    this.passed = true;
    this.app.sound.play('win', 0.8);
    this.news(`You beat ${rival.name}!`, 'They will hear about it. Now make it hard to win back.', 4.5);
    return null;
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

  /** One small sign: the kraken, else the weather. */
  mood({ kraken: K, storm, sky }) {
    const words =
      K.state === 'awake'
        ? `Kraken! Arms cut: ${K.cut} of ${KRAKEN.arms}`
        : K.state === 'stir'
          ? 'The kraken is waking!'
          : K.greed > 0.75 && !storm
            ? 'Something stirs below'
            : SKY[sky.kind] || '';
    show('mood', !!words);
    text($('mood'), words);
    cls($('mood'), K.state === 'sleep' && SKY[sky.kind] === words ? 'sky' : '');
  }
}
