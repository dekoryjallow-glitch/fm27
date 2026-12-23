// Hosted games share the same sealed-turn protocol as direct PeerJS games.
class Events {
  private listeners = new Map<string, (value: unknown) => void>();
  on(event: string, callback: (value: unknown) => void) {
    this.listeners.set(event, callback);
  }
  emit(event: string, value?: unknown) {
    this.listeners.get(event)?.(value);
  }
}

class RelayChannel extends Events {
  metadata: string;
  private socket: WebSocket;
  private release: () => void;
  constructor(socket: WebSocket, ticket: string, release: () => void) {
    super();
    this.socket = socket;
    this.metadata = ticket;
    this.release = release;
  }
  send(data: unknown) {
    if (this.socket.readyState !== WebSocket.OPEN)
      throw Error("Verbindung unterbrochen");
    this.socket.send(JSON.stringify({ event: "data", data }));
  }
  close() {
    this.release();
  }
}

export class RelayPeer {
  private events = new Events();
  private room?: string;
  private token = crypto.randomUUID();
  private socket?: WebSocket;
  private channel?: RelayChannel;
  private retry?: ReturnType<typeof setTimeout>;
  private destroyed = false;
  constructor(room?: string) {
    this.room = room;
    if (room) this.listen(room, this.token);
    else queueMicrotask(() => this.events.emit("open"));
  }
  on(event: string, callback: (channel: RelayChannel) => void) {
    this.events.on(event, (value) => callback(value as RelayChannel));
  }
  connect(room: string, options: { metadata: string }) {
    const socket = this.listen(room, options.metadata);
    return this.create(socket, options.metadata);
  }
  private create(socket: WebSocket, ticket: string) {
    const channel = new RelayChannel(socket, ticket, () => {
      if (this.channel === channel) this.drop(socket);
    });
    this.channel = channel;
    return channel;
  }
  private drop(socket: WebSocket, invalid = false) {
    if (socket !== this.socket) return;
    this.socket = undefined;
    socket.close();
    const previous = this.channel;
    this.channel = undefined;
    previous?.emit("close");
    if (this.destroyed) return;
    if (this.room) {
      if (invalid) this.events.emit("error");
      else
        this.retry = setTimeout(() => {
          if (!this.destroyed && this.room) this.listen(this.room, this.token);
        }, 1200);
    }
  }
  private listen(room: string, token: string) {
    const url = new URL("/relay", location.href);
    url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
    const socket = new WebSocket(url);
    this.socket = socket;
    socket.onopen = () => {
      if (socket !== this.socket) return;
      socket.send(
        JSON.stringify({ room, role: this.room ? "host" : "guest", token }),
      );
    };
    socket.onclose = (e) => this.drop(socket, e.code === 4003);
    socket.onmessage = (e) => {
      if (socket !== this.socket) return;
      let message;
      try {
        message = JSON.parse(e.data);
      } catch {
        this.drop(socket);
        return;
      }
      switch (message?.event) {
        case "room":
          if (this.room) this.events.emit("open");
          break;
        case "open":
          if (this.room) {
            const previous = this.channel;
            this.channel = undefined;
            previous?.emit("close");
            this.events.emit("connection", this.create(socket, message.ticket));
          }
          this.channel?.emit("open");
          break;
        case "data":
          this.channel?.emit("data", message.data);
          break;
        case "lost":
          if (!this.room) this.drop(socket);
          else {
            // Keep the host registration alive while the guest redials.
            const previous = this.channel;
            this.channel = undefined;
            previous?.emit("close");
          }
          break;
      }
    };
    return socket;
  }
  destroy() {
    this.destroyed = true;
    clearTimeout(this.retry);
    if (this.socket) this.drop(this.socket);
  }
}
