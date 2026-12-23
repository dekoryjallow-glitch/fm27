import test from "node:test";
import assert from "node:assert/strict";
import {
  kickoff,
  assess,
  resolveTurn,
  explain,
  bot,
} from "../packages/game-engine/index.ts";
import type { Match, Move } from "../packages/game-types/index.ts";

const game = (): Match => ({ ...kickoff(0, 1), buildUp: true });
const go = (card: 0 | 1 | 2 | 3, zone: 0 | 1 | 2, boost = false): Move => ({
  card,
  boost,
  zone,
});

test("Aufbau: Zone ist Pflicht mit Schalter und verboten ohne", () => {
  assert.throws(() => assess(game(), { card: 0, boost: false }, go(0, 1)));
  assert.throws(() => assess(kickoff(0, 1), go(0, 1), go(0, 1)));
  assert.throws(() =>
    assess(game(), go(0, 1), { card: 0, boost: false, zone: 3 as 0 }),
  );
});

test("Aufbau macht klare Ausgänge knapp, aber dreht die Matrix nie", () => {
  const m = game();
  // Falsche 9 beats Manndeckung (2). Crowded centre: only a chance.
  assert.equal(assess(m, go(0, 1), go(0, 1)).power, 1);
  // Free centre: stays a goal.
  assert.equal(assess(m, go(0, 1), go(0, 0)).power, 2);
  // Not the favourite lane: no effect.
  assert.equal(assess(m, go(0, 0), go(0, 0)).power, 2);
  // Pressure on top of a won pairing stays a goal in the trap.
  assert.equal(assess(m, go(0, 1, true), go(0, 1)).power, 2);
  // Tief stehen stops Falsche 9 (0). Free centre: a chance.
  assert.equal(assess(m, go(0, 1), go(2, 0)).power, 1);
  assert.equal(assess(m, go(0, 1), go(2, 1)).power, 0);
  // Flügellauf likes both wings; Doppeln stops it (0), right is free.
  assert.equal(assess(m, go(1, 2), go(1, 0)).power, 1);
  assert.equal(assess(m, go(1, 1), go(1, 0)).power, 0);
  // A pure chance never moves.
  assert.equal(assess(m, go(0, 1), go(1, 1)).shift, 0);
  assert.equal(assess(m, go(0, 1), go(1, 0)).shift, 0);
});

test("Aufbau landet im Protokoll und in der Erklärung", () => {
  const m = resolveTurn(game(), go(0, 1), go(0, 1));
  const e = m.log[0];
  assert.equal(e.shift, -1);
  assert.equal(e.goal, false);
  assert.match(e.reason, /Verdichtung/);
  assert.match(explain(e).build, /Falle/);
  assert.equal(
    explain(
      resolveTurn(
        kickoff(0, 1),
        { card: 0, boost: false },
        { card: 0, boost: false },
      ).log[0],
    ).build,
    "",
  );
});

test("Bot wählt mit Aufbau immer eine gültige Zone", () => {
  let seed = 1;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let m = game();
  for (let n = 0; n < 6; n++) {
    const h = bot(m, 0, rnd),
      a = bot(m, 1, rnd);
    assert.ok([0, 1, 2].includes(h.zone!) && [0, 1, 2].includes(a.zone!));
    m = resolveTurn(m, h, a);
  }
  assert.equal(bot(kickoff(0, 1), 0, rnd).zone, undefined);
});

test("Ergebniszeile nennt nur die Paarung und den Abschluss", () => {
  const plain = kickoff(0, 1);
  // Steilpass beats Pressing.
  const won = resolveTurn(
    plain,
    { card: 2, boost: false },
    { card: 3, boost: false },
  );
  assert.equal(explain(won.log[0]).line, "Steilpass schlägt Pressing.");
  const shots = { ...kickoff(0, 1), skillShots: true };
  // Falsche 9 vs Doppeln is a pure chance; a missed finish says so.
  const miss = resolveTurn(
    shots,
    { card: 0, boost: false, skill: -1 },
    { card: 1, boost: false },
  );
  assert.equal(
    explain(miss.log[0]).line,
    "Taktisch ausgeglichen · Abschluss verzogen.",
  );
});
