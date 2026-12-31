import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import * as R from "../lib/flychess-rules.js";
import { adminConfig, isAdminAccount } from "../lib/admin.js";
import { sanitizeOfficial } from "../lib/official-content.js";

const ctx = vm.createContext({});
vm.runInContext(fs.readFileSync(new URL("../public/js/admin-local.js", import.meta.url), "utf8"), ctx);
const L = ctx.AdminLocal;

function store(data) {
  const map = new Map(Object.entries(data).map(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)]));
  return {
    map,
    getItem(key) { return map.has(key) ? map.get(key) : null; },
    setItem() { throw new Error("must not write localStorage"); },
    removeItem() { throw new Error("must not delete localStorage"); },
    clear() { throw new Error("must not clear localStorage"); },
  };
}
const plain = (v) => JSON.parse(JSON.stringify(v));

test("ADMIN_IDENTITIES adds ob:user_admin without removing the default admin", () => {
  const cfg = adminConfig({ ADMIN_IDENTITIES: "ob:user_admin" });
  assert.equal(isAdminAccount({ id: "1", identities: [{ provider: "ob", subject: "user_admin" }] }, cfg), true);
  assert.equal(isAdminAccount({ id: "2", identities: [{ provider: "ob", subject: "c5435d14-c104-4de1-bb44-92a6a3203a53" }] }, cfg), true);
  assert.equal(isAdminAccount({ id: "3", identities: [{ provider: "line", subject: "user_admin" }] }, cfg), false);
  assert.equal(isAdminAccount({ id: "4", identities: [{ provider: "ob", subject: "user_admin" }] }, adminConfig({})), false);
});

test("importing phone settings fills flychess drafts without writing storage", () => {
  const board = R.defaultBoard("multi-simple");
  board[0] = { text: "手機自訂第一格", label: "", back: 0, forward: 0, reroll: false };
  board[1] = R.makeCellEffect("forward", 3, "");
  const pools = [0, 1, 2].map((i) => ({ actions: ["動作" + i], parts: ["部位" + i], durations: ["10秒"] }));
  const s = store({
    "flychess-boards-v2": { "multi-simple": board },
    "flychess-specials-v2": { "multi-simple": [] },
    "flychess-dice-toggle-v1": { "multi-simple": true },
    "flychess-hot-dice-v1": { multi: pools },
  });
  const before = [...s.map];
  const draft = { name: "官方名稱", cells: [], specials: [{ text: "舊", after: 1 }], dice: false, pools: [], suggestions: [] };
  const res = L.applyLocal(s, R, "fly", "multi-simple", draft, {});
  assert.equal(res.imported, true);
  assert.equal(draft.name, "官方名稱");
  assert.equal(draft.cells.length, 50);
  assert.equal(draft.cells[0].text, "手機自訂第一格");
  assert.equal(draft.cells[0].kind, "task");
  assert.equal(draft.cells[1].kind, "forward");
  assert.equal(draft.cells[1].steps, 3);
  assert.deepEqual(plain(draft.specials), []);
  assert.equal(draft.dice, true);
  assert.deepEqual(plain(draft.pools), pools);
  assert.deepEqual(plain(draft.suggestions), pools);
  assert.deepEqual([...s.map], before);
  const saved = sanitizeOfficial({ fly: { "multi-simple": { board: draft.cells.map((c) => R.makeCellEffect(c.kind, c.steps, c.text, c.label)), dice: draft.dice, pools: draft.pools } } });
  assert.equal(saved.fly["multi-simple"].board[0].text, "手機自訂第一格");
});

test("partial phone settings keep other draft fields; legacy special bases are read", () => {
  const board = R.defaultBoard("special-ktv");
  board[0] = R.makeCellEffect("task", 0, "舊版KTV內容", "");
  const s = store({ "flychess-boards-v2": { ktv: board } });
  const draft = { cells: [], specials: [], dice: true, pools: ["keep"], suggestions: ["keep"] };
  assert.equal(L.applyLocal(s, R, "fly", "special-ktv", draft, {}).imported, true);
  assert.equal(draft.cells[0].text, "舊版KTV內容");
  assert.equal(draft.dice, true);
  assert.deepEqual(draft.pools, ["keep"]);
});

test("missing, unrelated, or corrupt phone data leaves the draft unchanged", () => {
  for (const data of [{}, { "flychess-boards-v2": "{bad" }, { "flychess-dice-toggle-v1": { "multi-hot": true } }]) {
    const draft = { cells: [1], dice: false };
    const res = L.applyLocal(store(data), R, "fly", "multi-simple", draft, {});
    assert.equal(res.imported, false);
    assert.equal(res.message, "這支手機沒有改過這個版本");
    assert.deepEqual(draft, { cells: [1], dice: false });
  }
});

test("bald dice import prefers its own cards and falls back to matching flychess or custom deck", () => {
  const own = store({ "balddice-builtin-cards-v1": { "fly:ktv": ["自訂一", "自訂二"] } });
  let d = { name: "KTV版", text: "" };
  assert.equal(L.applyLocal(own, R, "bald", "fly:ktv", d, {}).imported, true);
  assert.equal(d.text, "自訂一\n自訂二");

  const board = R.defaultBoard("special-ktv").map((_, i) => R.makeCellEffect("task", 0, "任務" + (i + 1), ""));
  board[2] = R.makeCellEffect("back", 2, "");
  const derived = store({ "flychess-boards-v2": { "special-ktv": board }, "flychess-specials-v2": { "special-ktv": [{ text: "額外處罰", after: 1 }] } });
  d = { name: "KTV版", text: "" };
  assert.equal(L.applyLocal(derived, R, "bald", "fly:ktv", d, {}).imported, true);
  const lines = d.text.split("\n");
  assert.deepEqual(lines.slice(0, 3), ["任務1", "額外處罰", "任務2"]);
  assert.equal(lines.includes("後退2格"), false);

  const custom = store({
    "party-decks-v1": { decks: [{ id: "deck-abc", cards: ["自訂卡"] }], active: { balddice: "deck-abc" } },
  });
  d = { name: "自訂", text: "" };
  assert.equal(L.applyLocal(custom, R, "bald", "custom", d, {}).imported, true);
  assert.equal(d.text, "自訂卡");

  const legacy = store({ "balddice-qingqu-v1": { decks: [{ id: "deck-old", cards: ["舊卡"] }], activeDeck: "deck-old" } });
  d = { name: "自訂", text: "" };
  assert.equal(L.applyLocal(legacy, R, "bald", "custom", d, {}).imported, true);
  assert.equal(d.text, "舊卡");

  assert.equal(L.applyLocal(store({}), R, "kings", "lv1", { name: "a", text: "b" }, {}).message, L.NONE);
});
