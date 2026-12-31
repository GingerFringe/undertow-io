// The panel of dev mode: everything the owner of the game may do. It is only loaded for the owner.
import { MODES } from '../../shared/modes.js';
import { SHIPS } from '../../shared/ships.js';
import { load } from '../store.js';
import { $, button, el, num, openDialog, text } from '../ui/dom.js';
import { leave } from './enter.js';

const LOOK = `
#dev { width: min(680px, 96vw); }
#dev section { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; width: 100%; }
#dev h3 { flex: 0 0 100%; margin: 6px 0 -2px; font-size: 18px; text-align: left; color: var(--gold); }
#dev :is(button, select, input) { min-height: 40px; padding: 0 12px; border-radius: 10px; font-size: 15px; }
#dev button { background: #177084; }
#dev button[aria-pressed='true'] { background: var(--sea); color: var(--deep); }
#dev :is(select, input) { border: 2px solid #ffffff3a; background: #06262d; color: #fff; }
#dev input { width: 90px; }
#dev li { display: grid; grid-template-columns: 2em 1fr auto auto auto; gap: 8px; align-items: center; padding: 3px 0; }
#dev ol { width: 100%; }
#dev li.order { display: list-item; }
#devOpen { position: fixed; left: 0; top: 46%; z-index: 8; padding: 10px 7px; border-radius: 0 10px 10px 0;
  background: #ff6b4a; color: #fff; font: 400 14px var(--display); writing-mode: vertical-rl; }`;

export class DevPanel {
  constructor(app) {
    this.app = app;
    this.immortal = false;
    document.head.append(el('style', '', LOOK));
    this.box = el('dialog');
    this.box.id = 'dev';
    const open = button('', 'DEV', () => this.open());
    open.id = 'devOpen';
    open.title = 'Dev mode (key: `)';
    document.body.append(this.box, open);
    addEventListener('keydown', e => {
      if (e.code !== 'Backquote' || e.target.matches('input')) return;
      e.preventDefault();
      if (this.box.open) this.box.close();
      else this.open();
    });
  }

  open() {
    this.draw();
    openDialog('dev');
  }

  send(what, v) {
    this.app.sea?.command({ do: what, v });
  }
  /** A button that commands the sea. */
  order(label, what, v) {
    return button('', label, () => this.send(what, v));
  }
  part(title, ...rows) {
    return el('section', '', el('h3', '', title), ...rows);
  }

  draw() {
    const { app } = this,
      note = el('p', 'dim', 'Nothing you do in dev mode counts for the top 10, coins or visitor numbers.');
    this.note = note;
    this.box.replaceChildren(
      el(
        'header',
        '',
        el('h2', '', 'Dev mode'),
        button('alt', 'Close', () => this.box.close()),
      ),
      note,
      ...(app.steering ? this.sea() : [this.part('At sea', el('p', '', 'Set sail in any mode to get the rest.'))]),
      ...(app.steering && app.sea.online ? [this.people()] : []),
      this.lists(),
      this.part(
        'More',
        button('', 'Give my own captain 1,000 coins', () => this.give(1000, 0)),
        button('', 'And 1,000 rubies', () => this.give(0, 1000)),
        button('', 'Orders', () => this.orders()),
        button('', 'Visitors and players', () => open(`stats#${app.profile.token}`, '_blank')),
        button('', 'Switch dev mode off', leave),
      ),
    );
  }

  sea() {
    const { sim } = this.app,
      p = sim.player,
      level = Object.assign(el('input'), { type: 'number', min: 1, max: 500, value: Math.max(60, p.level) }),
      ship = el('select'),
      kinds = Object.entries(SHIPS).filter(([k]) => k !== 'trader'),
      immortal = button('', 'Nothing can hurt me', () => {
        this.immortal = !this.immortal;
        immortal.ariaPressed = this.immortal;
        this.send('immortal', this.immortal);
      });
    this.immortal &&= this.ship === p; // a new ship starts without it
    this.ship = p;
    immortal.ariaPressed = this.immortal;
    ship.append(...kinds.map(([k, s]) => Object.assign(el('option', '', s.name), { value: k })));
    ship.value = p.kind;
    ship.onchange = () => {
      this.app.choose.reset(); // what it offers belongs to the ship before
      this.send('ship', ship.value);
    };
    return [
      this.part(
        'My ship',
        level,
        button('', 'Raise to this level', () => this.send('level', +level.value)),
        ship,
        this.order('All upgrades', 'stats'),
        this.order('Repair', 'heal'),
        immortal,
      ),
      this.part(
        'Go to',
        this.order('A harbor', 'go', 'harbor'),
        this.order('The middle', 'go', 'middle'),
        this.order('The richest captain', 'go', 'leader'),
      ),
      this.part(
        'The sea',
        this.order('Wake the kraken', 'kraken', 'wake'),
        this.order('Beat the kraken', 'kraken', 'beat'),
        this.order('Drop the pearl', 'pearl'),
        this.order('Treasure around me', 'loot'),
        this.order('Sink the bots around me', 'sweep'),
        this.order('Surge', 'surge'),
        ...(sim.storm
          ? [this.order('Start the match', 'start')]
          : Object.entries({
              clear: 'Clear sky',
              rain: 'Rain',
              thunder: 'Thunderstorm',
              rough: 'Dangerous waters',
            }).map(([k, label]) => this.order(label, 'sky', k))),
      ),
    ];
  }

  /** Real people on this sea. */
  people() {
    const { sim, sea } = this.app,
      list = sim.ships.filter(s => s.isPlayer && s !== sim.player);
    return this.part(
      `People on this sea (${MODES[sea.mode].name}, ${sea.code})`,
      list.length
        ? el(
            'ol',
            '',
            ...list.map((s, i) =>
              el(
                'li',
                '',
                i + 1,
                el('b', '', s.name),
                `Level ${s.level}`,
                this.order('Go there', 'go', s.id),
                this.sure('Send away', () => this.send('ban', s.id)),
              ),
            ),
          )
        : el('p', '', 'Only bots right now.'),
    );
  }

  /** The top 10, with what to do about cheaters and bad names. */
  lists() {
    const box = this.part(
        'Top 10',
        button('', 'Load', () => this.rule({ do: 'list' })),
      ),
      show = ({ list, week }) =>
        box.replaceChildren(
          el('h3', '', 'Top 10, all time'),
          this.scores(list),
          el('h3', '', 'This week'),
          this.scores(week),
        );
    this.show = show;
    return box;
  }
  scores(list) {
    return el(
      'ol',
      '',
      ...list.map((r, i) =>
        el(
          'li',
          '',
          i + 1,
          el('b', '', r.name),
          num(r.gold),
          this.sure('New name', () => this.rule({ do: 'rename', id: r.id })),
          this.sure('Remove', () => this.rule({ do: 'unlist', id: r.id })),
        ),
      ),
    );
  }

  /** Two taps for what cannot be undone. */
  sure(label, what) {
    const b = button('', label, () => {
      if (b.textContent !== 'Sure?') return text(b, 'Sure?');
      text(b, 'Done');
      b.disabled = true;
      what();
    });
    return b;
  }

  async rule(more) {
    try {
      const got = await this.app.profile.ask('owner', { key: this.app.profile.token, ...more });
      if (got.error === 'nobody') return text(this.note, 'That captain has never sailed yet. Play one voyage first.');
      if (got.error) return text(this.note, `That did not work: ${got.error}`);
      if (got.list) this.show(got);
      return got;
    } catch {
      text(this.note, 'The game server cannot be reached.');
    }
  }

  async orders() {
    const got = await this.rule({ do: 'orders' });
    if (!got) return;
    const say = o =>
      `${new Date(o.at).toLocaleString()}: ${o.name || 'erased captain'}, ${num(o.credits)} rubies, ${o.state}`;
    this.note.replaceChildren(
      got.orders.length
        ? el('ol', '', ...got.orders.map(o => el('li', 'order', say(o))))
        : 'Nobody has bought anything yet.',
    );
  }

  async give(coins, credits) {
    const { token } = load('self', {});
    if (!token) return text(this.note, 'This device has no captain of its own yet.');
    const got = await this.rule({ do: 'give', to: token, coins, credits });
    if (got) text(this.note, `Your own captain has ${num(got.coins)} coins and ${num(got.credits)} rubies now.`);
  }
}

export const start = app => $('dev') || new DevPanel(app);
