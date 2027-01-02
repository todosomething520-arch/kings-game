import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { chromium } from "/usr/local/lib/pnpm/5/.pnpm/playwright-core@1.59.1/node_modules/playwright-core/index.mjs";
import { createServerApp } from "../server.js";
import { SEO_PAGES, verificationTokens, ORIGIN } from "../lib/seo.js";
import { BUILTIN } from "../lib/deck.js";
import { TRUTH, DARE } from "../lib/tod-deck.js";
function strings(value, out = []) {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) for (const v of value) strings(v, out);
  else if (value && typeof value === "object") for (const v of Object.values(value)) strings(v, out);
  return out;
}
const cardTexts = strings([BUILTIN, TRUTH, DARE]).filter(t => t.length >= 12);

async function start(env = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "kg-seo-"));
  const rt = createServerApp({ dataDir, sessionSecret: "seo-secret", env: { REDIRECT_OLD_HOST_TO: ORIGIN, ...env } });
  await new Promise(r => rt.httpServer.listen(0, "127.0.0.1", r));
  const port = rt.httpServer.address().port;
  const get = (route, { host = "partygame.ob-taiwan.com", method = "GET", headers = {} } = {}) => new Promise((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port, path: route, method, headers: { host, ...headers } }, res => {
      const chunks = [];
      res.on("data", c => chunks.push(c));
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on("error", reject);
    req.end();
  });
  return { rt, port, url: "http://127.0.0.1:" + port, get, async close() { await rt.close(); fs.rmSync(dataDir, { recursive: true, force: true }); } };
}

test("robots, sitemap, metadata, structured data and icons serve anonymous crawlers", async () => {
  const app = await start();
  try {
    const robots = await app.get("/robots.txt");
    assert.equal(robots.status, 200);
    assert.match(robots.headers["content-type"], /^text\/plain/);
    const r = robots.body.toString();
    assert.match(r, /^Allow: \/$/m);
    for (const p of ["/admin", "/api/", "/auth/", "/login", "/rooms/", "/account"]) assert.ok(r.includes("Disallow: " + p + "\n"), p);
    assert.ok(r.includes("Sitemap: " + ORIGIN + "/sitemap.xml"));

    const sitemap = await app.get("/sitemap.xml");
    assert.equal(sitemap.status, 200);
    assert.match(sitemap.headers["content-type"], /xml/);
    const xml = sitemap.body.toString();
    const locs = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]);
    assert.deepEqual(locs, SEO_PAGES.map(p => ORIGIN + p.path));
    const dates = [...xml.matchAll(/<lastmod>(.*?)<\/lastmod>/g)].map(m => m[1]);
    assert.equal(dates.length, locs.length);
    for (const d of dates) assert.match(d, /^\d{4}-\d{2}-\d{2}$/);

    const titles = new Set(), descriptions = new Set();
    for (const p of SEO_PAGES) {
      const res = await app.get(p.path, { headers: { "user-agent": "Googlebot" } });
      assert.equal(res.status, 200, p.path);
      assert.equal(res.headers["x-robots-tag"], undefined, p.path);
      const html = res.body.toString();
      const human = await app.get(p.path);
      assert.equal(human.body.toString(), html, "same HTML for crawler and visitor");
      assert.match(html, /<html lang="zh-Hant-TW">/);
      const title = /<title>(.*?)<\/title>/.exec(html)[1];
      const desc = /<meta name="description" content="([^"]+)"/.exec(html)[1];
      titles.add(title); descriptions.add(desc);
      assert.equal(title, p.title);
      assert.equal(desc, p.description);
      assert.ok(html.includes('<link rel="canonical" href="' + ORIGIN + p.path + '"'));
      const view = /<main id="view">([\s\S]*?)<\/main>/.exec(html)[1];
      assert.ok(view.includes(p.intro), p.path);
      if (!p.id) for (const g of SEO_PAGES.filter(g => g.id)) {
        assert.ok(view.includes(g.name));
        assert.ok(view.includes('href="' + g.path + '"'));
      }
      const ld = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)[1]);
      assert.equal(ld["@context"], "https://schema.org");
      const org = ld["@graph"].find(x => x["@type"] === "Organization");
      const site = ld["@graph"].find(x => x["@type"] === "WebSite");
      assert.equal(org.name, "OB-PARTY GAME");
      assert.ok(org.alternateName.includes("OB Taiwan"));
      assert.equal(org.url, ORIGIN + "/");
      assert.equal(site.name, "OB-PARTY GAME");
      assert.equal(site.url, ORIGIN + "/");
      assert.ok(org.logo.url.startsWith(ORIGIN + "/"));
      const logo = await app.get(new URL(org.logo.url).pathname);
      assert.equal(logo.status, 200);
      assert.equal(logo.body.readUInt32BE(16), 512);
      assert.equal(logo.body.readUInt32BE(20), 512);
      const head = html.split("</head>")[0];
      for (const icon of ["/favicon.ico?v=4", "/favicon-48.png?v=4", "/favicon-96.png?v=4", "/icon-192.png?v=3", "/apple-touch-icon.png?v=3"]) {
        assert.ok(head.includes('href="' + icon + '"'), icon);
      }
      assert.ok(cardTexts.length > 100);
      for (const text of cardTexts) assert.ok(!html.includes(text), "built-in card leaked into HTML");
    }
    assert.equal(titles.size, SEO_PAGES.length);
    assert.equal(descriptions.size, SEO_PAGES.length);
    const alias = (await app.get("/index.html")).body.toString();
    assert.ok(alias.includes('<link rel="canonical" href="' + ORIGIN + '/"'));

    for (const [file, size] of [["/favicon-48.png",48],["/favicon-96.png",96],["/icon-192.png",192],["/apple-touch-icon.png",180]]) {
      const res = await app.get(file);
      assert.equal(res.status, 200, file);
      assert.match(res.headers["content-type"], /image\/png/);
      assert.equal(res.body.readUInt32BE(16), size);
      assert.equal(res.body.readUInt32BE(20), size);
    }
    const ico = await app.get("/favicon.ico");
    assert.equal(ico.status, 200);
    assert.match(ico.headers["content-type"], /image\/(x-icon|vnd.microsoft.icon)/);
    assert.equal(ico.body.readUInt16LE(2), 1);
    const sizes = [];
    for (let i = 0; i < ico.body.readUInt16LE(4); i++) sizes.push(ico.body[6 + i * 16] || 256);
    assert.ok(sizes.includes(48));
    assert.equal((await app.get("/favicon.ico", { method: "HEAD" })).status, 200);

    for (const p of ["/login", "/admin", "/api/me", "/auth/line/callback", "/rooms/ABCD/qr.svg", "/kings?room=ABCD", "/share", "/share/example"]) {
      const res = await app.get(p);
      assert.match(String(res.headers["x-robots-tag"] || ""), /noindex/, p);
    }
  } finally { await app.close(); }
});

test("old host permanently redirects while private and static old-host responses are noindex", async () => {
  const app = await start();
  try {
    for (const p of ["/", "/kings", "/truth?x=1", "/robots.txt", "/sitemap.xml"]) {
      const res = await app.get(p, { host: "kings-game.onrender.com" });
      assert.equal(res.status, 301, p);
      const marker = p === "/robots.txt" || p === "/sitemap.xml" ? "" : (p.includes("?") ? "&" : "?") + "ob_from_old=1";
      assert.equal(res.headers.location, ORIGIN + p + marker);
      const clean = await app.get(p, { host: "kings-game.onrender.com", headers: { cookie: "ob-party-origin-migrated=1" } });
      assert.equal(clean.status, 301);
      assert.equal(clean.headers.location, ORIGIN + p);
    }
    for (const p of ["/favicon.ico", "/js/app.js", "/migrate-export"]) {
      const res = await app.get(p, { host: "kings-game.onrender.com" });
      assert.equal(res.status, 200, p);
      assert.match(String(res.headers["x-robots-tag"] || ""), /noindex/, p);
    }
    const marked = await app.get("/kings?ob_from_old=1");
    assert.ok(marked.body.toString().includes('<link rel="canonical" href="' + ORIGIN + '/kings"'));
  } finally { await app.close(); }
});

test("Search Console verification is configured only through the environment", async () => {
  assert.deepEqual(verificationTokens(""), []);
  assert.deepEqual(verificationTokens("googleabc123.html"), ["abc123"]);
  assert.deepEqual(verificationTokens("google-site-verification=abc_123"), ["abc_123"]);
  assert.deepEqual(verificationTokens('<meta name="google-site-verification" content="abc123" />'), ["abc123"]);
  assert.deepEqual(verificationTokens('"><script>alert(1)<\/script>'), []);
  const disabled = await start();
  const enabled = await start({ GOOGLE_SITE_VERIFICATION: "googleabc123.html" });
  try {
    assert.equal((await disabled.get("/googleabc123.html")).status, 404);
    assert.doesNotMatch((await disabled.get("/")).body.toString(), /google-site-verification/);
    const file = await enabled.get("/googleabc123.html");
    assert.equal(file.status, 200);
    assert.equal(file.body.toString(), "google-site-verification: googleabc123.html");
    assert.equal((await enabled.get("/googleother.html")).status, 404);
    assert.match((await enabled.get("/")).body.toString(), /<meta name="google-site-verification" content="abc123"/);
  } finally { await disabled.close(); await enabled.close(); }
});

test("rendered anonymous pages keep public introductions and require login to play", async () => {
  const app = await start();
  const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome" });
  try {
    for (const javaScriptEnabled of [false, true]) {
      const context = await browser.newContext({ javaScriptEnabled, viewport: { width: 390, height: 844 } });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", e => errors.push(e.message));
      for (const p of SEO_PAGES) {
        await page.goto(app.url + p.path);
        const landing = page.getByTestId("seo-landing");
        await landing.waitFor();
        await page.waitForFunction(() => !document.querySelector(".boot")).catch(() => {});
        if (javaScriptEnabled) await page.getByTestId("age-gate").waitFor();
        const text = await landing.innerText();
        assert.ok(text.includes(p.id ? p.name : "國王遊戲"));
        assert.equal(await page.title(), p.title);
        assert.equal(new URL(page.url()).pathname, p.path);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
        if (javaScriptEnabled) assert.equal(overflow, false, p.path);
      }
      if (javaScriptEnabled) {
        await page.goto(app.url + "/kings");
        await page.getByTestId("age-yes").click();
        await page.getByTestId("seo-login").waitFor();
        assert.equal(new URL(page.url()).pathname, "/kings");
        assert.match(await page.getByTestId("seo-landing").innerText(), /每人秘密抽/);
        await page.getByTestId("seo-login").click();
        await page.getByTestId("login-view").waitFor();
        await page.goto(app.url + "/truth?room=ABCD");
        await page.getByTestId("login-view").waitFor();
        assert.equal(new URL(page.url()).pathname, "/login");
        await page.goto(app.url + "/");
        await page.getByTestId("party-lobby").waitFor();
      }
      assert.deepEqual(errors, []);
      await context.close();
    }
  } finally { await browser.close(); await app.close(); }
});
