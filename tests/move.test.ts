import test from "node:test";
import assert from "node:assert/strict";
import {
  newGame,
  kickAttack,
  pass,
  shoot,
  close,
  isOver,
  isPenalty,
  quality,
  receivers,
  expected,
  cpuShoots,
  cpuDive,
  cpuFinish,
  CORNERS,
  RUNNERS,
  type Setup,
} from "../packages/game-engine/move.ts";
import { defaultOrder } from "../packages/game-engine/index.ts";

const setup: Setup = { teams: [0, 1], orders: [defaultOrder(), defaultOrder()], level: 1 };
function seeded(seed: number) {
  return () => ((seed = (seed * 48271) % 2147483647) - 1) / 2147483646;
}

test("Angriff nutzt die Startelf", () => {
  const order = defaultOrder();
  [order[6], order[11]] = [order[11], order[6]];
  const g = newGame({ ...setup, orders: [order, defaultOrder()] });
  const a = kickAttack(g, seeded(1));
  assert.deepEqual(a.men.map((m) => m.slot), [...RUNNERS]);
  assert.equal(a.men[0].index, 11);
  assert.equal(a.defenders.length, 3);
});

test("Nur der erwartete Pass wird abgefangen", () => {
  const a = kickAttack(newGame(setup), seeded(2));
  const [first, second] = receivers(a);
  assert.equal(pass(a, first, first, false, seeded(3)).intercepted, true);
  const open = pass(a, first, second, false, seeded(3));
  assert.equal(open.intercepted, false);
  assert.equal(open.next.carrier, first);
  assert.equal(open.next.passes, 1);
  assert.throws(() => pass(a, a.carrier, first, false, seeded(3)));
  assert.throws(() => pass({ ...a, passes: 0 }, first, second, false, seeded(3)));
});

test("Signaturbonus verbessert den Abschluss", () => {
  const plain = newGame(setup);
  const a = kickAttack(plain, seeded(4));
  a.men[1].y = 14;
  const bonus = Array(12).fill(0);
  bonus[a.men[1].slot] = 4;
  assert.ok(quality({ ...plain, bonus }, a, 1) > quality(plain, a, 1));
});

test("Genau in die freie Ecke ist ein Tor, der Torwart pariert seine Ecke", () => {
  const g = newGame(setup);
  const a = kickAttack(g, seeded(5));
  const still = () => 0.5;
  assert.equal(shoot(g, a, CORNERS[0], 0, CORNERS[2], still).goal, true);
  assert.equal(shoot(g, a, CORNERS[0], 0, CORNERS[0], still).saved, true);
});

test("Kein Remis: nach Gleichstand folgt Elfmeterschießen", () => {
  let g = newGame(setup);
  for (let i = 0; i < 6; i++) g = close(g, "x", false);
  assert.equal(isOver(g), false);
  assert.equal(isPenalty(g.turn), true);
  assert.equal(kickAttack(g, seeded(6)).passes, 0);
  g = close(g, "Tor", true);
  assert.equal(isOver(g), false);
  g = close(g, "Parade", false);
  assert.equal(isOver(g), true);
});

test("1000 Bot-Partien enden alle mit Sieger", () => {
  const rng = seeded(27);
  let goals = 0, attacks = 0, shootouts = 0;
  for (let n = 0; n < 1000; n++) {
    let g = newGame(setup);
    while (!isOver(g)) {
      assert.ok(g.turn < 100);
      let a = kickAttack(g, rng);
      let lost = false;
      while (!cpuShoots(g, a) && !lost) {
        const list = receivers(a);
        const p = pass(a, list[Math.floor(rng() * list.length)], expected(g, a, rng), false, rng);
        lost = p.intercepted;
        a = p.next;
      }
      let goal = false;
      if (!lost) {
        const f = cpuFinish(1, rng);
        goal = shoot(g, a, f.target, f.error, cpuDive(1, f.target, rng), rng).goal;
      }
      if (g.turn < 6) (attacks++, (goals += Number(goal)));
      if (g.turn === 6) shootouts++;
      g = close(g, "", goal);
    }
  }
  console.log("Bot-Partien: Tore je Angriff", (goals / attacks).toFixed(2), "Elfmeterschießen", shootouts / 1000);
  assert.ok(goals / attacks > 0.15 && goals / attacks < 0.6);
});
