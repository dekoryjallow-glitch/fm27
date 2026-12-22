import { teams, cards, matrix } from "../game-data/index.ts";
import type {
  Match,
  Id,
  Side,
  Move,
  Slot,
  Rules,
} from "../game-types/index.ts";
/** Rulebook 0.3.0: three attacks each, one pressure joker, chances decide a level score. */
export const defaultRules: Rules = { attacks: 3, energy: 1, tiebreak: "xg" };
/** Rulebook 0.2.0-a2, kept for balancing comparisons. */
export const classicRules: Rules = { attacks: 3, energy: 3, tiebreak: "none" };
/** Number of turns in this match (both sides together). */
export const turns = (m: Match) => 2 * (m.rules?.attacks ?? 3);
export const defaultOrder = () => Array.from({ length: 12 }, (_, i) => i);
export function validOrder(input: unknown): input is number[] {
  return (
    Array.isArray(input) &&
    input.length === 12 &&
    input[0] === 0 &&
    new Set(input).size === 12 &&
    Array.from(input).every((i) => Number.isInteger(i) && i >= 0 && i < 12)
  );
}
export function kickoff(
  home: Id,
  away: Id,
  orders: [number[], number[]] = [defaultOrder(), defaultOrder()],
  rules: Rules = defaultRules,
): Match {
  if (
    !Array.isArray(orders) ||
    orders.length !== 2 ||
    !validOrder(orders[0]) ||
    !validOrder(orders[1])
  )
    throw Error("Ungültige Aufstellung");
  if (![home, away].every((i) => Number.isInteger(i) && teams[i]))
    throw Error("Ungültiges Team");
  if (
    !rules ||
    ![3, 4].includes(rules.attacks) ||
    !Number.isInteger(rules.energy) ||
    rules.energy < 0 ||
    rules.energy > 8 ||
    !["none", "xg"].includes(rules.tiebreak)
  )
    throw Error("Ungültige Regeln");
  return {
    version: "0.3.0-a1",
    orders: [[...orders[0]], [...orders[1]]],
    teams: [home, away],
    score: [0, 0],
    chances: [0, 0],
    energy: [rules.energy, rules.energy],
    log: [],
    rules: { ...rules },
  };
}
export const attacking = (m: Match) => (m.log.length % 2) as Side;
export function available(m: Match, s: Side) {
  if (m.log.length >= turns(m)) return [];
  const used = m.log.map((e) => (e.attack === s ? e.off.card : e.def.card));
  const sameRole = used.filter((_, i) => i % 2 === m.log.length % 2);
  return ([0, 1, 2, 3] as Slot[]).filter((i) => !sameRole.includes(i));
}
export function resolveTurn(m: Match, home: Move, away: Move): Match {
  const moves = [home, away];
  for (const s of [0, 1] as const) {
    const a = moves[s];
    if (
      !a ||
      !available(m, s).includes(a.card) ||
      typeof a.boost !== "boolean" ||
      (a.boost && !m.energy[s])
    )
      throw Error("Zug nicht erlaubt");
  }
  const a = attacking(m),
    d = a === 0 ? 1 : 0,
    off = { ...moves[a] },
    def = { ...moves[d] };
  const first = cards[0][off.card],
    second = cards[1][def.card];
  const passer = teams[m.teams[a]].players[m.orders[a][first[4]]],
    stopper = teams[m.teams[d]].players[m.orders[d][second[4]]];
  const plus = m.soloBonus?.[a === 0 ? first[4] : second[4]] ?? 0;
  const attackValue = passer.skill + (a === 0 ? plus : 0);
  const defenseValue = stopper.skill + (d === 0 ? plus : 0);
  const diff = attackValue - defenseValue;
  const base = matrix[off.card][def.card];
  // Only a neutral tactical pairing can be decided by a large rating gap.
  const edge = base === 1 && Math.abs(diff) >= 6 ? Math.sign(diff) : 0;
  const power = base + edge + Number(off.boost) - Number(def.boost);
  const next: Match = {
    ...m,
    score: [...m.score],
    energy: [...m.energy],
    chances: [...m.chances],
    log: [...m.log],
  };
  next.energy[a] -= Number(off.boost);
  next.energy[d] -= Number(def.boost);
  const goal = power >= 2 || (power === 1 && next.chances[a] === 1);
  if (power === 1) next.chances[a] = 1 - next.chances[a];
  if (goal) next.score[a]++;
  const details = [
    base === 2
      ? first[0] + " schlägt " + second[0]
      : base === 0
        ? second[0] + " stoppt " + first[0]
        : "Taktisch ausgeglichen",
    plus
      ? "Signatur +" + plus + " für " + (a === 0 ? passer.name : stopper.name)
      : "",
    edge
      ? (edge > 0 ? passer.name : stopper.name) +
        " gewinnt das Duell (" +
        attackValue +
        " zu " +
        defenseValue +
        ")"
      : "",
    off.boost === def.boost
      ? ""
      : off.boost
        ? "Zusatzdruck im Angriff"
        : "Zusatzdruck in der Abwehr",
    power === 1 && goal ? "Zweite Chance verwandelt" : "",
  ];
  next.log.push({
    attack: a,
    off,
    def,
    base,
    edge,
    power,
    goal,
    reason: details.filter(Boolean).join(". ") + ".",
  });
  return next;
}
// RNG is provided only for bot decisions. The rules have no clock or RNG.
export function bot(m: Match, s: Side, random: () => number): Move {
  const options = available(m, s);
  if (!options.length) throw Error("Abpfiff");
  return {
    card: options[Math.floor(random() * options.length)],
    boost: random() < m.energy[s] / (turns(m) - m.log.length),
  };
}

/** Winner after the final whistle, or null for a draw. Applies the tiebreak rule. */
export function winner(m: Match): Side | null {
  const [a, b] = m.score;
  if (a !== b) return a > b ? 0 : 1;
  if (m.rules?.tiebreak === "xg") {
    const [x, y] = xg(m);
    if (x !== y) return x > y ? 0 : 1;
  }
  return null;
}
/** Chances created per side so far: every attack with power 1 or more, goals included. */
export function xg(m: Match): [number, number] {
  const n: [number, number] = [0, 0];
  for (const e of m.log) if (e.power >= 1) n[e.attack]++;
  return n;
}
/** Match result for one side: 0 win, 1 draw, 2 loss. */
export const outcome = (m: Match, s: Side): 0 | 1 | 2 => {
  const w = winner(m);
  return w === null ? 1 : w === s ? 0 : 2;
};
