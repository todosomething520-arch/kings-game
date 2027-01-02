import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "/usr/local/lib/pnpm/5/.pnpm/playwright-core@1.59.1/node_modules/playwright-core/index.mjs";
import { createServerApp } from "../server.js";

test("playmingle flow: menu, setup, kings court decree, gear menu and back navigation", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "kg-pm-flow-"));
  const runtime = createServerApp({ dataDir, sessionSecret: "pm-flow-secret", env: {} });
  let browser;
  try {
    await new Promise(r => runtime.httpServer.listen(0, "127.0.0.1", r));
    const url = "http://127.0.0.1:" + runtime.httpServer.address().port;
    browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: "block" });
    assert.equal((await context.request.post(url + "/api/register", { data: { username: "pmflow", password: "pmflow-password", nickname: "阿光" } })).status(), 200);
    await context.addInitScript(() => localStorage.setItem("kings-game-adult-ok", "yes"));
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    const go = async suffix => { await page.goto(url + suffix, { waitUntil: "load" }); await page.waitForFunction(() => window.GameShell && window.App && window.App.user()); };
    const L = id => page.locator('[data-testid="' + id + '"]');

    for (const [route, game] of [["/kings", "kings"], ["/truth", "truth"], ["/flychess", "flychess"], ["/balddice", "balddice"]]) {
      await go(route);
      await L("shell-menu-" + game).waitFor();
      for (const id of ["shell-start-" + game, "mydeck-entry-" + game, "shell-rules-" + game, "shell-home-" + game]) assert.equal(await L(id).count(), 1, game + " " + id);
      await L("shell-start-" + game).click();
      await L("shell-setup-" + game).waitFor();
      if (game === "kings") {
        assert.equal(await L("shell-count-bubbles").locator("button").count(), 7);
        await L("shell-count-6").click();
        assert.equal(await page.locator(".pm-player").count(), 6);
        assert.equal(await L("shell-gender-5").count(), 1);
      } else {
        const before = Number(await L("shell-count-value").innerText());
        await L("shell-count-plus").click();
        assert.equal(Number(await L("shell-count-value").innerText()), before + 1);
        assert.equal(await L("shell-gender-" + before + "-f").count(), 1);
      }
      assert.equal(await page.locator('[data-testid="shell-levels"] [data-action="shell-pick-level"]').first().getAttribute("data-level"), "obhot");
      // names and genders are remembered
      await page.locator('[data-testid="shell-player-1"]').fill("測試乙");
      if (game === "kings") await L("shell-gender-1").selectOption("M"); else await L("shell-gender-1-m").click();
      await L("shell-back-" + game).click();
      await L("shell-menu-" + game).waitFor();
      await L("shell-start-" + game).click();
      await L("shell-setup-" + game).waitFor();
      assert.equal(await page.locator('[data-testid="shell-player-1"]').inputValue(), "測試乙");
      if (game === "kings") assert.equal(await L("shell-gender-1").inputValue(), "M"); else assert.equal(await L("shell-gender-1-m").getAttribute("aria-pressed"), "true");
      await L("shell-back-" + game).click();
      await L("shell-menu-" + game).waitFor();
      await L("shell-home-" + game).click();
      await L("party-lobby").waitFor();
    }

    // kings: court -> decree -> done -> court
    await go("/kings");
    await L("shell-start-kings").click();
    await L("shell-level-lv2").click();
    await L("shell-play-kings").click();
    await L("kings-court").waitFor();
    assert.equal(await L("kings-court-level").count(), 0);
    assert.match(await L("stable-level-bar").innerText(), /Lv2 曖昧/);
    assert.match(await L("pm-chip").innerText(), /第 1 回合 · Lv2 曖昧/);
    const header = await page.locator(".topbar").innerText();
    for (const bad of ["客服", "登出", "管理後台", "結束"]) assert.equal(header.includes(bad), false, "header has " + bad);
    const view = await page.locator("#view").innerText();
    for (const bad of ["批量編輯", "編輯版本", "公布這條命令", "選擇等級", "官方題庫"]) assert.equal(view.includes(bad), false, "play has " + bad);
    assert.equal(await page.locator('[data-testid="level-picker"]').count(), 0);
    await L("kings-order").click();
    await L("kings-decree").waitFor({ timeout: 5000 });
    const task = await L("kings-task").innerText();
    assert.match(task, /^「.+」$/);
    assert.equal(/\{\w\}|號/.test(task), false, task);
    assert.equal(await page.locator('[data-testid="kings-decree"] [data-action="shuffle-cmd"]').count(), 0);
    const pair = await L("kings-pair").innerText();
    const [a, b] = pair.split(" 對 ");
    assert.notEqual(a, b);
    assert.equal(task.includes(a) || !/號/.test(task), true);
    await L("kings-done").click();
    await L("kings-court").waitFor();
    assert.match(await L("pm-chip").innerText(), /第 2 回合/);
    await L("kings-order").click();
    await L("kings-decree").waitFor({ timeout: 5000 });
    await L("kings-skip").click();
    await L("kings-court").waitFor();
    assert.match(await L("pm-chip").innerText(), /第 3 回合/);

    // gear: change level with matching labels
    await L("pm-gear").click();
    await L("pm-gear-menu").waitFor();
    await L("pm-adjust-level").click();
    await L("pm-level-obhot").click();
    await L("kings-court").waitFor();
    assert.equal(await L("kings-court-level").count(), 0);
    assert.match(await L("obhot-bar").innerText(), /OB熱門精選/);
    assert.match(await L("pm-chip").innerText(), /OB熱門精選/);
    await L("kings-order").click();
    await L("kings-decree").waitFor({ timeout: 5000 });
    assert.equal((await L("kings-task").innerText()).includes("[object"), false);
    await L("pm-gear").click();
    await L("pm-redraw").click();
    await L("kings-decree").waitFor({ timeout: 5000 });

    // header back asks, cancel stays, confirm goes to setup
    await L("pm-back").click();
    await L("confirm-dialog").waitFor();
    assert.match(await L("confirm-dialog").innerText(), /確定要中斷遊戲？/);
    await page.locator('[data-action="confirm-no"]').click();
    await L("kings-decree").waitFor({ timeout: 5000 });
    await L("pm-gear").click();
    await L("pm-leave").click();
    await L("confirm-dialog").waitFor();
    await page.locator('[data-action="confirm-yes"]').click();
    await L("shell-setup-kings").waitFor();
    await L("shell-back-kings").click();
    await L("shell-menu-kings").waitFor();

    // truth solo
    await go("/truth");
    await L("shell-start-truth").click();
    await L("shell-play-truth").click();
    await L("tod-truth").click();
    await L("tod-card").waitFor();
    await L("tod-redraw").click();
    await L("tod-card").waitFor();
    await L("tod-done").click();
    await L("tod-truth").waitFor();
    assert.match(await L("pm-chip").innerText(), /第 2 題/);
    await L("pm-back").click();
    await page.locator('[data-action="confirm-yes"]').click();
    await L("shell-setup-truth").waitFor();

    // flychess / balddice: minimal header, no duplicate back button
    for (const [route, game] of [["/flychess", "flychess"], ["/balddice", "balddice"]]) {
      await go(route);
      await L("shell-start-" + game).click();
      await L("shell-play-" + game).click();
      await L("pm-gear").waitFor();
      assert.equal(await page.locator("body.pm-playing").count(), 1, game);
      const backs = page.locator('#view [data-action="fly-back"], #view [data-action="bq-leave"]');
      for (let i = 0; i < await backs.count(); i++) assert.equal(await backs.nth(i).isVisible(), false, game + " duplicate back");
      await L("pm-gear").click();
      await L("pm-adjust-level").waitFor();
      await page.locator('[data-action="pm-gear-close"]').last().click();
    }
    assert.deepEqual(errors, []);
  } finally {
    if (browser) await browser.close();
    runtime.httpServer.close();
  }
});
