import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { chromium } from "/usr/local/lib/pnpm/5/.pnpm/playwright-core@1.59.1/node_modules/playwright-core/index.mjs";
import { createServerApp } from "../server.js";
import { GAME_REGISTRY } from "../lib/game-registry.js";

function cookieFor(id, secret) {
  const payload = id + "." + (Date.now() + 86400000);
  return { name: "kg_session", value: payload + "." + crypto.createHmac("sha256", secret).update(payload).digest("base64url"), domain: "127.0.0.1", path: "/" };
}
const split = (s) => String(s).split("\n").map(x => x.trim()).filter(Boolean);

test("admin and member deck editors reorder, append, edit and keep member drafts separate", { timeout: 180000 }, async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "kg-deck-editor-"));
  const secret = "deck-editor-test-secret";
  fs.writeFileSync(path.join(dataDir, "users.json"), JSON.stringify({ users: [
    { id: "adminuser000001", username: "adminuser", nickname: "管理員", identities: [{ provider: "ob", subject: "admin_sub" }] },
    { id: "memberuser00001", username: "member01", nickname: "小美", identities: [{ provider: "line", subject: "m1" }] },
  ] }));
  // Existing deck saved before drafts existed: it remains the applied version.
  fs.writeFileSync(path.join(dataDir, "user-decks.json"), JSON.stringify({
    "memberuser00001|kings|lv1": { lists: { cards: ["原本第一題", "原本第二題", "原本第三題"] }, updatedAt: new Date().toISOString() },
  }));
  const store = { content: null };
  const runtime = createServerApp({
    dataDir, sessionSecret: secret, adminEnv: { ADMIN_IDENTITIES: "ob:admin_sub" },
    env: { ADMIN_IDENTITIES: "ob:admin_sub" },
    officialStore: {
      configured: true,
      async load() { return { content: store.content || { hidden: [], locked: [] }, source: "remote" }; },
      async save(next) { store.content = JSON.parse(JSON.stringify(next)); return store.content; },
    },
  });
  let browser;
  try {
    await new Promise(r => runtime.httpServer.listen(0, "127.0.0.1", r));
    const url = "http://127.0.0.1:" + runtime.httpServer.address().port;
    browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
    const errors = [];
    const makePage = async (id) => {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: "block" });
      await context.addCookies([cookieFor(id, secret)]);
      await context.addInitScript(() => {
        if (sessionStorage.getItem("seeded")) return;
        sessionStorage.setItem("seeded", "1");
        localStorage.setItem("kings-game-adult-ok", "yes");
        localStorage.setItem("party-version-order-v1", JSON.stringify({ kings: ["lv6"], truth: ["lv7"] }));
      });
      const page = await context.newPage();
      page.setDefaultTimeout(10000);
      page.on("pageerror", e => errors.push(e.message));
      page.on("dialog", d => d.accept());
      await page.goto(url + (id.startsWith("admin") ? "/admin" : "/kings"), { waitUntil: "load" });
      return page;
    };
    const page = await makePage("memberuser00001");
    await page.waitForFunction(() => window.MyDeck && window.App && App.user() && window.OfficialContent && OfficialContent.loaded);
    const L = id => page.locator('[data-testid="' + id + '"]');
    const api = async (p, suffix, method = "GET", body) => {
      const r = await p.context().request.fetch(url + suffix, { method, data: body });
      return { status: r.status(), body: await r.json() };
    };
    const openMember = async (p, game, level) => {
      await p.evaluate(async ([g, l]) => { await MyDeck.open(g, l); }, [game, level]);
      await p.waitForFunction(([g, l]) => {
        const t = [...document.querySelectorAll("textarea[data-mydeck]")].find(x => x.dataset.deGame === g && x.dataset.deLevel === l);
        return t && t.dataset.deAttached;
      }, [game, level]);
    };
    const toolbar = p => p.locator('section.mydeck [data-testid="de-toolbar"]').first();

    await openMember(page, "kings", "lv1");
    assert.deepEqual(split(await L("mydeck-text").inputValue()), ["原本第一題", "原本第二題", "原本第三題"]);
    assert.match(await L("mydeck-draft-state").innerText(), /與遊戲使用中的版本一致/);

    // Every level and every OB熱門精選 tier in all four games.
    for (const g of GAME_REGISTRY) {
      await openMember(page, g.id, "obhot");
      for (const level of g.levels) {
        await page.evaluate(([g, l]) => MyDeck.handle("mydeck-tab", { dataset: { level: l } }), [g.id, level.id]);
        for (let tier = 0; tier < (level.id === "obhot" ? 4 : 1); tier++) {
          if (level.id === "obhot") await L("mydeck-tier-" + (tier + 1)).click();
          const count = g.id === "truth" ? 2 : 1;
          await page.waitForFunction(n => document.querySelectorAll('section.mydeck [data-testid="de-toolbar"]').length === n, count);
          assert.equal(await page.locator("textarea[data-mydeck]").first().getAttribute("data-de-level"), level.id, g.id + " " + level.id);
          assert.equal(await toolbar(page).getByRole("button", { name: "批量新增" }).isEnabled(), true);
        }
      }
    }

    // Reorder and individual edit/add/delete.
    await openMember(page, "kings", "lv1");
    await toolbar(page).locator('[data-testid="de-open-items"]').click();
    await L("de-down-0").click();
    assert.equal(await L("de-item-0").inputValue(), "原本第二題");
    await L("de-up-1").click();
    assert.equal(await L("de-item-0").inputValue(), "原本第一題");
    await L("de-down-0").click();
    await L("de-item-2").fill("第三題已修改");
    await L("de-single").fill("單條新增");
    await L("de-add").click();
    await L("de-single").fill("要刪除的題目");
    await L("de-add").click();
    await L("de-delete-4").click();
    await L("de-apply").click();
    await L("de-items-dialog").waitFor({ state: "detached" });
    const reordered = ["原本第二題", "原本第一題", "第三題已修改", "單條新增"];
    assert.deepEqual(split(await L("mydeck-text").inputValue()), reordered);

    // Bulk add trims, skips blanks and warns about duplicates.
    await toolbar(page).locator('[data-testid="de-open-add"]').click();
    await L("de-add-text").fill("  批量第一題  \n\n原本第一題\n批量第二題\n批量第一題\n   \n");
    assert.match(await L("de-add-warning").innerText(), /2 條重複/);
    assert.match(await L("de-add-count").innerText(), /讀取 4 條・將新增 2 條/);
    await L("de-add-skip").uncheck();
    assert.match(await L("de-add-count").innerText(), /將新增 4 條/);
    await L("de-add-skip").check();

    const shots = process.env.DECK_EDITOR_SCREENSHOTS === "1";
    if (shots) await page.screenshot({ path: "/workspace/deck-bulk-add.png" });
    await L("de-add-confirm").click();
    await L("de-add-dialog").waitFor({ state: "detached" });
    const draft = [...reordered, "批量第一題", "批量第二題"];
    assert.deepEqual(split(await L("mydeck-text").inputValue()), draft);

    await L("mydeck-save").click();
    await page.waitForFunction(() => document.querySelector('[data-testid="mydeck-draft-state"]')?.textContent.includes("有未送出的草稿"));
    let saved = await api(page, "/api/my-decks/kings/lv1");
    assert.deepEqual(saved.body.lists.cards, ["原本第一題", "原本第二題", "原本第三題"]);
    assert.deepEqual(saved.body.draft.lists.cards, draft);
    assert.deepEqual(await page.evaluate(() => MyDeck.kingsPool("lv1").map(x => x.template)), saved.body.lists.cards);
    if (shots) {
      await page.evaluate(() => { document.querySelectorAll(".de-toast, .toast, #toast, [role=alert]").forEach(x => { if (!x.closest(".mydeck")) x.style.display = "none"; }); const el = document.querySelector("[data-mydeck-draft-wrap]"); window.scrollTo(0, window.scrollY + el.getBoundingClientRect().top - 72); });
      await page.screenshot({ path: "/workspace/deck-editor-member.png" });
    }

    // Another device sees the same draft.
    const other = await makePage("memberuser00001");
    await other.waitForFunction(() => window.MyDeck && window.App && App.user());
    await openMember(other, "kings", "lv1");
    assert.deepEqual(split(await other.locator('[data-testid="mydeck-text"]').inputValue()), draft);
    await other.context().close();

    await L("mydeck-publish").click();
    await page.waitForFunction(() => MyDeck.kingsPool("lv1").length === 6);
    saved = await api(page, "/api/my-decks/kings/lv1");
    assert.deepEqual(saved.body.lists.cards, draft);
    assert.equal(saved.body.draft, undefined);

    // Restore only changes the draft until publishing.
    await L("mydeck-restore").click();
    await page.locator('[data-action="mydeck-restore-yes"]').click();
    await page.waitForFunction(() => document.querySelector('[data-testid="mydeck-message"]')?.textContent.includes("送出更新"));
    saved = await api(page, "/api/my-decks/kings/lv1");
    assert.deepEqual(saved.body.lists.cards, draft);
    assert.equal(saved.body.draft.action, "remove");
    await L("mydeck-save").click();
    saved = await api(page, "/api/my-decks/kings/lv1");
    assert.equal(saved.body.draft.action, "remove");
    await L("mydeck-publish").click();
    await page.waitForFunction(() => !MyDeck.override("kings", "lv1"));

    // Member OB熱門精選 tiers persist independently.
    for (const g of GAME_REGISTRY) {
      await openMember(page, g.id, "obhot");
      await L("mydeck-tier-3").click();
      await toolbar(page).locator('[data-testid="de-open-add"]').click();
      await L("de-add-text").fill("會員新增 " + g.id);
      await L("de-add-confirm").click();
      await L("de-add-dialog").waitFor({ state: "detached" });
      await L("mydeck-publish").click();
      await page.waitForFunction(game => Boolean(MyDeck.override(game, "obhot")?.tiers), g.id);
      const tiers = await page.evaluate(game => OBHotUI.tiers(game, "truth"), g.id);
      assert.equal(tiers.length, 4);
      assert.equal(tiers[2].at(-1), "會員新增 " + g.id);
      assert.equal(tiers[0].includes("會員新增 " + g.id), false);
    }

    // Fly chess: cell effects travel with the cells.
    await openMember(page, "flychess", "multi-simple");
    const beforeFly = split(await L("mydeck-text").inputValue());
    assert.equal(beforeFly.length, 50);
    await toolbar(page).locator('[data-testid="de-open-items"]').click();
    await L("de-item-0").fill("前進2格");
    await L("de-down-0").click();
    await L("de-apply").click();
    await L("mydeck-publish").click();
    await page.waitForFunction(() => Boolean(MyDeck.override("flychess", "multi-simple")));
    const moved = await page.evaluate(() => MyDeck.flyBoard("multi-simple").map((c, i) => ({ text: c.text, kind: FlyRules.cellEffect("multi-simple", i, c).kind })));
    assert.equal(moved[1].kind, "forward");
    assert.equal(moved[0].text, beforeFly[1]);

    // Lv legacy restore drafts keep their original meaning.
    const r6 = await api(page, "/api/my-decks/kings/lv6/restore", "POST", { draft: true });
    assert.equal(r6.status, 200);
    assert.equal((await api(page, "/api/my-decks/kings/lv6")).body.lists, null);
    assert.equal((await api(page, "/api/my-decks/kings/lv6/publish", "POST", { useDraft: true })).status, 200);

    // Unified level lists use and update the existing version order.
    for (const game of ["kings", "truth", "flychess", "balddice"]) {
      await page.evaluate(g => GameShell.openSetup(g), game);
      const ids = () => page.locator('[data-testid="shell-levels"] [data-action="shell-pick-level"]').evaluateAll(els => els.map(e => e.dataset.level));
      const initial = await ids();
      assert.equal(initial[0], "obhot");
      if (game === "kings") assert.equal(initial[1], "lv6");
      if (game === "truth") assert.equal(initial[1], "lv7");
      await L("shell-order-toggle").click();
      const custom = { kings: "lv7", truth: "lv6", flychess: "multi-custom", balddice: "custom" }[game];
      const at = initial.indexOf(custom);
      await page.locator('[data-testid="shell-order-' + custom + '"] [data-order-dir="-1"]').click();
      const after = await ids();
      assert.equal(after[0], "obhot");
      const cat = custom.startsWith("multi-") ? "multi" : null;
      if (!cat) assert.equal(after.indexOf(custom), at - 1, game);
      else assert.ok(after.indexOf(custom) < at);
      const key = game === "flychess" ? "flychess-multi" : game === "balddice" ? "balddice-qingqu" : game;
      const order = await page.evaluate(k => JSON.parse(localStorage.getItem("party-version-order-v1"))[k], key);
      assert.ok(order.includes(custom));
      await page.evaluate(g => GameShell.openSetup(g), game);
      await L("shell-order-toggle").click();
    }

    // Admin editor: every registered level and OB tier.
    const admin = await makePage("adminuser000001");
    await admin.locator('[data-testid="admin-section-kings"]').waitFor();
    await admin.locator('[data-testid="admin-obhot"]').waitFor();
    const section = { kings: "kings", truth: "truth", flychess: "fly", balddice: "bald" };
    for (const g of GAME_REGISTRY) {
      await admin.locator('[data-testid="admin-obhot-game-' + g.id + '"]').click();
      await admin.waitForFunction(() => document.querySelectorAll("textarea[data-hot-tier][data-de-attached]").length === 4);
      for (const level of g.levels.filter(l => l.id !== "obhot")) {
        const item = admin.locator('[data-testid="admin-' + section[g.id] + "-" + level.id.replace(":", "-") + '"]');
        assert.equal(await item.count(), 1, g.id + " " + level.id);
        await admin.waitForFunction(id => {
          const el = [...document.querySelectorAll("[data-testid]")].find(x => x.dataset.testid === id);
          return el && el.querySelector('[data-testid="de-toolbar"]');
        }, "admin-" + section[g.id] + "-" + level.id.replace(":", "-"));
      }
    }
    const A = id => admin.locator('[data-testid="' + id + '"]');
    const kings = admin.locator('[data-testid="admin-kings-lv1"]');
    await kings.locator("summary").click();
    const adminText = kings.locator("textarea[data-list]");
    const officialBefore = split(await adminText.inputValue());
    await kings.locator('[data-testid="de-open-add"]').click();
    await A("de-add-text").fill("官方新增一\n官方新增二");
    await A("de-add-confirm").click();
    await kings.locator('[data-testid="de-open-items"]').click();
    await A("de-down-0").click();
    await A("de-item-2").fill("官方單條修改");
    await A("de-single").fill("官方單條新增");
    await A("de-add").click();
    await A("de-delete-3").click();
    if (shots) {
      await A("de-items-dialog").locator("[data-de-body]").evaluate(el => { el.scrollTop = 0; });
      await admin.screenshot({ path: "/workspace/deck-editor-admin.png" });
    }
    await A("de-apply").click();
    const expected = [officialBefore[1], officialBefore[0], "官方單條修改", ...officialBefore.slice(4), "官方新增一", "官方新增二", "官方單條新增"];
    assert.deepEqual(split(await kings.locator("textarea[data-list]").inputValue()), expected);
    await A("admin-save-kings").click();
    await admin.waitForFunction(() => document.querySelector('[data-testid="admin-status-kings"]')?.textContent.includes("已儲存"));
    assert.deepEqual(store.content.kings.lv1.cards, expected);

    // Replace-all remains available in per-item admin mode.
    await A("admin-peritem-toggle-kings-lv6").evaluate(el => { el.closest("details").open = true; el.click(); });
    const lv6 = A("admin-kings-lv6");
    await lv6.locator('[data-testid="de-open-bulk"]').click();
    await A("de-bulk-edit").fill("官方 Lv6 第一題\n官方 Lv6 第二題");
    await A("de-apply").click();
    await A("admin-save-kings").click();
    await admin.waitForFunction(() => document.querySelector('[data-testid="admin-status-kings"]')?.textContent.includes("已儲存"));
    assert.deepEqual(store.content.kings.lv6.cards, ["官方 Lv6 第一題", "官方 Lv6 第二題"]);

    const hot = A("admin-obhot");
    await A("admin-obhot-game-truth").click();
    const tier2 = hot.locator(".obhot-admin-tier").nth(1);
    await tier2.locator('[data-testid="de-open-add"]').click();
    await A("de-add-text").fill("官方熱門新增");
    await A("de-add-confirm").click();
    await A("admin-obhot-save").click();
    await admin.waitForFunction(() => document.querySelector('[data-testid="admin-obhot-status"]')?.textContent === "已儲存");
    assert.equal(store.content.obhot.truth.tiers[1].at(-1), "官方熱門新增");

    const fly = A("admin-fly-multi-simple");
    await fly.locator("summary").click();
    await fly.locator('[data-testid="de-open-items"]').first().click();
    await A("de-item-0").fill("後退2格");
    await A("de-down-0").click();
    await A("de-apply").click();
    await A("admin-save-fly").click();
    await admin.waitForFunction(() => document.querySelector('[data-testid="admin-status-fly"]')?.textContent.includes("已儲存"));
    assert.equal(store.content.fly["multi-simple"].board[1].back, 2);

    await page.reload({ waitUntil: "load" });
    await page.waitForFunction(() => window.App && App.user() && window.OfficialContent && OfficialContent.loaded);
    const latestOfficial = await api(page, "/api/official-content");
    await page.evaluate(c => OfficialContent.apply(c), latestOfficial.body.content);
    assert.deepEqual(await page.evaluate(() => DeckVersions.kingsCommands("lv6").map(x => x.template)), ["官方 Lv6 第一題", "官方 Lv6 第二題"]);
    assert.deepEqual(errors, []);
  } finally {
    if (browser) await browser.close();
    await runtime.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
