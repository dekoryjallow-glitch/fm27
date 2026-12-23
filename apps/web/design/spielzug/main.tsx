// Playable mockup "Spielzug selbst spielen" in the look of the game. Not part of the app.
import React, { useEffect, useReducer, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "../../src/style.css";
import "./mockup.css";
import { Pitch, Player } from "../../src/Replay";
import { Portrait } from "../../src/Portrait";
import Shot from "../../src/Shot";
import { teams } from "../../../../packages/game-data/index.ts";
import type { Skill } from "../../../../packages/game-types/index.ts";

type P = [number, number];
type Man = { x: number; y: number; n: number };
type Mode = "choose" | "busy" | "aim" | "timing" | "dive" | "result";
const lime = "#c5ff42", coral = "#ff7e72", gold = "#ffc953";
const SQUAD = [[6, 8, 10, 7], [7, 8, 9, 10]]; // carrier, left, right, deep
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
// x: metres across, y: metres from the goal line. Pitch space of the game, attacking to the right.
const toPitch = (m: { x: number; y: number }): P => [437 - m.y * 6.4, 120 + m.x * 7];
// The pitch is shown rotated so the goal is on top: screen = (pitchY, -pitchX).
const toScreen = ([x, y]: P): P => [y, -x];

function fresh() {
  return {
    score: [0, 0], turn: 0, side: 0, mode: "choose" as Mode, carrier: 0, passes: 2,
    men: [] as Man[], defs: [] as { x: number; y: number }[], ball: { x: 0, y: 29 },
    keeper: 120, q: 0.5, aim: null as P | null, flight: null as P | null,
    headline: "", why: "", note: "", over: false, log: [] as { side: number; text: string; goal: boolean }[],
  };
}
type State = ReturnType<typeof fresh>;
const penalties = (s: State) => s.turn >= 6;
function quality(s: State, m: { x: number; y: number }) {
  const near = Math.min(...s.defs.map((d) => dist(d, m)));
  const range = clamp(1 - (Math.hypot(m.x * 0.7, m.y) - 8) / 24, 0.08, 1);
  return clamp(range * clamp(near / 8, 0.35, 1), 0.06, 0.95);
}
const word = (q: number) => (q > 0.6 ? "freie Bahn" : q > 0.33 ? "machbar" : "schwer");
const tone = (q: number) => (q > 0.6 ? lime : q > 0.33 ? gold : coral);
const others = (s: State) => [0, 1, 2, 3].filter((i) => i !== s.carrier);
function weighted<T>(list: T[], w: number[]) {
  let r = Math.random() * w.reduce((a, b) => a + b, 0);
  return list.find((_, i) => (r -= w[i]) < 0) ?? list[list.length - 1];
}
function setup(s: State) {
  s.side = s.turn % 2;
  Object.assign(s, { keeper: 120, aim: null, flight: null, headline: "", why: "", carrier: 0, passes: 2, mode: "choose" });
  if (penalties(s)) {
    s.men = [{ x: 0, y: 11, n: SQUAD[s.side][3] }];
    s.defs = [];
    s.ball = { ...s.men[0] };
    s.q = 0.75;
    s.mode = s.side ? "dive" : "aim";
    return;
  }
  const at = [[rnd(-3, 3), 29], [rnd(-13, -9), rnd(17, 21)], [rnd(9, 13), rnd(15, 20)], [rnd(-4, 4), rnd(9, 13)]];
  s.men = at.map(([x, y], i) => ({ x, y, n: SQUAD[s.side][i] }));
  s.defs = [
    { x: rnd(-8, -4), y: rnd(12, 15) },
    { x: rnd(4, 8), y: rnd(11, 14) },
    { x: rnd(-2, 3), y: rnd(19, 23) },
  ];
  s.ball = { ...s.men[0] };
}
function start() {
  const s = fresh();
  setup(s);
  return s;
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
function tween(ms: number, step: (k: number) => void) {
  return new Promise<void>((done) => {
    const t0 = performance.now();
    const tick = (now: number) => {
      const k = clamp((now - t0) / ms);
      step(k);
      k < 1 ? requestAnimationFrame(tick) : done();
    };
    requestAnimationFrame(tick);
  });
}

function App() {
  const state = useRef<State>(null as any);
  state.current ??= start();
  const [, render] = useReducer((n: number) => n + 1, 0);
  const s = state.current;
  const name = (side: number, n: number) => teams[side].players[n].name;

  function finish(headline: string, why: string, goal: boolean) {
    if (goal) s.score[s.side]++;
    s.log.push({ side: s.side, text: headline, goal });
    const n = s.turn + 1;
    s.over = n >= 6 && n % 2 === 0 && s.score[0] !== s.score[1];
    Object.assign(s, { headline, why, mode: "result" });
    render();
  }
  async function move(from: { x: number; y: number }, to: { x: number; y: number }, ms: number) {
    const a = { ...from };
    await tween(ms, (k) => {
      s.ball = { x: a.x + (to.x - a.x) * k, y: a.y + (to.y - a.y) * k };
      render();
    });
  }
  // Defenders glide towards their new spot, visibly closing space.
  function shiftDefs(target: { x: number; y: number }, jumper?: { x: number; y: number }, to?: { x: number; y: number }) {
    const from = s.defs.map((d) => ({ ...d }));
    const goal = s.defs.map((d) =>
      d === jumper && to ? { ...to } : { x: d.x + (target.x - d.x) * 0.22 + rnd(-1, 1), y: d.y + (target.y - d.y) * 0.18 },
    );
    return tween(380, (k) => {
      s.defs.forEach((d, i) => Object.assign(d, { x: from[i].x + (goal[i].x - from[i].x) * k, y: from[i].y + (goal[i].y - from[i].y) * k }));
      render();
    });
  }
  const nearest = (m: { x: number; y: number }) => s.defs.reduce((a, b) => (dist(a, m) < dist(b, m) ? a : b));
  const danger = () => others(s).map((j) => 0.15 + quality(s, s.men[j]) ** 2);
  async function passTo(i: number) {
    s.mode = "busy"; s.note = "Pass …"; render();
    const from = s.men[s.carrier], to = s.men[i];
    // The defence secretly jumps one lane, preferring the more dangerous receiver.
    const jump = weighted(others(s), danger());
    const lane = { x: (from.x + s.men[jump].x) / 2, y: (from.y + s.men[jump].y) / 2 };
    const defence = shiftDefs(to, nearest(s.men[jump]), lane);
    if (jump === i) {
      await move(from, lane, 380);
      return finish("Abgefangen", "Die CPU hat genau diesen Pass erwartet.", false);
    }
    await Promise.all([move(from, to, 420), defence]);
    s.carrier = i; s.passes--; s.mode = "choose"; render();
  }
  async function cover(i: number) {
    s.mode = "busy"; s.note = "…"; render();
    const from = s.men[s.carrier];
    const pick = weighted(others(s), danger());
    await shiftDefs(s.men[i], nearest(s.men[i]), { x: s.men[i].x, y: s.men[i].y + 2 });
    if (pick === i) {
      await move(from, s.men[i], 380);
      return finish("Ball geholt", "Richtig gelesen. Du hast den Pass abgefangen.", false);
    }
    await move(from, s.men[pick], 420);
    s.carrier = pick; s.passes--;
    const q = quality(s, s.men[pick]);
    if (!s.passes || q > 0.62) { s.q = q; s.mode = "dive"; } else s.mode = "choose";
    render();
  }
  function shootNow() {
    s.q = quality(s, s.men[s.carrier]); s.mode = "aim"; render();
  }
  const corner = [101, 120, 139];
  async function shoot(target: number, err: number, dive: number) {
    s.mode = "busy"; s.note = "Schuss …"; s.keeper = dive; render();
    const spread = 2 + err * 24 + (1 - s.q) * 9;
    const y = target + rnd(-spread, spread);
    const from = toPitch(s.ball);
    const inside = y > 92 && y < 148;
    const saved = inside && Math.abs(y - dive) < 9 + (1 - s.q) * 6;
    const to: P = [saved ? 430 : 449, y];
    await tween(460, (k) => {
      s.flight = [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k];
      render();
    });
    await wait(250);
    const goal = inside && !saved;
    finish(goal ? "Tor!" : saved ? "Parade" : "Vorbei",
      goal ? name(s.side, s.men[s.carrier].n) + " trifft." : saved ? "Der Torwart hat ihn." : "Knapp neben das Tor.", goal);
  }
  function tapGoal(third: number) {
    if (s.mode === "aim") { s.aim = [449, corner[third]]; s.mode = "timing"; render(); }
    else if (s.mode === "dive") shoot(corner[Math.floor(Math.random() * 3)], rnd(0.05, 0.45), corner[third]);
  }
  const timed = (skill: Skill) =>
    shoot(s.aim![1], skill === 1 ? 0 : skill === 0 ? 0.3 : 0.85, weighted(corner, [1, 1, 1]));
  function next() {
    if (s.over) state.current = start();
    else { s.turn++; setup(s); }
    render();
  }

  const zoomed = s.mode === "aim" || s.mode === "timing" || s.mode === "dive" || !!s.flight;
  const [zoom, setZoom] = useState(0);
  useEffect(() => {
    const from = zoom, to = zoomed ? 1 : 0;
    if (from === to) return;
    let frame = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const k = clamp((now - t0) / 350);
      setZoom(from + (to - from) * k * (2 - k));
      if (k < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [zoomed]);
  const mix = (a: number, b: number) => a + (b - a) * zoom;
  const view = [mix(8, 56), mix(-468, -476), mix(224, 128), mix(250, 170)].join(" ");

  const mine = s.side === 0;
  const picking = s.mode === "choose";
  const at = toScreen(s.flight ?? toPitch(s.ball));
  const task =
    s.mode === "choose" ? (mine ? "Passen" : "Zustellen")
    : s.mode === "aim" || s.mode === "timing" ? "Abschluss"
    : s.mode === "dive" ? "Halten"
    : mine ? "Angreifen" : "Verteidigen";
  const hint =
    s.mode === "choose" && mine ? (s.passes ? "Die Abwehr springt in einen Passweg, am liebsten zum gefährlichsten Mann." : "Keine Pässe mehr. Schieß!")
    : s.mode === "choose" ? "Wen spielt die CPU an? Tippe ihn an und stell ihn zu."
    : s.mode === "aim" ? "Tippe ins Tor, wohin du schießt."
    : s.mode === "dive" ? "Tippe ins Tor, wohin dein Torwart springt."
    : s.mode === "busy" ? s.note : "";
  const minute = penalties(s) ? "11 m" : (s.turn + 1) * 15 + "′";
  const q = s.men[s.carrier] ? quality(s, s.men[s.carrier]) : 0;

  return (
    <main className="mock">
      <header className="top">
        <div className="brand"><img className="logo" src="logo.svg" alt="Falsche 9" /></div>
        <span className="tag">Mockup</span>
      </header>
      <div className="board">
        {[0, 1].map((i) => (
          <div key={i}>
            <small>{i ? "CPU · " : "Du · "}{teams[i].short}</small>
            <b>{s.score[i]}</b>
          </div>
        ))}
        <time>{minute}</time>
      </div>
      <div className="turn">
        <b>{task}</b>
        <small>
          {penalties(s) ? "Elfmeterschießen" : (mine ? "Dein Angriff " : "CPU Angriff ") + (Math.floor(s.turn / 2) + 1) + " / 3"}
          {picking && ` · noch ${s.passes} ${s.passes === 1 ? "Pass" : "Pässe"}`}
        </small>
      </div>
      <div className="field">
        <svg viewBox={view} preserveAspectRatio="xMidYMid meet">
          <g transform="rotate(-90)">
            <Pitch id="m" />
          </g>
          {picking && others(s).map((i) => {
            const a = toScreen(toPitch(s.men[s.carrier])), b = toScreen(toPitch(s.men[i]));
            return <path key={i} d={`M${a}L${b}`} stroke={tone(quality(s, s.men[i]))} strokeWidth="1.6" strokeDasharray="5 5" />;
          })}
          <g transform="rotate(-90)">
            {s.defs.map((d, i) => <Player key={"d" + i} at={toPitch(d)} to={toPitch(s.ball)} color={mine ? coral : lime} t={0} run={false} />)}
            {s.men.map((m, i) => <Player key={i} at={toPitch(m)} to={[449, 120]} color={mine ? lime : coral} t={0} run={false} />)}
            <Player at={[428, s.keeper]} to={[150, 120]} color={gold} t={0} run={false} dive={s.keeper === 120 ? 0 : 1} />
            {s.aim && s.mode !== "result" && <circle cx={s.aim[0]} cy={s.aim[1]} r="5" fill="none" stroke={lime} strokeWidth="2" />}
          </g>
          {s.men.map((m, i) => {
            const [x, y] = toScreen(toPitch(m));
            return (
              <g key={i} onPointerDown={() => picking && s.passes && i !== s.carrier && (mine ? passTo(i) : cover(i))}>
                <circle cx={x} cy={y} r="22" fill="transparent" stroke={i === s.carrier ? "#fff" : "none"} strokeWidth="1.2" opacity=".8" />
                <text x={x} y={y + 22} textAnchor="middle" fill="#fff" stroke="#020913" strokeWidth="3" paintOrder="stroke"
                  style={{ font: "700 8px ui-monospace,monospace", letterSpacing: 0.8, textTransform: "uppercase" }}>{name(s.side, m.n)}</text>
              </g>
            );
          })}
          <g transform={`translate(${at[0] + (s.flight ? 0 : 9)} ${at[1] + (s.flight ? 0 : 3)})`} pointerEvents="none">
            <circle r="4.6" fill="#fff" stroke="#192428" />
            <path d="M0 -2.2L2.1 -.7 1.3 1.7H-1.3L-2.1 -.7Z" fill="#14202c" />
          </g>
          {(s.mode === "aim" || s.mode === "dive") &&
            [0, 1, 2].map((k) => (
              <rect key={k} data-goal={k} x={91 + k * 19.4} y={-462} width="19.4" height="34" fill="#c5ff42" fillOpacity=".12"
                stroke={lime} strokeDasharray="3 3" strokeWidth=".8" onPointerDown={() => tapGoal(k)} />
            ))}
          {s.mode === "result" && (
            <g>
              <path d={`M${view.split(" ")[0]} ${+view.split(" ")[1] + +view.split(" ")[3] * 0.62}h${+view.split(" ")[2] * 0.62}l-8 ${+view.split(" ")[3] * 0.15}h-${+view.split(" ")[2] * 0.62}z`} fill="#020913" opacity=".92" />
              <text x={+view.split(" ")[0] + 8} y={+view.split(" ")[1] + +view.split(" ")[3] * 0.725} fill={s.headline === "Tor!" ? lime : "#fff"}
                style={{ font: `italic 1000 ${+view.split(" ")[2] * 0.075}px Arial`, textTransform: "uppercase" }}>{s.headline}</text>
            </g>
          )}
        </svg>
      </div>
      {s.mode === "result" ? (
        <>
          <article className="verdict">
            <h2>{s.headline}</h2>
            <p className="why">{s.why}</p>
          </article>
          <button className="primary" onClick={next}>
            {s.over ? (s.score[0] > s.score[1] ? "Du gewinnst · Revanche" : "CPU gewinnt · Revanche")
              : s.turn === 5 ? "Gleichstand · Elfmeter →" : "Weiter →"}
          </button>
        </>
      ) : (
        <>
          <div className="hand">
            {penalties(s) ? null : others(s).map((i) => {
              const m = s.men[i], mq = quality(s, m), p = teams[s.side].players[m.n];
              return (
                <button key={i} disabled={!picking || !s.passes} onClick={() => (mine ? passTo(i) : cover(i))}>
                  <div className="face"><Portrait id={s.side} index={m.n} /></div>
                  <small>{p.number} · {p.role}</small>
                  <b>{p.name}</b>
                  <span style={{ color: tone(mq) }}>{word(mq)}</span>
                </button>
              );
            })}
          </div>
          <p className="hint">{hint}</p>
          {mine && picking && (
            <button className="primary" onClick={shootNow}>Jetzt schießen · {word(q)}</button>
          )}
        </>
      )}
      {s.mode === "timing" && (
        <Shot key={s.turn} keeper={false} title={name(0, s.men[s.carrier].n) + " · " + word(s.q)}
          stakes={["Genau dorthin", "Streut leicht", "Streut stark"]} slow={false} onDone={timed} />
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
