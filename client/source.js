// Where this visit comes from. Read once, before anything changes the address.
import { plain, sourceOf } from '../shared/sources.js';
import { save } from './store.js';

export const FROM = sourceOf({ url: location.href, referrer: document.referrer, agent: navigator.userAgent });

/** Inside TikTok, Instagram and other apps with a browser of their own. Google does not let anyone sign in there. */
export const IN_APP =
  /musical_ly|bytedance|tiktok|trill_|instagram|FBA[NV]|FB_IAB|snapchat|pinterest|; wv\)/i.test(navigator.userAgent) ||
  (/iPhone|iPad|iPod/.test(navigator.userAgent) && !/Safari\//.test(navigator.userAgent));

/** Somebody followed a friend's challenge. It is kept until they set sail. */
export const DARE = /^\/beat\/([A-Z]{6})$/.exec(location.pathname)?.[1];
if (DARE) {
  save('dare', DARE);
  history.replaceState(null, '', '/' + location.search);
}

if (plain(location.href) !== location.href) history.replaceState(null, '', plain(location.href));
