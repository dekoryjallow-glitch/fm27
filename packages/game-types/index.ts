export type Side = 0 | 1;
export type Id = 0 | 1 | 2;
export type Slot = 0 | 1 | 2 | 3;
export type Skill = -1 | 0 | 1;
/** Build-up lane: left, centre, right. */
export type Zone = 0 | 1 | 2;
// skill is only accepted when the match enables skill shots (CPU beta).
// zone is required exactly when the match enables the build-up (CPU beta).
export type Move = { card: Slot; boost: boolean; skill?: Skill; zone?: Zone };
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
  skill?: number;
  /** Build-up shift applied before the finishing moment. */
  shift?: number;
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
  /** CPU beta: a finishing moment may shift a pure chance by one. */
  skillShots?: boolean;
  /** CPU beta: build-up lanes can make a clear outcome tight. */
  buildUp?: boolean;
};
