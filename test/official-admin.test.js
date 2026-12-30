import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { createServerApp } from "../server.js";
import { sanitizeOfficial, applySection, factoryDefaults } from "../lib/official-content.js";
import { isAdminAccount, adminConfig } from "../lib/admin.js";

function cookieFor(id, secret) {
  const exp = Date.now() + 86400000;
  const payload = id + "." + exp;
  return "kg_session=" + payload + "." + crypto.createHmac("sha256", secret).update(payload).digest("base64url");
}

test("admin identity uses provider subject, not nickname", () => {
  const cfg = adminConfig({});
  assert.equal(isAdminAccount({ id: "x", nickname: "總裁小秘書", identities: [{ provider: "ob", subject: "c5435d14-c104-4de1-bb44-92a6a3203a53" }] }, cfg), true);
  assert.equal(isAdminAccount({ id: "x", nickname: "總裁小秘書", username: "faker", identities: [] }, cfg), false);
  assert.equal(isAdminAccount({ id: "x", nickname: "總裁小秘書", identities: [{ provider: "line", subject: "c5435d14-c104-4de1-bb44-92a6a3203a53" }] }, cfg), false);
  const extra = adminConfig({ ADMIN_IDENTITIES: "line:U123", ADMIN_EMAILS: "Boss@Example.com" });
  assert.equal(isAdminAccount({ identities: [{ provider: "line", subject: "U123" }] }, extra), true);
  assert.equal(isAdminAccount({ email: "boss@example.com", identities: [] }, extra), true);
});

test("official content sanitizes and resets items", () => {
  const clean = sanitizeOfficial({ fly: { "multi-simple": { name: "<b>輕鬆</b>", dice: true, board: "bad" }, nope: { name: "x" } }, bald: { "fly:ktv": { cards: ["1. 喝一杯", ""] } } });
  assert.equal(clean.fly["multi-simple"].name, "b輕鬆/b");
  assert.equal(clean.fly["multi-simple"].board, undefined);
  assert.equal(clean.fly.nope, undefined);
  assert.deepEqual(clean.bald["fly:ktv"].cards, ["1. 喝一杯"]);
  const reset = applySection(clean, "fly", { "multi-simple": null });
  assert.equal(reset.fly["multi-simple"], undefined);
  const defaults = factoryDefaults();
  assert.equal(defaults.fly["special-ktv"].board.length, 50);
  assert.equal(defaults.kings.lv1.cards.length > 0, true);
});

test("admin routes reject non-admins and save official content", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "kg-admin-"));
  const secret = "test-secret";
  fs.writeFileSync(path.join(dataDir, "users.json"), JSON.stringify({ users: [
    { id: "adminuser000001", username: "ob_admin", nickname: "總裁小秘書", identities: [{ provider: "ob", subject: "c5435d14-c104-4de1-bb44-92a6a3203a53" }] },
    { id: "normaluser00001", username: "normal", nickname: "總裁小秘書" },
  ] }));
  const memory = { doc: null };
  const officialStore = {
    configured: true,
    async load() { return { content: memory.doc || { v: 1, fly: {}, bald: {}, kings: {}, truth: {} }, source: "memory" }; },
    async save(doc) { memory.doc = doc; return doc; },
  };
  const runtime = createServerApp({ dataDir, sessionSecret: secret, officialStore });
  try {
    await new Promise((resolve) => runtime.httpServer.listen(0, "127.0.0.1", resolve));
    const url = "http://127.0.0.1:" + runtime.httpServer.address().port;
    const admin = cookieFor("adminuser000001", secret);
    const normal = cookieFor("normaluser00001", secret);
    assert.equal((await fetch(url + "/admin")).status, 403);
    assert.equal((await fetch(url + "/admin", { headers: { cookie: normal } })).status, 403);
    assert.equal((await fetch(url + "/admin", { headers: { cookie: admin } })).status, 200);
    assert.equal((await fetch(url + "/api/admin/content", { headers: { cookie: normal } })).status, 403);
    const status = await (await fetch(url + "/api/admin/status", { headers: { cookie: normal } })).json();
    assert.equal(status.admin, false);
    const saved = await fetch(url + "/api/admin/content", {
      method: "PUT",
      headers: { "content-type": "application/json", cookie: admin },
      body: JSON.stringify({ section: "fly", items: { "multi-simple": { name: "輕鬆版" } } }),
    });
    assert.equal(saved.status, 200);
    const pub = await (await fetch(url + "/api/official-content")).json();
    assert.equal(pub.content.fly["multi-simple"].name, "輕鬆版");
    const denied = await fetch(url + "/api/admin/content", {
      method: "PUT",
      headers: { "content-type": "application/json", cookie: normal },
      body: JSON.stringify({ section: "fly", items: { "multi-simple": null } }),
    });
    assert.equal(denied.status, 403);
    await fetch(url + "/api/admin/content", {
      method: "PUT",
      headers: { "content-type": "application/json", cookie: admin },
      body: JSON.stringify({ section: "fly", items: { "multi-simple": null } }),
    });
    const after = await (await fetch(url + "/api/official-content")).json();
    assert.equal(after.content.fly["multi-simple"], undefined);
  } finally {
    await runtime.close();
  }
});
