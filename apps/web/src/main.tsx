import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  teams,
  cards,
  zones,
  lanes,
} from "../../../packages/game-data/index.ts";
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
  assess,
  prospect,
  skillMatters,
  botSkill,
  levels,
  type Level,
  explain,
} from "../../../packages/game-engine/index.ts";
import type {
  Id,
  Move,
  Side,
  Slot,
  Match,
  Skill,
  Zone,
} from "../../../packages/game-types/index.ts";
import Shot from "./Shot";
import Spielzug from "./Move";
import type { Setup } from "../../../packages/game-engine/move.ts";
import Lanes from "./Lanes";
import { Daily } from "./Daily";
import { shapeFor } from "./Formation";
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
  | "move"
  | "shot"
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
const invitation =
  location.hash.match(/^#([A-F0-9]{6})$/i)?.[1]?.toUpperCase() ?? "";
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
  const [reconnecting, reconnect] = useState(false);
  const [gone, disconnected] = useState(false);
  const [coach, tutorial] = useState(get("coach") !== "done");
  const [lineupOrigin, returnTo] = useState<"home" | "online">("home");
  const inviteUrl = location.href.split("#")[0] + "#" + room;
  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      copied(true);
    } catch {
      window.prompt("Einladungslink kopieren", inviteUrl);
    }
  }
  const [copy, copied] = useState(false);
  const [sound, audio] = useState(get("sound") !== "off"),
    [haptic, vibrate] = useState(get("haptics") !== "off");
  const [card, pick] = useState<Slot | null>(null),
    [boost, push] = useState(false),
    [secret, hide] = useState<Move | null>(null);
  const [ended, finish] = useState(false);
  const [skillOn, toggleSkill] = useState(get("skill") !== "off");
  const [buildOn, toggleBuild] = useState(get("build") !== "off");
  const [zone, lane] = useState<Zone | null>(null);
  // CPU matches are played as "Spielzug"; the card game stays switchable.
  const [moveOn, toggleMove] = useState(get("move") !== "off");
  const [duel, setDuel] = useState<{ setup: Setup; n: number } | null>(null);
  const [strength, setStrength] = useState<Level>(() => {
    const n = Number(get("level") ?? 1);
    return n === 0 || n === 2 ? n : 1;
  });
  const [shot, aim] = useState<{
    home: Move;
    away: Move;
    keeper: boolean;
    title: string;
    stakes: [string, string, string];
  } | null>(null);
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
    grant(
      me,
      outcome(m, me),
      against,
      online ? rival.current.name : undefined,
    );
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
    lane(null);
    push(false);
    finish(false);
    aim(null);
  }
  function back() {
    link.current?.close();
    link.current = null;
    clear();
    reconnect(false);
    disconnected(false);
    roomCode("");
    copied(false);
    go("home");
    enter("");
    if (location.hash)
      history.replaceState(null, "", location.pathname + location.search);
  }
  function grant(
    me: 0 | 1,
    k: 0 | 1 | 2,
    against: number,
    rivalName?: string,
  ) {
    const next = reward(c, k, rivalName);
    if (mode === "cpu" && !against)
      next.xp += tier(c.counts[(duel?.setup.teams[0] ?? m.teams[me]) * 12]) * 5;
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
  }
  function start(kind: "cpu" | "local") {
    setMode(kind);
    clear();
    if (kind === "cpu" && moveOn) {
      const rivalId = ids[1];
      setDuel((old) => ({
        n: (old?.n ?? 0) + 1,
        setup: {
          teams: [ids[0], rivalId],
          orders: [[...order[0]], [...order[1]]],
          level: strength,
          bonus: bonuses(c, ids[0], order[0]),
        },
      }));
      go("move");
      fx("lock");
      return;
    }
    setDuel(null);
    const game = kickoff(...ids, order);
    if (kind === "cpu") {
      game.soloBonus = bonuses(c, ids[0], order[0]);
      if (skillOn) game.skillShots = true;
      if (buildOn) game.buildUp = true;
    }
    set(game);
    go("play");
    fx("lock");
  }
  function join(host: boolean) {
    clear();
    setMode(host ? "host" : "guest");
    go("room");
    reconnect(false);
    disconnected(false);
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
        reconnecting: reconnect,
        start: (x, y, matchId, shots) => {
          const other = host ? y : x;
          rival.current = {
            name: other.name ?? "Gast",
            matchId,
            registered: !!other.registered,
          };
          game = kickoff(x.id, y.id, [x.order, y.order]);
          if (shots) game.skillShots = true;
          set(game);
          clear();
          go("play");
        },
        // Both cards are public now; a pure chance opens the moment for both.
        moment: (x, y) => offer(game, x, y, host ? 0 : 1),
        turn: (x, y) => {
          previous(game);
          game = resolveTurn(game, x, y);
          set(game);
          clear();
          go("replay");
        },
        error: (why) => {
          reconnect(false);
          if (game?.log.length === 6) {
            disconnected(true);
            go((current) => (current === "waiting" ? "end" : current));
            return;
          }
          msg(why);
          go("error");
        },
      },
      { shots: skillOn },
    );
  }
  function lock() {
    if (
      card === null ||
      (m.buildUp && zone === null) ||
      (online && reconnecting)
    )
      return;
    if (coach && mode === "cpu" && t === 1) {
      tutorial(false);
      save("coach", "done");
    }
    const move: Move = { card, boost };
    if (m.buildUp && zone !== null) move.zone = zone;
    fx("lock");
    pick(null);
    push(false);
    lane(null);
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
    const away = mode === "cpu" ? bot(m, 1, Math.random) : move;
    // The CPU times its moment now; it stays hidden until resolution.
    if (
      mode === "cpu" &&
      offer(m, move, { ...away, skill: botSkill(strength, Math.random) }, 0)
    )
      return;
    previous(m);
    set(resolveTurn(m, secret ?? move, away));
    clear();
    go("replay");
  }
  // Opens the finishing moment if this locked pairing is a pure chance.
  function offer(game: Match, home: Move, away: Move, me: Side) {
    if (!game.skillShots) return false;
    const x = assess(game, home, away);
    if (!skillMatters(x.power)) return false;
    const keeper = x.a !== me;
    const say = (p: number) =>
      ({ goal: "Tor", chance: "Chance", block: "Block" })[prospect(game, p)];
    aim({
      home,
      away,
      keeper,
      title: x.first[0] + " vs. " + x.second[0],
      stakes: keeper
        ? [say(x.power - 1), say(x.power), say(x.power + 1)]
        : [say(x.power + 1), say(x.power), say(x.power - 1)],
    });
    go("shot");
    return true;
  }
  function shoot(skill: Skill) {
    if (!shot) return;
    if (online) {
      aim(null);
      msg("Warte auf den anderen Abschluss");
      go("waiting");
      link.current?.shoot(skill);
      return;
    }
    previous(m);
    set(resolveTurn(m, { ...shot.home, skill }, shot.away));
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
    returnTo(phase === "online" ? "online" : "home");
    editor(i);
    go("lineup");
  }
  function updateOrder(v: number[]) {
    const pair: [number[], number[]] = [...order];
    pair[edit] = v;
    change(pair);
    if (!edit) save("team" + ids[0], JSON.stringify(v));
    fx("lock");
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
                {c.name} · {shapeFor(k as Id)}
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
  const hasGame = ["play", "shot", "replay", "pass", "end", "waiting"].includes(
    phase,
  );
  if (hub.loading && (phase === "home" || phase === "online"))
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
      {online && reconnecting && (
        <p className="network" role="status">
          Verbindung unterbrochen. Wir verbinden euch erneut. Tab offen lassen.
        </p>
      )}
      <dialog ref={rules}>
        <h2>So spielst du</h2>
        <p>
          <b>Gegen CPU (Spielzug):</b> Drei Angriffe je Seite, höchstens zwei
          Zweikämpfe, dann der Schuss (Ziel wählen, Visier stoppen). Ein Pass ist
          nur weg, wenn die Abwehr genau diesen Mann abfängt. Ein Steilpass
          bringt ihn näher ans Tor, aber jedes Abfangen stoppt ihn. Ein
          Dribbling stoppt nur die Grätsche, und eine Grätsche ins Leere kostet
          einen Verteidiger. Beim Verteidigen wählst du Abfangen oder Grätsche
          und die Ecke deines Torwarts. Bei Gleichstand Elfmeterschießen.
        </p>
        <button
          className="soft"
          aria-pressed={moveOn}
          onClick={() => {
            toggleMove(!moveOn);
            save("move", moveOn ? "off" : "on");
          }}
        >
          Gegen CPU: {moveOn ? "Spielzug" : "Kartenspiel"}
        </button>
        <button
          className="soft"
          onClick={() => {
            const next = ((strength + 1) % 3) as Level;
            setStrength(next);
            save("level", String(next));
          }}
        >
          CPU-Stärke · {levels[strength]}
        </button>
        <p>
          <b>Kartenspiel</b> (online und an einem Handy): Heim beginnt. Wählt verdeckt je eine Karte. Nach jedem der sechs Züge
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
        <p>
          Abschluss-Moment (Beta, gegen die CPU und online, wenn beide ihn
          eingeschaltet haben): Bei einer reinen Chance entscheidet dein Timing:
          grün Tor, hell Chance, daneben vertan. In der Abwehr gilt das für
          deinen Torwart.
        </p>
        <button
          className="soft"
          aria-pressed={skillOn}
          onClick={() => {
            toggleSkill(!skillOn);
            save("skill", skillOn ? "off" : "on");
          }}
        >
          Abschluss-Moment · {skillOn ? "An" : "Aus"}
        </button>
        <p>
          Drei-Takt-Angriff (Beta, nur gegen die CPU): Erst wählst du verdeckt
          eine Zone, dann die Karte, dann folgt der Abschluss. Jede
          Angriffskarte hat ihre Lieblingszone. Läuft sie dort in die
          Verdichtung, wird aus einem klaren Tor eine Chance. Ist die Zone frei,
          wird aus einem Block eine Chance. Eine Chance bleibt eine Chance.
        </p>
        <button
          className="soft"
          aria-pressed={buildOn}
          onClick={() => {
            toggleBuild(!buildOn);
            save("build", buildOn ? "off" : "on");
          }}
        >
          Drei-Takt-Angriff · {buildOn ? "An" : "Aus"}
        </button>
        <button className="primary" onClick={() => rules.current?.close()}>
          Verstanden
        </button>
      </dialog>
      {phase === "pack" && (
        <Pack
          cards={c.pending}
          counts={c.counts}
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
            <span className="tag">Closed Beta &nbsp; / &nbsp; Saison 01</span>
            <h1>{club.name}</h1>
            <span>
              {shapeFor(ids[0])} &nbsp;·&nbsp; {club.style}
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
          <button
            className="guideLink"
            onClick={() => {
              tutorial(true);
              start("cpu");
              if (moveOn) rules.current?.showModal();
            }}
          >
            Erste Partie mit Anleitung ↗
          </button>
          <Daily club={c} />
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
          {selector(1)}
        </>
      )}
      {phase === "home" && (
        <button className="exit" onClick={() => go("profile")}>
          Profil · Freunde · Rangliste
        </button>
      )}
      {phase === "move" && duel && (
        <Spielzug
          key={duel.n}
          setup={duel.setup}
          cue={fx}
          reduced={reduced}
          prize={prize}
          onFinish={([own, other]) => grant(0, own > other ? 0 : 2, other)}
          onRematch={() => start("cpu")}
          onReward={openPack}
          onLeave={back}
        />
      )}
      {phase === "lineup" && (
        <>
          <Lineup
            id={ids[edit]}
            order={order[edit]}
            onChange={updateOrder}
            onBack={() => go(lineupOrigin)}
          />
        </>
      )}
      {phase === "online" && (
        <>
          <h2>
            {invitation && code === invitation
              ? "Du bist eingeladen"
              : "Privates Duell"}
          </h2>
          {selector(0)}
          <p>
            Jeder spielt mit seiner eigenen Startelf. Bleibt während der Partie
            in diesem Tab.
          </p>
          {!code && (
            <button className="primary" onClick={() => join(true)}>
              Raum erstellen
            </button>
          )}
          <form
            className="join"
            onSubmit={(e) => {
              e.preventDefault();
              if (/^[A-F0-9]{6}$/.test(code)) join(false);
            }}
          >
            <input
              placeholder="Raumcode"
              aria-label="Raumcode"
              value={code}
              maxLength={6}
              autoComplete="off"
              spellCheck={false}
              autoCapitalize="characters"
              onPaste={(e) => {
                const pasted = e.clipboardData
                  .getData("text")
                  .trim()
                  .match(/(?:^|#)([a-f0-9]{6})$/i);
                if (pasted) {
                  e.preventDefault();
                  enter(pasted[1].toUpperCase());
                }
              }}
              onChange={(e) => enter(e.target.value.toUpperCase().trim())}
            />
            <button
              className={code ? "primary" : "soft"}
              disabled={!/^[A-F0-9]{6}$/.test(code)}
              type="submit"
            >
              Beitreten
            </button>
          </form>
          {code && (
            <button className="exit" onClick={() => join(true)}>
              Stattdessen eigenen Raum erstellen
            </button>
          )}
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
                  if (!navigator.share) return copyInvite();
                  try {
                    await navigator.share({
                      title: "Falsche 9",
                      text: "Spielst du mit? F9 · Raum " + room,
                      url: inviteUrl,
                    });
                  } catch (e) {
                    if (!(e instanceof DOMException && e.name === "AbortError"))
                      await copyInvite();
                  }
                }}
              >
                Einladung teilen
              </button>
              <button className="exit" onClick={copyInvite}>
                {copy ? "Link kopiert ✓" : "Link kopieren"}
              </button>
              <p>
                Schick den Link an eine Person. Lass diesen Tab offen, bis ihr
                beide im Spiel seid.
              </p>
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
                phase === "shot" ||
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
      {phase === "play" && m.buildUp && zone === null && (
        <>
          <div className="turn">
            <b>{r ? "Verteidigen" : "Angreifen"}</b>
            <small>
              Schritt 1/2 · {sideLabel(s)} · {t + 1} / 6
            </small>
          </div>
          <Lanes
            defending={!!r}
            open={r ? available(m, (1 - s) as Side) : available(m, s)}
            onPick={(z) => {
              fx("lock");
              lane(z);
            }}
          />
        </>
      )}
      {phase === "play" && (!m.buildUp || zone !== null) && (
        <>
          <div className="turn">
            <b>{r ? "Verteidigen" : "Angreifen"}</b>
            <small>
              {m.buildUp ? "Schritt 2/2 · " : ""}
              {sideLabel(s)} · {t + 1} / 6
            </small>
          </div>
          {m.buildUp && zone !== null && (
            <button className="zoneChip" onClick={() => lane(null)}>
              {r ? "Verdichtet" : "Angriff"}: <b>{zones[zone]}</b>
              <span>ändern</span>
            </button>
          )}
          {coach && mode === "cpu" && t < 2 && (
            <aside className="coach">
              <button
                onClick={() => {
                  tutorial(false);
                  save("coach", "done");
                }}
              >
                Ausblenden
              </button>
              <span className="tag">Training · {t + 1}/2</span>
              <p aria-live="polite">
                {card === null
                  ? t === 0
                    ? "Tippe eine Angriffskarte an. Falsche 9 schlägt Manndeckung, scheitert aber an Tief stehen."
                    : "Jetzt verteidigst du. Das grüne Plus zeigt den Angriff, den du stoppst. Jede Karte gilt nur einmal."
                  : boost
                    ? "Mit Festlegen verbrauchst du deinen einzigen Druckpunkt. Tippe erneut auf Druck, um ihn zu sparen."
                    : m.energy[s]
                      ? "Druck verstärkt deinen Zug einmal pro Partie. Entscheide dich und tippe auf Festlegen."
                      : "Tippe auf Festlegen. Nach sechs Zügen entscheiden Tore, dann Chancen."}
              </p>
            </aside>
          )}
          <Preview card={card} defending={!!r} />
          <div className="hand">
            {cards[r].map(([name, , good, bad, slot], i) => {
              const j = m.orders[s][slot],
                p = playClub.players[j],
                used = !available(m, s).includes(i as Slot);
              // Strike counters the opponent has already spent.
              const left = (n: string) =>
                available(m, (1 - s) as Side).includes(
                  cards[1 - r].findIndex((c) => c[0] === n) as Slot,
                );
              const fit = m.buildUp && !r && zone !== null;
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
                  <span className={"plus" + (left(good) ? "" : " gone")}>
                    {r ? "stoppt " : "schlägt "}
                    {good}
                  </span>
                  <span className={"minus" + (left(bad) ? "" : " gone")}>
                    {r ? "verliert gg. " : "scheitert an "}
                    {bad}
                  </span>
                  {fit && (
                    <em
                      className={
                        "fit" + (lanes[i].includes(zone!) ? " on" : "")
                      }
                    >
                      {lanes[i].includes(zone!)
                        ? "passt zur Zone"
                        : "ohne Zonenwirkung"}
                    </em>
                  )}
                  {used && <strong>Gespielt</strong>}
                </button>
              );
            })}
          </div>
          <p className="hint">
            {card === null
              ? "Wähle eine Karte. Durchgestrichen hat der Gegner nicht mehr."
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
            <button
              disabled={card === null || (online && reconnecting)}
              className="primary"
              onClick={lock}
            >
              Festlegen →
            </button>
          </div>
        </>
      )}
      {phase === "shot" && shot && (
        <Shot
          key={t}
          keeper={shot.keeper}
          title={shot.title}
          stakes={shot.stakes}
          slow={reduced}
          onDone={shoot}
        />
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
          <article
            className={"verdict" + (ended && last.goal ? " scored" : "")}
            aria-live="polite"
          >
            <small>
              {cards[0][last.off.card][0]} {last.off.boost ? "↑" : ""}
              {last.off.zone !== undefined
                ? " (" + zones[last.off.zone] + ")"
                : ""}{" "}
              vs. {cards[1][last.def.card][0]} {last.def.boost ? "↑" : ""}
              {last.def.zone !== undefined
                ? " (" + zones[last.def.zone] + ")"
                : ""}
            </small>
            <h2>{ended ? result(last) : "Spielzug …"}</h2>
            {ended && (
              <>
                <p className="why">{explain(last).why}</p>
                {explain(last).build && (
                  <p className="build">{explain(last).build}</p>
                )}
                <p className="line">{explain(last).line}</p>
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
          {online && gone && <p>Dein Gegner hat den Raum verlassen.</p>}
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
              <span>
                {cards[0][e.off.card][0]}
                <small> vs. {cards[1][e.def.card][0]}</small>
              </span>
              <b>{result(e)}</b>
            </div>
          ))}
          <button
            className="primary"
            disabled={online && (gone || reconnecting)}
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
            reconnect(false);
            openPack();
          }}
        >
          Belohnung öffnen
        </button>
      )}
      {!["home", "lineup", "pack", "move"].includes(phase) && (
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
