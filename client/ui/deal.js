// Buying your ship back from the sea: a high price, and little time to think.
import { $, css, num, openDialog, show, text } from './dom.js';
import { reason } from './results.js';

export class Deal {
  constructor(app) {
    this.app = app;
    $('deal').addEventListener('cancel', e => e.preventDefault());
    $('dealPay').onclick = () => this.answer(true);
    $('dealNo').onclick = () => this.answer(false);
    $('dealAd').onclick = () => this.watchAd();
  }

  get isOpen() {
    return $('deal').open;
  }

  /** d: { price, gold, seconds, how, by, ad }. Practice has no time limit, and only the server offers an ad. */
  open(d) {
    const { ads } = this.app;
    this.d = d;
    text($('dealHead'), reason(d));
    text($('dealText'), `You carry ${num(d.gold)} gold. Sail on with your ship, level and upgrades?`);
    text($('dealPay').lastChild, `${num(d.price)} gold`);
    show('dealPay', d.price > 0);
    show('dealAd', d.ad && ads.ready);
    show('dealLeft', !!d.seconds);
    $('dealPay').disabled = $('dealNo').disabled = $('dealAd').disabled = false;
    openDialog('deal');
    $('dealNo').focus({ preventScroll: true });
  }

  close() {
    $('deal').close();
  }

  answer(yes) {
    $('dealPay').disabled = $('dealNo').disabled = true; // one answer is enough
    this.app.sea.raise(yes);
  }

  async watchAd() {
    const { ads, sea } = this.app;
    $('dealAd').disabled = true;
    sea.say('ad'); // the clock waits for it
    const seen = await ads.reward();
    if (seen) sea.say('ad raise');
    else $('dealAd').hidden = true;
  }

  /** left: seconds until the sea takes the ship. */
  frame(left) {
    if (this.d.seconds) css($('dealLeft').firstChild, 'transform', `scaleX(${Math.max(0, left / this.d.seconds)})`);
  }
}
