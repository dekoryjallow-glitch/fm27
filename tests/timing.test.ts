import { test } from "node:test";
import assert from "node:assert/strict";
import { grade, OKAY, PERFECT } from "../apps/web/src/timing.ts";
import { botSkill, levelOdds } from "../packages/game-engine/index.ts";

test("Timing-Zonen: grün perfekt, hell solide, sonst verzogen", () => {
  assert.equal(grade(0.5, 0.5), 1);
  assert.equal(grade(0.5 + PERFECT - 0.001, 0.5), 1);
  assert.equal(grade(0.5 - PERFECT - 0.001, 0.5), 0);
  assert.equal(grade(0.5 + OKAY - 0.001, 0.5), 0);
  assert.equal(grade(0.5 + OKAY + 0.001, 0.5), -1);
  assert.equal(grade(0, 0.7), -1);
});

test("CPU-Stärke verteilt das Timing nach Stufe", () => {
  for (const level of [0, 1, 2] as const) {
    const [perfect, miss] = levelOdds[level];
    assert.equal(
      botSkill(level, () => perfect - 0.001),
      1,
    );
    assert.equal(
      botSkill(level, () => perfect + miss - 0.001),
      -1,
    );
    assert.equal(
      botSkill(level, () => 0.999),
      0,
    );
  }
  // Stronger levels hit more often and miss less.
  assert.ok(
    levelOdds[2][0] > levelOdds[1][0] && levelOdds[1][0] > levelOdds[0][0],
  );
  assert.ok(
    levelOdds[2][1] < levelOdds[1][1] && levelOdds[1][1] < levelOdds[0][1],
  );
});
