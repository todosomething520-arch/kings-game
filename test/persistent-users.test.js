import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { io as ioClient } from "socket.io-client";
import { createServerApp } from "../server.js";
import { createShareStore } from "../lib/share.js";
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
      try {
        const out = [];
        for (const st of statements) out.push(await st.run());
        sqlite.exec("COMMIT");
        return out;
      } catch (err) {
        sqlite.exec("ROLLBACK");
        throw err;
      }
    },
  };
}

test("D1 accounts and signed sessions survive server restarts and handle outages", async () => {
  const db = d1();
  const env = { DB: db, STORE_SECRET: "store-test-secret" };
  let down = false;
  const storeFetch = async (url, init) => {
    if (String(url).endsWith("/content")) return new Response(JSON.stringify({ ok: true, content: null }), { status: 200 });
    if (String(url).includes("/share/")) {
      // Share endpoints use the same worker; create the tables needed by this test.
    }
    if (down && String(url).endsWith("/users")) throw new Error("network down");
    return worker.fetch(new Request(url, init), env);
  };
  db.sqlite.exec("CREATE TABLE share_posts (id TEXT PRIMARY KEY, author_key TEXT, author_name TEXT, game TEXT, kind TEXT, title TEXT, description TEXT, payload TEXT, apply_count INTEGER DEFAULT 0, like_count INTEGER DEFAULT 0, comment_count INTEGER DEFAULT 0, created_at TEXT, deleted_at TEXT)");
  db.sqlite.exec("CREATE TABLE share_comments (id TEXT PRIMARY KEY, post_id TEXT, author_key TEXT, author_name TEXT, body TEXT, created_at TEXT, deleted_at TEXT)");
  db.sqlite.exec("CREATE TABLE share_likes (post_id TEXT, author_key TEXT, created_at TEXT)");

  const shareStore = createShareStore({ memory: true });
  let runtime = null;
  let url = "";
  const dirs = [];
  const appEnv = {
    OFFICIAL_STORE_URL: "https://store.example/content",
    OFFICIAL_STORE_SECRET: "store-test-secret",
    OB_SSO_SECRET: "ob-secret",
    OB_SSO_BASE_URL: "https://ob.example",
    ADMIN_IDENTITIES: "ob:user_admin",
    LINE_CHANNEL_ID: "line-id",
    LINE_CHANNEL_SECRET: "line-secret",
  };
  async function start() {
    if (runtime) await runtime.close();
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "kg-persistent-"));
    dirs.push(dataDir);
    runtime = createServerApp({
      dataDir,
      sessionSecret: "session-test-secret",
      env: appEnv,
      storeFetchImpl: storeFetch,
      shareStore,
      userCacheMs: 0,
      fetchImpl: async (target) => {
        if (String(target).includes("/sso/exchange")) return { ok: true, json: async () => ({ ok: true, user: { id: "user_admin", username: "admin", display_name: "管理" } }) };
        if (String(target).includes("/oauth2/v2.1/token")) return { ok: true, json: async () => ({ access_token: "access" }) };
        if (String(target).includes("/oauth2/v2.1/userinfo")) throw new Error("unexpected");
        return { ok: true, json: async () => ({ userId: "line-1", displayName: "LINE玩家" }) };
      },
    });
    await new Promise((resolve) => runtime.httpServer.listen(0, "127.0.0.1", resolve));
    url = "http://127.0.0.1:" + runtime.httpServer.address().port;
  }
  const sessionOf = (res) => (res.headers.getSetCookie().find((c) => c.startsWith("kg_session=")) || "").split(";")[0];
  const api = (route, { cookie, method = "GET", body } = {}) => fetch(url + route, {
    method,
    redirect: "manual",
    headers: {
      ...(cookie ? { cookie } : {}),
      ...(body ? { "content-type": "application/json" } : {}),
      "x-forwarded-proto": "https",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  async function external(provider) {
    const startRes = await api("/auth/" + provider + "/start?next=/kings");
    const state = new URL(startRes.headers.get("location")).searchParams.get("state");
    const oauthCookie = startRes.headers.getSetCookie().find((c) => c.startsWith("kg_oauth=")).split(";")[0];
    const cb = await api("/auth/" + provider + "/callback?code=abc&state=" + state, { cookie: oauthCookie });
    assert.equal(cb.status, 302);
    assert.equal(cb.headers.get("location"), "/");
    return sessionOf(cb);
  }

  try {
    const forbidden = await worker.fetch(new Request("https://store.example/users", { method: "POST", body: JSON.stringify({ op: "get", id: "x" }) }), env);
    assert.equal(forbidden.status, 403);

    await start();
    const account = { username: "persist", password: "password123", nickname: "保存" };
    const reg = await api("/api/register", { method: "POST", body: account });
    assert.equal(reg.status, 200);
    const cookie = sessionOf(reg);
    const setCookie = reg.headers.getSetCookie().join(";");
    assert.match(setCookie, /HttpOnly/);
    assert.match(setCookie, /Secure/);
    assert.match(setCookie, /SameSite=Lax/);
    assert.match(setCookie, /Max-Age=15552000/);
    const user = (await reg.json()).user;
    assert.equal(fs.existsSync(path.join(dirs[0], "users.json")), false);
    const row = db.sqlite.prepare("SELECT json FROM app_users WHERE id = ?").get(user.id);
    const stored = JSON.parse(row.json);
    assert.ok(stored.salt && stored.hash);
    assert.equal(JSON.stringify(stored).includes(account.password), false);
    assert.equal((await api("/api/register", { method: "POST", body: account })).status, 400);

    const ob1 = await external("ob");
    const line1 = await external("line");
    const obUser = (await (await api("/api/me", { cookie: ob1 })).json()).user;
    const lineUser = (await (await api("/api/me", { cookie: line1 })).json()).user;

    const post = await (await api("/api/share/posts", { method: "POST", cookie, body: { game: "play", kind: "text", title: "標題", description: "內容" } })).json();
    assert.equal(post.ok, true);

    await start(); // new process state and an empty local disk
    assert.equal((await (await api("/api/me", { cookie })).json()).user.id, user.id);
    assert.equal((await api("/api/login", { method: "POST", body: account })).status, 200);
    assert.equal((await api("/api/login", { method: "POST", body: { ...account, password: "wrong-password" } })).status, 400);

    const ob2 = await external("ob");
    assert.equal(new Set([obUser.id, (await (await api("/api/me", { cookie: ob2 })).json()).user.id]).size, 1);
    assert.equal((await (await api("/api/admin/status", { cookie: ob2 })).json()).admin, true);
    const line2 = await external("line");
    assert.equal((await (await api("/api/me", { cookie: line2 })).json()).user.id, lineUser.id);

    const detail = await (await api("/api/share/posts/" + post.id, { cookie })).json();
    assert.equal(detail.post.mine, true);

    const nick = await api("/api/me", { method: "PATCH", cookie, body: { nickname: "新暱稱" } });
    assert.equal((await nick.json()).user.nickname, "新暱稱");
    assert.equal((await (await api("/api/me", { cookie })).json()).user.nickname, "新暱稱");

    const socket = ioClient(url, { transports: ["websocket"], forceNew: true, extraHeaders: { cookie }, reconnection: false });
    await new Promise((resolve, reject) => { socket.on("connect", resolve); socket.on("connect_error", reject); });
    socket.close();

    const tampered = cookie.slice(0, -2) + (cookie.endsWith("aa") ? "bb" : "aa");
    assert.equal((await (await api("/api/me", { cookie: tampered })).json()).user, null);
    assert.equal((await (await api("/api/me", { cookie: "kg_session=%E0%A4%A" })).json()).user, null);

    down = true;
    for (const [route, opts] of [
      ["/api/me", { cookie }],
      ["/api/login", { method: "POST", body: account }],
      ["/api/register", { method: "POST", body: { username: "another", password: "password123", nickname: "另一個" } }],
    ]) {
      const res = await api(route, opts);
      assert.equal(res.status, 503);
      const body = await res.json();
      assert.match(body.error, /稍後再試/);
      assert.equal(res.headers.get("set-cookie"), null);
    }
    const page = await api("/", { cookie });
    assert.equal(page.status, 503);
    assert.match(await page.text(), /稍後再試/);
    assert.equal((await api("/health")).status, 200);
    const outageLogout = await api("/api/logout", { method: "POST", cookie: line1 });
    assert.match(outageLogout.headers.get("set-cookie"), /Max-Age=0/);
    assert.equal(fs.existsSync(path.join(dirs[1], "users.json")), false);
    down = false;

    assert.equal((await (await api("/api/me", { cookie })).json()).user.id, user.id);
    const logout = await api("/api/logout", { method: "POST", cookie });
    assert.match(logout.headers.get("set-cookie"), /kg_session=;.*Max-Age=0/);

    const deleted = await worker.fetch(new Request("https://store.example/users", {
      method: "POST",
      headers: { authorization: "Bearer store-test-secret", "content-type": "application/json" },
      body: JSON.stringify({ op: "delete", id: user.id }),
    }), env);
    assert.equal(deleted.status, 200);
    assert.equal((await (await api("/api/me", { cookie })).json()).user, null);
  } finally {
    if (runtime) await runtime.close();
    db.sqlite.close();
  }
});
