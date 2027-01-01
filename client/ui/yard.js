// The shipyard: skins, on your ship, live on the water behind the menu.
import { SKIN, SKINS, ownsSkin } from '../../shared/skins.js';
import { $, button, el, num, show, text } from './dom.js';
import { priceTag } from './shop.js';

const MODELS = ['frigate', 'manowar', 'brig', 'ghost', 'galleon', 'tempest', 'leviathan', 'rowboat'];

export class Yard {
  constructor(app) {
    this.app = app;
    this.model = 0;
    this.trying = '';
    $('yardX').onclick = () => this.close();
    $('skinGo').onclick = () => this.take();
    $('skinShip').onclick = () => {
      this.model = (this.model + 1) % MODELS.length;
      this.cast();
    };
  }

  /** skin: one to try on right away. */
  open(skin = this.app.profile.me.skin) {
    this.trying = skin;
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
    this.app.title.open();
  }

  draw() {
    const { studio, profile, shop, account } = this.app,
      onSale = SKINS.filter(s => (!s.cost || shop.isOpen || ownsSkin(profile.me, s.id)) && !account.hides(s));
    shop.signs();
    $('skins').replaceChildren(
      ...onSale.map(s => {
        const b = button('skin', studio.picture('frigate', { color: profile.color, skin: s.id }), () =>
          this.look(s.id),
        );
        b.role = 'option';
        b.dataset.id = s.id;
        b.append(el('b', '', s.name), el('span'));
        return b;
      }),
    );
    this.look(this.trying);
    $('skins').querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' });
  }

  /** Show a skin on the water. */
  look(id) {
    this.trying = id;
    this.cast();
    this.label();
  }

  cast() {
    this.app.view.stage.cast(MODELS[this.model], { color: this.app.profile.color, skin: this.trying });
  }

  label(problem) {
    const { me } = this.app.profile,
      s = SKIN[this.trying],
      own = ownsSkin(me, s.id),
      worn = me.skin === s.id,
      money = s.cost ? me.credits || 0 : me.coins,
      short = !own && (s.cost || s.price) > money,
      go = $('skinGo');
    text($('yardCoins'), num(me.coins));
    for (const b of $('skins').children) {
      const q = SKIN[b.dataset.id],
        has = ownsSkin(me, q.id);
      b.ariaSelected = q === s;
      b.className = `skin${me.skin === q.id ? ' worn' : has ? ' own' : ''}`;
      const state = me.skin === q.id ? 'Wearing' : has ? 'Yours' : q.earn ? 'Earn it' : num(q.price);
      b.lastChild.replaceChildren(
        ...(has || q.earn ? [state] : q.cost ? priceTag(q.cost).childNodes : [el('i', 'coin'), state]),
      );
    }
    text($('skinName'), s.name);
    const signIn = s.earn === 'signed' && !own,
      count = s.earn && !own && !signIn ? ` You have ${num(me.stats[s.earn] || 0)} of ${s.need}.` : '';
    text($('skinTip'), problem || s.tip + count);
    go.disabled = worn || (!own && !signIn && (!!s.earn || (short && !s.cost)));
    text(
      go,
      worn
        ? 'Wearing'
        : own
          ? 'Wear it'
          : signIn
            ? 'Sign in'
            : s.earn
              ? 'Locked'
              : short
                ? s.cost
                  ? 'Get rubies'
                  : `${num(s.price - me.coins)} coins short`
                : `Buy for ${num(s.cost || s.price)}${s.cost ? ' rubies' : ''}`,
    );
  }

  async take() {
    const { app, trying } = this,
      { me } = app.profile,
      buying = !ownsSkin(me, trying),
      { cost } = SKIN[trying];
    if (buying && SKIN[trying].earn === 'signed') return app.account.open();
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
