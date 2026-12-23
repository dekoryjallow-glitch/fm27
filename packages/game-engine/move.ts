// "Spielzug": the CPU mode where you pass the move yourself. Pure rules, the
// random source is always passed in. Distances in metres: x across the pitch,
// y from the goal line that is being attacked.
import { teams } from "../game-data/index.ts";
import type { Id, Side } from "../game-types/index.ts";
import { levelOdds, type Level } from "./index.ts";

export type Spot = { x: number; y: number };
/** A player on the ball side. index points into the club's squad. */
export type Man = Spot & { index: number; slot: number };
export type Rng = () => number;
export const ATTACKS = 3;
export const PASSES = 2;
/** Startelf slots that take part: carrier, left, right, deep runner. */
export const RUNNERS = [6, 8, 10, 7] as const;
/** Startelf slots of the three outfield defenders. */
const DEFENDERS = [2, 1, 5] as const;
/** Goal mouth in pitch units, the space shots and dives are measured in. */
export const POSTS = [92, 148] as const;
export const CORNERS = [101, 120, 139] as const;

export type Setup = {
  teams: [Id, Id];
  orders: [number[], number[]];
  level: Level;
  /** Signature bonus of the home side per startelf slot. */
  bonus?: number[];
};
export type Attack = {
  side: Side;
  penalty: boolean;
  men: Man[];
  defenders: Spot[];
  carrier: number;
  passes: number;
};
export type Entry = { side: Side; text: string; goal: boolean };
export type Game = Setup & {
  score: [number, number];
  turn: number;
  log: Entry[];
};

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const dist = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);
const between = (rng: Rng, a: number, b: number) => a + rng() * (b - a);

export const newGame = (setup: Setup): Game => ({
  ...setup,
  score: [0, 0],
  turn: 0,
  log: [],
});
/** Rating of the player in a startelf slot, signature bonus included. */
export function rating(g: Setup, side: Side, slot: number) {
  const player = teams[g.teams[side]].players[g.orders[side][slot]];
  return player.skill + (side === 0 ? (g.bonus?.[slot] ?? 0) : 0);
}
/** Level score after three attacks each means a shootout. */
export const isPenalty = (turn: number) => turn >= 2 * ATTACKS;
export const isOver = (g: Game) =>
  g.turn >= 2 * ATTACKS && g.turn % 2 === 0 && g.score[0] !== g.score[1];

export function kickAttack(g: Game, rng: Rng): Attack {
  const side = (g.turn % 2) as Side;
  const man = (slot: number, x: number, y: number): Man => ({
    x,
    y,
    slot,
    index: g.orders[side][slot],
  });
  if (isPenalty(g.turn))
    return {
      side,
      penalty: true,
      men: [man(RUNNERS[(g.turn >> 1) % RUNNERS.length], 0, 11)],
      defenders: [],
      carrier: 0,
      passes: 0,
    };
  const at = [
    [between(rng, -3, 3), 29],
    [between(rng, -13, -9), between(rng, 17, 21)],
    [between(rng, 9, 13), between(rng, 15, 20)],
    [between(rng, -4, 4), between(rng, 9, 13)],
  ];
  return {
    side,
    penalty: false,
    men: at.map(([x, y], i) => man(RUNNERS[i], x, y)),
    defenders: [
      { x: between(rng, -8, -4), y: between(rng, 12, 15) },
      { x: between(rng, 4, 8), y: between(rng, 11, 14) },
      { x: between(rng, -2, 3), y: between(rng, 19, 23) },
    ],
    carrier: 0,
    passes: PASSES,
  };
}
/** Shot quality 0..1 of a runner: close, central, unmarked and good is better. */
export function quality(g: Game, a: Attack, i: number) {
  if (a.penalty) return 0.75;
  const man = a.men[i];
  const near = Math.min(...a.defenders.map((d) => dist(d, man)));
  const range = clamp(1 - (Math.hypot(man.x * 0.7, man.y) - 8) / 24, 0.08, 1);
  const shooter = rating(g, a.side, man.slot);
  const other = (1 - a.side) as Side;
  const marker =
    DEFENDERS.reduce((sum, slot) => sum + rating(g, other, slot), 0) /
    DEFENDERS.length;
  return clamp(
    range * clamp(near / 8, 0.35, 1) * (1 + (shooter - marker) * 0.02),
    0.06,
    0.95,
  );
}
export const word = (q: number) =>
  q > 0.6 ? "freie Bahn" : q > 0.33 ? "machbar" : "schwer";
export const receivers = (a: Attack) =>
  a.men.map((_, i) => i).filter((i) => i !== a.carrier);
/** The pass the other side expects: dangerous receivers are more likely. */
export function expected(g: Game, a: Attack, rng: Rng) {
  const list = receivers(a);
  const weights = list.map((i) => 0.15 + quality(g, a, i) ** 2);
  let roll = rng() * weights.reduce((x, y) => x + y, 0);
  return list.find((_, k) => (roll -= weights[k]) < 0) ?? list.at(-1)!;
}
const nearest = (a: Attack, spot: Spot) =>
  a.defenders.reduce(
    (best, d, i) => (dist(d, spot) < dist(a.defenders[best], spot) ? i : best),
    0,
  );
function drift(a: Attack, target: Spot, rng: Rng) {
  return a.defenders.map((d) => ({
    x: d.x + (target.x - d.x) * 0.22 + between(rng, -1, 1),
    y: d.y + (target.y - d.y) * 0.18,
  }));
}
export type Pass = {
  intercepted: boolean;
  /** Where the ball ends up. */
  ball: Spot;
  next: Attack;
};
/**
 * A pass to runner `to` while the other side bets on runner `read`. The nearest
 * defender moves into that lane (your own call when you defend: onto the man).
 */
export function pass(
  a: Attack,
  to: number,
  read: number,
  marking: boolean,
  rng: Rng,
): Pass {
  if (a.penalty || !a.passes || !receivers(a).includes(to))
    throw Error("Pass nicht erlaubt");
  const from = a.men[a.carrier],
    watched = a.men[read];
  const spot = marking
    ? { x: watched.x, y: watched.y + 2 }
    : { x: (from.x + watched.x) / 2, y: (from.y + watched.y) / 2 };
  const jumper = nearest(a, watched);
  const intercepted = to === read;
  const moved = intercepted ? a.defenders.map((d) => ({ ...d })) : drift(a, a.men[to], rng);
  moved[jumper] = spot;
  return {
    intercepted,
    ball: intercepted ? (marking ? { x: watched.x, y: watched.y } : spot) : a.men[to],
    next: {
      ...a,
      defenders: moved,
      carrier: intercepted ? a.carrier : to,
      passes: a.passes - 1,
    },
  };
}
/** The CPU shoots when it is free enough or has no pass left. */
export const cpuShoots = (g: Game, a: Attack) =>
  !a.passes || quality(g, a, a.carrier) > 0.62;
export type Shot = { target: number; y: number; dive: number; goal: boolean; saved: boolean };
/**
 * Resolve a shot. target and dive are goal positions, error 0..1 is how far the
 * timing missed. Good keepers reach further.
 */
export function shoot(
  g: Game,
  a: Attack,
  target: number,
  error: number,
  dive: number,
  rng: Rng,
): Shot {
  const q = quality(g, a, a.carrier);
  const spread = 1.5 + error * 16 + (1 - q) * 6;
  const y = target + between(rng, -spread, spread);
  const keeper = rating(g, (1 - a.side) as Side, 0);
  const reach = 9 + (1 - q) * 6 + (keeper - 80) * 0.25;
  const inside = y > POSTS[0] && y < POSTS[1];
  const saved = inside && Math.abs(y - dive) < reach;
  return { target, y, dive, goal: inside && !saved, saved };
}
const corner = (rng: Rng) => CORNERS[Math.floor(rng() * CORNERS.length)];
/** CPU keeper: a stronger CPU guesses your corner more often. */
export const cpuDive = (level: Level, target: number, rng: Rng) =>
  rng() < [0, 0.12, 0.25][level] ? target : corner(rng);
/** CPU finish: corner and timing error by level. */
export function cpuFinish(level: Level, rng: Rng) {
  const [perfect, miss] = levelOdds[level];
  const target = corner(rng),
    roll = rng();
  return { target, error: roll < perfect ? 0 : roll < perfect + miss ? 0.85 : 0.3 };
}
/** Book the result of the running attack and move on to the next one. */
export function close(g: Game, text: string, goal: boolean): Game {
  const side = (g.turn % 2) as Side;
  const score: [number, number] = [...g.score];
  if (goal) score[side]++;
  return { ...g, score, turn: g.turn + 1, log: [...g.log, { side, text, goal }] };
}
