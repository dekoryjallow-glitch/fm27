// Exact strategy report: does better play win more often?
import { kickoff } from "../game-engine/index.ts";
import type { Id } from "../game-types/index.ts";
import { teams } from "../game-data/index.ts";
import {
  zufall,
  faustregel,
  profi,
  ausbeuter,
  evaluate,
  nash,
  type Outcome,
  type Policy,
} from "./strategies.ts";

const ids: Id[] = [0, 1, 2];
const pct = (x: number) => (100 * x).toFixed(1).padStart(5) + " %";

/** Average over all 9 team pairings and both sides, from the challenger's view. */
function duel(challenger: Policy, opponent: Policy) {
  const sum: Outcome = { win: 0, draw: 0, loss: 0, goals: 0 };
  let n = 0;
  for (const i of ids)
    for (const j of ids) {
      const asHome = evaluate(kickoff(i, j), challenger, opponent);
      const asAway = evaluate(kickoff(i, j), opponent, challenger);
      sum.win += asHome.win + asAway.loss;
      sum.draw += asHome.draw + asAway.draw;
      sum.loss += asHome.loss + asAway.win;
      sum.goals += asHome.goals + asAway.goals;
      n += 2;
    }
  return {
    win: sum.win / n,
    draw: sum.draw / n,
    loss: sum.loss / n,
    goals: sum.goals / n,
  };
}

const started = performance.now();
const rows: [string, Policy, Policy][] = [
  ["Zufall gegen Zufall (heutige CPU)", zufall, zufall],
  ["Faustregel gegen Zufall", faustregel, zufall],
  ["Profi gegen Zufall", profi, zufall],
  ["Ausbeuter gegen Zufall (Obergrenze)", ausbeuter(zufall), zufall],
  ["Profi gegen Faustregel", profi, faustregel],
  ["Profi gegen Profi", profi, profi],
];
console.log("Strategie-Vergleich (exakt, alle 9 Paarungen, beide Seiten)");
console.log(
  "                                        Sieg    Remis   Niederl.  Tore/Spiel",
);
for (const [label, a, b] of rows) {
  const r = duel(a, b);
  console.log(
    label.padEnd(36),
    pct(r.win),
    pct(r.draw),
    pct(r.loss),
    "   " + r.goals.toFixed(2),
  );
}

console.log(
  "\nHeimvorteil bei optimalem Spiel (Wert Sieg minus Niederlage für Heim):",
);
for (const i of ids)
  for (const j of ids)
    console.log(
      "  " + teams[i].short + " – " + teams[j].short + ":",
      nash(kickoff(i, j)).value.toFixed(3),
    );
console.log("\nRechenzeit", Math.round(performance.now() - started), "ms");
