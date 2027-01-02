import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import crypto from "node:crypto";
import { chromium } from "/usr/local/lib/pnpm/5/.pnpm/playwright-core@1.59.1/node_modules/playwright-core/index.mjs";
import { createServerApp } from "../server.js";

test("browser records all four games and shows the admin playtime dashboard", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kg-playtime-"));
  let runtime, browser;
  try {
    // Precreate an admin so the server can grant it admin access at startup.
    const { createAuth } = await import("../lib/auth.js");
    const auth = createAuth({ dataDir: dir, secret: "playtime-secret" });
    const admin = auth.register({ username: "ptimeadmin", password: "password123", nickname: "管理員" });
    const member = auth.register({ username: "ptimemember", password: "password123", nickname: "小雨" });
    runtime = createServerApp({ dataDir: dir, sessionSecret: "playtime-secret", env: { ADMIN_USER_IDS: admin.id, OFFICIAL_STORE_MEMORY: "1" } });
    await new Promise(r => runtime.httpServer.listen(0, "127.0.0.1", r));
    const url = "http://127.0.0.1:" + runtime.httpServer.address().port;
    browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });

    async function login(username) {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: "block", acceptDownloads: true });
      await context.addInitScript(() => localStorage.setItem("kings-game-adult-ok", "yes"));
      if (username) assert.equal((await context.request.post(url + "/api/login", { data: { username, password: "password123" } })).status(), 200);
      const page = await context.newPage();
      page.setDefaultTimeout(8000);
      page.on("pageerror", e => errors.push(e.message));
      return { context, page };
    }
    const errors = [];
    const { context, page } = await login("ptimemember");
    const adminBrowser = await login("ptimeadmin");
    const read = async () => {
      const r = await adminBrowser.context.request.get(url + "/api/admin/playtime?range=all");
      assert.equal(r.status(), 200);
      return r.json();
    };
    const L = id => page.locator('[data-testid="' + id + '"]');
    for (const game of ["kings", "truth", "flychess", "balddice"]) {
      await page.goto(url + "/" + game);
      await page.waitForFunction(() => window.GameShell && window.App && App.user() && window.OBPlaytime);
      assert.equal(await page.evaluate(() => App.playtimeScreen().game), "");
      await L("shell-start-" + game).click();
      if (await L("shell-count-3").isVisible()) await L("shell-count-3").click();
      if (await L("shell-level-lv1").count()) await L("shell-level-lv1").click();
      await L("shell-play-" + game).click();
      await page.waitForFunction(g => App.playtimeScreen().game === g, game);
      await page.waitForTimeout(1100);
      await page.evaluate(() => { App.repaint(); App.repaint(); });
      await page.evaluate(() => App.showHome());
      await page.waitForTimeout(150);
    }
    await page.evaluate(() => OBPlaytime.flush());
    await page.waitForTimeout(300);

    let d = await read();
    for (const game of ["kings", "truth", "flychess", "balddice"]) {
      const row = d.rows.find(r => r.actor === "u:" + member.id && r.game === game);
      assert.ok(row, "missing " + game + " " + JSON.stringify(d.rows));
      assert.equal(row.sessions, 1, game + " sessions");
      assert.ok(row.ms >= 900 && row.ms < 15000, game + " time " + row.ms);
    }

    // Guest uses the existing visitor id.
    const guest = await login("");
    await guest.context.request.post(url + "/api/stats/playtime", { data: {
      visitor: "b".repeat(32), id: crypto.randomBytes(16).toString("hex"), account: "", sentAt: Date.now(),
      entries: [{ game: "kings", day: new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10), ms: 61000, sessions: 1, last: Date.now() }],
    } });
    assert.equal((await guest.context.request.get(url + "/api/admin/playtime")).status(), 403);

    const a = adminBrowser.page;
    await a.goto(url + "/admin");
    const section = a.locator('[data-testid="admin-playtime"]');
    await section.locator('[data-testid="playtime-table"]').waitFor();
    const memberRow = section.locator('[data-pt-actor="u:' + member.id + '"]');
    assert.match(await memberRow.innerText(), /小雨/);
    assert.match(await memberRow.innerText(), /帳號密碼/);
    assert.match(await section.locator('[data-pt-actor="guests"]').innerText(), /訪客/);
    await section.locator("[data-pt-sort]").click();
    assert.equal(await section.locator("thead th").nth(1).getAttribute("aria-sort"), "ascending");
    await section.locator("[data-pt-sort]").click();
    await section.locator("[data-pt-guests]").click();
    assert.equal(await section.locator(".pt-guest").count(), 1);
    for (const range of ["today", "30", "all", "7"]) {
      const response = a.waitForResponse(r => r.url().includes("/api/admin/playtime?range=" + range));
      await section.locator('[data-pt-range="' + range + '"]').click();
      assert.equal((await response).status(), 200);
      await section.locator('[data-testid="playtime-table"]').waitFor();
    }
    await memberRow.locator("[data-pt-detail]").click();
    await section.locator("[data-pt-day]").waitFor();
    const downloadPromise = a.waitForEvent("download");
    await section.locator("[data-pt-csv]").click();
    const download = await downloadPromise;
    const csv = fs.readFileSync(await download.path(), "utf8");
    assert.match(csv, /小雨/);
    assert.match(csv, /各遊戲合計/);
    assert.ok(await a.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    assert.deepEqual(errors, []);
  } finally {
    if (browser) await browser.close();
    if (runtime) await runtime.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("tracker excludes hidden and idle time, splits midnight and retries failed batches", async () => {
  let now = Date.parse("2027-01-10T15:59:00Z"); // 23:59 in Taipei
  const listeners = {};
  const on = prefix => (type, fn) => { (listeners[prefix + type] ||= []).push(fn); };
  const fire = (prefix, type, event = {}) => { for (const fn of listeners[prefix + type] || []) fn(event); };
  let screen = { game: "", account: "member" };
  let fail = false;
  const sent = [], beacons = [];
  class FakeDate extends Date {
    constructor(...args) { super(...(args.length ? args : [now])); }
    static now() { return now; }
  }
  const document = { visibilityState: "visible", addEventListener: on("d:") };
  const window = {
    crypto: crypto.webcrypto,
    OBStats: { visitor: () => "a".repeat(32) },
    addEventListener: on("w:"),
  };
  const context = {
    window, OBStats: window.OBStats, document, Date: FakeDate, Map, Set, Array, Uint8Array, Math, JSON, String, Number, Boolean, Blob, Promise, console,
    setInterval: () => 1, clearInterval() {}, setTimeout, clearTimeout,
    navigator: { sendBeacon(url, blob) { beacons.push({ url, blob }); return true; } },
    async fetch(url, init) {
      sent.push(JSON.parse(init.body));
      if (fail) throw new Error("offline");
      return { ok: true, status: 204 };
    },
  };
  vm.runInNewContext(fs.readFileSync(new URL("../public/js/playtime.js", import.meta.url), "utf8"), context);
  const pt = window.OBPlaytime;
  pt.attach(() => screen);
  const advance = ms => { now += ms; };
  const flush = async () => { await pt.flush(); await new Promise(r => setTimeout(r, 0)); };

  advance(10000); // lobby
  screen = { game: "kings", account: "member" }; pt.sync();
  advance(120000); // crosses midnight
  await flush();
  let entries = sent.flatMap(s => s.entries);
  assert.deepEqual(entries.filter(e => e.ms).map(e => [e.day, e.ms]), [["2027-01-10", 50000], ["2027-01-11", 70000]]);

  sent.length = 0;
  document.visibilityState = "hidden"; fire("d:", "visibilitychange");
  advance(60000);
  document.visibilityState = "visible"; fire("d:", "visibilitychange");
  await flush();
  assert.equal(sent.flatMap(s => s.entries).reduce((n, e) => n + e.ms, 0), 0);

  sent.length = 0;
  advance(20 * 60000);
  await flush();
  assert.equal(sent.flatMap(s => s.entries).reduce((n, e) => n + e.ms, 0), 5 * 60000);

  sent.length = 0;
  fire("d:", "pointerdown");
  advance(15000);
  fail = true;
  await flush();
  assert.equal(sent.length, 1);
  const failedId = sent[0].id;
  fail = false;
  await flush();
  assert.equal(sent[1].id, failedId);
  assert.equal(sent[1].entries[0].ms, 15000);

  advance(5000);
  fire("w:", "pagehide");
  assert.equal(beacons.at(-1).url, "/api/stats/playtime");
  const beacon = JSON.parse(await beacons.at(-1).blob.text());
  assert.equal(beacon.entries[0].ms, 5000);
});
