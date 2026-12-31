// The shop: rubies for real money, paid on Stripe's own page. Nobody sees it until the server says it is open.
/* global PORTAL */
import { NO_ADS, PACKS, dollars, inDollars } from '../../shared/shop.js';
import { SKINS, ownsSkin } from '../../shared/skins.js';
import { load, save } from '../store.js';
import { $, button, el, num, openDialog, show, text } from './dom.js';

const LOOK_FOR = 40e3; // how long to watch for rubies after paying

export class Shop {
  constructor(app) {
    this.app = app;
    $('shopX').onclick = () => $('shop').close();
    $('toShop').onclick = $('yardShop').onclick = () => this.open();
    const here = new URL(location.href),
      back = here.searchParams.get('paid');
    if (!back) return;
    here.searchParams.delete('paid');
    history.replaceState(null, '', here);
    if (back === 'yes') this.arrive();
  }

  /** Game sites do not allow shops inside their games. */
  get isOpen() {
    return !PORTAL && !!this.app.profile.me.shop;
  }

  /** The buttons that lead here, and the purse in the shipyard. */
  signs() {
    show('toShop', this.isOpen);
    show('yardShop', this.isOpen);
    text($('yardRubies'), num(this.app.profile.me.credits || 0));
  }

  open(note = '') {
    if (!this.isOpen) return;
    this.draw();
    text($('shopNote'), note);
    openDialog('shop');
  }

  draw() {
    const { app } = this,
      { me } = app.profile,
      dear = SKINS.filter(s => s.cost);
    this.signs();
    text($('shopRubies'), num(me.credits || 0));
    $('packs').replaceChildren(
      ...PACKS.map((p, i) => {
        const b = button('', '', () => this.buy(p, b));
        b.append(
          el('span', 'heap', ...Array.from({ length: [1, 3, 5][i] }, () => el('i', 'ruby'))),
          el('b', '', num(p.credits)),
          el('small', '', p.extra || p.name),
          el('span', 'price', dollars(p.cents)),
        );
        b.ariaLabel = `${num(p.credits)} rubies for ${dollars(p.cents)}`;
        return b;
      }),
    );
    $('dear').replaceChildren(
      ...dear.map(s => {
        const b = button('skin', app.studio.picture('frigate', { color: app.profile.color, skin: s.id }), () => {
          $('shop').close();
          app.yard.open(s.id);
        });
        b.append(el('b', '', s.name), ownsSkin(me, s.id) ? el('span', '', 'Yours') : priceTag(s.cost));
        return b;
      }),
      ...(NO_ADS.ready ? [this.quiet(me)] : []),
    );
  }

  quiet(me) {
    const b = button('skin', el('b', 'big', 'No ads'), async () => {
      b.disabled = true;
      const problem = await app.profile.quiet().catch(() => 'busy');
      this.draw();
      text(
        $('shopNote'),
        problem === 'coins' ? 'You need more rubies for that.' : problem ? 'Try again in a moment.' : '',
      );
    });
    const { app } = this;
    b.append(
      el('small', '', 'Ads never start by themselves again'),
      me.noads ? el('span', '', 'Yours') : priceTag(NO_ADS.cost),
    );
    b.disabled = me.noads;
    return b;
  }

  async buy(pack, b) {
    const { profile } = this.app;
    b.disabled = true;
    text($('shopNote'), 'Opening the payment page…');
    try {
      const got = await profile.ask('pay', { token: profile.token, pack: pack.id });
      if (got.url) {
        save('purse', profile.me.credits || 0);
        location.href = got.url;
        return;
      }
      if (!got.me) throw new Error(got.error);
      profile.me = got.me; // the owner, before the shop opens
      this.draw();
      text($('shopNote'), 'Free for you, because you are the owner. Nothing was paid.');
    } catch (err) {
      text(
        $('shopNote'),
        err.message === 'slow'
          ? 'Too many tries. Wait a few minutes.'
          : 'The payment page cannot be opened right now. Nothing was paid.',
      );
    }
    b.disabled = false;
  }

  /** Back from paying. Stripe tells the server, mostly within a second or two. */
  async arrive() {
    const { profile } = this.app,
      had = load('purse', 0),
      end = Date.now() + LOOK_FOR;
    do {
      await new Promise(done => setTimeout(done, 1500));
      await profile.refresh();
      if ((profile.me.credits || 0) <= had) continue;
      this.app.sound.play('bank');
      return this.open(`Thank you! ${num(profile.me.credits - had)} rubies are in your purse.`);
    } while (Date.now() < end);
    this.open('Your payment is still on its way. The rubies will show up here by themselves, even if you leave.');
  }
}

/** Rubies, and what that is in money. */
export const priceTag = cost => el('span', 'cost', el('i', 'ruby'), num(cost), el('small', '', `≈ ${inDollars(cost)}`));
