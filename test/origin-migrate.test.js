import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { chromium } from "/usr/local/lib/pnpm/5/.pnpm/playwright-core@1.59.1/node_modules/playwright-core/index.mjs";
import { createServerApp } from "../server.js";
import { encodeShare } from "../lib/flychess-share.js";

async function start(env) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "kg-migrate-"));
  const runtime = createServerApp({ dataDir, sessionSecret: "migrate-secret", env });
  await new Promise((r) => runtime.httpServer.listen(0, "127.0.0.1", r));
  return { runtime, url: "http://127.0.0.1:" + runtime.httpServer.address().port };
}

async function seed(page, origin) {
  await page.route(origin + "/__seed", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>seed</title>" }));
  await page.goto(origin + "/__seed");
}

test("old origin migrates localStorage to the new origin and keeps share links", async () => {
  const newer = await start({});
  const older = await start({ REDIRECT_TO: newer.url });
  const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome" });
  try {
    assert.equal((await fetch(older.url + "/health")).status, 200);
    assert.match(await (await fetch(older.url + "/kings")).text(), /已搬到新網址/);
    assert.match(await (await fetch(older.url + "/admin")).text(), /已搬到新網址/);
    assert.equal((await fetch(older.url + "/js/app.js")).status, 200);
    assert.doesNotMatch(await (await fetch(newer.url + "/")).text(), /已搬到新網址/);

    const context = await browser.newContext();
    const page = await context.newPage();
    await seed(page, older.url);
    await page.evaluate(() => {
      localStorage.setItem("kings-game-adult-ok", "yes");
      localStorage.setItem("flychess-boards-v2", JSON.stringify({ custom: ["舊資料"] }));
      localStorage.setItem("party-decks-v1", JSON.stringify({ v: 1, decks: [] }));
      localStorage.setItem("kg-sound", "off");
    });
    const landed = page.waitForRequest((r) => r.url().startsWith(newer.url + "/truth"));
    await page.goto(older.url + "/truth?x=1");
    assert.equal(new URL((await landed).url()).search, "?x=1");
    await page.waitForURL((u) => u.origin === newer.url);
    assert.equal(new URL(page.url()).hash, "");
    const imported = await page.evaluate(() => ({
      adult: localStorage.getItem("kings-game-adult-ok"),
      boards: localStorage.getItem("flychess-boards-v2"),
      decks: localStorage.getItem("party-decks-v1"),
      sound: localStorage.getItem("kg-sound"),
    }));
    assert.equal(imported.adult, "yes");
    assert.equal(imported.boards, JSON.stringify({ custom: ["舊資料"] }));
    assert.equal(imported.decks, JSON.stringify({ v: 1, decks: [] }));
    assert.equal(imported.sound, "off");
    assert.equal(await page.evaluate(() => localStorage.getItem("ob-party-origin-migrated")), null);

    // Existing newer data on the new origin is not overwritten.
    await page.evaluate(() => localStorage.setItem("flychess-boards-v2", "newer"));
    const oldPage = await context.newPage();
    await oldPage.goto(older.url + "/");
    await oldPage.waitForURL((u) => u.origin === newer.url);
    assert.equal(await oldPage.evaluate(() => localStorage.getItem("flychess-boards-v2")), "newer");
    assert.equal(await oldPage.evaluate(() => localStorage.getItem("ob-party-origin-migrated")), null);
    // The old origin remembers the migration and redirects without a payload.
    const flag = await context.newPage();
    await flag.goto(older.url + "/kings");
    await flag.waitForURL((u) => u.origin === newer.url && u.pathname === "/kings");
    assert.equal(new URL(flag.url()).hash, "");
    assert.equal(await flag.evaluate(() => localStorage.getItem("flychess-boards-v2")), "newer");

    // Share hash from the old origin survives and is imported on the new origin.
    const code = await encodeShare({ v: 1, cat: "multi", name: "搬移分享", board: Array.from({ length: 50 }, () => ({ text: "任務", label: "" })), dice: true });
    const shareCtx = await browser.newContext();
    const sharePage = await shareCtx.newPage();
    const reg = await shareCtx.request.post(newer.url + "/api/register", { data: { username: "migrateuser", password: "password123", nickname: "搬移" } });
    assert.equal(reg.status(), 200);
    await sharePage.goto(newer.url + "/");
    await sharePage.evaluate(() => localStorage.setItem("kings-game-adult-ok", "yes"));
    await seed(sharePage, older.url);
    await sharePage.evaluate(() => localStorage.setItem("party-version-order-v1", "order-old"));
    await sharePage.goto(older.url + "/flychess#share=" + code);
    await sharePage.waitForURL((u) => u.origin === newer.url && u.pathname === "/flychess");
    await sharePage.waitForTimeout(1500);
    assert.equal(await sharePage.evaluate(() => localStorage.getItem("kings-game-adult-ok")), "yes");
    const body = await sharePage.locator("body").innerText();
    assert.match(body, /搬移分享/);
    assert.doesNotMatch(sharePage.url(), /migrate=/);

    // Large data goes through POST /migrate-import.
    const bigCtx = await browser.newContext();
    const big = await bigCtx.newPage();
    await seed(big, older.url);
    await big.evaluate(() => {
      let s = "";
      for (let i = 0; i < 12000; i++) s += Math.random().toString(36).slice(2);
      localStorage.setItem("flychess-boards-v2", s);
      localStorage.setItem("kings-game-adult-ok", "yes");
    });
    const posted = big.waitForRequest((r) => r.method() === "POST" && r.url().startsWith(newer.url + "/migrate-import"));
    await big.goto(older.url + "/balddice");
    await posted;
    await big.waitForURL((u) => u.origin === newer.url && u.pathname === "/balddice");
    const bigLen = await big.evaluate(() => (localStorage.getItem("flychess-boards-v2") || "").length);
    assert.ok(bigLen > 30000, "large value imported, got " + bigLen);
    assert.equal(await big.evaluate(() => localStorage.getItem("kings-game-adult-ok")), "yes");
  } finally {
    await browser.close();
    await older.runtime.close();
    await newer.runtime.close();
  }
});

test("migrate payload round-trips through deflate-raw", () => {
  const payload = JSON.stringify({ v: 1, items: { a: "測試" } });
  const packed = zlib.deflateRawSync(Buffer.from(payload));
  assert.equal(zlib.inflateRawSync(packed).toString(), payload);
});
