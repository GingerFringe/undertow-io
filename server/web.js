// Pieces both hosts share: talking to a browser over a WebSocket, answering requests, and saying no to floods.
import { siteOf } from '../shared/sources.js';

/** What a page said, or null when it is not a flat list of plain values. Nothing here ever needs more than that. */
function plain(text, max) {
  try {
    const said = typeof text === 'string' && text.length < max ? JSON.parse(text) : null,
      flat = said && typeof said === 'object' && !Array.isArray(said);
    return flat && Object.values(said).every(v => v === null || typeof v !== 'object') ? said : null;
  } catch {
    return null;
  }
}

/** The text of a request, or null as soon as it turns out to be longer than it should be. */
async function read(request, max) {
  if (!request.body) return '';
  const parts = [];
  let size = 0;
  for await (const part of request.body) {
    if ((size += part.length) > max) return null; // leaving the loop also stops the rest from coming in
    parts.push(part);
  }
  return new TextDecoder().decode(await new Blob(parts).arrayBuffer());
}

/** Connect one WebSocket to a room. room is a function, because it may still be opening. page: see aboard. */
export function connect(ws, room, { ads, from }) {
  ws.binaryType = 'arraybuffer';
  const socket = {
    send(data) {
      // Someone on a very slow line skips movement messages instead of falling further and further behind.
      if (ws.readyState !== 1 || (typeof data !== 'string' && ws.bufferedAmount > 60e3)) return;
      try {
        ws.send(data);
      } catch {
        /* it closed a moment ago; the close event follows */
      }
    },
    close() {
      try {
        ws.close(1000);
      } catch {
        /* already closed */
      }
    },
  };
  let seat = null,
    asked = false,
    gone = false;
  const late = setTimeout(() => !asked && socket.close(), 10e3);
  ws.addEventListener('message', async e => {
    if (seat)
      try {
        return room().receive(seat, e.data);
      } catch (err) {
        return console.error('receive', err);
      }
    if (asked) return;
    asked = true;
    clearTimeout(late);
    const hello = plain(e.data, 1000);
    if (hello?.t !== 'join') return socket.close();
    try {
      const got = await room().join(socket, from ? { ...hello, from } : hello, ads);
      if (gone && got) room().lose(got);
      else seat = got;
    } catch (err) {
      console.error('join', err);
      socket.send('{"t":"no","why":"error"}');
      socket.close();
    }
  });
  const leave = () => {
    if (gone) return;
    gone = true;
    clearTimeout(late);
    if (seat && seat.socket === socket) room().lose(seat);
  };
  ws.addEventListener('close', leave);
  ws.addEventListener('error', leave);
}

const RARE = ['pay', 'signin']; // nobody needs these often

/** Answer /api/... requests. harbor.api returns null for anything it does not know. */
export async function answer(request, harbor, ip) {
  const origin = request.headers.get('origin'),
    json = (data, status = 200) =>
      new Response(JSON.stringify(data), {
        status,
        headers: {
          'content-type': 'application/json',
          'cache-control': 'no-store',
          ...(onPortal(origin) && { 'access-control-allow-origin': origin, vary: 'origin' }),
        },
      }),
    path = new URL(request.url).pathname.slice(5);
  if (path === 'paid') {
    // From Stripe itself. Anything but a 200 makes it try again later.
    const raw = request.method === 'POST' && allow(ip + path, 300, 60) && (await read(request, 200e3));
    try {
      const { ok } = raw ? await harbor.paid(raw, request.headers.get('stripe-signature')) : {};
      return json({ ok: !!ok }, ok ? 200 : 400);
    } catch (err) {
      console.error('paid', err);
      return json({ ok: false }, 500);
    }
  }
  if (!allow(ip, 60, 60) || (RARE.includes(path) && !allow(ip + path, 10, 300))) return json({ error: 'slow' }, 429);
  let body = {};
  if (request.method === 'POST') {
    body = plain(await read(request, 8000), path === 'signin' ? 6000 : 2000); // a note from Google is long
    if (!body) return json({ error: 'bad' }, 400);
  } else if (path !== 'top') return json({ error: 'bad' }, 405);
  try {
    if (path === 'here' && onPortal(origin)) body.from = siteOf(origin); // copies on game sites
    if (path === 'pay') body.site = new URL(request.url).origin;
    const data = await harbor.api(path, body);
    return data ? json(data) : json({ error: 'bad' }, 404);
  } catch (err) {
    console.error('api', path, err);
    return json({ error: 'busy' }, 503);
  }
}

const seen = new Map();
/** True until this address has asked more than "max" times in "seconds". */
export function allow(ip, max, seconds) {
  const now = Date.now();
  if (seen.size > 5000) seen.clear();
  let q = seen.get(ip);
  if (!q || now > q.until) seen.set(ip, (q = { n: 0, until: now + seconds * 1000 }));
  return ++q.n <= max;
}

// Game sites that may show the game, and where their copies of it run.
const PORTALS = [
    'crazygames.com',
    'y8.com',
    'gamepix.com',
    'konggames.com',
    'kongregate.com',
    'itch.io',
    'itch.zone',
    'iogames.space',
  ],
  WITH_ADS = ['crazygames.com', 'y8.com', 'gamepix.com'],
  FRAMES = [...PORTALS, 'gamesbyai.win']; // these may show the game's own page inside theirs

/** True for a page on one of these sites. */
export function onPortal(origin, sites = PORTALS) {
  if (!origin?.startsWith('https://')) return false;
  const { hostname } = new URL(origin);
  return sites.some(s => hostname.endsWith('.' + s));
}
/** The copy for GamePix that runs at /gamepix/ comes from our own address, so it has to say what it is. */
export const showsAds = (origin, url) => onPortal(origin, WITH_ADS) || url.searchParams.get('on') === 'gamepix';
/** What we know about the page a game connection comes from. from: the game site, when a copy of the game runs there. */
export const aboard = (origin, url) => ({
  ads: showsAds(origin, url),
  from: url.searchParams.get('on') || (onPortal(origin) && siteOf(origin)),
});

/** Only pages from this very site or a game site above may open a game connection. */
export function sameSite(origin, host) {
  if (!origin || onPortal(origin)) return true;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export const roomCode = path => /^\/play\/([A-Z]{5})$/.exec(path)?.[1];
export const dareCode = path => /^\/beat\/([A-Z]{6})$/.exec(path)?.[1];

const safe = text => text.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
/** The title page for somebody who follows a friend's challenge. Chats that show a preview of the link read it, too. */
export function dress(page, { name, gold }) {
  const said = safe(`${name} got ${gold.toLocaleString('en-US')} gold`),
    fill = (id, words) => [new RegExp(`(<\\w+ id="${id}">)`), (_, tag) => tag + words];
  return page
    .replace('<head>', '<head>\n    <base href="/" />\n    <meta name="robots" content="noindex" />')
    .replace(/<link rel="canonical"[^>]*>/, '')
    .replace(/(<meta property="og:title" content=")[^"]*/, (_, tag) => `${tag}${said}. Can you beat that?`)
    .replace('<div id="dare" hidden>', '<div id="dare">')
    .replace(...fill('dareHead', 'You have been challenged'))
    .replace(...fill('dareText', `${said}. Can you beat that?`));
}

/** Sent with every page. The game needs nothing from other sites, so nothing else is allowed. */
export const HEADERS = {
  'content-security-policy': [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "img-src 'self' data: blob:",
    "style-src 'self' 'unsafe-inline'",
    "connect-src 'self' ws: wss:",
    `frame-ancestors 'self' ${FRAMES.flatMap(s => [`https://${s}`, `https://*.${s}`]).join(' ')}`,
  ].join('; '),
  'strict-transport-security': 'max-age=31536000', // from now on this browser never comes without encryption
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
  'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff',
  // Some game sites isolate the games they show, and then only show pages that say these two things.
  'cross-origin-embedder-policy': 'require-corp',
  'cross-origin-resource-policy': 'cross-origin',
};
/** Not sent with the copy at /gamepix/: it needs GamePix's own code, and all of their partner sites may show it. */
export const NOT_GAMEPIX = ['content-security-policy', 'referrer-policy', 'cross-origin-embedder-policy'];
