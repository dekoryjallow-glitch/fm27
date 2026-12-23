import React, { useEffect, useRef, useState } from "react";
import type { Skill } from "../../../packages/game-types/index.ts";
import { grade, OKAY, PERFECT } from "./timing.ts";

// Finishing moment. The attacker aims on a marker swinging across the goal,
// the keeper reacts to a ball crossing the bar once. Result: +1, 0 or -1.
type Props = {
  keeper: boolean;
  title: string;
  stakes: [string, string, string];
  slow: boolean;
  onDone: (skill: Skill) => void;
};
export default function Shot({ keeper, title, stakes, slow, onDone }: Props) {
  const [target] = useState(() => 0.3 + Math.random() * 0.4);
  const [pos, setPos] = useState(0);
  const [result, setResult] = useState<Skill | null>(null);
  // A short heads-up before the marker moves, so the tap never comes cold.
  const [live, setLive] = useState(false);
  const at = useRef(0),
    done = useRef(false),
    zone = useRef<HTMLButtonElement>(null);
  function tap() {
    if (live) finish(grade(at.current, target));
  }
  function finish(skill: Skill) {
    if (done.current) return;
    done.current = true;
    setResult(skill);
    setTimeout(() => onDone(skill), 700);
  }
  useEffect(() => {
    zone.current?.focus();
    const wait = setTimeout(() => setLive(true), slow ? 1400 : 900);
    return () => clearTimeout(wait);
  }, []);
  useEffect(() => {
    if (!live) return;
    // Aim swings back and forth; the keeper ball crosses only once.
    const period = (keeper ? 1300 : 1100) * (slow ? 1.8 : 1);
    const limit = keeper ? period : 3 * period;
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      if (done.current) return;
      const t = (now - start) / period;
      if (now - start > limit) {
        at.current = keeper ? 1 : at.current;
        setPos(at.current);
        finish(-1);
        return;
      }
      at.current = keeper ? t : 1 - Math.abs((t % 2) - 1);
      setPos(at.current);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [live]);
  const labels = keeper
    ? ["Glanzparade", "Solide reagiert", "Verschätzt"]
    : ["Perfekt getroffen", "Solider Abschluss", "Verzogen"];
  return (
    <section className={"shot" + (live ? " live" : "")} aria-live="polite">
      <header>
        <b>{keeper ? "Torwart!" : "Abschluss!"}</b>
        <small>{title}</small>
      </header>
      <button
        ref={zone}
        className="shotZone"
        aria-label={keeper ? "Jetzt reagieren" : "Jetzt schießen"}
        onPointerDown={(e) => {
          e.preventDefault();
          tap();
        }}
        onKeyDown={(e) => {
          if (e.key === " " || e.key === "Enter") {
            e.preventDefault();
            tap();
          }
        }}
      >
        <div className="goalbar">
          <i
            className="ok"
            style={{
              left: (target - OKAY) * 100 + "%",
              width: OKAY * 200 + "%",
            }}
          />
          <i
            className="perfect"
            style={{
              left: (target - PERFECT) * 100 + "%",
              width: PERFECT * 200 + "%",
            }}
          />
          <b
            className={keeper ? "ball" : "aim"}
            style={{ left: pos * 100 + "%" }}
          />
        </div>
        <span className="call">
          {result !== null
            ? labels[1 - result]
            : live
              ? "Jetzt tippen!"
              : "Bereit …"}
        </span>
        <small className="how">
          {keeper
            ? "Tippe irgendwo, wenn der Ball im Grün ist"
            : "Tippe irgendwo, wenn das Visier im Grün ist"}
        </small>
      </button>
      <ul className="stakes">
        <li className={result === 1 ? "on" : ""}>
          <b>Grün</b> {stakes[0]}
        </li>
        <li className={result === 0 ? "on" : ""}>
          <b>Hell</b> {stakes[1]}
        </li>
        <li className={result === -1 ? "on" : ""}>
          <b>Daneben</b> {stakes[2]}
        </li>
      </ul>
    </section>
  );
}
