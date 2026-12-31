// Dev mode, for the owner of the game: open undertowio.com/#dev/THEKEY once on a device. The key is a captain of its own,
// and only the server can tell that it is the owner's. The device's normal captain waits until dev mode is switched off.
import { load, save } from '../store.js';
import { SERVER } from '../where.js';

export async function enter() {
  const key = location.hash.slice(5).toUpperCase();
  history.replaceState(null, '', location.pathname + location.search);
  const res = await fetch(new URL('api/me', SERVER), { method: 'POST', body: JSON.stringify({ token: key }) }),
    me = await res.json();
  if (!me.dev) return; // anybody else's link must never swap your captain
  if (load('token', '') !== key) save('self', { token: load('token', ''), name: load('name', '') });
  save('token', key);
  save('dev', true);
  save('name', load('name', '') || 'Dev');
}

/** Back to the device's own captain. */
export function leave() {
  const { token, name } = load('self', {});
  save('token', token || '');
  save('name', name || '');
  save('dev', false);
  location.reload();
}
