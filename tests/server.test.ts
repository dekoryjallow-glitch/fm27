import { test } from "node:test";
import assert from "node:assert/strict";
import { openApp } from "../server/index.ts";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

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
