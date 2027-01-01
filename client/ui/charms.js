// Small pictures of the trails and sinking effects, for the shipyard.
const coin = (x, y, r) =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="#e39a15"/><circle cx="${x}" cy="${y}" r="${r * 0.68}" fill="#ffd257"/>`,
  star = (x, y, r, c) =>
    `<path fill="${c}" d="M${x} ${y - r}q${r * 0.14} ${r * 0.86} ${r} ${r}q${-r * 0.86} ${r * 0.14} ${-r} ${r}q${-r * 0.14} ${-r * 0.86} ${-r} ${-r}q${r * 0.86} ${-r * 0.14} ${r} ${-r}z"/>`,
  bubble = (x, y, r) =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="#bfeaff44" stroke="#d8f7ff" stroke-width="2.5"/><circle cx="${x - r * 0.35}" cy="${y - r * 0.35}" r="${r * 0.2}" fill="#fff"/>`,
  petal = (x, y, turn, c) =>
    `<path fill="${c}" transform="translate(${x} ${y})rotate(${turn})scale(1.25)" d="M0 9C-9 2-6-8-1.5-8L0-5.5 1.5-8C6-8 9 2 0 9z"/>`,
  flake = (x, y, turn, c) =>
    `<rect width="8" height="5" x="-4" y="-2.5" rx="1" fill="${c}" transform="translate(${x} ${y})rotate(${turn})"/>`,
  burst = (x, y, r, c) =>
    Array.from({ length: 10 }, (_, i) => {
      const a = (i / 10) * 6.283,
        [dx, dy] = [Math.cos(a), Math.sin(a)];
      return `<path stroke="${c}" stroke-width="3" stroke-linecap="round" d="M${(x + dx * r * 0.35).toFixed(1)} ${(y + dy * r * 0.35).toFixed(1)}L${(x + dx * r).toFixed(1)} ${(y + dy * r).toFixed(1)}"/>`;
    }).join(''),
  foam =
    '<path fill="none" stroke="#e6f4f2" stroke-width="4" stroke-linecap="round" d="M50 14C44 34 30 50 14 66M50 14C56 34 70 50 86 66M50 34C47 46 42 56 34 66M50 34C53 46 58 56 66 66" opacity=".8"/>';

const lantern = (x, y, k) =>
  `<g transform="translate(${x} ${y})scale(${k})"><circle r="26" fill="#ffb347" opacity=".28"/><rect width="26" height="30" x="-13" y="-15" rx="9" fill="#ff9c38"/><rect width="13" height="28" x="-6.5" y="-14" rx="6" fill="#ffe9a8"/><path fill="#7a3413" d="M-8-18H8v4H-8zM-8 14H8v4H-8z"/></g>`;

const ART = {
  foam,
  lanterns: lantern(54, 50, 1) + lantern(26, 28, 0.66) + lantern(80, 22, 0.56),
  bubbles: bubble(36, 54, 15) + bubble(63, 46, 11) + bubble(50, 24, 9) + bubble(76, 22, 6) + bubble(24, 27, 5),
  blossom:
    petal(34, 50, -35, '#ff9dbd') +
    petal(62, 56, 60, '#ffc4d8') +
    petal(52, 26, 15, '#fff0f5') +
    petal(78, 30, -70, '#ff9dbd') +
    petal(22, 24, 110, '#ffc4d8'),
  fire: '<path fill="#ff5a1c" d="M50 6c4 15 24 22 24 42 0 14-10 24-24 24S26 62 26 48c0-9 5-14 9-19 1 6 4 8 7 8 1-12 2-21 8-31z"/><path fill="#ffc233" d="M51 32c3 8 12 12 12 23 0 8-5 14-13 14s-13-6-13-13c0-6 4-9 6-12 1 3 3 5 5 5 0-7 1-12 3-17z"/>',
  dust:
    star(50, 38, 23, '#ffd257') +
    star(24, 22, 11, '#ffe9a8') +
    star(78, 20, 9, '#ffc933') +
    star(76, 60, 12, '#ffe9a8') +
    star(25, 60, 8, '#ffc933'),
  rainbow: ['#ff2f43', '#ff8a1c', '#ffe02e', '#31d158', '#2b8fff', '#9a4dff']
    .map(
      (c, i) =>
        `<path fill="none" stroke="${c}" stroke-width="5.5" d="M${14 + i * 5} 66a${36 - i * 5} ${42 - i * 5} 0 0 1 ${72 - i * 10} 0"/>`,
    )
    .join(''),
  stars:
    '<path fill="#8b6bff88" d="M68 22L10 62 58 44z"/><path fill="#86a8ffcc" d="M70 20L26 66 76 36z"/>' +
    star(71, 25, 20, '#fff') +
    star(30, 22, 8, '#9db8ff') +
    star(80, 60, 7, '#dfe9ff'),
  planks:
    '<g fill="#a86b3c"><rect width="58" height="9" x="22" y="30" rx="2" transform="rotate(-24 50 35)"/><rect width="50" height="9" x="26" y="40" rx="2" transform="rotate(20 50 44)"/><rect width="30" height="8" x="34" y="14" rx="2" transform="rotate(8 50 18)"/></g><path fill="none" stroke="#e6f4f2" stroke-width="4" stroke-linecap="round" d="M14 66q9-7 18 0t18 0 18 0 18 0" opacity=".8"/>',
  confetti: [
    [22, 20, 30, '#ff3b4e'],
    [38, 12, -50, '#ffc21f'],
    [56, 20, 15, '#27a9ff'],
    [74, 13, 70, '#2fd873'],
    [84, 30, -25, '#ff52c8'],
    [30, 38, 80, '#8f5bff'],
    [48, 34, -15, '#2fd873'],
    [66, 38, 45, '#ffc21f'],
    [18, 52, 10, '#27a9ff'],
    [40, 56, -65, '#ff52c8'],
    [60, 58, 25, '#ff3b4e'],
    [80, 54, -40, '#8f5bff'],
  ]
    .map(q => flake(...q))
    .join(''),
  jolly:
    '<path fill="#8dffb0" fill-rule="evenodd" d="M50 8c17 0 28 11 28 25 0 9-4 15-11 19v10c0 4-3 6-6 6H39c-3 0-6-2-6-6V52c-7-4-11-10-11-19C22 19 33 8 50 8zM39 28a7.5 8 0 1 0 0 16 7.5 8 0 0 0 0-16zm22 0a7.5 8 0 1 0 0 16 7.5 8 0 0 0 0-16zM50 44l-4 8h8zM42 57v8h3v-8zm7 0v8h3v-8zm7 0v8h3v-8z"/>',
  rockets: burst(34, 32, 23, '#ff3b4e') + burst(70, 26, 18, '#ffc21f') + burst(62, 57, 13, '#27a9ff'),
  treasure: coin(50, 24, 13) + coin(28, 40, 11) + coin(73, 40, 11) + coin(40, 58, 12) + coin(63, 59, 12),
  bolt: '<path fill="#7fb6ff" d="M60 2L24 42h20L34 74l40-44H53z" opacity=".5" transform="translate(-3 2)"/><path fill="#fff6c2" d="M60 2L26 41h19L36 72l36-42H52z"/>',
  vortex:
    '<g fill="none" stroke-width="5" stroke-linecap="round"><path stroke="#37e6d2" d="M50 38c0-5 8-5 9 2 1 10-12 14-20 8-11-9-6-26 10-28 19-2 31 15 26 31"/><path stroke="#8b6bff" d="M50 38c0 5-8 5-9-2-1-10 12-14 20-8 11 9 6 26-10 28-19 2-31-15-26-31"/></g>',
};

export function charm(id) {
  const t = document.createElement('template');
  t.innerHTML = `<svg class="pic" viewBox="0 0 100 78" aria-hidden="true">${ART[id]}</svg>`;
  return t.content.firstChild;
}
