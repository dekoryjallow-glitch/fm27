import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { connect } from "../apps/web/src/online.ts";
import { defaultOrder } from "../packages/game-engine/index.ts";
import type { Move } from "../packages/game-types/index.ts";

type Packet = { kind: string; choice?: Move | number; stage?: string };
const peers = new Map<string, Peer>(),
  sent: Packet[] = [];
class Channel extends EventEmitter {
  other!: Channel;
  send(data: Packet) {
    sent.push(data);
    queueMicrotask(() => this.other.emit("data", structuredClone(data)));
  }
  close() {
    queueMicrotask(() => this.other.emit("close"));
  }
}
class Peer extends EventEmitter {
  constructor(name?: string) {
    super();
    if (name) peers.set(name, this);
    queueMicrotask(() => this.emit("open"));
  }
  connect(name: string) {
    const a = new Channel(),
      b = new Channel();
    a.other = b;
    b.other = a;
    queueMicrotask(() => {
      peers.get(name)?.emit("connection", b);
      a.emit("open");
      b.emit("open");
    });
    return a;
  }
  destroy() {}
}
async function until(predicate: () => boolean) {
  for (let attempt = 0; attempt < 400; attempt++) {
    if (predicate()) return;
    await delay(5);
  }
  assert.fail("Keine Antwort im simulierten Raum");
}
test("Private Runde versiegelt Züge, verarbeitet doppelte Eingaben und startet eine gemeinsame Revanche", async (t) => {
  Object.defineProperty(globalThis, "window", {
    value: { Peer },
    configurable: true,
  });
  t.after(() => Reflect.deleteProperty(globalThis, "window"));
  const reports: unknown[][] = [[], []];
  let code = "";
  function hooks(i: number): Parameters<typeof connect>[3] {
    return {
      room: (c) => {
        code = c;
      },
      start: (h, a) => reports[i].push([h, a]),
      turn: (h, a) => reports[i].push([h, a]),
      error: (msg) => reports[i].push(msg),
    };
  }
  const order = defaultOrder();
  const h = connect(true, "", { id: 0, order }, hooks(0));
  t.after(h.close);
  await until(() => code !== "");
  assert.match(code, /^[A-F0-9]{6}$/);
  const g = connect(false, code.toLowerCase(), { id: 2, order }, hooks(1));
  t.after(g.close);
  for (let game = 0; game < 2; game++) {
    await until(() => reports.every((r) => r.length === game * 7 + 1));
    assert.deepEqual(reports[0].at(-1), [
      { id: 0, order },
      { id: 2, order },
    ]);
    for (let n = 0; n < 6; n++) {
      const first: Move = { card: n < 2 ? 0 : n < 4 ? 1 : 2, boost: n < 3 },
        second: Move = { card: n < 2 ? 3 : n < 4 ? 2 : 1, boost: n >= 3 };
      const prior = sent.length;
      h.play(first);
      h.play(second);
      await until(() => sent.length > prior);
      assert.equal(sent.at(-1)?.kind, "commit");
      assert.equal(sent.at(-1)?.choice, undefined);
      g.play(second);
      await until(() => reports.every((r) => r.length === game * 7 + n + 2));
      assert.deepEqual(reports[0].at(-1), [first, second]);
      assert.deepEqual(reports[1], reports[0]);
    }
    if (game === 0) {
      g.rematch();
      g.rematch();
      await until(() => sent.at(-1)?.kind === "again");
      h.rematch();
    }
  }
  h.close();
  await until(() => typeof reports[1].at(-1) === "string");
  assert.match(String(reports[1].at(-1)), /getrennt/);
});

test("Abschluss-Moment online: nur wenn beide ihn wollen, Timing versiegelt", async (t) => {
  Object.defineProperty(globalThis, "window", {
    value: { Peer },
    configurable: true,
  });
  t.after(() => Reflect.deleteProperty(globalThis, "window"));
  for (const guestShots of [true, false]) {
    const reports: unknown[][] = [[], []],
      moments = [0, 0];
    let code = "";
    function hooks(i: number): Parameters<typeof connect>[3] {
      return {
        room: (c) => {
          code = c;
        },
        start: (h, a, id, shots) => reports[i].push(shots),
        moment: () => {
          moments[i]++;
          return true;
        },
        turn: (h, a) => reports[i].push([h, a]),
        error: (msg) => reports[i].push(msg),
      };
    }
    const order = defaultOrder();
    const h = connect(true, "", { id: 0, order }, hooks(0), { shots: true });
    t.after(h.close);
    await until(() => code !== "");
    const g = connect(false, code, { id: 1, order }, hooks(1), {
      shots: guestShots,
    });
    t.after(g.close);
    await until(() => reports.every((r) => r.length === 1));
    assert.deepEqual(reports, [[guestShots], [guestShots]]);
    const first: Move = { card: 0, boost: false },
      second: Move = { card: 1, boost: false };
    h.play(first);
    g.play(second);
    if (!guestShots) {
      await until(() => reports.every((r) => r.length === 2));
      assert.deepEqual(moments, [0, 0]);
      assert.deepEqual(reports[0][1], [first, second]);
      h.close();
      continue;
    }
    await until(() => moments.every((n) => n === 1));
    // Cards cannot be played again while the moment is open.
    g.play(second);
    const prior = sent.length;
    h.shoot(1);
    await until(() => sent.length > prior);
    assert.equal(sent.at(-1)?.kind, "commit");
    assert.equal(sent.at(-1)?.stage, "skill");
    assert.equal(sent.at(-1)?.choice, undefined);
    assert.equal(reports[0].length, 1);
    g.shoot(-1);
    await until(() => reports.every((r) => r.length === 2));
    assert.deepEqual(reports[0][1], [
      { ...first, skill: 1 },
      { ...second, skill: -1 },
    ]);
    assert.deepEqual(reports[1], reports[0]);
    h.close();
  }
});
