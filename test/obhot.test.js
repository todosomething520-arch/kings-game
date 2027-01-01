import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import vm from "node:vm";
import { io as clientIo } from "socket.io-client";
import { createServerApp } from "../server.js";
import { GAME_REGISTRY, registerGame, isValidGameLevel, lockKeyFor } from "../lib/game-registry.js";

function cookieFor(id, secret) {
  const exp = Date.now() + 86400000;
  const payload = id + "." + exp;
  return "kg_session=" + payload + "." + crypto.createHmac("sha256", secret).update(payload).digest("base64url");
}

async function startServer() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "unified-flow-"));
  const secret = "unified-test-secret";
  fs.writeFileSync(path.join(dataDir, "users.json"), JSON.stringify({
    users: [
      { id: "adminuser000001", username: "adminuser", nickname: "管理員", identities: [{ provider: "ob", subject: "admin_sub" }] },
      { id: "memberuser00001", username: "member01", nickname: "小美", identities: [{ provider: "line", subject: "m1" }] },
    ],
  }));
  const store = { content: null };
  const runtime = createServerApp({
    dataDir,
    sessionSecret: secret,
    adminEnv: { ADMIN_IDENTITIES: "ob:admin_sub" },
    env: {
      APP_URL: "http://127.0.0.1",
      ADMIN_IDENTITIES: "ob:admin_sub",
      OFFICIAL_STORE_URL: "https://store.example/content",
      OFFICIAL_STORE_SECRET: "secret",
      OFFICIAL_STORE_MEMORY: "1",
    },
    officialStore: {
      configured: true,
      async load() { return { content: store.content || { hidden: [], locked: [] }, source: "remote" }; },
      async save(next) { store.content = JSON.parse(JSON.stringify(next)); return store.content; },
    },
  });
  await new Promise((r) => runtime.httpServer.listen(0, "127.0.0.1", r));
  const { port } = runtime.httpServer.address();
  const url = "http://127.0.0.1:" + port;
  return {
    url,
    adminCookie: cookieFor("adminuser000001", secret),
    memberCookie: cookieFor("memberuser00001", secret),
    memberId: "memberuser00001",
    store,
    close: () => new Promise((r) => runtime.httpServer.close(() => { fs.rmSync(dataDir, { recursive: true, force: true }); r(); })),
  };
}

import * as H from "../lib/obhot.js";
import { sanitizeOfficial } from "../lib/official-content.js";
import * as F from "../lib/flychess-rules.js";
import { VISIBILITY_GROUPS, LOCKABLE_IDS } from "../lib/visibility.js";

const movable = H.OBHOT_ITEMS.map((text, i) => ({ text, i, move: H.obhotMove(text) })).filter((x) => x.move.kind !== "task");

test("OB熱門精選 keeps 50 items and splits them into four ascending sub-levels", () => {
  assert.equal(H.OBHOT_ITEMS.length, 50);
  assert.deepEqual(H.OBHOT_RANGES, [[1, 12], [13, 25], [26, 37], [38, 50]]);
  const tiers = H.obhotTiers();
  assert.deepEqual(tiers.map((t) => t.length), [12, 13, 12, 13]);
  assert.deepEqual(tiers.flat(), H.OBHOT_ITEMS);
  assert.deepEqual(movable.map((x) => [x.i + 1, x.move.kind, x.move.steps]), [[25, "back", 3], [29, "back", 3]]);
});

test("OB熱門精選 cycles, prompts every 15 draws, supports manual upgrades and stops prompting at Lv4", () => {
  const tiers = H.obhotTiers();
  const s = H.obhotCreate();
  const first = [];
  for (let i = 0; i < 12; i++) first.push(H.obhotDraw(s, tiers).text);
  assert.equal(new Set(first).size, 12);
  let last = first[first.length - 1];
  for (let i = 12; i < 15; i++) {
    const d = H.obhotDraw(s, tiers);
    assert.notEqual(d.text, last);
    last = d.text;
  }
  assert.equal(s.pending, true);
  assert.equal(H.obhotDraw(s, tiers), null);
  assert.equal(H.obhotChoose(s, false), true);
  assert.equal(s.tier, 1);
  assert.equal(s.count, 0);
  assert.equal(H.obhotUpgrade(s), true);
  assert.equal(s.tier, 2);
  assert.equal(s.count, 0);
  for (let i = 0; i < 15; i++) assert.equal(H.obhotDraw(s, tiers).tier, 2);
  assert.equal(H.obhotChoose(s, true), true);
  assert.equal(s.tier, 3);
  assert.equal(H.obhotUpgrade(s), true);
  assert.equal(s.tier, 4);
  assert.equal(H.obhotUpgrade(s), false);
  for (let i = 0; i < 45; i++) {
    assert.equal(H.obhotDraw(s, tiers).tier, 4);
    assert.equal(s.pending, false);
  }
});

test("OB熱門精選 is pinned first in every game, including newly registered games", () => {
  for (const g of GAME_REGISTRY) {
    assert.equal(g.levels[0].id, "obhot", g.id);
    assert.equal(g.levels[0].name, "OB熱門精選");
    assert.equal(g.levels.filter((l) => l.id === "obhot").length, 1);
    assert.ok(LOCKABLE_IDS.has(lockKeyFor(g.id, "obhot")), g.id);
    const count = VISIBILITY_GROUPS.flatMap((x) => x.items).filter((i) => i.id === g.levels[0].visId).length;
    assert.equal(count, 1, g.id);
  }
  const future = registerGame({ id: "future-hot", name: "未來遊戲", hasLevels: true, modes: [], levels: [{ id: "a", name: "A" }] });
  try {
    assert.equal(future.levels[0].id, "obhot");
    assert.equal(future.levels[0].visId, "future-hot:level:obhot");
    assert.ok(isValidGameLevel("future-hot", "obhot"));
  } finally {
    GAME_REGISTRY.splice(GAME_REGISTRY.indexOf(future), 1);
  }
});

test("legacy exclusive collection migrates to OB熱門精選 without dropping other content", () => {
  const legacy = {
    fly: { "special-mix": { name: "OB獨家熱門", board: H.OBHOT_ITEMS.map((text) => ({ text, label: "" })) } },
    bald: { "fly:couple-mix": { name: "OB獨家熱門", cards: H.OBHOT_ITEMS } },
    kings: { lv1: { name: "原有", cards: ["保留"] } },
    locked: ["fly:ver:special-mix"],
  };
  const out = sanitizeOfficial(legacy);
  assert.equal(out.obhot.flychess.name, "OB熱門精選");
  assert.deepEqual(out.obhot.flychess.tiers, H.obhotTiers());
  assert.deepEqual(out.obhot.balddice.tiers, H.obhotTiers());
  assert.equal(out.fly["special-mix"], undefined);
  assert.deepEqual(out.locked, ["fly:ver:obhot"]);
  assert.deepEqual(out.kings.lv1.cards, ["保留"]);
  assert.deepEqual(sanitizeOfficial(out), out);
});

test("flychess OB熱門精選 draws on landing, counts 15 landings and applies backward moves", () => {
  const players = [{ id: "a", nickname: "A" }, { id: "b", nickname: "B" }];
  const g = F.createFlyGame(players, "obhot", F.defaultBoard("obhot"), 4);
  assert.equal(g.mode, "obhot");
  assert.equal(F.gamePath(g).length, 50);
  assert.equal(F.diceActive(g), false);
  for (let i = 0; i < 15; i++) {
    g.players.forEach((p) => { p.pos = 0; });
    F.rollSpiral(g, 1);
    assert.ok(H.obhotTiers()[0].includes(g.task.text));
    F.resolveSpiral(g);
  }
  assert.equal(g.obhot.total, 15);
  assert.equal(g.obhot.pending, true);
  assert.throws(() => F.rollSpiral(g, 1), /升級/);
  H.obhotChoose(g.obhot, false);

  const other = F.createFlyGame(players, "obhot", F.defaultBoard("obhot"), 4);
  const back = H.OBHOT_ITEMS[24];
  F.setObhotBoardTiers(other, [[back], ["乙"], ["丙"], ["丁"]]);
  other.players[0].pos = 9;
  F.rollSpiral(other, 1);
  assert.equal(other.task.text, back);
  assert.equal(other.players[0].pos, 7);

  const cardGame = F.createFlyGame(players, "multi-simple", F.defaultBoard("multi-simple"), 4);
  assert.equal(cardGame.obhot, undefined);
});


test("admin edits OB熱門精選 and locks it independently per game", async () => {
  const srv = await startServer();
  try {
    const put = (url, body, cookie = srv.adminCookie) => fetch(srv.url + url, {
      method: "PUT", headers: { "content-type": "application/json", cookie, origin: srv.url }, body: JSON.stringify(body),
    });
    const tiers = [["一"], ["二"], ["三"], ["四"]];
    assert.equal((await put("/api/admin/obhot", { game: "kings", tiers }, srv.memberCookie)).status, 403);
    assert.equal((await put("/api/admin/obhot", { game: "kings", tiers: [[], ["二"], ["三"], ["四"]] })).status, 400);
    assert.equal((await put("/api/admin/obhot", { game: "kings", tiers })).status, 200);
    let data = (await (await fetch(srv.url + "/api/official-content")).json()).content;
    assert.deepEqual(data.obhot.kings.tiers, tiers);
    assert.equal(data.obhot.truth, undefined);

    for (const [game, id] of [["kings", "kings:level:obhot"], ["truth", "truth:level:obhot"], ["flychess", "fly:ver:obhot"], ["balddice", "bald:ver:obhot"]]) {
      const res = await put("/api/admin/visibility", { id, state: "locked" });
      assert.equal(res.status, 200, game);
      assert.ok((await res.json()).locked.includes(id));
      assert.equal((await put("/api/admin/visibility", { id, state: "hidden" })).status, 200);
      assert.equal((await put("/api/admin/visibility", { id, state: "public" })).status, 200);
    }
    assert.equal((await put("/api/admin/obhot", { game: "truth", tiers, all: true })).status, 200);
    data = (await (await fetch(srv.url + "/api/official-content")).json()).content;
    for (const g of ["kings", "truth", "flychess", "balddice"]) assert.deepEqual(data.obhot[g].tiers, tiers);

    for (const g of ["kings", "truth", "flychess", "balddice"]) {
      const lists = g === "truth" ? { truths: ["甲"], dares: ["乙"] } : { cards: ["甲", "乙", "丙", "丁"] };
      assert.equal((await put("/api/my-decks/" + g + "/obhot", { lists }, srv.memberCookie)).status, 200, g);
      const restored = await fetch(srv.url + "/api/my-decks/" + g + "/obhot/restore", {
        method: "POST", headers: { cookie: srv.memberCookie, origin: srv.url },
      });
      assert.equal(restored.status, 200, g);
      assert.equal((await restored.json()).restored, "official");
    }
    assert.equal((await put("/api/admin/obhot", { game: "kings", restore: true })).status, 200);
    data = (await (await fetch(srv.url + "/api/official-content")).json()).content;
    assert.equal(data.obhot.kings, undefined);

    for (const file of ["obhot.js", "game-registry.js", "flychess-rules.js", "obhot-ui.js"]) {
      const res = await fetch(srv.url + "/js/" + file);
      assert.equal(res.status, 200);
      new vm.Script(await res.text(), { filename: file });
    }
  } finally { await srv.close(); }
});

test("online rooms use admin edits and synchronize manual and automatic upgrades", async () => {
  const srv = await startServer();
  const sockets = [];
  try {
    const tiers = Array.from({ length: 4 }, (_, t) => Array.from({ length: 3 }, (_, i) => "T" + (t + 1) + "-" + (i + 1)));
    assert.equal((await fetch(srv.url + "/api/admin/obhot", {
      method: "PUT", headers: { "content-type": "application/json", cookie: srv.adminCookie, origin: srv.url },
      body: JSON.stringify({ game: "kings", tiers, all: true }),
    })).status, 200);

    for (let i = 0; i < 3; i++) {
      const cookie = i === 0 ? srv.adminCookie : srv.memberCookie;
      const socket = clientIo(srv.url, { extraHeaders: { cookie }, transports: ["websocket"] });
      sockets.push(socket);
      await new Promise((resolve, reject) => { socket.on("connect", resolve); socket.on("connect_error", reject); });
    }
    const emit = (i, event, payload = {}) => new Promise((resolve) => sockets[i].emit(event, payload, resolve));
    const state = [{}, {}, {}];
    sockets.forEach((socket, i) => {
      for (const event of ["state", "tod:state", "fly:state"]) socket.on(event, (v) => { state[i][event] = v; });
    });
    const tick = () => new Promise((r) => setTimeout(r, 40));

    const k = await emit(0, "room:create", { nickname: "A" });
    assert.equal(k.ok, true);
    await emit(1, "room:join", { code: k.session.code, nickname: "B" });
    await emit(2, "room:join", { code: k.session.code, nickname: "C" });
    assert.equal((await emit(0, "game:start")).ok, true);
    for (let round = 0; round < 2; round++) {
      await tick();
      const king = [0, 1, 2].find((i) => state[i].state?.you?.card?.role === "king");
      assert.notEqual(king, undefined);
      const d = await emit(king, "game:obhot-draw");
      assert.equal(d.ok, true, d.error);
      assert.equal(d.text[1], String(round + 1));
      const resumed = await emit(king, "game:obhot-draw", { resume: true });
      assert.equal(resumed.text, d.text);
      const up = await emit(king, "game:obhot", { action: "manual" });
      assert.equal(up.ok, true, up.error);
      if (round === 0) {
        // Manual upgrade leaves the current card; finish the round and keep the new tier.
      }
      assert.equal((await emit(king, "game:command", { text: d.text, targets: [1], intensity: "obhot", source: "deck" })).ok, true);
      if (round === 0) {
        assert.equal((await emit(0, "game:reveal")).ok, true);
        assert.equal((await emit(0, "game:next")).ok, true);
      }
    }
    await tick();
    assert.equal(state[2].state.obhot.tier, 3);
    assert.equal(state[2].state.obhot.total, 2);

    const t = await emit(0, "tod:create", { nickname: "A" });
    await emit(1, "tod:join", { code: t.session.code, nickname: "B" });
    await emit(2, "tod:join", { code: t.session.code, nickname: "C" });
    assert.equal((await emit(0, "tod:settings", { level: "obhot" })).ok, true);
    assert.equal((await emit(0, "tod:start")).ok, true);
    for (let i = 0; i < 15; i++) {
      const d = await emit(0, i === 0 ? "tod:choose" : "tod:redraw", { kind: "truth" });
      assert.equal(d.ok, true, d.error);
    }
    await tick();
    assert.equal(state[1]["tod:state"].obhot.pending, true);
    assert.equal(state[1]["tod:state"].card.text[1], "1");
    assert.equal((await emit(0, "tod:redraw")).ok, false);
    assert.equal((await emit(0, "tod:obhot", { action: "upgrade" })).ok, true);
    assert.equal((await emit(0, "tod:redraw")).ok, true);
    await tick();
    assert.equal(state[1]["tod:state"].card.text[1], "2");

    const f = await emit(0, "fly:create", { nickname: "A" });
    await emit(1, "fly:join", { code: f.session.code, nickname: "B" });
    assert.equal((await emit(0, "fly:mode", { mode: "obhot" })).ok, true);
    const started = await emit(0, "fly:start");
    assert.equal(started.ok, true, started.error);
    assert.equal((await emit(0, "fly:roll")).ok, true);
    await tick();
    assert.equal(state[1]["fly:state"].game.task.text[1], "1");
    assert.equal((await emit(0, "fly:obhot", { action: "manual" })).ok, true);
    await tick();
    assert.equal(state[1]["fly:state"].game.obhot.tier, 2);
    assert.equal(state[1]["fly:state"].game.obhot.total, 1);
  } finally {
    for (const s of sockets) s.disconnect();
    await srv.close();
  }
});
