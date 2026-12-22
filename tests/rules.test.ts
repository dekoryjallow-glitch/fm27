import test from "node:test";
import assert from "node:assert/strict";
import {
  kickoff,
  resolveTurn,
  available,
  turns,
  winner,
  defaultOrder,
} from "../packages/game-engine/index.ts";
import type { Match, Rules, Slot } from "../packages/game-types/index.ts";

const move = (card: Slot, boost = false) => ({ card, boost });
const orders = (): [number[], number[]] => [defaultOrder(), defaultOrder()];
const play = (m: Match) => {
  while (available(m, 0).length)
    m = resolveTurn(m, move(available(m, 0)[0]), move(available(m, 1)[0]));
  return m;
};

test("Standard ist Regelwerk 0.3: 3 Angriffe, 1 Druck, xG-Entscheid", () => {
  const m = kickoff(0, 1);
  assert.deepEqual(m.rules, { attacks: 3, energy: 1, tiebreak: "xg" });
  assert.equal(m.version, "0.3.0-a1");
  assert.equal(turns(m), 6);
  assert.deepEqual(m.energy, [1, 1]);
  assert.equal(play(m).log.length, 6);
});

test("ungültige Regeln werden abgelehnt", () => {
  for (const bad of [
    { attacks: 5, energy: 1, tiebreak: "xg" },
    { attacks: 3, energy: -1, tiebreak: "xg" },
    { attacks: 3, energy: 1, tiebreak: "elfmeter" },
  ])
    assert.throws(() => kickoff(0, 1, orders(), bad as unknown as Rules));
});

test("vier Angriffe verlängern das Match auf acht Züge", () => {
  const rules: Rules = { attacks: 4, energy: 2, tiebreak: "none" };
  const m = kickoff(0, 1, orders(), rules);
  assert.deepEqual(m.energy, [2, 2]);
  assert.equal(turns(m), 8);
  const end = play(m);
  assert.equal(end.log.length, 8);
  assert.throws(() => resolveTurn(end, move(0), move(0)));
});

test("xG-Entscheid: bei Gleichstand gewinnt die Seite mit mehr Chancen", () => {
  const rules: Rules = { attacks: 3, energy: 3, tiebreak: "xg" };
  const base = kickoff(0, 0, orders(), rules);
  const event = (attack: 0 | 1, power: number, goal: boolean) => ({
    ...base.log[0],
    attack,
    off: move(0),
    def: move(0),
    base: power,
    edge: 0,
    power,
    goal,
    reason: "",
  });
  const m: Match = {
    ...base,
    score: [1, 1],
    log: [
      event(0, 2, true),
      event(1, 2, true),
      event(0, 1, false),
      event(1, 0, false),
      event(0, 0, false),
      event(1, 0, false),
    ],
  };
  assert.equal(winner(m), 0);
  assert.equal(winner({ ...m, rules: undefined }), null);
  assert.equal(winner({ ...m, score: [1, 2] }), 1);
});
