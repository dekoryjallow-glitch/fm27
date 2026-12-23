import {
  teams,
  cards,
  matrix,
  insights,
  zones,
  lanes,
} from "../game-data/index.ts";
import type {
  Match,
  Id,
  Side,
  Move,
  Slot,
  Rules,
  Skill,
  Zone,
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
function check(m: Match, moves: Move[]) {
  for (const s of [0, 1] as const) {
    const a = moves[s];
    if (
      !a ||
      !available(m, s).includes(a.card) ||
      typeof a.boost !== "boolean" ||
      (a.boost && !m.energy[s]) ||
      (a.skill !== undefined &&
        (![-1, 0, 1].includes(a.skill) || (a.skill !== 0 && !m.skillShots))) ||
      (m.buildUp
        ? !([0, 1, 2] as unknown[]).includes(a.zone)
        : a.zone !== undefined)
    )
      throw Error("Zug nicht erlaubt");
  }
}
// Tactical state of a turn before the finishing moment. Pure and public
// only after both sides have locked their move.
export function assess(m: Match, home: Move, away: Move) {
  const moves = [home, away];
  check(m, moves);
  const a = attacking(m),
    d: Side = a === 0 ? 1 : 0,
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
  const tactic = base + edge + Number(off.boost) - Number(def.boost);
  const shift = buildShift(m, off, def, tactic);
  const power = tactic + shift;
  return {
    a,
    d,
    off,
    def,
    first,
    second,
    passer,
    stopper,
    plus,
    attackValue,
    defenseValue,
    base,
    edge,
    tactic,
    shift,
    power,
  };
}
/** Whether the attack card runs through one of its favourite lanes. */
export const inLane = (off: Move) =>
  off.zone !== undefined && lanes[off.card].includes(off.zone);
// Build-up: a favourite lane makes a clear outcome tight. A trap there turns
// a plain goal into a chance, a free lane turns a block into a chance. A
// chance stays, and the matrix direction never flips.
export function buildShift(m: Match, off: Move, def: Move, tactic: number) {
  if (!m.buildUp || !inLane(off)) return 0;
  if (off.zone === def.zone) return tactic >= 2 ? -1 : 0;
  return tactic <= 0 ? 1 : 0;
}
// What a given power yields for the attacker with the current chances.
export function prospect(m: Match, power: number) {
  const chance = m.chances[attacking(m)];
  return power >= 2 || (power === 1 && chance === 1)
    ? "goal"
    : power === 1
      ? "chance"
      : "block";
}
// Tactics create the chance, the finish converts it: the moment only counts
// for a pure chance (power 1). Clear wins and blocks stay tactical.
export const skillMatters = (power: number) => power === 1;
export function resolveTurn(m: Match, home: Move, away: Move): Match {
  const x = assess(m, home, away);
  const { a, d, off, def, first, second, passer, stopper, plus } = x;
  const { attackValue, defenseValue, base, edge, shift } = x;
  // Attacker finish minus keeper reaction, capped at one point.
  const skill = skillMatters(x.power)
    ? Math.max(-1, Math.min(1, (off.skill ?? 0) - (def.skill ?? 0)))
    : 0;
  const power = x.power + skill;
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
    shift < 0
      ? "Aufbau " + zones[off.zone!] + " lief in die Verdichtung"
      : shift > 0
        ? "Freier Raum " + zones[off.zone!]
        : "",
    off.boost === def.boost
      ? ""
      : off.boost
        ? "Zusatzdruck im Angriff"
        : "Zusatzdruck in der Abwehr",
    skill > 0
      ? (def.skill ?? 0) < 0
        ? "Torwart reagiert zu spät"
        : "Abschluss perfekt getroffen"
      : skill < 0
        ? (def.skill ?? 0) > 0
          ? "Glanzparade"
          : "Abschluss verzogen"
        : "",
    power === 1 && goal ? "Zweite Chance verwandelt" : "",
  ];
  const event: Match["log"][number] = {
    attack: a,
    off,
    def,
    base,
    edge,
    power,
    goal,
    reason: details.filter(Boolean).join(". ") + ".",
  };
  if (m.skillShots) event.skill = skill;
  if (m.buildUp) event.shift = shift;
  next.log.push(event);
  return next;
}
// Football reading of a resolved turn plus what would have worked instead.
export function explain(e: Match["log"][number]) {
  const attack = cards[0][e.off.card],
    defense = cards[1][e.def.card];
  const better = defense[3],
    stopper = attack[3];
  return {
    why: insights[e.off.card][e.def.card],
    attackTip:
      e.base === 2
        ? attack[0] + " war die richtige Lesart gegen " + defense[0] + "."
        : "Gegen " + defense[0] + " greift " + better + ".",
    defenseTip:
      e.base === 0
        ? defense[0] + " war die richtige Antwort auf " + attack[0] + "."
        : attack[0] + " stoppt man mit " + stopper + ".",
    build: buildText(e),
    line: summary(e),
  };
}
// One short tactical line for the verdict: the pairing, plus what the
// finishing moment or a second chance changed. Details stay in reason.
function summary(e: Match["log"][number]) {
  const attack = cards[0][e.off.card][0],
    defense = cards[1][e.def.card][0];
  const parts = [
    e.base === 2
      ? attack + " schlägt " + defense
      : e.base === 0
        ? defense + " stoppt " + attack
        : "Taktisch ausgeglichen",
  ];
  if (e.skill)
    parts.push(
      e.skill > 0
        ? (e.def.skill ?? 0) < 0
          ? "Torwart zu spät"
          : "Abschluss perfekt"
        : (e.def.skill ?? 0) > 0
          ? "Glanzparade"
          : "Abschluss verzogen",
    );
  if (e.power === 1 && e.goal) parts.push("zweite Chance verwandelt");
  return parts.join(" · ") + ".";
}
// Football reading of the build-up, empty when the match has none.
function buildText(e: Match["log"][number]) {
  if (e.shift === undefined || e.off.zone === undefined) return "";
  const attack = cards[0][e.off.card][0],
    lane = zones[e.off.zone],
    at = e.off.zone === 1 ? "in der Mitte" : lane;
  const tactic = e.power - e.shift - (e.skill ?? 0);
  if (e.shift < 0)
    return (
      "Die Abwehr hat " +
      (e.off.zone === 1 ? "die Mitte" : lane) +
      " verdichtet – " +
      attack +
      " lief in die Falle. Statt Tor nur eine Chance."
    );
  if (e.shift > 0)
    return (
      "Über " +
      lane +
      " war frei – " +
      attack +
      " kommt trotz Block zur Chance."
    );
  if (!inLane(e.off))
    return (
      "Über " +
      lane +
      " fehlt " +
      attack +
      " der Laufweg – der Aufbau ändert nichts."
    );
  const trap = e.off.zone === e.def.zone;
  if (tactic === 1)
    return (
      (trap ? "Die Abwehr stand " + at : "Freier Raum " + at) +
      ", aber die Chance war schon da – jetzt zählt der Abschluss."
    );
  return trap
    ? "Die Abwehr stand " + at + ", doch der Block hielt ohnehin."
    : "Freier Raum " + at + " – das Tor war ohnehin drin.";
}
// RNG is provided only for bot decisions. The rules have no clock or RNG.
export function bot(m: Match, s: Side, random: () => number): Move {
  const options = available(m, s);
  if (!options.length) throw Error("Abpfiff");
  const move: Move = {
    card: options[Math.floor(random() * options.length)],
    boost: random() < m.energy[s] / (turns(m) - m.log.length),
  };
  if (m.buildUp) move.zone = botZone(m, s, move.card, random);
  return move;
}
// Attack: favourite lane two times in three. Defence: crowd the lanes of
// the attack cards the opponent still holds. Public information only.
function botZone(m: Match, s: Side, card: Slot, random: () => number): Zone {
  const pick = (list: readonly number[]) =>
    list[Math.floor(random() * list.length)] as Zone;
  if (attacking(m) === s) {
    const own = lanes[card];
    return random() < 2 / 3
      ? pick(own)
      : pick([0, 1, 2].filter((z) => !own.includes(z)));
  }
  const open = available(m, attacking(m)).flatMap((c) =>
    lanes[c].map((z) => [z, 1 / lanes[c].length] as const),
  );
  let roll = random() * open.reduce((sum, [, w]) => sum + w, 0);
  for (const [z, w] of open) if ((roll -= w) < 0) return z as Zone;
  return 1;
}
/** CPU finishing strength: easy, normal, strong. */
export const levels = ["Leicht", "Normal", "Stark"] as const;
export type Level = 0 | 1 | 2;
/** Chances of a perfect and of a missed timing per CPU level. */
export const levelOdds: Record<Level, [number, number]> = {
  0: [0.1, 0.5],
  1: [0.25, 0.25],
  2: [0.45, 0.1],
};
/** Timing of the CPU in a finishing moment. Uses the bot RNG, never the rules. */
export function botSkill(level: Level, random: () => number): Skill {
  const [perfect, miss] = levelOdds[level] ?? levelOdds[1];
  const roll = random();
  return roll < perfect ? 1 : roll < perfect + miss ? -1 : 0;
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
