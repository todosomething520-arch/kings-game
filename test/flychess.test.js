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
  classicTrack,
  createClassicGame,
  createSpiralGame,
  moveClassic,
  rollClassic,
  rollSpiral,
  spiralPath,
} from "../lib/flychess-rules.js";
import { createFlyStore } from "../lib/flychess.js";

test("ten modes and nine task boards stay unique and inside the safety line", () => {
  assert.equal(FLY_MODES.length, 10);
  const pathCells = spiralPath();
  assert.equal(pathCells.length, 48);
  assert.deepEqual(pathCells[0], { index: 0, row: 0, col: 0 });
  assert.equal(classicTrack().length, 52);
  const banned = /胸|乳|生殖|性交|做愛|舔|裸|內褲|下體|口交|脫光/;
  for (const mode of FLY_MODES.filter((item) => item.tasks)) {
    assert.equal(FLY_TASKS[mode.id].length, 48, mode.id);
    assert.equal(new Set(FLY_TASKS[mode.id]).size, 48, mode.id);
    for (const task of FLY_TASKS[mode.id]) assert.equal(banned.test(task), false, task);
  }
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
  game.players[0].pos = 2;
  rollSpiral(game, 2);
  assert.equal(game.players[0].pos, 2);
  assert.equal(game.lastMove.hops.length > 0, true);
  assert.equal(game.status, "task");

  game.status = "roll";
  game.players[0].pos = 45;
  rollSpiral(game, 6);
  assert.equal(game.players[0].pos, 47);
  assert.equal(game.task.finish, true);

  game.board[3] = { text: "自訂的一格", label: "短標" };
  assert.equal(game.board[3].text, "自訂的一格");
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
  } finally {
    for (const socket of sockets) socket.close();
    await runtime.close();
  }
});
