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
    c = reward({ ...next, pending: [] }, 1, 0, "Union");
  }
  assert.ok(c.counts.every(Boolean));
  assert.equal(c.rivals[0].w, 36);
});
test("level rewards and signature progression", () => {
  let c = reward(reward(fresh(), 2, 1), 2, 1);
  assert.equal(c.packs, 5);
  assert.equal(c.xp, 150);
  c.counts[8] = 4;
  assert.equal(bonuses(c, 0, defaultOrder())[8], 4);
  assert.ok(!validSave({ ...c, counts: [1] }));
});
