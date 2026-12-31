// Where the game server is: this site, or the real one when a copy of the game runs somewhere else.
/* global HOME, PORTAL */
export const SERVER = new URL((PORTAL && HOME) || '.', document.baseURI);
/** Some sites allow no links at all, not even to a page about privacy. */
export const LINKS = PORTAL !== 'gamepix' && PORTAL !== 'kongregate';
/** A link that leads straight into a private sea. */
export const linkTo = code => `${SERVER}#${code}`;
/** A link that dares someone to beat a score. */
export const dareTo = id => `${SERVER}beat/${id}`;
