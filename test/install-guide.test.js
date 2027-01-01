import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { chromium } from "/usr/local/lib/pnpm/5/.pnpm/playwright-core@1.59.1/node_modules/playwright-core/index.mjs";
import { createServerApp } from "../server.js";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const LINE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari/604.1 Line/14.18.0";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36";
const KEY = "a2hs-dismissed-v1";
const SHOTS = process.env.A2HS_SCREENSHOTS === "1";

function hostGet(url, host) {
  return new Promise((resolve, reject) => {
    http.get(url, { headers: { host } }, res => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", c => body += c);
      res.on("end", () => resolve({ status: res.statusCode, type: res.headers["content-type"], body }));
    }).on("error", reject);
  });
}

test("home-screen guide, browser variants, dismissal and manifest", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "kg-a2hs-"));
  const runtime = createServerApp({ dataDir, sessionSecret: "a2hs-secret", env: { REDIRECT_OLD_HOST_TO: "https://partygame.ob-taiwan.com" } });
  await new Promise(r => runtime.httpServer.listen(0, "127.0.0.1", r));
  const url = "http://127.0.0.1:" + runtime.httpServer.address().port;
  const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome" });

  async function open(userAgent, opts = {}) {
    const context = await browser.newContext({ viewport: { width: opts.width || 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent });
    await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    await context.addInitScript(({ adult, standalone }) => {
      if (!sessionStorage.getItem("test-seeded")) {
        if (adult) localStorage.setItem("kings-game-adult-ok", "yes");
        localStorage.setItem("existing-format-test", '{"keep": [1, 2]}');
        sessionStorage.setItem("test-seeded", "1");
      }
      if (standalone === "navigator") Object.defineProperty(navigator, "standalone", { value: true });
      if (standalone === "display") {
        const original = window.matchMedia.bind(window);
        window.matchMedia = q => q === "(display-mode: standalone)"
          ? { matches: true, media: q, addEventListener() {}, removeEventListener() {} }
          : original(q);
      }
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async text => { window.__copied = text; } } });
    }, { adult: opts.adult !== false, standalone: opts.standalone || "" });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.goto(url + (opts.path || "/"));
    await page.waitForFunction(() => document.querySelector("#view") && !document.querySelector("#view .boot"));
    await page.waitForTimeout(100);
    return { context, page, errors };
  }
  const banner = p => p.getByTestId("a2hs-banner");
  const sheet = p => p.getByTestId("a2hs-sheet");
  const shot = async (p, name) => {
    if (SHOTS) {
      await p.waitForTimeout(300);
      await p.screenshot({ path: "/workspace/a2hs-" + name + ".png" });
    }
  };

  try {
    for (const host of ["127.0.0.1", "kings-game.onrender.com"]) {
      const m = await hostGet(url + "/manifest.webmanifest", host);
      assert.equal(m.status, 200);
      assert.match(m.type, /application\/manifest\+json/);
      const data = JSON.parse(m.body);
      assert.equal(data.name, "OB-PARTY GAME");
      assert.equal(data.start_url, "/");
      assert.equal(data.display, "standalone");
      assert.equal(data.theme_color, "#09060f");
      assert.equal(data.background_color, "#09060f");
      for (const icon of data.icons) {
        const res = await fetch(url + icon.src);
        assert.equal(res.status, 200);
        assert.match(res.headers.get("content-type"), /image\/png/);
      }
    }

    {
      const { context, page, errors } = await open(IPHONE);
      await banner(page).waitFor({ state: "visible" });
      assert.match(await banner(page).innerText(), /加到主畫面/);
      assert.match(await banner(page).innerText(), /像 App 一樣快速開啟 OB-PARTY GAME/);
      assert.equal(await page.getByTestId("a2hs-icon").getAttribute("src"), "/apple-touch-icon.png?v=3");
      await page.waitForFunction(() => {
        const img = document.querySelector('[data-testid="a2hs-icon"]');
        return img && img.complete && img.naturalWidth === 180;
      });
      assert.equal(await page.locator('link[rel="apple-touch-icon"]').getAttribute("href"), "/apple-touch-icon.png?v=3");
      assert.equal(await page.locator('link[rel="manifest"]').getAttribute("href"), "/manifest.webmanifest?v=3");
      assert.equal(await page.locator('meta[name="apple-mobile-web-app-title"]').getAttribute("content"), "OB-PARTY GAME");
      await shot(page, "iphone-banner");

      const header = await page.getByTestId("cs-btn").boundingBox();
      const box = await banner(page).boundingBox();
      assert.ok(header.y + header.height < box.y);
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await page.waitForTimeout(100);
      const support = await page.getByTestId("cs-home").boundingBox();
      const box2 = await banner(page).boundingBox();
      assert.ok(support.y + support.height <= box2.y, "home support button can scroll above banner");
      await page.evaluate(() => window.scrollTo(0, 0));

      await page.getByTestId("a2hs-install").click();
      await sheet(page).waitFor({ state: "visible" });
      assert.match(await sheet(page).innerText(), /將 OB-PARTY GAME 加到主畫面/);
      assert.equal(await sheet(page).locator(".a2hs-steps li").count(), 3);
      assert.equal(await sheet(page).locator(".a2hs-share").count(), 1);
      assert.match(await sheet(page).innerText(), /選擇「加入主畫面」/);
      assert.match(await sheet(page).innerText(), /點擊「新增」即完成/);
      assert.equal(await sheet(page).locator(".a2hs-arrow").isVisible(), true);
      await shot(page, "iphone-sheet");
      await page.evaluate(() => window.scrollTo(0, 200));
      assert.ok(await page.evaluate(() => window.scrollY > 0), "sheet does not lock page scrolling");

      const before = Date.now();
      await page.getByTestId("a2hs-done").click();
      const until = Number(await page.evaluate(k => localStorage.getItem(k), KEY));
      assert.ok(until >= before + 7 * 86400000 && until <= Date.now() + 7 * 86400000);
      assert.equal(await banner(page).isVisible(), false);
      assert.equal(await page.evaluate(() => localStorage.getItem("existing-format-test")), '{"keep": [1, 2]}');
      await page.reload();
      await page.getByTestId("party-lobby").waitFor();
      assert.equal(await banner(page).isVisible(), false);

      await page.evaluate(k => localStorage.setItem(k, String(Date.now() - 1)), KEY);
      await page.reload();
      await banner(page).waitFor({ state: "visible" });

      await page.evaluate(() => {
        const link = document.createElement("link");
        link.rel = "apple-touch-icon";
        document.querySelector('link[rel="apple-touch-icon"]').remove();
        link.href = "/icon-192.png";
        document.head.appendChild(link);
        window.dispatchEvent(new Event("pageshow"));
      });
      assert.equal(await page.getByTestId("a2hs-icon").getAttribute("src"), "/icon-192.png");

      await page.getByTestId("cs-btn").click();
      await page.locator("#cs-panel").waitFor({ state: "visible" });
      assert.equal(await banner(page).isVisible(), false);
      await page.locator("[data-cs-close]").click();
      await banner(page).waitFor({ state: "visible" });

      await page.locator("#login-btn").click();
      await page.getByTestId("login-view").waitFor();
      await banner(page).waitFor({ state: "hidden" });
      await page.getByRole("button", { name: "先回大廳看看" }).click();
      await banner(page).waitFor({ state: "visible" });

      await page.getByTestId("a2hs-close").click();
      assert.equal(await banner(page).isVisible(), false);
      assert.ok(Number(await page.evaluate(k => localStorage.getItem(k), KEY)) > Date.now());
      assert.deepEqual(errors, []);
      await context.close();
    }

    {
      const { context, page, errors } = await open(LINE);
      await page.getByTestId("a2hs-install").click();
      assert.match(await sheet(page).innerText(), /用 Safari 開啟/);
      await shot(page, "line-sheet");
      await page.getByRole("button", { name: "複製網址" }).click();
      assert.equal(await page.evaluate(() => window.__copied), url + "/");
      assert.match(await sheet(page).innerText(), /已複製網址/);
      assert.deepEqual(errors, []);
      await context.close();
    }

    {
      const { context, page, errors } = await open(ANDROID + " [FBAN/FB4A;FBAV/480.0]");
      await page.getByTestId("a2hs-install").click();
      assert.match(await sheet(page).innerText(), /用 Chrome 開啟/);
      assert.deepEqual(errors, []);
      await context.close();
    }

    {
      const { context, page, errors } = await open(ANDROID, { width: 320 });
      await banner(page).waitFor({ state: "visible" });
      const box = await banner(page).boundingBox();
      assert.ok(box.x >= 0 && box.x + box.width <= 320);
      await page.getByTestId("a2hs-install").click();
      assert.match(await sheet(page).innerText(), /⋮/);
      assert.match(await sheet(page).innerText(), /安裝應用程式/);
      await shot(page, "android-fallback-sheet");
      await context.close();
      assert.deepEqual(errors, []);
    }

    {
      const { context, page, errors } = await open(ANDROID);
      await page.evaluate(() => {
        const e = new Event("beforeinstallprompt", { cancelable: true });
        e.prompt = async () => { window.__prompted = true; };
        e.userChoice = Promise.resolve({ outcome: "accepted" });
        window.dispatchEvent(e);
      });
      await page.getByTestId("a2hs-install").click();
      assert.equal(await page.evaluate(() => window.__prompted), true);
      await banner(page).waitFor({ state: "hidden" });
      assert.equal(await sheet(page).isVisible(), false);
      assert.deepEqual(errors, []);
      await context.close();
    }

    for (const opts of [{ standalone: "navigator" }, { standalone: "display" }, { path: "/login" }, { adult: false }]) {
      const { context, page, errors } = await open(IPHONE, opts);
      assert.equal(await banner(page).isVisible(), false, JSON.stringify(opts));
      assert.deepEqual(errors, []);
      await context.close();
    }
  } finally {
    await browser.close();
    await runtime.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
