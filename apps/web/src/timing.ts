import type { Skill } from "../../../packages/game-types/index.ts";

// Timing zones of the finishing moment, as shares of the goal bar width.
export const PERFECT = 0.07,
  OKAY = 0.2;
/** Grades a tap at position `at` against the zone centre `target` (both 0..1). */
export function grade(at: number, target: number): Skill {
  const gap = Math.abs(at - target);
  return gap <= PERFECT ? 1 : gap <= OKAY ? 0 : -1;
}
