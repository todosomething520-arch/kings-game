import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { chromium } from "/usr/local/lib/pnpm/5/.pnpm/playwright-core@1.59.1/node_modules/playwright-core/index.mjs";
import { createServerApp } from "../server.js";
import { createShareStore } from "../lib/share.js";
import { cleanReviewText } from "../lib/reviews.js";
import worker from "../worker/worker.js";

function d1() {
  const sqlite = new DatabaseSync(":memory:");
  class Statement {
    constructor(sql, args = []) { this.sql = sql; this.args = args; }
    bind(...args) { return new Statement(this.sql, args); }
    async first() { return sqlite.prepare(this.sql).get(...this.args) || null; }
    async all() { return { results: sqlite.prepare(this.sql).all(...this.args) }; }
    async run() { const r = sqlite.prepare(this.sql).run(...this.args); return { meta: { changes: Number(r.changes) } }; }
  }
  return {
    sqlite,
    prepare: (sql) => new Statement(sql),
    async batch(statements) {
      sqlite.exec("BEGIN");
      try { const out = []; for (const st of statements) out.push(await st.run()); sqlite.exec("COMMIT"); return out; }
      catch (err) { sqlite.exec("ROLLBACK"); throw err; }
    },
  };
}

const jpeg = "data:image/jpeg;base64," + Buffer.from([255,216,255,224,0,16,74,70,73,70,0,1,255,217]).toString("base64");
const base = { game: "kings", stars: 5, nickname: "訪客", text: "很好玩" };

for (const mode of ["r2", "d1", "local"]) {
  test("player reviews: posting, privacy, moderation and rate limits (" + mode + ")", async () => {
    const db = d1();
    db.sqlite.exec("CREATE TABLE app_users (id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE, json TEXT NOT NULL, created_at INTEGER NOT NULL)");
    const objects = new Map();
    const bucket = {
      async put(k, v) { objects.set(k, new Uint8Array(v)); },
      async get(k) { return objects.has(k) ? { arrayBuffer: async () => objects.get(k).buffer.slice(objects.get(k).byteOffset, objects.get(k).byteOffset + objects.get(k).byteLength) } : null; },
      async delete(keys) { for (const k of [].concat(keys)) objects.delete(k); },
    };
    const env = { DB: db, STORE_SECRET: "store-test-secret", ...(mode === "r2" ? { REVIEWS_BUCKET: bucket } : {}) };
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kg-reviews-"));
    let runtime, url;
    const start = async (adminId = "") => {
      if (runtime) await runtime.close();
      runtime = createServerApp({
        dataDir: dir, sessionSecret: "review-secret",
        env: mode === "local" ? { ADMIN_USER_IDS: adminId } : { OFFICIAL_STORE_URL: "https://store.example/content", OFFICIAL_STORE_SECRET: "store-test-secret", ADMIN_USER_IDS: adminId },
        storeFetchImpl: async (u, init) => String(u).endsWith("/content") ? new Response(JSON.stringify({ ok: true, content: null })) : worker.fetch(new Request(u, init), env),
        shareStore: createShareStore({ memory: true }),
      });
      await new Promise(r => runtime.httpServer.listen(0, "127.0.0.1", r));
      url = "http://127.0.0.1:" + runtime.httpServer.address().port;
    };
    let ip = 0;
    const api = (route, { cookie = "", body, address, headers = {} } = {}) => fetch(url + route, {
      method: body ? "POST" : "GET",
      headers: { "x-forwarded-for": address || "10.0.0." + (++ip), ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
    const post = (extra = {}, opts = {}) => api("/api/reviews", { ...opts, body: { ...base, ...extra } });
    try {
      if (mode !== "local") {
        assert.equal((await worker.fetch(new Request("https://store.example/reviews", { method: "POST", body: JSON.stringify({ op: "list" }) }), env)).status, 403);
      }
      await start();
      const reg = await api("/api/register", { body: { username: "reviewadmin", password: "password123", nickname: "管理員" } });
      const admin = reg.headers.getSetCookie().find(c => c.startsWith("kg_session=")).split(";")[0];
      const adminId = (await reg.json()).user.id;
      await start(adminId);

      const firstRes = await post({
        text: "<b>很好玩</b> https://spam.example/x 他媽的也沒關係",
        improvement: "只有管理員知道的建議", image: jpeg, thumb: jpeg, page: "/kings", screen: "390x844",
      }, { headers: { "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1" } });
      assert.equal(firstRes.status, 201, await firstRes.clone().text());
      const first = (await firstRes.json()).review;
      assert.doesNotMatch(first.text, /[<>]|spam|https/);
      assert.match(first.text, /很好玩/);
      assert.match(first.text, /他媽的/);

      const second = (await (await post({ game: "truth", stars: 3, text: "=2+2", nickname: "第二位" })).json()).review;
      await post({ game: "kings", stars: 3, text: "第三篇" });

      const pubRes = await api("/api/reviews");
      const pub = await pubRes.json();
      assert.equal(pub.reviews.length, 3);
      assert.equal(pub.reviews[2].id, first.id);
      const serialized = JSON.stringify(pub);
      for (const secret of ["improvement", "只有管理員知道的建議", "device", "iPhone", '"page"', "rateKeys"]) assert.ok(!serialized.includes(secret), secret);
      const avg = pub.summary.find(s => s.game === "kings");
      assert.equal(avg.count, 2); assert.equal(avg.average, 4);
      assert.equal((await (await api("/api/reviews?game=truth")).json()).reviews[0].id, second.id);

      const img = await api("/api/reviews/" + first.id + "/image?size=thumb");
      assert.equal(img.status, 200);
      assert.equal(img.headers.get("content-type"), "image/jpeg");
      if (mode === "r2") assert.equal(objects.size, 2);
      if (mode === "d1") assert.equal(db.sqlite.prepare("SELECT COUNT(*) AS n FROM player_review_images").get().n, 1);

      for (const [extra, status] of [
        [{ text: "" },400], [{ text: "字".repeat(501) },400], [{ stars: 0 },400], [{ stars: 6 },400],
        [{ game: "unknown" },400], [{ nickname: "" },400], [{ improvement: "字".repeat(501) },400],
        [{ website: "bot" },400], [{ image: "data:image/svg+xml;base64,PHN2Zz4=" },400],
        [{ image: "data:image/jpeg;base64," + Buffer.alloc(300001, 255).toString("base64") },413],
      ]) assert.equal((await post(extra)).status, status, JSON.stringify(Object.keys(extra)));

      assert.equal((await post({}, { headers: { origin: "https://evil.example" } })).status, 403);
      assert.equal((await api("/api/admin/reviews")).status, 403);
      assert.equal((await api("/api/admin/reviews.csv")).status, 403);
      assert.equal((await api("/api/admin/reviews/" + first.id + "/delete", { body: {} })).status, 403);

      const adminList = await (await api("/api/admin/reviews", { cookie: admin })).json();
      const a = adminList.reviews.find(r => r.id === first.id);
      assert.equal(a.improvement, "只有管理員知道的建議");
      assert.match(a.device, /iPhone.*Safari.*390x844/);
      assert.equal(a.page, "/kings");

      assert.equal((await api("/api/admin/reviews/" + first.id + "/hide", { cookie: admin, body: {} })).status, 200);
      assert.equal((await (await api("/api/reviews")).json()).reviews.length, 2);
      assert.equal((await api("/api/reviews/" + first.id + "/image")).status, 404);
      assert.equal((await api("/api/reviews/" + first.id + "/image?admin=1", { cookie: admin })).status, 200);
      assert.equal((await (await api("/api/admin/reviews?status=hidden", { cookie: admin })).json()).reviews.length, 1);
      const csv = await (await api("/api/admin/reviews.csv", { cookie: admin })).text();
      assert.match(csv, /只有管理員知道的建議/);
      assert.match(csv, /'=2\+2/);
      assert.equal((await api("/api/admin/reviews/" + first.id + "/show", { cookie: admin, body: {} })).status, 200);

      await start(adminId);
      assert.equal((await (await api("/api/reviews")).json()).reviews.length, 3);

      let visitor = "";
      for (let i = 0; i < 3; i++) {
        const r = await post({}, { address: "192.0.2.1", cookie: visitor });
        assert.equal(r.status, 201, await r.clone().text());
        if (!visitor) visitor = r.headers.getSetCookie().find(c => c.startsWith("ob_review_visitor=")).split(";")[0];
      }
      assert.equal((await post({ image: jpeg }, { address: "192.0.2.1" })).status, 429);
      assert.equal((await post({}, { address: "192.0.2.2", cookie: visitor })).status, 429);
      if (mode === "r2") assert.equal(objects.size, 2);

      assert.equal((await api("/api/admin/reviews/" + first.id + "/delete", { cookie: admin, body: {} })).status, 200);
      assert.equal((await api("/api/reviews/" + first.id + "/image")).status, 404);
      if (mode === "r2") assert.equal(objects.size, 0);
      if (mode === "d1") assert.equal(db.sqlite.prepare("SELECT COUNT(*) AS n FROM player_review_images").get().n, 0);

      const page = await api("/reviews");
      assert.equal(page.status, 200);
      assert.match(page.headers.get("x-robots-tag"), /noindex/);
      assert.match(await page.text(), /<meta name="robots" content="noindex/);
      assert.doesNotMatch(await (await api("/sitemap.xml")).text(), /\/reviews/);
    } finally {
      if (runtime) await runtime.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
}

test("review text removes encoded markup and bare links", () => {
  assert.equal(cleanReviewText("&lt;script&gt;alert(1)&lt;/script&gt;嗨 www.example.com example.tw/path"), "嗨");
  assert.equal(cleanReviewText("[看看](https://example.com) 3.5 分"), "看看 3.5 分");
});

test("mobile browser: review entries, game preselection, compressed screenshot and admin", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kg-review-browser-"));
  let runtime, browser;
  try {
    // Register first to learn the account id, then restart with that account as admin.
    runtime = createServerApp({ dataDir: dir, sessionSecret: "review-browser", env: {} });
    await new Promise(r => runtime.httpServer.listen(0, "127.0.0.1", r));
    let url = "http://127.0.0.1:" + runtime.httpServer.address().port;
    const reg = await fetch(url + "/api/register", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "reviewmember", password: "password123", nickname: "小明" }) });
    const cookie = reg.headers.getSetCookie().find(c => c.startsWith("kg_session=")).split(";")[0];
    const id = (await reg.json()).user.id;
    await runtime.close();
    runtime = createServerApp({ dataDir: dir, sessionSecret: "review-browser", env: { ADMIN_USER_IDS: id } });
    await new Promise(r => runtime.httpServer.listen(0, "127.0.0.1", r));
    url = "http://127.0.0.1:" + runtime.httpServer.address().port;

    browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome" });
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.addCookies([{ name: "kg_session", value: cookie.slice("kg_session=".length), url }]);
    await context.addInitScript(() => localStorage.setItem("kings-game-adult-ok", "yes"));
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));

    for (const [route, game, sel] of [
      ["/", "site", '[data-testid="party-lobby"]'],
      ["/kings", "kings", '[data-testid="shell-menu-kings"]'],
      ["/truth", "truth", '[data-testid="shell-menu-truth"]'],
      ["/flychess", "flychess", '[data-testid="shell-menu-flychess"]'],
      ["/balddice", "balddice", '[data-testid="shell-menu-balddice"]'],
    ]) {
      await page.goto(url + route);
      await page.locator(sel).waitFor();
      await page.getByTestId("review-open").click();
      assert.equal(await page.getByTestId("review-game").inputValue(), game);
      await page.waitForFunction(() => document.querySelector('[data-testid="review-nickname"]').value === "小明");
      await page.getByRole("button", { name: "取消" }).click();
    }

    await page.goto(url + "/kings");
    await page.getByTestId("review-open").click();
    await page.locator('.rv-star-option').nth(3).click();
    await page.getByTestId("review-text").fill("瀏覽器測試心得");
    await page.getByTestId("review-improvement").fill("字可以再大一點");
    await page.getByTestId("review-file").setInputFiles("/workspace/kings-game/public/icon-512.png");
    await page.locator(".rv-preview").waitFor();
    const uploaded = page.waitForRequest(r => r.url().endsWith("/api/reviews") && r.method() === "POST");
    await page.getByTestId("review-submit").click();
    const sent = (await uploaded).postDataJSON();
    assert.match(sent.image, /^data:image\/(jpeg|webp);base64,/);
    assert.ok(Buffer.from(sent.image.split(",")[1], "base64").length <= 300000);
    await page.getByTestId("review-success").waitFor();
    await page.getByRole("button", { name: "查看玩家心得" }).click();
    await page.getByTestId("review-card").waitFor();
    assert.match(await page.getByTestId("review-card").innerText(), /瀏覽器測試心得/);
    assert.doesNotMatch(await page.locator("body").innerText(), /字可以再大一點/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
    await page.locator('[data-rv-filter="truth"]').click();
    await page.locator(".rv-empty").waitFor();

    await page.goto(url + "/admin");
    await page.getByTestId("admin-reviews").locator("summary").click();
    await page.getByTestId("admin-review").waitFor();
    assert.match(await page.getByTestId("admin-review").innerText(), /字可以再大一點/);
    await page.getByTestId("admin-review").getByRole("button", { name: "隱藏", exact: true }).click();
    await page.getByTestId("admin-review").getByRole("button", { name: "取消隱藏" }).waitFor();
    page.once("dialog", d => d.accept());
    await page.getByTestId("admin-review").getByRole("button", { name: "刪除", exact: true }).click();
    await page.getByTestId("admin-review").waitFor({ state: "detached" });
    assert.deepEqual(errors, []);
  } finally {
    if (browser) await browser.close();
    if (runtime) await runtime.close().catch(() => {});
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
