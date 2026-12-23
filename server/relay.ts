import type { Server } from "node:http";
import { WebSocketServer, WebSocket } from "ws";

type Seat = { token: string; socket?: WebSocket };
type Room = { host: Seat; guest?: Seat; expiry?: NodeJS.Timeout };
function send(ws: WebSocket | undefined, event: string, body: object = {}) {
  if (ws?.readyState !== WebSocket.OPEN) return;
  if (ws.bufferedAmount > 131072) return ws.terminate();
  ws.send(JSON.stringify({ event, ...body }));
}
export function attachRelay(
  server: Server,
  origin: string,
  authorized: (auth: string) => boolean,
) {
  const rooms = new Map<string, Room>();
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 8192,
    perMessageDeflate: false,
  });
  server.on("upgrade", (req, socket, head) => {
    if (
      req.url !== "/relay" ||
      req.headers.origin !== origin ||
      !authorized(req.headers.authorization ?? "") ||
      wss.clients.size >= 256
    ) {
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) =>
      wss.emit("connection", ws, req),
    );
  });
  wss.on("connection", (ws) => {
    let name = "",
      room: Room | undefined,
      seat: Seat | undefined;
    let last = Date.now(),
      bucket = 0,
      windowStart = last;
    const watch = setInterval(() => {
      if (!seat || Date.now() - last > 35000) return ws.terminate();
      ws.ping();
    }, 10000).unref();
    ws.on("pong", () => {
      last = Date.now();
    });
    ws.on("error", () => ws.terminate());
    const reject = () => ws.close(4003);
    ws.on("message", (raw, binary) => {
      if (Date.now() - windowStart > 1000) {
        windowStart = Date.now();
        bucket = 0;
      }
      if (binary || ++bucket > 64) return reject();
      try {
        const msg = JSON.parse(raw.toString());
        if (room && seat) {
          if (seat.socket !== ws || msg.event !== "data") return reject();
          return send(
            seat === room.host ? room.guest?.socket : room.host.socket,
            "data",
            { data: msg.data },
          );
        }
        const { room: key, role, token } = msg;
        if (
          typeof key !== "string" ||
          !/^f9-s4-[A-F0-9]{6}$/.test(key) ||
          typeof token !== "string" ||
          !/^[-a-f0-9]{36}$/i.test(token) ||
          !["guest", "host"].includes(role)
        )
          return reject();
        let entry = rooms.get(key);
        if (!entry) {
          if (role !== "host" || rooms.size >= 256) return reject();
          entry = { host: { token } };
          rooms.set(key, entry);
        }
        const player =
          role === "host" ? entry.host : (entry.guest ??= { token });
        if (player.token !== token) return reject();
        name = key;
        room = entry;
        seat = player;
        const old = player.socket;
        player.socket = ws;
        old?.terminate();
        if (role === "host") send(ws, "room");
        if (entry.host.socket && entry.guest?.socket) {
          clearTimeout(entry.expiry);
          const info = { ticket: entry.guest.token };
          send(entry.host.socket, "open", info);
          send(entry.guest.socket, "open", info);
        }
      } catch {
        reject();
      }
    });
    ws.on("close", () => {
      clearInterval(watch);
      if (!room || !seat || seat.socket !== ws) return;
      seat.socket = undefined;
      send(seat === room.host ? room.guest?.socket : room.host.socket, "lost");
      clearTimeout(room.expiry);
      const current = room;
      current.expiry = setTimeout(() => {
        rooms.delete(name);
        current.host.socket?.close(4003);
        current.guest?.socket?.close(4003);
      }, 100000).unref();
    });
  });
}
