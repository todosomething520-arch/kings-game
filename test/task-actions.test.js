import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "/usr/local/lib/pnpm/5/.pnpm/playwright-core@1.59.1/node_modules/playwright-core/index.mjs";

test("in-play task swaps and level changes preserve dice and layout", async () => {
  const production = process.env.SWAP_PRODUCTION_URL;
  let runtime, dataDir, browser;
  const writes = [];
  try {
    let url = production;
    browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
    let state;
    if (!production) {
      const { createServerApp } = await import("../server.js");
      dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "kg-swap-"));
      runtime = createServerApp({ dataDir, sessionSecret: "swap-secret", env: {} });
      await new Promise(r => runtime.httpServer.listen(0, "127.0.0.1", r));
      url = "http://127.0.0.1:" + runtime.httpServer.address().port;
      const first = await browser.newContext();
      assert.equal((await first.request.post(url + "/api/register", { data: { username: "swapper", password: "swap-password", nickname: "小秘書" } })).status(), 200);
      state = await first.storageState();
      await first.close();
    }

    for (const [width, height] of [[390, 844], [375, 667]]) {
      const context = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, serviceWorkers: "block", storageState: state });
      if (production) {
        await context.route("**/*", async route => {
          const req = route.request(), u = new URL(req.url()), p = u.pathname, method = req.method();
          if (u.origin !== url) return route.continue();
          if (p === "/api/me") return route.fulfill({ json: { ok: true, user: { id: "browser-only-test", username: "browser-only-test", nickname: "阿光" } } });
          if (p.startsWith("/api/my-decks")) {
            if (method !== "GET") writes.push(method + " " + p);
            return route.fulfill({ json: p.split("/").length > 3 ? { ok: true, lists: null, hasOrigin: false } : { ok: true, levels: {} } });
          }
          if (p === "/socket.io/socket.io.js") return route.continue();
          if (p.startsWith("/socket.io") || method !== "GET") {
            if (method !== "GET") writes.push(method + " " + p);
            return route.fulfill({ status: 200, json: { ok: true } });
          }
          return route.continue();
        });
        await context.routeWebSocket(/.*/, ws => {
          ws.send('0{"sid":"browser-only","upgrades":[],"pingInterval":25000,"pingTimeout":60000,"maxPayload":1000000}');
          ws.onMessage(msg => { if (msg === "40") ws.send('40{"sid":"browser-only"}'); });
        });
      }
      await context.addInitScript(() => localStorage.setItem("kings-game-adult-ok", "yes"));
      const page = await context.newPage();
      page.setDefaultTimeout(6000);
      const errors = [];
      page.on("pageerror", e => errors.push(e.message));
      page.on("dialog", async d => { errors.push("unexpected dialog: " + d.message()); await d.dismiss(); });
      const L = id => page.locator('[data-testid="' + id + '"]');

      const start = async (game, level) => {
        await page.goto(url + "/" + game, { waitUntil: "load" });
        await page.waitForFunction(() => window.GameShell && window.App && App.user() && window.TaskActions);
        await L("shell-start-" + game).click();
        if (await L("shell-count-3").isVisible()) await L("shell-count-3").click();
        for (const [i, n] of ["小秘書", "呀呀", "豆子"].entries()) {
          if (await L("shell-player-" + i).isVisible()) await L("shell-player-" + i).fill(n);
        }
        if (await L("shell-level-" + level).count()) await L("shell-level-" + level).click();
        else throw new Error("Missing level " + game + " " + level);
        await L("shell-play-" + game).click();
        await L("pm-gear").waitFor();
      };

      const get = game => page.evaluate(game => {
        const copy = v => JSON.parse(JSON.stringify(v ?? null));
        if (game === "kings") {
          const m = Solo.model;
          return { task: m.courtTask, raw: m.courtRaw, dice: copy([m.courtPair, m.courtDuration]), level: m.draft.intensity, hot: copy(m.obhot), history: copy(m.courtHistory) };
        }
        if (game === "truth") {
          const s = Tod.solo;
          return { task: s.card?.text || null, kind: s.card?.kind, dice: copy([s.current, s.cursor, s.round, s.dare || null]), level: s.level, hot: copy(s.obhot), history: copy(s.swapHistory) };
        }
        if (game === "flychess") {
          const g = Fly.solo.game, t = g.task, r = t?.hotResult;
          return {
            task: t ? (FlyRules.diceActive(g) && t.punishMode === "chance" && r ? r.sentence : t.text) : null,
            raw: t?.text, dice: copy([g.dice, g.players.map(p => p.pos), r && [r.targetName, r.targetFace, r.duration, r.durationFace]]),
            level: g.contentLevel || g.mode, hot: copy(g.obhot), history: copy(g.swapHistory),
          };
        }
        const g = Bald.qgame, c = g.current;
        return {
          task: c ? (c.punishMode === "chance" ? c.sentence : c.card) || null : null,
          dice: copy([g.dice, g.rolls, c && [c.playerIndex, c.target, c.duration, c.durationFace]]),
          level: g.versionId, hot: copy(g.obhot), history: copy(g.swapHistory),
        };
      }, game);

      const boxes = game => page.evaluate(game => {
        const selectors = [
          game === "flychess" ? '[data-testid="fly-banner"]' : '[data-testid="stable-stage"]',
          ".stable-task", "[data-stable-primary]", ".stable-secondary",
          '[data-testid="task-swap"]', '[data-testid="task-action-placeholder"]',
        ];
        if (game !== "flychess") selectors.push("#pm-play-chrome", ".stable-dice");
        return {
          rects: selectors.map(sel => {
            const el = document.querySelector(sel);
            if (!el) throw new Error("missing " + sel);
            const r = el.getBoundingClientRect();
            return [r.x, r.y, r.width, r.height];
          }),
          width: document.documentElement.scrollWidth,
          height: document.documentElement.scrollHeight,
        };
      }, game);

      const logs = [];
      const check = async (game, base, label) => {
        const now = await boxes(game);
        const name = width + "x" + height + " " + game + " " + label;
        now.rects.forEach((r, i) => {
          r.forEach((v, j) => assert.ok(Math.abs(v - base.rects[i][j]) <= 1, name + " region " + i + " moved " + JSON.stringify({ before: base.rects[i], after: r })));
          assert.ok(r[0] >= -1 && r[1] >= -1 && r[0] + r[2] <= width + 1 && r[1] + r[3] <= height + 1, name + " outside viewport " + i + " " + JSON.stringify(r));
        });
        assert.ok(now.width <= width + 1, name + " horizontal overflow");
        assert.ok(now.height <= height + 1, name + " vertical overflow: " + now.height);
        logs.push(name);
      };

      const levelButton = async () => (await L("fly-popup-level").count()) ? L("fly-popup-level") : L("stable-bar-level");
      const pick = async (id, { immediate = true, tier } = {}) => {
        await (immediate ? await levelButton() : L("pm-chip")).click();
        if (immediate) assert.equal((await (await levelButton()).innerText()).trim(), "更換等級 ⇅");
        await L("inplay-level-picker").waitFor();
        if (tier) {
          await L("pm-hot-tier-" + tier).click();
        } else {
          if (!(await L("pm-level-" + id).count())) {
            while (await page.locator('[data-action="pm-level-page"][data-step="-1"]:not([disabled])').count()) {
              await page.locator('[data-action="pm-level-page"][data-step="-1"]').click();
            }
            let guard = 0;
            while (!(await L("pm-level-" + id).count()) && guard++ < 10) await L("pm-level-next-page").click();
          }
          await L("pm-level-" + id).click();
        }
        await L("inplay-level-picker").waitFor({ state: "hidden" });
      };

      const swap = async (game, base) => {
        const before = await get(game);
        assert.ok(before.task, game + " has a task");
        await L("task-swap").click();
        const after = await get(game);
        assert.ok(after.task && after.task !== before.task, game + " swap changes task: " + JSON.stringify({ before: before.task, after: after.task }));
        assert.deepEqual(after.dice, before.dice, game + " swap preserves dice");
        assert.equal(after.level, before.level);
        if (before.level === "obhot") {
          assert.equal(after.hot.count, before.hot.count, game + " swap does not count");
          assert.equal(after.hot.total, before.hot.total, game + " swap does not increment total");
        }
        const last = after.history?.at(-1);
        assert.ok(last, game + " records swap");
        assert.match(game === "kings" ? last.swapLabel : last.label, /換題/);
        await check(game, base, "swap");
        return after;
      };

      const change = async (game, id, base, tier) => {
        const before = await get(game);
        await pick(id, { immediate: true, tier });
        const after = await get(game);
        assert.equal(after.level, tier ? "obhot" : id, game + " selected level");
        assert.ok(after.task && after.task !== before.task, game + " level change redraws " + JSON.stringify({ before: before.task, after: after.task, id, tier }));
        assert.deepEqual(after.dice, before.dice, game + " level change preserves dice");
        const chip = await L("pm-chip").innerText();
        const label = await page.evaluate(({ game, id }) => GameShell.levelLabel(game, id), { game, id: after.level });
        assert.ok(chip.includes(label), game + " header " + chip + " / " + label);
        if (tier) {
          assert.equal(after.hot.tier, tier);
          assert.ok(chip.includes("恥度 Lv" + tier), chip);
          assert.equal(after.hot.count, before.hot?.count && before.level === "obhot" && before.hot.tier === tier ? before.hot.count : 0);
        }
        await check(game, base, "level " + (tier ? "hot" + tier : id));
        return after;
      };

      // 國王
      await start("kings", "lv1");
      assert.equal(await L("task-swap").isDisabled(), true);
      const kings = await boxes("kings");
      await L("kings-order").click();
      await L("kings-dice-roll").waitFor();
      assert.equal(await L("task-swap").isDisabled(), true);
      await check("kings", kings, "rolling");
      await L("kings-decree").waitFor();
      assert.equal(await L("task-swap").isEnabled(), true);
      const position = await page.evaluate(() => {
        const box = document.querySelector(".stable-task").getBoundingClientRect();
        const a = document.querySelector('[data-testid="task-action-placeholder"]').getBoundingClientRect();
        const b = document.querySelector('[data-testid="task-swap"]').getBoundingClientRect();
        const text = document.querySelector(".stable-task-scroll").getBoundingClientRect();
        return { right: box.right - b.right, top: a.top - box.top, adjacent: b.left >= a.right && Math.abs(a.top - b.top) < 1, separate: text.top >= a.bottom };
      });
      assert.ok(position.right <= 16 && position.top <= 16 && position.adjacent && position.separate, JSON.stringify(position));
      assert.equal((await L("task-swap").innerText()).trim(), "更換處罰 🔄");
      assert.equal(await L("task-action-placeholder").isVisible(), false);
      assert.equal(await L("task-level").count(), 0);
      assert.equal((await page.locator(".stable-task").innerText()).includes("換一題"), false);

      const swapped = await swap("kings", kings);
      assert.ok(await page.evaluate(() => {
        const m = Solo.model, p = Solo.courtPlayers();
        return m.courtTask === Solo.courtPersonalize(m.courtRaw, p[m.courtPair.doer].name, p[m.courtPair.receiver].name)
          && Deck.courtPool("lv1", p.length - 1).some(c => c.template === m.courtRaw);
      }));
      assert.ok(swapped.task);

      // Header picker defers the change; 換一題 then uses the selected level.
      const beforeHeader = await get("kings");
      await pick("lv3", { immediate: false });
      const afterHeader = await get("kings");
      assert.equal(afterHeader.task, beforeHeader.task);
      assert.equal(afterHeader.level, "lv3");
      assert.match(await L("pm-chip").innerText(), /Lv3/);
      await swap("kings", kings);
      assert.ok(await page.evaluate(() => Deck.courtPool("lv3", 2).some(c => c.template === Solo.model.courtRaw)));

      // Up and down, including OB sub-levels in both directions.
      await change("kings", "lv2", kings);
      await change("kings", "obhot", kings, 3);
      await swap("kings", kings);
      assert.equal(await L("obhot-manual").count(), 0);
      assert.equal((await L("obhot-bar").locator("button").innerText()).trim(), "更換等級 ⇅");
      assert.match(await L("obhot-bar").locator(".obhot-count").innerText(), /\d+ \/ 15/);
      if (!production) {
        await page.evaluate(() => {
          const m = Solo.model;
          window.__savedHot = { hot: JSON.parse(JSON.stringify(m.obhot)), phase: m.phase };
          m.obhot.count = OBHotCore.OBHOT_EVERY - 1;
          OBHotUI.draw("kings", m.obhot);
          m.phase = "reveal";
          OBHotUI.sync();
        });
        assert.equal(await page.evaluate(() => Solo.model.obhot.pending), true);
        await L("obhot-dialog").waitFor();
        assert.match(await L("obhot-dialog").innerText(), /要升級恥度嗎/);
        await page.evaluate(() => {
          Solo.model.obhot = window.__savedHot.hot;
          Solo.model.phase = window.__savedHot.phase;
          delete window.__savedHot;
          OBHotUI.sync();
        });
        await L("obhot-dialog").waitFor({state:"hidden"});
      }
      await change("kings", "obhot", kings, 1);
      await change("kings", "obhot", kings, 4);
      assert.equal((await L("obhot-bar").locator("button").innerText()).trim(), "更換等級 ⇅");
      await change("kings", "obhot", kings, 2);

      await (await levelButton()).click();
      await L("inplay-level-picker").waitFor();
      const picker = await page.evaluate(() => {
        const buttons = [...document.querySelectorAll('[data-testid="inplay-level-grid"] button')];
        const grid = document.querySelector('[data-testid="inplay-level-grid"]');
        return {
          ids: buttons.map(b => b.dataset.level),
          rows: [...new Set(buttons.map(b => Math.round(b.getBoundingClientRect().top)))].length,
          selected: buttons.filter(b => b.getAttribute("aria-pressed") === "true").map(b => b.dataset.level),
          overflow: grid.scrollWidth > grid.clientWidth + 1,
          hot: [...document.querySelectorAll('[data-testid="inplay-hot-tiers"] button')].length,
          selectedHot: document.querySelector('[data-testid="pm-hot-tier-2"]')?.getAttribute("aria-pressed"),
        };
      });
      assert.equal(picker.ids[0], "obhot");
      assert.equal(picker.rows, 2);
      assert.deepEqual(picker.selected, ["obhot"]);
      assert.equal(picker.overflow, false);
      assert.equal(picker.hot, 4);
      assert.equal(picker.selectedHot, "true");

      if (!production) {
        // Lock checks use the visibility engine's lock predicate without changing server settings.
        await L("inplay-level-close").click();
        await page.evaluate(() => {
          window.__lockBlocked = Visibility.lockBlocked;
          Visibility.lockBlocked = (...keys) => keys.includes("kings:level:lv5") || window.__lockBlocked(...keys);
        });
        await (await levelButton()).click();
        assert.match(await L("pm-level-lv5").innerText(), /🔒/);
        await L("pm-level-lv5").click();
        await L("locked-modal").waitFor();
        await L("locked-modal-close").click();
        assert.equal((await get("kings")).level, "obhot");
        await L("inplay-level-close").click();
        await page.evaluate(() => { Visibility.lockBlocked = window.__lockBlocked; });
      } else {
        await L("inplay-level-close").click();
      }

      await change("kings", "lv2", kings);
      await L("kings-history").click();
      assert.ok(await L("history-swap").count() > 0);
      assert.match(await L("kings-history-dialog").innerText(), /換題/);
      await L("kings-history-dialog").locator("[data-modal-close]").click();

      await L("pm-gear").click();
      await L("pm-adjust-level").click();
      assert.equal(await L("pm-gear-levels").locator("button").first().getAttribute("data-level"), "obhot");
      await L("pm-level-lv1").click();
      assert.equal((await get("kings")).level, "lv1");

      if (!production && width === 390) {
        await page.waitForTimeout(180);
        await page.screenshot({ path: "/workspace/swap-button-kings.png" });
        await (await levelButton()).click();
        await page.waitForTimeout(180);
        await page.screenshot({ path: "/workspace/inplay-level-picker.png" });
        await L("inplay-level-close").click();
      } else if (!production) {
        await page.waitForTimeout(180);
        await page.screenshot({ path: "/tmp/swap-kings-375.png" });
      }

      // The deferred selection is used by the following normal round.
      await L("kings-done").click();
      await L("kings-court").waitFor();
      await L("kings-order").click();
      await L("kings-decree").waitFor();
      const next = await get("kings");
      assert.equal(next.level, "lv1");

      // 真心話
      await start("truth", "lv1");
      assert.equal(await L("task-swap").isDisabled(), true);
      const truth = await boxes("truth");
      await L("tod-truth").click();
      await swap("truth", truth);
      assert.equal((await get("truth")).kind, "truth");
      await change("truth", "lv2", truth);
      await change("truth", "lv1", truth);
      await change("truth", "obhot", truth, 3);
      await swap("truth", truth);
      await change("truth", "obhot", truth, 1);
      await change("truth", "lv2", truth);
      await L("pm-gear").click();
      await L("pm-task-history").click();
      assert.ok(await L("history-swap").count() >= 5);
      await L("task-history-dialog").locator("[data-modal-close]").click();

      // 飛行棋: 天意 and 機率
      for (const kind of ["destiny", "chance"]) {
        await start("flychess", "multi-simple");
        await page.evaluate(() => {
          const g = Fly.solo.game;
          g.diceOn = true;
          FlyRules.rollSpiral(g, 1);
          App.repaint();
        });
        await L("fly-banner").waitFor();
        await L(kind === "destiny" ? "punish-destiny" : "punish-chance").click();
        if (kind === "chance") assert.equal(await L("task-swap").isDisabled(), true);
        const fly = await boxes("flychess");
        await page.locator("[data-stable-primary]").click();
        await page.waitForFunction(() => !Fly.hotSpin && Boolean(Fly.solo.game.task?.hotResult));
        if (kind === "destiny") {
          await page.evaluate(() => { Fly.hotSpin = "all"; App.repaint(); });
          assert.equal(await L("task-swap").isDisabled(), true);
          await page.evaluate(() => { Fly.hotSpin = null; App.repaint(); });
        }
        await swap("flychess", fly);
        await change("flychess", "multi-warm", fly);
        await change("flychess", "multi-simple", fly);
        await change("flychess", "obhot", fly, 3);
        await swap("flychess", fly);
        await change("flychess", "obhot", fly, 1);
        await change("flychess", "multi-warm", fly);

        // Future rolls use the newly selected deck without replacing the board path.
        const future = await page.evaluate(() => {
          const g = Fly.solo.game;
          FlyRules.resolveSpiral(g);
          FlyRules.rollSpiral(g, 1);
          const source = TaskActions.flySource("multi-warm");
          const allowed = [...source.board.map(c => c.text), ...source.specials.map(s => s.text)];
          return { status: g.status, text: g.task?.text, allowed: g.task ? allowed.includes(g.task.text) : true };
        });
        assert.equal(future.allowed, true, JSON.stringify(future));
      }

      // 飛行棋 initially in OB熱門精選
      await start("flychess", "obhot");
      await page.evaluate(() => { FlyRules.rollSpiral(Fly.solo.game, 1); App.repaint(); });
      const flyHot = await boxes("flychess");
      await swap("flychess", flyHot);
      await change("flychess", "multi-simple", flyHot);
      await change("flychess", "obhot", flyHot, 2);
      const flyNext = await page.evaluate(() => {
        const g = Fly.solo.game;
        FlyRules.resolveSpiral(g);
        FlyRules.rollSpiral(g, 1);
        return { text: g.task.text, pool: OBHotUI.tiers("flychess")[1] };
      });
      assert.ok(flyNext.pool.includes(flyNext.text));

      // 光頭骰子: 天意 and 機率
      for (const kind of ["destiny", "chance"]) {
        await start("balddice", "fly:couple-simple");
        assert.equal(await L("task-swap").isDisabled(), true);
        const bald = await boxes("balddice");
        await page.evaluate(kind => {
          const g = Bald.qgame;
          g.phase = "punish";
          g.diceOn = true;
          g.result = { bald: [], allBald: false, punished: [0] };
          g.rolls = g.players.map(() => ({ total: 3 }));
          g.queueAt = 0;
          g.queue = [0];
          g.current = { playerIndex: 0, punishMode: kind, card: null, target: null };
          if (kind === "destiny") {
            BaldRules.drawQingquCard(g);
            BaldRules.rollQingquTarget(g);
            BaldRules.rollQingquDuration(g, g.pools);
          } else BaldRules.rollQingquChance(g, g.pools);
          App.repaint();
        }, kind);
        await page.evaluate(() => { Bald.targetRolling = true; App.repaint(); });
        assert.equal(await L("task-swap").isDisabled(), true);
        await page.evaluate(() => { Bald.targetRolling = false; App.repaint(); });
        await swap("balddice", bald);
        await change("balddice", "fly:couple-warm", bald);
        await change("balddice", "fly:couple-simple", bald);
        await change("balddice", "obhot", bald, 4);
        await swap("balddice", bald);
        await change("balddice", "obhot", bald, 2);
        await change("balddice", "fly:couple-warm", bald);
        const future = await page.evaluate(() => {
          const g = Bald.qgame;
          g.current.card = null;
          const card = BaldRules.drawQingquCard(g);
          return { card, deck: Bald.versionCards("fly:couple-warm") };
        });
        assert.ok(future.deck.includes(future.card));
      }

      assert.deepEqual(errors, [], width + "x" + height + " browser errors");
      console.log("PASS swap and levels", width + "x" + height, logs.length, "layout checks");
      await context.close();
    }
    if (production) {
      assert.deepEqual(writes.filter(w => /my-decks/.test(w)), []);
    }
  } finally {
    if (browser) await browser.close();
    if (runtime) runtime.httpServer.close();
    if (dataDir) fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
