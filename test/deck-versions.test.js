import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createServerApp } from "../server.js";
import { io as ioClient } from "socket.io-client";
import { normalizeVersions, encodeDeckShare, decodeDeckShare } from "../lib/deck-versions.js";
import { validatePostInput } from "../lib/share.js";

async function register(url, username) {
  const res = await fetch(url + "/api/register", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username, password: "password1", nickname: username.slice(0, 8) }) });
  assert.equal(res.status, 200);
  return res.headers.get("set-cookie").split(";")[0];
}
function connect(url, cookie) {
  return new Promise((resolve, reject) => {
    const socket = ioClient(url, { transports: ["websocket"], forceNew: true, extraHeaders: { cookie } });
    const bag = { socket, state: null, tod: null };
    socket.on("state", (s) => { bag.state = s; });
    socket.on("tod:state", (s) => { bag.tod = s; });
    socket.on("connect", () => resolve(bag));
    socket.on("connect_error", reject);
  });
}
const emit = (bag, event, payload = {}) => new Promise((resolve) => bag.socket.emit(event, payload, resolve));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test("deck versions normalize and share links round-trip", () => {
  const list = normalizeVersions("kings", { versions: [{ id: "kv-abc", name: "<b>朋友</b>", entries: ["{a}號 喝", { template: "" }] }, { id: "lv6", name: "x" }, { id: "tv-abc", name: "錯遊戲" }] });
  assert.equal(list.length, 1);
  assert.equal(list[0].name, "b朋友/b");
  assert.equal(list[0].entries.length, 1);
  const code = encodeDeckShare({ v: 1, game: "truth", name: "真心版", truths: ["甲"], dares: ["乙"] });
  assert.deepEqual(decodeDeckShare("https://kings-game.onrender.com/truth#deckshare=" + code), { v: 1, game: "truth", name: "真心版", truths: ["甲"], dares: ["乙"] });
  assert.throws(() => decodeDeckShare("1p.abc"));
});

test("share area accepts kings and truth version attachments", async () => {
  const k = await validatePostInput({ game: "play", kind: "kings", title: "國王版", payload: { name: "朋友版", entries: ["{a}號 喝一口", "<x>"] } });
  assert.equal(k.game, "kings");
  assert.deepEqual(JSON.parse(k.payload).entries, ["{a}號 喝一口"]);
  const t = await validatePostInput({ game: "truth", kind: "truth", title: "真心版", payload: { name: "真心版", truths: ["甲"], dares: [] } });
  assert.equal(JSON.parse(t.payload).truths[0], "甲");
  await assert.rejects(() => validatePostInput({ game: "kings", kind: "kings", title: "空", payload: { name: "空", entries: [] } }));
});

test("online rooms sync extra custom versions and truth draws from them", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "kg-dv-"));
  const runtime = createServerApp({ dataDir, sessionSecret: "test-secret" });
  await new Promise((resolve) => runtime.httpServer.listen(0, "127.0.0.1", resolve));
  const url = "http://127.0.0.1:" + runtime.httpServer.address().port;
  const clients = [];
  try {
    const a = await connect(url, await register(url, "dvhost"));
    const b = await connect(url, await register(url, "dvguest"));
    clients.push(a, b);
    const created = await emit(a, "room:create", { nickname: "主持" });
    assert.equal(created.ok, true, created.error);
    const code = created.code || created.session?.code || a.state?.code;
    assert.equal((await emit(b, "room:join", { code, nickname: "客人" })).ok, true);
    const saved = await emit(a, "deck:versions", { versions: [{ id: "kv-abc123", name: "朋友版", entries: [{ template: "{a}號 喝一口" }] }], removed: ["lv7"] });
    assert.equal(saved.ok, true, saved.error);
    assert.equal((await emit(b, "deck:versions", { versions: [] })).ok, false);
    await sleep(100);
    assert.equal(b.state.deckVersions[0].name, "朋友版");
    assert.deepEqual(b.state.deckRemoved, ["lv7"]);
    assert.equal(b.state.customDeck.levels.length, 2);

    const t = await emit(a, "tod:create", { nickname: "主持" });
    assert.equal(t.ok, true, t.error);
    const tcode = t.code || a.tod?.code;
    assert.equal((await emit(b, "tod:join", { code: tcode, nickname: "客人" })).ok, true);
    assert.equal((await emit(a, "tod:versions", { versions: [{ id: "tv-xyz789", name: "真心版", truths: [{ text: "自訂真心話甲" }], dares: [{ text: "自訂大冒險甲" }] }] })).ok, true);
    assert.equal((await emit(a, "tod:settings", { level: "tv-xyz789", pickMode: "sequential" })).ok, true);
    assert.equal((await emit(a, "tod:start")).ok, true);
    await sleep(100);
    assert.equal(b.tod.deckVersions[0].name, "真心版");
    const drawn = await emit(a, "tod:choose", { kind: "truth" });
    if (!drawn.ok) {
      const drawnB = await emit(b, "tod:choose", { kind: "truth" });
      assert.equal(drawnB.ok, true, drawn.error + " / " + drawnB.error);
    }
    await sleep(100);
    assert.equal(a.tod.card.text, "自訂真心話甲");
    assert.equal(a.tod.card.level, "tv-xyz789");
  } finally {
    for (const c of clients) c.socket.close();
    await new Promise((resolve) => runtime.httpServer.close(resolve));
    runtime.io?.close?.();
  }
});
