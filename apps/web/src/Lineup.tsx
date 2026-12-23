import { shapes, shapeFor, preset } from "./Formation";
import React, { useState, useRef } from "react";
import { teams, cards } from "../../../packages/game-data/index.ts";
import { defaultOrder } from "../../../packages/game-engine/index.ts";
import type { Id } from "../../../packages/game-types/index.ts";
import { Portrait } from "./Portrait";
import "./lineup.css";

type Props = {
  id: Id;
  order: number[];
  onChange: (order: number[]) => void;
  onBack: () => void;
};
const tactics = cards.flat();
const action = (slot: number) => tactics.find((t) => t[4] === slot);
function slotAt(x: number, y: number) {
  const node = document
    .elementFromPoint(x, y)
    ?.closest<HTMLElement>("[data-lu]");
  return node ? Number(node.dataset.lu) : null;
}
export default function Lineup({ id, order, onChange, onBack }: Props) {
  const club = teams[id];
  const [shape, setShape] = useState(() => shapeFor(id));
  const roles = [
    "TW",
    ...shape
      .split("-")
      .flatMap((n, i) => Array(Number(n)).fill(["AB", "MF", "ST"][i])),
    "BANK",
  ];
  const rows = ["ST", "MF", "AB", "TW"].map((role) =>
    roles.flatMap((r, i) => (r === role ? [i] : [])),
  );
  function remember(s: string) {
    setShape(s);
    try {
      localStorage.setItem("f9.shape." + id, s);
    } catch {}
  }
  const at = (i: number) => club.players[order[i]];
  const [focus, show] = useState(8);
  const [sel, select] = useState<number | null>(null);
  const [notice, say] = useState("");
  const [drag, move] = useState<{
    x: number;
    y: number;
    src: number;
    to: number | null;
  } | null>(null);
  const start = useRef<{
    id: number;
    x: number;
    y: number;
    moved: boolean;
  } | null>(null);
  const modal = useRef<HTMLDialogElement>(null);
  const card = action(focus);
  function swap(i: number, j: number) {
    if (i === j || !i || !j) return;
    const copy = order.slice();
    copy[i] = order[j];
    copy[j] = order[i];
    const changes = [i, j].flatMap((k) => {
      const task = action(k);
      return task
        ? [task[0] + " " + at(k).skill + " → " + club.players[copy[k]].skill]
        : [];
    });
    say(changes.join(" · ") || "Getauscht. Keine Taktikwerte geändert.");
    onChange(copy);
    select(null);
    show(j);
  }
  function tap(i: number) {
    say("");
    if (i === 0) {
      show(i);
      select(null);
      return;
    }
    if (sel === i) {
      select(null);
      return;
    }
    if (sel === null) {
      show(i);
      select(i);
      return;
    }
    swap(sel, i);
  }
  function renderCard(i: number, ghost = false) {
    const p = at(i);
    return (
      <button
        key={i}
        type="button"
        className={
          "lu-card" +
          (drag?.to === i && i ? " lu-target" : "") +
          (drag?.src === i ? " lu-source" : "")
        }
        aria-label={
          p.name + ", " + p.skill + ", " + (action(i)?.[0] ?? roles[i])
        }
        aria-pressed={i === sel}
        data-lu={ghost ? undefined : i}
        onClick={(e) => {
          if (!e.detail || !start.current?.moved) tap(i);
        }}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          start.current = {
            id: e.pointerId,
            x: e.clientX,
            y: e.clientY,
            moved: false,
          };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const a = start.current;
          if (
            !a ||
            !i ||
            a.id !== e.pointerId ||
            !e.currentTarget.hasPointerCapture(e.pointerId)
          )
            return;
          const x = e.clientX,
            y = e.clientY;
          if (!a.moved && Math.hypot(x - a.x, y - a.y) < 7) return;
          a.moved = true;
          move({ x, y, src: i, to: slotAt(x, y) });
        }}
        onPointerUp={(e) => {
          if (start.current?.id !== e.pointerId || !start.current.moved) return;
          const to = slotAt(e.clientX, e.clientY);
          move(null);
          if (to !== null) swap(i, to);
        }}
        onLostPointerCapture={() => move(null)}
        onContextMenu={(e) => e.preventDefault()}
      >
        <span className="lu-face">
          <Portrait id={id} index={order[i]} />
        </span>
        <span className="lu-rate">{p.skill}</span>
        <span className="lu-name">{p.name}</span>
      </button>
    );
  }
  return (
    <div className="lu-wrap">
      <div className="lu-row">
        <div>
          <div className="lu-caption">
            {club.name} · {shape}
          </div>
          <h2>Startelf</h2>
        </div>
        <button className="lu-done" onClick={onBack}>
          Fertig ✓
        </button>
      </div>
      <div style={{ display: "flex", gap: 6 }}>
        {shapes.map((s, i) => (
          <button
            key={s}
            aria-pressed={shape === s}
            style={{
              flex: 1,
              minHeight: 44,
              background: s === shape ? "#c5ff42" : "#ffffff12",
              color: s === shape ? "#101925" : "white",
              borderRadius: 10,
            }}
            onClick={() => {
              remember(s);
              onChange(preset(id, order, s));
              select(null);
              say("Neu verteilt. Du kannst jetzt einzelne Spieler tauschen.");
            }}
          >
            {s}
            <small style={{ display: "block" }}>
              {["Angriff", "Zentrum", "Abwehr"][i]}
            </small>
          </button>
        ))}
      </div>
      <p style={{ fontSize: 12 }}>
        Antippen verteilt die stärksten Feldspieler auf die gewählten
        Taktikkarten. Die Bank bleibt gleich.
      </p>
      <div className="lu-field">
        <svg
          className="lu-lines"
          viewBox="0 0 300 400"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path d="M7 7H293V393H7Z M7 200H293 M55 7V74H245V7 M55 393V326H245V393 M100 393V369H200V393 M100 7V31H200V7" />
          <circle cx="150" cy="200" r="44" />
        </svg>
        {rows.map((row, i) => (
          <div className="lu-band" key={i}>
            {row.map((j) => renderCard(j))}
          </div>
        ))}
        <div className="lu-bench">
          <span>BANK</span>
          {renderCard(11)}
        </div>
        <div className="lu-base">TW FIX</div>
      </div>
      {drag && (
        <div
          aria-hidden="true"
          className="lu-ghost"
          style={{ left: drag.x, top: drag.y }}
        >
          {renderCard(drag.src, true)}
        </div>
      )}
      <div className="lu-status" aria-live="polite">
        {notice ||
          (sel
            ? "Ziel antippen oder Auswahl aufheben."
            : focus === 0
              ? "Der Torwart steht fest."
              : "Ziehe zwei Karten aufeinander oder tippe sie nacheinander an.")}
      </div>
      <button className="lu-profile" onClick={() => modal.current?.showModal()}>
        <span className="lu-thumb">
          <Portrait id={id} index={order[focus]} />
        </span>
        <span>
          <span className="lu-caption">
            {roles[focus]} · Nr. {at(focus).number}
          </span>
          <strong>{at(focus).name}</strong>
          <span>{card?.[0] ?? "Ohne Taktikkarte"}</span>
        </span>
        <span className="lu-rating">{at(focus).skill}</span>
        <span>›</span>
      </button>
      <button
        className="lu-reset"
        onClick={() => {
          remember(club.shape);
          onChange(defaultOrder());
          select(null);
          show(8);
          say("Startelf wiederhergestellt.");
        }}
      >
        Standardelf wiederherstellen
      </button>
      <dialog className="lu-modal" ref={modal} aria-label="Spielerdetails">
        <div className="lu-feature">
          <Portrait id={id} index={order[focus]} />
          <span>{at(focus).skill}</span>
          <strong>{at(focus).name}</strong>
        </div>
        <div className="lu-caption">
          {club.name} · Nr. {at(focus).number} · {roles[focus]}
        </div>
        <h3>{card?.[0] ?? "Ohne Taktikkarte"}</h3>
        {card ? (
          <>
            <p>{card[1]}</p>
            <p>
              Stark gegen {card[2]}. Schwach gegen {card[3]}.
            </p>
            <p>
              Bei taktischem Gleichstand gewinnt der stärkere Spieler ab sechs
              Punkten Unterschied das Duell.
            </p>
          </>
        ) : (
          <p>
            {focus === 0
              ? "Der Torwart bleibt im Tor."
              : "Tausche diesen Spieler auf einen Platz mit Taktikkarte, damit sein Wert zählt."}
          </p>
        )}
        <button className="lu-done" onClick={() => modal.current?.close()}>
          Zur Aufstellung
        </button>
      </dialog>
    </div>
  );
}
