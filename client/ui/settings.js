// The settings page.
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
    ['Left thumb', 'Steer. Pull down to brake'],
    ['Fire', 'Hold to fire'],
    ['Auto', 'Keep firing by itself'],
    ['Boost', 'Sail faster while you have wind'],
    ['Drag on the right', 'Look around'],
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
      this.group('Sound', this.slider('Effects', 'volume'), this.slider('Music', 'music')),
      this.group(
        'Picture',
        this.choice('Sharpness', 'quality', { auto: 'Auto', low: 'Low', medium: 'Medium', high: 'High' }),
        this.toggle('Camera shake', 'shake'),
        this.toggle('Show frame rate and ping', 'meter'),
        document.fullscreenEnabled &&
          this.line(
            'Full screen',
            button('alt', document.fullscreenElement ? 'Leave' : 'Enter', () => this.fullscreen()),
          ),
      ),
      this.group('Play', this.toggle('Tips for new captains', 'tips'), this.toggle('Start with auto fire on', 'auto')),
      this.group(
        'Controls',
        el(
          'dl',
          'keys',
          ...(app.input.touch ? THUMBS : KEYS).flatMap(([k, what]) => [el('dt', '', k), el('dd', '', what)]),
        ),
      ),
      code,
      this.group(
        'About',
        el('p', 'dim', 'Made with three.js. Lettering: Lilita One and Rubik. Name filter: obscenity. '),
        Object.assign(el('a', '', 'Licenses'), { href: 'licenses.txt', target: '_blank', rel: 'noopener' }),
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

  /** The private code that carries coins and skins to another device. */
  captain() {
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
    );
  }
}
