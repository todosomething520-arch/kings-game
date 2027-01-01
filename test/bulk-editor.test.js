import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import vm from "node:vm";
import { createServerApp } from "../server.js";
import { factoryDefaults } from "../lib/official-content.js";
import * as deck from "../lib/deck.js";
import * as tod from "../lib/tod-deck.js";
import * as versions from "../lib/deck-versions.js";

const bulkModule = { exports: {} };
new Function("module", fs.readFileSync(new URL("../public/js/bulk-editor.js", import.meta.url), "utf8"))(bulkModule);
const { parse } = bulkModule.exports;
const fieldsFor = (game) => game === "kings"
  ? [{ key: "cards", label: "懲罰內容" }]
  : [{ key: "truths", label: "真心話" }, { key: "dares", label: "大冒險" }];

function cookieFor(id, secret) {
  const exp = Date.now() + 86400000;
  const payload = id + "." + exp;
  return "kg_session=" + payload + "." + crypto.createHmac("sha256", secret).update(payload).digest("base64url");
}
test("admin bulk save publishes one official level to everyone", async () => {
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
    const put = (body, cookie = admin, extra = {}) => fetch(url + "/api/admin/content/bulk", {
      method: "PUT",
      headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}), ...extra },
      body: JSON.stringify(body),
    });
    memory.doc = { v: 1, fly: {}, bald: {}, kings: { lv1: { name: "新名稱", cards: ["原本題目"] }, lv2: { cards: ["第二級"] } }, truth: {} };
    const input = parse("  新題目一  \r\n\r\n新題目二\n新題目一", { maxCount: 120, maxLength: 80 });
    assert.deepEqual(input.items, ["新題目一", "新題目二", "新題目一"]);
    assert.deepEqual(input.duplicates, ["新題目一"]);
    assert.deepEqual(input.errors, []);

    const body = { section: "kings", id: "lv1", lists: { cards: ["  新題目一 ", "", "新題目二"] }, previous: { cards: ["原本題目"] } };
    assert.equal((await put(body, normal)).status, 403);
    assert.equal((await put(body, "")).status, 403);
    assert.equal((await put(body, admin, { origin: "https://example.com", "sec-fetch-site": "cross-site" })).status, 403);
    const res = await put(body);
    assert.equal(res.status, 200);
    const pub = await (await fetch(url + "/api/official-content")).json();
    assert.deepEqual(pub.content.kings.lv1, { name: "新名稱", cards: ["新題目一", "新題目二"] });
    assert.deepEqual(pub.content.kings.lv2, { cards: ["第二級"] });

    assert.equal((await put(body)).status, 409);
    for (const cards of [[], [" ", ""], ["<b>"], ["字".repeat(81)], Array.from({ length: 121 }, (_, i) => "題目" + i), [123]]) {
      assert.equal((await put({ section: "kings", id: "lv1", lists: { cards } })).status, 400);
    }
    assert.equal((await put({ section: "kings", id: "lv6", lists: { cards: ["題目"] } })).status, 400);
    assert.deepEqual(memory.doc.kings.lv1.cards, ["新題目一", "新題目二"]);

    const truth = factoryDefaults().truth.lv3;
    assert.equal((await put({ section: "truth", id: "lv3", lists: { truths: ["真相"], dares: ["行動"] }, previous: { truths: truth.truths, dares: truth.dares } })).status, 200);
    assert.deepEqual(memory.doc.truth.lv3, { truths: ["真相"], dares: ["行動"] });
  } finally {
    await runtime.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test("custom bulk save keeps existing localStorage keys and formats", async () => {
  const map = new Map([["unrelated", "keep"]]);
  const localStorage = {
    getItem: (k) => map.has(k) ? map.get(k) : null,
    setItem: (k, v) => map.set(k, String(v)),
  };
  let dialog;
  const events = [];
  const window = {
    scrollY: 0, scrollTo() {},
    DeckCore: deck, TodDeck: tod, DeckVersionsCore: versions,
    BulkEditor: { fieldsFor, open(options) { dialog = options; } },
    Online: { emit(name, payload) { events.push({ name, payload }); return Promise.resolve(); } },
  };
  const context = { ...window, window, localStorage, document: { addEventListener() {} }, location: {} };
  vm.runInNewContext(fs.readFileSync(new URL("../public/js/deck-versions.js", import.meta.url), "utf8"), context);
  const DV = window.DeckVersions;
  const extra = DV.addVersion("kings", "聚會");
  const lv7 = JSON.stringify(DV.find("kings", "lv7").entries);

  async function save(game, id, lists) {
    DV.openBulk(game, id);
    await dialog.onSave(lists);
    dialog.onSaved("saved");
  }
  await save("kings", "lv6", { cards: parse(" 第一題 \n\n第二題").items });
  let legacy = JSON.parse(map.get("kings-game-custom-deck"));
  assert.deepEqual(Object.keys(legacy), ["levels"]);
  assert.deepEqual(legacy.levels.find(l => l.id === "lv6").entries.map(e => e.template), ["第一題", "第二題"]);
  assert.deepEqual(Object.keys(legacy.levels[0].entries[0]).sort(), ["id", "template"]);
  assert.equal(JSON.stringify(DV.find("kings", "lv7").entries), lv7);

  await save("kings", extra.id, { cards: ["新增版本題目"] });
  const store = JSON.parse(map.get("kings-game-versions-v1"));
  assert.deepEqual(Object.keys(store), ["v", "removed", "versions"]);
  assert.equal(store.v, 1);
  assert.equal(store.versions[0].entries[0].template, "新增版本題目");

  await save("truth", "lv7", { truths: ["真心話"], dares: ["大冒險"] });
  const truth = JSON.parse(map.get("tod-custom-deck"));
  assert.equal(truth.levels.find(l => l.id === "lv7").truths[0].text, "真心話");
  assert.equal(truth.levels.find(l => l.id === "lv7").dares[0].text, "大冒險");
  assert.deepEqual([...map.keys()].sort(), ["kings-game-custom-deck", "kings-game-versions-v1", "tod-custom-deck", "unrelated"]);
  assert.equal(map.get("unrelated"), "keep");

  DV.setRoom("kings", { isHost: false });
  dialog = null;
  DV.openBulk("kings", "lv6");
  assert.equal(dialog, null);
});
