// The game moved from its first address to its own. A browser keeps separate memories for each address, so the old one
// hands over what it knows on the way: the captain with coins and skins, the name, the settings.
/* global HOME, PORTAL */
import { DARE, FROM } from './source.js';
import { load, save } from './store.js';
import { SERVER } from './where.js';

const FIRST = 'undertow-io.undertowgame.workers.dev',
  KEEP = ['token', 'name', 'color', 'mode', 'options', 'seen'];

/** Some routers and school networks block addresses that are still new. Then the old one simply keeps working. */
const reachable = () =>
  fetch(HOME + 'whirl.svg', { mode: 'no-cors', cache: 'no-store', signal: AbortSignal.timeout(5000) }).then(
    () => true,
    () => false,
  );

/** At an old address: go to the real one and take everything along. Returns whether we are leaving. */
export async function moveOut() {
  const home = HOME && new URL(HOME).host;
  if (PORTAL || !home || home === location.host || ![FIRST, 'www.' + home].includes(location.host)) return false;
  if (!(await reachable())) return false;
  const things = load('token', '') ? Object.fromEntries(KEEP.map(k => [k, load(k, null)])) : null,
    sea = /^#([A-Za-z]{5})$/.exec(location.hash)?.[1] || '',
    note = sea + (things ? '/' + encodeURIComponent(JSON.stringify(things)) : '');
  // Our pages normally do not say where you come from. Here the new address has to know.
  document.head.append(Object.assign(document.createElement('meta'), { name: 'referrer', content: 'origin' }));
  const url = new URL(DARE ? `beat/${DARE}` : '.', HOME);
  url.search = location.search;
  if (FROM !== 'typed') url.searchParams.set('from', FROM);
  url.hash = note;
  location.replace(url);
  return true;
}

/** At the real address: unpack what an old one sent along. */
export async function moveIn() {
  const [, sea, raw] = /^#([A-Za-z]{5})?\/(.+)$/.exec(location.hash) || [];
  if (!raw) return;
  history.replaceState(null, '', location.pathname + location.search + (sea ? '#' + sea : ''));
  // Only an old address may do this. Otherwise any link could swap your captain for someone else's.
  if (![FIRST, 'www.' + location.host].some(h => document.referrer === `https://${h}/`)) return;
  try {
    const things = JSON.parse(decodeURIComponent(raw)),
      here = load('token', '');
    if (load('moved', '') === things.token) return;
    if (here && here !== things.token && (await fame(here)) >= (await fame(things.token))) return;
    for (const k of KEEP) if (things[k] !== null && things[k] !== undefined) save(k, things[k]);
    save('moved', things.token); // once is enough: from now on this address knows better
  } catch (err) {
    console.warn('Could not bring the captain along:', err);
  }
}

/** How far a captain has come, to keep the better one if there are two. */
async function fame(token) {
  const res = await fetch(new URL('api/me', SERVER), {
      method: 'POST',
      body: JSON.stringify({ token }),
      signal: AbortSignal.timeout(6000),
    }),
    me = await res.json();
  if (me.error) throw new Error(me.error);
  return me.fame;
}
