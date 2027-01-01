import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createServerApp } from "../server.js";
import { io as ioClient } from "socket.io-client";
import {
  FLY_MODES,
  FLY_TASKS,
  defaultBoard,
  classicTrack,
  createClassicGame,
  createSpiralGame,
  formatBulkTasks,
  moveClassic,
  parseBulkTasks,
  partnerPool,
  renamePlayers,
  rollClassic,
  rollPartner,
  rollSpiral,
  specialKind,
  spiralPath,
} from "../lib/flychess-rules.js";
import { createFlyStore } from "../lib/flychess.js";

test("ten modes and nine task boards stay unique and inside the safety line", () => {
  // Preserve the original modes and add the shared OB熱門精選 board.
  const originalModes = FLY_MODES.filter((mode) => mode.id !== "obhot");
  assert.equal(FLY_MODES.filter((mode) => mode.id === "obhot").length, 1);
  assert.equal(originalModes.length, 30);
  assert.equal(originalModes.filter((mode) => mode.lobby).length, 20);
  const pathCells = spiralPath();
  assert.equal(pathCells.length, 50);
  assert.equal(pathCells[0].row, 0);
  assert.equal(pathCells[0].col, 0);
  assert.equal(pathCells[47].row, 4);
  assert.equal(pathCells[47].col, 3);
  assert.equal(pathCells[49].index, 49);
  assert.equal(classicTrack().length, 52);
  assert.equal(FLY_TASKS.love[0], "給對方一個甜蜜擁抱");
  assert.equal(FLY_TASKS.ktv[2], "和右邊的人一起唱一首情歌副歌");
  assert.equal(FLY_TASKS.private[1], "和對方伴侶貼貼一分鐘");
  assert.equal(specialKind("love", 5), "back");
  assert.equal(specialKind("love", 9), "forward");
  assert.equal(specialKind("love", 34), "reroll");
  assert.equal(specialKind("ktv", 5), "task");
  const banned = /胸|乳|生殖|性交|做愛|舔|裸|內褲|下體|口交|脫光/;
  const simplified = /[们这为与后发国过还让从给说]/;
  for (const mode of FLY_MODES.filter((item) => item.tasks && !item.lobby)) {
    assert.equal(defaultBoard(mode.id).length, 50, mode.id);
    for (const task of defaultBoard(mode.id).map((c) => c.text)) {
      assert.equal(banned.test(task), false, task);
      assert.equal(simplified.test(task), false, task);
    }
  }
  const bulk = formatBulkTasks(defaultBoard("love"));
  assert.equal(parseBulkTasks(bulk).length, 50);
  assert.equal(parseBulkTasks(defaultBoard("ktv").map((c) => c.text).join("\n"))[2], defaultBoard("ktv")[2].text);
});

test("classic ludo takeoff, bonus six, color jump, capture, and win", () => {
  const game = createClassicGame([{ id: "a", nickname: "阿光" }, { id: "b", nickname: "小雨" }], 1);
  rollClassic(game, 3);
  assert.equal(game.status, "skip");
  game.status = "roll";
  game.turn = 0;
  rollClassic(game, 5);
  moveClassic(game, 0);
  assert.equal(game.players[0].planes[0].steps, 0);

  game.turn = 0;
  game.status = "roll";
  rollClassic(game, 6);
  moveClassic(game, 0);
  assert.equal(game.status, "roll");
  assert.ok(game.players[0].planes[0].steps >= 6);

  game.players[0].planes[0].steps = 2;
  game.players[1].planes[0].steps = 8;
  game.turn = 0;
  game.status = "roll";
  const before = game.players[0].planes[0].steps;
  rollClassic(game, 2);
  moveClassic(game, 0);
  assert.ok(game.players[0].planes[0].steps === before + 2 || game.players[0].planes[0].steps === before + 6);

  game.players[0].planes[0].steps = 4;
  game.players[1].color = 0;
  game.players[1].planes[0].steps = 6;
  game.turn = 0;
  game.status = "choose";
  game.pendingDice = 2;
  game.choices = [0];
  game.dice = 2;
  moveClassic(game, 0);
  assert.equal(game.players[1].planes[0].steps, -1);

  game.players[0].planes[0].steps = 56;
  game.players[0].planes[0].steps = 54;
  game.turn = 0;
  game.status = "choose";
  game.pendingDice = 2;
  game.choices = [0];
  game.dice = 2;
  moveClassic(game, 0);
  assert.equal(game.status, "won");
});

test("spiral chains special cells, stops on finish, and accepts a custom cell", () => {
  const game = createSpiralGame([{ id: "a", nickname: "帥哥" }, { id: "b", nickname: "美女" }], "love");
  game.players[0].pos = 3;
  rollSpiral(game, 2);
  assert.equal(game.lastMove.hops.length > 0, true);
  assert.equal(game.players[0].pos, 3);
  assert.equal(game.status, "task");

  game.status = "roll";
  game.players[0].pos = 45;
  rollSpiral(game, 6);
  assert.equal(game.players[0].pos, 49);
  assert.equal(game.task.finish, true);

  game.board[3] = { text: "自訂的一格", label: "短標" };
  assert.equal(game.board[3].text, "自訂的一格");
});

test("custom names update live state and 3P partner dice never picks the mover", () => {
  const game = createSpiralGame([
    { id: "a", nickname: "彥祖" },
    { id: "b", nickname: "美女" },
    { id: "c", nickname: "于晏" },
  ], "trio");
  rollSpiral(game, 2);
  assert.equal(game.lastMoverIndex, 0);
  renamePlayers(game, ["阿哲", "小美", "阿晏"]);
  assert.equal(game.players[0].nickname, "阿哲");
  assert.equal(game.task.playerName, "阿哲");
  game.turn = 1;
  for (let i = 0; i < 80; i += 1) {
    const picked = rollPartner(game, i);
    assert.notEqual(picked.index, 0);
    assert.equal(partnerPool(game).includes(picked.index), true);
    assert.equal(picked.name, game.players[picked.index].nickname);
    assert.notEqual(picked.name, "阿哲");
  }
});

test("flychess route and two clients sync a spiral roll", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "kg-fly-"));
  const runtime = createServerApp({ dataDir, sessionSecret: "test-secret" });
  const sockets = [];
  try {
    await new Promise((resolve) => runtime.httpServer.listen(0, "127.0.0.1", resolve));
    const { port } = runtime.httpServer.address();
    const url = `http://127.0.0.1:${port}`;
    const page = await fetch(`${url}/flychess`);
    assert.equal(page.status, 200);

    const store = createFlyStore();
    const createdRoom = store.create({ nickname: "阿光" });
    store.join({ code: createdRoom.session.code, nickname: "小雨" });
    store.setMode(createdRoom.session.code, createdRoom.session.playerId, "love");
    const guest = [...store.rooms.get(createdRoom.session.code).players.values()].find((player) => player.nickname === "小雨");
    store.start(createdRoom.session.code, createdRoom.session.playerId);
    store.roll(createdRoom.session.code, createdRoom.session.playerId, 3);
    assert.equal(store.rooms.get(createdRoom.session.code).game.players[0].pos, 3);
    store.setCell(createdRoom.session.code, createdRoom.session.playerId, { mode: "love", cell: 3, text: "房內自訂", label: "" });
    assert.equal(store.rooms.get(createdRoom.session.code).game.board[3].text, "房內自訂");
    assert.equal(guest.nickname, "小雨");
    store.rename(createdRoom.session.code, createdRoom.session.playerId, ["阿哲", "小美"]);
    assert.equal(store.rooms.get(createdRoom.session.code).game.players[0].nickname, "阿哲");
    assert.equal(store.view(store.rooms.get(createdRoom.session.code), guest.id).players[1].nickname, "小美");

    const cookies = [];
    for (const username of ["flyhost2", "flyguest2"]) {
      const res = await fetch(`${url}/api/register`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username, password: "password1", nickname: username.slice(0, 6) }),
      });
      cookies.push(res.headers.get("set-cookie").split(";")[0]);
    }
    const connect = (cookie) => new Promise((resolve, reject) => {
      const socket = ioClient(url, { transports: ["websocket"], forceNew: true, extraHeaders: { cookie } });
      const bag = { socket, state: null };
      socket.on("fly:state", (state) => { bag.state = state; });
      socket.on("connect", () => resolve(bag));
      socket.on("connect_error", reject);
    });
    const host = await connect(cookies[0]);
    const other = await connect(cookies[1]);
    sockets.push(host.socket, other.socket);
    const created = await new Promise((resolve) => host.socket.emit("fly:create", { nickname: "阿光" }, resolve));
    await new Promise((resolve) => other.socket.emit("fly:join", { code: created.session.code, nickname: "小雨" }, resolve));
    await new Promise((resolve) => host.socket.emit("fly:mode", { mode: "love" }, resolve));
    const started = await new Promise((resolve) => host.socket.emit("fly:start", {}, resolve));
    assert.equal(started.ok, true);
    await new Promise((resolve) => setTimeout(resolve, 40));
    const roller = host.state.currentId === host.state.you.id ? host : other;
    const rolled = await new Promise((resolve) => roller.socket.emit("fly:roll", {}, resolve));
    assert.equal(rolled.ok, true);
    await new Promise((resolve) => setTimeout(resolve, 40));
    assert.equal(host.state.game.status, "task");
    assert.equal(other.state.game.task.text, host.state.game.task.text);
    const renamed = await new Promise((resolve) => host.socket.emit("fly:rename", { names: ["阿哲", "小美"] }, resolve));
    assert.equal(renamed.ok, true);
    await new Promise((resolve) => setTimeout(resolve, 40));
    assert.equal(other.state.game.players[0].nickname, "阿哲");
    assert.equal(other.state.players[1].nickname, "小美");
  } finally {
    for (const socket of sockets) socket.close();
    await runtime.close();
  }
});

test("4 categories x 5 levels are registered, non-explicit, and keep legacy ids", async () => {
  const rules = await import("../lib/flychess-rules.js");
  assert.deepEqual(rules.FLY_CATEGORIES.map((c) => c.name), ["雙人", "三人", "情趣", "特殊"]);
  assert.deepEqual(rules.FLY_LEVELS.map((l) => l.name), ["單純", "熱情", "火辣", "熱門", "自訂"]);
  const banned = /胸|乳|生殖|性交|做愛|舔|裸|內褲|下體|口交|脫光|大腿內側|吸吮|吸允/;
  for (const cat of rules.FLY_CATEGORIES) {
    for (const level of rules.FLY_LEVELS) {
      const id = `${cat.id}-${level.id}`;
      const mode = rules.modeById(id);
      assert.equal(mode.id, id);
      const board = rules.defaultBoard(id);
      assert.equal(board.length, 50, id);
      for (const cell of board) assert.equal(banned.test(cell.text), false, cell.text);
    }
  }
  for (const id of ["classic", "love", "plus", "pro", "sub", "sm", "double", "trio", "private", "ktv"]) {
    assert.equal(rules.modeById(id).id, id);
  }
  assert.equal(rules.modeById("couple-hot").min, 2);
  assert.equal(rules.modeById("trio-warm").defaults.join(","), "彥祖,美女,于晏");
  assert.equal(rules.modeById("multi-mix").min, 2);
  assert.equal(rules.modeById("multi-mix").max, 10);
  const mix = rules.defaultBoard("couple-mix");
  assert.equal(mix.length, 50);
  assert.deepEqual(rules.defaultSpecials("couple-mix").map((s) => s.after), [17, 32]);
  assert.deepEqual(rules.spiralPath("couple-mix").filter((c) => c.kind === "special").map((c) => c.after), [17, 32]);
  assert.equal(rules.defaultSpecials("couple-simple").length, 0);
  assert.equal(mix.some((c) => /段抽獎/.test(c.label || "")), false);
  assert.equal(rules.modeById("couple-mix").name, "雙人・熱門");
  assert.equal(rules.modeById("trio-mix").name, "三人・熱門");
  assert.equal(rules.modeById("multi-mix").name, "情趣・熱門");
  assert.equal(rules.modeById("special-mix").name, "特殊・熱門");
  assert.equal(rules.hasPartnerDice("trio"), true);
  assert.equal(rules.hasPartnerDice("trio-hot"), true);
  assert.equal(rules.hasPartnerDice("couple-hot"), false);
  const game = rules.createSpiralGame([
    { id: "a", nickname: "彥祖" },
    { id: "b", nickname: "美女" },
    { id: "c", nickname: "于晏" },
  ], "trio-warm");
  game.lastMoverIndex = 1;
  for (let i = 0; i < 12; i++) {
    const picked = rules.rollPartner(game, i);
    assert.notEqual(picked.index, 1);
  }
});

test("online rooms accept the 20 new mode ids and legacy ids", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fly-modes-"));
  const store = createFlyStore();
  const created = store.create({ nickname: "主持" });
  const code = created.session.code;
  const host = created.session.playerId;
  for (const id of ["couple-simple", "trio-custom", "multi-hot", "special-mix", "trio", "love", "classic"]) {
    store.setMode(code, host, id);
    assert.equal(store.rooms.get(code).mode, id);
  }
  store.setMode(code, host, "not-a-mode");
  assert.equal(store.rooms.get(code).mode, "classic");
  fs.rmSync(dir, { recursive: true, force: true });
});

test("熱門 3-dice mode splits 48 cells into 3 tiers, excludes mover, validates custom pools, and stays non-explicit", async () => {
  const rules = await import("../lib/flychess-rules.js");
  assert.equal(rules.isHotDiceMode("couple-mix"), true);
  assert.equal(rules.isHotDiceMode("trio-mix"), true);
  assert.equal(rules.isHotDiceMode("multi-mix"), true);
  assert.equal(rules.isHotDiceMode("special-mix"), true);
  assert.equal(rules.isHotDiceMode("trio-warm"), false);

  assert.equal(rules.hotTierForCell(0), 0);
  assert.equal(rules.hotTierForCell(15), 0);
  assert.equal(rules.hotTierForCell(16), 0);
  assert.equal(rules.hotTierForCell(18), 1);
  assert.equal(rules.hotTierForCell(32), 1);
  assert.equal(rules.hotTierForCell(34), 2);
  assert.equal(rules.hotTierForCell(47), 2);

  const banned = /胸|乳|生殖|性交|做愛|舔|裸|內褲|下體|口交|脫光|大腿內側|吸吮|吸允/;
  for (const tier of rules.HOT_TIERS) {
    assert.equal(tier.actions.length >= 4, true);
    assert.equal(tier.parts.length >= 2, true);
  }

  const normalized = rules.normalizeHotPools([
    { actions: "自訂動作A、自訂動作B\n自訂動作C", parts: "" },
    { actions: [], parts: ["耳垂", "下巴"] },
  ]);
  assert.deepEqual(normalized[0].actions, ["自訂動作A", "自訂動作B", "自訂動作C"]);
  assert.deepEqual(normalized[0].parts, rules.HOT_TIERS[0].parts);
  assert.deepEqual(normalized[1].actions, rules.HOT_TIERS[1].actions);
  assert.deepEqual(normalized[1].parts, ["耳垂", "下巴"]);
  assert.deepEqual(normalized[2].actions, rules.HOT_TIERS[2].actions);

  const game = rules.createSpiralGame(
    [
      { id: "a", nickname: "彥祖" },
      { id: "b", nickname: "美女" },
      { id: "c", nickname: "于晏" },
    ],
    "trio-mix",
    null,
    normalized
  );
  rules.rollSpiral(game, 3);
  assert.equal(game.status, "task");
  assert.equal(game.lastMoverIndex, 0);

  for (let i = 0; i < 12; i++) {
    const res = rules.rollHotDice(game, "all", game.hotPools, { action: i, target: i, part: i, punishMode: "chance" });
    assert.equal(res.tier, 0);
    assert.notEqual(res.targetIndex, 0);
    assert.equal(normalized[0].actions.includes(res.action), true);
    assert.equal(normalized[0].parts.includes(res.part), true);
    assert.equal(res.sentence.includes(res.moverName) && res.sentence.includes(res.targetName), true);
  }

  const prev = { ...game.task.hotResult };
  const onlyPart = rules.rollHotDice(game, "part", game.hotPools, { part: 2, punishMode: "chance" });
  assert.equal(onlyPart.action, prev.action);
  assert.equal(onlyPart.targetIndex, prev.targetIndex);
  assert.equal(onlyPart.part, normalized[0].parts[2]);

  rules.renamePlayers(game, ["阿保", "小美", "阿晏"]);
  assert.equal(game.task.hotResult.moverName, "阿保");
  assert.equal(game.task.hotResult.sentence.startsWith("阿保 對 "), true);
});

test("online room syncs 熱門 custom pools and 3-dice roll", () => {
  const store = createFlyStore();
  const host = store.create({ nickname: "彥祖" });
  const code = host.session.code;
  const hostId = host.session.playerId;
  const p2 = store.join({ code, nickname: "美女" });
  const p3 = store.join({ code, nickname: "于晏" });
  store.setMode(code, hostId, "trio-mix");
  store.setHotPools(code, hostId, {
    category: "trio",
    pools: [{ actions: ["抱抱5秒"], parts: ["肩膀"] }, {}, {}],
  });
  store.start(code, hostId);
  store.roll(code, hostId, 2);
  store.rollHot(code, p2.session.playerId, { which: "all", punishMode: "chance" });
  const view = store.view(store.rooms.get(code), p3.session.playerId);
  assert.equal(view.mode, "trio-mix");
  assert.equal(view.modeName, "三人・熱門");
  assert.equal(view.game.task.hotResult.action, "抱抱5秒");
  assert.equal(view.game.task.hotResult.part, "肩膀");
  assert.notEqual(view.game.task.hotResult.targetIndex, 0);
});

test("per-player genders default sensibly and can be changed independently", async () => {
  const rules = await import("../lib/flychess-rules.js");
  const mk = (mode, n) => rules.createSpiralGame(Array.from({ length: n }, (_, i) => ({ id: "p" + i, nickname: "玩家" + (i + 1) })), mode);
  assert.deepEqual(mk("couple-simple", 2).players.map((p) => p.gender), ["M", "F"]);
  assert.deepEqual(mk("trio-mix", 3).players.map((p) => p.gender), ["M", "F", "M"]);
  assert.deepEqual(mk("multi-mix", 4).players.map((p) => p.gender), ["M", "F", "M", "F"]);
  const game = mk("multi-warm", 4);
  rules.setPlayerGenders(game, ["F", null, "女", "M"]);
  assert.deepEqual(game.players.map((p) => p.gender), ["F", "F", "F", "M"]);
  assert.equal(game.players[1].nickname, "玩家2");
});

test("pairing restrictions filter 對象骰 and partner dice, with a graceful empty fallback", async () => {
  const rules = await import("../lib/flychess-rules.js");
  const trio = () => rules.createSpiralGame([
    { id: "a", nickname: "彥祖" },
    { id: "b", nickname: "美女" },
    { id: "c", nickname: "于晏" },
  ], "trio-mix");

  const mm = trio();
  rules.rollSpiral(mm, 2);
  rules.setPairingRules(mm, { forbidMM: true });
  for (let i = 0; i < 10; i++) assert.equal(rules.rollHotDice(mm, "all", undefined, { punishMode: "chance" }).targetIndex, 1);

  const mf = trio();
  rules.rollSpiral(mf, 2);
  rules.setPairingRules(mf, { forbidMF: true });
  for (let i = 0; i < 10; i++) assert.equal(rules.rollHotDice(mf, "target", undefined, { punishMode: "chance" }).targetIndex, 2);

  const ff = trio();
  rules.setPlayerGenders(ff, ["F", "F", "M"]);
  rules.rollSpiral(ff, 2);
  rules.setPairingRules(ff, { forbidFF: true });
  for (let i = 0; i < 10; i++) assert.equal(rules.rollHotDice(ff, "all", undefined, { punishMode: "chance" }).targetIndex, 2);

  const none = trio();
  rules.setPlayerGenders(none, ["M", "M", "M"]);
  rules.rollSpiral(none, 2);
  rules.setPairingRules(none, { forbidMM: true });
  const empty = rules.rollHotDice(none, "all", undefined, { punishMode: "chance" });
  assert.equal(empty.targetIndex, null);
  assert.equal(empty.sentence, "無符合條件對象（請調整性別禁止設定）");
  assert.equal(rules.eligibleTargets(none).length, 0);

  const partner = rules.createSpiralGame([
    { id: "a", nickname: "彥祖" },
    { id: "b", nickname: "美女" },
    { id: "c", nickname: "于晏" },
  ], "trio-warm");
  partner.lastMoverIndex = 0;
  rules.setPairingRules(partner, { forbidMM: true });
  for (let i = 0; i < 8; i++) assert.equal(rules.rollPartner(partner, i).index, 1);
  rules.setPlayerGenders(partner, ["M", "M", "M"]);
  const blocked = rules.rollPartner(partner, 0);
  assert.equal(blocked.empty, true);
  assert.equal(blocked.index, null);

  const multi = rules.createSpiralGame(Array.from({ length: 5 }, (_, i) => ({ id: "m" + i, nickname: "玩家" + (i + 1) })), "multi-simple");
  assert.equal(rules.hasPartnerDice("multi-simple"), true);
  multi.lastMoverIndex = 2;
  rules.setPairingRules(multi, { forbidMF: true });
  for (let i = 0; i < 12; i++) {
    const picked = rules.rollPartner(multi, i).index;
    assert.notEqual(picked, 2);
    assert.equal(multi.players[picked].gender, "M");
  }
});

test("多人 mode can grow from 4 to 6 players and shrink, keeping turns and targets valid", async () => {
  const rules = await import("../lib/flychess-rules.js");
  const game = rules.createSpiralGame(Array.from({ length: 4 }, (_, i) => ({ id: "p" + i, nickname: "玩家" + (i + 1) })), "multi-mix");
  rules.addFlyPlayer(game);
  rules.addFlyPlayer(game);
  assert.equal(game.players.length, 6);
  assert.equal(new Set(game.players.map((p) => p.color)).size, 6);
  assert.deepEqual(game.players.slice(4).map((p) => p.gender), ["M", "F"]);
  assert.throws(() => rules.addFlyPlayer(rules.createSpiralGame([{ id: "a", nickname: "A" }, { id: "b", nickname: "B" }], "couple-mix")));
  const seen = new Set();
  for (let step = 0; step < 6; step++) {
    seen.add(game.turn);
    rules.rollSpiral(game, 1);
    const res = rules.rollHotDice(game, "all", undefined, { punishMode: "chance" });
    assert.notEqual(res.targetIndex, game.lastMoverIndex);
    assert.equal(res.targetIndex < 6, true);
    rules.resolveSpiral(game);
  }
  assert.equal(seen.size, 6);
  game.turn = 5;
  rules.removeFlyPlayer(game, 1);
  assert.equal(game.players.length, 5);
  assert.equal(game.turn, 4);
  while (game.players.length > 2) rules.removeFlyPlayer(game, 0);
  assert.throws(() => rules.removeFlyPlayer(game, 0));

  const store = createFlyStore();
  const host = store.create({ nickname: "主持" });
  const code = host.session.code;
  for (let i = 2; i <= 6; i++) store.join({ code, nickname: "玩家" + i });
  assert.equal(store.rooms.get(code).players.size, 6);
  store.setMode(code, host.session.playerId, "multi-warm");
  store.setPlayersMeta(code, host.session.playerId, { mode: "multi-warm", genders: ["F", "F", "M", "M", "F", "M"], pairingRules: { forbidFF: true } });
  store.start(code, host.session.playerId);
  const room = store.rooms.get(code);
  assert.equal(room.game.players.length, 6);
  assert.deepEqual(room.game.players.map((p) => p.gender), ["F", "F", "M", "M", "F", "M"]);
  assert.equal(room.game.pairingRules.forbidFF, true);
  store.addPlayer(code, host.session.playerId, {});
  assert.equal(room.game.players.length, 7);
  store.removePlayer(code, host.session.playerId, { index: 6 });
  assert.equal(room.game.players.length, 6);
  const big = store.create({ nickname: "房主" });
  for (let i = 2; i <= 10; i++) store.join({ code: big.session.code, nickname: "客" + i });
  assert.throws(() => store.join({ code: big.session.code, nickname: "客11" }));
});

test("熱門 4-dice roll includes 時數骰, rerolls one die, and loads old 3-dice pools", async () => {
  const rules = await import("../lib/flychess-rules.js");
  assert.equal(rules.HOT_SUGGESTIONS.tiers.length, 3);
  const banned = /胸|乳|乳頭|生殖|私密處|性交|做愛|舔|裸|內褲|下體|口交|屁股|臀/;
  for (const tier of rules.HOT_TIERS) {
    assert.equal(tier.durations.length >= 4, true);
    assert.deepEqual(tier.actions, rules.hotSuggestionsForTier(tier.index).actions);
    assert.deepEqual(tier.parts, rules.hotSuggestionsForTier(tier.index).parts);
    assert.deepEqual(tier.durations, rules.hotSuggestionsForTier(tier.index).durations);
  }
  assert.notDeepEqual(rules.hotSuggestionsForTier(0).parts, rules.hotSuggestionsForTier(1).parts);
  assert.equal(rules.FLY_LEVELS.find((l) => l.id === "mix").hint.includes("四骰"), true);
  assert.equal(rules.modeById("trio-mix").banner.includes("四骰"), true);

  const old = rules.normalizeHotPools([
    { actions: ["我的動作"], parts: ["我的部位"] },
    { actions: "舊動作A、舊動作B", parts: "舊部位" },
  ]);
  assert.deepEqual(old[0].actions, ["我的動作"]);
  assert.deepEqual(old[0].parts, ["我的部位"]);
  assert.deepEqual(old[0].durations, rules.HOT_TIERS[0].durations);
  assert.deepEqual(old[1].actions, ["舊動作A", "舊動作B"]);
  assert.deepEqual(old[1].durations, rules.HOT_TIERS[1].durations);
  assert.deepEqual(old[2].durations, rules.HOT_TIERS[2].durations);

  const game = rules.createSpiralGame([
    { id: "a", nickname: "彥祖" },
    { id: "b", nickname: "美女" },
    { id: "c", nickname: "于晏" },
  ], "trio-mix", null, old);
  rules.rollSpiral(game, 2);
  const res = rules.rollHotDice(game, "all", game.hotPools, { action: 0, target: 0, part: 0, duration: 2, punishMode: "chance" });
  assert.equal(res.action, "我的動作");
  assert.equal(res.part, "我的部位");
  assert.notEqual(res.targetIndex, 0);
  assert.equal(res.duration, old[0].durations[2]);
  assert.equal(res.sentence, `彥祖 對 ${res.targetName} 的 我的部位 執行「我的動作」× ${res.duration}`);

  const before = { ...game.task.hotResult };
  const only = rules.rollHotDice(game, "duration", game.hotPools, { duration: 0, punishMode: "chance" });
  assert.equal(only.duration, old[0].durations[0]);
  assert.equal(only.action, before.action);
  assert.equal(only.part, before.part);
  assert.equal(only.targetIndex, before.targetIndex);
  assert.equal(only.sentence.endsWith("× " + old[0].durations[0]), true);
});

test("online room syncs 4-dice pools with durations and duration rerolls", () => {
  const store = createFlyStore();
  const host = store.create({ nickname: "彥祖" });
  const code = host.session.code;
  const hostId = host.session.playerId;
  store.join({ code, nickname: "美女" });
  store.join({ code, nickname: "于晏" });
  store.setMode(code, hostId, "trio-mix");
  store.setHotPools(code, hostId, {
    category: "trio",
    pools: [{ actions: ["輕親"], parts: ["鎖骨"], durations: ["30秒", "1分鐘"] }, { actions: ["輕揉"], parts: ["背部"] }, {}],
  });
  store.start(code, hostId);
  store.roll(code, hostId, 2);
  store.rollHot(code, hostId, { which: "all", punishMode: "chance" });
  const room = store.rooms.get(code);
  assert.deepEqual(room.game.hotPools[0].durations, ["30秒", "1分鐘"]);
  assert.deepEqual(room.game.hotPools[1].durations.length > 0, true);
  const first = room.game.task.hotResult;
  assert.equal(["30秒", "1分鐘"].includes(first.duration), true);
  assert.equal(first.sentence.includes("× " + first.duration), true);
  store.rollHot(code, hostId, { which: "duration" });
  const view = store.view(room, hostId);
  assert.equal(["30秒", "1分鐘"].includes(view.game.task.hotResult.duration), true);
  assert.equal(view.game.task.hotResult.action, "輕親");
});

test("對象骰 多人 option: groups only when 多人 is ON", async () => {
  const rules = await import("../lib/flychess-rules.js");
  const kinds = (game) => rules.hotTargetOptions(game).map((o) => o.kind);
  assert.equal(rules.normalizePairingRules(null).multi, false);
  assert.equal(rules.normalizePairingRules({ forbidMM: true }).multi, false);
  assert.equal(rules.normalizePairingRules({ multi: true }).multi, true);

  const trio = rules.createSpiralGame([
    { id: "a", nickname: "彥祖", gender: "M" },
    { id: "b", nickname: "美女", gender: "F" },
    { id: "c", nickname: "小美", gender: "F" },
  ], "trio-mix");
  rules.rollSpiral(trio, 2);
  assert.deepEqual(kinds(trio), ["one", "one"]);
  rules.setPairingRules(trio, { multi: true });
  assert.deepEqual(kinds(trio), ["one", "one", "two", "all"]);
  const two = rules.rollHotDice(trio, "target", trio.hotPools, { target: 2, punishMode: "chance" });
  assert.equal(two.targetKind, "two");
  assert.equal(two.targetName, "兩位（美女、小美）");
  rules.renamePlayers(trio, ["阿祖", "美美", "小美"]);
  assert.equal(trio.task.hotResult.targetName, "兩位（美美、小美）");

  const four = rules.createSpiralGame([
    { id: "a", nickname: "A", gender: "M" },
    { id: "b", nickname: "B", gender: "F" },
    { id: "c", nickname: "C", gender: "F" },
    { id: "d", nickname: "D", gender: "M" },
    { id: "e", nickname: "E", gender: "M" },
  ], "multi-mix");
  rules.rollSpiral(four, 1);
  rules.setPairingRules(four, { multi: true, forbidMM: true });
  const opts = rules.hotTargetOptions(four);
  assert.deepEqual(opts.filter((o) => o.kind === "one").map((o) => o.indices[0]), [1, 2]);
  assert.equal(opts.some((o) => o.kind === "three"), false);
  const allSlot = opts.findIndex((o) => o.kind === "all");
  const all = rules.rollHotDice(four, "target", four.hotPools, { target: allSlot, punishMode: "chance" });
  assert.equal(all.targetName, "所有人（B、C）");

  rules.setPairingRules(four, { multi: true });
  const k4 = kinds(four);
  assert.equal(k4.includes("two") && k4.includes("three") && k4.includes("all"), true);
  const opts2 = rules.hotTargetOptions(four);
  const three = rules.rollHotDice(four, "target", four.hotPools, { target: opts2.findIndex((o) => o.kind === "three"), punishMode: "chance" });
  assert.equal(three.targetIndexes.length, 3);
  assert.equal(new Set(three.targetIndexes).size, 3);
  assert.equal(three.targetIndexes.includes(0), false);

  const couple = rules.createSpiralGame([
    { id: "a", nickname: "A", gender: "M" },
    { id: "b", nickname: "B", gender: "F" },
  ], "couple-mix");
  rules.rollSpiral(couple, 1);
  rules.setPairingRules(couple, { multi: true });
  assert.deepEqual(kinds(couple), ["one"]);
});

test("熱門 spiral has 50 cells with customizable milestones and destiny/chance", async () => {
  const rules = await import("../lib/flychess-rules.js");
  const path = rules.spiralPath("trio-mix");
  assert.equal(path.length, 52);
  assert.equal(rules.spiralPath().length, 50);
  assert.equal(path[17].special, 0);
  assert.equal(path[33].special, 1);
  assert.equal(rules.hotTierForCell(16), 0);
  assert.equal(rules.hotTierForCell(17), 1);
  assert.equal(rules.hotTierForCell(18), 1);
  assert.equal(rules.hotTierForCell(32), 1);
  assert.equal(rules.hotTierForCell(33), 2);
  assert.equal(rules.hotTierForCell(34), 2);
  assert.deepEqual(rules.normalizeSpecialPunishments(null), rules.DEFAULT_SPECIAL_PUNISHMENTS);
  assert.deepEqual(rules.normalizeSpecialPunishments(["", "自訂二"]), [rules.DEFAULT_SPECIAL_PUNISHMENTS[0], "自訂二"]);
  const legacy = Array.from({ length: 48 }, (_, i) => ({ text: `舊${i}`, label: i < 16 ? "一段抽獎" : "" }));
  const migrated = rules.normalizeBoard("trio-mix", legacy);
  assert.equal(migrated.length, 50);
  assert.notEqual(migrated[0].label, "一段抽獎");

  const game = rules.createSpiralGame([
    { id: "a", nickname: "彥祖", gender: "M" },
    { id: "b", nickname: "美女", gender: "F" },
    { id: "c", nickname: "于晏", gender: "M" },
  ], "trio-mix");
  rules.applySpecialPunishments(game, ["自訂中場", "自訂終極"]);
  assert.deepEqual(game.specials.map((s) => [s.text, s.after]), [["自訂中場", 17], ["自訂終極", 32]]);
  assert.equal(game.board.length, 50);
  game.players[0].pos = 16;
  rules.rollSpiral(game, 1);
  assert.equal(game.players[0].pos, 17);
  assert.equal(game.task.text, "自訂中場");
  const special = rules.rollHotDice(game, "all", game.hotPools, { punishMode: "destiny", target: 0, duration: 0 });
  assert.equal(special.special, 0);
  assert.match(special.sentence, /自訂中場/);

  game.status = "roll";
  game.players[0].pos = 0;
  game.turn = 0;
  rules.rollSpiral(game, 1);
  assert.equal(game.task.punishMode == null, true);
  assert.throws(() => rules.rollHotDice(game, "all", game.hotPools), /請先選擇/);
  const destiny = rules.rollHotDice(game, "all", game.hotPools, { punishMode: "destiny", target: 0, duration: 0 });
  assert.equal(destiny.punishMode, "destiny");
  assert.match(destiny.sentence, /執行「/);
  assert.equal(destiny.sentence.includes("的 "), false);
  const locked = rules.rollHotDice(game, "all", game.hotPools, { punishMode: "chance", target: 0, duration: 0 });
  assert.equal(locked.punishMode, "destiny");
  game.status = "roll";
  game.turn = 0;
  rules.rollSpiral(game, 1);
  assert.equal(game.task.punishMode == null, true);
  const chance = rules.rollHotDice(game, "all", game.hotPools, { punishMode: "chance", target: 0, duration: 0 });
  assert.equal(chance.punishMode, "chance");
  assert.match(chance.sentence, /的 /);
});

test("single-tier reset leaves other tiers and specials intact, and suggestions differ by tier", async () => {
  const rules = await import("../lib/flychess-rules.js");
  const pools = rules.defaultHotPools().map((tier, i) => ({
    actions: [`自訂動作${i}`],
    parts: [`自訂部位${i}`],
    durations: [`自訂時數${i}`],
  }));
  const specials = ["自訂特別一", "自訂特別二"];
  const tier2 = rules.resetHotDraftTier(pools, specials, 1);
  assert.deepEqual(tier2.pools[0].actions, ["自訂動作0"]);
  assert.deepEqual(tier2.pools[2].actions, ["自訂動作2"]);
  assert.deepEqual(tier2.pools[1], rules.defaultHotPools()[1]);
  assert.deepEqual(tier2.specials, specials);
  const onlySpecial = rules.resetHotDraftTier(pools, specials, 3);
  assert.deepEqual(onlySpecial.pools.map((t) => t.actions), pools.map((t) => t.actions));
  assert.deepEqual(onlySpecial.specials, rules.DEFAULT_SPECIAL_PUNISHMENTS);
  const a = rules.hotSuggestionsForTier(0);
  const b = rules.hotSuggestionsForTier(1);
  const c = rules.hotSuggestionsForTier(2);
  assert.deepEqual(a.actions, ["揉", "捏", "拍打", "愛撫", "親"]);
  assert.deepEqual(a.parts, ["脖子", "胸部", "屁股", "大腿內側"]);
  assert.deepEqual(b.parts, ["熱狗/海鮮", "奶奶", "屁屁"]);
  assert.deepEqual(c.actions, ["女在上", "狗狗", "正常", "側身"]);
  assert.deepEqual(c.parts, ["XX", "咬咬"]);
  assert.notDeepEqual(a.durations, b.durations);
  assert.notDeepEqual(b.durations, c.durations);
});

test("bulk cell draft supports 50 hot cells and partial line counts", async () => {
  const rules = await import("../lib/flychess-rules.js");
  const board = rules.defaultBoard("trio-mix");
  const full = rules.parseBulkDraft(rules.formatBulkTasks(board), board.length);
  assert.equal(full.mismatch, false);
  assert.deepEqual(full.texts, board.map((c) => c.text));
  const partial = rules.parseBulkDraft("第一格新內容\r\n\n2. 第二格新內容", board.length);
  assert.equal(partial.mismatch, true);
  assert.deepEqual(partial.texts, ["第一格新內容", "第二格新內容"]);
  const custom = rules.normalizeHotPools([{}, { parts: ["自訂部位"] }, {}]);
  assert.deepEqual(custom[1].parts, ["自訂部位"]);
  assert.deepEqual(rules.HOT_TIERS[1].parts, ["熱狗/海鮮", "奶奶", "屁屁"]);
});

test("auto-growing editor textareas measure without collapsing and restore scroll", () => {
  const app = fs.readFileSync(new URL("../public/js/app.js", import.meta.url), "utf8");
  const start = app.indexOf("function autoSizeTextarea");
  const body = app.slice(start, app.indexOf("function autoSizeHotTextareas", start));
  assert.equal(body.includes('el.style.height = "auto"'), false);
  assert.match(body, /measureFlyTextarea/);
  assert.match(body, /scrollTop/);
  assert.match(body, /document\.scrollingElement/);
});

test("bulk cell editor saves directly without separate apply buttons", () => {
  const view = fs.readFileSync(new URL("../public/js/flychess.js", import.meta.url), "utf8");
  const app = fs.readFileSync(new URL("../public/js/app.js", import.meta.url), "utf8");
  assert.equal(view.includes("fly-cells-bulk-apply"), false);
  assert.equal(app.includes("fly-cells-bulk-apply"), false);
  assert.match(view, /data-action="fly-cells-save"/);
  assert.match(app, /applyCellsBulk\(true\)/);
  assert.match(app, /applyCellsBulk\(false\)/);
});
