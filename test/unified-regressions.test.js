import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "/usr/local/lib/pnpm/5/.pnpm/playwright-core@1.59.1/node_modules/playwright-core/index.mjs";
import { createServerApp } from "../server.js";
import { encodeDeckShare } from "../lib/deck-versions.js";

test("unified flow closes locked dialogs in every game and plays saved and shared custom versions", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "kg-unified-regressions-"));
  const runtime = createServerApp({ dataDir, sessionSecret: "regression-secret", env: {} });
  let browser;
  try {
    await new Promise(r => runtime.httpServer.listen(0, "127.0.0.1", r));
    const url = "http://127.0.0.1:" + runtime.httpServer.address().port;
    browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: "block" });
    const reg = await context.request.post(url + "/api/register", { data: { username: "regression", password: "regression-password", nickname: "測試" } });
    assert.equal(reg.status(), 200);

    const stored = {
      "tod-versions-v1": JSON.stringify({ v: 1, removed: [], versions: [
        { id: "tv-saved1", name: "已存真心版本", truths: [{ id: "t1", text: "已存的真心話" }], dares: [{ id: "d1", text: "已存的大冒險" }] },
      ] }),
      "kings-game-versions-v1": JSON.stringify({ v: 1, removed: [], versions: [
        { id: "kv-saved1", name: "已存國王版本", entries: [{ id: "e1", template: "已存的國王指令" }] },
      ] }),
      "tod-custom-deck": JSON.stringify({ levels: [
        { id: "lv6", name: "舊真心自訂", truths: [{ id: "t2", text: "舊的真心話" }], dares: [] },
      ] }),
    };
    await context.addInitScript(data => {
      if (sessionStorage.getItem("seeded")) return;
      sessionStorage.setItem("seeded", "1");
      localStorage.setItem("kings-game-adult-ok", "yes");
      for (const [key, value] of Object.entries(data)) localStorage.setItem(key, value);
    }, stored);

    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    const go = async suffix => {
      await page.goto(url + suffix, { waitUntil: "load" });
      await page.waitForFunction(() => window.GameShell && window.App && window.App.user());
    };
    const setup = async game => {
      await page.locator('[data-testid="shell-start-' + game + '"]').click();
      await page.locator('[data-testid="shell-levels"]').waitFor();
      assert.equal(await page.locator('[data-testid="shell-levels"] [data-action="shell-pick-level"]').first().getAttribute("data-level"), "obhot");
    };

    const locks = ["kings:level:obhot", "truth:level:obhot", "fly:ver:obhot", "bald:ver:obhot"];
    await page.route("**/api/visibility", async route => {
      const response = await route.fetch();
      const data = await response.json();
      await route.fulfill({ response, json: { ...data, locked: locks } });
    });
    for (const game of ["kings", "truth", "flychess", "balddice"]) {
      await go("/" + game);
      await setup(game);
      await page.evaluate(async g => { await Visibility.refresh(); GameShell.openSetup(g); }, game);
      const before = await page.evaluate(g => GameShell.getPrefs(g).level, game);
      await page.locator('[data-testid="shell-level-obhot"]').click();
      const dialog = page.locator('[data-testid="locked-modal"]');
      await dialog.waitFor({ state: "visible" });
      // Clicking inside the dialog must not dismiss it.
      await dialog.locator("h2").click();
      assert.equal(await dialog.isVisible(), true, game);
      await dialog.getByRole("button", { name: "我知道了" }).click();
      await dialog.waitFor({ state: "hidden", timeout: 3000 });
      assert.equal(await page.evaluate(() => document.body.classList.contains("modal-open")), false, game);
      assert.equal(await page.evaluate(g => GameShell.getPrefs(g).level, game), before, game);
    }
    await page.unroute("**/api/visibility");

    const playTruth = async (id, truth, dare) => {
      await setup("truth");
      await page.locator('[data-testid="shell-level-' + id + '"]').click();
      assert.equal(await page.evaluate(() => GameShell.getPrefs("truth").level), id);
      await page.locator('[data-action="shell-play"]').click();
      await page.locator('[data-testid="tod-truth"]').click();
      assert.equal(await page.locator('[data-testid="tod-card"]').innerText().then(t => t.includes(truth)), true);
      assert.equal(await page.evaluate(() => Tod.solo.level), id);
      await page.evaluate(() => { Tod.nextSolo(); App.repaint(); });
      await page.locator('[data-testid="tod-dare"]').click();
      await page.locator('[data-testid="tod-card"]').waitFor();
      assert.equal(await page.evaluate(() => Tod.solo.card.text), dare);
    };

    await go("/truth");
    await playTruth("tv-saved1", "已存的真心話", "已存的大冒險");
    for (const [key, value] of Object.entries(stored)) {
      assert.equal(await page.evaluate(k => localStorage.getItem(k), key), value, key);
    }

    await go("/");
    const share = encodeDeckShare({ v: 1, game: "truth", name: "分享真心版本", truths: ["分享的真心話"], dares: ["分享的大冒險"] });
    await go("/truth#deckshare=" + share);
    await page.waitForFunction(() => DeckVersions.customs("truth").some(v => v.name === "分享真心版本"));
    const sharedId = await page.evaluate(() => DeckVersions.customs("truth").find(v => v.name === "分享真心版本").id);
    const imported = await page.evaluate(() => localStorage.getItem("tod-versions-v1"));
    const parsed = JSON.parse(imported);
    assert.deepEqual(Object.keys(parsed), ["v", "removed", "versions"]);
    assert.equal(parsed.v, 1);
    assert.deepEqual(parsed.versions[0], JSON.parse(stored["tod-versions-v1"]).versions[0]);
    await playTruth(sharedId, "分享的真心話", "分享的大冒險");
    await page.reload({ waitUntil: "load" });
    await page.waitForFunction(() => window.GameShell && window.App && window.App.user());
    assert.equal(await page.evaluate(() => localStorage.getItem("tod-versions-v1")), imported);
    assert.equal(await page.evaluate(() => localStorage.getItem("tod-custom-deck")), stored["tod-custom-deck"]);

    await go("/kings");
    await setup("kings");
    await page.locator('[data-testid="shell-level-kv-saved1"]').click();
    assert.equal(await page.evaluate(() => GameShell.getPrefs("kings").level), "kv-saved1");
    await page.locator('[data-action="shell-play"]').click();
    assert.equal(await page.evaluate(() => Solo.model.draft.intensity), "kv-saved1");
    assert.equal(await page.evaluate(() => localStorage.getItem("kings-game-versions-v1")), stored["kings-game-versions-v1"]);
    assert.deepEqual(errors, []);
  } finally {
    if (browser) await browser.close();
    await runtime.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
