// A few things a captain can shout. Only these, so nobody can be rude.
import { EMOTES } from '../../shared/protocol.js';
import { $, button, el, show } from './dom.js';

export class Speech {
  constructor(app) {
    this.app = app;
    $('speak').append(
      ...EMOTES.map((words, i) => {
        const b = button('', el('kbd', '', i + 1), () => this.say(i));
        b.append(words);
        return b;
      }),
    );
  }

  get isOpen() {
    return !$('speak').hidden;
  }
  toggle(on = !this.isOpen) {
    show('speak', on && this.app.steering);
  }

  say(n) {
    this.toggle(false);
    if (n < EMOTES.length) this.app.sea.emote(n);
  }
}
