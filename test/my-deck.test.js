import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import vm from "node:vm";
import { createServerApp } from "../server.js";
import { validateLists, validTarget } from "../lib/user-decks.js";
import { defaultCustomDeck } from "../lib/deck.js";
import { factoryDefaults } from "../lib/official-content.js";

function cookieFor(id, secret) {
  const exp = Date.now() + 86400000;
  const payload = id + "." + exp;
  return "kg_session=" + payload + "." + crypto.createHmac("sha256", secret).update(payload).digest("base64url");
}

test("personal deck validation limits and keys", () => {
  assert.deepEqual(validateLists("kings", { cards: ["  a  ", "", "b"] }), { cards: ["a", "b"] });
  assert.throws(() => validateLists("kings", { cards: Array.from({ length: 501 }, (_, i) => "x" + i) }));
  assert.equal(validateLists("kings", { cards: Array.from({ length: 500 }, (_, i) => "x" + i) }).cards.length, 500);
  assert.throws(() => validateLists("kings", { cards: ["字".repeat(201)] }));
  assert.throws(() => validateLists("kings", { cards: ["<b>"] }));
  assert.throws(() => validateLists("kings", { cards: [] }));
  assert.deepEqual(validateLists("truth", { truths: [], dares: [] }, { allowEmpty: true }), { truths: [], dares: [] });
  assert.equal(validTarget("kings", "lv7"), true);
  assert.equal(validTarget("kings", "kv-abc123"), true);
  assert.equal(validTarget("kings", "tv-abc123"), false);
  assert.equal(validTarget("truth", "lv8"), false);
  assert.equal(validTarget("fly", "lv1"), false);
});

test("personal deck API: auth, per-account isolation, save, restore defaults", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "kg-mydeck-"));
  const secret = "test-secret";
  fs.writeFileSync(path.join(dataDir, "users.json"), JSON.stringify({ users: [
    { id: "normaluser00001", username: "normal", nickname: "玩家" },
    { id: "normaluser00002", username: "other", nickname: "另一位" },
  ] }));
  const runtime = createServerApp({ dataDir, sessionSecret: secret });
  try {
    await new Promise((resolve) => runtime.httpServer.listen(0, "127.0.0.1", resolve));
    const url = "http://127.0.0.1:" + runtime.httpServer.address().port;
    const me = cookieFor("normaluser00001", secret);
    const other = cookieFor("normaluser00002", secret);
    const call = (method, p, cookie, body, extra = {}) => fetch(url + p, {
      method,
      headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}), ...extra },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

    assert.equal((await call("GET", "/api/my-decks/kings", "")).status, 401);
    assert.equal((await call("PUT", "/api/my-decks/kings/lv1", "", { lists: { cards: ["x"] } })).status, 401);
    assert.equal((await call("PUT", "/api/my-decks/kings/lv1", me, { lists: { cards: ["x"] } }, { origin: "https://evil.example", "sec-fetch-site": "cross-site" })).status, 403);
    assert.equal((await call("PUT", "/api/my-decks/kings/lv9", me, { lists: { cards: ["x"] } })).status, 400);
    assert.equal((await call("PUT", "/api/my-decks/kings/lv1", me, { lists: { cards: ["字".repeat(201)] } })).status, 400);

    const saved = await call("PUT", "/api/my-decks/kings/lv2", me, { lists: { cards: [" 我的題目一 ", "", "我的題目二"] } });
    assert.equal(saved.status, 200);
    assert.deepEqual((await saved.json()).lists, { cards: ["我的題目一", "我的題目二"] });
    const mine = await (await call("GET", "/api/my-decks/kings", me)).json();
    assert.deepEqual(mine.levels.lv2.lists, { cards: ["我的題目一", "我的題目二"] });
    const theirs = await (await call("GET", "/api/my-decks/kings", other)).json();
    assert.equal(theirs.levels.lv2, undefined);
    const one = await (await call("GET", "/api/my-decks/kings/lv2", me)).json();
    assert.deepEqual(one.lists.cards, ["我的題目一", "我的題目二"]);

    // Official content is untouched by personal saves.
    const official = await (await fetch(url + "/api/official-content")).json();
    assert.equal(official.content.kings.lv2, undefined);

    // Lv1-5 restore removes the override.
    assert.equal((await call("POST", "/api/my-decks/kings/lv2/restore", me, {})).status, 200);
    assert.equal((await (await call("GET", "/api/my-decks/kings/lv2", me)).json()).lists, null);

    // Lv6 restore stores the built-in shipped default.
    await call("PUT", "/api/my-decks/kings/lv6", me, { lists: { cards: ["改過的"] } });
    const r6 = await (await call("POST", "/api/my-decks/kings/lv6/restore", me, {})).json();
    assert.equal(r6.restored, "builtin");
    assert.deepEqual(r6.lists.cards, defaultCustomDeck().levels.find((l) => l.id === "lv6").entries.map((e) => e.template));

    // Custom version restores creation content, or clears when none was recorded.
    await call("POST", "/api/my-decks/kings/kv-abc123/origin", me, { lists: { cards: ["建立時"] } });
    await call("POST", "/api/my-decks/kings/kv-abc123/origin", me, { lists: { cards: ["後來"] } });
    await call("PUT", "/api/my-decks/kings/kv-abc123", me, { lists: { cards: ["修改後"] } });
    const rc = await (await call("POST", "/api/my-decks/kings/kv-abc123/restore", me, {})).json();
    assert.equal(rc.restored, "origin");
    assert.deepEqual(rc.lists.cards, ["建立時"]);
    await call("PUT", "/api/my-decks/kings/kv-none999/origin", me, { lists: { cards: [] } });
    await call("PUT", "/api/my-decks/kings/kv-none999", me, { lists: { cards: ["有內容"] } });
    // origin recorded as empty still counts as a record; a version with no record clears.
    const rn = await (await call("POST", "/api/my-decks/kings/kv-none000/restore", me, {})).json();
    assert.equal(rn.restored, "cleared");
    assert.deepEqual(rn.lists.cards, []);

    // Truth lists.
    await call("PUT", "/api/my-decks/truth/lv3", me, { lists: { truths: ["真心"], dares: ["冒險"] } });
    assert.deepEqual((await (await call("GET", "/api/my-decks/truth/lv3", me)).json()).lists, { truths: ["真心"], dares: ["冒險"] });

    // Rate limit.
    let limited = false;
    for (let i = 0; i < 45; i++) {
      const res = await call("PUT", "/api/my-decks/kings/lv4", me, { lists: { cards: ["第" + i] } });
      if (res.status === 429) { limited = true; break; }
    }
    assert.equal(limited, true);
    assert.ok(factoryDefaults().kings.lv1.cards.length > 0);
  } finally {
    await runtime.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test("override logic: personal copy wins, otherwise official or local content", async () => {
  const source = fs.readFileSync(new URL("../public/js/my-deck.js", import.meta.url), "utf8");
  const deck = await import("../lib/deck.js");
  const window = {
    App: { user: () => ({ id: "u" }) },
    DeckCore: { ...deck, slotsOf: deck.slotsOf },
  };
  const document = { addEventListener() {} };
  const fetch = async (url) => ({
    ok: true,
    json: async () => url.endsWith("/kings")
      ? { ok: true, levels: { lv1: { lists: { cards: ["我的 Lv1"] }, hasOrigin: false }, lv3: { lists: { cards: [] }, hasOrigin: false } } }
      : { ok: true, levels: { lv2: { lists: { truths: ["我的真心話"], dares: [] }, hasOrigin: false } } },
  });
  vm.runInNewContext(source, { window, document, fetch, App: window.App, DeckCore: window.DeckCore });
  await window.MyDeck.load("kings");
  await window.MyDeck.load("truth");
  assert.deepEqual(window.MyDeck.kingsPool("lv1").map((c) => c.template), ["我的 Lv1"]);
  assert.deepEqual(window.MyDeck.kingsPool("lv3").map((c) => c.template), []);
  assert.equal(window.MyDeck.kingsPool("lv2"), null);
  assert.deepEqual(window.MyDeck.truthPool("lv2", "truth").map((c) => c.text), ["我的真心話"]);
  assert.deepEqual(window.MyDeck.truthPool("lv2", "dare").map((c) => c.text), []);
  assert.equal(window.MyDeck.truthPool("lv4", "truth"), null);

  const commands = fs.readFileSync(new URL("../public/js/commands.js", import.meta.url), "utf8");
  assert.match(commands, /MyDeck\.kingsPool\(levelId\)/);
  const tod = fs.readFileSync(new URL("../lib/tod.js", import.meta.url), "utf8");
  assert.match(tod, /personalPool\(room, kind, overrides\)/);
});
