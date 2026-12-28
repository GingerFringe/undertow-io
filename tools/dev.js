// npm run dev: builds the game, starts it on http://localhost:8080, and does both again whenever a file changes.
import { fork } from 'node:child_process';
import { watch } from 'node:fs';
import { buildSite } from './build.js';

let server = null,
  timer = null;

async function restart() {
  try {
    await buildSite({ minify: false });
  } catch {
    return; // esbuild already printed what is wrong
  }
  if (server) await new Promise(done => server.once('exit', done).kill());
  server = fork('server/node.js');
}

for (const dir of ['client', 'server', 'shared'])
  watch(dir, { recursive: true }, () => {
    clearTimeout(timer);
    timer = setTimeout(restart, 150);
  });
await restart();
