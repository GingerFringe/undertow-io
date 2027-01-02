// Runs from inside the page itself, before anything is on screen. Who follows a link from an ad, a video or a list of games
// for the first time goes straight to sea (client/start.js), so they should not see the home page flash by first.
import { byLink, sourceOf } from '../shared/sources.js';
import { load } from './store.js';

const { href, hash, pathname } = location,
  isNew = !load('token', '') || load('new', false), // new: they came this way before, but never took the wheel
  from = sourceOf({ url: href, referrer: document.referrer, agent: navigator.userAgent });
if (isNew && !hash && pathname === '/' && byLink(from)) document.body.classList.add('straight', 'maiden'); // the picture of their boat stays until the real one is there
