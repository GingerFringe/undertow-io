// Endless teams: Red against Blue. Every few minutes the team that earned more gold wins the tide.
import { TIDE } from '../modes.js';

export const teams = {
  setupTeams() {
    // n: which tide this is. t: seconds left. score[1] and score[2]: gold earned since it began.
    this.team = { n: 1, t: TIDE, score: [0, 0, 0] };
    for (const p of this.ports) p.team = p.i < 3 ? 1 : 2; // three harbors each, on opposite shores
  },

  allies(a, b) {
    return a !== b && a.team > 0 && a.team === b.team;
  },

  stepTeams(dt) {
    const T = this.team;
    if ((T.t -= dt) > 0) return;
    const [, red, blue] = T.score,
      win = red === blue ? 0 : red > blue ? 1 : 2;
    this.ev('tide', { win, score: T.score, n: T.n });
    this.team = { n: T.n + 1, t: TIDE, score: [0, 0, 0] };
  },

  teamSizes(who = () => true) {
    const n = [0, 0, 0];
    for (const s of this.ships) if (s.team && who(s)) n[s.team]++;
    return n;
  },

  /** The team with fewer ships, or else the one with the lower levels. */
  smallTeam() {
    const n = this.teamSizes(),
      levels = [0, 0, 0];
    if (n[1] !== n[2]) return n[1] < n[2] ? 1 : 2;
    for (const s of this.ships) if (s.team) levels[s.team] += s.level;
    return levels[1] < levels[2] || (levels[1] === levels[2] && Math.random() < 0.5) ? 1 : 2;
  },

  bigTeam() {
    const n = this.teamSizes();
    return n[1] > n[2] ? 1 : n[2] > n[1] ? 2 : 0;
  },

  /** The side a new person joins: the one with fewer people, then the one that is behind. */
  teamForPerson() {
    const n = this.teamSizes(s => s.isPlayer),
      score = this.team.score;
    if (n[1] !== n[2]) return n[1] < n[2] ? 1 : 2;
    return score[1] <= score[2] ? 1 : 2;
  },
};
