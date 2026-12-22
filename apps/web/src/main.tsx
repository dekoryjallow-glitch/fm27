import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { teams, cards } from "../../../packages/game-data/index.ts";
import {
  kickoff,
  attacking,
  available,
  resolveTurn,
  bot,
  defaultOrder,
  validOrder,
  winner,
  outcome,
  xg,
} from "../../../packages/game-engine/index.ts";
import type {
  Id,
  Move,
  Side,
  Slot,
  Match,
} from "../../../packages/game-types/index.ts";
import Lineup from "./Lineup";
import Replay, { Preview } from "./Replay";
import { Portrait } from "./Portrait";
import { connect } from "./online";
import { unlock, cue } from "./audio";
import "./style.css";
import Pack from "./Pack";
import { Profile, Collection, useClub } from "./Hub";
import { draw, level, bonuses, reward, signature, tier } from "./club";
import { atmosphere } from "./audio";

type Phase =
  | "home"
  | "pack"
  | "profile"
  | "collection"
  | "lineup"
  | "online"
  | "room"
  | "play"
  | "pass"
  | "waiting"
  | "replay"
  | "end"
  | "error";
type Mode = "cpu" | "local" | "host" | "guest";
function get(key: string) {
  try {
    return localStorage.getItem("f9." + key);
  } catch {
    return null;
  }
}
function save(key: string, value: string) {
  try {
    localStorage.setItem("f9." + key, value);
  } catch {}
}
function initial(i: Id) {
  try {
    let v = JSON.parse(get("team" + i) ?? "null");
    if (validOrder(v)) return v;
  } catch {}
  return defaultOrder();
}
const invitation = location.hash.match(/^#([A-F0-9]{6})$/)?.[1] ?? "";
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
function App() {
  const [phase, go] = useState<Phase>(invitation ? "online" : "home");
  const [mode, setMode] = useState<Mode>("cpu");
  const [before, previous] = useState<Match | null>(null);
  const [m, set] = useState(kickoff(0, 1));
  const [order, change] = useState<[number[], number[]]>(() => [
    initial(0),
    defaultOrder(),
  ]);
  const [ids, teamsOf] = useState<[Id, Id]>([0, 1]);
  const [edit, editor] = useState<Side>(0);
  const [code, enter] = useState(invitation);
  const [room, roomCode] = useState("");
  const [message, msg] = useState("");
  const [copy, copied] = useState(false);
  const [sound, audio] = useState(get("sound") !== "off"),
    [haptic, vibrate] = useState(get("haptics") !== "off");
  const [card, pick] = useState<Slot | null>(null),
    [boost, push] = useState(false),
    [secret, hide] = useState<Move | null>(null);
  const [ended, finish] = useState(false);
  const link = useRef<ReturnType<typeof connect> | null>(null);
  const rules = useRef<HTMLDialogElement>(null);
  const t = m.log.length,
    last = m.log.at(-1),
    a = attacking(m),
    s: Side = mode === "guest" || secret ? 1 : 0,
    r = s === a ? 0 : 1;
  const online = mode === "host" || mode === "guest";
  const club = teams[ids[0]];
  const hub = useClub(),
    { c, commit } = hub;
  const rewarded = useRef<Match | null>(null);
  const rival = useRef({ matchId: "", name: "", registered: false });
  const [prize, award] = useState("");
  function openPack() {
    const next = draw(c);
    if (!next.pending.length) return;
    if (c !== next) commit(next);
    go("pack");
  }
  function assign(n: number) {
    const id = Math.floor(n / 12) as Id,
      slot = signature(n)?.[4] ?? 0;
    const v = initial(id),
      at = v.indexOf(n % 12);
    [v[at], v[slot]] = [v[slot], v[at]];
    save("team" + id, JSON.stringify(v));
    changeTeam(0, id);
    lineup(0);
  }
  useEffect(() => {
    if (t !== 6 || rewarded.current === m) return;
    rewarded.current = m;
    const me = mode === "guest" ? 1 : 0,
      goals = m.score[me],
      against = m.score[1 - me],
      [made, allowed] = me ? xg(m).reverse() : xg(m);
    const next = reward(
      c,
      outcome(m, me),
      online ? rival.current.name : undefined,
    );
    if (mode === "cpu" && !against)
      next.xp += tier(c.counts[m.teams[0] * 12]) * 5;
    next.packs = c.packs + 1 + level(next.xp) - level(c.xp);
    award(
      "+" +
        (next.xp - c.xp) +
        " XP · +" +
        (next.packs - c.packs) +
        " Pack" +
        (next.packs - c.packs > 1 ? "s · Level " + level(next.xp) : ""),
    );
    commit(next);
    if (
      online &&
      hub.account.user &&
      rival.current.registered &&
      rival.current.name !== hub.account.user
    )
      void hub.auth("result", {
        matchId: rival.current.matchId,
        opponent: rival.current.name,
        goals,
        against,
        chances: made,
        chancesAgainst: allowed,
      });
  }, [m]);
  function fx(k: Parameters<typeof cue>[0]) {
    cue(k, sound, haptic);
  }
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [phase]);
  useEffect(() => {
    if (phase !== "replay" || !last || ended || reduced) return;
    const stop = atmosphere(sound);
    const x = setTimeout(() => fx("kick"), 1850),
      y = setTimeout(
        () => fx(last.goal ? "goal" : "save"),
        last.goal ? 2400 : last.power <= 0 ? 2090 : 2290,
      );
    return () => {
      stop();
      clearTimeout(x);
      clearTimeout(y);
    };
  }, [phase, t, sound, haptic, ended]);
  function clear() {
    hide(null);
    pick(null);
    push(false);
    finish(false);
  }
  function back() {
    link.current?.close();
    link.current = null;
    clear();
    roomCode("");
    copied(false);
    go("home");
    if (location.hash)
      history.replaceState(null, "", location.pathname + location.search);
  }
  function start(kind: "cpu" | "local") {
    setMode(kind);
    clear();
    const game = kickoff(...ids, order);
    if (kind === "cpu") game.soloBonus = bonuses(c, ids[0], order[0]);
    set(game);
    go("play");
    fx("lock");
  }
  function join(host: boolean) {
    clear();
    setMode(host ? "host" : "guest");
    go("room");
    roomCode("");
    copied(false);
    let game: Match;
    link.current = connect(
      host,
      code,
      {
        id: ids[0],
        order: order[0],
        name: c.name,
        registered: !!hub.account.user,
      },
      {
        room: roomCode,
        start: (x, y, matchId) => {
          const other = host ? y : x;
          rival.current = {
            name: other.name ?? "Gast",
            matchId,
            registered: !!other.registered,
          };
          game = kickoff(x.id, y.id, [x.order, y.order]);
          set(game);
          clear();
          go("play");
        },
        turn: (x, y) => {
          previous(game);
          game = resolveTurn(game, x, y);
          set(game);
          clear();
          go("replay");
        },
        error: (why) => {
          if (game?.log.length === 6) {
            go("end");
            return;
          }
          msg(why);
          go("error");
        },
      },
    );
  }
  function lock() {
    if (card === null) return;
    const move = { card, boost };
    fx("lock");
    pick(null);
    push(false);
    if (online) {
      msg("Warte auf den anderen Zug");
      go("waiting");
      link.current?.play(move);
      return;
    }
    if (mode === "local" && !secret) {
      hide(move);
      go("pass");
      return;
    }
    previous(m);
    set(
      resolveTurn(
        m,
        secret ?? move,
        mode === "cpu" ? bot(m, 1, Math.random) : move,
      ),
    );
    clear();
    go("replay");
  }
  function changeTeam(i: Side, id: Id) {
    const pair: [Id, Id] = [...ids];
    pair[i] = id;
    teamsOf(pair);
    const orders: [number[], number[]] = [...order];
    orders[i] = i ? defaultOrder() : initial(id);
    change(orders);
  }
  function lineup(i: Side) {
    editor(i);
    go("lineup");
  }
  function selector(i: Side) {
    return (
      <div className="selectTeam">
        <label>
          <span className="tag">{i ? "Gast" : "Dein Club"}</span>
          <select
            aria-label={i ? "Gast" : "Dein Club"}
            value={ids[i]}
            onChange={(e) => changeTeam(i, Number(e.target.value) as Id)}
          >
            {teams.map((c, k) => (
              <option key={k} value={k}>
                {c.name} · {c.shape}
              </option>
            ))}
          </select>
        </label>
        <button className="soft" onClick={() => lineup(i)}>
          Startelf ↗
        </button>
      </div>
    );
  }
  function hero() {
    return (
      <div className="hero9" onClick={() => lineup(0)}>
        {[7, 10, 8].map((slot, i) => {
          const j = order[0][slot],
            p = club.players[j];
          return (
            <button
              aria-label={"Zur Startelf · " + p.name}
              className={"foil f" + i}
              key={p.name}
            >
              <div className="foil-art">
                <Portrait id={ids[0]} index={j} />
              </div>
              <div className="rate">
                {p.skill}
                <small>{p.role}</small>
              </div>
              <div className="surname">
                {p.name}
                <small>
                  {club.short} / {String(p.number).padStart(2, "0")}
                </small>
              </div>
            </button>
          );
        })}
      </div>
    );
  }
  const board = phase === "replay" && !ended && before ? before : m;
  const playClub = teams[m.teams[s]];
  const sideLabel = (i: Side) =>
    mode === "local"
      ? i
        ? "Gast"
        : "Heim"
      : i === s
        ? "Du"
        : mode === "cpu"
          ? "CPU"
          : "Rivale";
  const result = (e: Match["log"][number]) =>
    e.goal ? "Tor!" : e.power === 1 ? "Parade · Chance" : "Block";
  const hasGame = ["play", "replay", "pass", "end", "waiting"].includes(phase);
  if (hub.loading && phase === "home")
    return (
      <main>
        <p>Club wird geladen …</p>
      </main>
    );
  return (
    <main
      onPointerDown={() => {
        if (sound) unlock();
      }}
      onClickCapture={(e) => {
        if ((e.target as HTMLElement).closest("button")) {
          if (sound) unlock();
          fx("tap");
        }
      }}
    >
      <header className="top">
        <div className="brand">
          <img className="logo" src="logo.svg" alt="Falsche 9" />
        </div>
        <button className="quiet" onClick={() => rules.current?.showModal()}>
          Regeln
        </button>
        <button
          aria-label="Ton"
          aria-pressed={sound}
          className="audio"
          onClick={() => {
            unlock();
            audio(!sound);
            save("sound", sound ? "off" : "on");
          }}
        >
          <svg
            viewBox="0 0 24 24"
            width="21"
            stroke="currentColor"
            fill="none"
            strokeWidth="1.7"
          >
            <path d="M3 9h4l5-4v14l-5-4H3z" />
            <path
              d={sound ? "M15 8q4 4 0 8M18 5q7 7 0 14" : "M16 9l6 6m0-6-6 6"}
            />
          </svg>
        </button>
      </header>
      <dialog ref={rules}>
        <h2>So spielst du</h2>
        <p>
          Heim beginnt. Wählt verdeckt je eine Karte. Nach jedem der sechs Züge
          wechselt der Ball. Jede Karte ist einmal spielbar.
        </p>
        <p>
          + zeigt, was du schlägst. − zeigt, was dich schlägt. Ein Sieg im
          Angriff bringt 2 Punkte, ein Block 0. Bei Gleichstand gibt es 1 Punkt.
          Dann zählt ein Wertunterschied ab 6 als zusätzlicher Vorteil für den
          stärkeren Spieler.
        </p>
        <p>
          Ab 2 fällt ein Tor. Genau 1 ergibt eine Chance. Zwei Chancen werden zu
          einem Tor.
        </p>
        <p>
          Jedes Team hat einen Druckpunkt für das ganze Match. Im Angriff macht
          er deinen Zug um 1 stärker, in der Abwehr den gegnerischen um 1
          schwächer. Setzt ihn gut ein.
        </p>
        <p>
          Steht es nach sechs Zügen unentschieden, gewinnt das Team mit mehr
          Chancen. Jeder Angriff mit mindestens 1 zählt als Chance, Tore
          eingeschlossen. Sonst bleibt es remis.
        </p>
        <button
          className="soft"
          onClick={() => {
            vibrate(!haptic);
            save("haptics", haptic ? "off" : "on");
          }}
        >
          Vibration · {haptic ? "An" : "Aus"} (falls verfügbar)
        </button>
        <button className="primary" onClick={() => rules.current?.close()}>
          Verstanden
        </button>
      </dialog>
      {phase === "pack" && (
        <Pack
          cards={c.pending}
          sound={sound}
          haptic={haptic}
          onDone={() => {
            commit({ ...c, pending: [] });
            go("collection");
          }}
        />
      )}
      {phase === "profile" && <Profile hub={hub} />}
      {phase === "collection" && (
        <Collection c={c} open={openPack} assign={assign} />
      )}
      {phase === "home" && (
        <>
          <div className="hubbar">
            <button onClick={() => go("profile")}>
              <strong>LV {level(c.xp)}</strong>
              <span>{c.name}</span>
              <progress max="150" value={c.xp % 150} />
              <small>{c.xp % 150} / 150 XP</small>
            </button>
            <button onClick={() => go("collection")}>
              Sammlung <small>{c.counts.filter(Boolean).length} / 36</small>
            </button>
          </div>
          <div className="intro">
            <span className="tag">Saison 01 &nbsp; / &nbsp; Flutlicht</span>
            <h1>{club.name}</h1>
            <span>
              {club.shape} &nbsp;·&nbsp; {club.style}
            </span>
          </div>
          {hero()}
          <nav className="tabs">
            {teams.map((c, i) => (
              <button
                key={i}
                aria-pressed={ids[0] === i}
                onClick={() => changeTeam(0, i as Id)}
              >
                {c.name}
              </button>
            ))}
          </nav>
          <button
            className="packrow"
            onClick={() =>
              c.packs || c.pending.length ? openPack() : go("collection")
            }
          >
            <span className="tinyPack">F9</span>
            <span>
              {c.pending.length
                ? "Pack fortsetzen"
                : c.packs
                  ? "Pack öffnen"
                  : "Sammlung ansehen"}
              <small>
                {c.packs || c.pending.length
                  ? "3 Karten · mindestens 1× Elite"
                  : "Ein neues Pack pro Partie"}
              </small>
            </span>
            <b>{c.packs + (c.pending.length ? 1 : 0)} ↗</b>
          </button>
          <button className="strip" onClick={() => lineup(0)}>
            <span>Meine Startelf</span>
            <span>11 + 1 &nbsp; ↗</span>
          </button>
          <button className="primary" onClick={() => go("online")}>
            Online-Duell <span>↗</span>
          </button>
          <div className="duo">
            <button className="soft" onClick={() => start("cpu")}>
              Gegen CPU
            </button>
            <button className="soft" onClick={() => start("local")}>
              Ein Handy
            </button>
          </div>
          {selector(1)}
        </>
      )}
      {phase === "home" && (
        <button className="exit" onClick={() => go("profile")}>
          Profil · Freunde · Rangliste
        </button>
      )}
      {phase === "lineup" && (
        <Lineup
          id={ids[edit]}
          order={order[edit]}
          onChange={(v) => {
            const pair: [number[], number[]] = [...order];
            pair[edit] = v;
            change(pair);
            if (!edit) save("team" + ids[0], JSON.stringify(v));
            fx("lock");
          }}
          onBack={() => go("home")}
        />
      )}
      {phase === "online" && (
        <>
          <h2>Privates Duell</h2>
          {selector(0)}
          <p>
            Jeder spielt mit seiner eigenen Startelf. Bleibt während der Partie
            in diesem Tab.
          </p>
          <button className="primary" onClick={() => join(true)}>
            Raum erstellen
          </button>
          <div className="join">
            <input
              placeholder="Raumcode"
              aria-label="Raumcode"
              value={code}
              maxLength={6}
              onChange={(e) => enter(e.target.value.toUpperCase().trim())}
            />
            <button
              className="soft"
              disabled={!/^[A-F0-9]{6}$/.test(code)}
              onClick={() => join(false)}
            >
              Beitreten
            </button>
          </div>
        </>
      )}
      {phase === "room" && (
        <article className="center">
          {room ? (
            <>
              <span className="tag">Dein Raumcode</span>
              <h1>{room}</h1>
              <p>Warte auf deinen Gegner …</p>
              <button
                className="primary"
                onClick={async () => {
                  const url = location.href.split("#")[0] + "#" + room;
                  try {
                    if (navigator.share)
                      await navigator.share({ title: "Falsche 9", url });
                    else {
                      await navigator.clipboard.writeText(url);
                      copied(true);
                    }
                  } catch {
                    window.prompt("Einladungslink", url);
                  }
                }}
              >
                {copy ? "Link kopiert" : "Einladung teilen"}
              </button>
            </>
          ) : (
            <h2>Verbinde …</h2>
          )}
        </article>
      )}
      {hasGame && (
        <div className="board">
          {([0, 1] as const).map((i) => (
            <div key={i}>
              <small>
                {sideLabel(i)} · {teams[m.teams[i]].short}
              </small>
              <b>{board.score[i]}</b>
              <small>Druck {board.energy[i] ? "✓" : "–"}</small>
              <small>
                Chancen {xg(board)[i]}
                {board.chances[i] ? " · 1 offen" : ""}
              </small>
            </div>
          ))}
          <time>
            {Math.min(
              6,
              t +
                (phase === "play" ||
                phase === "pass" ||
                (phase === "waiting" && t < 6)
                  ? 1
                  : 0),
            ) * 15}
            ′
          </time>
        </div>
      )}
      {phase === "pass" && (
        <div className="center">
          <h2>Handy weitergeben</h2>
          <p>Die Auswahl von Heim ist verdeckt.</p>
          <button className="primary" onClick={() => go("play")}>
            Gast ist bereit
          </button>
        </div>
      )}
      {(phase === "error" || phase === "waiting") && (
        <article className="center">
          <span className="tag">
            {phase === "error" ? "Verbindung beendet" : "Privates Duell"}
          </span>
          <h3>{message}</h3>
        </article>
      )}
      {phase === "play" && (
        <>
          <div className="turn">
            <b>{r ? "Verteidigen" : "Angreifen"}</b>
            <small>
              {sideLabel(s)} · {t + 1} / 6
            </small>
          </div>
          <Preview card={card} defending={!!r} />
          <div className="hand">
            {cards[r].map(([name, , good, bad, slot], i) => {
              const j = m.orders[s][slot],
                p = playClub.players[j],
                used = !available(m, s).includes(i as Slot);
              return (
                <button
                  key={name}
                  disabled={used}
                  aria-pressed={card === i}
                  onClick={() => pick(i as Slot)}
                >
                  <div className="face">
                    <Portrait id={m.teams[s]} index={j} />
                  </div>
                  <small>
                    {p.skill + (m.soloBonus?.[slot] ?? 0)} · {p.name}
                    {m.soloBonus?.[slot] ? " ★" : ""}
                  </small>
                  <b>{name}</b>
                  <span>+ {good}</span>
                  <span>− {bad}</span>
                  {used && <strong>Gespielt</strong>}
                </button>
              );
            })}
          </div>
          <p className="hint">
            {card === null
              ? "Wähle deine Taktik. Jede Karte gilt einmal."
              : cards[r][card][1]}
          </p>
          <div className="duo actions">
            <button
              className="soft"
              aria-pressed={boost}
              disabled={!m.energy[s]}
              onClick={() => push(!boost)}
            >
              {boost ? "✓ " : ""}Druck · {m.energy[s]}/{m.rules?.energy ?? 1}
            </button>
            <button disabled={card === null} className="primary" onClick={lock}>
              Festlegen →
            </button>
          </div>
        </>
      )}
      {phase === "replay" && last && (
        <>
          <div className="turn">
            <b>{teams[m.teams[last.attack]].name}</b>
            <small>Angriff · {t}/6</small>
          </div>
          <Replay
            key={t}
            event={last}
            reduced={reduced || ended}
            onFinish={() => finish(true)}
          />
          <article className="verdict">
            <small>
              {cards[0][last.off.card][0]} {last.off.boost ? "↑" : ""} vs.{" "}
              {cards[1][last.def.card][0]} {last.def.boost ? "↑" : ""}
            </small>
            <h2>{ended ? result(last) : "Spielzug …"}</h2>
            {ended && (
              <>
                <p>{last.reason}</p>
                <small>
                  Basis {last.base} · Duell {last.edge} · Druck{" "}
                  {Number(last.off.boost) - Number(last.def.boost)} ={" "}
                  {last.power}
                </small>
              </>
            )}
          </article>
          <button
            className="primary"
            onClick={() => {
              if (!ended) {
                finish(true);
                return;
              }
              finish(false);
              if (t === 6) fx("end");
              go(t === 6 ? "end" : "play");
            }}
          >
            {!ended ? "Ergebnis anzeigen" : t === 6 ? "Abpfiff" : "Weiter →"}
          </button>
        </>
      )}
      {phase === "end" && (
        <>
          <h2>
            {winner(m) === null
              ? "Remis"
              : teams[m.teams[winner(m)!]].name + " gewinnt"}
          </h2>
          {m.score[0] === m.score[1] && (
            <p className="tiebreak">
              {m.score[0]}:{m.score[1]} · Chancen {xg(m)[0]}:{xg(m)[1]}
              {winner(m) === null
                ? " · Gleich viele Chancen"
                : " · Entschieden nach Chancen"}
            </p>
          )}
          <div className="xpbonus">{prize}</div>
          {online && (
            <p>
              Gegen {rival.current.name} ·{" "}
              {hub.account.user && rival.current.registered
                ? hub.note || "Wertung wird geprüft"
                : "Freundschaftsspiel"}
            </p>
          )}
          {m.log.map((e, i) => (
            <div className="log" key={i}>
              <small>
                {15 * (i + 1)}′ · {teams[m.teams[e.attack]].short}
              </small>
              <span>{cards[0][e.off.card][0]}</span>
              <b>{result(e)}</b>
            </div>
          ))}
          <button
            className="primary"
            onClick={() => {
              if (online) {
                msg("Warte auf Revanche …");
                go("waiting");
                link.current?.rematch();
              } else start(mode === "local" ? "local" : "cpu");
            }}
          >
            Revanche
          </button>
        </>
      )}
      {phase === "end" && (
        <button
          className="soft prizeOpen"
          onClick={() => {
            link.current?.close();
            link.current = null;
            openPack();
          }}
        >
          Belohnung öffnen
        </button>
      )}
      {phase !== "home" && phase !== "lineup" && phase !== "pack" && (
        <button
          className="exit"
          onClick={() => {
            if (!hasGame || phase === "end" || confirm("Duell verlassen?"))
              back();
          }}
        >
          {hasGame && phase !== "end" ? "Duell verlassen" : "Zur Lobby"}
        </button>
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
