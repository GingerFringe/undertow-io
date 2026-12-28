// Every ship in the game and how they lead to each other.
import { SHIPS, TIERS, next } from '../../shared/ships.js';
import { $, button, el, openDialog } from './dom.js';
import { ABILITY, KINDS_SHOWN, bars } from './ships.js';

const names = list => list.map(k => SHIPS[k].name).join(', ');

/** All ships before and after this one. */
function family(kind) {
  const all = new Set([kind]),
    walk = (k, step) =>
      step(k).forEach(q => {
        all.add(q);
        walk(q, step);
      });
  walk(kind, k => SHIPS[k].from);
  walk(kind, next);
  return all;
}

export class Guide {
  constructor(app) {
    this.app = app;
    $('guideX').onclick = () => $('guide').close();
  }

  open(kind) {
    const { studio, look } = this.app;
    this.cards = new Map();
    openDialog('guide', () => (studio.jobs = []));
    $('guideList').replaceChildren(
      ...TIERS.flatMap((level, tier) => {
        const row = el('div');
        for (const k of KINDS_SHOWN) {
          if (SHIPS[k].tier !== tier) continue;
          const b = button('shipcard', studio.picture(k, look), () => this.inspect(k));
          b.append(SHIPS[k].name);
          this.cards.set(k, b);
          row.append(b);
        }
        return [el('h3', '', tier ? `Level ${level}` : 'Start'), row];
      }),
    );
    this.inspect(kind);
  }

  inspect(kind) {
    const S = SHIPS[kind],
      related = family(kind),
      line = (label, value) => value && el('p', 'fact', label + ' ', el('b', '', value));
    for (const [k, b] of this.cards) {
      b.ariaPressed = k === kind;
      b.classList.toggle('related', k !== kind && related.has(k));
      b.classList.toggle('other', !related.has(k));
    }
    $('guideInfo').replaceChildren(
      ...[
        this.app.studio.picture(kind, this.app.look, true),
        el('h2', '', S.name),
        el('p', '', S.tip),
        bars(kind),
        line('Ability:', ABILITY[S.ability]),
        line('Comes from:', names(S.from)),
        line('Leads to:', names(next(kind))),
      ].filter(Boolean),
    );
  }
}
