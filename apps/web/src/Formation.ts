import { teams } from "../../../packages/game-data/index.ts";
export const shapes = ["4-3-3", "3-5-2", "5-3-2"];
export function shapeFor(id: number) {
  try {
    const s = localStorage.getItem("f9.shape." + id);
    if (s && shapes.includes(s)) return s;
  } catch {}
  return teams[id].shape;
}
export function preset(id: number, order: number[], shape: string) {
  const priority =
    shape === "4-3-3"
      ? [8, 7, 10, 6, 5, 2, 1, 3]
      : shape === "5-3-2"
        ? [2, 1, 3, 5, 6, 8, 7, 10]
        : [6, 5, 7, 2, 8, 3, 10, 1];
  const sorted = order
    .slice(1, 11)
    .sort(
      (a, b) =>
        teams[id].players[b].skill - teams[id].players[a].skill || a - b,
    );
  const out = order.slice();
  [...priority, 4, 9].forEach((slot, i) => (out[slot] = sorted[i]));
  return out;
}
