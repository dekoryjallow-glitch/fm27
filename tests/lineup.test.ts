import test from "node:test";
import assert from "node:assert/strict";
import {
  kickoff,
  resolveTurn,
  defaultOrder,
  validOrder,
} from "../packages/game-engine/index.ts";
test("Kader ist eine vollständige Permutation mit festem Torwart", () => {
  const ok = defaultOrder();
  assert(validOrder(ok));
  for (const bad of [
    ok.slice(1),
    [1, 0, ...ok.slice(2)],
    [...ok.slice(0, 11), 10],
    [...ok.slice(0, 11), 12],
    [...ok.slice(0, 11), "11"],
    [...ok.slice(0, 11), 1.2],
    null,
    Array(12),
  ])
    assert(!validOrder(bad));
  assert.throws(() => kickoff(0, 1, [ok, ok.slice(1)]));
});
test("Personalwechsel entscheidet ein neutrales Angriffsduell und bleibt beim Anpfiff gespeichert", () => {
  const home = defaultOrder(),
    away = defaultOrder();
  const attack = { card: 0, boost: false } as const;
  const defense = { card: 1, boost: false } as const;
  assert.equal(resolveTurn(kickoff(0, 1), attack, defense).log[0].power, 1);
  home[8] = 7;
  home[7] = 8;
  const m = kickoff(0, 1, [home, away]);
  home[8] = 8;
  assert.equal(resolveTurn(m, attack, defense).score[0], 1);
});
test("Ein Bankspieler in der Abwehr ändert die Duellstärke", () => {
  const home = defaultOrder(),
    away = defaultOrder();
  away[1] = 11;
  away[11] = 1;
  const m = kickoff(1, 0, [home, away]);
  assert.equal(
    resolveTurn(m, { card: 0, boost: false }, { card: 1, boost: false })
      .score[0],
    1,
  );
});
