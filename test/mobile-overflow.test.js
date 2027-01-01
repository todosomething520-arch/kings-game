
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "/usr/local/lib/pnpm/5/.pnpm/playwright-core@1.59.1/node_modules/playwright-core/index.mjs";
import { createServerApp } from "../server.js";

test("all games fit narrow mobile screens without horizontal overflow or input auto-zoom", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "kg-overflow-"));
  const runtime = createServerApp({ dataDir, sessionSecret: "overflow-secret", env: {} });
  let browser;
  const failures = [];
  try {
    await new Promise(r => runtime.httpServer.listen(0, "127.0.0.1", r));
    const url = "http://127.0.0.1:" + runtime.httpServer.address().port;
    browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
    const first = await browser.newContext();
    assert.equal((await first.request.post(url + "/api/register", { data: { username: "overflow", password: "overflow-password", nickname: "測試" } })).status(), 200);
    const state = await first.storageState();
    await first.close();
    for (const width of [320, 375, 390]) {
      const context = await browser.newContext({ viewport: { width, height: 812 }, isMobile: true, hasTouch: true, serviceWorkers: "block", storageState: state });
      await context.addInitScript(() => {
        localStorage.setItem("kings-game-adult-ok", "yes");
        if (!sessionStorage.getItem("overflow-seed")) {
          sessionStorage.setItem("overflow-seed", "1");
          localStorage.setItem("flychess-pairing-rules-v1", JSON.stringify({ forbidMM: false, forbidMF: false, forbidFF: false, multi: true }));
        }
      });
      const page = await context.newPage();
      page.setDefaultTimeout(10000);
      const errors = [];
      page.on("pageerror", e => errors.push(e.message));
      const L = id => page.locator('[data-testid="' + id + '"]');
      const go = async g => { await page.goto(url + "/" + g, { waitUntil: "load" }); await page.waitForFunction(() => window.GameShell && window.App && App.user()); };
      const check = async label => {
        const d = await page.evaluate(() => {
          const w = innerWidth;
          const offenders = [...document.querySelectorAll("body *")].filter(el => {
            const b = el.getBoundingClientRect();
            if (!b.width || (b.right <= w + 1 && b.left >= -1)) return false;
            for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
              const cs = getComputedStyle(p);
              if (["hidden", "clip", "auto", "scroll"].includes(cs.overflowX)) return false;
            }
            return true;
          }).slice(0, 12).map(el => {
            const b = el.getBoundingClientRect();
            return el.tagName.toLowerCase() + "." + String(el.className).slice(0, 60) + " [" + Math.round(b.left) + "," + Math.round(b.right) + "] " + (el.textContent || "").trim().slice(0, 30);
          });
          const small = [...document.querySelectorAll("input,select,textarea")].filter(el => !["checkbox", "radio", "range", "hidden", "button", "submit", "color", "file"].includes(el.type) && parseFloat(getComputedStyle(el).fontSize) < 16).map(el => el.tagName + "." + el.className + ":" + getComputedStyle(el).fontSize);
          return { scroll: document.scrollingElement.scrollWidth, w, x: scrollX, offenders, small };
        });
        if (process.env.OVERFLOW_DEBUG) console.log(width, label, JSON.stringify(d));
        if (d.scroll > d.w || d.offenders.length || d.small.length) failures.push(width + " " + label + ": " + JSON.stringify(d));
      };
      const names = ["ABCDEFGHIJKL", "小秘書小秘書小秘書小秘書", "MMMMMMMMMMMM", "呀呀呀呀呀呀呀呀呀呀呀呀", "WWWWWWWWWWWW", "長名字玩家六號長名字玩", "123456789012", "玩家八號長名字測試文字"];

      for (const g of ["kings", "truth", "flychess", "balddice"]) {
        await go(g);
        await L("shell-menu-" + g).waitFor();
        await check(g + " menu");
        await L("shell-start-" + g).click();
        await L("shell-setup-" + g).waitFor();
        if (g === "kings") {
          await L("shell-count-8").click();
          for (let i = 0; i < 8; i++) await L("shell-player-" + i).fill(names[i]);
          await L("shell-level-obhot").click();
        }
        await L("shell-player-0").focus();
        await check(g + " setup focused");
        await L("shell-player-0").blur();
        await check(g + " setup blurred");
        await L("shell-play-" + g).click();
        if (g === "kings") {
          await L("kings-court").waitFor();
          await check("kings court");
          await page.evaluate(() => {
            // Force the last eligible option, which is 所有人 when multi is enabled.
            Solo.courtPickPair = function () {
              const players = this.courtPlayers();
              const receivers = players.map((_, i) => i).slice(1);
              return { doer: 0, receiver: receivers[0], receivers, kind: "all", label: "所有人（" + receivers.map(i => players[i].name).join("、") + "）" };
            };
          });
          await L("kings-order").click();
          await L("kings-dice-roll").waitFor();
          await check("kings dice rolling");
          await L("kings-decree").waitFor();
          await page.waitForTimeout(350);
          await check("kings decree");
          assert.match(await L("kings-pair").innerText(), /所有人/);
          if (width === 375 && process.env.OVERFLOW_SHOT) await page.screenshot({ path: "/workspace/fix-overflow-kings.png", fullPage: true });
          await page.evaluate(() => {
            Solo.model.courtTask = "很長的題目" + "LONGUNBROKEN".repeat(12);
            App.repaint();
          });
          await check("kings long task");
          await L("pm-gear").click();
          await L("pm-adjust-level").click();
          await check("kings gear");
          await page.locator('[data-action="pm-gear-close"]').last().click();
          await L("kings-done").click();
          await L("kings-history").click();
          await L("kings-history-dialog").waitFor();
          await check("kings history");
        } else if (g === "truth") {
          await L("tod-truth").waitFor();
          await check("truth choose");
          await L("tod-dare").click();
          await L("tod-card").waitFor();
          await check("truth card");
        } else {
          await L("pm-gear").waitFor();
          await page.waitForTimeout(200);
          await check(g + " play");
          if (g === "flychess") await L("fly-play").waitFor();
          else assert.equal(await page.evaluate(() => Bald.screen), "play");
          const roll = g === "flychess" ? L("fly-roll") : page.getByRole("button", { name: "擲骰", exact: true }).first();
          if (await roll.isVisible().catch(() => false) && await roll.isEnabled().catch(() => false)) {
            await roll.click();
            await page.waitForTimeout(200);
            await check(g + " rolling");
            await page.waitForTimeout(1200);
            await check(g + " after roll");
          }
        }
      }
      if (!process.env.OVERFLOW_DEBUG) {
        const viewport = await page.locator('meta[name="viewport"]').getAttribute("content");
        assert.equal(viewport, "width=device-width, initial-scale=1, viewport-fit=cover");
        const sticky = await page.evaluate(() => ({
          top: getComputedStyle(document.querySelector(".topbar")).position,
          stage: getComputedStyle(document.querySelector(".stage")).overflowX,
          body: getComputedStyle(document.body).overflowX,
        }));
        assert.equal(sticky.top, "sticky");
        assert.ok(!["hidden", "auto", "scroll"].includes(sticky.stage), "stage overflow would break sticky");
        const reset = await page.evaluate(async () => {
          const calls = [];
          const original = window.scrollTo;
          const x = Object.getOwnPropertyDescriptor(window, "scrollX");
          const vv = window.visualViewport;
          try {
            window.scrollTo = (left, top) => calls.push([left, top]);
            Object.defineProperty(window, "scrollX", { configurable: true, value: 20 });
            Object.defineProperty(vv, "scale", { configurable: true, value: 2 });
            window.dispatchEvent(new Event("orientationchange"));
            MobileFit.reset();
            const zoomed = calls.length;
            Object.defineProperty(vv, "scale", { configurable: true, value: 1 });
            MobileFit.reset();
            return { zoomed, calls, y: window.scrollY };
          } finally {
            window.scrollTo = original;
            if (x) Object.defineProperty(window, "scrollX", x); else delete window.scrollX;
            delete vv.scale;
          }
        });
        assert.equal(reset.zoomed, 0, "pinch zoom must not reset the viewport");
        assert.deepEqual(reset.calls[0], [0, reset.y]);
      }
      assert.deepEqual(errors, []);
      await context.close();
    }
    assert.deepEqual(failures, []);
  } finally {
    if (browser) await browser.close();
    runtime.httpServer.close();
  }
});
