import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { io } from "socket.io-client";
import { createServerApp } from "../server.js";

function cookieFor(id, secret) {
  const payload = id + "." + (Date.now() + 86400000);
  return "kg_session=" + payload + "." + crypto.createHmac("sha256", secret).update(payload).digest("base64url");
}

test("admin visibility controls routes, share API and online rooms, and falls back to public", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "kg-vis-"));
  const secret = "test-secret";
  fs.writeFileSync(path.join(dataDir, "users.json"), JSON.stringify({ users: [
    { id: "adminuser000001", username: "ob_admin", nickname: "管理", identities: [{ provider: "ob", subject: "c5435d14-c104-4de1-bb44-92a6a3203a53" }] },
    { id: "normaluser00001", username: "normal", nickname: "玩家" },
  ] }));
  let doc = { v: 1, fly: { "multi-simple": { name: "輕鬆版" } }, bald: {}, kings: {}, truth: {} };
  let down = false;
  const officialStore = {
    configured: true,
    async load() { return { content: structuredClone(doc), source: down ? "stale" : "memory" }; },
    async save(next) { doc = structuredClone(next); return doc; },
  };
  const runtime = createServerApp({ dataDir, sessionSecret: secret, officialStore });
  const sockets = [];
  try {
    await new Promise((resolve) => runtime.httpServer.listen(0, "127.0.0.1", resolve));
    const url = "http://127.0.0.1:" + runtime.httpServer.address().port;
    const admin = cookieFor("adminuser000001", secret);
    const normal = cookieFor("normaluser00001", secret);
    const get = (p, cookie = "") => fetch(url + p, { headers: { cookie } });
    const toggle = (id, hidden, cookie = admin) => fetch(url + "/api/admin/visibility", {
      method: "PUT", headers: { "content-type": "application/json", cookie }, body: JSON.stringify({ id, hidden }),
    });
    const routes = { kings: "/kings", truth: "/truth", flychess: "/flychess", balddice: "/balddice", share: "/share" };
    assert.deepEqual((await (await get("/api/visibility")).json()).hidden, []);
    for (const p of Object.values(routes)) assert.equal((await get(p)).status, 200);
    assert.equal((await toggle("game:kings", true, "")).status, 403);
    assert.equal((await toggle("game:kings", true, normal)).status, 403);
    assert.equal((await toggle("game:unknown", true)).status, 400);

    for (const [game, p] of Object.entries(routes)) {
      assert.equal((await toggle("game:" + game, true)).status, 200);
      for (const cookie of ["", normal]) {
        const res = await get(p, cookie);
        assert.equal(res.status, 403);
        const html = await res.text();
        assert.match(html, /準備中，敬請期待/);
        assert.equal(html.includes("/js/app.js"), false);
      }
      assert.equal((await get(p, admin)).status, 200);
    }
    assert.equal((await get("/share/p-1234567812345678")).status, 403);
    assert.equal((await get("/api/share/posts")).status, 403);
    assert.equal(doc.fly["multi-simple"].name, "輕鬆版");

    const contentSave = await fetch(url + "/api/admin/content", {
      method: "PUT", headers: { "content-type": "application/json", cookie: admin },
      body: JSON.stringify({ section: "fly", items: { "multi-simple": { name: "新名稱" } } }),
    });
    assert.equal(contentSave.status, 200);
    assert.equal(doc.hidden.length, 5);

    const connect = async (cookie) => {
      const socket = io(url, { transports: ["websocket"], extraHeaders: { cookie }, reconnection: false });
      sockets.push(socket);
      await new Promise((resolve, reject) => { socket.on("connect", resolve); socket.on("connect_error", reject); });
      return socket;
    };
    const player = await connect(normal);
    const boss = await connect(admin);
    const emit = (socket, event) => new Promise((resolve) => socket.timeout(2000).emit(event, { nickname: "測試" }, (err, res) => resolve(err ? { error: err.message } : res)));
    assert.equal((await emit(player, "fly:create")).ok, false);
    assert.equal((await emit(boss, "fly:create")).ok, true);

    down = true;
    assert.equal((await get("/flychess")).status, 200);
    assert.deepEqual((await (await get("/api/visibility")).json()).hidden, []);
    assert.equal((await toggle("game:kings", false)).status, 503);
    down = false;

    for (const game of Object.keys(routes)) assert.equal((await toggle("game:" + game, false)).status, 200);
    assert.equal((await toggle("flychess:create", true)).status, 200);
    assert.equal((await emit(player, "fly:create")).ok, false);
    assert.equal((await toggle("flychess:create", false)).status, 200);
    assert.equal((await emit(player, "fly:create")).ok, true);
    for (const p of Object.values(routes)) assert.equal((await get(p)).status, 200);
  } finally {
    for (const s of sockets) s.disconnect();
    await runtime.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
