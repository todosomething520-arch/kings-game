import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createServerApp } from "../server.js";
import { io as ioClient } from "socket.io-client";
import { DARE, TRUTH, normalizeTodDeck, todPrompts } from "../lib/tod-deck.js";
import { createTodStore } from "../lib/tod.js";

test("each built-in level has at least 15 truths and 15 dares", () => {
  for (const level of ["lv1", "lv2", "lv3", "lv4", "lv5"]) {
    assert.ok(TRUTH[level].length >= 15, level);
    assert.ok(DARE[level].length >= 15, level);
  }
  const custom = normalizeTodDeck({
    levels: [{ id: "lv6", name: "今晚", truths: [{ id: "a", text: "說一句" }], dares: [{ id: "b", text: "做一個動作" }] }],
  });
  assert.equal(custom.levels[0].name, "今晚");
  assert.equal(todPrompts("lv6", "truth", custom)[0].text, "說一句");
});

test("truth or dare room draws without repeating until the pool is empty", () => {
  const store = createTodStore();
  const host = store.create({ nickname: "阿光" });
  const guest = store.join({ code: host.session.code, nickname: "小雨" });
  store.bind({ code: host.session.code, playerId: host.session.playerId, socketId: "s1" });
  store.bind({ code: host.session.code, playerId: guest.session.playerId, socketId: "s2" });
  store.setSettings(host.session.code, host.session.playerId, { pickMode: "sequential", level: "lv1" });
  store.start(host.session.code, host.session.playerId);
  const room = store.rooms.get(host.session.code);
  assert.equal(room.status, "choose");
  const seen = new Set();
  for (let i = 0; i < 15; i += 1) {
    store.choose(host.session.code, room.currentId, "truth");
    assert.equal(seen.has(room.card.text), false);
    seen.add(room.card.text);
    store.next(host.session.code, room.currentId);
  }
  assert.equal(seen.size, 15);
});

test("two clients can play a truth or dare room", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "kg-tod-"));
  const runtime = createServerApp({ dataDir, sessionSecret: "test-secret" });
  const sockets = [];
  try {
    await new Promise((resolve) => runtime.httpServer.listen(0, "127.0.0.1", resolve));
    const { port } = runtime.httpServer.address();
    const url = `http://127.0.0.1:${port}`;
    const cookies = [];
    for (const username of ["todhost", "todguest"]) {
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
      socket.on("tod:state", (state) => { bag.state = state; });
      socket.on("connect", () => resolve(bag));
      socket.on("connect_error", reject);
    });
    const host = await connect(cookies[0]);
    const guest = await connect(cookies[1]);
    sockets.push(host.socket, guest.socket);
    const created = await new Promise((resolve) => host.socket.emit("tod:create", { nickname: "阿光" }, resolve));
    assert.equal(created.ok, true);
    const joined = await new Promise((resolve) => guest.socket.emit("tod:join", { code: created.session.code, nickname: "小雨" }, resolve));
    assert.equal(joined.ok, true);
    const started = await new Promise((resolve) => host.socket.emit("tod:start", {}, resolve));
    assert.equal(started.ok, true);
    await new Promise((resolve) => setTimeout(resolve, 50));
    const current = host.state.current.id === host.state.you.id ? host : guest;
    const chosen = await new Promise((resolve) => current.socket.emit("tod:choose", { kind: "dare" }, resolve));
    assert.equal(chosen.ok, true);
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.equal(host.state.status, "card");
    assert.equal(host.state.card.kind, "dare");
    const qr = await fetch(`${url}/rooms/${created.session.code}/qr.svg?game=truth`);
    assert.equal(qr.status, 200);
  } finally {
    for (const socket of sockets) socket.close();
    await runtime.close();
  }
});
