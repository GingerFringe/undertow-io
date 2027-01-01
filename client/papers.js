// The sails and the game modes to pick on the title page. tools/build.js writes them into the page, so they are there
// before any code runs.
import { MODES } from '../shared/modes.js';
import { COLORS, COLOR_NAMES } from '../shared/rules.js';

const SIGN = {
  ffa: '<path d="M4 27h24l-4 6H8z"/><path d="M15 5h2v20h-2z"/><path d="M18 7c6 3 8 9 8 16h-8zM14 10c-5 3-7 8-7 13h7z"/>',
  teams:
    '<path class="r" d="M5 5h3v28H5z"/><path class="r" d="M8 6h10l-4 6 4 6H8z"/><path class="b" d="M24 9h3v24h-3z"/><path class="b" d="M24 10H15l3 5-3 6h9z"/>',
  royale:
    '<path fill-rule="evenodd" d="M16 3a15 15 0 1 0 0 30 15 15 0 0 0 0-30m0 4a11 11 0 1 1 0 22 11 11 0 0 1 0-22"/><path d="M18 9l-7 10h4l-1 8 7-11h-4z"/>',
};

const modes = Object.values(MODES);

/** What goes into the elements with these ids. The first mode is the one to begin with. */
export const PAPERS = {
  flags: COLORS.map(
    (color, i) =>
      `<button type="button" data-color="${color}" aria-label="${COLOR_NAMES[i]} sails"><i style="background: ${color}"></i></button>`,
  ).join(''),
  modes: modes
    .map(
      (m, i) =>
        `<button type="button" role="radio" aria-checked="${!i}" data-mode="${m.id}" data-tip="${m.tip}"><svg viewBox="0 0 32 36" aria-hidden="true">${SIGN[m.id]}</svg><span>${m.name}</span></button>`,
    )
    .join(''),
  modeTip: modes[0].tip,
};
