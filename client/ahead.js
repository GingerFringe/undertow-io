// Somebody tapped Set sail before the game has loaded. Meanwhile, find them a sea and open the line to it.
/* global PORTAL */
import { SERVER } from './where.js';

let ahead = null;

/** The address of the line to a sea. */
export function lineTo(code) {
  const url = new URL(`play/${code}${PORTAL === 'gamepix' ? '?on=gamepix' : ''}`, SERVER);
  url.protocol = url.protocol.replace('http', 'ws');
  return url.href;
}

export function lookAhead(mode) {
  const find = async () => {
    const body = JSON.stringify({ mode }),
      res = await fetch(new URL('api/match', SERVER), { method: 'POST', body, signal: AbortSignal.timeout(9000) }),
      sea = await res.json();
    return sea.code ? { ...sea, line: new WebSocket(lineTo(sea.code)) } : null;
  };
  ahead = { mode, sea: find().catch(() => null) }; // then the game asks again, and says what is wrong
}

/** What was found, or null. It only works once. */
export async function foundAhead(mode) {
  const it = ahead;
  ahead = null;
  if (it?.mode === mode) return it.sea;
  it?.sea.then(sea => sea?.line.close()); // they chose another mode since
  return null;
}
