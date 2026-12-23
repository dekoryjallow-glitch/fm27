import {
  kickoff,
  resolveTurn,
  bot,
  turns,
  winner,
} from "../game-engine/index.ts";
import type { Id, Match, Skill } from "../game-types/index.ts";
let seed = 27;
const random = () =>
  (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const ids: Id[] = [0, 1, 2];
let total = 0,
  home = 0,
  goals = 0,
  draws = 0;
for (const i of ids)
  for (const j of ids) {
    let wins = 0,
      losses = 0;
    for (let n = 0; n < 2000; n++) {
      let m = kickoff(i, j);
      while (m.log.length < turns(m))
        m = resolveTurn(m, bot(m, 0, random), bot(m, 1, random));
      const w = winner(m);
      if (w === 0) {
        wins++;
        home++;
      } else if (w === 1) losses++;
      else draws++;
      goals += m.score[0] + m.score[1];
      total++;
    }
    console.log(i + " vs " + j, { wins, losses });
  }
console.log({ total, home, draws, goalsPerGame: goals / total });
// Abschluss-Moment (Beta): Heim spielt jede Chance mit derselben Timing-Note.
for (const skill of [-1, 0, 1] as Skill[]) {
  let wins = 0;
  for (let n = 0; n < 6000; n++) {
    let m: Match = { ...kickoff(0, 1), skillShots: true };
    while (m.log.length < turns(m))
      m = resolveTurn(m, { ...bot(m, 0, random), skill }, bot(m, 1, random));
    if (winner(m) === 0) wins++;
  }
  console.log("Abschluss " + skill, { winRate: +(wins / 6000).toFixed(3) });
}
// Drei-Takt-Angriff (Beta): Bots mit Zonenwahl gegen die Basis.
for (const buildUp of [false, true]) {
  let goals = 0,
    moments = 0;
  for (let n = 0; n < 6000; n++) {
    let m: Match = { ...kickoff(0, 1), buildUp };
    while (m.log.length < turns(m)) {
      m = resolveTurn(m, bot(m, 0, random), bot(m, 1, random));
      if (m.log.at(-1)!.power === 1) moments++;
    }
    goals += m.score[0] + m.score[1];
  }
  console.log("Aufbau " + (buildUp ? "an" : "aus"), {
    goalsPerGame: +(goals / 6000).toFixed(2),
    momentsPerGame: +(moments / 6000).toFixed(2),
  });
}
