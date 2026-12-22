// Strategy bots and exact outcome analysis for balancing.
// Everything here is computed exactly over the full game tree,
// so results carry no sampling noise.
import { available, resolveTurn, turns, winner } from "../game-engine/index.ts";
import type { Match, Move, Side, Slot } from "../game-types/index.ts";

export type Choice = { move: Move; p: number };
export type Policy = {
  name: string;
  choose: (m: Match, s: Side) => Choice[];
};
export type Outcome = {
  win: number;
  draw: number;
  loss: number;
  goals: number;
};

// Teams, lineups, bonuses and rules never change during a match.
const prefixes = new WeakMap<object, string>();
const prefix = (m: Match) => {
  let p = prefixes.get(m.orders);
  if (p === undefined) {
    p = [
      m.teams.join(""),
      m.orders.map((o) => o.join(".")).join("|"),
      (m.soloBonus ?? []).join("."),
      JSON.stringify(m.rules ?? null),
    ].join(":");
    prefixes.set(m.orders, p);
  }
  return p;
};

/** Cache key for everything that influences the rest of the match. */
export function stateKey(m: Match): string {
  const masks = [0, 0, 0, 0];
  let xg = 0;
  m.log.forEach((e, i) => {
    if (e.power >= 1) xg += e.attack === 0 ? 1 : -1;
    const role = i % 2; // even turns: home attacks
    masks[role] |= 1 << (e.attack === 0 ? e.off.card : e.def.card); // home
    masks[2 + role] |= 1 << (e.attack === 1 ? e.off.card : e.def.card); // away
  });
  return [
    prefix(m),
    m.log.length,
    masks.join("."),
    m.energy.join(""),
    m.chances.join(""),
    m.score[0] - m.score[1],
    m.rules?.tiebreak === "xg" ? xg : 0,
  ].join(":");
}

// Thin wrapper so all solvers advance a match the same way.
// (Caching successors per state key costs more memory than it saves time.)
export function step(m: Match, home: Move, away: Move, _key?: string) {
  return resolveTurn(m, home, away);
}
const over = (m: Match) => m.log.length >= turns(m);

export function moves(m: Match, s: Side): Move[] {
  const list: Move[] = [];
  for (const card of available(m, s)) {
    list.push({ card, boost: false });
    if (m.energy[s] > 0) list.push({ card, boost: true });
  }
  return list;
}

const remainingOwnAttacks = (m: Match, s: Side) => {
  let n = 0;
  for (let t = m.log.length; t < turns(m); t++) if (t % 2 === s) n++;
  return n;
};

/** The existing CPU bot: random card, boost with probability energy / turns left. */
export const zufall: Policy = {
  name: "Zufall",
  choose(m, s) {
    const cards = available(m, s);
    const p = m.energy[s] / (turns(m) - m.log.length);
    const out: Choice[] = [];
    for (const card of cards) {
      out.push({ move: { card, boost: false }, p: (1 - p) / cards.length });
      if (p > 0) out.push({ move: { card, boost: true }, p: p / cards.length });
    }
    return out;
  },
};

/** Rule of thumb player: random card, but spends pressure only where it converts. */
export const faustregel: Policy = {
  name: "Faustregel",
  choose(m, s) {
    const cards = available(m, s);
    const attacking = m.log.length % 2 === s;
    const other = (1 - s) as Side;
    const turnsLeft = turns(m) - m.log.length;
    const boost =
      m.energy[s] > 0 &&
      (attacking
        ? m.chances[s] === 1 || m.energy[s] >= remainingOwnAttacks(m, s)
        : m.chances[other] === 1 || m.energy[s] >= turnsLeft);
    return cards.map((card) => ({
      move: { card, boost },
      p: 1 / cards.length,
    }));
  },
};

// ---------- exact zero-sum solver (game value from home's view) ----------

/**
 * Solves a zero-sum matrix game (row player maximises) with the simplex method.
 * Returns optimal mixed strategies for both players and the game value.
 */
export function solveMatrixGame(a: number[][]) {
  const rows = a.length,
    cols = a[0].length;
  let min = Infinity;
  for (const r of a) for (const v of r) min = Math.min(min, v);
  const shift = 1 - min; // make every payoff >= 1
  // Column player's LP: max sum(y) s.t. A y <= 1, y >= 0
  const width = cols + rows + 1;
  const t: number[][] = [];
  for (let i = 0; i < rows; i++) {
    const r = new Array(width).fill(0);
    for (let j = 0; j < cols; j++) r[j] = a[i][j] + shift;
    r[cols + i] = 1;
    r[width - 1] = 1;
    t.push(r);
  }
  const obj = new Array(width).fill(0);
  for (let j = 0; j < cols; j++) obj[j] = -1;
  t.push(obj);
  const basis = Array.from({ length: rows }, (_, i) => cols + i);
  const eps = 1e-12;
  for (let guard = 0; guard < 500; guard++) {
    // Bland's rule: first improving column, avoids cycling
    let pc = -1;
    for (let j = 0; j < width - 1; j++)
      if (t[rows][j] < -eps) {
        pc = j;
        break;
      }
    if (pc < 0) break;
    let pr = -1,
      best = Infinity;
    for (let i = 0; i < rows; i++)
      if (t[i][pc] > eps) {
        const ratio = t[i][width - 1] / t[i][pc];
        if (
          ratio < best - eps ||
          (Math.abs(ratio - best) <= eps && basis[i] < basis[pr])
        ) {
          best = ratio;
          pr = i;
        }
      }
    if (pr < 0) throw Error("Unbeschränktes LP");
    const pv = t[pr][pc];
    for (let j = 0; j < width; j++) t[pr][j] /= pv;
    for (let i = 0; i <= rows; i++)
      if (i !== pr && Math.abs(t[i][pc]) > eps) {
        const f = t[i][pc];
        for (let j = 0; j < width; j++) t[i][j] -= f * t[pr][j];
      }
    basis[pr] = pc;
  }
  const total = t[rows][width - 1];
  const value = 1 / total - shift;
  const col = new Array(cols).fill(0);
  basis.forEach((b, i) => {
    if (b < cols) col[b] = t[i][width - 1] / total;
  });
  const row = Array.from(
    { length: rows },
    (_, i) => Math.max(0, t[rows][cols + i]) / total,
  );
  return { value, row, col };
}

/** Utility for home: win 1, draw 0, loss -1. */
const terminal = (m: Match) => {
  const w = winner(m);
  return w === null ? 0 : w === 0 ? 1 : -1;
};

const nashCache = new Map<
  string,
  { value: number; home: Choice[]; away: Choice[] }
>();

/** Frees the solver memory, e.g. between rule variants. */
export function clearCaches() {
  nashCache.clear();
}

export function nash(m: Match): {
  value: number;
  home: Choice[];
  away: Choice[];
} {
  const key = stateKey(m);
  const hit = nashCache.get(key);
  if (hit) return hit;
  const h = moves(m, 0),
    a = moves(m, 1);
  const pay = h.map((x) =>
    a.map((y) => {
      const n = step(m, x, y, key);
      return over(n) ? terminal(n) : nash(n).value;
    }),
  );
  const s = solveMatrixGame(pay);
  const res = {
    value: s.value,
    home: h.map((move, i) => ({ move, p: s.row[i] })).filter((c) => c.p > 1e-9),
    away: a.map((move, j) => ({ move, p: s.col[j] })).filter((c) => c.p > 1e-9),
  };
  nashCache.set(key, res);
  return res;
}

/** Game-theoretic optimum: unexploitable, never needs to guess the opponent. */
export const profi: Policy = {
  name: "Profi",
  choose: (m, s) => (s === 0 ? nash(m).home : nash(m).away),
};

/** Best response against a known opponent policy (reads and exploits it perfectly). */
export function ausbeuter(opponent: Policy): Policy {
  const cache = new Map<string, { value: number; move: Move }>();
  // value from the exploiter's own perspective
  const best = (m: Match, s: Side): { value: number; move: Move } => {
    const sk = stateKey(m);
    const key = s + "#" + sk;
    const hit = cache.get(key);
    if (hit) return hit;
    const other = (1 - s) as Side;
    const theirs = opponent.choose(m, other);
    let top = { value: -Infinity, move: moves(m, s)[0] };
    for (const mine of moves(m, s)) {
      let v = 0;
      for (const c of theirs) {
        const n =
          s === 0 ? step(m, mine, c.move, sk) : step(m, c.move, mine, sk);
        const u = over(n) ? terminal(n) * (s === 0 ? 1 : -1) : best(n, s).value;
        v += c.p * u;
      }
      if (v > top.value + 1e-12) top = { value: v, move: mine };
    }
    cache.set(key, top);
    return top;
  };
  return {
    name: "Ausbeuter gegen " + opponent.name,
    choose: (m, s) => [{ move: best(m, s).move, p: 1 }],
  };
}

/** Exact win/draw/loss probabilities for home plus expected goals of the rest of the match. */
export function evaluate(m: Match, home: Policy, away: Policy): Outcome {
  const cache = new Map<string, Outcome>();
  const go = (m: Match): Outcome => {
    if (over(m)) {
      const w = winner(m);
      return {
        win: +(w === 0),
        draw: +(w === null),
        loss: +(w === 1),
        goals: 0,
      };
    }
    const key = stateKey(m);
    const hit = cache.get(key);
    if (hit) return hit;
    const out: Outcome = { win: 0, draw: 0, loss: 0, goals: 0 };
    for (const x of home.choose(m, 0))
      for (const y of away.choose(m, 1)) {
        const p = x.p * y.p;
        if (!p) continue;
        const n = step(m, x.move, y.move, key);
        const r = go(n);
        out.win += p * r.win;
        out.draw += p * r.draw;
        out.loss += p * r.loss;
        out.goals += p * (r.goals + Number(n.log[n.log.length - 1].goal));
      }
    cache.set(key, out);
    return out;
  };
  return go(m);
}

export const allSlots: Slot[] = [0, 1, 2, 3];
