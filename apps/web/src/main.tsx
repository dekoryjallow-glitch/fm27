import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { teams, cards } from "../../../packages/game-data/index.ts";
import {
  kickoff,
  attacking,
  available,
  resolveTurn,
  bot,
} from "../../../packages/game-engine/index.ts";
import type {
  Id,
  Move,
  Side,
  Slot,
} from "../../../packages/game-types/index.ts";
import "./style.css";

function Field({ id }: { id: Id }) {
  const club = teams[id];
  let index = 0;
  return (
    <svg viewBox="0 0 340 166" aria-label={club.shape} role="img">
      <path
        fill="none"
        stroke="#528080"
        d="M12 12H328V154H12ZM124 154V124H216V154M12 48H328"
      />
      <circle cx="170" cy="48" r="29" fill="none" stroke="#528080" />
      {[1, ...club.shape.split("-").map(Number)].map((count, line) =>
        Array.from({ length: count }, (_, i) => {
          const p = club.players[index++];
          return (
            <g
              key={p.number}
              transform={
                "translate(" +
                (24 + (292 * (i + 0.5)) / count) +
                " " +
                (140 - line * 38) +
                ")"
              }
            >
              <circle
                r="13"
                fill={line === 3 ? "#d9fe70" : "#153539"}
                stroke="#aefade"
              />
              <text
                textAnchor="middle"
                y="4"
                fill={line === 3 ? "black" : "white"}
                fontWeight="bold"
                fontSize="11"
              >
                {p.number}
              </text>
            </g>
          );
        }),
      )}
    </svg>
  );
}

function App() {
  const [m, set] = useState(kickoff(0, 1));
  const [phase, go] = useState<"setup" | "play" | "pass" | "result" | "end">(
    "setup",
  );
  const [solo, cpu] = useState(true);
  const [secret, hide] = useState<Move | null>(null);
  const [card, pick] = useState<Slot | null>(null);
  const [boost, push] = useState(false);
  const t = m.log.length,
    a = attacking(m),
    s: Side = solo ? 0 : secret ? 1 : 0,
    r = s === a ? 0 : 1;
  const clubs = m.teams.map((i) => teams[i]),
    last = m.log.at(-1);
  const detail = card === null ? null : cards[r][card];
  function reset() {
    pick(null);
    push(false);
    hide(null);
  }
  function start(single: boolean) {
    set(kickoff(...m.teams));
    reset();
    cpu(single);
    go("play");
  }
  function confirm() {
    if (card === null) return;
    const move = { card, boost };
    pick(null);
    push(false);
    if (!solo && !secret) {
      hide(move);
      go("pass");
      return;
    }
    set(resolveTurn(m, secret ?? move, solo ? bot(m, 1, Math.random) : move));
    hide(null);
    go("result");
  }
  return (
    <main>
      <header>
        <b>
          FALSCHE <em>9</em>
        </b>
        <small>ALPHA / 02</small>
        <button onClick={() => document.querySelector("dialog")?.showModal()}>
          Regeln
        </button>
      </header>
      <dialog>
        <h2>Sechs Angriffe</h2>
        <p>
          Heim beginnt. Danach wechselt der Ball nach jedem Zug. Wählt verdeckt
          je eine Karte. Jede ist nur einmal verfügbar. Grün markiert, was du
          schlägst. Orange zeigt deinen Konter.
        </p>
        <p>
          Ein taktischer Sieg im Angriff bringt 2 Punkte, Gleichstand 1 und ein
          Block 0. Bei Gleichstand erhält die stärkere Seite ab 6 Punkten
          Wertunterschied einen Vorteil von 1.
        </p>
        <p>
          Jeder hat drei Druckpunkte für das gesamte Match. Druck erhöht im
          Angriff das Ergebnis um 1, in der Abwehr senkt er es um 1.
        </p>
        <p>
          Ab 2 gibt es ein Tor, bei 1 eine Chance. Zwei Chancen ergeben ein Tor.
          Sonst bleibt der Angriff erfolglos.
        </p>
        <form method="dialog">
          <button className="cta">Verstanden</button>
        </form>
      </dialog>
      {phase === "setup" ? (
        <>
          <small>01 / TAKTIKDUELL</small>
          <h1>
            Deine Elf.
            <br />
            <em>Dein Plan.</em>
          </h1>
          <Field id={m.teams[0]} />
          {([0, 1] as const).map((i) => (
            <section key={i}>
              <label>
                {i ? "Gegner" : "Heim · deine Elf"}
                <select
                  value={m.teams[i]}
                  onChange={(e) => {
                    const n = Number(e.target.value) as Id;
                    set(i ? kickoff(m.teams[0], n) : kickoff(n, m.teams[1]));
                  }}
                >
                  {teams.map((c, j) => (
                    <option key={j} value={j}>
                      {c.name} · {c.shape} · {c.style}
                    </option>
                  ))}
                </select>
              </label>
            </section>
          ))}
          <button className="cta" onClick={() => start(true)}>
            Gegen CPU spielen ↗
          </button>
          <button onClick={() => start(false)}>Zu zweit auf einem Handy</button>
        </>
      ) : (
        <>
          <header className="score">
            {clubs.map((c, i) => (
              <div key={i}>
                {i ? "Gast" : "Heim"} · {c.short}
                <strong>{m.score[i]}</strong>
                <small>
                  {m.energy[i]} Druck · {m.chances[i]} Chance
                </small>
              </div>
            ))}
          </header>
          {phase === "pass" ? (
            <>
              <h2>Weitergeben</h2>
              <p>Heim hat gewählt. Jetzt ist Gast dran.</p>
              <button className="cta" onClick={() => go("play")}>
                Gast ist bereit
              </button>
            </>
          ) : phase === "play" ? (
            <>
              <small>
                ZUG {t + 1} / 6 · {s ? "GAST" : "HEIM"} · {clubs[s].name}
              </small>
              <h2>{r ? "Verteidige" : "Greif an"}</h2>
              <div className="grid">
                {cards[r].map(([name, , good, bad, i], k) => {
                  const p = clubs[s].players[i];
                  return (
                    <button
                      key={name}
                      disabled={!available(m, s).includes(k as Slot)}
                      aria-pressed={k === card}
                      onClick={() => pick(k as Slot)}
                    >
                      <small>
                        {p.skill} · {p.name}
                      </small>
                      <b>{name}</b>
                      <span>+ {good}</span>
                      <span>− {bad}</span>
                    </button>
                  );
                })}
              </div>
              <p>
                {detail
                  ? detail[1]
                  : "Wähle eine Karte. Jede ist nur einmal spielbar."}
              </p>
              <button
                aria-pressed={boost}
                disabled={!m.energy[s]}
                onClick={() => push(!boost)}
              >
                {boost ? "✓ " : ""}Druck einsetzen · {m.energy[s]} übrig
              </button>
              <button
                disabled={card === null}
                className="cta"
                onClick={confirm}
              >
                Zug bestätigen →
              </button>
            </>
          ) : phase === "result" && last ? (
            <article key={t}>
              <small>
                {15 * t}′ · {clubs[last.attack].name} greift an
              </small>
              <h2>
                {last.goal ? "Tor!" : last.power === 1 ? "Chance" : "Geblockt"}
              </h2>
              <Field id={m.teams[last.attack]} />
              <h3>
                {cards[0][last.off.card][0]} {last.off.boost ? "⚡" : ""} vs.{" "}
                {cards[1][last.def.card][0]} {last.def.boost ? "⚡" : ""}
              </h3>
              <p>{last.reason}</p>
              <small>
                Basis {last.base} · Duell {last.edge} · Druck{" "}
                {Number(last.off.boost) - Number(last.def.boost)} = {last.power}
              </small>
              <button
                className="cta"
                onClick={() => go(t === 6 ? "end" : "play")}
              >
                {t === 6 ? "Abpfiff" : "Weiter →"}
              </button>
            </article>
          ) : (
            <>
              <h2>
                {m.score[0] === m.score[1]
                  ? "Remis"
                  : (m.score[0] > m.score[1] ? "Heim" : "Gast") + " gewinnt"}
              </h2>
              {m.log.map((e, i) => (
                <p key={i}>
                  {15 * (i + 1)}′ · {clubs[e.attack].short} ·{" "}
                  {cards[0][e.off.card][0]} ·{" "}
                  {e.goal ? "Tor" : e.power === 1 ? "Chance" : "Block"}
                </p>
              ))}
              <button className="cta" onClick={() => start(solo)}>
                Revanche
              </button>
            </>
          )}
          <button
            className="exit"
            onClick={() => {
              if (phase === "end" || window.confirm("Duell verlassen?")) {
                reset();
                go("setup");
              }
            }}
          >
            Zur Teamauswahl
          </button>
        </>
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
