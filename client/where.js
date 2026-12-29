// Where the game server is: this site, or the real one when a copy of the game runs somewhere else.
/* global HOME, PORTAL */
export const SERVER = new URL((PORTAL && HOME) || '.', location.href.split(/[?#]/)[0]);
/** A link that leads straight into a private sea. */
export const linkTo = code => `${SERVER}#${code}`;
