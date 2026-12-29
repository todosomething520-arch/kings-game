import test from "node:test";
import assert from "node:assert/strict";
import * as R from "../lib/flychess-rules.js";
import { createFlyStore } from "../lib/flychess.js";

test("lobby categories: 情趣 and 特殊 remain, old modes still resolve", () => {
  assert.equal(R.FLY_CATEGORIES.find((c) => c.id === "multi").name, "情趣");
  assert.equal(R.modeById("couple-simple").id, "couple-simple");
  assert.equal(R.modeById("trio-mix").id, "trio-mix");
  assert.deepEqual(R.specialVersionList(null).map((v) => v.name), ["KTV版", "私密派對版", "女M版", "SM版", "雙飛", "3P版"]);
  for (const [id, base] of [["special-ktv", "ktv"], ["special-private", "private"], ["special-sub", "sub"], ["special-sm", "sm"], ["special-double", "double"], ["special-trio", "trio"]]) {
    assert.equal(R.modeById(id).baseMode, base);
    assert.deepEqual(R.defaultBoard(id), R.defaultBoard(base));
    assert.equal(R.modeById(id).min, 2);
    assert.equal(R.modeById(id).max, 10);
  }
  assert.equal(R.specialKind("special-ktv", 34), "task");
  assert.equal(R.specialKind("special-sm", 15), "forward");
});

test("custom versions: add, rename, delete; built-ins stay fixed; legacy storage loads", () => {
  const legacy = { renames: { "special-sm": "改過" }, hidden: ["special-ktv"], custom: [{ id: "special-v-aaa", name: "朋友局" }] };
  let cfg = R.normalizeSpecialVersions(legacy);
  assert.deepEqual(R.specialVersionList(cfg).map((v) => v.name), ["KTV版", "私密派對版", "女M版", "SM版", "雙飛", "3P版", "朋友局"]);
  cfg = R.addSpecialVersion(cfg, "週末版", "special-v-bbb");
  cfg = R.addSpecialVersion(cfg, "情趣新版", "multi-v-ccc");
  assert.equal(R.multiVersionList(cfg)[0].name, "情趣新版");
  assert.equal(R.specialVersionList(cfg).length, 8);
  cfg = R.renameSpecialVersion(cfg, "special-v-aaa", "好友局");
  cfg = R.renameSpecialVersion(cfg, "multi-v-ccc", "情侶局");
  cfg = R.renameSpecialVersion(cfg, "special-sm", "不行");
  cfg = R.removeSpecialVersion(cfg, "special-v-bbb");
  cfg = R.removeSpecialVersion(cfg, "special-ktv");
  assert.deepEqual(R.specialVersionList(cfg).map((v) => v.name), ["KTV版", "私密派對版", "女M版", "SM版", "雙飛", "3P版", "好友局"]);
  assert.deepEqual(R.multiVersionList(cfg).map((v) => v.name), ["情侶局"]);
  const round = R.normalizeSpecialVersions(JSON.parse(JSON.stringify(cfg)));
  assert.deepEqual(round, cfg);
  R.setSpecialVersions(round);
  assert.equal(R.modeById("multi-v-ccc").name, "情趣・情侶局");
  assert.equal(R.modeById("multi-v-ccc").category, "multi");
  assert.equal(R.modeById("special-v-aaa").name, "特殊・好友局");
  assert.equal(R.defaultBoard("multi-v-ccc").length, 50);
  R.setSpecialVersions(null);
  assert.equal(R.modeById("multi-v-deleted").id, "multi-v-deleted");
  assert.deepEqual(R.normalizeSpecialVersions({ custom: [{ id: "<bad>", name: "x" }, { id: "multi-v-ccc", name: "錯類別" }] }).custom, []);
});

test("dice toggle defaults and persistence normalization", () => {
  assert.equal(R.defaultDiceToggle("multi-mix"), true);
  assert.equal(R.defaultDiceToggle("special-mix"), true);
  for (const m of ["special-sm", "multi-simple", "multi-custom", "multi-v-ccc", "ktv"]) assert.equal(R.defaultDiceToggle(m), false);
  const saved = R.normalizeDiceToggles({ "special-sm": true, "multi-mix": false, bad: "yes", "<x>": true });
  assert.deepEqual(saved, { "special-sm": true, "multi-mix": false });
  assert.equal(R.diceToggleFor("special-sm", saved), true);
  assert.equal(R.diceToggleFor("multi-mix", saved), false);
  assert.equal(R.diceToggleFor("multi-warm", saved), false);
});

test("dice on uses choice flow tiers proportional to 48-cell board", () => {
  const players = [{ id: "a", nickname: "A" }, { id: "b", nickname: "B" }];
  const game = R.createSpiralGame(players, "special-sm", null);
  assert.equal(game.diceOn, false);
  assert.equal(R.diceActive(game), false);
  game.diceOn = true;
  assert.equal(R.diceActive(game), true);
  const tiers = [0, 16, 17, 32, 33, 49].map((i) => R.diceTierForCell(game, i));
  assert.deepEqual(tiers, [0, 0, 1, 1, 2, 2]);
  game.status = "roll";
  game.players[0].pos = 0;
  R.rollSpiral(game, 1);
  assert.equal(game.task.punishMode ?? null, null);
  assert.throws(() => R.rollHotDice(game, "all"), /天意或機率/);
  R.rollHotDice(game, "mode", null, { punishMode: "chance" });
  const res = R.rollHotDice(game, "all");
  assert.equal(res.tier, 0);
  game.players[0].pos = 40;
  game.task.cell = 40;
  game.task.punishMode = "destiny";
  game.task.hotResult = null;
  assert.equal(R.rollHotDice(game, "all").tier, 2);
  const hot = R.createSpiralGame(players, "multi-mix", null);
  assert.equal(hot.diceOn, true);
  assert.equal(hot.board.length, 50);
  hot.diceOn = false;
  assert.equal(R.diceActive(hot), false);
  assert.throws(() => R.rollHotDice(hot, "all"), /沒有開啟四骰/);
});

test("online rooms sync dice toggles and per-category versions", () => {
  const store = createFlyStore();
  const { session, room } = store.create({ nickname: "主持" });
  store.setSpecialVersions(room.code, session.playerId, { versions: { custom: [{ id: "special-v-aaa", name: "朋友局" }], multi: { custom: [{ id: "multi-v-ccc", name: "情侶局" }] } } });
  store.setMode(room.code, session.playerId, "multi-v-ccc");
  assert.equal(room.mode, "multi-v-ccc");
  assert.equal(store.view(room, session.playerId).modeName, "情趣・情侶局");
  store.setMode(room.code, session.playerId, "special-sm");
  store.setDiceToggle(room.code, session.playerId, { mode: "special-sm", on: true });
  store.join({ code: room.code, nickname: "客人" });
  store.start(room.code, session.playerId);
  assert.equal(room.game.diceOn, true);
  store.setDiceToggle(room.code, session.playerId, { mode: "special-sm", on: false });
  assert.equal(room.game.diceOn, false);
  assert.deepEqual(store.view(room, session.playerId).specialVersions.multi.custom.map((v) => v.name), ["情侶局"]);
  const guest = [...room.players.values()].find((p) => p.id !== session.playerId);
  assert.throws(() => store.setDiceToggle(room.code, guest.id, { mode: "special-sm", on: true }), /主持人/);
});
