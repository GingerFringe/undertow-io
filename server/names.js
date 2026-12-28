// Names are seen by strangers, so rude ones are swapped for a harmless one.
import { RegExpMatcher, englishDataset, englishRecommendedTransformers } from 'obscenity';
import { BOT_NAMES } from '../shared/rules.js';
import { pick } from '../shared/math.js';

const rude = new RegExpMatcher({ ...englishDataset.build(), ...englishRecommendedTransformers });
const NAME_MAX = 16;

/** A name that is safe to show. Unknown or rude names become a random captain. */
export function cleanName(raw) {
  const name = String(raw ?? '')
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N}\p{P}\p{S} ]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  const short = [...name].slice(0, NAME_MAX).join('').trim();
  if (!short) return 'Captain';
  // Also look at it without the gaps and dots people use to sneak words past a filter.
  if (rude.hasMatch(short) || rude.hasMatch(short.replace(/[^\p{L}\p{N}]/gu, ''))) return pick(BOT_NAMES);
  return short;
}
