import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import worker from "../worker/worker.js";
import { createUserDeckStore, validateLists } from "../lib/user-decks.js";

test("Worker stores drafts separately and preserves existing applied decks", async () => {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("CREATE TABLE user_decks (user_id TEXT NOT NULL, game TEXT NOT NULL, level_id TEXT NOT NULL, json TEXT, origin_json TEXT, updated_at TEXT NOT NULL, PRIMARY KEY (user_id, game, level_id))");
  sqlite.prepare("INSERT INTO user_decks VALUES (?, ?, ?, ?, ?, ?)").run("u1", "kings", "lv1", JSON.stringify({ cards: ["舊題目"] }), JSON.stringify({ cards: ["原始"] }), "2026-12-01");
  class Statement {
    constructor(sql, args = []) { this.sql = sql; this.args = args; }
    bind(...args) { return new Statement(this.sql, args); }
    async first() { return sqlite.prepare(this.sql).get(...this.args) || null; }
    async all() { return { results: sqlite.prepare(this.sql).all(...this.args) }; }
    async run() { const r = sqlite.prepare(this.sql).run(...this.args); return { meta: { changes: Number(r.changes) } }; }
  }
  const DB = {
    prepare: sql => new Statement(sql),
    async batch(statements) {
      sqlite.exec("BEGIN");
      try { const out = []; for (const s of statements) out.push(await s.run()); sqlite.exec("COMMIT"); return out; }
      catch (e) { sqlite.exec("ROLLBACK"); throw e; }
    },
  };
  const env = { DB, STORE_SECRET: "test-secret" };
  const fetchImpl = (url, init) => worker.fetch(new Request(url, init), env);
  const store = createUserDeckStore({ baseUrl: "https://store.example", secret: "test-secret", fetchImpl });
  try {
    await store.putDraft("u1", "kings", "lv1", { action: "set", lists: { cards: ["草稿"] } });
    await store.putDraft("u1", "kings", "lv2", { action: "set", lists: { cards: ["新草稿"] } });
    const fresh = createUserDeckStore({ baseUrl: "https://store.example", secret: "test-secret", fetchImpl });
    const list = await fresh.list("u1", "kings");
    assert.deepEqual(list.lv1.lists, { cards: ["舊題目"] });
    assert.equal(list.lv1.hasOrigin, true);
    assert.deepEqual(list.lv1.draft.lists, { cards: ["草稿"] });
    assert.equal(list.lv2.lists, null);
    assert.deepEqual(list.lv2.draft.lists.cards, ["新草稿"]);
    assert.deepEqual(await fresh.overrides("u1", "kings"), { lv1: { cards: ["舊題目"] } });
    assert.deepEqual(await fresh.list("u2", "kings"), {});

    await store.put("u1", "kings", "lv1", { cards: ["已送出"] });
    let after = await store.list("u1", "kings");
    assert.deepEqual(after.lv1.lists, { cards: ["已送出"] });
    assert.equal(after.lv1.draft, undefined);
    assert.equal(after.lv1.hasOrigin, true);

    await store.putDraft("u1", "kings", "lv1", { action: "remove", lists: null, restore: "official" });
    assert.deepEqual((await store.overrides("u1", "kings")).lv1, { cards: ["已送出"] });
    await store.remove("u1", "kings", "lv1");
    await store.putDraft("u1", "kings", "lv2", null);
    after = await store.list("u1", "kings");
    assert.equal(after.lv1.lists, null);
    assert.equal(after.lv1.draft, undefined);
    assert.equal(after.lv2?.draft, undefined);

    const incomplete = { cards: ["一"], tiers: { cards: [["一"], [], [], []] } };
    assert.throws(() => validateLists("kings", incomplete), /每個恥度等級/);
    assert.deepEqual(validateLists("kings", incomplete, { allowEmpty: true, draft: true }).tiers, incomplete.tiers);
  } finally { sqlite.close(); }
});
