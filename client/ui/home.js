// "Put it on your home screen", for phones. Nothing gets installed from a store: it is the same page with its own icon.
/* global PORTAL */
import { IN_APP } from '../source.js';
import { load, save } from '../store.js';
import { button, el } from './dom.js';

const PHONE = !PORTAL && window.top === window && matchMedia('(pointer: coarse)').matches,
  // On an iPhone people have to do it themselves. Only browsers that can do it know this word.
  BY_HAND = PHONE && !IN_APP && navigator.standalone === false;

export class Home {
  /** early: its "install" is the browser's own question, once the browser offers one. See start.js. */
  constructor(app, early) {
    this.app = app;
    this.early = early;
  }

  get offers() {
    return BY_HAND || (PHONE && !!this.early.install);
  }

  /** For the end of a voyage, until somebody tried it. */
  row() {
    if (!this.offers || load('home', false)) return '';
    return el(
      'p',
      'keep',
      'Back tomorrow?',
      button('', 'Put it on your home screen', () => this.go()),
    );
  }

  async go() {
    save('home', true);
    const ask = this.early.install;
    if (ask) {
      this.early.install = null; // it can only be asked once
      return ask.prompt();
    }
    const close = () => document.getElementById('notice').close();
    this.app.notice(
      'On your home screen',
      `Tap the Share button of your browser, then "Add to Home Screen". The icon opens a new captain. ${
        this.app.account.signed || this.app.account.offers
          ? 'Sign in on both, and your coins come along.'
          : 'Your private code in Settings brings your coins along.'
      }`,
      [['All right', close]],
    );
  }
}
