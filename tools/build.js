// Builds the page into dist/. "npm run dev" keeps rebuilding while you work.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { build } from 'esbuild';
import { PAPERS } from '../client/papers.js';
import { HEADERS, NOT_GAMEPIX } from '../server/web.js';
import { MODES } from '../shared/modes.js';
import { SHIPS, TIERS } from '../shared/ships.js';

// "homepage" in package.json is the game's real address. Shared links only show the cover picture with the full address,
// copies on game sites play on the server there, and visitors of older addresses are sent there.
const { homepage } = JSON.parse(readFileSync('package.json', 'utf8')),
  home = homepage ? homepage.replace(/\/*$/, '/') : '';

// Shows Google AdSense whose site this is. Every page with Google ads has this number in it, so it is no secret.
const ADSENSE = 'pub-8566512851566994';

// Code that a game site wants in the page before anything of the game.
const FIRST = {
  gamepix: `<script>
      window.GamePixConfig = { lifecycle: 'manual' };
    </script>
    <script src="https://integration.gamepix.com/sdk/v3/gamepix.sdk.js"></script>`,
};

// Three.js 0.147 waits for each graphics program before it begins the next one. Later versions first ask a program for its
// uniforms when it is used, so the graphics chip can prepare many at once. This brings that here.
const LIST = 'materialProperties.uniformsList',
  THREE = [
    [/const progUniforms = program\.getUniforms\(\);\s+const uniformsList = .+;/, ''],
    [`${LIST} = uniformsList;`, `${LIST} = null;`],
    ...Array(2).fill([
      `upload( _gl, ${LIST}, m_uniforms`,
      `upload( _gl, ${LIST} ||= WebGLUniforms.seqWithValue( p_uniforms.seq, m_uniforms ), m_uniforms`,
    ]),
  ],
  inParallel = {
    name: 'three-in-parallel',
    setup: ({ onLoad }) =>
      onLoad({ filter: /three\.module\.js$/ }, ({ path }) => {
        let contents = readFileSync(path, 'utf8');
        for (const [from, to] of THREE) {
          const next = contents.replace(from, to);
          if (next === contents) throw new Error(`Three.js has changed: ${from} is not in it.`);
          contents = next;
        }
        return { contents };
      }),
  };

/** The public guide, which also helps people find the game in a search. Modes and ships come from the game itself. */
function howToPlay() {
  const list = (all, css = '') => `<ul${css}>${all.map(q => `<li><b>${q.name}</b>: ${q.tip}</li>`).join('\n')}</ul>`,
    ships = TIERS.map((level, tier) => {
      const all = Object.values(SHIPS).filter(s => s.tier === tier && s !== SHIPS.trader);
      return `<h3>${tier ? `From level ${level}` : 'Where you start'}</h3>\n${list(all, ' class="ships"')}`;
    });
  return readFileSync('client/site/how-to-play.html', 'utf8')
    .replace('<!-- modes -->', list(Object.values(MODES)))
    .replace('<!-- ships -->', ships.join('\n'));
}

/** portal: make a copy for a game site with its own ads. It talks to the real server from there. */
export async function buildSite({ out = 'dist', minify = true, portal = '' } = {}) {
  rmSync(out, { recursive: true, force: true });
  mkdirSync(`${out}/assets`, { recursive: true });
  const done = await build({
    entryPoints: { start: 'client/start.js', style: 'client/styles/main.css' },
    bundle: true,
    minify,
    splitting: true,
    define: { PORTAL: JSON.stringify(portal), HOME: JSON.stringify(home) },
    format: 'esm',
    target: ['es2022', 'safari16.4'],
    outdir: `${out}/assets`,
    entryNames: '[name]-[hash]',
    chunkNames: '[name]-[hash]',
    assetNames: '[name]-[hash]',
    loader: { '.woff2': 'file', '.webp': 'file' },
    plugins: [inParallel],
    legalComments: 'none',
    metafile: true,
    logLevel: 'warning',
  });
  const files = Object.entries(done.metafile.outputs),
    named = (entry, ext) => files.find(([f, o]) => o.entryPoint === entry && f.endsWith(ext))[0].slice(out.length + 1),
    // Fetched along with the page, instead of one after the other when the first code asks for them.
    early = files
      .map(([f]) => f.slice(out.length + 1))
      .filter(f => f.endsWith('.js') && f !== named('client/start.js', '.js')),
    page = readFileSync('client/index.html', 'utf8')
      .replace(/(<\w+ id="(flags|modes|modeTip)"[^>]*>)/g, (tag, _, id) => tag + PAPERS[id])
      .replace('styles/main.css', named('client/styles/main.css', '.css'))
      .replace('start.js', named('client/start.js', '.js'))
      .replace(
        '</head>',
        `  ${early.map(f => `<link rel="modulepreload" href="${f}" />`).join('\n    ')}
  </head>`,
      )
      .replace('content="cover.jpg"', `content="${home}cover.jpg"`)
      .replace(
        '</title>',
        home && !portal
          ? `</title>\n    <link rel="canonical" href="${home}" />\n    <meta name="google-adsense-account" content="ca-${ADSENSE}" />`
          : '</title>',
      );
  // Game sites do not want links that lead away from them, and what search engines and chats read belongs to the real page.
  const copy = page
    .replace(/<nav id="pages".*?<\/nav>/s, '')
    .replace(/<a href="shop-terms[^>]*>[^<]*<\/a>/, '')
    .replace(/ *<meta\s+(property="og|name="twitter)[^>]*>\n/g, '')
    .replace(/<script type="application\/ld\+json">.*?<\/script>/s, FIRST[portal] || '');
  writeFileSync(`${out}/index.html`, portal ? copy : page);
  cpSync('client/public', out, { recursive: true });
  if (portal) rmSync(`${out}/cover.jpg`);
  if (portal) rmSync(`${out}/shop-terms.html`); // game sites allow no shops
  if (portal === 'gamepix' || portal === 'kongregate') rmSync(`${out}/privacy.html`); // see LINKS in client/where.js
  if (!portal) {
    cpSync('client/site', out, { recursive: true });
    await build({
      entryPoints: ['client/site/stats.js'],
      bundle: true,
      minify,
      format: 'esm',
      outfile: `${out}/stats.js`,
    });
    cpSync('portals/gamepix', `${out}/gamepix`, { recursive: true }); // finished: it only changes after GamePix's review
    writeFileSync(`${out}/how-to-play.html`, howToPlay());
    writeFileSync(`${out}/ads.txt`, `google.com, ${ADSENSE}, DIRECT, f08c47fec0942fa0\n`);
  }
  // An older address has to be able to ask whether the real one answers.
  const lines = Object.entries(HEADERS).map(([k, v]) => `  ${k}: ${v.replace("connect-src 'self'", `$& ${home}`)}`);
  writeFileSync(
    `${out}/_headers`,
    [
      '/*',
      ...lines,
      '/gamepix/*',
      ...NOT_GAMEPIX.map(h => `  ! ${h}`),
      '  x-robots-tag: noindex',
      ...['/assets/*', '/gamepix/assets/*', '/gamepix/2/assets/*'].flatMap(p => [
        p,
        '  cache-control: public, max-age=31536000, immutable',
      ]),
      '',
    ].join('\n'),
  );
  return files.map(([f, o]) => ({ file: f, kb: Math.round(o.bytes / 1024) }));
}

const { portal } = parseArgs({ options: { portal: { type: 'string' } }, strict: false }).values;
if (process.argv[1].endsWith('build.js'))
  for (const f of await buildSite(portal ? { out: `dist-${portal}`, portal } : {}))
    console.log(String(f.kb).padStart(5), 'KB', f.file);
