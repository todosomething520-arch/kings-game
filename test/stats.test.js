import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { createServerApp } from "../server.js";
import { createShareStore } from "../lib/share.js";
import { generateVapidKeys, encryptPayload } from "../lib/webpush.js";
import { io as ioClient } from "socket.io-client";
import { taipeiDay } from "../lib/stats-store.js";
import worker from "../worker/worker.js";

function d1() {
  const sqlite = new DatabaseSync(":memory:");
  class Statement {
    constructor(sql, args = []) { this.sql = sql; this.args = args; }
    bind(...args) { return new Statement(this.sql, args); }
    async first() { return sqlite.prepare(this.sql).get(...this.args) || null; }
    async all() { return { results: sqlite.prepare(this.sql).all(...this.args) }; }
    async run() { const r = sqlite.prepare(this.sql).run(...this.args); return { meta: { changes: Number(r.changes) } }; }
  }
  return {
    sqlite,
    prepare: (sql) => new Statement(sql),
    async batch(statements) {
      sqlite.exec("BEGIN");
      try { const out = []; for (const st of statements) out.push(await st.run()); sqlite.exec("COMMIT"); return out; }
      catch (err) { sqlite.exec("ROLLBACK"); throw err; }
    },
  };
}

test("admin stats: unique visitors, presence, members, games, Taipei days and access control", async () => {
  const db = d1();
  db.sqlite.exec("CREATE TABLE app_users (id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE, json TEXT NOT NULL, created_at INTEGER NOT NULL)");
  const env = { DB: db, STORE_SECRET: "store-test-secret" };
  let down = false;
  const storeFetch = async (url, init) => {
    if (down && String(url).endsWith("/stats")) throw new Error("down");
    if (String(url).endsWith("/content")) return new Response(JSON.stringify({ ok: true, content: null }));
    return worker.fetch(new Request(url, init), env);
  };
  const wk = (body, auth = true) => worker.fetch(new Request("https://store.example/stats", {
    method: "POST", headers: auth ? { authorization: "Bearer store-test-secret" } : {}, body: JSON.stringify(body),
  }), env);
  assert.equal((await wk({ op: "read" }, false)).status, 403);

  let clock = Date.now();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kg-stats-"));
  let runtime, url;
  const sockets = [];
  async function start(adminId = "") {
    if (runtime) await runtime.close();
    runtime = createServerApp({
      dataDir: dir, sessionSecret: "stats-secret",
      env: { OFFICIAL_STORE_URL: "https://store.example/content", OFFICIAL_STORE_SECRET: "store-test-secret", ADMIN_USER_IDS: adminId },
      storeFetchImpl: storeFetch, shareStore: createShareStore({ memory: true }),
      statsNow: () => clock,
    });
    await new Promise((r) => runtime.httpServer.listen(0, "127.0.0.1", r));
    url = "http://127.0.0.1:" + runtime.httpServer.address().port;
  }
  const api = (route, { cookie, body, headers = {} } = {}) => fetch(url + route, {
    method: body ? "POST" : "GET",
    headers: { ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const reg = async (username) => {
    const res = await api("/api/register", { body: { username, password: "password123", nickname: username.slice(0, 8) } });
    assert.equal(res.status, 200);
    return { cookie: res.headers.getSetCookie().find((c) => c.startsWith("kg_session=")).split(";")[0], id: (await res.json()).user.id };
  };
  const v = (n) => n.toString(16).padStart(32, "0");
  try {
    await start();
    const admin = await reg("statsadmin");
    await start(admin.id);
    const member = await reg("statsmember");

    assert.equal((await api("/api/admin/stats")).status, 403);
    assert.equal((await api("/api/admin/stats", { cookie: member.cookie })).status, 403);
    const read = async () => { const r = await api("/api/admin/stats", { cookie: admin.cookie }); assert.equal(r.status, 200); return r.json(); };

    let s = await read();
    assert.equal(s.online, 0);
    assert.equal(s.members.total, 2);
    assert.equal(s.members.newToday, 2);
    assert.equal(s.members.password, 2);
    assert.equal(s.started, taipeiDay(clock));
    assert.equal(s.members.loginEventsToday, 2);

    assert.equal((await api("/api/stats/heartbeat", { body: { visitor: v(1) } })).status, 204);
    assert.equal((await api("/api/stats/heartbeat", { body: { visitor: v(1) } })).status, 204);
    assert.equal((await api("/api/stats/heartbeat", { cookie: member.cookie, body: { visitor: v(2) } })).status, 204);
    assert.equal(db.sqlite.prepare("SELECT COUNT(*) AS n FROM stats_visitors").get().n, 2);
    s = await read();
    assert.equal(s.online, 2);
    assert.deepEqual(s.visitors, { today: 2, week: 2, month: 2 });
    assert.equal(s.daily.length, 30);
    assert.equal(s.daily[0].visitors, 2);
    const row = db.sqlite.prepare("SELECT last_login, last_seen FROM app_users WHERE id = ?").get(member.id);
    assert.ok(row.last_login && row.last_seen);

    assert.equal((await api("/api/stats/heartbeat", { body: { visitor: "bad" } })).status, 400);
    assert.equal((await api("/api/stats/play", { body: { visitor: v(1), game: "unknown" } })).status, 400);
    assert.equal((await api("/api/stats/heartbeat", { body: { visitor: v(3) }, headers: { "sec-fetch-site": "cross-site" } })).status, 403);
    assert.equal((await api("/api/stats/heartbeat", { body: { visitor: v(3) }, headers: { origin: "https://evil.example" } })).status, 403);
    for (const game of ["kings", "truth", "flychess", "balddice"]) {
      assert.equal((await api("/api/stats/play", { body: { visitor: v(1), game } })).status, 204);
    }

    const connect = (cookie) => new Promise((resolve, reject) => {
      const socket = ioClient(url, { transports: ["websocket"], forceNew: true, extraHeaders: { cookie } });
      sockets.push(socket);
      socket.on("connect", () => resolve(socket));
      socket.on("connect_error", reject);
    });
    const emit = (socket, event, payload = {}) => new Promise((resolve) => socket.emit(event, payload, resolve));
    const host = await connect(member.cookie);
    const created = await emit(host, "room:create", { nickname: "房主" });
    assert.equal(created.ok, true);
    const failed = await emit(host, "game:start");
    assert.equal(failed.ok, false);
    s = await read();
    assert.equal(s.rooms.today, 1);
    assert.equal(s.games.kings.today, 1);
    for (const name of ["p2", "p3"]) {
      const p = await reg("stats" + name);
      const sock = await connect(p.cookie);
      assert.equal((await emit(sock, "room:join", { code: created.session.code, nickname: name })).ok, true);
    }
    assert.equal((await emit(host, "game:start")).ok, true);
    s = await read();
    assert.equal(s.games.kings.today, 2);
    assert.equal(s.games.truth.today, 1);
    assert.equal(s.games.flychess.today, 1);
    assert.equal(s.games.balddice.today, 1);
    assert.equal(s.members.total, 4);
    assert.equal(s.members.loggedToday, 4);

    let limited = 0;
    for (let i = 0; i < 8; i++) {
      const r = await api("/api/stats/heartbeat", { body: { visitor: v(9) } });
      if (r.status === 429) limited++;
    }
    assert.ok(limited > 0);

    clock += 181000;
    s = await read();
    assert.equal(s.online, 0);
    assert.equal(db.sqlite.prepare("SELECT COUNT(*) AS n FROM stats_presence").get().n, 0);

    down = true;
    assert.equal((await api("/api/admin/stats", { cookie: admin.cookie })).status, 503);
    assert.equal((await api("/api/stats/heartbeat", { body: { visitor: v(20) } })).status, 503);
    await reg("statsoutage"); // login/registration still works if stats storage fails
    down = false;
  } finally {
    for (const s of sockets) s.disconnect();
    await runtime.close();
  }
});

test("stats days change at midnight Asia/Taipei and ranges count unique visitors", async () => {
  const db = d1();
  const env = { DB: db, STORE_SECRET: "s" };
  db.sqlite.exec("CREATE TABLE app_users (id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE, json TEXT NOT NULL, created_at INTEGER NOT NULL)");
  db.sqlite.exec("CREATE TABLE app_identities (identity TEXT PRIMARY KEY, user_id TEXT NOT NULL)");
  const call = async (body) => {
    const r = await worker.fetch(new Request("https://store.example/stats", { method: "POST", headers: { authorization: "Bearer s" }, body: JSON.stringify(body) }), env);
    const d = await r.json();
    assert.equal(r.status, 200, JSON.stringify(d));
    return d;
  };
  const a = "a".repeat(32), b = "b".repeat(32);
  const before = Date.parse("2027-01-10T15:59:59Z");
  const after = Date.parse("2027-01-10T16:00:01Z");
  assert.equal(taipeiDay(before), "2027-01-10");
  assert.equal(taipeiDay(after), "2027-01-11");
  await call({ op: "heartbeat", visitor: a, now: before - 20 * 86400000 });
  await call({ op: "heartbeat", visitor: a, now: before });
  await call({ op: "heartbeat", visitor: b, now: before });
  await call({ op: "event", metric: "play:kings", now: before });
  await call({ op: "heartbeat", visitor: a, now: after });
  await call({ op: "heartbeat", visitor: a, now: after + 60000 });
  const s = await call({ op: "read", now: after + 60000 });
  assert.equal(s.today, "2027-01-11");
  assert.equal(s.started, taipeiDay(before - 20 * 86400000));
  assert.deepEqual(s.visitors, { today: 1, week: 2, month: 2 });
  assert.deepEqual(s.daily[0], { day: "2027-01-11", visitors: 1 });
  assert.deepEqual(s.daily[1], { day: "2027-01-10", visitors: 2 });
  assert.deepEqual(s.games.kings, { today: 0, week: 1 });

  const later = await call({ op: "read", now: after + 7 * 86400000 });
  assert.equal(later.visitors.week, 0);
  assert.equal(later.visitors.month, 2);
  assert.equal(later.games.kings.week, 0);
  const muchLater = await call({ op: "read", now: after + 31 * 86400000 });
  assert.equal(muchLater.visitors.month, 0);
  assert.equal(db.sqlite.prepare("SELECT COUNT(*) AS n FROM stats_visitors").get().n, 0);
  assert.ok(db.sqlite.prepare("SELECT COUNT(*) AS n FROM stats_daily").get().n > 0);
});
