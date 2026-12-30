// Where this visit comes from. Read once, before anything changes the address.
import { plain, sourceOf } from '../shared/sources.js';

export const FROM = sourceOf({ url: location.href, referrer: document.referrer, agent: navigator.userAgent });

if (plain(location.href) !== location.href) history.replaceState(null, '', plain(location.href));
