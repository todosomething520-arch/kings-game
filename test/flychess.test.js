import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createServerApp } from "../server.js";
import { io as ioClient } from "socket.io-client";
import { FLY_TASKS, FLY_TILES, applyRoll, createFlyGame, tileKind } from "../lib/flychess-rules.js";
import { createFlyStore } from "../lib/flychess.js";

test("flychess board and task pools are complete and stay inside the safety line", () => {
  assert.ok(FLY_TILES >= 32 && FLY_TILES <= 40);
  const kinds = new Set(Array.from({ length: FLY_TILES }, (_, index) => tileKind(index + 1)));
  assert.equal(kinds.has("task"), true);
  assert.equal(kinds.has("shortcut"), true);
  assert.equal(kinds.has("back"), true);
  for (const mode of ["couple", "spicy", "ktv", "night"]) {
    assert.ok(FLY_TASKS[mode].length >= 25, mode);
    assert.equal(new Set(FLY_TASKS[mode]).size, FLY_TASKS[mode].length, mode);
  }
  const banned = /胸部|生殖|性交|做愛|內褲裡|舔胸/;
  for (const task of FLY_TASKS.spicy) {
    assert.equal(banned.test(task), false, task);
  }
  assert.equal(FLY_TASKS.spicy.some((task) => task.includes("對方說停就停")), true);
});

test("classic flychess takeoff, collision, and finish", () => {
  const game = createFlyGame([{ id: "a", nickname: "阿光" }, { id: "b", nickname: "小雨" }], "classic");
  applyRoll(game, 3);
  assert.equal(game.players[0].pos, 0);
  assert.equal(game.turn, 1);
  game.turn = 0;
  game.status = "roll";
  applyRoll(game, 6);
  assert.equal(game.players[0].pos, 1);
  assert.equal(game.turn, 0);
  game.players[1].pos = 4;
  game.players[0].pos = 1;
  game.status = "roll";
  applyRoll(game, 3);
  assert.equal(game.players[0].pos, 4);
  assert.equal(game.players[1].pos, 0);
  game.players[0].pos = 36;
  game.status = "roll";
  game.turn = 0;
  applyRoll(game, 2);
  assert.equal(game.status, "won");
  assert.equal(game.winnerId, "a");
});

test("task tile pauses the turn until the task is resolved", () => {
  const game = createFlyGame([{ id: "a", nickname: "阿光" }, { id: "b", nickname: "小雨" }], "couple");
  game.players[0].pos = 1;
  applyRoll(game, 2);
  assert.equal(game.players[0].pos, 3);
  assert.equal(game.status, "task");
  assert.ok(game.task.text);
});

test("flychess route, room flow, and two clients can roll", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "kg-fly-"));
  const runtime = createServerApp({ dataDir, sessionSecret: "test-secret" });
  const sockets = [];
  try {
    await new Promise((resolve) => runtime.httpServer.listen(0, "127.0.0.1", resolve));
    const { port } = runtime.httpServer.address();
    const url = `http://127.0.0.1:${port}`;
    const page = await fetch(`${url}/flychess`);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /OB-PARTY GAME/);

    const store = createFlyStore();
    const hostRoom = store.create({ nickname: "阿光" });
    store.join({ code: hostRoom.session.code, nickname: "小雨" });
    store.bind({ code: hostRoom.session.code, playerId: hostRoom.session.playerId, socketId: "s1" });
    const guest = [...store.rooms.get(hostRoom.session.code).players.values()].find((player) => player.nickname === "小雨");
    store.bind({ code: hostRoom.session.code, playerId: guest.id, socketId: "s2" });
    store.setMode(hostRoom.session.code, hostRoom.session.playerId, "classic");
    store.start(hostRoom.session.code, hostRoom.session.playerId);
    store.roll(hostRoom.session.code, hostRoom.session.playerId, 6);
    assert.equal(store.rooms.get(hostRoom.session.code).game.players[0].pos, 1);

    const cookies = [];
    for (const username of ["flyhost", "flyguest"]) {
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
    assert.equal(created.ok, true);
    const joined = await new Promise((resolve) => other.socket.emit("fly:join", { code: created.session.code, nickname: "小雨" }, resolve));
    assert.equal(joined.ok, true);
    const started = await new Promise((resolve) => host.socket.emit("fly:start", {}, resolve));
    assert.equal(started.ok, true);
    await new Promise((resolve) => setTimeout(resolve, 40));
    const roller = host.state.currentId === host.state.you.id ? host : other;
    const rolled = await new Promise((resolve) => roller.socket.emit("fly:roll", {}, resolve));
    assert.equal(rolled.ok, true);
    await new Promise((resolve) => setTimeout(resolve, 40));
    assert.ok(host.state.game.dice >= 1 && host.state.game.dice <= 6);
    const qr = await fetch(`${url}/rooms/${created.session.code}/qr.svg?game=flychess`);
    assert.equal(qr.status, 200);
  } finally {
    for (const socket of sockets) socket.close();
    await runtime.close();
  }
});
