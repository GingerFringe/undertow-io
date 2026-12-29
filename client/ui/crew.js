// Playing with friends: make a private sea, or type the code of one.
import { MODES } from '../../shared/modes.js';
import { STRICT } from '../where.js';
import { $, copy, openDialog, show, text } from './dom.js';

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
      words = `Play Undertow.io with me! ${url || `Press "Play with friends" and type ${code}.`}`;
    if (url && !STRICT && navigator.share && matchMedia('(pointer: coarse)').matches)
      try {
        await navigator.share({ title: 'Undertow.io', text: 'Play Undertow.io with me!', url });
        return 'Shared';
      } catch {
        return '';
      }
    return url && (await copy(words)) ? 'Link copied' : `The code is ${code}`;
  }
}
