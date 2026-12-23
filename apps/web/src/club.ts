import { teams, cards } from "../../../packages/game-data/index.ts";
export const indices = Array.from({ length: 36 }, (_, i) => i);
export const player = (i: number) => teams[Math.floor(i / 12)].players[i % 12];
export const grades = ["Basis", "Selten", "Elite", "Ikone"] as const;
export const grade = (i: number) =>
  player(i).skill === 84
    ? 3
    : player(i).skill >= 82
      ? 2
      : player(i).skill >= 80
        ? 1
        : 0;
export const rarity = (i: number) => grades[grade(i)];
export const tier = (copies: number) =>
  copies >= 4 ? 3 : copies >= 2 ? 2 : copies ? 1 : 0;
export function signature(i: number) {
  const slot = [0, 1, 2, 3, 5, 5, 6, 7, 8, 8, 10, 10][i % 12];
  return cards.flat().find((c) => c[4] === slot);
}
export type Rival = {
  name: string;
  w: number;
  d: number;
  l: number;
  friend: boolean;
};
export function dayKey(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].join("-");
}
export type ClubSave = {
  daily?: { day: string; games: number };
  xp: number;
  packs: number;
  counts: number[];
  pending: number[];
  record: [number, number, number];
  name: string;
  rivals: Rival[];
};
export function fresh(): ClubSave {
  return {
    xp: 0,
    packs: 2,
    counts: indices.map(() => 0),
    pending: [],
    record: [0, 0, 0],
    name: "Gast_" + Math.random().toString(36).slice(2, 7),
    rivals: [],
  };
}
const count = (v: unknown) =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
export function validSave(x: any): x is ClubSave {
  return (
    !!x &&
    count(x.xp) &&
    (x.daily === undefined ||
      (typeof x.daily?.day === "string" &&
        count(x.daily.games) &&
        x.daily.games <= 3)) &&
    count(x.packs) &&
    typeof x.name === "string" &&
    /^[A-Za-z0-9_]{3,20}$/.test(x.name) &&
    Array.isArray(x.counts) &&
    x.counts.length === 36 &&
    x.counts.every(count) &&
    Array.isArray(x.record) &&
    x.record.length === 3 &&
    x.record.every(count) &&
    Array.isArray(x.pending) &&
    [0, 3].includes(x.pending.length) &&
    x.pending.every((n: number) => indices.includes(n)) &&
    Array.isArray(x.rivals) &&
    x.rivals.every(
      (r: Rival) =>
        r &&
        typeof r.name === "string" &&
        typeof r.friend === "boolean" &&
        [r.w, r.d, r.l].every(count),
    )
  );
}
export function draw(c: ClubSave, rng = Math.random) {
  if (c.pending.length || !c.packs) return c;
  const counts = c.counts.slice(),
    picked: number[] = [];
  function add(pool: number[]) {
    const chosen = pool[Math.floor(rng() * pool.length)];
    picked.push(chosen);
    counts[chosen]++;
  }
  const fresh = indices.filter((i) => !counts[i]);
  add(fresh.length ? fresh : indices);
  add(indices.filter((i) => !picked.includes(i)));
  add(indices.filter((i) => grade(i) >= 2 && !picked.includes(i)));
  return {
    ...c,
    counts,
    packs: c.packs - 1,
    pending: picked.sort((a, b) => grade(a) - grade(b)),
  };
}
export const level = (xp: number) => 1 + Math.floor(xp / 150);
export function reward(
  c: ClubSave,
  /** 0 win, 1 draw, 2 loss (after the chance tiebreak). */
  k: 0 | 1 | 2,
  rival?: string,
) {
  const day = dayKey();
  const previous = c.daily?.day === day ? c.daily.games : 0;
  const daily = { day, games: Math.min(previous + 1, 3) };
  const xp = c.xp + [75, 50, 35][k] + (previous === 2 ? 30 : 0),
    record: ClubSave["record"] = [...c.record];
  record[k]++;
  let rivals = c.rivals.slice();
  if (rival) {
    const row = {
      ...(rivals.find((r) => r.name === rival) ?? {
        name: rival,
        w: 0,
        d: 0,
        l: 0,
        friend: false,
      }),
    };
    row[(["w", "d", "l"] as const)[k]]++;
    rivals = [row, ...rivals.filter((r) => r.name !== rival)].slice(0, 100);
  }
  return {
    ...c,
    daily,
    xp,
    record,
    rivals,
    packs: c.packs + 1 + level(xp) - level(c.xp),
  };
}
export function bonuses(c: ClubSave, id: number, order: number[]) {
  return order.map((j, slot) => {
    const i = id * 12 + j;
    const rank = tier(c.counts[i]);
    return rank && signature(i)?.[4] === slot ? rank + 1 : 0;
  });
}
