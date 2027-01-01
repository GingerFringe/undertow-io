// Playing with friends: make a private sea, or type the code of one.
/* global PORTAL */
import { MODES } from '../../shared/modes.js';
import { dareTo } from '../where.js';
import { $, copy, num, openDialog, show, text } from './dom.js';

export class Crew {
  constructor(app) {
    this.app = app;
    $('crewX').onclick = () => $('crew').close();
    $('crewNew').onclick = () => {
      $('crew').close();
      app.sail(app.title.mode, { secret: true });
    };
    $('crewName').oninput = () => app.profile.setName(($('name').value = $('crewName').value));
    $('crewCode').oninput = e => (e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ''));
    $('crewForm').onsubmit = e => {
      e.preventDefault();
      this.join($('crewCode').value);
    };
  }

  /** With a code, somebody followed a friend's link: joining is all they need to do. */
  open(code = '') {
    text($('crewHead'), code ? 'Your friend is waiting' : 'Play with friends');
    text(
      $('crewText'),
      code
        ? 'Type a name and jump in.'
        : 'Start a private sea, then invite your friends from its menu. They need no account.',
    );
    show('crewNew', !code);
    $('crewName').value = this.app.profile.name;
    text($('crewNew'), `New ${MODES[this.app.title.mode].name.toLowerCase()} sea`);
    text($('crewError'), '');
    $('crewCode').value = code;
    openDialog('crew');
    if (code) $(this.app.profile.name ? 'crewGo' : 'crewName').focus();
  }

  async join(code) {
    if (code.length !== 5) return text($('crewError'), 'A code has five letters.');
    text($('crewError'), 'Looking for that sea…');
    this.app.asked = performance.now();
    try {
      const sea = await this.app.profile.ask('match', { code });
      if (sea.error) return text($('crewError'), 'There is no sea with that code. It closes when everybody has left.');
      $('crew').close();
      this.app.board(sea);
    } catch {
      text($('crewError'), 'The game server cannot be reached. Check your connection and try again.');
    }
  }

  /** Copy or share the way into this sea. */
  async invite(code) {
    const { portal } = this.app;
    if (await portal.invite()) return 'Pick your friends';
    const url = await portal.link(code),
      ask = 'Play Undertow.io with me!';
    return url ? this.share(ask, url, `The code is ${code}`) : `The code is ${code}`;
  }

  /** Dare someone to beat your last voyage. */
  async dare({ id, gold }) {
    // First the link: browsers only allow this right after a tap, so there is no time to ask the server before.
    const done = await this.share(
      `I got ${num(gold)} gold in Undertow.io. Can you beat that?`,
      dareTo(id),
      'Not copied',
    );
    try {
      const made = done && (await this.app.profile.ask('dare', { token: this.app.profile.token }));
      return made?.error ? 'Try again later' : done;
    } catch {
      return 'No connection';
    }
  }

  /** Phones have a window for sharing. Elsewhere the link is copied. Returns what happened, or nothing. */
  async share(words, url, failed) {
    if (!PORTAL && navigator.share && matchMedia('(pointer: coarse)').matches)
      try {
        await navigator.share({ title: 'Undertow.io', text: words, url });
        return 'Shared';
      } catch {
        return '';
      }
    return (await copy(`${words} ${url}`)) ? 'Link copied' : failed;
  }
}
