// Where the game server is: this site, or the real one when a copy of the game runs somewhere else.
/* global HOME */
export const SERVER = new URL(HOME || '.', location.href.split(/[?#]/)[0]);
