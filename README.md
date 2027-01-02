# Undertow.io

A pirate ship .io game. Everyone sails one round sea that is really a giant whirlpool, with a kraken at the bottom of it.

- **Free for all**: earn gold, level up without end, choose from 52 ships.
- **Teams**: red against blue, all day long. Every 10 minutes the tide turns and the richer team gets paid.
- **Battle royale**: one life, a closing storm, last ship floating wins.
- **Practice**: any mode against bots, without the internet.

Along the way there is weather (rain, thunderstorms, dangerous waters), a rare pearl worth three relics that everyone can
see and chase, and a second life for whoever can pay the sea's price.

People play together on public seas, or on a private one with a 5-letter code. Bots fill the empty places.

## Put it online

The game is made for [Cloudflare](https://www.cloudflare.com)'s free plan.

1. Put this folder in a GitHub repository. It can be private.
2. Make a free Cloudflare account and open **Workers & Pages** in its dashboard.
3. Choose **Create application**, then **GitHub**, and pick the repository.
4. Leave the settings alone. The name has to stay `undertow-io`, the same as in `wrangler.jsonc`.
5. Choose **Save and Deploy**.

After a minute or two the game is at `https://undertow-io.<your name>.workers.dev`. From then on, every change pushed to
the repository goes online by itself.

To show the cover picture when someone shares the link, add the address to `package.json`, like
`"homepage": "https://undertow-io.<your name>.workers.dev",`.

**What the free plan holds, each day:** about 28 hours of running matches, added up over all seas, and about 90 hours of
play, added up over all players. That is 20 people playing for four and a half hours, for example. A sea with nobody in
it costs nothing. When the day's share is used up, online play stops until midnight UTC, and practice keeps working.

**If the game outgrows that:** the paid plan ($5 a month when this was written) has no daily stop. It includes about 870
match hours a month, and every match hour after that costs less than one cent. Cloudflare lets you set a
[spending limit](https://developers.cloudflare.com/durable-objects/platform/spend-management/). See its
[current prices](https://developers.cloudflare.com/durable-objects/platform/pricing/).

**Somewhere else:** any computer with Node.js 22.13 or newer can run it too, with `npm install`, `npm run build` and
`npm start`. It listens on `PORT` (8080 if not set) and keeps its records in the `data` folder.

## Work on it

| Command                        | What it does                                                             |
| ------------------------------ | ------------------------------------------------------------------------ |
| `npm install`                  | Gets the tools. Once is enough.                                          |
| `npm run dev`                  | Runs the game on http://localhost:8080 and restarts it when files change |
| `npm test`                     | Checks the rules and the server                                          |
| `npm run lint`                 | Looks for mistakes                                                       |
| `npm run format`               | Tidies the code                                                          |
| `node tools/balance.js ffa 40` | Plays 40 matches with bots and reports which ships do well               |

## Where things are

| Folder    | What is in it                                                                                   |
| --------- | ----------------------------------------------------------------------------------------------- |
| `shared/` | The rules. The server and the browser both run this same code. No graphics, no network.         |
| `server/` | Matches, saved captains, coins and the top 10. `cloudflare.js` and `node.js` are the two hosts. |
| `client/` | What you see and hear: `view/` draws, `models/` builds the ships, `ui/` has the menus.          |
| `tools/`  | Building, developing and balancing.                                                             |
| `test/`   | Automatic checks.                                                                               |

## Change it

| To change                    | Look in                                               |
| ---------------------------- | ----------------------------------------------------- |
| A ship, or add one           | `shared/ships.js`                                     |
| A skin, or add one           | `shared/skins.js`                                     |
| The prizes of the week       | `shared/contest.js`, and skins with `earn: 'contest'` |
| A trail or a sinking effect  | `shared/extras.js`, `client/view/flourish.js`         |
| Coins, goals, ranks, medals  | `shared/rewards.js`                                   |
| Match length, people per sea | `shared/modes.js`                                     |
| The kraken                   | `shared/sim/kraken.js`                                |
| The pearl                    | `shared/sim/pearl.js`                                 |
| The weather                  | `shared/sim/weather.js`                               |
| Levels and upgrades          | `shared/rules.js`                                     |

When a change alters what the browser and the server say to each other, raise `VERSION` in `shared/protocol.js`. Open
pages then ask people to reload.

## The address

The game lives at https://undertowio.com. That name is listed at `routes` in `wrangler.jsonc`, and as `homepage` in
`package.json`. Visitors of the first address and of www are sent there with their captain, unless their network
blocks the new address: see `client/moving.js`.

## Copies on game sites

The files are ready in `portals/uploads`, together with the covers, trailers and short clips for these sites and for
social media.

| Site       | What to upload                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| itch.io    | `undertow-itch.zip`, made from `portals/frame`. It only shows the real page, so it never needs an update.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| CrazyGames | `undertow-crazygames.zip`, with their ads. It is `npm run build -- --portal crazygames`, zipped without `_headers` and with `index.html` at the top.                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Y8         | `undertow-y8.zip`, with their ads: `npm run build -- --portal y8`, zipped the same way. Pictures and video beside it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| GamePix    | `portals/gamepix`, with their ads and invites. **GamePix reviews every change**, so what runs at `undertowio.com/gamepix/` stays as it is, and a new release gets its own address: `portals/gamepix/2` runs at `undertowio.com/gamepix/2/`. Give that to GamePix as the Game URL of the new release. For the next one, run `npm run build -- --portal gamepix`, copy `dist-gamepix` to `portals/gamepix/3` without `_headers`, add its `assets` in `tools/build.js`, and delete the oldest once nobody plays it. The newest is also in `undertow-gamepix.zip`, with icon and cover beside it. |
| Kongregate | `undertow-kongregate.zip`, without ads, links or codes for other devices: `npm run build -- --portal kongregate`, zipped the same way.                                                                                                                                                                                                                                                                                                                                                                                                                                                        |

Such a copy talks to the server at the `homepage` in `package.json`. The sites that may do that are listed at `PORTALS`
in `server/web.js`, and `FRAMES` adds the lists that only show the real page. The game's own page has no ads:
`client/portal.js` only wakes up in a copy made for a site with ads. What each site can do is in `client/portals`.

## Google AdSense

`ADSENSE` in `tools/build.js` is the publisher number. The build puts it in the page and in `ads.txt`, which tells Google
whose site this is. That alone shows no ads.

## The first seconds

Many visitors leave while a game loads, so the title page is on screen before the game is. `client/start.js` is tiny and
runs first. It makes the page work at once and then loads everything else. Until the sea is ready there is a picture of it
(`client/pictures`). The page is always the whole one: a page with one big button looked like a trick to new visitors. The sails and modes to pick are written into it by the build (`client/papers.js`), and so are the
styles: that saves a trip to the server before there is anything to see.

Whoever taps "Set sail" before the game is there does not wait for the title page. `client/ahead.js` finds them a sea and
opens the line to it while the game still loads, and the picture stays until their ship is on the water.

Somebody who follows a link from an ad, a video or a list of games for the first time sees no page at all. They land right
on their ship, and a hand shows how to steer (`client/ui/maiden.js`). Until it is there they see a picture of their
own boat through the game's camera, in two layers that keep moving while the phone is busy (`first-*` and `boat-*` in
`client/pictures/`; take new ones when the rowboat or the camera in `client/view/rig.js` changes). A finger that steers too
early gets the wheel as soon as there is a ship. The home page comes after their first voyage, or after
45 seconds in which nobody takes the wheel. Only who steers counts as a player. Everyone else gets the home page: people who
typed the address, searched, or came for a friend, and so do search engines. `client/first.js` decides it from inside the
page, so nothing flashes by; the build tells the browser that this one piece of code may run there. To go back to the home
page for everyone, let `byLink` in `shared/sources.js` return false.

The game itself also comes in two halves. `View.open` builds only what the title page shows. `View.finish` adds the other
islands, the cargo, the kraken and the storm behind it, and nobody enters a sea before that is done. Only a first voyage
starts sooner, because those visitors have nothing else to look at: their ship shows up as soon as the sea and the islands
are there, and the barrels, the weather and the skins of others follow while the hand shows how to steer. Every part hands its
things to `view.add`, which shows them once the graphics chip has its programs ready. To prepare those side by side,
`tools/three.js` changes a few lines of three.js. It also leaves out what the game never uses: other materials, headsets,
and animation files. A new kind of material has to be added there, and the build says so when one is missing.

## Being found

`client/site` only goes to the game's own address. `whats-new.html` is written by hand: add a line for players with every release. `how-to-play.html` is a public guide, and the build fills in the modes
and every ship. Search engines find both pages through `sitemap.xml`. The text file with the long name proves to IndexNow
(Bing and others) that a "this page changed" message really comes from this site.

## Who is playing

`/stats` on the game's address shows how many people are on the website and at sea right now, how many visited and played
each day, and how many have played in all. It only opens with a private key at the end of the link (`/stats#THEKEY`).
`server/numbers.js` does the counting and holds a fingerprint of the key. For a new key, make up 20 letters and digits
and put the first 32 characters of the SHA-256 of `undertow:THEKEY` at `OWNER`. Only totals are kept, never who it was.

The page counts how far people get too, once a day for each step in `STEPS` (`shared/sources.js`): page opened, game
ready, play button pressed (or the wheel taken), sailing, still sailing after a minute. A big drop between two steps shows where people leave.
Some apps load a page before anybody taps the link. That only counts once somebody really looks at it.

It also shows what sent people: `shared/sources.js` has every site, app and ad it knows. A link can say it itself, like
`https://undertowio.com/?from=tiktok-ad`. Otherwise the page before it tells. Give a new ad its own word there.

## Dev mode

The same private key opens dev mode: visit `/#dev/THEKEY` once on a device and a DEV button appears (or press the key left of
1). It can set your level and ship, call the kraken and the weather, send people away, and take cheaters or bad names off the
top 10. The server checks the key for every order (`command()` in `server/room.js`, `rule()` in `server/harbor.js`); the
powers at sea are in `shared/sim/owner.js` and the panel is in `client/owner/`. Dev voyages pay no coins and never reach the
top 10 or the visitor numbers. "Switch dev mode off" brings the device's own captain back.

## The weekly contest

The three captains with the best voyage of the week win that week's skin, which nobody can buy. Weeks end on Monday at 0:00
UTC, which is Sunday evening in America. Nothing has to be started: `judge()` in `server/harbor.js` gives out the prizes as
soon as somebody opens the page after that. `shared/contest.js` decides which week has which prize, and every skin with
`earn: 'contest'` takes its turn, in the order of `shared/skins.js`. Who has the prize already gets the next one.

## Signing in with Google

Optional, so that players find the same captain on every device. The first time pays 200 coins and the True North skin. It
stays hidden until the server knows the game's client ID, and never shows in copies on game sites or inside apps like TikTok,
where Google does not allow it. To switch it on:

1. Open the [Google Auth Platform](https://console.cloud.google.com/auth/overview), make a project and press "Get started".
   App name: Undertow.io. Audience: External.
2. Under "Audience", press "Publish app". The game only asks who somebody is, so Google does not have to review it.
3. Under "Clients", create one of the type "Web application", with `https://undertowio.com/` as an authorized redirect URI.
4. Put its client ID in `wrangler.jsonc`: `"vars": { "GOOGLE_ID": "….apps.googleusercontent.com" }`. It is not a secret. The
   client secret next to it is not used: keep it out of the code.

Google sends people back with a signed note. `server/door.js` checks it, `signIn()` in `server/harbor.js` finds or joins the
captains, and the page's part is `client/ui/account.js`. Only a fingerprint of the account's number is kept.

## The shop

`shared/shop.js` has the packs of rubies and their prices, and skins with a `cost` in `shared/skins.js` are bought with them.
Rubies only buy looks (and "No ads", once `NO_ADS.ready` is true because the website has ads). The shop is closed, and nobody
but the owner in dev mode can see it, until the server has two secrets from [Stripe](https://dashboard.stripe.com):

1. Make a Stripe account, and switch on [Managed Payments](https://dashboard.stripe.com/settings/managed-payments). Stripe
   then takes care of taxes, receipts, refunds and disputes.
2. In Stripe, add a webhook for `https://undertowio.com/api/paid` with these events: `checkout.session.completed`,
   `checkout.session.async_payment_succeeded`, `charge.refunded`, `charge.dispute.created` and `charge.dispute.closed`.
3. In Cloudflare, open the project, then Settings, then Variables and Secrets, and add two **secrets**: `STRIPE_KEY` (the
   secret key) and `STRIPE_HOOK` (the webhook's signing secret). Never put them in the code or in a chat.

Start with the keys of a Stripe sandbox and buy something with the
[test card](https://docs.stripe.com/testing) 4242 4242 4242 4242. To close the shop again, delete `STRIPE_KEY`. Dev mode lists
the orders, and can give rubies to a captain. `server/till.js` talks to Stripe and checks that its messages are real.

## How online play works

The server runs every match for real, 20 steps a second, and tells each browser what is near its ship 10 times a second.
Browsers only send what the captain wants to do, so changing the page cannot give anyone gold, speed or coins. Each
browser runs the same rules ahead of the server to make steering feel instant.

Nobody needs an account. A browser makes up a private code, and the server stores a captain's coins under a fingerprint of
that code. Showing the code on another device (Settings) moves the captain there, and so does signing in with Google.
