// Where this visit comes from. Read once, before anything changes the address.
import { plain, sourceOf } from '../shared/sources.js';
import { save } from './store.js';

export const FROM = sourceOf({ url: location.href, referrer: document.referrer, agent: navigator.userAgent });

/** Somebody followed a friend's challenge. It is kept until they set sail. */
export const DARE = /^\/beat\/([A-Z]{6})$/.exec(location.pathname)?.[1];
if (DARE) {
  save('dare', DARE);
  history.replaceState(null, '', '/' + location.search);
}

if (plain(location.href) !== location.href) history.replaceState(null, '', plain(location.href));
