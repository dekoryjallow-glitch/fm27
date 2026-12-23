// Falsche 9 · "Spielzug selbst spielen" mockup. Single player, runs entirely in the browser.
const $ = (s) => document.querySelector(s);
const cv = $("#c"), g = cv.getContext("2d");
g.scale(2, 2); // logical 390 x 560
const img = {};
for (const n of ["stadium", "att", "def", "gk", "att_red", "def_lime"]) {
  img[n] = new Image(); img[n].src = "/" + n + ".webp";
}
// Pitch space: x in metres across (-17..17), y = metres from the goal line.
const P = (x, y) => {
  const t = y / 32, s = 0.66 + 0.46 * t;
  return { x: 195 + x * s * 10.2, y: 172 + 372 * Math.pow(Math.max(t, 0), 1.08), s };
};
const GOAL = { x: 195, top: 122, base: 172, half: 74 };
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const NAMES = [["Kito", "Voss", "Güler", "Reis"], ["Arslan", "Núñez", "Malik", "Kern"]];
let S; // whole match state

function newMatch() {
  S = { score: [0, 0], turn: 0, penalties: false, mode: "idle" };
  nextAttack();
}
function nextAttack() {
  const side = S.turn % 2; // 0: you attack
  S.side = side;
  S.penalties = S.turn >= 6;
  if (S.penalties) return startShot({ x: 0, y: 11, q: 0.75 }, side);
  const men = [
    { x: rnd(-3, 3), y: 29 },
    { x: rnd(-13, -9), y: rnd(17, 21) },
    { x: rnd(9, 13), y: rnd(15, 20) },
    { x: rnd(-4, 4), y: rnd(9, 13) },
  ];
  men.forEach((m, i) => (m.name = NAMES[side][i]));
  const defs = [
    { x: rnd(-8, -4), y: rnd(12, 15) },
    { x: rnd(4, 8), y: rnd(11, 14) },
    { x: rnd(-2, 3), y: rnd(19, 23) },
  ];
  Object.assign(S, { men, defs, ball: { ...men[0] }, carrier: 0, passes: 2, mode: "choose", keeper: 0, note: "" });
  ui();
}
// Shot quality 0..1: closer, more central and less marked is better. All visible.
function quality(m) {
  const near = Math.min(...S.defs.map((d) => dist(d, m)));
  const range = clamp(1 - (Math.hypot(m.x * 0.7, m.y) - 8) / 24, 0.08, 1);
  return clamp(range * clamp(near / 8, 0.35, 1), 0.06, 0.95);
}
const word = (q) => (q > 0.6 ? "freie Bahn" : q > 0.33 ? "machbar" : "schwer");
const colour = (q) => (q > 0.6 ? "#c6ff3d" : q > 0.33 ? "#ffd23d" : "#ff7a66");

function ui() {
  $("#h").textContent = S.score[0];
  $("#a").textContent = S.score[1];
  $("#turn").textContent = S.penalties ? "Elfmeterschießen" : `${S.side ? "Angriff CPU" : "Dein Angriff"} ${Math.floor(S.turn / 2) + 1} von 3`;
  $("#task").className = S.side ? "def" : "";
  const btn = $("#btn"), hint = $("#hint");
  btn.hidden = true; hint.textContent = "";
  const t = (a) => ($("#task").textContent = a);
  if (S.mode === "choose" && !S.side) {
    t(S.passes ? `Tippe einen Mitspieler an (noch ${S.passes} ${S.passes > 1 ? "Pässe" : "Pass"}) oder schieß.` : "Keine Pässe mehr. Schieß!");
    btn.hidden = false;
    btn.textContent = `Jetzt schießen · ${word(quality(S.men[S.carrier]))}`;
    if (S.passes) hint.textContent = "Die Abwehr springt in einen Passweg, am liebsten zum gefährlichsten Mann. Überrasch sie.";
  } else if (S.mode === "choose") {
    t("Wen spielt die CPU an? Tippe ihn an und stell ihn zu.");
    hint.textContent = `Die CPU hat noch ${S.passes} ${S.passes > 1 ? "Pässe" : "Pass"}. Grün heißt: von dort wird es gefährlich.`;
  } else if (S.mode === "aim") {
    t(S.penalties ? "Elfmeter: Tippe ins Tor, wohin du schießt." : "Tippe ins Tor, wohin du schießt.");
    hint.textContent = "Ecken hält der Torwart schwerer. Aber du triffst sie schwerer.";
  } else if (S.mode === "timing") {
    t("Tippe, wenn der Balken im Grün ist!");
    hint.textContent = "Je näher an der Mitte, desto genauer dein Schuss.";
  } else if (S.mode === "dive") {
    t("Du bist der Torwart. Tippe ins Tor, wohin du springst.");
  } else t(S.note || "…");
}
function finish(text, goal) {
  if (goal) S.score[S.side]++;
  S.mode = "result"; S.note = text; S.banner = goal ? "TOR!" : S.bannerWord;
  ui();
  const [a, b] = S.score, n = S.turn + 1;
  const over = n >= 6 && n % 2 === 0 && a !== b;
  const btn = $("#btn");
  btn.hidden = false;
  btn.textContent = over ? (a > b ? "Du gewinnst! Revanche" : "CPU gewinnt. Revanche") : n === 6 ? "Unentschieden: Elfmeterschießen →" : "Weiter →";
  S.over = over;
}
async function move(from, to, ms) {
  const start = performance.now();
  await new Promise((done) => {
    (function step(now) {
      const k = clamp((now - start) / ms, 0, 1);
      S.ball = { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
      k < 1 ? requestAnimationFrame(step) : done();
    })(start);
  });
}
// Defenders drift towards the ball after every pass, visibly closing space.
function shift(target) {
  S.defs.forEach((d) => {
    d.x += (target.x - d.x) * 0.22 + rnd(-1, 1);
    d.y += (target.y - d.y) * 0.18;
  });
}
function weighted(list, w) {
  let r = Math.random() * w.reduce((a, b) => a + b, 0);
  return list.find((_, i) => (r -= w[i]) < 0) ?? list[list.length - 1];
}
const others = () => [1, 2, 3, 0].filter((i) => i !== S.carrier);
async function passTo(i) {
  S.mode = "busy"; S.note = "Pass …"; ui();
  const from = S.men[S.carrier], to = S.men[i];
  // The CPU secretly jumps one lane, preferring the more dangerous receiver.
  const jump = weighted(others(), others().map((j) => 0.15 + quality(S.men[j]) ** 2));
  const d = S.defs.reduce((a, b) => (dist(a, S.men[jump]) < dist(b, S.men[jump]) ? a : b));
  const lane = { x: (from.x + S.men[jump].x) / 2, y: (from.y + S.men[jump].y) / 2 };
  Object.assign(d, lane);
  if (jump === i) {
    await move(from, lane, 350);
    S.bannerWord = "ABGEFANGEN";
    return finish("Abgefangen. Die CPU hat genau diesen Pass erwartet.", false);
  }
  await move(from, to, 420);
  S.carrier = i; S.passes--; shift(to);
  S.mode = "choose"; ui();
}
async function cover(i) {
  S.mode = "busy"; S.note = "…"; ui();
  const from = S.men[S.carrier];
  const pick = weighted(others(), others().map((j) => 0.15 + quality(S.men[j]) ** 2));
  const d = S.defs.reduce((a, b) => (dist(a, S.men[i]) < dist(b, S.men[i]) ? a : b));
  d.x = S.men[i].x; d.y = S.men[i].y + 2;
  await wait(350);
  if (pick === i) {
    await move(from, S.men[i], 380);
    S.bannerWord = "BALL GEHOLT";
    return finish("Richtig gelesen! Du hast den Pass abgefangen.", false);
  }
  await move(from, S.men[pick], 420);
  S.carrier = pick; S.passes--; shift(S.men[pick]);
  if (!S.passes || quality(S.men[pick]) > 0.62) return startShot(S.men[pick], 1, quality(S.men[pick]));
  S.mode = "choose"; ui();
}
function startShot(m, side, q = m.q ?? quality(m)) {
  S.side = side;
  S.shooter = { x: m.x, y: m.y, q };
  if (S.penalties) { S.men = [{ ...S.shooter, name: NAMES[side][3] }]; S.defs = []; S.carrier = 0; }
  S.ball = { x: m.x, y: m.y };
  S.keeper = 0; S.aim = null; S.banner = "";
  S.mode = side ? "dive" : "aim";
  ui();
}
function timing() {
  S.mode = "timing"; S.started = performance.now(); ui();
}
const needle = () => Math.sin((performance.now() - S.started) / (170 + S.shooter.q * 160));
async function shoot(tx, ty, err, dive) {
  S.mode = "busy"; S.note = "Schuss …"; ui();
  const q = S.shooter.q;
  const spread = 4 + err * 55 + (1 - q) * 26;
  const x = tx + rnd(-spread, spread), y = ty + rnd(-spread, spread) * 0.6;
  S.keeper = dive - GOAL.x;
  const from = P(S.ball.x, S.ball.y), start = performance.now();
  await new Promise((done) => {
    (function step(now) {
      const k = clamp((now - start) / 450, 0, 1);
      S.flight = { x: from.x + (x - from.x) * k, y: from.y + (y - from.y) * k - Math.sin(k * Math.PI) * 30, k };
      k < 1 ? requestAnimationFrame(step) : done();
    })(start);
  });
  const inside = Math.abs(x - GOAL.x) < GOAL.half && y > GOAL.top && y < GOAL.base + 6;
  const saved = inside && Math.abs(x - dive) < 25 + (1 - q) * 16;
  S.bannerWord = saved ? "PARADE" : "VORBEI";
  finish(saved ? "Der Torwart hat ihn." : inside ? "Drin!" : "Knapp daneben.", inside && !saved);
}
function tapGoal(p) {
  const x = clamp(p.x, GOAL.x - GOAL.half + 6, GOAL.x + GOAL.half - 6);
  const y = clamp(p.y, GOAL.top + 6, GOAL.base - 6);
  if (S.mode === "aim") { S.aim = { x, y }; timing(); }
  else {
    // CPU shooter picks a corner or the middle without seeing your dive.
    const tx = GOAL.x + [-52, 0, 52][Math.floor(Math.random() * 3)];
    shoot(tx, rnd(GOAL.top + 12, GOAL.base - 10), rnd(0.05, 0.45), x);
  }
}
cv.addEventListener("pointerdown", (e) => {
  const r = cv.getBoundingClientRect();
  const k = Math.min(r.width / 390, r.height / 560);
  const p = { x: (e.clientX - r.left - (r.width - 390 * k) / 2) / k, y: (e.clientY - r.top - (r.height - 560 * k) / 2) / k };
  if (S.mode === "timing") {
    const err = clamp(Math.abs(needle()) - 0.1, 0, 1);
    return void shoot(S.aim.x, S.aim.y, err, GOAL.x + weighted([-48, 0, 48], [1, 1, 1]));
  }
  if ((S.mode === "aim" || S.mode === "dive") && p.y < 250) return tapGoal(p);
  if (S.mode !== "choose") return;
  const hit = others()
    .map((i) => ({ i, d: dist(p, { x: P(S.men[i].x, S.men[i].y).x, y: P(S.men[i].x, S.men[i].y).y - 34 }) }))
    .sort((a, b) => a.d - b.d)[0];
  if (hit.d > 52 || !S.passes) return;
  S.side ? cover(hit.i) : passTo(hit.i);
});
$("#btn").addEventListener("click", () => {
  if (S.mode === "choose") return startShot(S.men[S.carrier], 0);
  if (S.mode !== "result") return;
  if (S.over) return newMatch();
  S.turn++; S.flight = null; S.banner = ""; nextAttack();
});

function line(a, b) { g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); }
function poly(pts, fill) {
  g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); } else g.stroke();
}
function sprite(im, x, y, h) {
  g.fillStyle = "#0006"; g.beginPath(); g.ellipse(x, y, h * 0.2, h * 0.06, 0, 0, 7); g.fill();
  if (im.complete && im.width) g.drawImage(im, x - (h * im.width) / im.height / 2, y - h, (h * im.width) / im.height, h);
}
function tag(text, x, y, bg, fg = "#000") {
  g.font = "800 11px system-ui"; g.textAlign = "center";
  const w = g.measureText(text).width + 12;
  x = clamp(x, w / 2 + 2, 388 - w / 2);
  g.fillStyle = bg; g.beginPath(); g.roundRect(x - w / 2, y - 11, w, 16, 8); g.fill();
  g.fillStyle = fg; g.fillText(text, x, y + 1);
}
function draw() {
  requestAnimationFrame(draw);
  if (!S?.men) return;
  g.clearRect(0, 0, 390, 560);
  if (img.stadium.complete && img.stadium.width) g.drawImage(img.stadium, -40, -40, 470, 215);
  g.fillStyle = "#1d6b37"; g.fillRect(0, 168, 390, 392);
  for (let y = 0; y < 34; y += 4) if ((y / 4) % 2)
    poly([P(-30, y), P(30, y), P(30, y + 4), P(-30, y + 4)], "#23783f");
  const shade = g.createLinearGradient(0, 168, 0, 560);
  shade.addColorStop(0, "#0000"); shade.addColorStop(1, "#0006");
  g.fillStyle = shade; g.fillRect(0, 168, 390, 392);
  g.strokeStyle = "#ffffffaa"; g.lineWidth = 2;
  line(P(-30, 0), P(30, 0));
  poly([P(-15, 0), P(15, 0), P(15, 14), P(-15, 14)]);
  poly([P(-8, 0), P(8, 0), P(8, 5), P(-8, 5)]);
  // goal and net
  const { x: gx, top, base, half } = GOAL;
  g.fillStyle = "#04080ecc"; g.fillRect(gx - half, top, half * 2, base - top);
  g.strokeStyle = "#ffffff44"; g.lineWidth = 1;
  for (let i = -half; i <= half; i += 10) line({ x: gx + i, y: top }, { x: gx + i, y: base });
  for (let j = top; j <= base; j += 9) line({ x: gx - half, y: j }, { x: gx + half, y: j });
  g.strokeStyle = "#fff"; g.lineWidth = 4;
  poly([{ x: gx - half, y: base }, { x: gx - half, y: top }, { x: gx + half, y: top }, { x: gx + half, y: base }, { x: gx + half, y: top }, { x: gx - half, y: top }]);
  sprite(img.gk, gx + S.keeper, base + 4, 52);

  const mine = !S.side, carrier = S.men[S.carrier];
  // passing options
  if (S.mode === "choose" && S.passes) for (const i of others()) {
    const a = P(carrier.x, carrier.y), b = P(S.men[i].x, S.men[i].y);
    g.setLineDash([6, 7]); g.lineDashOffset = -performance.now() / 40;
    g.strokeStyle = colour(quality(S.men[i])); g.lineWidth = 3; line(a, b); g.setLineDash([]);
  }
  const people = [
    ...S.men.map((m, i) => ({ m, i, im: mine ? img.att : img.att_red })),
    ...S.defs.map((m) => ({ m, im: mine ? img.def : img.def_lime })),
  ].sort((a, b) => a.m.y - b.m.y);
  for (const { m, i, im } of people) {
    // Ease positions so movement is visible instead of jumping.
    m.vx = m.vx === undefined ? m.x : m.vx + (m.x - m.vx) * 0.12;
    m.vy = m.vy === undefined ? m.y : m.vy + (m.y - m.vy) * 0.12;
    const p = P(m.vx, m.vy), h = 78 * p.s;
    if (i === S.carrier) { g.strokeStyle = "#fff"; g.lineWidth = 3; g.beginPath(); g.ellipse(p.x, p.y, 24 * p.s, 9 * p.s, 0, 0, 7); g.stroke(); }
    sprite(im, p.x, p.y, h);
    if (i === undefined) continue;
    const q = quality(m);
    tag(m.name, p.x, p.y + 14, "#000b", "#fff");
    if (S.mode === "choose") tag(i === S.carrier ? "am Ball" : word(q), p.x, p.y - h - 4, i === S.carrier ? "#fff" : colour(q));
  }
  // ball
  const b = S.flight ?? (() => { const p = P(S.ball.x, S.ball.y); return { x: p.x + 14 * p.s, y: p.y - 6, k: 0, s: p.s }; })();
  g.fillStyle = "#fff"; g.strokeStyle = "#000"; g.lineWidth = 1.5;
  g.beginPath(); g.arc(b.x, b.y, S.flight ? 8 - 3 * b.k : 7 * b.s, 0, 7); g.fill(); g.stroke();
  if (S.aim && (S.mode === "timing" || S.mode === "busy") && !S.side) {
    g.strokeStyle = "#c6ff3d"; g.lineWidth = 3; g.beginPath(); g.arc(S.aim.x, S.aim.y, 11, 0, 7); g.stroke();
    line({ x: S.aim.x - 16, y: S.aim.y }, { x: S.aim.x + 16, y: S.aim.y }); line({ x: S.aim.x, y: S.aim.y - 16 }, { x: S.aim.x, y: S.aim.y + 16 });
  }
  if (S.mode === "timing") {
    g.fillStyle = "#000c"; g.beginPath(); g.roundRect(35, 254, 320, 46, 12); g.fill();
    const green = 14 + S.shooter.q * 34;
    g.fillStyle = "#5d7a2a"; g.fillRect(195 - green * 2, 264, green * 4, 26);
    g.fillStyle = "#c6ff3d"; g.fillRect(195 - green, 264, green * 2, 26);
    g.fillStyle = "#fff"; g.fillRect(193 + needle() * 148, 258, 5, 38);
  }
  if (S.mode === "result" && S.banner) {
    g.fillStyle = "#000b"; g.fillRect(0, 270, 390, 74);
    g.fillStyle = S.banner === "TOR!" ? "#c6ff3d" : "#fff"; g.font = "italic 900 40px system-ui"; g.textAlign = "center";
    g.fillText(S.banner, 195, 320);
  }
}
newMatch();
draw();
