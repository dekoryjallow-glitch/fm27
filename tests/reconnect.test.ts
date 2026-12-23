import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { connect } from "../apps/web/src/online.ts";
import { defaultOrder } from "../packages/game-engine/index.ts";

for (const shots of [false, true])
  test(
    "Verlorene Aufdeckung nach Verbindungsabbruch genau einmal verarbeiten" +
      (shots ? " (Abschluss-Moment)" : ""),
    async (t) => {
      let host: Peer;
      // Mit Abschluss-Moment geht erst die Aufdeckung des Timings verloren.
      let drop = true;
      let attempts = 0;
      class Channel extends EventEmitter {
        other!: Channel;
        metadata?: string;
        send(data: { kind: string; stage?: string }) {
          if (
            data.kind === "reveal" &&
            data.stage === (shots ? "skill" : "card") &&
            drop
          ) {
            drop = false;
            setTimeout(() => this.emit("close"), 30);
            return;
          }
          queueMicrotask(() => {
            this.other.emit("data", structuredClone(data));
            if (attempts > 1) this.other.emit("data", structuredClone(data));
          });
        }
        close() {
          queueMicrotask(() => this.other.emit("close"));
        }
      }
      class Peer extends EventEmitter {
        constructor(name?: string) {
          super();
          if (name) host = this;
          queueMicrotask(() => this.emit("open"));
        }
        connect(_: string, { metadata }: { metadata: string }) {
          attempts++;
          const a = new Channel(),
            b = new Channel();
          a.other = b;
          b.other = a;
          b.metadata = metadata;
          queueMicrotask(() => {
            host.emit("connection", b);
            a.emit("open");
            b.emit("open");
          });
          return a;
        }
        destroy() {}
      }
      Object.defineProperty(globalThis, "window", {
        value: { Peer },
        configurable: true,
      });
      t.after(() => Reflect.deleteProperty(globalThis, "window"));
      let code = "";
      const events = [[], []] as string[][];
      function hooks(i: number): Parameters<typeof connect>[3] {
        return {
          room: (c) => {
            code = c;
          },
          start: () => events[i].push("start"),
          moment: () => {
            setTimeout(() => (i ? g : h).shoot(0), 5);
            return true;
          },
          turn: () => events[i].push("turn"),
          error: (m) => events[i].push(m),
          reconnecting: (r) => events[i].push(r ? "lost" : "back"),
        };
      }
      const order = defaultOrder();
      const h = connect(true, "", { id: 0, order }, hooks(0), { shots });
      t.after(h.close);
      await delay(10);
      const g = connect(false, code, { id: 1, order }, hooks(1), { shots });
      t.after(g.close);
      await delay(10);
      h.play({ card: 0, boost: false });
      g.play({ card: 1, boost: false });
      for (
        let n = 0;
        n < 150 &&
        !events.every((e) => e.includes("back") && e.includes("turn"));
        n++
      )
        await delay(30);
      h.play({ card: 1, boost: false });
      g.play({ card: 0, boost: false });
      for (let n = 0; n < 100 && !events.every((e) => e.length >= 5); n++)
        await delay(10);
      for (const log of events) {
        assert.deepEqual(
          log.filter((x) => x === "lost" || x === "back"),
          ["lost", "back"],
        );
        assert.deepEqual(
          log.filter((x) => x !== "lost" && x !== "back"),
          ["start", "turn", "turn"],
        );
      }
      assert.equal(attempts, 2);
    },
  );
