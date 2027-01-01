// Where a visit comes from: a link that says so, the page that sent someone, or the app they are in. The server only
// keeps totals of these words, never who came from where.
/* global URL */

/** Every word there is, and what the owner's page calls it. */
export const SOURCES = {
  tiktok: 'TikTok',
  'tiktok-ad': 'TikTok ad',
  instagram: 'Instagram',
  'instagram-ad': 'Instagram ad',
  youtube: 'YouTube',
  'youtube-ad': 'YouTube ad',
  'google-ad': 'Google ad',
  facebook: 'Facebook',
  reddit: 'Reddit',
  discord: 'Discord',
  x: 'X',
  search: 'Search',
  friend: 'Friend invite',
  challenge: 'Friend challenge',
  itch: 'itch.io',
  y8: 'Y8',
  gamepix: 'GamePix',
  crazygames: 'CrazyGames',
  kongregate: 'Kongregate',
  vibegamer: 'VibeGamer',
  norgamer: 'NorGamer',
  deepplaylist: 'DeepPlaylist',
  'iogames-party': 'iogames.party',
  'iogames-fun': 'iogames.fun',
  'iogames-space': 'iogames.space',
  gamesbyai: 'GamesByAI',
  other: 'Other websites',
  typed: 'Typed in or unknown',
  back: 'Came back',
  home: 'Home screen',
};

const KNOWN = ['typed', 'search', 'other', 'friend', 'challenge', 'back', 'home'];
/** Somebody followed a link from an ad, a video or a list of games. Everyone else knows or asks what this is. */
export const byLink = source => !KNOWN.includes(source);

/** How far somebody gets on one day. Each step counts once. stayed: a whole minute at the wheel. */
export const STEPS = ['opened', 'left', 'failed', 'ready', 'tapped', 'sailed', 'stayed', 'practiced'];
const NIGHT = 6; // a day begins at 6:00 UTC, when it is night in America
export const countDay = ms => Math.floor((ms / 36e5 - NIGHT) / 24);

export const isSource = word => typeof word === 'string' && Object.hasOwn(SOURCES, word);

const SITES = {
  'tiktok.com': 'tiktok',
  'instagram.com': 'instagram',
  'youtube.com': 'youtube',
  'youtu.be': 'youtube',
  'facebook.com': 'facebook',
  'reddit.com': 'reddit',
  'discord.com': 'discord',
  'x.com': 'x',
  't.co': 'x',
  'itch.io': 'itch',
  'itch.zone': 'itch',
  'y8.com': 'y8',
  'gamepix.com': 'gamepix',
  'crazygames.com': 'crazygames',
  'kongregate.com': 'kongregate',
  'konggames.com': 'kongregate',
  'vibegamer.io': 'vibegamer',
  'norgamer.com': 'norgamer',
  'deepplaylist.com': 'deepplaylist',
  'iogames.party': 'iogames-party',
  'iogames.fun': 'iogames-fun',
  'iogames.space': 'iogames-space',
  'gamesbyai.win': 'gamesbyai',
};
const SEARCH = /(^|\.)(google|bing|duckduckgo|yahoo|ecosia|brave|yandex|startpage|qwant)\./,
  // Apps with their own browser often do not say where a link was, but the browser says which app it is.
  APPS = [
    [/musical_ly|bytedance|tiktok|trill_/i, 'tiktok'],
    [/instagram/i, 'instagram'],
    [/\bFB(AN|AV|_IAB)\b/, 'facebook'],
  ],
  // What ad networks add to a link by themselves.
  CLICKS = { ttclid: 'tiktok-ad', gclid: 'google-ad', gbraid: 'google-ad', wbraid: 'google-ad' },
  // Our own pages, and Google's page for signing in, which people only visit on the way back to us.
  OURS = /(^|\.)undertow(io\.com|game\.workers\.dev)$|^accounts\.google\./;

/** The word for a web address, or '' when there is none, or when it is our own. */
export function siteOf(address) {
  let host;
  try {
    host = new URL(address).hostname;
  } catch {
    return '';
  }
  if (!host || OURS.test(host)) return '';
  for (const site in SITES) if (host === site || host.endsWith('.' + site)) return SITES[site];
  return SEARCH.test(host) ? 'search' : 'other';
}

/** url: the page as it was opened. referrer: the page before it. agent: what the browser calls itself. */
export function sourceOf({ url, referrer = '', agent = '' }) {
  const { searchParams: said, hash, origin, pathname } = new URL(url),
    from = (said.get('from') || said.get('utm_source') || said.get('ref') || '').toLowerCase();
  if (isSource(from)) return from;
  for (const key in CLICKS) if (said.has(key)) return CLICKS[key];
  if (/^#[a-z]{5}$/i.test(hash)) return 'friend';
  if (pathname.startsWith('/beat/')) return 'challenge';
  const site = from.includes('.') ? siteOf('https://' + from) : '',
    before = referrer.startsWith(origin) ? '' : siteOf(referrer),
    app = APPS.find(([name]) => name.test(agent))?.[1];
  return site || (before === 'other' ? app || before : before || app) || 'typed';
}

/** The same address without the parts that only say where someone came from. A copied link should not carry them on. */
export function plain(url) {
  const page = new URL(url);
  for (const key of [...page.searchParams.keys()])
    if (/^(from|ref|fbclid|utm_.+)$/.test(key) || key in CLICKS) page.searchParams.delete(key);
  return page.href;
}
