let ctx: AudioContext | undefined;
export function unlock() {
  try {
    ctx ??= new AudioContext();
    void ctx.resume();
  } catch {}
}
export function cue(
  event: "tap" | "lock" | "kick" | "goal" | "save" | "end",
  sound: boolean,
  haptic: boolean,
) {
  if (haptic)
    navigator.vibrate?.(
      event === "goal" ? [45, 50, 80] : event === "tap" ? 8 : 20,
    );
  const c = ctx;
  if (!sound || !c || c.state !== "running") return;
  function tone(
    f: number,
    end: number,
    duration: number,
    delay = 0,
    vol = 0.09,
  ) {
    const a = c!,
      o = a.createOscillator(),
      g = a.createGain(),
      t = a.currentTime + delay;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(end, t + duration);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    o.connect(g).connect(a.destination);
    o.start(t);
    o.stop(t + duration);
  }
  if (event === "tap") return tone(850, 440, 0.056);
  if (event === "lock") {
    tone(320, 110, 0.14);
    tone(720, 840, 0.09, 0.04);
    return;
  }
  if (event === "end") {
    tone(1800, 1700, 0.23);
    tone(1850, 1720, 0.45, 0.26);
    return;
  }
  tone(155, 38, 0.22, 0, 0.24);
  if (event === "goal")
    [392, 494, 587, 784].forEach((n, i) => tone(n, n, 0.56, i * 0.09, 0.075));
  const dur = event === "goal" ? 1.65 : event === "save" ? 0.32 : 0.12;
  const b = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate),
    data = b.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource(),
    filter = c.createBiquadFilter(),
    gain = c.createGain(),
    t = c.currentTime;
  filter.type = "bandpass";
  filter.frequency.value = event === "goal" ? 940 : 430;
  filter.Q.value = 0.7;
  gain.gain.setValueAtTime(0.01, t);
  gain.gain.linearRampToValueAtTime(0.21, t + dur * 0.16);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.buffer = b;
  src.connect(filter).connect(gain).connect(c.destination);
  src.start();
}
