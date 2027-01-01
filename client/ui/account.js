// Signing in with Google. Nobody has to: it only makes the same captain appear on every device. Google's page opens in
// this tab and comes back here with a note, which the server checks (server/door.js).
/* global HOME, PORTAL */
import { SIGN_IN_COINS, nonceFor } from '../../shared/account.js';
import { SKINS } from '../../shared/skins.js';
import { IN_APP } from '../source.js';
import { $, button, el, num, openDialog, show, text } from './dom.js';

const GOOGLE = 'https://accounts.google.com/o/oauth2/v2/auth',
  GIFT = SKINS.find(s => s.earn === 'signed'),
  // Google only sends people back to addresses it knows, and never opens inside another page.
  HERE = location.origin === new URL(HOME || location.href).origin || location.hostname === 'localhost',
  POSSIBLE = !PORTAL && HERE && window.top === window,
  G =
    '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';

/** What Google sent along, taken out of the address at once: { id_token } or { error }. */
function readNote() {
  const said = new URLSearchParams(location.hash.slice(1));
  if (PORTAL || said.get('state') !== 'google') return null;
  history.replaceState(history.state, '', location.pathname + location.search);
  return { note: said.get('id_token'), error: said.get('error') };
}

export class Account {
  constructor(app) {
    this.app = app;
    this.note = readNote();
    $('accountX').onclick = () => $('account').close();
    $('toAccount').onclick = () => this.open();
  }

  get signed() {
    return !!this.app.profile.me.stats.signed;
  }
  /** Somebody who could sign in, and has not. */
  get offers() {
    const { me } = this.app.profile;
    return POSSIBLE && !IN_APP && !!me.google && !me.dev && !this.signed;
  }
  /** The skin for signing in is no use to anyone who cannot. */
  hides(skin) {
    return skin === GIFT && !this.signed && !this.offers;
  }

  signs() {
    show('toAccount', this.offers);
  }

  open() {
    if (!this.offers) return;
    const { studio, profile } = this.app;
    $('accountGift').replaceChildren(
      el('div', '', el('i', 'coin'), el('b', 'num', num(SIGN_IN_COINS)), el('span', '', 'coins')),
      el('div', '', studio.picture('frigate', { color: profile.color, skin: GIFT.id }), el('span', '', GIFT.name)),
    );
    $('accountGo').replaceChildren(this.google());
    openDialog('account');
  }

  /** Google's button, the way Google wants it to look. */
  google() {
    const b = button('google', 'Sign in with Google', async () => {
      b.disabled = true;
      const url = new URL(GOOGLE),
        { me, token } = this.app.profile;
      url.search = new URLSearchParams({
        client_id: me.google,
        redirect_uri: location.origin + '/',
        response_type: 'id_token',
        scope: 'openid',
        nonce: await nonceFor(token),
        state: 'google',
        prompt: 'select_account',
      });
      location.assign(url);
      setTimeout(() => (b.disabled = false), 4000); // in case they come back with the back button
    });
    b.insertAdjacentHTML('afterbegin', G);
    return b;
  }

  /** Back from Google. */
  async arrive() {
    const { note } = this;
    this.note = null;
    if (!note?.note) return; // nothing, or they changed their mind
    const { app } = this,
      close = () => $('notice').close(),
      problem = words =>
        app.notice('You are not signed in', words, [
          ['Try again', () => (close(), this.open())],
          ['Later', close],
        ]);
    let me;
    try {
      me = await app.profile.signIn(note.note);
    } catch {
      return problem('The game server could not be reached. Nothing is lost.');
    }
    if (me.error)
      return problem(me.error === 'slow' ? 'Too many tries. Wait a few minutes.' : 'Google did not confirm it.');
    $('name').value = app.profile.name;
    app.title.cast();
    app.sound.play('bank');
    if (me.how === 'first')
      return app.notice(
        'You are signed in',
        `${num(SIGN_IN_COINS)} coins and the ${GIFT.name} skin are yours. Sign in on any other device, and this captain is there too.`,
        [
          ['See the skin', () => (close(), app.yard.open(GIFT.id))],
          ['Close', close],
        ],
      );
    app.notice(
      `Welcome back, ${app.profile.captain}`,
      me.how === 'joined'
        ? 'What you earned on this device has been added to your captain.'
        : 'Your coins, skins and scores are all here.',
      [['All right', close]],
    );
  }

  /** For the settings. Returns rows, or nothing when there is no way to sign in here. */
  settings() {
    const { app } = this,
      note = el('p', 'dim');
    if (this.signed && !PORTAL) {
      text(note, 'Your coins and skins are on every device where you sign in.');
      const out = button('alt', 'Sign out', async () => {
        out.disabled = true;
        try {
          if (await app.profile.signOut()) return location.reload();
        } catch {
          text(note, 'The game server cannot be reached. Try again in a moment.');
        }
        out.disabled = false;
      });
      return [el('div', 'line', el('span', '', 'Signed in with Google'), app.sea ? null : out), note];
    }
    if (this.offers) {
      text(note, `Your captain on every device, ${num(SIGN_IN_COINS)} coins and the ${GIFT.name} skin.`);
      return app.sea ? null : [this.google(), note];
    }
    if (!IN_APP || !POSSIBLE || !app.profile.me.google) return null;
    text(note, 'To sign in with Google, open undertowio.com in Safari or Chrome. It does not work inside other apps.');
    return [note];
  }
}
