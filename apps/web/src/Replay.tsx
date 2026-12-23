import React, { memo, useEffect, useId, useRef, useState } from "react";
import type {
  Event as Turn,
  Slot,
} from "../../../packages/game-types/index.ts";
import "./replay.css";

type P = [number, number];
const lime = "#c5ff42",
  coral = "#ff7e72",
  gold = "#ffc953";
const pass: P = [78, 154];
const runners: P[] = [pass, [250, 115], [182, 198], [130, 55]];
const backs: P[] = [
  [279, 102],
  [258, 47],
  [310, 163],
  [157, 126],
];
// Receive the first pass, draw a defender, release the runner.
const plays: { catch: P; release: P; finish: P; start: P; side: number }[] = [
  {
    catch: [190, 136],
    release: [180, 139],
    finish: [330, 91],
    start: [191, 50],
    side: 1,
  },
  {
    catch: [230, 38],
    release: [337, 39],
    finish: [319, 143],
    start: [198, 183],
    side: -1,
  },
  {
    catch: [173, 112],
    release: [196, 109],
    finish: [342, 130],
    start: [204, 173],
    side: -1,
  },
  {
    catch: [153, 202],
    release: [221, 188],
    finish: [333, 166],
    start: [212, 210],
    side: 1,
  },
];
const patterns: P[][] = [
  [
    [203, 126],
    [275, 68],
    [300, 138],
    [171, 156],
  ],
  [
    [310, 56],
    [280, 32],
    [324, 143],
    [242, 113],
  ],
  [
    [344, 114],
    [331, 73],
    [333, 166],
    [298, 132],
  ],
  [
    [220, 108],
    [225, 56],
    [275, 161],
    [107, 160],
  ],
];
const clamp = (v: number) => Math.max(0, Math.min(1, v));
function mix(a: P, b: P, f: number, bend = 0): P {
  const u = clamp(f);
  return [
    a[0] + (b[0] - a[0]) * u,
    a[1] + (b[1] - a[1]) * u + 4 * bend * u * (1 - u),
  ];
}
const duration = 3.86;
function ease(v: number) {
  const x = clamp(v);
  return x * x * (3 - 2 * x);
}

// Reuse the same terraces at both ends. Seeded seats keep the crowd still
// between frames and cost one SVG pattern rather than hundreds of nodes.
const seats = Array.from({ length: 77 }, (_, i) => ({
  x: (i % 11) * 6 + ((i * 37) % 5) * 0.46,
  y: Math.floor(i / 11) * 5 + 1 + ((i * 19) % 3) * 0.65,
  color: [
    "#6e89a2",
    "#324963",
    "#9fcad4",
    "#405a76",
    "#161e36",
    "#334452",
    lime,
  ][(i * i * 3 + i * 19 + Math.floor(i / 11)) % 7],
}));

export const Pitch = memo(function Pitch({ id }: { id: string }) {
  return (
    <>
      <defs>
        <pattern
          id={id + "fans"}
          width="66"
          height="35"
          patternUnits="userSpaceOnUse"
        >
          <rect width="66" height="35" fill="#071325" />
          {seats.map(({ x, y, color }, i) => (
            <g key={i}>
              <ellipse cx={x} cy={y} rx="2.1" ry="1.4" fill={color} />
              <circle cx={x} cy={y - 0.7} r="1" fill="#09121b" />
            </g>
          ))}
        </pattern>
        <radialGradient id={id + "flare"}>
          <stop stopColor="#f4ffff" stopOpacity=".95" />
          <stop offset=".18" stopColor="#bbecff" stopOpacity=".42" />
          <stop offset="1" stopColor="#b0d9ff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id + "grass"} x2="0" y2="1">
          <stop stopColor="#0d3335" />
          <stop offset=".5" stopColor="#1c5850" />
          <stop offset="1" stopColor="#0c3131" />
        </linearGradient>
        <radialGradient id={id + "v"}>
          <stop offset=".35" stopColor="#010c15" stopOpacity="0" />
          <stop offset="1" stopColor="#00131e" stopOpacity=".54" />
        </radialGradient>
        <pattern
          id={id + "mow"}
          width="88"
          height="240"
          patternUnits="userSpaceOnUse"
        >
          <path d="M0 0H44V240H0Z" fill="#89c490" opacity=".075" />
        </pattern>
        <pattern
          id={id + "net"}
          width="4"
          height="4"
          patternUnits="userSpaceOnUse"
        >
          <path d="M0 0H4V4" stroke="#bce5fd" strokeWidth="1.2" fill="none" />
        </pattern>
        <pattern
          id={id + "lights"}
          width="14"
          height="6"
          patternUnits="userSpaceOnUse"
        >
          <rect width="10" height="4" rx="1" fill="#cffaff" />
        </pattern>
        <linearGradient id={id + "beam"} x2="0" y2="1">
          <stop stopColor="#a2e8ff" stopOpacity=".19" />
          <stop offset="1" stopColor="#a2e8ff" stopOpacity="0" />
        </linearGradient>
        {([lime, coral, "white"] as const).map((c, i) => (
          <marker
            id={id + "tip" + i}
            key={c}
            markerWidth="7"
            markerHeight="7"
            refX="5"
            refY="3"
            orient="auto"
          >
            <path d="M0 0L6 3L0 6 1.6 3Z" fill={c} />
          </marker>
        ))}
      </defs>
      <rect
        x="-32"
        y="-42"
        width="552"
        height="324"
        fill={"url(#" + id + "fans)"}
      />
      <rect width="471" height="240" fill={"url(#" + id + "grass)"} />
      <rect width="471" height="240" fill={"url(#" + id + "mow)"} />
      <rect width="471" height="240" fill={"url(#" + id + "v)"} />
      <path
        fill="none"
        stroke="#dbfff6"
        strokeWidth="1.4"
        opacity=".46"
        d="M0 16H437V224H0 M29 16V224M29 60A60 60 0 0 1 29 180M437 43H337V197H437M437 77H397V163H437M337 91Q299 120 337 149M425 16Q425 28 437 28M425 224Q425 212 437 212"
      />
      <circle cx="372" cy="120" r="2" fill="#c6f7ee" opacity=".55" />
      <path
        d="M436 91L458 95V145L436 149Z"
        fill={"url(#" + id + "net)"}
        stroke="#d4f7ff"
        opacity=".65"
      />
      <path
        d="M440 92H436V148H440"
        fill="none"
        stroke="#edfaff"
        strokeWidth="3"
        strokeLinecap="round"
      />
      {[0, 1].map((i) => (
        <g key={i} transform={i ? "translate(480 240) rotate(180)" : ""}>
          <rect width="480" height="10" fill="#041820" />
          <path d="M0 -3H480M0 -16H480" stroke="#010611" strokeWidth="2" />
          {[74, 382].map((x) => (
            <ellipse
              key={x}
              cx={x}
              cy={4}
              rx={80}
              ry={23}
              opacity=".68"
              fill={"url(#" + id + "flare)"}
            />
          ))}
          <path
            d="M0 0H480"
            stroke={"url(#" + id + "lights)"}
            strokeWidth="9"
            opacity=".5"
          />
          <path
            d="M40 1H119L220 140H-10ZM343 1H426L490 140H234Z"
            fill={"url(#" + id + "beam)"}
          />
          <path
            d="M40 4H119M343 4H426"
            stroke="#d1fbff"
            strokeWidth="3"
            className="f9-flood"
          />
        </g>
      ))}
    </>
  );
});
export function Player({
  at,
  to,
  color,
  t,
  run,
  dive = 0,
  celebrate = 0,
}: {
  at: P;
  to: P;
  color: string;
  t: number;
  run: boolean;
  dive?: number;
  celebrate?: number;
}) {
  const step = run ? Math.sin(t * 23 + to[1]) * 5 : 1.5;
  const angle = (Math.atan2(to[1] - at[1], to[0] - at[0]) * 180) / Math.PI;
  const reach = 10 + celebrate * 5;
  const arm = step * (1 - celebrate);
  return (
    <g transform={"translate(" + at.join(" ") + ")"}>
      <ellipse cx="-2" cy="5" rx="10" ry="7" fill="#001317" opacity=".47" />
      <g transform={"rotate(" + angle + ")"}>
        <path
          d={`M${step - 4 - dive * 7} -3h2M${-step - 4 - dive * 7} 3h2`}
          stroke="#fff"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          d={`M${step - 4 - dive * 7} -3L-2 -3M${-step - 4 - dive * 7} 3L-2 3`}
          stroke="#101c29"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path
          d={`M${-arm + dive * 10} ${-reach}L0 -5M${arm + dive * 10} ${reach}L0 5`}
          stroke={color}
          strokeWidth="4"
          strokeLinecap="round"
        />
        <rect x="-5" y="-8" width="10" height="16" rx="4" fill={color} />
        <path d="M-3 -7V7" stroke="#02121c" opacity=".36" strokeWidth="2" />
        <circle cx="2.7" cy="0" r="4.65" fill="#c78256" />
        <circle cx="1" cy="0" r="4.4" fill="#182032" />
      </g>
    </g>
  );
}
function Scene({
  off,
  def,
  event,
  t,
}: {
  off: Slot | null;
  def: Slot | null;
  event?: Turn;
  t: number;
}) {
  const id = "pitch" + useId().replace(/[^a-z0-9]/gi, "");
  const p = plays[off ?? 0];
  const block = !!event && !event.goal && event.power <= 0;
  const impact = block ? 2.09 : event?.goal ? 2.4 : 2.29;
  const target: P = [449, 120 + p.side * 19];
  const hit: P = block
    ? mix(p.finish, target, 0.45)
    : event?.goal
      ? target
      : [420, 120 + p.side * 14];
  const from: P[] = [
    pass,
    off === 0 ? runners[1] : mix(p.catch, [212, 120], 0.28),
    p.start,
    off === 0 ? runners[2] : runners[1],
  ];
  const towards: P[] = [
    [145, 147],
    p.release,
    p.finish,
    off === 0 ? [265, 194] : [268, 115],
  ];
  const attack = off !== null ? from : runners;
  const defense = def === null ? backs : patterns[def];
  const ballAt = (s: number): P => {
    if (s < 0.7)
      return mix(pass, p.catch, (s - 0.15) / 0.55, off === 1 ? -12 : 0);
    if (s < 1.18) return mix(p.catch, p.release, (s - 0.7) / 0.48);
    if (s < 1.75)
      return mix(p.release, p.finish, (s - 1.18) / 0.57, off === 1 ? 10 : 0);
    if (s < impact) return mix(p.finish, hit, (s - 1.85) / (impact - 1.85));
    const rebound: P = block
      ? [hit[0] - 60, hit[1] - 35]
      : event?.goal
        ? [441, hit[1] + 2]
        : [391, hit[1] + p.side * 63];
    return mix(hit, rebound, 1 - Math.exp(-7 * (s - impact)));
  };
  const b = ballAt(t),
    rise =
      (off === 1 ? 12 : 3) * Math.sin(Math.PI * clamp((t - 1.18) / 0.57)) +
      4 * Math.sin(Math.PI * clamp((t - 1.85) / (impact - 1.85)));
  const leap = block ? 0 : clamp((t - 1.94) / 0.35);
  const keeper: P = [414, 120 + (event?.goal ? -1 : 1) * p.side * leap * 15];
  const path = (a: P, b: P, i: number, key: string) => (
    <path
      key={key}
      d={"M" + a.join(" ") + "L" + b.join(" ")}
      stroke={[lime, coral, "white"][i]}
      strokeWidth={2}
      fill="none"
      strokeDasharray={i === 2 ? "5 5" : undefined}
      markerEnd={"url(#" + id + "tip" + i + ")"}
    />
  );
  const after = t - impact;
  const celebration = event?.goal ? ease((after - 0.06) / 1.07) : 0;
  const shock = after > 0 ? Math.sin(after * 51) * Math.exp(-11 * after) : 0;
  // A continuous tracking shot eases into a tighter view for the finish.
  // Keep the penalty area inside the frame through both corners of the net.
  const pan = ease((t - 1.08) / 1.25);
  const follow = ease(t / 1.26);
  const zoom =
    1 + 0.21 * follow + 0.47 * pan - 0.32 * ease((after - 0.12) / 1.1);
  const x = -17 * (follow - pan) - 466 * (zoom - 1) * pan + 4 * shock;
  const y =
    (120 + ((p.finish[1] - 120) * 0.4 + p.side * 20 * celebration)) *
      (1 - zoom) +
    2 * shock;
  const stadium = !!event;
  const burst = after > 0 ? Math.exp(-5 * after) : 0;
  const reveal = ease((after - 0.08) / 0.25);
  const desc = event
    ? event.goal
      ? "Tor"
      : block
        ? "Abgewehrt"
        : "Parade"
    : def !== null
      ? "Laufwege der Abwehr"
      : "Laufwege im Angriff";
  return (
    <svg
      viewBox={stadium ? "0 -20 480 280" : "0 0 480 240"}
      className={stadium ? "f9-field f9-live" : "f9-field"}
      role="img"
      aria-label={desc}
    >
      <g transform={`translate(${x} ${y}) scale(${zoom})`}>
        <Pitch id={id} />
        {event?.goal && after >= 0 && (
          <g>
            <path
              d={`M436 91L458 95 Q${458 + Math.max(0, 20 * shock)} ${target[1]} 458 145L436 149Z`}
              fill={"url(#" + id + "net)"}
              stroke="white"
              opacity={0.35 + burst * 0.65}
            />
            <ellipse
              cx="451"
              cy={target[1]}
              rx="38"
              ry="50"
              opacity={burst}
              fill={"url(#" + id + "flare)"}
            />
          </g>
        )}
        {off !== null && (
          <g opacity={event ? 0.42 * clamp((2.3 - t) / 0.8) : 0.96}>
            {path(pass, p.catch, 2, "open")}
            {path(from[1], p.release, 0, "run")}
            {path(p.release, p.finish, 2, "assist")}
            {path(p.start, p.finish, 0, "strike")}
          </g>
        )}
        {def !== null &&
          !event &&
          defense.map((a, i) => path(backs[i], a, 1, "d" + i))}
        {backs.map((start, i) => {
          const marking = block && i === 2;
          const dest = marking ? hit : defense[i];
          const progress = event
            ? clamp((t - 0.18) / (marking ? 1.91 : 1.52))
            : 0;
          return (
            <Player
              key={i}
              at={mix(start, dest, progress)}
              to={progress === 1 ? b : dest === start ? pass : dest}
              color={coral}
              t={t}
              run={progress > 0 && progress < 1}
            />
          );
        })}
        {attack.map((start, i) => {
          const end = [1.6, 1.18, 1.75, 1.85][i];
          const endPos = towards[i];
          let at = mix(start, endPos, t / end);
          if (i === 1)
            at =
              t < 0.7
                ? mix(start, p.catch, t / 0.7)
                : mix(p.catch, p.release, (t - 0.7) / 0.48);
          // The scorer wheels towards the touchline. Teammates peel off to follow.
          const party: P[] = [
            [235, 130],
            [301, 110 + p.side * 48],
            [373, 120 + p.side * 83],
            [332, 120 + p.side * 55],
          ];
          const visible = event
            ? mix(at, party[i], celebration, (i === 2 ? -12 : 7) * p.side)
            : start;
          return (
            <Player
              key={i}
              at={[visible[0] - 8, visible[1]]}
              to={
                celebration > 0
                  ? [party[i][0] + 2, party[i][1] + p.side * 8]
                  : event && t < end
                    ? endPos
                    : target
              }
              celebrate={
                i === 2 ? ease((after - 0.06) / 0.3) * (event?.goal ? 1 : 0) : 0
              }
              color={lime}
              t={t}
              run={!!event && (t < end || (celebration > 0 && celebration < 1))}
            />
          );
        })}
        <Player
          at={keeper}
          to={
            leap
              ? [414, keeper[1] + p.side * (event?.goal ? -10 : 10)]
              : [150, 120]
          }
          color={gold}
          t={t}
          run={false}
          dive={leap}
        />
        {event && t > 1.85 && t < impact + 0.18 && (
          <path
            d={"M" + ballAt(t - 0.12).join(" ") + "L" + b.join(" ")}
            stroke="white"
            opacity=".56"
            strokeWidth="3"
          />
        )}
        {event && t > impact && t < impact + 0.6 && (
          <circle
            cx={hit[0]}
            cy={hit[1]}
            r={8 + 70 * (t - impact)}
            stroke={event.goal ? lime : "white"}
            strokeWidth="3"
            opacity={1 - (t - impact) / 0.6}
            fill="none"
          />
        )}
        <ellipse
          cx={b[0]}
          cy={b[1] + 4}
          rx="6"
          ry="3"
          fill="#00151d"
          opacity=".6"
        />
        <g transform={`translate(${b[0]} ${b[1] - rise}) rotate(${t * 540})`}>
          <circle r="5.6" fill="white" stroke="#192428" strokeWidth="1" />
          <path d="M0 -2.7L2.6 -.8 1.5 2H-1.5L-2.6 -.8Z" fill="#14202c" />
        </g>
      </g>
      {stadium && (
        <>
          {/* The fascia stays anchored to the viewport as the camera travels. */}
          {[0, 1].map((n) => (
            <g key={n} transform={n ? "translate(480 240) rotate(180)" : ""}>
              <rect
                x="0"
                y="-20"
                width="480"
                height="16"
                fill={"url(#" + id + "fans)"}
              />
              <rect x="0" y="-5" width="480" height="6" fill="#0b1528" />
              <path
                d="M0 -3H480"
                stroke={event?.goal && after >= 0 ? lime : "#89ccff"}
                strokeWidth="2"
                opacity={0.5 + burst * 0.5}
              />
              {Array.from({ length: 13 }, (_, i) => (
                <ellipse
                  key={i}
                  cx={(i * 73 + 29 * n + 17) % 479}
                  cy={-9 - ((i * 7) % 10)}
                  rx="17"
                  ry="13"
                  fill={"url(#" + id + "flare)"}
                  opacity={
                    Math.pow(Math.max(0, Math.sin(t * 7 + i * 2.7 + n)), 12) *
                    (0.38 + burst * 0.62)
                  }
                />
              ))}
            </g>
          ))}
          {after >= 0 && event?.goal && (
            <>
              <path
                d="M0 -20H480V260H0Z"
                fill="#f3ffb0"
                opacity={burst * 0.18}
              />
              {Array.from({ length: 46 }, (_, i) => {
                const u = clamp(after / 1.52);
                const x0 = i % 2 ? 480 : 0;
                const sx = x0 + (i % 2 ? -1 : 1) * (((i * 97) % 247) + 34) * u;
                const sy =
                  249 - (((i * 53) % 196) + 190) * 4 * u * (1 - u) + 92 * u * u;
                return (
                  <rect
                    key={i}
                    x="-3.6"
                    y="-1.5"
                    width="7.2"
                    height="3"
                    fill={[lime, "#eaffff", gold, "#66c5ff"][i % 4]}
                    transform={`translate(${sx} ${sy}) rotate(${i * 26 + u * (427 + i * 27)}) scale(1 ${0.25 + Math.abs(Math.sin(u * 19 + i))})`}
                  />
                );
              })}
            </>
          )}
          {reveal > 0 && (
            <g
              opacity={reveal}
              transform={`translate(${-50 * (1 - reveal)} 0)`}
            >
              <path d="M0 166H174L156 219H0Z" fill="#020913" opacity=".92" />
              <path
                d="M0 166H174L172 170H0Z"
                fill={event?.goal ? lime : coral}
              />
              <text
                x="12"
                y="205"
                fontFamily="Arial,sans-serif"
                fontSize="32"
                fill={event?.goal ? lime : "#fff"}
                fontWeight="1000"
                fontStyle="italic"
                letterSpacing="-1"
              >
                {event?.goal ? "TOR!" : block ? "BLOCK" : "PARADE"}
              </text>
            </g>
          )}
        </>
      )}
    </svg>
  );
}
export function Preview({
  card,
  defending,
}: {
  card: Slot | null;
  defending: boolean;
}) {
  return (
    <Scene t={0} off={defending ? null : card} def={defending ? card : null} />
  );
}
export default function Replay({
  event,
  reduced,
  onFinish,
}: {
  event: Turn;
  reduced: boolean;
  onFinish: () => void;
}) {
  const [time, setTime] = useState(0);
  const finish = useRef(onFinish);
  useEffect(() => {
    finish.current = onFinish;
  }, [onFinish]);
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    const start = performance.now();
    let frame = 0;
    const complete = () => {
      done.current = true;
      finish.current();
    };
    if (reduced) {
      const timeout = setTimeout(complete, 100);
      return () => clearTimeout(timeout);
    }
    function tick(now: number) {
      const elapsed = Math.max(0, (now - start) / 1000);
      setTime(Math.min(duration, elapsed));
      if (elapsed < duration) frame = requestAnimationFrame(tick);
      else complete();
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [reduced]);
  return (
    <Scene
      t={reduced ? duration : time}
      off={event.off.card}
      def={event.def.card}
      event={event}
    />
  );
}
