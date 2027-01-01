// Runs the whole game on one ordinary computer or server: npm start, then open http://localhost:8080
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { WebSocketServer } from 'ws';
import { TICK } from '../shared/protocol.js';
import { openDoor } from './door.js';
import { Harbor } from './harbor.js';
import { Room } from './room.js';
import { openTill } from './till.js';
import { HEADERS, NOT_GAMEPIX, aboard, answer, connect, dareCode, dress, roomCode, sameSite } from './web.js';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

/** What goes with every page. The build adds the code inside the page to the security rules, see tools/build.js. */
function headersOf(dir) {
  const rules = /content-security-policy: (.+)/.exec(readFileSync(join(dir, '_headers'), 'utf8'))[1];
  return { ...HEADERS, 'content-security-policy': rules };
}

/** Read the built game into memory once, squeezed. */
function readSite(dir) {
  const files = {};
  for (const f of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (!f.isFile() || f.name.startsWith('_')) continue;
    const path = join(f.parentPath, f.name),
      body = readFileSync(path);
    files[path.slice(dir.length).replaceAll('\\', '/')] = {
      type: TYPES[extname(f.name)] || 'application/octet-stream',
      body,
      zip: f.name.endsWith('.woff2') ? null : gzipSync(body),
    };
  }
  for (const f of Object.keys(files)) if (f.endsWith('/index.html')) files[f.slice(0, -10)] = files[f];
  return files;
}

export function startServer({ port = 8080, host = '0.0.0.0', data = 'data/harbor.db', site = null } = {}) {
  if (data !== ':memory:') mkdirSync(dirname(data), { recursive: true });
  const db = new DatabaseSync(data),
    prepared = new Map(),
    sql = (q, ...a) => {
      if (!prepared.has(q)) prepared.set(q, db.prepare(q));
      return prepared.get(q).all(...a);
    },
    harbor = new Harbor(sql, undefined, undefined, openTill(process.env), openDoor(process.env)),
    rooms = new Map(),
    dir = site || join(dirname(fileURLToPath(import.meta.url)), '../dist'),
    files = readSite(dir),
    sent = headersOf(dir);

  const openRoom = code => {
    const sea = rooms.has(code) ? null : harbor.sea(code);
    if (sea) rooms.set(code, new Room({ ...sea, harbor }));
    return rooms.get(code);
  };
  const timer = setInterval(() => {
    for (const [code, room] of rooms) {
      room.empty = room.tick() ? 0 : (room.empty || 0) + 1;
      if (room.empty > 15 / TICK) rooms.delete(code);
    }
  }, TICK * 1000);

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) {
      const chunks = [];
      for await (const c of req) if (chunks.length < 20) chunks.push(c);
      const signed = req.headers['stripe-signature'],
        asked = {
          ...(req.headers.origin && { origin: req.headers.origin }),
          ...(signed && { 'stripe-signature': signed }),
        },
        body = req.method === 'POST' ? Buffer.concat(chunks) : undefined,
        out = await answer(
          new Request(url, { method: req.method, headers: asked, body }),
          harbor,
          req.socket.remoteAddress,
        );
      res.writeHead(out.status, Object.fromEntries(out.headers));
      res.end(await out.text());
      return;
    }
    const code = dareCode(url.pathname),
      dare = code && harbor.dare(code);
    if (code) {
      if (dare) res.writeHead(200, { ...sent, 'content-type': TYPES['.html'], 'cache-control': 'no-cache' });
      else res.writeHead(302, { location: '/' });
      res.end(dare ? dress(String(files['/'].body), dare) : '');
      return;
    }
    const f = files[url.pathname];
    if (!f) {
      res.writeHead(404, sent).end('Not found');
      return;
    }
    const headers = { ...sent };
    if (url.pathname.startsWith('/gamepix/')) for (const h of NOT_GAMEPIX) delete headers[h];
    const zip = f.zip && /\bgzip\b/.test(req.headers['accept-encoding'] || ''),
      keep = url.pathname.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache';
    res.writeHead(200, {
      ...headers,
      'content-type': f.type,
      'cache-control': keep,
      ...(zip && { 'content-encoding': 'gzip' }),
    });
    res.end(zip ? f.zip : f.body);
  });

  const sockets = new WebSocketServer({ noServer: true, maxPayload: 2048 });
  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url, 'http://localhost'),
      code = roomCode(url.pathname),
      room = code && sameSite(req.headers.origin, req.headers.host) && openRoom(code);
    if (!room) return socket.destroy();
    sockets.handleUpgrade(req, socket, head, ws => connect(ws, () => room, aboard(req.headers.origin, url)));
  });

  const stop = () => {
    clearInterval(timer);
    // Count every voyage that is still going, then close the book.
    for (const room of rooms.values()) for (const seat of [...room.seats]) room.remove(seat, 'restart');
    sockets.close();
    server.close();
    db.close();
  };
  return new Promise(done =>
    server.listen(port, host, () => done({ port: server.address().port, harbor, rooms, stop })),
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { port, stop } = await startServer({ port: +(process.env.PORT || 8080), data: process.env.DATA });
  console.log(`Undertow.io is running at http://localhost:${port}`);
  for (const signal of ['SIGINT', 'SIGTERM'])
    process.on(signal, () => {
      stop();
      process.exit(0);
    });
}
