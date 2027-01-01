import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "/usr/local/lib/pnpm/5/.pnpm/playwright-core@1.59.1/node_modules/playwright-core/index.mjs";
import { createServerApp } from "../server.js";

test("play screens keep the same layout throughout every round", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "kg-stable-"));
  const runtime = createServerApp({ dataDir, sessionSecret: "stable-secret", env: {} });
  let browser;
  try {
    await new Promise(r => runtime.httpServer.listen(0, "127.0.0.1", r));
    const url = "http://127.0.0.1:" + runtime.httpServer.address().port;
    browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
    const first = await browser.newContext();
    assert.equal((await first.request.post(url + "/api/register", { data: { username: "stable", password: "stable-password", nickname: "小秘書" } })).status(), 200);
    const state = await first.storageState();
    await first.close();

    for (const [width, height] of [[390, 844], [375, 667]]) {
      const context = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, serviceWorkers: "block", storageState: state });
      await context.addInitScript(() => localStorage.setItem("kings-game-adult-ok", "yes"));
      const page = await context.newPage();
      page.setDefaultTimeout(10000);
      const errors = [];
      page.on("pageerror", e => errors.push(e.message));
      const L = id => page.locator('[data-testid="' + id + '"]');
      const primary = page.locator("[data-stable-primary]");

      const go = async game => {
        await page.goto(url + "/" + game, { waitUntil: "load" });
        await page.waitForFunction(() => window.GameShell && window.App && App.user());
        await L("shell-start-" + game).click();
      };
      const start = async game => {
        await go(game);
        await L("shell-play-" + game).click();
        await L("pm-gear").waitFor();
      };

      const tracker = (game, diceSelector = ".stable-dice") => {
        const records = [];
        const selectors = {
          stage: game === "flychess" ? '[data-testid="fly-banner"]' : '[data-testid="stable-stage"]',
          players: game === "flychess" ? '[data-testid="fly-task-who"]' : '[data-testid="stable-players"]',
          dice: diceSelector,
          task: ".stable-task",
          primary: "[data-stable-primary]",
          secondary: ".stable-secondary",
        };
        return async (label, screenshot) => {
          const data = await page.evaluate(selectors => {
            const boxes = {};
            const missing = [];
            for (const [key, selector] of Object.entries(selectors)) {
              const all = document.querySelectorAll(selector);
              if (all.length !== 1) { missing.push(key + ":" + all.length); continue; }
              const r = all[0].getBoundingClientRect();
              boxes[key] = { x: r.x, y: r.y, width: r.width, height: r.height, bottom: r.bottom, right: r.right };
            }
            const root = document.querySelector(".stable-play, .stable-fly");
            const backdrop = root ? [root, ...root.querySelectorAll("*")].filter(el => {
              const cs = getComputedStyle(el);
              return cs.backdropFilter && cs.backdropFilter !== "none";
            }).length : 0;
            return {
              boxes, missing, backdrop,
              scrollHeight: document.documentElement.scrollHeight,
              scrollWidth: document.documentElement.scrollWidth,
              header: (() => { const r = document.querySelector("#pm-play-chrome").getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; })(),
            };
          }, selectors);
          const name = width + "x" + height + " " + game + " " + label;
          assert.deepEqual(data.missing, [], name + " missing regions");
          if (!records.length) records.push({ label, data });
          const base = records[0];
          for (const key of Object.keys(selectors)) {
            for (const prop of ["x", "y", "width", "height"]) {
              assert.ok(Math.abs(data.boxes[key][prop] - base.data.boxes[key][prop]) <= 1,
                name + " " + key + "." + prop + " changed: " + JSON.stringify({ [base.label]: base.data.boxes[key], [label]: data.boxes[key] }));
            }
            const b = data.boxes[key];
            assert.ok(b.width > 0 && b.height > 0, name + " " + key + " is visible");
            assert.ok(b.x >= -1 && b.y >= -1 && b.right <= width + 1 && b.bottom <= height + 1,
              name + " " + key + " outside viewport: " + JSON.stringify(b));
          }
          data.header.forEach((v, i) => assert.ok(Math.abs(v - base.data.header[i]) <= 1, name + " header moved"));
          assert.ok(data.scrollHeight <= height + 1, name + " page scrolls vertically: " + data.scrollHeight);
          assert.ok(data.scrollWidth <= width + 1, name + " page scrolls horizontally");
          assert.equal(data.backdrop, 0, name + " backdrop-filter");
          if (screenshot && process.env.STABLE_SHOTS) {
            if (label !== "rolling") await page.waitForTimeout(160);
            await page.screenshot({ path: screenshot });
          }
          return data;
        };
      };

      // 國王
      await go("kings");
      await L("shell-count-3").click();
      for (const [i, n] of ["小秘書", "呀呀", "豆子"].entries()) await L("shell-player-" + i).fill(n);
      await L("shell-level-lv1").click();
      await L("shell-play-kings").click();
      await L("kings-court").waitFor();
      await page.evaluate(() => {
        Solo.courtPickPair = function () { return { doer: 0, receiver: 1, receivers: [1], kind: "single", label: "呀呀" }; };
        window.__stableFrame = document.querySelector('[data-testid="stable-stage"]');
      });
      let snap = tracker("kings", '[data-testid="kings-dice"]');
      assert.match(await L("stable-task").innerText(), /按國王下令抽聖旨/);
      assert.equal((await primary.innerText()).trim(), "國王下令");
      await snap("court", width === 390 ? "/workspace/stable-court.png" : "");
      await primary.click();
      await L("kings-dice-roll").waitFor();
      assert.equal(await primary.isDisabled(), true);
      await snap("rolling", width === 390 ? "/workspace/stable-rolling.png" : "");
      await L("kings-decree").waitFor();
      assert.equal((await primary.innerText()).trim(), "完成任務");
      assert.equal(await L("kings-dice").locator("small, b").count(), 0);
      const decree = await snap("decree", width === 390 ? "/workspace/stable-decree.png" : "/workspace/stable-375x667.png");
      if (width === 390) assert.match(await L("kings-pair").innerText(), /^小秘書 對 呀呀/);

      await page.evaluate(() => {
        Solo.model.courtTask = "這是一段很長的聖旨，用來確認內容只會在原本的區域內捲動。".repeat(12);
        App.repaint();
      });
      await snap("long task");
      assert.equal(await page.locator(".stable-task-scroll").evaluate(el => el.scrollHeight > el.clientHeight), true);
      assert.ok(decree.boxes.task.height > 0);
      await primary.click();
      await L("kings-court").waitFor();
      await snap("next court");
      assert.equal((await primary.innerText()).trim(), "國王下令");
      assert.equal(await page.evaluate(() => window.__stableFrame === document.querySelector('[data-testid="stable-stage"]')), true, "stage element persists");

      // OB熱門精選 and multiple targets
      await go("kings");
      await L("shell-count-8").click();
      await L("shell-level-obhot").click();
      await L("shell-play-kings").click();
      await L("kings-court").waitFor();
      snap = tracker("kings hot", '[data-testid="kings-dice"]');
      await snap("court");
      await page.evaluate(() => {
        Solo.courtPickPair = function () {
          const p = this.courtPlayers();
          const r = p.map((_, i) => i).slice(1);
          return { doer: 0, receiver: 1, receivers: r, kind: "all", label: "所有人" };
        };
      });
      await primary.click();
      await L("kings-dice-roll").waitFor();
      await snap("rolling");
      await L("kings-decree").waitFor();
      await snap("decree");
      await primary.click();
      await L("kings-court").waitFor();
      await snap("next court");

      // 真心話
      await start("truth");
      await L("tod-truth").waitFor();
      snap = tracker("truth");
      await snap("choose", width === 375 ? "/tmp/stable-truth-" + width + ".png" : "/tmp/stable-truth-" + width + ".png");
      await L("tod-truth").click();
      await L("tod-card").waitFor();
      await snap("card");
      await L("tod-redraw").click();
      await snap("redraw");
      await primary.click();
      await L("tod-truth").waitFor();
      await snap("next");

      // 飛行棋 popup
      await start("flychess");
      await page.evaluate(() => {
        Fly.startLocal("multi-simple", { skipWizard: true, players: [{ name: "小秘書" }, { name: "呀呀" }, { name: "豆子" }] });
        const g = Fly.solo.game;
        g.diceOn = true;
        g.status = "task";
        const cell = FlyRules.gamePath(g).find(c => c.index >= 0 && FlyRules.pathSpecialIndex(g, c.index) < 0 && c.index > 0).index;
        g.task = { cell, text: "一起喝一杯", playerId: g.players[0].id, playerName: g.players[0].nickname };
        Fly.hotSpin = null;
        App.repaint();
      });
      await L("fly-banner").waitFor();
      snap = tracker("flychess");
      await snap("choose", "/tmp/stable-fly-choose-" + width + ".png");
      await L("punish-chance").click();
      await snap("before roll");
      await primary.click();
      await page.waitForFunction(() => Boolean(Fly.hotSpin) || Boolean(Fly.solo.game.task.hotResult));
      await snap("rolling");
      await page.waitForFunction(() => !Fly.hotSpin && Boolean(Fly.solo.game.task.hotResult));
      await snap("result", "/tmp/stable-fly-" + width + ".png");
      await page.evaluate(() => {
        Fly.solo.game.task.punishMode = "destiny";
        Fly.hotSpin = null;
        App.repaint();
      });
      await snap("destiny");

      // 光頭骰子
      await start("balddice");
      await L("bald-q-play").waitFor();
      snap = tracker("balddice");
      await snap("ready", "/tmp/stable-bald-" + width + ".png");
      await primary.click();
      await page.waitForFunction(() => Bald.rolling);
      await snap("rolling");
      await page.waitForFunction(() => !Bald.rolling);
      await snap("rolled");
      await page.evaluate(() => {
        const g = Bald.qgame;
        g.phase = "punish";
        g.diceOn = true;
        g.result = { bald: [], allBald: false, punished: [0] };
        g.rolls = g.players.map(() => ({ total: 3 }));
        g.queueAt = 0;
        g.queue = [0];
        g.current = { playerIndex: 0, punishMode: null };
        App.repaint();
      });
      await snap("choose");
      await L("bald-q-destiny").click();
      await snap("destiny");
      await primary.click();
      await L("bald-q-card").waitFor();
      await snap("card");
      await primary.click();
      await snap("target rolling");
      await page.waitForFunction(() => !Bald.targetRolling);
      await snap("target result", "/tmp/stable-bald-result-" + width + ".png");
      await page.evaluate(() => {
        Bald.qgame.current = { playerIndex: 0, punishMode: "chance" };
        App.repaint();
      });
      await snap("chance");
      await primary.click();
      await snap("chance rolling");
      await page.waitForFunction(() => !Bald.chanceRolling);
      await snap("chance result", "/tmp/stable-bald-chance-" + width + ".png");

      // 光頭骰子：彩池與自由模式
      for (const mode of ["pool", "free"]) {
        await page.evaluate(mode => {
          if (mode === "pool") {
            Bald.game = BaldRules.createPoolGame(Bald.setup || {});
            Bald.mode = "pool";
          } else {
            Bald.mode = "free";
          }
          Bald.screen = "play";
          App.repaint();
        }, mode);
        snap = tracker("balddice " + mode);
        await snap("ready");
        await primary.click();
        await snap("rolling");
        await page.waitForFunction(() => !Bald.rolling);
        await snap("result", "/tmp/stable-bald-" + mode + "-" + width + ".png");
      }

      // 專屬題庫：所有分頁一次顯示
      for (const game of ["kings", "truth", "flychess", "balddice"]) {
        await page.goto(url + "/" + game, { waitUntil: "load" });
        await page.waitForFunction(() => window.GameShell && window.App && App.user());
        await L("shell-start-" + game).click();
        await page.locator('[data-action="mydeck-open"]').first().click();
        await L("mydeck-" + game).waitFor();
        await L("mydeck-tabs").waitFor();
        const checkTabs = async selector => {
          const info = await page.locator(selector).evaluate(el => {
            const tabs = [...el.querySelectorAll('[role="tab"]')].map(t => {
              const r = t.getBoundingClientRect();
              return { text: t.textContent.trim(), x: r.x, y: Math.round(r.y), right: r.right, width: r.width, height: r.height };
            });
            return { tabs, scrollWidth: el.scrollWidth, clientWidth: el.clientWidth, pageWidth: document.documentElement.scrollWidth };
          });
          assert.ok(info.tabs.length > 0);
          assert.ok(info.scrollWidth <= info.clientWidth + 1, game + " tabs scroll sideways");
          assert.ok(info.pageWidth <= width + 1, game + " page overflow");
          for (const t of info.tabs) {
            assert.ok(t.height >= 40 && t.x >= 0 && t.right <= width + 1, game + " tab " + JSON.stringify(t));
          }
          const rows = [...new Set(info.tabs.map(t => t.y))];
          if (info.tabs.length <= 8) assert.ok(rows.length <= 2, game + " needs at most two rows: " + JSON.stringify(info.tabs));
          return info;
        };
        const info = await checkTabs('[data-testid="mydeck-tabs"]');
        if (game === "kings") {
          assert.match(info.tabs[0].text, /OB熱門精選/);
          if (process.env.STABLE_SHOTS && width === 390) {
            await page.waitForTimeout(160);
            await page.screenshot({ path: "/workspace/mydeck-tabs-2rows.png" });
          }
        }
        if (await L("mydeck-tab-obhot").count()) {
          await page.evaluate(() => MyDeck.handle("mydeck-tab", { dataset: { level: "obhot" } }));
          await page.locator(".mydeck-tier-tabs").waitFor();
          await checkTabs(".mydeck-tier-tabs");
        }
      }

      assert.deepEqual(errors, [], width + "x" + height + " page errors");
      await context.close();
    }
  } finally {
    if (browser) await browser.close();
    runtime.httpServer.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
