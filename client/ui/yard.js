// The shipyard: skins, trails and sinking effects, on your ship, live on the water behind the menu.
import { PRIZES, prizeOf } from '../../shared/contest.js';
import { EXTRAS } from '../../shared/extras.js';
import { ITEM, SKINS, ownsSkin } from '../../shared/skins.js';
import { charm } from './charms.js';
import { $, button, el, num, show, text } from './dom.js';
import { priceTag } from './shop.js';

const MODELS = ['frigate', 'manowar', 'brig', 'ghost', 'galleon', 'tempest', 'leviathan', 'rowboat'],
  slotOf = id => ITEM[id].slot || 'skin',
  SHELVES = { skin: SKINS, trail: EXTRAS.filter(x => x.slot === 'trail'), boom: EXTRAS.filter(x => x.slot === 'boom') };

export class Yard {
  constructor(app) {
    this.app = app;
    this.model = 0;
    this.trying = '';
    this.tabs = [...$('shelves').children];
    for (const tab of this.tabs) tab.onclick = () => this.turnTo(tab.value);
    $('yardX').onclick = () => this.close();
    $('skinGo').onclick = () => this.take();
    $('skinShip').onclick = () => {
      this.model = (this.model + 1) % MODELS.length;
      this.cast();
    };
  }

  /** What the captain wears in that place. The first one on each shelf is what everybody has. */
  worn(slot) {
    return this.app.profile.me[slot] || SHELVES[slot][0].id;
  }

  /** id: one to try on right away. */
  open(id = this.worn('skin')) {
    this.trying = id;
    this.isOpen = true;
    show('title', false);
    show('yard', true);
    this.app.view.stage.wantClose = 1;
    this.draw();
    this.app.title.place();
    $('yardX').focus({ preventScroll: true });
  }

  close() {
    this.isOpen = false;
    show('yard', false);
    const { stage } = this.app.view;
    stage.rehearse(false);
    stage.wantAstern = 0;
    this.app.title.open();
  }

  turnTo(slot) {
    this.trying = this.worn(slot);
    this.draw();
  }

  draw() {
    const { profile, shop, account } = this.app,
      slot = slotOf(this.trying),
      onSale = SHELVES[slot].filter(s => (!s.cost || shop.isOpen || ownsSkin(profile.me, s.id)) && !account.hides(s));
    shop.signs();
    for (const tab of this.tabs) tab.ariaSelected = String(tab.value === slot);
    $('skins').ariaLabel = this.tabs.find(tab => tab.value === slot).textContent;
    $('skins').replaceChildren(
      ...onSale.map(s => {
        const b = button('skin', this.picture(s), () => this.look(s.id));
        b.role = 'option';
        b.dataset.id = s.id;
        b.append(el('b', '', s.name), el('span'));
        return b;
      }),
    );
    this.look(this.trying);
    $('skins').scrollTop = 0;
    $('skins').querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' });
  }

  picture({ id, slot }) {
    return slot ? charm(id) : this.app.studio.picture('frigate', { color: this.app.profile.color, skin: id });
  }

  /** Show one on the water. */
  look(id) {
    this.trying = id;
    this.cast();
    const { stage } = this.app.view;
    stage.rehearse(slotOf(id) === 'boom');
    stage.wantAstern = +(slotOf(id) === 'trail');
    this.label();
  }

  cast() {
    this.app.view.stage.cast(MODELS[this.model], { ...this.app.look, [slotOf(this.trying)]: this.trying });
  }

  label(problem) {
    const { me } = this.app.profile,
      s = ITEM[this.trying],
      now = this.worn(slotOf(s.id)),
      own = ownsSkin(me, s.id),
      worn = now === s.id,
      money = s.cost ? me.credits || 0 : me.coins,
      short = !own && (s.cost || s.price) > money,
      go = $('skinGo');
    text($('yardCoins'), num(me.coins));
    for (const b of $('skins').children) {
      const q = ITEM[b.dataset.id],
        has = ownsSkin(me, q.id);
      b.ariaSelected = q === s;
      b.className = `skin${now === q.id ? ' worn' : has ? ' own' : ''}`;
      const state =
        now === q.id
          ? q.slot
            ? 'In use'
            : 'Wearing'
          : has
            ? 'Yours'
            : q.earn === 'contest'
              ? 'Win it'
              : q.earn
                ? 'Earn it'
                : num(q.price);
      b.lastChild.replaceChildren(
        ...(has || q.earn ? [state] : q.cost ? priceTag(q.cost).childNodes : [el('i', 'coin'), state]),
      );
    }
    text($('skinName'), s.name);
    const signIn = s.earn === 'signed' && !own,
      count = own || signIn ? '' : s.need ? ` You have ${num(me.stats[s.earn] || 0)} of ${s.need}.` : this.whenToWin(s);
    text($('skinTip'), problem || s.tip + count);
    go.disabled = worn || (!own && !signIn && (!!s.earn || (short && !s.cost)));
    text(go, this.offer(s, { worn, own, signIn, short, money }));
  }

  /** For the prizes of the weekly contest. */
  whenToWin(s) {
    if (s.earn !== 'contest') return '';
    const weeks = PRIZES.findIndex((_, i) => prizeOf(this.app.contest.week + i) === s),
      when = ['this week', 'next week'][weeks] || `in ${weeks} weeks`;
    return ` The prize of the weekly contest ${when}.`;
  }

  /** What the big button says. */
  offer(s, { worn, own, signIn, short, money }) {
    if (worn) return s.slot ? 'In use' : 'Wearing';
    if (own) return s.slot ? 'Use it' : 'Wear it';
    if (signIn) return 'Sign in';
    if (s.earn) return 'Locked';
    if (!short) return `Buy for ${num(s.cost || s.price)}${s.cost ? ' rubies' : ''}`;
    return s.cost ? 'Get rubies' : `${num(s.price - money)} coins short`;
  }

  async take() {
    const { app, trying } = this,
      { me } = app.profile,
      buying = !ownsSkin(me, trying),
      { cost } = ITEM[trying];
    if (buying && ITEM[trying].earn === 'signed') return app.account.open();
    if (buying && cost > (me.credits || 0)) return app.shop.open();
    $('skinGo').disabled = true;
    let problem;
    try {
      problem = (await app.profile.wear(trying, buying)) && 'That did not work. Try again in a moment.';
    } catch {
      problem = 'The harbor cannot be reached right now. Try again in a moment.';
    }
    if (!problem) app.sound.play(buying ? 'bank' : 'dock');
    app.shop.signs();
    this.label(problem);
  }
}
