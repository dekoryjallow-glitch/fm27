import test from "node:test";
import assert from "node:assert/strict";
import { kickoff, resolveTurn } from "../packages/game-engine/index.ts";
import {
  solveMatrixGame,
  evaluate,
  nash,
  zufall,
  faustregel,
  profi,
  ausbeuter,
} from "../packages/simulations/strategies.ts";

const close = (a: number, b: number, eps = 1e-9) =>
  assert(Math.abs(a - b) < eps, a + " ≠ " + b);
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

test("Solver: Schere-Stein-Papier ist gleichverteilt mit Wert 0", () => {
  const s = solveMatrixGame([
    [0, -1, 1],
    [1, 0, -1],
    [-1, 1, 0],
  ]);
  close(s.value, 0);
  s.row.forEach((p) => close(p, 1 / 3));
  s.col.forEach((p) => close(p, 1 / 3));
});

test("Solver: dominierte Züge erhalten keine Wahrscheinlichkeit", () => {
  const s = solveMatrixGame([
    [2, 3],
    [1, 0],
  ]);
  close(s.value, 2);
  assert.deepEqual(s.row.map(Math.round), [1, 0]);
  assert.deepEqual(s.col.map(Math.round), [1, 0]);
});

// A late position keeps the exact game tree small enough for a unit test.
const late = () => {
  let m = kickoff(0, 1);
  m = resolveTurn(m, { card: 0, boost: false }, { card: 2, boost: false });
  m = resolveTurn(m, { card: 1, boost: false }, { card: 3, boost: true });
  m = resolveTurn(m, { card: 1, boost: false }, { card: 1, boost: false });
  return m;
};

test("exakte Auswertung ist eine Wahrscheinlichkeitsverteilung", () => {
  for (const [a, b] of [
    [zufall, zufall],
    [faustregel, zufall],
    [profi, zufall],
  ] as const) {
    const r = evaluate(late(), a, b);
    close(r.win + r.draw + r.loss, 1);
    assert(r.goals >= 0);
  }
});

test("Profi-Strategien sind gültige Mischungen und unausbeutbar", () => {
  const m = late();
  const n = nash(m);
  close(sum(n.home.map((c) => c.p)), 1, 1e-6);
  close(sum(n.away.map((c) => c.p)), 1, 1e-6);
  // Against the equilibrium, even a perfect reader cannot beat the game value.
  const r = evaluate(m, ausbeuter(profi), profi);
  assert(r.win - r.loss <= n.value + 1e-6);
});

test("Ausbeuter ist mindestens so gut wie Profi gegen Zufall", () => {
  const m = late();
  const a = evaluate(m, ausbeuter(zufall), zufall);
  const p = evaluate(m, profi, zufall);
  assert(a.win - a.loss >= p.win - p.loss - 1e-9);
});
