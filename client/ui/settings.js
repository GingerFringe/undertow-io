// The settings page.
/* global PORTAL */
import { LINKS } from '../where.js';
import { $, button, copy, el, openDialog, text } from './dom.js';

const KEYS = [
    ['Mouse, or A and D', 'Steer'],
    ['Click or Space', 'Fire'],
    ['F', 'Auto fire on or off'],
    ['Shift or W', 'Boost'],
    ['S', 'Brake'],
    ['E', "Your ship's ability"],
    ['1 to 8', 'Spend upgrade points'],
    ['C', 'Pick a new ship'],
    ['T', 'Say something'],
    ['Right drag', 'Look around'],
    ['Esc', 'Menu'],
  ],
  THUMBS = [
    ['Thumb', 'Drag to steer. Pull straight down to brake'],
    ['Boost', 'Hold to sail faster while you have wind'],
    ['Auto', 'Tap to fire by itself, or by hand'],
    ['Other side', 'Drag to look around'],
    ['Map', 'Tap to see it bigger'],
  ];

export class Settings {
  constructor(app) {
    this.app = app;
    $('settingsX').onclick = () => $('settings').close();
  }

  open() {
    this.draw();
    openDialog('settings');
  }

  draw() {
    const { app } = this,
      code = this.captain();
    $('settingsBody').replaceChildren(
      app.input.touch
        ? this.group(
            'Touch controls',
            this.slider('Steering sensitivity', 'steering'),
            this.slider('Look sensitivity', 'looking'),
            this.choice('Steering stick', 'stick', { follow: 'Under my thumb', fixed: 'Stays put' }),
            this.choice('Button size', 'buttons', { small: 'Small', medium: 'Medium', large: 'Large' }),
            this.toggle('Swap sides: steer with the right thumb', 'left'),
          )
        : this.group(
            'Mouse',
            this.slider('Steering sensitivity', 'steering'),
            this.slider('Look sensitivity', 'looking'),
          ),
      this.group('Sound', this.slider('Effects', 'volume'), this.slider('Music', 'music')),
      this.group(
        'Picture',
        this.choice('Sharpness', 'quality', { auto: 'Auto', low: 'Low', medium: 'Medium', high: 'High' }),
        this.toggle('Camera shake', 'shake'),
        this.toggle('Show frame rate and ping', 'meter'),
        !PORTAL && // game sites have their own button
          document.fullscreenEnabled &&
          this.line(
            'Full screen',
            button('alt', document.fullscreenElement ? 'Leave' : 'Enter', () => this.fullscreen()),
          ),
      ),
      this.group(
        'Play',
        this.toggle('Fire by itself', 'autofire'),
        this.toggle('Spend upgrade points for me', 'spend'),
        this.toggle('Tips for new captains', 'tips'),
        app.home.offers &&
          this.line(
            'On your home screen',
            button('alt', 'Add', () => app.home.go()),
          ),
      ),
      this.group(
        app.input.touch ? 'How to sail' : 'Keys',
        el(
          'dl',
          'keys',
          ...(app.input.touch ? THUMBS : KEYS).flatMap(([k, what]) => [el('dt', '', k), el('dd', '', what)]),
        ),
      ),
      this.account(),
      code,
      this.group(
        'About',
        el(
          'p',
          'dim',
          'Made with three.js. Lettering: Lilita One and Rubik. Name filter: with the word lists of LDNOOBW. ',
        ),
        LINKS
          ? Object.assign(el('a', '', 'Licenses'), { href: 'licenses.txt', target: '_blank', rel: 'noopener' })
          : 'The game server keeps your captain name, coins, skins and scores, but nothing about who you are.',
      ),
    );
  }

  group(title, ...rows) {
    return el('section', '', el('h3', '', title), ...rows.filter(Boolean));
  }
  line(label, control) {
    return el('label', 'line', el('span', '', label), control);
  }

  slider(label, key) {
    const input = Object.assign(el('input'), { type: 'range', min: 0, max: 100, value: this.app.options[key] });
    input.oninput = () => this.app.set(key, +input.value);
    return this.line(label, input);
  }
  toggle(label, key) {
    const input = Object.assign(el('input', 'switch'), { type: 'checkbox', checked: this.app.options[key] });
    input.onchange = () => this.app.set(key, input.checked);
    return this.line(label, input);
  }
  choice(label, key, names) {
    const box = el('span', 'choice'),
      mark = () => [...box.children].forEach(b => (b.ariaPressed = b.dataset.v === this.app.options[key]));
    for (const v in names) {
      const b = button('', names[v], () => {
        this.app.set(key, v);
        mark();
      });
      b.dataset.v = v;
      box.append(b);
    }
    mark();
    return el('div', 'line', el('span', '', label), box);
  }

  async fullscreen() {
    try {
      await (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());
    } catch {
      // Some browsers only allow it in certain moments.
    }
    this.draw();
  }

  /** Two taps, so nobody loses their skins by accident. */
  eraser(note) {
    const b = button('alt', 'Erase my captain', async () => {
      if (!b.sure) {
        b.sure = true;
        text(b, 'Yes, erase everything');
        return text(
          note,
          `This deletes your coins, skins${this.app.profile.me.credits ? ', rubies' : ''} and scores for good. Nobody can bring them back.`,
        );
      }
      b.disabled = true;
      try {
        if (await this.app.profile.forget()) location.reload();
      } catch {
        b.disabled = false;
        text(note, 'The game server cannot be reached. Try again in a moment.');
      }
    });
    return b;
  }

  /** Signing in with Google, or out again. */
  account() {
    const rows = this.app.account.settings();
    return rows ? this.group('Your account', ...rows) : '';
  }

  /** The private code that carries coins and skins to another device. */
  captain() {
    if (PORTAL === 'kongregate') {
      // They allow no accounts but their own, and this code works like one.
      const say = el('p', 'dim', 'Your coins and skins stay on this device.');
      return this.group('Your captain', say, this.app.sea ? null : this.eraser(say));
    }
    const { profile, title } = this.app,
      shown = el('output', 'secret', '••••• ••••• ••••• •••••'),
      note = el(
        'p',
        'dim',
        'Your coins and skins belong to this code. Use it to sail on from another device. Never show it to anyone.',
      ),
      typed = Object.assign(el('input'), {
        placeholder: 'Code from another device',
        maxLength: 30,
        autocomplete: 'off',
      }),
      form = el('form', 'line', typed, Object.assign(button('alt', 'Use it'), { type: 'submit' }));
    form.onsubmit = async e => {
      e.preventDefault();
      text(note, 'Looking for that captain…');
      try {
        const found = await profile.become(typed.value);
        text(note, found ? `Welcome back, ${profile.captain}.` : 'No captain has that code. Check it and try again.');
        if (found) {
          $('name').value = profile.name;
          title.cast();
          title.news();
          typed.value = '';
        }
      } catch {
        text(note, 'The game server cannot be reached. Try again in a moment.');
      }
    };
    const copyIt = button('alt', 'Copy', async () => {
      copyIt.textContent = (await copy(profile.code)) ? 'Copied' : 'Select it above';
      if (copyIt.textContent !== 'Copied') text(shown, profile.code);
    });
    return this.group(
      'Move to another device',
      el(
        'div',
        'line',
        shown,
        el(
          'span',
          'row',
          button('alt', 'Show', () => text(shown, profile.code)),
          copyIt,
        ),
      ),
      ...(this.app.sea ? [] : [form]), // not in the middle of a voyage
      note,
      el(
        'div',
        'line',
        PORTAL ? null : Object.assign(el('a', '', 'How to play'), { href: 'how-to-play', target: '_blank' }),
        LINKS ? Object.assign(el('a', '', 'Privacy'), { href: 'privacy.html', target: '_blank' }) : null,
        this.app.sea ? null : this.eraser(note),
      ),
    );
  }
}
