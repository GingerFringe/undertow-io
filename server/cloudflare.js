// Runs the game on Cloudflare. One "harbor" object keeps profiles and scores; every sea is an object of its own.
import { DurableObject } from 'cloudflare:workers';
import { TICK } from '../shared/protocol.js';
import { openDoor } from './door.js';
import { Harbor } from './harbor.js';
import { Room } from './room.js';
import { openTill } from './till.js';
import { HEADERS, aboard, allow, answer, connect, dareCode, dress, roomCode, sameSite } from './web.js';

export class HarborObject extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    const sql = (q, ...a) => ctx.storage.sql.exec(q, ...a).toArray();
    this.harbor = new Harbor(sql, undefined, undefined, openTill(env), openDoor(env));
  }
  api(path, body) {
    return this.harbor.api(path, body);
  }
  paid(raw, signature) {
    return this.harbor.paid(raw, signature);
  }
  sea(code) {
    return this.harbor.sea(code);
  }
  enter(...who) {
    return this.harbor.enter(...who);
  }
  takeWheel(...who) {
    return this.harbor.takeWheel(...who);
  }
  dare(id) {
    return this.harbor.dare(id);
  }
  finish(id, voyage) {
    return this.harbor.finish(id, voyage);
  }
  tide(ids, won) {
    return this.harbor.tide(ids, won);
  }
  report(code, people, open) {
    this.harbor.report(code, people, open);
  }
}

const harborOf = env => env.HARBOR.get(env.HARBOR.idFromName('main'));

export class SeaObject extends DurableObject {
  async fetch(request) {
    const code = roomCode(new URL(request.url).pathname);
    if (!this.room) {
      const harbor = harborOf(this.env),
        sea = await harbor.sea(code);
      if (!sea) return new Response('No such sea', { status: 404 });
      this.room ??= new Room({
        ...sea,
        harbor: {
          enter: (...a) => harborOf(this.env).enter(...a),
          takeWheel: (...a) => harborOf(this.env).takeWheel(...a),
          finish: (...a) => harborOf(this.env).finish(...a),
          tide: (...a) => harborOf(this.env).tide(...a),
          report: (...a) =>
            harborOf(this.env)
              .report(...a)
              .catch(e => console.error('report', e)),
        },
      });
    }
    this.empty = 0; // someone is on the way in
    const [mine, theirs] = Object.values(new WebSocketPair());
    mine.accept();
    connect(mine, () => this.room, aboard(request.headers.get('origin'), new URL(request.url)));
    this.sail();
    return new Response(null, { status: 101, webSocket: theirs });
  }

  /** Keep the sea moving while anyone is there. Without people it costs nothing. */
  sail() {
    if (this.timer) return;
    this.timer = setInterval(() => {
      this.empty = this.room.tick() ? 0 : this.empty + 1;
      if (this.empty < 15 / TICK) return;
      clearInterval(this.timer);
      this.timer = null;
      this.room = null;
    }, TICK * 1000);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url),
      ip = request.headers.get('cf-connecting-ip') || '',
      code = roomCode(url.pathname);
    if (url.protocol === 'http:' && url.hostname.includes('.')) {
      url.protocol = 'https:'; // captains are known by a private code, so nothing goes over an open line
      return Response.redirect(url, 308);
    }
    if (url.pathname.startsWith('/api/')) return answer(request, harborOf(env), ip);
    if (code && request.headers.get('upgrade') === 'websocket') {
      if (!sameSite(request.headers.get('origin'), url.host)) return new Response('Not from here', { status: 403 });
      if (!allow(ip + 'play', 60, 60)) return new Response('Slow down', { status: 429 }); // a whole class can share an address
      return env.SEA.get(env.SEA.idFromName(code)).fetch(request);
    }
    const dare = dareCode(url.pathname);
    if (dare) {
      const d = await harborOf(env).dare(dare);
      if (!d) return Response.redirect(new URL('/', url), 302);
      const page = await env.ASSETS.fetch(new URL('/', url)),
        headers = new Headers(page.headers);
      headers.delete('etag');
      return new Response(dress(await page.text(), d), { headers });
    }
    const file = await env.ASSETS.fetch(request);
    // Files in assets/ may be kept for a year. That must not go for "not found", which can happen during an update.
    return file.status === 404
      ? new Response('Not found', { status: 404, headers: { ...HEADERS, 'cache-control': 'no-store' } })
      : file;
  },
};
