import { createStatsStore } from "../lib/stats-store.js";
import { registerGame } from "../lib/game-registry.js";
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

  test("playtime: persistent D1 aggregation, authenticated attribution and admin access", async () => {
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


    clock = Date.parse("2027-01-10T04:00:00Z");
    let seq = 0;
    const batch = (entries, visitor = v(1), extra = {}) => ({
      visitor, id: (++seq).toString(16).padStart(32, "0"), sentAt: clock,
      entries: entries.map(([game, ms, sessions = 0, at = clock]) => ({ game, ms, sessions, day: taipeiDay(at), last: at })),
      ...extra,
    });
    const send = (body, cookie, headers = {}) => api("/api/stats/playtime", { body, cookie, headers });
    const get = async (range = "all", actor = "") => {
      const r = await api("/api/admin/playtime?range=" + range + (actor ? "&actor=" + encodeURIComponent(actor) : ""), { cookie: admin.cookie });
      assert.equal(r.status, 200, await r.clone().text());
      return r.json();
    };

    assert.equal((await api("/api/admin/playtime")).status, 403);
    assert.equal((await api("/api/admin/playtime", { cookie: member.cookie })).status, 403);

    const first = batch([["kings", 65000, 1], ["truth", 30000, 1]], v(1), { account: member.id, user_id: admin.id, actor: "u:" + admin.id });
    assert.equal((await send(first, member.cookie)).status, 204);
    assert.equal((await send(first, member.cookie)).status, 204); // duplicate beacon/retry
    assert.equal((await send(batch([["kings", 20000, 0]]), member.cookie)).status, 204);

    const guest = batch([["flychess", 12000, 1], ["balddice", 15000, 2]], v(2), { account: "" });
    const beacon = await fetch(url + "/api/stats/playtime", { method: "POST", headers: { "content-type": "text/plain" }, body: JSON.stringify(guest) });
    assert.equal(beacon.status, 204);
    assert.equal((await send(guest)).status, 204);
    assert.equal((await send(batch([["flychess", 8000, 1]], v(3)))).status, 204);

    assert.equal((await send(batch([["kings", 1000, 1]], v(1), { account: member.id }))).status, 409);
    assert.equal((await send(batch([["unknown", 1000, 1]]))).status, 400);
    assert.equal((await send(batch([["kings", -1, 1]]))).status, 400);
    assert.equal((await send(batch([["kings", 1000, 1]]), "", { origin: "https://evil.example" })).status, 403);
    assert.equal((await send(batch([["kings", 1000, 1]]), "", { "sec-fetch-site": "cross-site" })).status, 403);

    registerGame({ id: "wheel", name: "幸運輪盤", levels: [], modes: [] });
    assert.equal((await send(batch([["wheel", 5000, 1]]), member.cookie)).status, 204);

    await start(admin.id); // persistent across a server restart
    let d = await get();
    const find = (data, actor, game) => data.rows.find((r) => r.actor === actor && r.game === game);
    assert.equal(find(d, "u:" + member.id, "kings").seconds, 85);
    assert.equal(find(d, "u:" + member.id, "kings").sessions, 1);
    assert.equal(find(d, "u:" + member.id, "kings").last, clock);
    assert.equal(find(d, "u:" + admin.id, "kings"), undefined);
    assert.equal(find(d, "g:" + v(2), "balddice").sessions, 2);
    assert.equal(find(d, "g:" + v(3), "flychess").seconds, 8);
    assert.ok(d.games.some((g) => g.id === "wheel"));
    assert.deepEqual(d.users.find((u) => u.id === member.id).providers, ["password"]);
    assert.equal(JSON.stringify(d.users).includes("password123"), false);

    const guestDetail = await get("all", "guests");
    assert.equal(guestDetail.detail.length, 3);

    clock += 3 * 86400000;
    assert.equal((await send(batch([["kings", 10000, 1]]), member.cookie)).status, 204);
    d = await get("today", "u:" + member.id);
    assert.equal(d.rows.length, 1);
    assert.equal(d.rows[0].seconds, 10);
    assert.equal(d.detail.length, 1);
    d = await get("7", "u:" + member.id);
    assert.equal(d.detail.length, 4);
    clock += 10 * 86400000;
    assert.equal((await get("7")).rows.length, 0);
    assert.equal((await get("30")).rows.length, 6);
    clock += 40 * 86400000;
    assert.equal((await get("30")).rows.length, 0);
    assert.equal((await get("all")).rows.length, 6);
    assert.equal((await api("/api/admin/playtime?range=bad", { cookie: admin.cookie })).status, 400);
    assert.equal((await api("/api/admin/stats", { cookie: admin.cookie })).status, 200);

    down = true;
    assert.equal((await send(batch([["kings", 1000, 1]], v(8)))).status, 503);
    assert.equal((await api("/api/admin/playtime", { cookie: admin.cookie })).status, 503);
    down = false;
  } finally {
    for (const s of sockets) s.disconnect();
    await runtime.close();
  }
});

test("local playtime store aggregates and deduplicates", async () => {
  const now = Date.parse("2027-01-10T16:00:01Z");
  const store = createStatsStore({ memory: true, now: () => now, listUsers: () => [{ id: "abc", nickname: "小雨", identities: [{ provider: "line", subject: "1" }] }] });
  const b = { op: "playtime_write", actor: "u:abc", id: "a".repeat(32), entries: [{ game: "kings", day: taipeiDay(now), ms: 4000, sessions: 1, last: now }] };
  await store.call(b);
  await store.call(b);
  const d = await store.call({ op: "playtime_read", range: "today", actor: "u:abc" });
  assert.equal(d.rows[0].ms, 4000);
  assert.equal(d.today, "2027-01-11");
  assert.deepEqual(d.users[0].providers, ["line"]);
});
