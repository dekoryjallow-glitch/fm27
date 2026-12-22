let ctx: AudioContext | undefined;
export function unlock() {
  try {
    ctx ??= new AudioContext();
    void ctx.resume().catch(() => {});
  } catch {}
}

// Reuse a single short noise source across the stereo stadium, glove and net layers.
let texture: AudioBuffer | undefined;
function mix(c: AudioContext) {
  const bus = c.createGain(),
    now = c.currentTime;
  bus.connect(c.destination);
  function tone(
    f: number,
    end: number,
    duration: number,
    delay = 0,
    vol = 0.09,
  ) {
    const o = c.createOscillator(),
      g = c.createGain(),
      t = now + delay;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(end, t + duration);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + duration);
  }
  function noise(
    freq: number,
    end: number,
    dur: number,
    delay: number,
    amp: number,
    attack = 0.01,
    pan = 0,
    q = 0.75,
  ) {
    if (!texture) {
      texture = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const wave = texture.getChannelData(0);
      for (let i = 0; i < wave.length; i++) wave[i] = Math.random() * 2 - 1;
    }
    const source = c.createBufferSource(),
      filter = c.createBiquadFilter(),
      gain = c.createGain(),
      t = now + delay;
    source.buffer = texture;
    source.loop = true;
    filter.type = "bandpass";
    filter.Q.value = q;
    filter.frequency.setValueAtTime(freq, t);
    filter.frequency.exponentialRampToValueAtTime(end, t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(amp, t + attack);
    gain.gain.linearRampToValueAtTime(
      amp * 0.64,
      t + attack + (dur - attack) * 0.43,
    );
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    source.connect(filter).connect(gain);
    if (pan && c.createStereoPanner) {
      const panNode = c.createStereoPanner();
      panNode.pan.value = pan;
      gain.connect(panNode).connect(bus);
    } else gain.connect(bus);
    source.start(t, Math.random());
    source.stop(t + dur);
  }
  function strike(t: number, volume: number) {
    tone(168, 48, 0.17, t, 0.19 * volume);
    noise(1750, 280, 0.09, t, 0.14 * volume, 0.004);
    noise(940, 320, 0.22, t + 0.065, 0.04 * volume, 0.02, -0.52);
  }
  function crowd(delay: number, amp: number, duration: number, rise: number) {
    for (const side of [-1, 1]) {
      noise(280, 655 + 65 * side, duration, delay, amp, rise, side * 0.8, 1.7);
      noise(
        1100,
        1800 + 190 * side,
        duration * 0.94,
        delay + 0.04,
        amp * 0.45,
        rise,
        side * 0.6,
        1.1,
      );
    }
  }
  function stop() {
    bus.gain.setTargetAtTime(0.0001, c.currentTime, 0.018);
    setTimeout(() => bus.disconnect(), 125);
  }
  return { tone, noise, strike, crowd, stop };
}

export function atmosphere(sound: boolean): () => void {
  const c = ctx;
  if (!sound || !c || c.state !== "running") return () => {};
  const m = mix(c);
  m.crowd(0, 0.088, 3, 0.85);
  m.crowd(1.18, 0.13, 2.48, 1.05);
  m.strike(0.15, 0.55);
  m.strike(1.18, 0.68);
  m.noise(530, 1480, 0.43, 1.33, 0.047, 0.22, 0.35);
  return m.stop;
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
  const { tone, noise, strike, crowd } = mix(c);
  if (event === "tap") return tone(850, 440, 0.056);
  if (event === "lock") {
    tone(320, 110, 0.14);
    tone(720, 840, 0.09, 0.04);
    return;
  }
  if (event === "end") {
    for (const offset of [0, 0.28]) {
      const len = offset ? 0.49 : 0.19;
      tone(1670, 1780, len, offset, 0.055);
      tone(1710, 1810, len, offset, 0.035);
      noise(1900, 1650, len, offset, 0.14, 0.015, 0, 9);
    }
    return;
  }
  if (event === "kick") {
    strike(0, 1.14);
    noise(720, 1870, 0.43, 0.015, 0.069, 0.17, 0.64);
    return;
  }
  if (event === "save") {
    tone(216, 68, 0.15, 0, 0.15);
    noise(1720, 347, 0.21, 0, 0.23, 0.004, 0.52);
    crowd(0.04, 0.15, 0.93, 0.12);
    return;
  }
  // Goal: a short mesh rattle, rising crowd and a resolving three-note motif.
  strike(0, 0.85);
  for (let i = 0; i < 5; i++)
    noise(3450, 950, 0.095, i * 0.04, 0.12 / (1 + i * 0.36), 0.006, 0.6);
  crowd(0.035, 0.31, 2.12, 0.2);
  crowd(0.26, 0.17, 1.86, 0.52);
  for (const [i, f] of [392, 494, 659].entries()) {
    tone(f, f, 0.58, 0.11 + i * 0.116, 0.065);
    tone(f / 2, f / 2, 0.67, 0.11 + i * 0.116, 0.062);
    tone(f, f, 0.46, 0.3 + i * 0.116, 0.019);
  }
}
