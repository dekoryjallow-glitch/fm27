import { attachRelay } from "./relay.ts";
import { createServer } from "node:http";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { readFile } from "node:fs/promises";
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

const lifetime = 30 * 24 * 3600;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const derive = (secret: string, salt: string) =>
  new Promise<Buffer>((resolve, reject) => {
    scrypt(
      secret,
      salt,
      64,
      { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
      (err, key) => (err ? reject(err) : resolve(key)),
    );
  });
function check(value: unknown, code: number, message: string): asserts value {
  if (!value)
    throw new Response(JSON.stringify({ error: message }), { status: code });
}
function nameOf(value: unknown) {
  check(
    typeof value === "string" && /^[a-z0-9_]{3,20}$/i.test(value),
    400,
    "Der Name braucht 3 bis 20 Buchstaben, Ziffern oder Unterstriche.",
  );
  return value;
}
type Body = Record<string, unknown>;
const maxSize = 65536;
export function openApp(path: string, secure = true) {
  const db = new DatabaseSync(path);
  db.exec(`
 PRAGMA foreign_keys = ON;
 PRAGMA busy_timeout = 5000;
 PRAGMA journal_mode = WAL;
 CREATE TABLE IF NOT EXISTS players(
   name TEXT PRIMARY KEY COLLATE NOCASE,
   salt TEXT NOT NULL, hash TEXT NOT NULL, club TEXT
 );
 CREATE TABLE IF NOT EXISTS sessions(
   token TEXT PRIMARY KEY, player TEXT NOT NULL REFERENCES players(name), expiry INTEGER NOT NULL
 );
 CREATE TABLE IF NOT EXISTS friends(
   player TEXT NOT NULL REFERENCES players(name), friend TEXT NOT NULL REFERENCES players(name),
   PRIMARY KEY(player,friend)
 );
 CREATE TABLE IF NOT EXISTS matches(
   id TEXT PRIMARY KEY, first TEXT NOT NULL REFERENCES players(name), second TEXT NOT NULL REFERENCES players(name),
   a INTEGER NOT NULL, b INTEGER NOT NULL, confirmed INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL
 );
 `);
  // Rulebook 0.3: a level score is decided by chances (xa/xb). Older rows count 0.
  const columns = db.prepare("PRAGMA table_info(matches)").all() as {
    name: string;
  }[];
  for (const c of ["xa", "xb"])
    if (!columns.some((x) => x.name === c))
      db.exec(`ALTER TABLE matches ADD COLUMN ${c} INTEGER NOT NULL DEFAULT 0`);
  db.exec(`
 DROP VIEW IF EXISTS table_points;
 CREATE VIEW table_points AS
   WITH results AS (
     SELECT first AS username,
       CASE WHEN a>b OR (a=b AND xa>xb) THEN 0 WHEN a=b AND xa=xb THEN 1 ELSE 2 END AS k
       FROM matches WHERE confirmed=1
     UNION ALL SELECT second,
       CASE WHEN b>a OR (a=b AND xb>xa) THEN 0 WHEN a=b AND xa=xb THEN 1 ELSE 2 END
       FROM matches WHERE confirmed=1
   )
   SELECT username,SUM(k=0) AS wins,SUM(k=1) AS draws,SUM(k=2) AS losses,
     SUM(CASE k WHEN 0 THEN 3 WHEN 1 THEN 1 ELSE 0 END) AS points
   FROM results GROUP BY username;
 `);
  const leaderboard = db.prepare(
    "SELECT * FROM table_points ORDER BY points DESC,wins DESC,username ASC LIMIT 100",
  );
  const profile = db.prepare(
    "SELECT name,club FROM sessions JOIN players ON player=name WHERE token=? AND expiry>?",
  );
  const list = db.prepare(
    "SELECT friend FROM friends WHERE player=? ORDER BY friend COLLATE NOCASE",
  );
  const find = db.prepare("SELECT name FROM players WHERE name=?");
  const attempts = new Map<string, { until: number; count: number }>();
  let busy = 0;
  function confirm(
    id: string,
    player: string,
    other: string,
    a: number,
    b: number,
    xa: number,
    xb: number,
  ) {
    // First report fixes both participants and the direction of their scores.
    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare(
        "INSERT OR IGNORE INTO matches(id,first,second,a,b,xa,xb,created) VALUES(?,?,?,?,?,?,?,?)",
      ).run(id, player, other, a, b, xa, xb, Date.now());
      const row = db.prepare("SELECT * FROM matches WHERE id=?").get(id)!;
      const same =
        row.first === player &&
        row.second === other &&
        a === row.a &&
        b === row.b &&
        xa === row.xa &&
        xb === row.xb;
      const mirror =
        row.first === other &&
        row.second === player &&
        a === row.b &&
        b === row.a &&
        xa === row.xb &&
        xb === row.xa;
      check(same || mirror, 409, "Ergebnisse stimmen nicht überein.");
      if (mirror && !row.confirmed)
        db.prepare("UPDATE matches SET confirmed=1 WHERE id=?").run(id);
      db.exec("COMMIT");
      return mirror || row.confirmed ? "confirmed" : "pending";
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
  async function handle(request: Request, ip = "local") {
    const headers = new Headers({
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    try {
      const path = new URL(request.url).pathname;
      const read = path === "/api/me";
      check(
        request.method === (read ? "GET" : "POST"),
        405,
        "Methode nicht erlaubt.",
      );
      const session = sha(
        request.headers
          .get("cookie")
          ?.match(/(?:^|;\s*)f9sid=([a-f0-9]{64})(?:;|$)/)?.[1] ?? "",
      );
      const now = Date.now();
      let user = profile.get(session, now)?.name as string | undefined;
      let status: string | undefined;
      if (!read) {
        check(
          !request.headers.has("sec-fetch-site") ||
            request.headers.get("sec-fetch-site") === "same-origin",
          403,
          "Ungültige Herkunft.",
        );
        check(
          !request.headers.has("origin") ||
            request.headers.get("origin") === new URL(request.url).origin,
          403,
          "Ungültige Herkunft.",
        );
        check(
          request.headers.get("content-type")?.split(";")[0] ===
            "application/json",
          415,
          "JSON erwartet.",
        );
        const raw = await request.text();
        check(Buffer.byteLength(raw) <= maxSize, 413, "Anfrage zu groß.");
        let data: Body;
        try {
          data = JSON.parse(raw || "{}");
        } catch {
          throw new Response(JSON.stringify({ error: "Ungültiges JSON." }), {
            status: 400,
          });
        }
        check(
          data && typeof data === "object" && !Array.isArray(data),
          400,
          "Objekt erwartet.",
        );
        const cookie = (token: string) =>
          headers.set(
            "Set-Cookie",
            "f9sid=" +
              token +
              "; Path=/; Max-Age=" +
              (token ? lifetime : 0) +
              "; HttpOnly; SameSite=Lax" +
              (secure ? "; Secure" : ""),
          );
        if (path === "/api/login" || path === "/api/register") {
          const username = nameOf(data.username);
          const pass = data.password;
          check(
            typeof pass === "string" && pass.length >= 8 && pass.length <= 128,
            400,
            "Passwort mit 8 bis 128 Zeichen wählen.",
          );
          for (const [key, entry] of attempts)
            if (entry.until <= now) attempts.delete(key);
          const limit = attempts.get(ip) ?? { until: now + 60000, count: 0 };
          attempts.set(ip, limit);
          check(
            ++limit.count <= 20 && busy < 4,
            429,
            "Bitte später erneut versuchen.",
          );
          const register = path.endsWith("register");
          const row = db
            .prepare("SELECT name,salt,hash FROM players WHERE name=?")
            .get(username);
          const salt =
            register || !row
              ? randomBytes(16).toString("hex")
              : String(row.salt);
          busy++;
          let key: Buffer;
          try {
            key = await derive(pass, salt);
          } finally {
            busy--;
          }
          if (register) {
            check(
              db
                .prepare(
                  "INSERT OR IGNORE INTO players(name,salt,hash) VALUES(?,?,?)",
                )
                .run(username, salt, key.toString("hex")).changes === 1,
              409,
              "Dieser Name ist bereits vergeben.",
            );
            user = username;
          } else {
            check(
              row && timingSafeEqual(key, Buffer.from(String(row.hash), "hex")),
              401,
              "Name oder Passwort falsch.",
            );
            user = String(row.name);
          }
          const token = randomBytes(32).toString("hex");
          db.prepare("DELETE FROM sessions WHERE token=? OR expiry<=?").run(
            session,
            now,
          );
          db.prepare("INSERT INTO sessions VALUES (?,?,?)").run(
            sha(token),
            user,
            now + lifetime * 1000,
          );
          cookie(token);
        } else if (path === "/api/logout") {
          db.prepare("DELETE FROM sessions WHERE token=?").run(session);
          user = undefined;
          cookie("");
        } else {
          check(user, 401, "Bitte erneut anmelden.");
          if (path === "/api/club") {
            check(
              data.club &&
                typeof data.club === "object" &&
                !Array.isArray(data.club),
              400,
              "Ungültiger Spielstand.",
            );
            db.prepare("UPDATE players SET club=? WHERE name=?").run(
              JSON.stringify(data.club),
              user,
            );
          } else if (path === "/api/friends" || path === "/api/result") {
            const isFriend = path === "/api/friends";
            const other = find.get(
              nameOf(isFriend ? data.username : data.opponent),
            )?.name;
            check(typeof other === "string", 404, "Spieler nicht gefunden.");
            check(other !== user, 400, "Bitte wähle einen anderen Spieler.");
            if (isFriend) {
              check(
                data.remove === undefined || typeof data.remove === "boolean",
                400,
                "Ungültige Aktion.",
              );
              db.prepare(
                data.remove
                  ? "DELETE FROM friends WHERE player=? AND friend=?"
                  : "INSERT OR IGNORE INTO friends VALUES (?,?)",
              ).run(user, other);
            } else {
              const { matchId, goals, against } = data;
              // Clients before rulebook 0.3 send no chances: count goals only.
              const chances = data.chances ?? goals,
                chancesAgainst = data.chancesAgainst ?? against;
              check(
                typeof matchId === "string" &&
                  /^[a-z0-9_-]{16,100}$/i.test(matchId),
                400,
                "Ungültige Partie.",
              );
              check(
                typeof goals === "number" &&
                  typeof against === "number" &&
                  typeof chances === "number" &&
                  typeof chancesAgainst === "number" &&
                  [goals, against, chances, chancesAgainst].every(
                    (n) => Number.isInteger(n) && n >= 0 && n <= 3,
                  ) &&
                  goals <= chances &&
                  against <= chancesAgainst,
                400,
                "Ungültiger Spielstand.",
              );
              status = confirm(
                matchId,
                user,
                other,
                goals,
                against,
                chances,
                chancesAgainst,
              );
            }
          } else check(false, 404, "Unbekannte Route.");
        }
      }
      return new Response(
        JSON.stringify({
          user: user ?? null,
          friends: user ? list.all(user).map((row) => row.friend) : [],
          leaderboard: leaderboard.all(),
          club: user
            ? JSON.parse(String(findClub.get(user)?.club ?? "null"))
            : null,
          status,
        }),
        { headers },
      );
    } catch (e) {
      if (e instanceof Response)
        return new Response(e.body, { status: e.status, headers });
      return new Response(JSON.stringify({ error: "Serverfehler." }), {
        status: 500,
        headers,
      });
    }
  }
  const findClub = db.prepare("SELECT club FROM players WHERE name=?");
  return { handle, close: () => db.close() };
}

const mime: Record<string, string> = {
  html: "text/html; charset=utf-8",
  js: "text/javascript",
  css: "text/css",
  webp: "image/webp",
  svg: "image/svg+xml",
  woff2: "font/woff2",
};
export function makeServer(
  app: ReturnType<typeof openApp>,
  origin: string,
  root = new URL("../apps/web/dist/", import.meta.url),
  betaPassword?: string,
) {
  if (betaPassword !== undefined && !/^[!-~]{16,128}$/.test(betaPassword))
    throw Error("F9_BETA_PASSWORD benötigt 16 bis 128 sichtbare ASCII-Zeichen");
  const expected = betaPassword
    ? Buffer.from(
        sha("Basic " + Buffer.from("f9:" + betaPassword).toString("base64")),
      )
    : null;
  const server = createServer(async (req, res) => {
    if (expected) {
      res.setHeader("Cache-Control", "private, no-store");
      res.setHeader("X-Robots-Tag", "noindex");
      if (
        !timingSafeEqual(
          expected,
          Buffer.from(sha(req.headers.authorization ?? "")),
        )
      ) {
        res.writeHead(401, { "WWW-Authenticate": 'Basic realm="F9 Beta"' });
        res.end("Zugang nur mit Einladung");
        return;
      }
    }
    try {
      const path = new URL(req.url ?? "/", origin).pathname;
      res.setHeader("X-Content-Type-Options", "nosniff");
      if (path.startsWith("/api/")) {
        const chunks: Buffer[] = [];
        let length = 0;
        for await (const part of req) {
          length += part.length;
          if (length > maxSize) {
            res.writeHead(413);
            res.end();
            return;
          }
          chunks.push(part);
        }
        const request = new Request(origin + path, {
          method: req.method,
          headers: new Headers(req.headers as Record<string, string>),
          body: chunks.length
            ? Buffer.concat(chunks).toString("utf8")
            : undefined,
        });
        const response = await app.handle(request, req.socket.remoteAddress);
        res.writeHead(response.status, Object.fromEntries(response.headers));
        res.end(await response.text());
        return;
      }
      const file = path === "/" ? "index.html" : path.slice(1);
      const type = mime[file.split(".").pop()!];
      if (
        !type ||
        !["GET", "HEAD"].includes(req.method ?? "") ||
        !(
          file === "index.html" ||
          /^(logo|favicon)\.svg$/.test(file) ||
          /^assets\/[A-Za-z0-9_-]+\.[a-z0-9]+$/.test(file)
        )
      ) {
        res.writeHead(404);
        res.end();
        return;
      }
      const asset = await readFile(new URL(file, root));
      res.writeHead(200, {
        "Content-Type": type,
        "Cache-Control": expected
          ? "private, no-store"
          : file === "index.html"
            ? "no-cache"
            : file.startsWith("assets/")
              ? "public, max-age=31536000, immutable"
              : "public, max-age=3600",
      });
      res.end(
        req.method === "HEAD"
          ? undefined
          : file === "index.html"
            ? asset
                .toString("utf8")
                .replace(
                  "<head>",
                  '<head><meta name="f9-api" content="enabled">',
                )
            : asset,
      );
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  attachRelay(
    server,
    origin,
    (auth) => !expected || timingSafeEqual(expected, Buffer.from(sha(auth))),
  );
  return server;
}

if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const port = Number(process.env.PORT ?? 8080);
  const origin = new URL(process.env.F9_ORIGIN ?? "http://localhost:" + port)
    .origin;
  const path =
    process.env.F9_DB ?? join(homedir(), ".falsche9", "league.sqlite");
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const app = openApp(path, origin.startsWith("https:"));
  const server = makeServer(
    app,
    origin,
    undefined,
    process.env.F9_BETA_PASSWORD,
  );
  server.listen(port, process.env.HOST ?? "127.0.0.1", () =>
    console.log("Falsche 9 · " + origin),
  );
}
