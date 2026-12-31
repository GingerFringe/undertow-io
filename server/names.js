// Names are seen by strangers, so rude ones are swapped for a harmless one.
// Words are compared by their letters only, read in every way people use to sneak them past a filter.
import lists from 'naughty-words'; // rude words in 27 languages, by LDNOOBW
import { BOT_NAMES } from '../shared/rules.js';
import { pick } from '../shared/math.js';
import { BAD, EXACT, FINE, WORST } from './rude.js';

const NAME_MAX = 16;

/* ---------- Letters ---------- */

const pairs = (from, to) => [...from].map((c, i) => [c, [...to][i]]);
/** Letters of other alphabets that look like ours. */
const TWINS = new Map([
  ...pairs('авеікмнорстухјѕһԁԛԝгпьъ', 'abeikmhopctyxjshdqwrnbb'),
  ...pairs('αβεηικμνορτυχωγδσςθλζπ', 'abenikmvoptuxwydssolzn'),
  ...pairs('ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡʏᴢ', 'abcdefghijklmnopqrstuvwyz'),
  ...pairs('ıɡøłđħŧƒʋɐɔǝʞɹʇʌʍʎæœßþð', 'igoldhtfvacekrtvwyaosbd'),
]);
/** The other way round, for Russian words written with some of our letters. */
const TWINS_BACK = new Map(pairs('abekmhopctyx', 'авекмнорстух'));
const SIGNS = new Map(pairs('023456789@$!|€£¢+', 'ozeasgtbgasileltct').filter(p => p[1]));
const STARS = '*#%?~^•×';
const MARKS = /[\u0300-\u036f]|\u0640|[\u200b-\u200f\u2060]|[\ufe00-\ufe0f]/g; // accents and things nobody can see

/** Small letters without accents, whatever font or alphabet page they came from. */
const plain = text =>
  text
    .replace(/[\u{1f1e6}-\u{1f1ff}\u{1f150}-\u{1f169}\u{1f170}-\u{1f189}]/gu, c => {
      const n = c.codePointAt(0);
      return String.fromCharCode(97 + n - (n > 0x1f189 ? 0x1f1e6 : n > 0x1f169 ? 0x1f170 : 0x1f150)); // letters in boxes
    })
    .normalize('NFKD')
    .replace(MARKS, '')
    .toLowerCase()
    .replace(/[یى]/g, 'ي')
    .replace(/ک/g, 'ك')
    .replace(/ة/g, 'ه');

const isLetter = c => /[\p{L}\p{M}]/u.test(c);

/**
 * One way to read a name: its letters in a row, and where the pieces between gaps begin.
 * read: what a character stands for. A star stands for any letter, nothing means a gap.
 */
function reading(text, read) {
  const letters = [],
    starts = new Set([0]);
  for (const c of text) {
    const l = read(c);
    if (l) letters.push(...l);
    else starts.add(letters.length);
  }
  return { text: letters.join(''), starts: starts.add(letters.length) };
}

/** Every way to read a name. */
function* readings(raw) {
  const text = plain(raw),
    bare = text.replace(/(?<![\p{L}\p{M}\p{N}])[^\p{L}\p{M}]+|[^\p{L}\p{M}]+(?![\p{L}\p{M}\p{N}])/gu, ' '), // no signs at the edges
    native = c => (isLetter(c) ? c : ''),
    mixed = /[a-z]/.test(text), // a strange letter among ours could be meant as any of them
    latin = one => c =>
      c === '1'
        ? one
        : SIGNS.get(c) || TWINS.get(c) || (isLetter(c) ? (mixed && c > 'z' ? '*' : c) : STARS.includes(c) ? '*' : '');
  yield reading(text, native);
  yield reading(text, c => (isLetter(c) || /\p{N}/u.test(c) ? c : ''));
  if (/[а-я]/.test(text)) yield reading(text, c => TWINS_BACK.get(c) || native(c));
  for (const one of 'il') {
    yield reading(text, latin(one));
    yield reading(bare, latin(one));
  }
  const holes = reading(text, c => (c === '_' || c === '.' || c === '-' ? '*' : latin('i')(c)));
  for (let i = 0; i < holes.text.length; i++) if (holes.text[i] === '*') holes.starts.add(i).add(i + 1);
  yield holes;
}

/* ---------- Words ---------- */

const words = text => text.trim().split(/\s+/);
/** A letter may be repeated, or hidden behind a star. "gg" needs at least two. */
const pattern = word =>
  new RegExp(
    plain(word).replace(
      /(.)\1*/gsu,
      (run, c) => `[${c}*]${run.length > c.length ? `{${run.length / c.length},}` : '+'}`,
    ),
    'gu',
  );
const compile = text =>
  words(text).map(w => ({ whole: w.endsWith('*'), find: pattern(w.replace('*', '')), n: w.replace('*', '').length }));
const worst = compile(WORST),
  bad = compile(BAD),
  fine = new Set(words(FINE)),
  endings = [...fine].filter(w => w[0] === '-').map(w => w.slice(1)),
  listed = new Set(
    Object.values(lists)
      .flat()
      .map(w => plain(w).replace(/[^\p{L}\p{M}]/gu, ''))
      .filter(w => w.length > 2 && !fine.has(w)),
  );

/** Is this word in there, in a way that somebody would read it? */
function says({ text, starts }, { whole, find, n }, anywhere) {
  find.lastIndex = 0;
  for (let m; (m = find.exec(text)); find.lastIndex = m.index + 1) {
    const from = m.index,
      to = from + m[0].length,
      stars = m[0].split('*').length - 1;
    if (stars && (stars > n / 2 || m[0].startsWith('*') || m[0].endsWith('*'))) continue;
    const gaps = [...starts].filter(i => i > from && i < to).length,
      edges = starts.has(from) && starts.has(to);
    if (within(text, starts, from, to)) continue;
    if (whole ? edges && (!gaps || gaps > 1 || single(starts, from, to)) : !gaps || edges || anywhere) return true;
  }
  return false;
}
const inOrder = starts => [...starts].sort((a, b) => a - b);
/** "f ag": a letter that stands alone is suspicious. "go ok" is not. */
const single = (starts, from, to) => {
  const cuts = inOrder(starts).filter(i => i >= from && i <= to);
  return cuts.some((c, i) => i && c - cuts[i - 1] === 1);
};
const isFine = word => fine.has(word) || endings.some(e => word.endsWith(e));
/** Part of a harmless word, like the middle of Scunthorpe. */
const within = (text, starts, from, to) => {
  const cuts = inOrder(starts);
  return cuts.some(a => a <= from && cuts.some(b => b >= to && isFine(text.slice(a, b))));
};

/** Whole words from the long list, also when spelled out with gaps or with a letter held down. */
function isListed({ text, starts }) {
  const cuts = inOrder(starts),
    pieces = [[0, text.length]];
  for (let i = 1, from = 0; i < cuts.length; i++) {
    pieces.push([cuts[i - 1], cuts[i]]);
    if (cuts[i] - cuts[i - 1] > 1) from = i;
    else if (i - from > 2) pieces.push([cuts[from], cuts[i]]);
  }
  return pieces.some(([from, to]) => {
    const word = text.slice(from, to);
    return (
      ['$&', '$1', '$1$1'].some(held => listed.has(word.replace(/(.)\1{2,}/gu, held))) &&
      !within(text, starts, from, to)
    );
  });
}

export function isRude(name) {
  const low = name.normalize('NFC').toLowerCase();
  if (low.split(/[^\p{L}\p{M}]+/u).some(w => EXACT.includes(w))) return true;
  if (/8[=~-]{2,}d/.test(low)) return true;
  for (const r of readings(name)) {
    if (!r.text) continue;
    if (worst.some(w => says(r, w, true)) || bad.some(w => says(r, w)) || isListed(r)) return true;
  }
  return false;
}

/** A name that is safe to show. Unknown or rude names become a random captain. */
export function cleanName(raw) {
  const name = (typeof raw === 'string' ? raw : '')
    .normalize('NFKC')
    .replace(/[^\p{L}\p{M}\p{N}\p{P}\p{S} ]|[🖕卐卍]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  const short = [...name].slice(0, NAME_MAX).join('').trim();
  if (!short) return 'Captain';
  return isRude(short) ? pick(BOT_NAMES) : short;
}
