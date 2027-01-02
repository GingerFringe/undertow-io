# Notes for Claude

Undertow.io is a 3D pirate ship .io game, live at https://undertowio.com. `README.md` explains how everything works and
where things are: read it first. This file only has what it leaves out.

**This repository is public.** Never commit keys, private links (the stats page, dev mode), email addresses or names.

## Before every release

1. `node tools/build.js`. The server tests and any local browser test use `dist/`, so an old build gives wrong results.
2. `npm test` and `npx eslint .`, and `npx prettier --check` on the files you changed.
3. Look at the change in a real browser, on a computer and a phone size. Keep test visits out of the live numbers: block
   `/api/here`, and play on a private sea or in practice.
4. Add a line for players to `client/site/whats-new.html`.
5. Push to `main`. Cloudflare puts it online in about a minute. Then check the live site, not just the push. About five
   minutes later Cloudflare restarts every sea, so matches that are going on end. Release when few people are sailing
   (`sailing` in the stats), and several changes together.

Builds of other branches always show "failure" at Cloudflare. That is normal.

## Things that are easy to break

- `shared/` runs in the browser and on the server. When their messages change, raise `VERSION` in `shared/protocol.js`.
- The server decides everything. Never trust a number that comes from a page.
- Shots exist twice online: the real one on the server and its picture on the screen. `shared/sim/echo.js` keeps them
  together.
- Three.js stays at 0.147. Newer versions change the colors and the light.
- New things in the 3D view go through `view.add`, never straight into the scene while the game starts. Otherwise the first
  picture freezes.
- The title page has to appear before the game has loaded (`client/start.js`). Keep that file tiny.
- First-time visitors from ads and videos skip the home page (`client/first.js`, `client/ui/maiden.js`). Test both ways in.
- On phones, nothing may cover the two thumbs. In short windows the upgrade list must not reach the gold counter: its rows
  get slimmer below 610 and 560 pixels of height (`client/styles/hud.css`).
- Players can turn motion off. Every new animation has to respect `prefers-reduced-motion`.

## Decisions that stay

- Free hosting, no sign-up needed to play.
- Private seas and dev voyages pay no coins and never reach the top 10.
- Rubies buy looks, never power.
- Names: no slurs or strong swearing, also not with tricks like spaces or numbers. Mild words are fine.

## Copies on game sites

The website updates itself, but the copies do not. After a big update, build each one with
`node tools/build.js --portal <name>` (names and steps are in the README's table) and replace its file in
`portals/uploads`. The owner has to upload those, because it needs their accounts.

GamePix plays from a fixed address on the website and reviews every change. So a release gets a new folder with the next
number, and the old ones stay exactly as they are.

## Writing for players

Short and plain. Only claim what is really in the game. Check numbers and ship powers in `shared/ships.js` first.
