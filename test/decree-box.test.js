import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "/usr/local/lib/pnpm/5/.pnpm/playwright-core@1.59.1/node_modules/playwright-core/index.mjs";

test("task boxes center titles and fit text to the fixed area", async () => {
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

      const prepare = async (game, kind = "truth") => {
        await start(game, game === "kings" || game === "truth" ? "lv1" : game === "flychess" ? "multi-simple" : "fly:couple-simple");
        await page.evaluate(({ game, kind }) => {
          if (game === "kings") {
            Solo.courtOrder();
            Solo.model.phase = "decree";
          } else if (game === "truth") {
            Tod.chooseSolo(kind);
          } else if (game === "flychess") {
            const g = Fly.solo.game;
            g.diceOn = false;
            FlyRules.rollSpiral(g, 1);
          } else {
            const g = Bald.qgame;
            g.phase = "punish";
            g.diceOn = false;
            g.result = { bald: [], allBald: false, punished: [0] };
            g.queueAt = 0; g.queue = [0];
            g.current = { playerIndex: 0, card: null, target: null };
            BaldRules.drawQingquCard(g);
          }
          App.repaint();
        }, { game, kind });
        await L("task-title").waitFor();
        if (game === "truth") await L("tod-card").waitFor();
      };

      const measure = async (game, text) => page.evaluate(({ game, text }) => {
        if (game === "kings") Solo.model.courtTask = text;
        if (game === "truth") Tod.solo.card.text = text;
        if (game === "flychess") Fly.solo.game.task.text = text;
        if (game === "balddice") Bald.qgame.current.card = text;
        App.repaint();
        const box = document.querySelector(".stable-task");
        const area = box.querySelector(".stable-task-scroll");
        const main = area.querySelector(".pm-decree-text, .bald-q-card-text, .destiny-task, .command-text");
        const left = box.querySelector('[data-testid="task-action-placeholder"]');
        const right = box.querySelector('[data-testid="task-swap"]');
        const title = box.querySelector('[data-testid="task-title"]');
        const warning = box.querySelector(".partner-alt-note");
        const rect = el => { const r = el.getBoundingClientRect(); return { x:r.x, y:r.y, w:r.width, h:r.height, right:r.right, bottom:r.bottom, cx:r.x+r.width/2, cy:r.y+r.height/2 }; };
        return {
          game, box:rect(box), area:rect(area), main:rect(main), left:rect(left), right:rect(right), title:rect(title), warning:rect(warning),
          first:rect(area.firstElementChild), last:rect(area.lastElementChild),
          titleText:title.textContent, gold:getComputedStyle(title).color,
          swapText:right.textContent.trim(),
          placeholderHidden:getComputedStyle(left).visibility === "hidden" && left.getAttribute("aria-hidden") === "true",
          visibleActions:[...box.querySelectorAll(".task-actions button")].length,
          stage:(() => {
            const heading=document.querySelector(".stable-heading, .stable-bald-top > .fly-top");
            const h=heading?.querySelector(".pm-court-title, b");
            return h ? {heading:rect(heading),title:rect(h),children:heading.children.length,
              badges:document.querySelectorAll(".stable-heading .pm-level-label, .stable-heading .hot-badge").length} : null;
          })(),
          topLevel:document.querySelector('[data-testid="stable-bar-level"]')?.textContent.trim(),
          columns:getComputedStyle(box.querySelector(".task-actions")).gridTemplateColumns.split(" ").map(parseFloat),
          font:parseFloat(getComputedStyle(main).fontSize), align:getComputedStyle(main).textAlign,
          warningAlign:getComputedStyle(warning).textAlign,
          scrollHeight:area.scrollHeight, clientHeight:area.clientHeight,
          buttonsFit:[left,right].every(el=>el.scrollWidth<=el.clientWidth+1),
        };
      }, { game, text });

      for (const [game, kind, expected] of [
        ["kings","truth","聖旨"], ["truth","truth","真心話"], ["truth","dare","大冒險"],
        ["flychess","truth","處罰"], ["balddice","truth","處罰"]
      ]) {
        await prepare(game, kind);
        const name = width + "x" + height + " " + game + " " + kind;
        const short = await measure(game, "一起喝一杯");
        assert.equal(short.titleText, expected, name);
        assert.equal(short.swapText, "更換處罰 🔄", name);
        assert.equal(short.placeholderHidden, true, name);
        assert.equal(short.visibleActions, 1, name);
        assert.ok(Math.abs(short.left.w-short.right.w)<=1, name+" equal action widths");
        assert.ok(short.stage, name+" has stage title");
        assert.equal(short.stage.badges, 0, name+" no stage level badge");
        assert.ok(Math.abs(short.stage.title.cx-short.stage.heading.cx)<=1, name+" stage title centered "+JSON.stringify(short.stage));
        assert.equal(short.topLevel, "更換等級 ⇅", name);
        assert.equal(short.gold, "rgb(255, 210, 122)", name);
        assert.ok(short.font >= 26 && short.font <= 28, name + " short font " + short.font);
        assert.ok(Math.abs(short.columns[0] - short.columns[2]) <= 1, name + " equal columns");
        assert.ok(Math.abs(short.title.cx - short.box.cx) <= 1, name + " title centered " + JSON.stringify(short));
        assert.ok(short.left.right <= short.title.x && short.title.right <= short.right.x, name + " title between buttons");
        assert.ok(short.left.x - short.box.x <= 16 && short.box.right - short.right.right <= 16, name + " buttons at edges");
        assert.ok(short.buttonsFit, name + " button text fits");
        assert.ok(Math.abs(short.warning.cx - short.box.cx) <= 1 && short.warningAlign === "center", name);
        assert.ok(short.box.bottom - short.warning.bottom <= 10, name + " warning at bottom");

        const shot = !production && game === "kings" && width === 390;
        if (shot) { await page.waitForTimeout(180); await page.screenshot({ path:"/workspace/decree-box-short.png" }); }
        const long = await measure(game, game === "kings"
          ? "請面對面坐下來，輪流說出三件最欣賞對方的事情，最後一起舉杯為彼此喝采，並約定下一次聚會的主題。"
          : "請面對面坐下來，輪流說出三件最欣賞對方的事情，最後一起舉杯為彼此喝采。");
        assert.ok(long.font < short.font && long.font >= 15, name + " long font " + long.font + " / " + short.font);
        for (const [label, m] of [["short",short],["long",long]]) {
          for (const key of ["x","y","w","h"]) assert.ok(Math.abs(m.box[key]-short.box[key])<=1, name+" box moved");
          assert.equal(m.align,"center",name);
          assert.ok(Math.abs(m.main.cx-m.area.cx)<=1,name+" horizontal text center");
          const contentCenter=(m.first.y+m.last.bottom)/2;
          assert.ok(Math.abs(contentCenter-m.area.cy)<=2,name+" "+label+" vertical text center "+JSON.stringify(m));
          assert.ok(m.scrollHeight<=m.clientHeight+1,name+" "+label+" should fit "+JSON.stringify(m));
        }
        if (shot) { await page.waitForTimeout(180); await page.screenshot({ path:"/workspace/decree-box-long.png" }); }

        const huge = await measure(game,"這是一段非常長的任務內容，用來確認文字縮到最小之後才會在框內捲動。".repeat(12));
        assert.equal(huge.font,15,name);
        assert.ok(huge.scrollHeight>huge.clientHeight,name+" huge text scrolls");
        assert.ok(huge.first.y>=huge.area.y-1,name+" top of overflowing text remains reachable");
        assert.ok(Math.abs(huge.box.h-short.box.h)<=1 && Math.abs(huge.box.y-short.box.y)<=1,name);
        const restored=await measure(game,"一起喝一杯");
        assert.equal(restored.font,short.font,name+" restores large text");
        console.log("PASS fit",name,short.font,long.font,huge.font);
      }

      // Resizing the same content recalculates its font size.
      await page.setViewportSize({width:320,height:600});
      await page.waitForTimeout(100);
      const resized=await page.evaluate(()=>{
        const a=document.querySelector(".stable-task-scroll"),m=a.querySelector(".pm-decree-text,.bald-q-card-text,.destiny-task,.command-text");
        return {font:parseFloat(getComputedStyle(m).fontSize),sh:a.scrollHeight,ch:a.clientHeight};
      });
      assert.ok(resized.font>=15 && resized.font<=28);
      assert.ok(resized.sh<=resized.ch+1 || resized.font===15);

      assert.deepEqual(errors, [], width + "x" + height + " browser errors");
     console.log("PASS decree layout", width + "x" + height);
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
