import test from "node:test";
import assert from "node:assert/strict";
import {
  kickoff,
  resolveTurn,
  available,
  bot,
  assess,
  prospect,
  skillMatters,
  explain,
  xg,
} from "../packages/game-engine/index.ts";
import { teams, matrix, cards } from "../packages/game-data/index.ts";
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
test("Abschluss-Moment nur mit Schalter und höchstens ein Punkt", () => {
  const m = kickoff(0, 1);
  // Ohne skillShots bleibt das Mehrspieler-Regelwerk unverändert.
  assert.throws(() => resolveTurn(m, { ...move(0), skill: 1 }, move(1)));
  assert.equal(
    resolveTurn(m, { ...move(0), skill: 0 }, move(1)).log[0].power,
    1,
  );
  const s = { ...m, skillShots: true };
  assert.throws(() => resolveTurn(s, { ...move(0), skill: 2 as 1 }, move(1)));
  // Falsche 9 gegen Doppeln: 1. Perfekter Abschluss macht daraus ein Tor.
  const hit = resolveTurn(s, { ...move(0), skill: 1 }, move(1));
  assert.equal(hit.log[0].power, 2);
  assert.equal(hit.log[0].skill, 1);
  assert.equal(hit.score[0], 1);
  // Verzogen: keine Chance mehr.
  const miss = resolveTurn(s, { ...move(0), skill: -1 }, move(1));
  assert.equal(miss.log[0].power, 0);
  assert.equal(miss.chances[0], 0);
  // Perfekt gegen Glanzparade hebt sich auf, Deckel bei ±1.
  assert.equal(
    resolveTurn(s, { ...move(0), skill: 1 }, { ...move(1), skill: 1 }).log[0]
      .power,
    1,
  );
  assert.equal(
    resolveTurn(s, { ...move(0), skill: 1 }, { ...move(1), skill: -1 }).log[0]
      .power,
    2,
  ); // Klare Lagen bleiben taktisch: Sieg (2) und Block (0) ignorieren das Timing.
  assert.equal(
    resolveTurn(s, { ...move(0), skill: -1 }, move(0)).log[0].power,
    2,
  );
  assert.equal(
    resolveTurn(s, { ...move(0), skill: 1 }, move(2)).log[0].power,
    0,
  );
});
test("assess entspricht der Auflösung ohne Abschluss", () => {
  const m = kickoff(2, 0);
  for (const i of [0, 1, 2, 3] as Slot[])
    for (const j of [0, 1, 2, 3] as Slot[]) {
      const x = assess(m, move(i, true), move(j));
      assert.equal(
        x.power,
        resolveTurn(m, move(i, true), move(j)).log[0].power,
      );
      assert.equal(skillMatters(x.power), x.power === 1);
    }
  assert.equal(prospect(m, 2), "goal");
  assert.equal(prospect(m, 1), "chance");
  assert.equal(prospect({ ...m, chances: [1, 0] }, 1), "goal");
  assert.equal(prospect(m, 0), "block");
});
test("Erklärung nennt die Karte, die laut Matrix gegriffen hätte", () => {
  const m = kickoff(0, 1);
  for (const i of [0, 1, 2, 3] as Slot[])
    for (const j of [0, 1, 2, 3] as Slot[]) {
      const e = resolveTurn(m, move(i), move(j)).log[0];
      const x = explain(e);
      assert.ok(x.why.length > 20);
      const winner = matrix.findIndex((row) => row[j] === 2);
      const stopper = matrix[i].findIndex((v) => v === 0);
      assert.ok(x.attackTip.includes(cards[0][winner][0]), x.attackTip);
      assert.ok(x.defenseTip.includes(cards[1][stopper][0]), x.defenseTip);
    }
});
test("Verzogene Chance zählt nicht für den Chancen-Entscheid", () => {
  const s = { ...kickoff(0, 1), skillShots: true };
  // Falsche 9 gegen Doppeln: 1. Verzogen macht daraus 0, also keine xG-Chance.
  assert.deepEqual(
    xg(resolveTurn(s, { ...move(0), skill: -1 }, move(1))),
    [0, 0],
  );
  assert.deepEqual(
    xg(resolveTurn(s, { ...move(0), skill: 1 }, move(1))),
    [1, 0],
  );
});
