import { test } from "node:test";
import assert from "node:assert/strict";
import { makeServer, openApp } from "../server/index.ts";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

test("Konten, Freunde und Matchberichte bleiben nach einem Neustart erhalten", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "f9test-"));
  const db = join(dir, "league.sqlite");
  let api = openApp(db);
  t.after(() => {
    api.close();
    rmSync(dir, { recursive: true, force: true });
  });
  async function call(
    path: string,
    body?: object,
    cookie = "",
    code = 200,
    origin = "https://f9.test",
  ) {
    const res = await api.handle(
      new Request("https://f9.test/api/" + path, {
        method: body ? "POST" : "GET",
        headers: { cookie, origin, "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      }),
    );
    assert.equal(res.status, code);
    return {
      session: res.headers.get("set-cookie")?.split(";")[0],
      ...(await res.json()),
    };
  }
  assert.equal((await call("me")).user, null);
  await call("club", { club: {} }, "", 401);
  await call("register", { username: "Bob", password: "short" }, "", 400);
  const pw = { password: "test-pass-12345" };
  const alice = await call("register", { username: "Alice", ...pw });
  const bob = await call("register", { username: "Bob", ...pw });
  assert.ok(alice.session);
  await call("register", { username: "ALICE", ...pw }, "", 409);
  await call(
    "friends",
    { username: "Bob" },
    alice.session,
    403,
    "https://different.test",
  );
  assert.deepEqual(
    (await call("friends", { username: "bob" }, alice.session)).friends,
    ["Bob"],
  );
  assert.deepEqual((await call("me", undefined, bob.session)).friends, []);
  await call("club", { club: { xp: 99 } }, alice.session);
  const matchId = "a".repeat(32);
  const score = { matchId, opponent: "Bob", goals: 2, against: 1 };
  await call("result", { ...score, goals: 4 }, alice.session, 400);
  const first = await call("result", score, alice.session);
  assert.equal(first.status, "pending");
  assert.deepEqual(first.leaderboard, []);
  assert.equal((await call("result", score, alice.session)).status, "pending");
  const other = { matchId, opponent: "Alice", goals: 1, against: 2 };
  await call("result", { ...other, goals: 2 }, bob.session, 409);
  assert.equal((await call("result", other, bob.session)).status, "confirmed");
  await call("result", other, bob.session);
  const draw = { matchId: "b".repeat(32), goals: 0, against: 0 };
  await call("result", { ...draw, opponent: "Alice" }, bob.session);
  await call("result", { ...draw, opponent: "Bob" }, alice.session);
  // Rulebook 0.3: 1:1, but Bob had more chances and wins.
  const level = { matchId: "c".repeat(32), goals: 1, against: 1 };
  const bobView = {
    ...level,
    opponent: "Alice",
    chances: 2,
    chancesAgainst: 1,
  };
  await call("result", { ...bobView, chances: 0 }, bob.session, 400);
  await call("result", bobView, bob.session);
  await call(
    "result",
    { ...level, opponent: "Bob", chances: 2, chancesAgainst: 2 },
    alice.session,
    409,
  );
  await call(
    "result",
    { ...level, opponent: "Bob", chances: 1, chancesAgainst: 2 },
    alice.session,
  );
  api.close();
  api = openApp(db);
  const saved = await call("me", undefined, alice.session);
  assert.deepEqual(saved.leaderboard, [
    { username: "Alice", wins: 1, draws: 1, losses: 1, points: 4 },
    { username: "Bob", wins: 1, draws: 1, losses: 1, points: 4 },
  ]);
  assert.deepEqual(saved.club, { xp: 99 });
  assert.deepEqual(saved.friends, ["Bob"]);
  assert.equal((await call("me", undefined, bob.session)).club, null);
  assert.deepEqual(
    (await call("friends", { username: "Bob", remove: true }, alice.session))
      .friends,
    [],
  );
  await call("logout", {}, alice.session);
  assert.equal((await call("me", undefined, alice.session)).user, null);
  await call("login", { username: "Alice", password: "wrong-pass" }, "", 401);
  assert.equal(
    (await call("login", { username: "alice", ...pw })).user,
    "Alice",
  );
});

test("Der Server liefert Logo und Favicon mit SVG-Typ aus", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "f9test-"));
  const web = join(dir, "web");
  mkdirSync(web);
  for (const file of ["logo.svg", "favicon.svg", "other.svg"])
    writeFileSync(join(web, file), '<svg xmlns="http://www.w3.org/2000/svg"/>');
  const app = openApp(join(dir, "league.sqlite"));
  const server = makeServer(app, "http://localhost", pathToFileURL(web + "/"));
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => {
    server.close();
    app.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const { port } = server.address() as { port: number };
  for (const file of ["logo.svg", "favicon.svg"]) {
    const res = await fetch("http://127.0.0.1:" + port + "/" + file);
    assert.equal(res.status, 200, file);
    assert.equal(res.headers.get("content-type"), "image/svg+xml", file);
    assert.match(await res.text(), /^<svg /, file);
  }
  assert.equal(
    (await fetch("http://127.0.0.1:" + port + "/other.svg")).status,
    404,
  );
});
test("Beta schützt Oberfläche und Konten vor Zugriff ohne Einladung", async (t) => {
  const app = openApp(":memory:");
  const secret = "test-invitation-12345";
  const server = makeServer(app, "http://localhost", undefined, secret);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => {
    server.close();
    app.close();
  });
  const base =
    "http://127.0.0.1:" + (server.address() as { port: number }).port;
  for (const path of ["/", "/api/me", "/logo.svg"])
    assert.equal((await fetch(base + path)).status, 401);
  const r = await fetch(base + "/api/me", {
    headers: {
      Authorization: "Basic " + Buffer.from("f9:" + secret).toString("base64"),
    },
  });
  assert.equal(r.status, 200);
});
