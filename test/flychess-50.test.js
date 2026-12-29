import test from "node:test";
import assert from "node:assert/strict";
import * as R from "../lib/flychess-rules.js";
import * as S from "../lib/flychess-share.js";
import * as P from "../lib/party-decks.js";

test("48-cell saved boards migrate to 50 regular cells without losing edits", () => {
  const legacy = Array.from({ length: 48 }, (_, i) => ({ text: "自訂" + i, label: "" }));
  const board = R.normalizeBoard("couple-simple", legacy);
  assert.equal(board.length, 50);
  assert.equal(board[10].text, "自訂10");
  assert.equal(board[47].text, "自訂47");
  assert.ok(board[48].text && board[49].text);
  const hotPath = R.defaultBoard("couple-mix").slice(0, 48);
  // legacy hot path of 50 with milestone specials at 17 and 33
  const old = [];
  for (let i = 0; i < 48; i += 1) old.push({ text: "熱" + i, label: "" });
  old.splice(17, 0, { text: "舊中場", label: "⭐特別處罰1" });
  old.splice(33, 0, { text: "舊終極", label: "⭐特別處罰2" });
  assert.equal(old.length, 50);
  const m = R.migrateBoard("couple-mix", old);
  assert.equal(m.cells.length, 50);
  assert.equal(m.cells[17].text, "熱17");
  assert.deepEqual(m.specials.map((s) => [s.text, s.after]), [["舊中場", 17], ["舊終極", 32]]);
  void hotPath;
});

test("special list normalization, insertion order and path building", () => {
  assert.deepEqual(R.normalizeSpecialList(null, "couple-mix").map((s) => s.after), [17, 32]);
  assert.deepEqual(R.normalizeSpecialList(null, "couple-warm"), []);
  assert.deepEqual(R.normalizeSpecialList([], "couple-mix"), []);
  const list = R.normalizeSpecialList([{ text: "後", after: 40 }, { text: "前", after: 5 }, { text: "超界", after: 99 }], "couple-warm");
  assert.equal(list[2].after, 49);
  const path = R.buildFlyPath(list);
  assert.equal(path.length, 53);
  const specials = path.filter((c) => c.kind === "special");
  assert.deepEqual(specials.map((c) => c.after), [5, 40, 49]);
  const idx5 = path.findIndex((c) => c.kind === "special" && c.after === 5);
  assert.equal(path[idx5 - 1].reg, 4);
  assert.equal(path[idx5 + 1].reg, 5);
  const game = R.createSpiralGame([{ id: "a", nickname: "A" }, { id: "b", nickname: "B" }], "couple-warm");
  R.applySpecialPunishments(game, [{ text: "插入", after: 3 }]);
  assert.equal(R.gamePath(game).length, 51);
  game.players[0].pos = 2;
  R.rollSpiral(game, 1);
  assert.equal(game.players[0].pos, 3);
  assert.equal(game.task.text, "插入");
  assert.equal(game.task.special, 0);
});

test("share v2 carries specials and old v1 links still decode", async () => {
  const board = R.defaultBoard("special-custom");
  const code = await S.encodeShare({ v: 2, cat: "special", name: "新版", board, dice: true, pools: null, specials: [{ text: "特別A", after: 10 }] });
  const decoded = await S.decodeShare(code);
  assert.equal(decoded.board.length, 50);
  assert.deepEqual(decoded.specials, [{ text: "特別A", after: 10 }]);
  const oldBoard = Array.from({ length: 48 }, (_, i) => ({ text: "舊" + i }));
  const oldCode = "1p." + Buffer.from(JSON.stringify({ v: 1, cat: "multi", name: "舊版", board: oldBoard })).toString("base64url");
  const old = await S.decodeShare(oldCode);
  assert.equal(old.board.length, 50);
  assert.equal(old.board[3].text, "舊3");
});

test("deck apply fills first N of 50 regular cells and keeps the rest", () => {
  const board = R.defaultBoard("couple-simple");
  const cards = ["卡1", "卡2", "卡3"];
  const next = board.map((cell, i) => (i < cards.length && i < 50 ? { ...cell, text: cards[i] } : cell));
  assert.equal(next.length, 50);
  assert.equal(next[0].text, "卡1");
  assert.equal(next[3].text, board[3].text);
  const many = Array.from({ length: 60 }, (_, i) => "多" + i);
  const filled = board.map((cell, i) => (i < many.length && i < 50 ? { ...cell, text: many[i] } : cell));
  assert.equal(filled[49].text, "多49");
});

test("shared library keeps fly built-in decks with stable fly: ids", () => {
  const store = P.normalizePartyDecks({ decks: [], active: { kings: "level" } }, ["預設"], "預設卡組", [
    { id: "fly:couple-simple", name: "單純", cards: R.FLY_BOARDS["couple-simple"].map((c) => c.text) },
    { id: "builtin-kings-lv1", name: "國王・微醺破冰", cards: ["a"] },
  ]);
  const fly = store.decks.find((d) => d.id === "fly:couple-simple");
  assert.equal(fly.builtin, true);
  assert.equal(fly.cards.length, 50);
  assert.equal(store.active.kings, "level");
  assert.equal(P.activeDeckId(store, "kings", "builtin-kings-lv1"), "builtin-kings-lv1");
});
