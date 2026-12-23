import {
  validOrder,
  defaultRules,
} from "../../../packages/game-engine/index.ts";

// Both devices resolve turns locally, so they must play the same rulebook.
const RULES = JSON.stringify(defaultRules);
import type { Id, Move, Skill } from "../../../packages/game-types/index.ts";

type Team = { id: Id; order: number[]; name?: string; registered?: boolean };
type Hooks = {
  room: (code: string) => void;
  /** shots: both players enabled the finishing moment. */
  start: (home: Team, away: Team, matchId: string, shots: boolean) => void;
  /** Cards are revealed. Return true if this pairing needs a finishing moment. */
  moment?: (home: Move, away: Move) => boolean;
  turn: (home: Move, away: Move) => void;
  reconnecting?: (active: boolean) => void;
  error: (msg: string) => void;
};
interface Channel {
  metadata?: unknown;
  on(event: string, handler: (data: unknown) => void): void;
  send(data: unknown): void;
  close(): void;
}
interface Peer {
  on(event: "connection", handler: (channel: Channel) => void): void;
  on(
    event: "error" | "open" | "disconnected" | "close",
    handler: () => void,
  ): void;
  connect(
    id: string,
    options: { reliable: boolean; metadata: string },
  ): Channel;
  disconnected?: boolean;
  reconnect?(): void;
  destroy(): void;
}
type PeerConstructor = new (id?: string) => Peer;

function loadPeer(): Promise<PeerConstructor> {
  const page = window as Window & { Peer?: PeerConstructor };
  if (page.Peer) return Promise.resolve(page.Peer);
  if (document.querySelector("meta[name=f9-api][content=enabled]"))
    return import("./relay").then((module) => module.RelayPeer);
  return import("peerjs").then(
    (module) => module.Peer as unknown as PeerConstructor,
  );
}

function hex(bytes: Uint8Array) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}
function check(condition: unknown): asserts condition {
  if (!condition) throw Error("Ungültige Spieldaten");
}
function object(value: unknown): asserts value is Record<string, unknown> {
  check(value && typeof value === "object" && !Array.isArray(value));
}
function team(value: unknown): Team {
  object(value);
  const { id, order } = value;
  check(id === 0 || id === 1 || id === 2);
  check(validOrder(order));
  const meta: Pick<Team, "name" | "registered"> = {};
  if (
    typeof value.name === "string" &&
    /^[A-Za-z0-9_]{3,20}$/.test(value.name)
  ) {
    meta.name = value.name;
    meta.registered = value.registered === true;
  }
  return { id, order: [...order], ...meta };
}
function move(value: unknown): Move {
  object(value);
  const { card, boost } = value;
  check(
    (card === 0 || card === 1 || card === 2 || card === 3) &&
      typeof boost === "boolean",
  );
  return { card, boost };
}
function skill(value: unknown): Skill {
  check(value === -1 || value === 0 || value === 1);
  return value;
}

// Private friend matches only. Both clients run the rules locally.
export function connect(
  host: boolean,
  code: string,
  local: Team,
  hooks: Hooks,
  options: { shots?: boolean } = {},
) {
  const room = host
    ? hex(crypto.getRandomValues(new Uint8Array(3))).toUpperCase()
    : code.trim().toUpperCase();
  let series: string = "";
  let ticket = "";
  let active = false;
  let recovering = false;
  let lastSeen = Date.now();
  let interval: ReturnType<typeof setInterval> | undefined;
  let outgoing = 0,
    incoming = 0;
  // Retain only packets not acknowledged by our opponent. Replaying a lost
  // reveal must not resolve the turn again on the device that already saw it.
  const packets = new Map<number, Record<string, unknown>>();
  const address = "f9-s4-" + room;
  let peer: Peer | undefined,
    link: Channel | undefined,
    closed = false;
  let deadline: ReturnType<typeof setTimeout> | undefined;
  let game = 1,
    round = 0,
    opponent: Team | undefined;
  // A turn has a card stage and, for a pure chance, a sealed skill stage.
  let stage: "card" | "skill" = "card",
    cards: [Move, Move] | undefined,
    shots = false;
  let ours: { choice: Move | Skill; salt: string } | undefined,
    theirHash: string | undefined;
  let confirmed = false,
    ready = false,
    remoteReady = false;
  function close() {
    if (closed) return;
    closed = true;
    clearTimeout(deadline);
    clearInterval(interval);
    if (recovering) hooks.reconnecting?.(false);
    if (active) {
      try {
        link?.send({ kind: "leave" });
      } catch {
        /* channel already gone */
      }
    }
    link?.close();
    peer?.destroy();
  }
  function fail(
    msg = "Die Verbindung wurde getrennt. Erstellt einen neuen Raum.",
  ) {
    if (!closed) {
      close();
      hooks.error(msg);
    }
  }
  function timeout(msg: string) {
    clearTimeout(deadline);
    deadline = setTimeout(() => fail(msg), 20000);
  }
  function send(data: Record<string, unknown>) {
    if (closed) return;
    const packet = { game, round, stage, ...data, seq: ++outgoing };
    packets.set(outgoing, packet);
    write(packet);
  }
  function write(packet: Record<string, unknown>) {
    if (!active || closed || !link) return;
    try {
      link.send({ ...packet, ack: incoming });
    } catch {
      lost(link);
    }
  }
  // Serialize all packets, including async digest checks. A fast peer may
  // commit the next move while this screen still shows the last result.
  let pending = Promise.resolve();
  function enqueue(fn: () => void | Promise<void>) {
    pending = pending
      .then(() => (closed ? undefined : fn()))
      .catch(() =>
        fail(
          "Das Duell konnte nicht synchronisiert werden. Bitte startet neu.",
        ),
      );
  }
  async function digest(choice: Move | Skill, salt: string, home: boolean) {
    const data = JSON.stringify(
      typeof choice === "number"
        ? [room, game, round, "skill", home, choice, salt]
        : [room, game, round, home, choice.card, choice.boost, salt],
    );
    return hex(
      new Uint8Array(
        await crypto.subtle.digest("SHA-256", new TextEncoder().encode(data)),
      ),
    );
  }
  function reveal() {
    if (ours && theirHash) {
      send({ kind: "reveal", ...ours });
      if (!recovering)
        timeout("Die andere Seite antwortet nicht mehr. Bitte startet neu.");
    }
  }
  function start() {
    check(opponent);
    ready = remoteReady = false;
    round = 0;
    stage = "card";
    cards = undefined;
    hooks.start(
      team(host ? local : opponent),
      team(host ? opponent : local),
      series + "_" + game,
      shots,
    );
  }
  function restart() {
    if (ready && remoteReady) {
      game++;
      start();
    }
  }
  async function receive(data: unknown) {
    object(data);
    check(
      data.game === game &&
        data.round === round &&
        (data.stage ?? "card") === stage,
    );
    if (data.kind === "hello") {
      check(!opponent);
      if (data.rules !== RULES)
        return fail(
          "Ihr spielt unterschiedliche Spielversionen. Bitte ladet beide die Seite neu.",
        );
      if (!host) {
        check(
          typeof data.series === "string" &&
            /^[a-f0-9-]{36}$/.test(data.series),
        );
        series = data.series;
      }
      opponent = team(data.team);
      shots = options.shots === true && data.shots === true;
      clearTimeout(deadline);
      start();
      return;
    }
    check(opponent);
    if (data.kind === "again") {
      check(round === 6 && !remoteReady);
      remoteReady = true;
      restart();
      return;
    }
    check(round < 6);
    if (data.kind === "commit") {
      check(
        !theirHash &&
          typeof data.hash === "string" &&
          /^[a-f0-9]{64}$/.test(data.hash),
      );
      theirHash = data.hash;
      reveal();
      return;
    }
    check(
      data.kind === "reveal" &&
        ours &&
        theirHash &&
        typeof data.salt === "string" &&
        /^[a-f0-9]{32}$/.test(data.salt),
    );
    const remote = stage === "card" ? move(data.choice) : skill(data.choice);
    check((await digest(remote, data.salt, !host)) === theirHash);
    if (closed) return;
    if (!recovering) clearTimeout(deadline);
    const here = ours.choice;
    ours = theirHash = undefined;
    confirmed = false;
    if (stage === "card") {
      const pair = (host ? [here, remote] : [remote, here]) as [Move, Move];
      if (shots && hooks.moment?.(...pair)) {
        stage = "skill";
        cards = pair;
        return;
      }
      round++;
      hooks.turn(...pair);
      return;
    }
    check(cards);
    const [home, away] = cards;
    const skills = (host ? [here, remote] : [remote, here]) as [Skill, Skill];
    round++;
    stage = "card";
    cards = undefined;
    hooks.turn({ ...home, skill: skills[0] }, { ...away, skill: skills[1] });
  }
  function lost(channel: Channel) {
    if (closed || channel !== link) return;
    link = undefined;
    active = false;
    channel.close();
    if (!opponent && !outgoing) {
      if (!host) return fail("Raum nicht erreichbar oder bereits belegt.");
      ticket = "";
      clearTimeout(deadline);
      return;
    }
    if (!recovering) {
      recovering = true;
      hooks.reconnecting?.(true);
      clearTimeout(deadline);
      deadline = setTimeout(
        () =>
          fail(
            "Verbindung nach 90 Sekunden getrennt. Erstellt einen neuen Raum.",
          ),
        90000,
      );
    }
  }
  function tick() {
    if (closed || !peer) return;
    if (peer.disconnected) {
      try {
        peer.reconnect?.();
      } catch {
        /* retry next tick */
      }
    }
    if (link) {
      if (Date.now() - lastSeen > 15000) lost(link);
      else if (active) write({ kind: "ping" });
    } else if (!host && recovering && !peer.disconnected) {
      dial(peer);
    }
  }
  function dial(p: Peer) {
    try {
      attach(p.connect(address, { reliable: true, metadata: ticket }));
    } catch {
      if (!recovering) fail();
    }
  }
  function attach(channel: Channel) {
    // The guest presents the same private ticket on each replacement channel.
    if (
      closed ||
      (host && ticket && channel.metadata !== ticket) ||
      ((link || opponent) && !ticket)
    ) {
      channel.close();
      return;
    }
    if (link) lost(link);
    if (host && typeof channel.metadata === "string") ticket = channel.metadata;
    link = channel;
    lastSeen = Date.now();
    if (!recovering)
      timeout(
        "Der Verbindungsaufbau dauert zu lange. Probiert ein anderes Netz.",
      );
    channel.on("open", () =>
      enqueue(() => {
        if (link !== channel) return;
        active = true;
        lastSeen = Date.now();
        if (recovering) {
          clearTimeout(deadline);
          recovering = false;
          hooks.reconnecting?.(false);
        }
        if (!outgoing)
          send({
            kind: "hello",
            series,
            team: team(local),
            rules: RULES,
            shots: options.shots === true,
          });
        else {
          write({ kind: "ping" });
          for (const packet of packets.values()) write(packet);
        }
        if (!opponent && active) timeout("Der Raum antwortet nicht.");
        if (ours && theirHash && active)
          timeout("Die andere Seite antwortet nicht mehr.");
      }),
    );
    channel.on("data", (data) => {
      if (link !== channel) return;
      if ((data as { kind?: string } | null)?.kind === "leave") return fail();
      enqueue(async () => {
        if (link !== channel) return;
        lastSeen = Date.now();
        object(data);

        check(
          typeof data.ack === "number" &&
            Number.isSafeInteger(data.ack) &&
            data.ack >= 0 &&
            data.ack <= outgoing,
        );
        for (const seq of packets.keys())
          if (seq <= data.ack) packets.delete(seq);
        if (data.kind === "ping") return;
        check(typeof data.seq === "number" && Number.isSafeInteger(data.seq));
        if (data.seq <= incoming) return;
        check(data.seq === incoming + 1);
        incoming++;
        await receive(data);
      });
    });
    channel.on("close", () => lost(channel));
    channel.on("error", () => lost(channel));
  }
  async function open() {
    if (!/^[A-F0-9]{6}$/.test(room))
      return fail(
        "Der Raumcode besteht aus sechs Zeichen von 0 bis 9 und A bis F.",
      );
    if (!crypto.subtle) return fail("Öffne die Onlineversion über HTTPS.");
    timeout("Raum nicht erreichbar. Prüfe deine Verbindung und den Code.");
    series = crypto.randomUUID();
    if (!host) ticket = crypto.randomUUID();
    const Peer = await loadPeer();
    if (closed) return;
    const p = (peer = new Peer(host ? address : undefined));
    interval = setInterval(tick, 2500);
    p.on("connection", (c) => (host ? attach(c) : c.close()));
    p.on("open", () => {
      if (closed || link) return;
      if (host) {
        if (recovering) return;
        clearTimeout(deadline);
        hooks.room(room);
      } else dial(p);
    });
    p.on("error", () => {
      if (recovering && link && !active) lost(link);
      else if (!recovering && !active)
        fail(
          "Raum nicht erreichbar. Prüfe den Code oder erstellt einen neuen Raum.",
        );
    });
    p.on("close", () => fail());
  }
  function seal(choice: Move | Skill) {
    confirmed = true;
    enqueue(async () => {
      const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
      ours = { choice, salt };
      const hash = await digest(choice, salt, host);
      if (closed) return;
      send({ kind: "commit", hash });
      reveal();
    });
  }
  void Promise.resolve()
    .then(open)
    .catch(() => fail("Der Verbindungsdienst ist gerade nicht erreichbar."));
  return {
    close,
    play(choice: Move) {
      if (closed || !opponent || confirmed || round >= 6 || stage !== "card")
        return;
      seal(move(choice));
    },
    /** Sends the own timing of a finishing moment, sealed like a card. */
    shoot(value: Skill) {
      if (closed || !opponent || confirmed || stage !== "skill") return;
      seal(skill(value));
    },
    rematch() {
      if (closed || round !== 6 || ready) return;
      enqueue(() => {
        if (round !== 6 || ready) return;
        ready = true;
        send({ kind: "again" });
        restart();
      });
    },
  };
}
