import test from "node:test";
import assert from "node:assert/strict";
import "../public/js/balddice-rules.js";
import * as Fly from "../lib/flychess-rules.js";
const B = globalThis.BaldRules;

test("bald versions: builtins, custom versions, backward compatible", () => {
  const names = B.BALD_BUILTIN_VERSIONS.map((v) => v.name);
  assert.deepEqual(names, ["單純", "熱情", "火辣版", "KTV版", "私密派對版", "女M版", "SM版", "雙飛", "3P版", "熱門", "自訂"]);
  assert.equal(B.BALD_BUILTIN_VERSIONS[0].id, "fly:couple-simple");
  const old = B.normalizeQingqu({ count: 3, deck: B.DEFAULT_QINGQU_CARDS });
  assert.equal(old.activeVersion, "custom");
  assert.deepEqual(old.versions, []);
  const s = B.normalizeQingqu({ versions: [{ id: "bv-x1", name: "朋友局", cards: ["前進 2 格", "親一下"] }], activeVersion: "bv-x1" });
  assert.equal(s.activeVersion, "bv-x1");
  assert.equal(B.baldVersionList(s).length, 12);
  assert.equal(B.normalizeQingqu({ activeVersion: "nope" }).activeVersion, "custom");
  assert.deepEqual(B.drawableCards(["前進 2 格", "後退2格", "重搖一次", "親一下"]), ["親一下"]);
  const board = Fly.defaultBoard("couple-simple");
  assert.equal(board.length, 50);
});

test("duration tier by round and dice toggle defaults", () => {
  assert.deepEqual([1, 3, 4, 6, 7, 12].map((n) => B.baldDurationTier(n)), [0, 0, 1, 1, 2, 2]);
  const s = B.normalizeQingqu({});
  const custom = { id: "bv-x1", name: "朋友局", cards: ["親一下"] };
  const saved = B.normalizeQingqu({ versions: [custom], diceToggles: {} });
  for (const v of B.baldVersionList(saved)) assert.equal(B.baldDiceOn(saved, v.id), true, v.name);
  for (const v of B.baldVersionList(s)) assert.equal(B.baldDiceOn(s, v.id), true, v.name);
  assert.equal(B.baldDiceOn(B.normalizeQingqu({ diceToggles: { "fly:ktv": true } }), "fly:ktv"), true);
  const off = B.normalizeQingqu({ versions: [custom], diceToggles: { custom: false, "bv-x1": false } });
  assert.equal(B.baldDiceOn(off, "custom"), false);
  assert.equal(B.baldDiceOn(off, "bv-x1"), false);
  assert.equal(B.baldDiceOn(off, "fly:ktv"), true);
});

test("天意/機率 choice locks and duration rolls from tier pool", () => {
  const pools = Fly.defaultHotPools();
  const game = B.createQingquGame({ count: 3 });
  game.diceOn = true;
  game.round = 4;
  game.current = { playerIndex: 0, card: null, target: null, done: null };
  assert.equal(B.chooseQingquMode(game, "chance"), "chance");
  assert.equal(B.chooseQingquMode(game, "destiny"), "chance");
  const sentence = B.rollQingquChance(game, pools, () => 0);
  assert.ok(sentence.includes("執行「"));
  assert.equal(game.current.tier, 1);
  assert.ok(pools[1].durations.includes(game.current.duration));
  assert.ok(game.current.target);

  const g2 = B.createQingquGame({ count: 3 });
  g2.current = { playerIndex: 1, card: "親一下", target: null, done: null };
  g2.round = 7;
  B.rollQingquTarget(g2);
  B.rollQingquDuration(g2, pools, () => 0);
  assert.equal(g2.current.tier, 2);
  assert.equal(g2.current.duration, pools[2].durations[0]);
  assert.ok(g2.current.target.label);
});
