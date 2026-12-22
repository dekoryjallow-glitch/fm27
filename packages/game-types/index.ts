export type Side = 0 | 1;
export type Id = 0 | 1 | 2;
export type Slot = 0 | 1 | 2 | 3;
export type Move = { card: Slot; boost: boolean };
export type Player = {
  name: string;
  number: number;
  role: string;
  skill: number;
};
export type Club = {
  name: string;
  short: string;
  style: string;
  shape: string;
  players: Player[];
};
export type Event = {
  attack: Side;
  off: Move;
  def: Move;
  base: number;
  edge: number;
  power: number;
  goal: boolean;
  reason: string;
};
/** Rule set of a match. The rulebook default is defaultRules in the engine. */
export type Rules = {
  /** Attacks per side. The match lasts twice as many turns. */
  attacks: 3 | 4;
  /** Pressure points per side for the whole match. */
  energy: number;
  /** "xg": a level score goes to the side with more chances (power >= 1). */
  tiebreak: "none" | "xg";
};
export type Match = {
  version: "0.3.0-a1";
  teams: [Id, Id];
  orders: [number[], number[]];
  score: [number, number];
  chances: [number, number];
  energy: [number, number];
  log: Event[];
  soloBonus?: number[];
  rules?: Rules;
};
