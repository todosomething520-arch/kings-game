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
    close: () => new Promise((r) => runtime.httpServer.close(() => { fs.rmSync(dataDir, { recursive: true, force: true }); r(); })),
  };
}

test("3-state visibility (public / locked / hidden), user_unlocks grant/revoke, and server-side lock enforcement", async () => {
  const srv = await startServer();
  try {
    // Admin locks kings:level:lv4, fly:ver:multi-hot, bald:ver:fly:sm
    for (const id of ["kings:level:lv4", "fly:ver:multi-hot", "bald:ver:fly:sm"]) {
      const res = await fetch(srv.url + "/api/admin/visibility", {
        method: "PUT",
        headers: { "content-type": "application/json", cookie: srv.adminCookie, origin: srv.url },
        body: JSON.stringify({ id, state: "locked" }),
      });
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.ok(data.locked.includes(id));
      assert.ok(!data.hidden.includes(id));
    }

    // Member sees locked list in /api/visibility with empty unlocks
    let vis = await (await fetch(srv.url + "/api/visibility", { headers: { cookie: srv.memberCookie } })).json();
    assert.ok(vis.locked.includes("kings:level:lv4"));
    assert.deepEqual(vis.unlocks, []);

    // Server blocks member from saving personal deck on locked level
    let deckRes = await fetch(srv.url + "/api/my-decks/kings/lv4", {
      method: "PUT",
      headers: { "content-type": "application/json", cookie: srv.memberCookie, origin: srv.url },
      body: JSON.stringify({ lists: { cards: ["測試題目"] } }),
    });
    assert.equal(deckRes.status, 403);
    assert.match((await deckRes.json()).error, /即將開放解鎖/);

    // Admin bypasses lock on personal deck
    const adminDeck = await fetch(srv.url + "/api/my-decks/kings/lv4", {
      method: "PUT",
      headers: { "content-type": "application/json", cookie: srv.adminCookie, origin: srv.url },
      body: JSON.stringify({ lists: { cards: ["管理員測試"] } }),
    });
    assert.equal(adminDeck.status, 200);

    // Server blocks member in Socket.IO online room from picking locked flychess mode
    const sock = clientIo(srv.url, { extraHeaders: { cookie: srv.memberCookie } });
    await new Promise((r) => sock.on("connect", r));
    const created = await new Promise((r) => sock.emit("fly:create", { nickname: "小美" }, r));
    assert.equal(created.ok, true);
    const blockedMode = await new Promise((r) => sock.emit("fly:mode", { mode: "multi-hot" }, r));
    assert.equal(blockedMode.ok, false);
    assert.match(blockedMode.error, /即將開放解鎖/);

    // Admin grants member unlock for kings:lv4 and flychess:multi-hot
    for (const [game, level] of [["kings", "lv4"], ["flychess", "multi-hot"]]) {
      const g = await fetch(srv.url + "/api/admin/unlocks", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: srv.adminCookie, origin: srv.url },
        body: JSON.stringify({ userId: srv.memberId, game, level, note: "VIP" }),
      });
      assert.equal(g.status, 200);
    }

    // Member now sees unlocks in /api/visibility and can save personal deck & switch fly mode
    vis = await (await fetch(srv.url + "/api/visibility", { headers: { cookie: srv.memberCookie } })).json();
    assert.ok(vis.unlocks.includes("kings:level:lv4"));
    assert.ok(vis.unlocks.includes("fly:ver:multi-hot"));

    deckRes = await fetch(srv.url + "/api/my-decks/kings/lv4", {
      method: "PUT",
      headers: { "content-type": "application/json", cookie: srv.memberCookie, origin: srv.url },
      body: JSON.stringify({ lists: { cards: ["解鎖後題目"] } }),
    });
    assert.equal(deckRes.status, 200);

    const allowedMode = await new Promise((r) => sock.emit("fly:mode", { mode: "multi-hot" }, r));
    assert.equal(allowedMode.ok, true);
    sock.disconnect();

    // Admin revokes unlock -> member blocked again
    const rev = await fetch(srv.url + "/api/admin/unlocks", {
      method: "DELETE",
      headers: { "content-type": "application/json", cookie: srv.adminCookie, origin: srv.url },
      body: JSON.stringify({ userId: srv.memberId, game: "kings", level: "lv4" }),
    });
    assert.equal(rev.status, 200);

    deckRes = await fetch(srv.url + "/api/my-decks/kings/lv4", {
      method: "PUT",
      headers: { "content-type": "application/json", cookie: srv.memberCookie, origin: srv.url },
      body: JSON.stringify({ lists: { cards: ["收回後不該成功"] } }),
    });
    assert.equal(deckRes.status, 403);
  } finally {
    await srv.close();
  }
});

test("flychess and balddice personal decks save, load, restore, and override gameplay content", async () => {
  const srv = await startServer();
  try {
    // Save flychess 50-cell board override
    const flyCards = Array.from({ length: 50 }, (_, i) => "專屬格子 " + (i + 1));
    let res = await fetch(srv.url + "/api/my-decks/flychess/multi-simple", {
      method: "PUT",
      headers: { "content-type": "application/json", cookie: srv.memberCookie, origin: srv.url },
      body: JSON.stringify({ lists: { cards: flyCards } }),
    });
    assert.equal(res.status, 200);

    // Save balddice punishment card override
    res = await fetch(srv.url + "/api/my-decks/balddice/fly:couple-simple", {
      method: "PUT",
      headers: { "content-type": "application/json", cookie: srv.memberCookie, origin: srv.url },
      body: JSON.stringify({ lists: { cards: ["專屬處罰一", "專屬處罰二"] } }),
    });
    assert.equal(res.status, 200);

    // Verify GET returns saved overrides
    const flyData = await (await fetch(srv.url + "/api/my-decks/flychess", { headers: { cookie: srv.memberCookie } })).json();
    assert.equal(flyData.levels["multi-simple"].lists.cards[0], "專屬格子 1");

    const baldData = await (await fetch(srv.url + "/api/my-decks/balddice", { headers: { cookie: srv.memberCookie } })).json();
    assert.deepEqual(baldData.levels["fly:couple-simple"].lists.cards, ["專屬處罰一", "專屬處罰二"]);

    // Verify client MyDeck.flyBoard & MyDeck.baldCards override helpers
    const myDeckSrc = fs.readFileSync(new URL("../public/js/my-deck.js", import.meta.url), "utf8");
    const flyRules = await import("../lib/flychess-rules.js");
    const ctx = {
      window: { App: { user: () => ({ id: srv.memberId }) }, FlyRules: flyRules },
      document: { addEventListener() {} },
      fetch: async (u) => ({
        ok: true,
        json: async () => u.endsWith("/flychess") ? flyData : baldData,
      }),
    };
    ctx.window.window = ctx.window;
    ctx.App = ctx.window.App;
    ctx.FlyRules = flyRules;
    vm.runInNewContext(myDeckSrc, ctx);
    await ctx.window.MyDeck.load("flychess");
    await ctx.window.MyDeck.load("balddice");
    const board = ctx.window.MyDeck.flyBoard("multi-simple");
    assert.equal(board[0].text, "專屬格子 1");
    assert.deepEqual(ctx.window.MyDeck.baldCards("fly:couple-simple"), ["專屬處罰一", "專屬處罰二"]);

    // Restore balddice level back to official
    const rest = await fetch(srv.url + "/api/my-decks/balddice/fly%3Acouple-simple/restore", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: srv.memberCookie, origin: srv.url },
      body: "{}",
    });
    assert.equal(rest.status, 200);
    assert.equal((await rest.json()).restored, "official");
  } finally {
    await srv.close();
  }
});

test("GameRegistry supports registering a new game dynamically", () => {
  const beforeLen = GAME_REGISTRY.length;
  registerGame({
    id: "wheel-test",
    name: "幸運輪盤",
    contentShape: "lines",
    hasLevels: true,
    modes: [{ id: "solo", label: "單機" }],
    players: { min: 2, max: 6, defaultCount: 3 },
    levels: [{ id: "lv1", tag: "Lv1", name: "破冰", visId: "wheel-test:level:lv1", official: true }],
    customIdRe: /^wv-[a-z0-9]{1,10}$/,
  });
  try {
    assert.equal(isValidGameLevel("wheel-test", "lv1"), true);
    assert.equal(isValidGameLevel("wheel-test", "wv-abc"), true);
    assert.equal(isValidGameLevel("wheel-test", "bad"), false);
    assert.equal(lockKeyFor("wheel-test", "lv1"), "wheel-test:level:lv1");
  } finally {
    GAME_REGISTRY.length = beforeLen;
  }
});
