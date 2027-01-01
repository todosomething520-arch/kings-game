
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "/usr/local/lib/pnpm/5/.pnpm/playwright-core@1.59.1/node_modules/playwright-core/index.mjs";
import { createServerApp } from "../server.js";

let servedBuild = "initial-build";
test("new version notice waits during play, can be postponed, and reloads with cache busting", async () => {
  const runtime = createServerApp({ dataDir: fs.mkdtempSync(path.join(os.tmpdir(), "kg-update-")), sessionSecret: "update-secret", env: {}, buildId: () => servedBuild || "initial-build" });
  let browser;
  try {
    await new Promise(r => runtime.httpServer.listen(0, "127.0.0.1", r));
    const url = "http://127.0.0.1:" + runtime.httpServer.address().port;
    browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
    const context = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, serviceWorkers: "block" });
    assert.equal((await context.request.post(url + "/api/register", { data: { username: "updatetest", password: "updatetest-password", nickname: "阿光" } })).status(), 200);
    await context.addInitScript(() => localStorage.setItem("kings-game-adult-ok", "yes"));
    const version = await context.request.get(url + "/version.json");
    assert.equal(version.status(), 200);
    assert.match(version.headers()["cache-control"], /no-store/);
    const initial = (await version.json()).build;
    assert.ok(initial);

    let current = initial;
    let serveNewHtml = false;
    let checks = 0;
    await context.route("**/version.json*", route => {
      checks++;
      return route.fulfill({ json: { build: current }, headers: { "Cache-Control": "no-store" } });
    });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    const L = id => page.locator('[data-testid="' + id + '"]');
    await page.goto(url + "/kings");
    await page.waitForFunction(() => window.App && App.user() && window.SiteUpdate);
    assert.equal(await page.locator('meta[name="app-build"]').getAttribute("content"), initial);
    assert.equal(await L("site-update-banner").count(), 0);

    await L("shell-start-kings").click();
    await L("shell-play-kings").click();
    await L("kings-court").waitFor();

    current = "new-build-1";
    let before = checks;
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await page.waitForTimeout(100);
    if (checks === before) {
      await page.waitForTimeout(1100);
      await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    }
    await L("site-update-dot").waitFor();
    assert.equal(await L("site-update-banner").count(), 0, "no banner over gameplay");

    await L("kings-back-setup").click();
    await L("shell-setup-kings").waitFor();
    assert.equal(await L("site-update-banner").count(), 0);
    await L("shell-back-kings").click();
    await L("site-update-banner").waitFor();
    const text = await L("site-update-banner").innerText();
    assert.match(text, /🔔 有新版本上線了/);
    assert.match(text, /點『立即更新』就會重新載入，遊戲進度不會影響你的設定/);
    assert.equal(await L("site-update-dot").count(), 0);
    if (process.env.UPDATE_SHOT) await page.screenshot({ path: "/workspace/update-banner.png" });

    await L("site-update-later").click();
    assert.equal(await L("site-update-banner").count(), 0);
    await page.evaluate(() => SiteUpdate.check(true));
    assert.equal(await L("site-update-banner").count(), 0, "postponed version stays hidden");

    current = "new-build-2";
    await page.waitForTimeout(1100);
    before = checks;
    await page.evaluate(() => window.dispatchEvent(new Event("pageshow")));
    await L("site-update-banner").waitFor();
    assert.ok(checks > before);

    // If the home-screen app reloads an old page, explain how to restart it.
    await Promise.all([page.waitForNavigation({ waitUntil: "load" }), L("site-update-now").click()]);
    await L("site-update-fallback").waitFor();
    assert.equal(await L("site-update-fallback").innerText(), "若還是舊畫面：把 App 從多工畫面滑掉再重開");
    assert.ok(!(new URL(page.url())).searchParams.has("_v"), "cache-busting parameter is cleaned from the URL");

    serveNewHtml = true;
    servedBuild = current;
    await page.evaluate(() => {
      sessionStorage.removeItem("sw-test-log");
      const log = value => {
        const items = JSON.parse(sessionStorage.getItem("sw-test-log") || "[]");
        items.push(value);
        sessionStorage.setItem("sw-test-log", JSON.stringify(items));
      };
      Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: {
        getRegistrations: async () => [{
          update: async () => log("update"),
          waiting: { postMessage: message => log(message.type) },
        }],
      } });
    });
    const request = page.waitForRequest(r => r.isNavigationRequest() && new URL(r.url()).searchParams.has("_v"));
    await Promise.all([page.waitForNavigation({ waitUntil: "load" }), L("site-update-now").click()]);
    assert.match(new URL((await request).url()).searchParams.get("_v"), /^new-build-2-/);
    await page.waitForFunction(() => document.querySelector('meta[name="app-build"]')?.content === "new-build-2");
    await L("shell-menu-kings").waitFor();
    await page.evaluate(() => SiteUpdate.check(true));
    assert.equal(await L("site-update-banner").count(), 0);
    assert.equal(await page.evaluate(() => localStorage.getItem("kings-game-adult-ok")), "yes");
    assert.deepEqual(await page.evaluate(() => JSON.parse(sessionStorage.getItem("sw-test-log") || "[]")), ["update", "SKIP_WAITING"]);
    assert.deepEqual(errors, []);
  } finally {
    if (browser) await browser.close();
    runtime.httpServer.close();
  }
});
