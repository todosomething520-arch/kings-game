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

test("customer service chat: member <-> admin through D1 worker, limits, settings, push", async () => {
  const db = d1();
  db.sqlite.exec("CREATE TABLE official_content (id TEXT PRIMARY KEY, json TEXT, updated_at TEXT)");
  const env = { DB: db, STORE_SECRET: "store-test-secret" };
  let down = false;
  const storeFetch = async (url, init) => {
    if (down && String(url).endsWith("/support")) throw new Error("down");
    return worker.fetch(new Request(url, init), env);
  };
  const forbidden = await worker.fetch(new Request("https://store.example/support", { method: "POST", body: "{}" }), env);
  assert.equal(forbidden.status, 403);

  const pushes = [];
  const realFetch = globalThis.fetch;
  const vapid = generateVapidKeys();
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "kg-cs-"));
  let runtime = createServerApp({
    dataDir,
    sessionSecret: "session-test-secret",
    env: {
      OFFICIAL_STORE_URL: "https://store.example/content",
      OFFICIAL_STORE_SECRET: "store-test-secret",
      VAPID_PUBLIC_KEY: vapid.publicKey,
      VAPID_PRIVATE_KEY: vapid.privateKey,
    },
    storeFetchImpl: storeFetch,
    shareStore: createShareStore({ memory: true }),
  });
  await new Promise((resolve) => runtime.httpServer.listen(0, "127.0.0.1", resolve));
  let url = "http://127.0.0.1:" + runtime.httpServer.address().port;
  const sessionOf = (res) => (res.headers.getSetCookie().find((c) => c.startsWith("kg_session=")) || "").split(";")[0];
  const api = (route, { cookie, method = "GET", body } = {}) => realFetch(url + route, {
    method,
    headers: { ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });

  try {
    const reg = async (username) => {
      const res = await api("/api/register", { method: "POST", body: { username, password: "password123", nickname: username } });
      assert.equal(res.status, 200);
      return { cookie: sessionOf(res), id: (await res.json()).user.id };
    };
    const member = await reg("csmember");
    const admin = await reg("csadmin");
    const other = await reg("csother");

    // make admin account an admin by id (restart with ADMIN_USER_IDS)
    await runtime.close();
    runtime = createServerApp({
      dataDir,
      sessionSecret: "session-test-secret",
      env: {
        OFFICIAL_STORE_URL: "https://store.example/content",
        OFFICIAL_STORE_SECRET: "store-test-secret",
        ADMIN_USER_IDS: admin.id,
        VAPID_PUBLIC_KEY: vapid.publicKey,
        VAPID_PRIVATE_KEY: vapid.privateKey,
      },
      storeFetchImpl: storeFetch,
      shareStore: createShareStore({ memory: true }),
    });
    await new Promise((resolve) => runtime.httpServer.listen(0, "127.0.0.1", resolve));
    url = "http://127.0.0.1:" + runtime.httpServer.address().port;
    assert.equal((await (await api("/api/admin/status", { cookie: admin.cookie })).json()).admin, true);

    // guest must log in
    assert.equal((await api("/api/support/thread")).status, 401);
    assert.equal((await api("/api/support/messages", { method: "POST", body: { body: "hi" } })).status, 401);
    const cfg0 = await (await api("/api/support/config")).json();
    assert.equal(cfg0.loggedIn, false);
    assert.equal(cfg0.lineUrl, "");
    assert.equal(cfg0.telegramUrl, "");
    assert.equal(cfg0.email, "support@ob-taiwan.com");

    // non-admin cannot use admin endpoints
    assert.equal((await api("/api/admin/support/threads", { cookie: member.cookie })).status, 403);
    assert.equal((await api("/admin/sw.js")).status, 200);
    assert.match((await api("/admin/sw.js")).headers.get("service-worker-allowed"), /\/admin/);
    assert.equal((await api("/admin/manifest.webmanifest")).status, 200);
    assert.equal((await api("/admin/icon-192.png")).status, 200);

    // admin subscribes to push; fake push service records requests
    const ua = crypto.createECDH("prime256v1");
    ua.generateKeys();
    const authSecret = crypto.randomBytes(16);
    const sub = { endpoint: "https://push.example/sub1", keys: { p256dh: ua.getPublicKey().toString("base64url"), auth: authSecret.toString("base64url") } };
    assert.equal((await api("/api/admin/support/push", { method: "POST", cookie: admin.cookie, body: { subscription: sub } })).status, 200);
    assert.equal((await api("/api/admin/support/push", { method: "POST", cookie: member.cookie, body: { subscription: sub } })).status, 403);
    globalThis.fetch = async (target, init) => {
      if (String(target).startsWith("https://push.example/")) { pushes.push({ target: String(target), headers: init.headers, body: Buffer.from(init.body) }); return new Response("", { status: 201 }); }
      return realFetch(target, init);
    };

    // validation
    assert.equal((await api("/api/support/messages", { method: "POST", cookie: member.cookie, body: { body: "   " } })).status, 400);
    assert.equal((await api("/api/support/messages", { method: "POST", cookie: member.cookie, body: { body: "字".repeat(501) } })).status, 400);

    const sent = await api("/api/support/messages", { method: "POST", cookie: member.cookie, body: { body: "<script>alert(1)</script> 你好客服" } });
    assert.equal(sent.status, 200);
    await new Promise((r) => setTimeout(r, 100));
    assert.equal(pushes.length, 1);
    assert.match(pushes[0].headers.authorization, /^vapid t=.+, k=/);
    assert.equal(pushes[0].headers["content-encoding"], "aes128gcm");
    // decrypt push body as the browser would
    const raw = pushes[0].body;
    const salt = raw.subarray(0, 16);
    const idlen = raw[20];
    const asPublic = raw.subarray(21, 21 + idlen);
    const ct = raw.subarray(21 + idlen);
    const hmac = (k, d) => crypto.createHmac("sha256", k).update(d).digest();
    const shared = ua.computeSecret(asPublic);
    const ikm = hmac(hmac(authSecret, shared), Buffer.concat([Buffer.from("WebPush: info\0"), ua.getPublicKey(), asPublic, Buffer.from([1])]));
    const prk = hmac(salt, ikm);
    const cek = hmac(prk, Buffer.concat([Buffer.from("Content-Encoding: aes128gcm\0"), Buffer.from([1])])).subarray(0, 16);
    const nonce = hmac(prk, Buffer.concat([Buffer.from("Content-Encoding: nonce\0"), Buffer.from([1])])).subarray(0, 12);
    const decipher = crypto.createDecipheriv("aes-128-gcm", cek, nonce);
    decipher.setAuthTag(ct.subarray(ct.length - 16));
    const plain = Buffer.concat([decipher.update(ct.subarray(0, ct.length - 16)), decipher.final()]);
    const payload = JSON.parse(plain.subarray(0, plain.length - 1).toString());
    assert.match(payload.title, /csmember/);
    assert.match(payload.url, /^\/admin#cs=/);

    // stored in D1
    assert.equal(db.sqlite.prepare("SELECT COUNT(*) AS n FROM support_messages").get().n, 1);

    const list = await (await api("/api/admin/support/threads", { cookie: admin.cookie })).json();
    assert.equal(list.threads.length, 1);
    assert.equal(list.threads[0].unread, 1);
    assert.equal(list.unread, 1);
    const tid = list.threads[0].id;
    const thread = await (await api("/api/admin/support/threads/" + tid, { cookie: admin.cookie })).json();
    assert.equal(thread.messages[0].body, "<script>alert(1)</script> 你好客服");
    assert.equal((await (await api("/api/admin/support/threads", { cookie: admin.cookie })).json()).threads[0].unread, 0);

    const reply = await api("/api/admin/support/threads/" + tid + "/messages", { method: "POST", cookie: admin.cookie, body: { body: "您好，已收到" } });
    assert.equal(reply.status, 200);
    assert.equal((await (await api("/api/support/unread", { cookie: member.cookie })).json()).unread, 1);
    assert.equal((await (await api("/api/support/unread", { cookie: other.cookie })).json()).unread, 0);
    const mine = await (await api("/api/support/thread", { cookie: member.cookie })).json();
    assert.deepEqual(mine.messages.map((m) => m.sender), ["member", "admin"]);
    assert.equal(mine.messages[1].body, "您好，已收到");
    assert.equal((await (await api("/api/support/unread", { cookie: member.cookie })).json()).unread, 0);
    const since = await (await api("/api/support/thread?since=" + encodeURIComponent(mine.messages[0].createdAt), { cookie: member.cookie })).json();
    assert.equal(since.messages.length, 1);

    // resolve
    assert.equal((await (await api("/api/admin/support/threads/" + tid + "/status", { method: "POST", cookie: admin.cookie, body: { status: "resolved" } })).json()).status, "resolved");
    assert.equal((await (await api("/api/admin/support/threads", { cookie: admin.cookie })).json()).threads[0].status, "resolved");

    // rate limit: 8 per minute per member (1 already sent)
    let limited = 0;
    for (let i = 0; i < 9; i++) {
      const r = await api("/api/support/messages", { method: "POST", cookie: member.cookie, body: { body: "m" + i } });
      if (r.status === 429) limited++;
    }
    assert.ok(limited >= 1);

    // settings
    const bad = await api("/api/admin/support/settings", { method: "PUT", cookie: admin.cookie, body: { line: "bad id!", telegram: "" } });
    assert.equal(bad.status, 400);
    const saved = await (await api("/api/admin/support/settings", { method: "PUT", cookie: admin.cookie, body: { line: "@obparty", telegram: "https://t.me/obparty_support" } })).json();
    assert.equal(saved.lineUrl, "https://line.me/R/ti/p/@obparty");
    assert.equal(saved.telegramUrl, "https://t.me/obparty_support");
    // visibility save keeps support settings
    await api("/api/admin/visibility", { method: "PUT", cookie: admin.cookie, body: { id: "game:share", hidden: true } });
    await api("/api/admin/visibility", { method: "PUT", cookie: admin.cookie, body: { id: "game:share", hidden: false } });
    const cfg1 = await (await api("/api/support/config", { cookie: member.cookie })).json();
    assert.equal(cfg1.lineUrl, "https://line.me/R/ti/p/@obparty");
    assert.equal(cfg1.telegramUrl, "https://t.me/obparty_support");
    assert.equal(cfg1.loggedIn, true);
    const content = await (await api("/api/admin/content", { cookie: admin.cookie })).json();
    assert.equal(content.content.support.line, "@obparty");

    // sessions survive: member cookie still valid
    assert.equal((await (await api("/api/me", { cookie: member.cookie })).json()).user.nickname, "csmember");

    // outage is graceful
    down = true;
    const outage = await api("/api/support/messages", { method: "POST", cookie: other.cookie, body: { body: "hello" } });
    assert.equal(outage.status, 503);
    down = false;

    // cleanup
    const del = await worker.fetch(new Request("https://store.example/support", { method: "POST", headers: { authorization: "Bearer store-test-secret", "content-type": "application/json" }, body: JSON.stringify({ op: "admin_delete", thread_id: tid }) }), env);
    assert.equal(del.status, 200);
    assert.equal(db.sqlite.prepare("SELECT COUNT(*) AS n FROM support_messages").get().n, 0);
  } finally {
    globalThis.fetch = realFetch;
    await runtime.close();
  }
});
