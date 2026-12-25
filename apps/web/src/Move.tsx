import React, { useEffect, useReducer, useRef, useState } from "react";
import { Pitch, Player } from "./Replay";
import { Portrait } from "./Portrait";
import Shot from "./Shot";
import "./replay.css";
import "./move.css";
import { teams } from "../../../packages/game-data/index.ts";
import {
  newGame,
  kickAttack,
  duel,
  advance,
  GAIN,
  shoot,
  close,
  isOver,
  isPenalty,
  quality,
  receivers,
  cpuAnswer,
  cpuAction,
  cpuShoots,
  cpuDive,
  cpuFinish,
  word,
  ATTACKS,
  CORNERS,
  type Action,
  type Answer,
  type Attack,
  type Game,
  type Setup,
  type Spot,
} from "../../../packages/game-engine/move.ts";
import type { Side, Skill } from "../../../packages/game-types/index.ts";

type P = [number, number];
const lime = "#c5ff42",
  coral = "#ff7e72",
  gold = "#ffc953";
const tone = (q: number) => (q > 0.6 ? lime : q > 0.33 ? gold : coral);
// Engine metres to the game's pitch (attacking to the right) …
const toPitch = (m: Spot): P => [437 - m.y * 6.4, 120 + m.x * 7];
// … which is shown turned so that the goal is on top.
const toScreen = ([x, y]: P): P => [y, -x];
const clamp = (v: number) => Math.max(0, Math.min(1, v));

type Mode = "choose" | "busy" | "aim" | "timing" | "dive" | "result" | "end";
type View = {
  game: Game;
  attack: Attack;
  mode: Mode;
  ball: Spot;
  keeper: number;
  aim: number | null;
  flight: P | null;
  headline: string;
  why: string;
  /** What the last duel of this attack showed. */
  note: string;
};
function open(game: Game): View {
  const attack = kickAttack(game, Math.random);
  return {
    game,
    attack,
    mode: attack.penalty ? (attack.side ? "dive" : "aim") : "choose",
    ball: { ...attack.men[attack.carrier] },
    keeper: 120,
    aim: null,
    flight: null,
    headline: "",
    why: "",
    note: "",
  };
}

type Props = {
  setup: Setup;
  cue: (k: "kick" | "goal" | "save" | "lock" | "end") => void;
  reduced: boolean;
  /** Once per match, at the final whistle. */
  onFinish: (score: [number, number]) => void;
  prize: string;
  onRematch: () => void;
  onReward: () => void;
  onLeave: () => void;
};
export default function Move(props: Props) {
  const { setup, cue, reduced } = props;
  const view = useRef<View | null>(null);
  view.current ??= open(newGame(setup));
  const v = view.current;
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const [risk, setRisk] = useState<"pass" | "steil">("pass");
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const g = v.game,
    a = v.attack,
    mine = a.side === 0;
  const club = (side: Side) => teams[g.teams[side]];
  const player = (side: Side, index: number) => club(side).players[index];
  const shooter = () => player(a.side, v.attack.men[v.attack.carrier].index);

  function tween(ms: number, step: (k: number) => void) {
    const length = reduced ? 1 : ms;
    return new Promise<void>((done) => {
      const t0 = performance.now();
      const tick = (now: number) => {
        if (!alive.current) return;
        const k = clamp((now - t0) / length);
        step(k);
        redraw();
        if (k < 1) requestAnimationFrame(tick);
        else done();
      };
      requestAnimationFrame(tick);
    });
  }
  // Ball and players glide, so closing space stays visible.
  function glide(ball: Spot, next: Attack, ms: number) {
    const from = { ...v.ball },
      before = v.attack;
    // A beaten tackler leaves the pitch at once, so positions no longer pair up.
    const same = before.defenders.length === next.defenders.length;
    const between = <T extends Spot>(x: Spot, y: T, k: number): T => ({
      ...y,
      x: x.x + (y.x - x.x) * k,
      y: x.y + (y.y - x.y) * k,
    });
    return tween(ms, (k) => {
      v.ball = between(from, ball, k);
      v.attack = {
        ...before,
        men: next.men.map((m, i) => between(before.men[i], m, k)),
        defenders: same
          ? next.defenders.map((d, i) => between(before.defenders[i], d, k))
          : next.defenders,
      };
    });
  }
  function result(headline: string, why: string, goal: boolean) {
    v.game = close(v.game, headline, goal);
    Object.assign(v, { mode: "result", headline, why });
    cue(goal ? "goal" : "save");
    redraw();
  }
  async function contest(action: Action, answer: Answer) {
    if (v.mode !== "choose" || !v.attack.passes) return;
    v.mode = "busy";
    cue("kick");
    redraw();
    const d = duel(v.attack, action, answer, Math.random);
    await glide(d.ball, d.next, 420);
    v.attack = d.next;
    const did =
      action.kind === "dribble"
        ? "Dribbling"
        : action.kind === "steil"
          ? "Steilpass"
          : "Pass";
    if (d.lost)
      return result(
        answer.kind === "tackle"
          ? mine
            ? "Weggegrätscht"
            : "Grätsche sitzt"
          : mine
            ? "Abgefangen"
            : "Ball geholt",
        mine
          ? answer.kind === "tackle"
            ? "Die CPU ist in dein Dribbling gegrätscht."
            : action.kind === "steil"
              ? "Die CPU stand auf Abfangen. Das stoppt jeden Steilpass."
              : "Die CPU hat genau diesen Pass erwartet."
          : answer.kind === "tackle"
            ? "Du bist in das Dribbling gegrätscht."
            : "Du hast den " + did + " abgefangen.",
        false,
      );
    v.note = mine
      ? answer.kind === "tackle"
        ? "Grätsche ins Leere: ein Verteidiger ist raus."
        : did + " kommt an. Die CPU wollte abfangen."
      : answer.kind === "tackle"
        ? "Deine Grätsche ging ins Leere (" + did + "). Ein Mann fehlt dir."
        : "Die CPU spielte " + did + ". Daneben gelesen.";
    v.mode = !mine && cpuShoots(g, v.attack) ? "dive" : "choose";
    redraw();
  }
  // Attacking, i is your receiver. Defending, i is the man you expect.
  function choose(i: number) {
    if (mine)
      contest({ kind: risk, to: i }, cpuAnswer(g, v.attack, Math.random));
    else
      contest(cpuAction(g, v.attack, Math.random), {
        kind: "intercept",
        on: i,
      });
  }
  const dribble = () =>
    contest({ kind: "dribble" }, cpuAnswer(g, v.attack, Math.random));
  const tackle = () =>
    contest(cpuAction(g, v.attack, Math.random), { kind: "tackle" });
  // How good the shot would be if this runner got the ball this way.
  const promise = (i: number, gain: number) =>
    quality(
      g,
      {
        ...v.attack,
        men: v.attack.men.map((m, k) => (k === i ? advance(m, gain) : m)),
      },
      i,
    );
  function shootNow() {
    if (v.mode !== "choose") return;
    v.mode = "aim";
    redraw();
  }
  async function fire(target: number, error: number, dive: number) {
    v.mode = "busy";
    v.keeper = dive;
    cue("kick");
    const s = shoot(g, v.attack, target, error, dive, Math.random);
    const from = toPitch(v.ball);
    const to: P = [s.saved ? 430 : 449, s.y];
    await tween(460, (k) => {
      v.flight = [
        from[0] + (to[0] - from[0]) * k,
        from[1] + (to[1] - from[1]) * k,
      ];
    });
    result(
      s.goal ? "Tor!" : s.saved ? "Parade" : "Vorbei",
      s.goal
        ? shooter().name + " trifft."
        : s.saved
          ? "Der Torwart hat ihn."
          : "Knapp neben das Tor.",
      s.goal,
    );
  }
  function corner(k: number) {
    if (v.mode === "aim") {
      v.aim = CORNERS[k];
      v.mode = "timing";
      cue("lock");
      redraw();
    } else if (v.mode === "dive") {
      const f = cpuFinish(g.level, Math.random);
      fire(f.target, f.error, CORNERS[k]);
    }
  }
  const timed = (skill: Skill) =>
    fire(
      v.aim!,
      skill === 1 ? 0 : skill === 0 ? 0.3 : 0.85,
      cpuDive(g.level, v.aim!, Math.random),
    );
  function next() {
    if (isOver(v.game)) {
      v.mode = "end";
      cue("end");
      props.onFinish(v.game.score);
    } else view.current = open(v.game);
    window.scrollTo(0, 0);
    redraw();
  }

  // Camera moves in on the goal for the finish, like the replay does.
  const zoomed =
    v.mode === "aim" || v.mode === "timing" || v.mode === "dive" || !!v.flight;
  const [zoom, setZoom] = useState(0);
  useEffect(() => {
    const from = zoom,
      to = zoomed ? 1 : 0;
    if (from === to) return;
    let frame = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const k = clamp((now - t0) / (reduced ? 1 : 350));
      setZoom(from + (to - from) * k * (2 - k));
      if (k < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [zoomed]);
  const at = (wide: number, close: number) => wide + (close - wide) * zoom;
  const [left, top, width, height] = [
    at(8, 56),
    at(-468, -476),
    at(224, 128),
    at(250, 170),
  ];

  if (v.mode === "end") {
    const [own, other] = g.score;
    return (
      <>
        <h2>{club(own > other ? 0 : 1).name} gewinnt</h2>
        <p className="tiebreak">
          {own}:{other}
          {g.turn > 2 * ATTACKS ? " · im Elfmeterschießen" : ""}
        </p>
        <div className="xpbonus">{props.prize}</div>
        {g.log.map((e, i) => (
          <div className="log" key={i}>
            <small>
              {isPenalty(i) ? "11 m" : 15 * (i + 1) + "′"} ·{" "}
              {club(e.side).short}
            </small>
            <span>{e.side ? "CPU Angriff" : "Dein Angriff"}</span>
            <b>{e.text}</b>
          </div>
        ))}
        <button className="primary" onClick={props.onRematch}>
          Revanche
        </button>
        <button className="soft prizeOpen" onClick={props.onReward}>
          Belohnung öffnen
        </button>
        <button className="exit" onClick={props.onLeave}>
          Zur Lobby
        </button>
      </>
    );
  }

  // After a result the game has already moved on; show the attack that ended.
  const turn = v.mode === "result" ? g.turn - 1 : g.turn;
  const penalty = a.penalty;
  const picking = v.mode === "choose";
  const aiming = v.mode === "aim" || v.mode === "dive";
  const ball = toScreen(v.flight ?? toPitch(v.ball));
  const own = a.men[a.carrier];
  const task = picking
    ? mine
      ? "Dein Zug"
      : "Abwehren"
    : v.mode === "aim" || v.mode === "timing"
      ? "Abschluss"
      : v.mode === "dive"
        ? "Halten"
        : mine
          ? "Angreifen"
          : "Verteidigen";
  const hint = picking
    ? mine
      ? !a.passes
        ? "Kein Zweikampf mehr frei. Schieß!"
        : risk === "pass"
          ? "Pass: die CPU muss den Mann erraten. Dribbling: nur Grätsche."
          : "Steilpass: nah ans Tor, aber jedes Abfangen stoppt ihn."
      : "Mann antippen = abfangen. Grätsche = gegen Dribbling."
    : v.mode === "aim"
      ? "Ziel wählen. Danach stoppst du das Visier."
      : v.mode === "dive"
        ? "Wohin springt dein Torwart?"
        : "";
  return (
    <div className="move">
      <div className="board">
        {([0, 1] as const).map((i) => (
          <div key={i}>
            <small>
              {i ? "CPU" : "Du"} · {club(i).short}
            </small>
            <b>{g.score[i]}</b>
          </div>
        ))}
        <time>{isPenalty(turn) ? "11 m" : (turn + 1) * 15 + "′"}</time>
      </div>
      <div className="turn">
        <b>{task}</b>
        <small>
          {penalty
            ? "Elfmeterschießen"
            : (mine ? "Angriff " : "CPU Angriff ") +
              (Math.floor(turn / 2) + 1) +
              " / " +
              ATTACKS}
          {picking && ` · ${a.passes} ${a.passes === 1 ? "Duell" : "Duelle"}`}
        </small>
      </div>
      <div className="field">
        <svg
          viewBox={[left, top, width, height].join(" ")}
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label="Spielfeld"
        >
          <g transform="rotate(-90)">
            <Pitch id="move" />
          </g>
          {picking &&
            a.passes > 0 &&
            receivers(a).map((i) => (
              <path
                key={i}
                d={`M${toScreen(toPitch(own))}L${toScreen(toPitch(a.men[i]))}`}
                stroke={tone(quality(g, a, i))}
                strokeWidth="1.6"
                strokeDasharray="5 5"
              />
            ))}
          <g transform="rotate(-90)">
            {a.defenders.map((d, i) => (
              <Player
                key={"d" + i}
                at={toPitch(d)}
                to={toPitch(v.ball)}
                color={mine ? coral : lime}
                t={0}
                run={false}
              />
            ))}
            {a.men.map((m, i) => (
              <Player
                key={i}
                at={toPitch(m)}
                to={[449, 120]}
                color={mine ? lime : coral}
                t={0}
                run={false}
              />
            ))}
            <Player
              at={[428, v.keeper]}
              to={[150, 120]}
              color={gold}
              t={0}
              run={false}
              dive={v.keeper === 120 ? 0 : 1}
            />
            {v.aim !== null && v.mode !== "result" && (
              <circle
                cx={449}
                cy={v.aim}
                r="5"
                fill="none"
                stroke={lime}
                strokeWidth="2"
              />
            )}
          </g>
          {a.men.map((m, i) => {
            const [x, y] = toScreen(toPitch(m));
            return (
              <g key={i} onClick={() => i !== a.carrier && choose(i)}>
                <circle
                  cx={x}
                  cy={y}
                  r="22"
                  fill="transparent"
                  stroke={i === a.carrier ? "#fff" : "none"}
                  strokeWidth="1.2"
                  opacity=".8"
                />
                <text
                  x={x}
                  y={y + 22}
                  textAnchor="middle"
                  fill="#fff"
                  stroke="#020913"
                  strokeWidth="3"
                  paintOrder="stroke"
                  style={{
                    font: "700 8px ui-monospace,monospace",
                    letterSpacing: 0.8,
                    textTransform: "uppercase",
                  }}
                >
                  {player(a.side, m.index).name}
                </text>
              </g>
            );
          })}
          <g
            transform={`translate(${ball[0] + (v.flight ? 0 : 9)} ${ball[1] + (v.flight ? 0 : 3)})`}
            pointerEvents="none"
          >
            <circle r="4.6" fill="#fff" stroke="#192428" />
            <path d="M0 -2.2L2.1 -.7 1.3 1.7H-1.3L-2.1 -.7Z" fill="#14202c" />
          </g>
          {aiming &&
            [0, 1, 2].map((k) => (
              <rect
                key={k}
                x={91 + k * 19.4}
                y={-462}
                width="19.4"
                height="34"
                fill={lime}
                fillOpacity=".12"
                stroke={lime}
                strokeDasharray="3 3"
                strokeWidth=".8"
                onClick={() => corner(k)}
              />
            ))}
        </svg>
      </div>
      {v.mode === "result" ? (
        <>
          <article className="verdict" aria-live="polite">
            <h2>{v.headline}</h2>
            <p className="why">{v.why}</p>
          </article>
          <button className="primary" onClick={next}>
            {isOver(g)
              ? "Abpfiff"
              : g.turn === 2 * ATTACKS
                ? "Gleichstand · Elfmeterschießen →"
                : "Weiter →"}
          </button>
        </>
      ) : (
        <>
          {aiming ? (
            <div className="corners">
              {["Links", "Mitte", "Rechts"].map((label, k) => (
                <button className="soft" key={label} onClick={() => corner(k)}>
                  {label}
                </button>
              ))}
            </div>
          ) : (
            !penalty && (
              <div className="hand">
                {receivers(a).map((i) => {
                  const m = a.men[i],
                    q = mine ? promise(i, GAIN[risk]) : quality(g, a, i),
                    p = player(a.side, m.index);
                  return (
                    <button
                      key={i}
                      disabled={!picking || !a.passes}
                      onClick={() => choose(i)}
                    >
                      <div className="face">
                        <Portrait id={g.teams[a.side]} index={m.index} />
                      </div>
                      <small>
                        {p.number} · {p.role}
                      </small>
                      <b>{p.name}</b>
                      <span style={{ color: tone(q) }}>{word(q)}</span>
                    </button>
                  );
                })}
              </div>
            )
          )}
          {picking && v.note && <p className="duelNote">{v.note}</p>}
          <p className="hint">{hint}</p>
          {picking && mine && (
            <>
              {a.passes > 0 && (
                <div className="tabs" role="group" aria-label="Passart">
                  <button
                    aria-pressed={risk === "pass"}
                    onClick={() => setRisk("pass")}
                  >
                    Pass · sicher
                  </button>
                  <button
                    aria-pressed={risk === "steil"}
                    onClick={() => setRisk("steil")}
                  >
                    Steilpass · Risiko
                  </button>
                </div>
              )}
              <div className="duo actions">
                {a.passes > 0 && (
                  <button className="soft" onClick={dribble}>
                    Dribbling → {word(promise(a.carrier, GAIN.dribble))}
                  </button>
                )}
                <button className="primary" onClick={shootNow}>
                  Schießen · {word(quality(g, a, a.carrier))}
                </button>
              </div>
            </>
          )}
          {picking && !mine && a.passes > 0 && (
            <div className="duo actions">
              <button className="soft" onClick={tackle}>
                Grätsche gegen {player(a.side, own.index).name}
              </button>
            </div>
          )}
        </>
      )}
      <button
        className="exit"
        onClick={() => {
          if (confirm("Duell verlassen?")) props.onLeave();
        }}
      >
        Duell verlassen
      </button>
      {v.mode === "timing" && (
        <Shot
          key={g.turn}
          keeper={false}
          title={shooter().name}
          stakes={["Genau dorthin", "Streut leicht", "Streut stark"]}
          slow={reduced}
          onDone={timed}
        />
      )}
    </div>
  );
}
