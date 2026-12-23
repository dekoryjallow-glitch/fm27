import { useEffect, useRef, useState, type CSSProperties } from "react";
import { teams } from "../../../packages/game-data/index.ts";
import { Portrait } from "./Portrait";
import { rarity, tier } from "./club";
import "./pack.css";

const tones = {
  Basis: "#cedfed",
  Selten: "#53e7ff",
  Elite: "#ce91ff",
  Ikone: "#ffda75",
};
const accent = (n: number) => ({ "--px": tones[rarity(n)] }) as CSSProperties;
const player = (n: number) => teams[Math.floor(n / 12)].players[n % 12];

function Foil() {
  return (
    <div className="px9-foil" aria-hidden="true">
      <div className="px9-label">
        F9 <span>01 / 36</span>
      </div>
      <svg viewBox="0 0 220 200" fill="none">
        {Array.from({ length: 16 }, (_, i) => (
          <path
            key={i}
            d="M25 14H195V113Q195 154 110 190Q25 154 25 113Z"
            transform={
              "translate(110 95) scale(" +
              (1 + i * 0.054) +
              ") translate(-110 -95)"
            }
            stroke="currentColor"
            opacity={0.95 - i * 0.052}
          />
        ))}
        <g fill="currentColor" transform="translate(22 0) skewX(-12)">
          <path d="M44 50H116L101 71H68V87H96V107H68V140H44Z" />
          <path
            fillRule="evenodd"
            d="M120 50H173V114L147 140H104L124 117H139L149 106H101V70ZM125 70V86H149V70Z"
          />
        </g>
      </svg>
      <b>FLUTLICHT</b>
      <small>3 SPIELERKARTEN</small>
    </div>
  );
}
function Card({ n }: { n: number }) {
  const c = teams[Math.floor(n / 12)],
    p = player(n);
  return (
    <div className="px9-card" style={accent(n)}>
      <div className="px9-in">
        <div className="px9-photo">
          <Portrait id={Math.floor(n / 12)} index={n % 12} />
        </div>
        <div className="px9-rating">
          {p.skill}
          <small>{p.role}</small>
        </div>
        <span className="px9-f9">F9</span>
        <div className="px9-title">
          <small>{rarity(n)}</small>
          <b>{p.name}</b>
          <small>
            {c.short} / NR. {p.number}
          </small>
        </div>
      </div>
    </div>
  );
}

function soundtrack(ctx: AudioContext, tear: boolean, rare: boolean) {
  const at = ctx.currentTime;
  const n = ctx.createBuffer(
    1,
    Math.floor(ctx.sampleRate * 0.55),
    ctx.sampleRate,
  );
  const samples = n.getChannelData(0);
  for (let i = 0; i < samples.length; i++)
    samples[i] =
      (Math.random() * 2 - 1) * (tear ? Math.abs(Math.sin(i * 0.012)) : 1);
  const g = ctx.createGain(),
    src = ctx.createBufferSource(),
    filter = ctx.createBiquadFilter();
  src.buffer = n;
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(tear ? 6400 : 400, at);
  filter.frequency.exponentialRampToValueAtTime(tear ? 750 : 5400, at + 0.45);
  g.gain.setValueAtTime(0.001, at);
  g.gain.linearRampToValueAtTime(0.15, at + (tear ? 0.05 : 0.33));
  g.gain.exponentialRampToValueAtTime(0.001, at + 0.54);
  src.connect(filter).connect(g).connect(ctx.destination);
  src.start();
  const t = at + (tear ? 0.95 : 0.36);
  const chord = rare
    ? [98, 392, 494, 587, 784, 988, 1175]
    : [98, 392, 587, 784];
  chord.forEach((f, i) => {
    const osc = ctx.createOscillator(),
      gain = ctx.createGain(),
      start = t + i * 0.048;
    osc.frequency.setValueAtTime(i ? f : 160, start);
    if (!i) osc.frequency.exponentialRampToValueAtTime(41, start + 0.3);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(i ? 0.047 : 0.18, start + 0.009);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + (i ? 0.98 : 0.37));
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 1);
  });
}

export default function Pack({
  cards,
  counts,
  sound,
  haptic,
  onDone,
}: {
  cards: number[];
  counts: number[];
  sound: boolean;
  haptic: boolean;
  onDone: () => void;
}) {
  const [step, set] = useState(-1);
  const [busy, lock] = useState(false);
  const ctx = useRef<AudioContext | null>(null),
    timer = useRef<number>(0);
  const gesture = useRef<{ x: number; y: number } | null>(null);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const sealed = step < 0,
    complete = step >= cards.length;
  const n = cards[Math.max(0, Math.min(step, cards.length - 1))];
  const face = sealed
    ? "Pack öffnen"
    : step === cards.length - 1
      ? "Alle Karten"
      : "Nächste Karte";
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      void ctx.current?.close();
    },
    [],
  );
  useEffect(() => {
    if (!sound) void ctx.current?.suspend();
  }, [sound]);
  function advance() {
    if (busy || complete) return;
    const i = step + 1;
    set(i);
    if (i === cards.length) return;
    const rare = ["Elite", "Ikone"].includes(rarity(cards[i]));
    if (haptic)
      navigator.vibrate?.(
        sealed ? [20, 24, 16, 30, 30] : rare ? [18, 24, 32] : 15,
      );
    if (sound)
      try {
        ctx.current ??= new AudioContext();
        void ctx.current.resume();
        soundtrack(ctx.current, sealed, rare);
      } catch {}
    if (!reduced) {
      lock(true);
      timer.current = window.setTimeout(() => lock(false), sealed ? 1480 : 800);
    }
  }
  return (
    <section className="px9" style={sealed || complete ? undefined : accent(n)}>
      <div className="px9-toolbar">
        <span>F9 / SAISON 01</span>
        {!complete && (
          <button
            onClick={() => {
              clearTimeout(timer.current);
              set(cards.length);
              lock(false);
              void ctx.current?.suspend();
            }}
          >
            Überspringen ↗
          </button>
        )}
      </div>
      <h2>
        {sealed
          ? "Flutlichtpack"
          : complete
            ? "Deine Ausbeute"
            : "Spieler 0" + (step + 1) + " / 03"}
      </h2>
      <div className="px9-stage">
        <div className="px9-lamps" />
        <div className="px9-lamps px9-r" />
        <div className="px9-plinth" />
        {complete ? (
          <div className="px9-summary">
            {cards.map((v, i) => (
              <Card key={i} n={v} />
            ))}
          </div>
        ) : (
          <button
            className="px9-act"
            aria-label={sealed ? "Folie aufreißen" : "Karte weiterblättern"}
            onClick={advance}
            onPointerDown={(e) => {
              gesture.current = { x: e.clientX, y: e.clientY };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerUp={(e) => {
              const start = gesture.current;
              gesture.current = null;
              if (
                start &&
                Math.hypot(start.x - e.clientX, start.y - e.clientY) > 44 &&
                !reduced
              )
                advance();
            }}
          >
            {(sealed || step === 0) && (
              <div className={"px9-pouch" + (sealed ? "" : " px9-ripped")}>
                <div>
                  <Foil />
                </div>
                <div>
                  <Foil />
                </div>
              </div>
            )}
            {!sealed && (
              <div
                className="px9-reveal"
                key={step}
                style={
                  { "--delay": step === 0 ? ".59s" : "0s" } as CSSProperties
                }
              >
                <div className="px9-flare" />
                {Array.from({ length: 28 }, (_, i) => (
                  <i
                    key={i}
                    style={
                      {
                        "--a": i * 137 + "deg",
                        "--d": 60 + (i % 6) * 7 + "%",
                      } as CSSProperties
                    }
                  />
                ))}
                <div className="px9-flip">
                  <div className="px9-back">F9</div>
                  <Card n={n} />
                </div>
              </div>
            )}
          </button>
        )}
      </div>
      <div className="px9-note" aria-live="polite">
        {complete
          ? cards.filter((v) => counts[v] === 1).length +
            " neu · " +
            cards.filter((v) => counts[v] > 1).length +
            " doppelt · Im Album gespeichert"
          : sealed
            ? "Zum Öffnen über die Folie wischen oder tippen"
            : busy
              ? ""
              : player(n).name +
                " · " +
                teams[Math.floor(n / 12)].name +
                " · " +
                rarity(n) +
                " · " +
                (counts[n] === 1
                  ? "Neu!"
                  : tier(counts[n]) > tier(counts[n] - 1)
                    ? "Jetzt Stufe " + tier(counts[n])
                    : counts[n] + "× im Album")}
      </div>
      <button
        className="primary"
        disabled={busy}
        onClick={complete ? onDone : advance}
      >
        {complete ? "Fertig" : busy ? "Enthüllung …" : face + " →"}
      </button>
    </section>
  );
}
