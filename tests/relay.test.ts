import { attachRelay } from "../server/relay.ts";
import { RelayPeer } from "../apps/web/src/relay.ts";
import { connect } from "../apps/web/src/online.ts";
import { defaultOrder } from "../packages/game-engine/index.ts";
import { createServer } from "node:http";
import ws from "ws";
import { test } from "node:test";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";

test("Relay verbindet nach abgebrochenem Host-Socket und verarbeitet ausstehende Züge", async (t) => {
  const app = createServer();
  await new Promise<void>((r) => app.listen(0, "127.0.0.1", r));
  t.after(() => app.close());
  const address = app.address();
  assert(address && typeof address === "object");
  const origin = "http://127.0.0.1:" + address.port;
  attachRelay(app, origin, () => true);
  const sockets: ws[] = [];
  const original = globalThis.WebSocket;
  t.after(() => {
    globalThis.WebSocket = original;
  });
  globalThis.WebSocket = class extends ws {
    constructor(url: URL) {
      super(url, { origin });
      sockets.push(this);
    }
  } as unknown as typeof WebSocket;
  Object.assign(globalThis, {
    location: { href: origin },
    window: { Peer: RelayPeer },
  });
  t.after(() => {
    Reflect.deleteProperty(globalThis, "location");
    Reflect.deleteProperty(globalThis, "window");
  });
  let starts = 0,
    code = "";
  const turns: unknown[][] = [[], []],
    errors: string[] = [],
    states: boolean[][] = [[], []];
  function hooks(i: number): Parameters<typeof connect>[3] {
    return {
      room: (c) => {
        code = c;
      },
      error: (m) => errors.push(m),
      start: () => {
        starts++;
      },
      reconnecting: (b) => states[i].push(b),
      turn: (x, y) => turns[i].push([x, y]),
    };
  }
  async function wait(condition: () => boolean) {
    for (let i = 0; i < 350; i++) {
      assert.deepEqual(errors, []);
      if (condition()) return;
      await delay(20);
    }
    assert.fail("Zeitüberschreitung im Relay-Test");
  }
  const host = connect(true, "", { id: 0, order: defaultOrder() }, hooks(0));
  t.after(host.close);
  await wait(() => !!code);
  const guest = connect(
    false,
    code,
    { id: 1, order: defaultOrder() },
    hooks(1),
  );
  t.after(guest.close);
  await wait(() => starts === 2);
  const a = { card: 1, boost: false } as const,
    b = { card: 2, boost: false } as const;
  host.play(a);
  await delay(50);
  sockets[0].terminate();
  await wait(() => states.every((s) => s[0] === true));
  guest.play(b);
  await wait(() => turns.every((s) => s.length > 0));
  assert.deepEqual(turns, [[[a, b]], [[a, b]]]);
  assert.deepEqual(states, [
    [true, false],
    [true, false],
  ]);
  assert.equal(starts, 2);
});
