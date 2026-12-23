import { test } from "node:test";
import assert from "node:assert/strict";
import {
  fresh,
  validSave,
  draw,
  reward,
  grade,
  bonuses,
} from "../apps/web/src/club.ts";
import { defaultOrder } from "../packages/game-engine/index.ts";
test("Packs are single-use, resumable and contain three distinct cards including elite or better", () => {
  let c = fresh();
  for (let n = 0; n < 36; n++) {
    const next = draw(c, () => 0);
    assert.equal(next.packs, c.packs - 1);
    assert.equal(new Set(next.pending).size, 3);
    assert.ok(grade(next.pending[2]) >= 2);
    assert.ok(validSave(next));
    assert.equal(draw(next), next);
    c = reward({ ...next, pending: [] }, 0, "Union");
  }
  assert.ok(c.counts.every(Boolean));
  assert.equal(c.rivals[0].w, 36);
});
test("level rewards and signature progression", () => {
  let c = reward(reward(fresh(), 0), 0);
  assert.equal(c.packs, 5);
  assert.equal(c.xp, 150);
  c.counts[8] = 4;
  assert.equal(bonuses(c, 0, defaultOrder())[8], 4);
  assert.ok(!validSave({ ...c, counts: [1] }));
});
test("daily XP once on third finish, including level packs", () => {
  const a = reward(reward(fresh(), 1), 1);
  const b = reward(a, 2);
  assert.equal(b.xp, 165);
  assert.equal(b.packs, 6);
  assert.equal(reward(b, 2).xp, 200);
  assert.equal(
    reward({ ...b, daily: { day: "yesterday", games: 3 } }, 2).daily.games,
    1,
  );
  assert.ok(!validSave({ ...b, daily: null }));
});
import { preset, shapes } from "../apps/web/src/Formation.ts";
import { validOrder } from "../packages/game-engine/index.ts";
test("formations keep keeper and bench and change tactical assignments", () => {
  for (const id of [0, 1, 2]) {
    const orders = shapes.map((s) => preset(id, defaultOrder(), s));
    assert.ok(orders.every((o) => validOrder(o) && o[11] === 11));
    assert.equal(new Set(orders.map((o) => o.join())).size, 3);
  }
});
