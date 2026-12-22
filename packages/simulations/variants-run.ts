// Compares rule variants exactly: draws, goals and how much skill pays off.
import { kickoff, defaultOrder } from "../game-engine/index.ts";
import type { Id, Match, Rules } from "../game-types/index.ts";
import {
  zufall,
  profi,
  evaluate,
  nash,
  clearCaches,
  type Outcome,
  type Policy,
} from "./strategies.ts";

const variants: [string, Rules][] = [
  [
    "Regelwerk 0.2: 3 Angriffe, 3 Druck",
    { attacks: 3, energy: 3, tiebreak: "none" },
  ],
  [
    "3 Angriffe, 3 Druck, xG-Entscheid",
    { attacks: 3, energy: 3, tiebreak: "xg" },
  ],
  ["3 Angriffe, 1 Druck", { attacks: 3, energy: 1, tiebreak: "none" }],
  [
    "Regelwerk 0.3: 3 Angriffe, 1 Druck, xG-Entscheid",
    { attacks: 3, energy: 1, tiebreak: "xg" },
  ],
  [
    "3 Angriffe, 2 Druck, xG-Entscheid",
    { attacks: 3, energy: 2, tiebreak: "xg" },
  ],
  ["4 Angriffe, 3 Druck", { attacks: 4, energy: 3, tiebreak: "none" }],
  ["4 Angriffe, 2 Druck", { attacks: 4, energy: 2, tiebreak: "none" }],
  [
    "4 Angriffe, 3 Druck, xG-Entscheid",
    { attacks: 4, energy: 3, tiebreak: "xg" },
  ],
];
const only = process.argv[2];
const ids: Id[] = [0, 1, 2];
const order = (): [number[], number[]] => [defaultOrder(), defaultOrder()];
const pct = (x: number) => (100 * x).toFixed(1) + " %";

function duel(rules: Rules, a: Policy, b: Policy): Outcome {
  const sum = { win: 0, draw: 0, loss: 0, goals: 0 };
  for (const i of ids)
    for (const j of ids) {
      const h = evaluate(kickoff(i, j, order(), rules), a, b);
      const w = evaluate(kickoff(i, j, order(), rules), b, a);
      sum.win += h.win + w.loss;
      sum.draw += h.draw + w.draw;
      sum.loss += h.loss + w.win;
      sum.goals += h.goals + w.goals;
    }
  return {
    win: sum.win / 18,
    draw: sum.draw / 18,
    loss: sum.loss / 18,
    goals: sum.goals / 18,
  };
}

/** Optimal-play edge (win minus loss) for a side that keeps its pressure while the other has none. */
function pressureValue(rules: Rules) {
  let v = 0;
  for (const i of ids)
    for (const j of ids) {
      const m = kickoff(i, j, order(), rules);
      const withHome: Match = { ...m, energy: [rules.energy, 0] };
      const withAway: Match = { ...m, energy: [0, rules.energy] };
      v += nash(withHome).value - nash(withAway).value;
    }
  return v / 18;
}

const rows: string[][] = [];
for (const [label, rules] of variants) {
  if (only && !label.includes(only)) continue;
  const t = performance.now();
  clearCaches();
  const zz = duel(rules, zufall, zufall);
  const pz = duel(rules, profi, zufall);
  const pp = duel(rules, profi, profi);
  const pv = pressureValue(rules);
  const row = [
    label,
    pct(zz.draw),
    zz.goals.toFixed(2),
    pct(pz.win),
    pct(pz.draw),
    pct(pz.loss),
    pct(pp.draw),
    pp.goals.toFixed(2),
    (pv >= 0 ? "+" : "") + pv.toFixed(2),
  ];
  rows.push(row);
  console.log(
    row.join(" | "),
    " (" + Math.round((performance.now() - t) / 1000) + " s)",
  );
}
console.log(
  "\n| Variante | Remis Zufall | Tore Zufall | Profi–Zufall Sieg | Remis | Niederlage | Remis Profi–Profi | Tore Profi–Profi | Wert Druckpunkte |",
);
console.log("|---|---:|---:|---:|---:|---:|---:|---:|---:|");
for (const r of rows) console.log("| " + r.join(" | ") + " |");
