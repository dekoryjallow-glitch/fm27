import test from "node:test";
import assert from "node:assert/strict";
import {
  kickoff,
  resolveTurn,
  available,
  bot,
} from "../packages/game-engine/index.ts";
import { teams, matrix } from "../packages/game-data/index.ts";
import { classicRules, defaultOrder } from "../packages/game-engine/index.ts";
import type { Slot } from "../packages/game-types/index.ts";
const move = (card: Slot, boost = false) => ({ card, boost });
test("36 Spieler und symmetrische Matrix", () => {
  assert.equal(
    new Set(teams.flatMap((c) => c.players.map((p) => p.name))).size,
    36,
  );
  for (const i of [0, 1, 2, 3]) {
    assert.deepEqual([...matrix[i]].sort(), [0, 1, 1, 2]);
    assert.deepEqual(matrix.map((row) => row[i]).sort(), [0, 1, 1, 2]);
  }
});
test("Falsche 9 schlägt Manndeckung, scheitert an Tiefe", () => {
  const m = kickoff(0, 1);
  assert.equal(resolveTurn(m, move(0), move(0)).score[0], 1);
  assert.equal(resolveTurn(m, move(0), move(2)).log[0].power, 0);
  assert.equal(m.log.length, 0);
});
test("zwei Chancen, getrennte Decks und kein doppelter Einsatz", () => {
  let m = resolveTurn(kickoff(0, 0), move(0), move(1));
  assert.equal(m.chances[0], 1);
  m = resolveTurn(m, move(0), move(0));
  assert.throws(() => resolveTurn(m, move(0), move(2)));
  m = resolveTurn(m, move(1), move(0));
  assert.equal(m.score[0], 1);
  assert.equal(m.chances[0], 0);
});
test("Druck und Abpfiff (Regelwerk 0.2 mit drei Druckpunkten)", () => {
  let m = kickoff(1, 2, [defaultOrder(), defaultOrder()], classicRules);
  for (let i = 0; i < 6; i++) {
    const x = move(available(m, 0)[0], i < 3),
      y = move(available(m, 1)[0]);
    if (i === 3) assert.throws(() => resolveTurn(m, move(x.card, true), y));
    const n = resolveTurn(m, x, y);
    assert.deepEqual(n, resolveTurn(m, x, y));
    m = n;
  }
  assert.equal(m.energy[0], 0);
  assert.throws(() => bot(m, 1, Math.random));
  assert.throws(() => resolveTurn(m, move(3), move(3)));
});

test("Regelwerk 0.3: ein Druckpunkt pro Team", () => {
  let m = kickoff(0, 1);
  assert.deepEqual(m.energy, [1, 1]);
  m = resolveTurn(m, move(0, true), move(0));
  assert.equal(m.energy[0], 0);
  assert.throws(() => resolveTurn(m, move(1, true), move(1)));
  assert.equal(resolveTurn(m, move(1), move(1, true)).energy[1], 0);
});
