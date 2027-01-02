import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import express from "express";
import { addSocialMeta } from "./lib/social-meta.js";
import { applySeo, robotsTxt, sitemapXml, verificationTokens } from "./lib/seo.js";
import fs from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Server } from "socket.io";
import QRCode from "qrcode";
import { createStore, GameError, normalizeCode } from "./lib/game.js";
import { createAuth } from "./lib/auth.js";
import { createUserStore, USER_STORE_MESSAGE } from "./lib/user-store.js";
import { createUserDeckStore, validateLists, validTarget, fieldsOf, registeredGameIds } from "./lib/user-decks.js";
import { createUserUnlockStore } from "./lib/user-unlocks.js";
import { appBaseUrl, createOAuth } from "./lib/oauth.js";
import { createTodStore, TodError } from "./lib/tod.js";
import { OBHOT_NAME, obhotTiers, obhotValidTiers } from "./lib/obhot.js";
import { GAME_REGISTRY as OBHOT_GAMES, levelById as obhotLevel } from "./lib/game-registry.js";
import { createFlyStore, FlyError } from "./lib/flychess.js";
import { adminConfig, isAdminAccount } from "./lib/admin.js";
import { defaultCustomDeck } from "./lib/deck.js";
import { defaultTodDeck } from "./lib/tod-deck.js";
import { applySection, factoryDefaults, DECK_OFFICIAL_IDS, sanitizeOfficial, cleanSupportSettings, supportLinks } from "./lib/official-content.js";
import { createSupportStore } from "./lib/support-store.js";
import { createStatsStore, taipeiDay } from "./lib/stats-store.js";
import { mountReviews } from "./lib/reviews.js";
import { normalizePlaytime, PLAYTIME_RANGES } from "./lib/playtime.js";
import { sendWebPush } from "./lib/webpush.js";
import { createOfficialStore } from "./lib/official-store.js";
import { VISIBILITY_GROUPS, VISIBILITY_IDS, LOCKABLE_IDS, cleanHidden, cleanLocked, levelLockKey, LOCKED_MESSAGE, flyVisibilityKeys, MESSAGE as PREPARING, preparingPage } from "./lib/visibility.js";
import { authorHash, authorKeyOf, cleanShareText, createShareStore, LIMITS, newId, validatePostInput } from "./lib/share.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CODE_PATTERN = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$/;


const BUILD_STARTED = String(Date.now());
let cachedBuildId = "";
function appBuildId() {
  if (cachedBuildId) return cachedBuildId;
  let id = process.env.RENDER_GIT_COMMIT || "";
  if (!id) {
    try {
      id = execFileSync("git", ["rev-parse", "HEAD"], { cwd: __dirname, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    } catch { id = ""; }
  }
  cachedBuildId = id || BUILD_STARTED;
  return cachedBuildId;
}

export function createServerApp(options = {}) {
  const app = express();
  const httpServer = createServer(app);
  const io = new Server(httpServer, { maxHttpBufferSize: 100_000 });
  const store = createStore();
  const tod = createTodStore();
  const fly = createFlyStore();
  const authEnv = options.env || process.env;
  const userStore = options.userStore || (authEnv.OFFICIAL_STORE_URL && authEnv.OFFICIAL_STORE_MEMORY !== "1"
    ? createUserStore({
      baseUrl: String(authEnv.OFFICIAL_STORE_URL).replace(/\/content\/?$/, ""),
      secret: authEnv.OFFICIAL_STORE_SECRET,
      fetchImpl: options.storeFetchImpl || fetch,
    })
    : null);
  const auth = createAuth({
    dataDir: options.dataDir,
    secret: options.sessionSecret,
    userStore,
    cacheMs: options.userCacheMs ?? 20000,
    secureCookies: authEnv.NODE_ENV === "production",
  });
  const oauth = createOAuth({
    secret: options.sessionSecret || process.env.SESSION_SECRET,
    env: options.env || process.env,
    fetchImpl: options.fetchImpl || fetch,
    googleJwksUrl: options.googleJwksUrl,
  });
  const graceTimers = new Map();

  app.disable("x-powered-by");
  app.use((req, res, next) => {
    const host = String(req.get("host") || "").toLowerCase().replace(/:\d+$/, "");
    const p = req.path.toLowerCase();
    if (host.endsWith(".onrender.com") || /^\/(admin|api|auth|login|rooms|account|migrate-import|migrate-export|socket\.io|share|reviews)(\/|$)/.test(p)) {
      res.setHeader("X-Robots-Tag", "noindex, nofollow");
    }
    next();
  });
  app.use(async (req, res, next) => {
    if (!auth.remote || !req.headers.cookie || req.path === "/api/logout" || req.path === "/health" || req.path.startsWith("/socket.io/")) return next();
    if (req.path === "/og-image.png" || /^\/(js|css|img|images|assets|fonts|icons|sounds|audio|media)\//.test(req.path)) return next();
    let state;
    try {
      state = await auth.preload(req.headers.cookie);
    } catch {
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("Retry-After", "10");
      if (req.path.startsWith("/api/")) {
        res.status(503).json({ ok: false, error: USER_STORE_MESSAGE });
      } else {
        res.status(503).type("html").send('<!doctype html><html lang="zh-Hant-TW"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>請稍後再試</title><body style="font-family:sans-serif;padding:24px"><h1>請稍後再試</h1><p>' + USER_STORE_MESSAGE + '</p><p><a href="">重新載入</a></p></body></html>');
      }
      return;
    }
    auth.runWithUser(state, next);
  });
  // ===== Origin migration / redirect to the new site URL =====
  // Same service, two hosts: when REDIRECT_OLD_HOST_TO is set (for example https://partygame.ob-taiwan.com),
  // page requests whose Host is the old onrender host get the migration/redirect page. Unset = no redirect.
  const OLD_HOSTS = new Set(["kings-game.onrender.com"]);
  const redirectTo = (() => {
    const raw = String((options.env || process.env).REDIRECT_OLD_HOST_TO || "").trim();
    if (!raw) return "";
    try {
      const u = new URL(raw);
      if (u.protocol !== "https:" && u.protocol !== "http:") return "";
      return u.origin;
    } catch { return ""; }
  })();
  const redirectPageHtml = redirectTo
    ? fs.readFileSync(path.join(__dirname, "lib", "redirect-page.html"), "utf8")
      .replaceAll("__TARGET_JSON__", JSON.stringify(redirectTo).replace(/</g, "\\u003c"))
      .replaceAll("__TARGET__", redirectTo.replace(/"/g, "%22"))
    : "";
  if (redirectTo) {
    app.use((req, res, next) => {
      if (req.method !== "GET" && req.method !== "HEAD") return next();
      const p = req.path;
      if (p === "/migrate-export") return next();
      if (p === "/health" || p === "/og-image.png" || p === "/migrate-import" || p === "/manifest.webmanifest" || /^\/(api|auth|socket\.io|js|css|rooms|admin\/sw\.js|admin\/icon-|admin\/manifest)/.test(p)) return next();
      if (p !== "/robots.txt" && p !== "/sitemap.xml" && /\.[a-z0-9]{2,5}$/i.test(p) && !/\.html$/i.test(p)) return next();
      const reqHost = String(req.get("host") || "").toLowerCase().replace(/:\d+$/, "");
      if (!OLD_HOSTS.has(reqHost)) return next();
      let targetHost = "";
      try { targetHost = new URL(redirectTo).host.toLowerCase(); } catch {}
      if (targetHost && targetHost === reqHost) return next();
      res.setHeader("Cache-Control", "no-store");
      const original = req.originalUrl.startsWith("/") ? req.originalUrl : "/";
      let destination = redirectTo + original;
      if (p !== "/robots.txt" && p !== "/sitemap.xml" && !/^\/google[A-Za-z0-9_-]+\.html$/.test(p)) {
        const migrated = /(?:^|;)\s*ob-party-origin-migrated=1(?:;|$)/.test(String(req.headers.cookie || ""));
        if (!migrated) {
          const marker = "ob_from_old=1";
          destination += original.includes("?") ? (original.endsWith("?") || original.endsWith("&") ? "" : "&") + marker : "?" + marker;
        }
      }
      res.redirect(301, destination);
    });

    app.get("/migrate-export", (req, res, next) => {
      const host = String(req.get("host") || "").toLowerCase().replace(/:\d+$/, "");
      if (!OLD_HOSTS.has(host)) return next();
      res.setHeader("Cache-Control", "no-store");
      res.status(200).type("html").send(redirectPageHtml);
    });
  }

  // Receives large migrations posted by the old origin (form POST, so it works cross-origin).
  app.post("/migrate-import", express.urlencoded({ extended: false, limit: "8mb" }), (req, res) => {
    const body = req.body || {};
    const data = typeof body.data === "string" && /^1[dp]\.[A-Za-z0-9_-]+$/.test(body.data) && body.data.length <= 8_000_000 ? body.data : "";
    let dest = "/";
    const rawPath = typeof body.path === "string" ? body.path : "/";
    if (/^\/(?!\/)[^\s\\]*$/.test(rawPath) && rawPath.length <= 2000) dest = rawPath;
    const rawHash = typeof body.hash === "string" ? body.hash : "";
    if (/^#[^\s]*$/.test(rawHash) && rawHash.length <= 200000 && !rawHash.includes("migrate=")) dest += rawHash;
    const html = fs.readFileSync(path.join(__dirname, "lib", "migrate-receive.html"), "utf8")
      .replace("__DATA_JSON__", JSON.stringify(data).replace(/</g, "\\u003c"))
      .replace("__DEST_JSON__", JSON.stringify(dest).replace(/</g, "\\u003c"));
    res.setHeader("Cache-Control", "no-store");
    res.type("html").send(html);
  });

  app.set("trust proxy", 1);
  app.use(express.json({ limit: "1mb" }));

  function refuseCrossSite(req, res, next) {
    const site = req.get("sec-fetch-site");
    if (site && site !== "same-origin" && site !== "none") {
      res.status(403).json({ ok: false, error: "這個請求不是從本站送出的" });
      return;
    }
    next();
  }

  function sendUser(res, user, req) {
    res.setHeader("Set-Cookie", auth.cookieFor(user.id, req));
    recordStats({ op: "login", user_id: user.id, ...(options.statsNow ? { now: options.statsNow() } : {}) });
    res.json({ ok: true, user });
  }

  app.get("/api/me", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const user = auth.userFromCookie(req.headers.cookie);
    res.json({ ok: true, user });
  });

  app.post("/api/register", refuseCrossSite, async (req, res) => {
    try {
      const user = await auth.register(req.body || {});
      sendUser(res, user, req);
    } catch (err) {
      res.status(err.code === "USER_STORE_UNAVAILABLE" ? 503 : 400).json({ ok: false, error: err.message || "註冊失敗" });
    }
  });

  app.post("/api/login", refuseCrossSite, async (req, res) => {
    try {
      const user = await auth.login(req.body || {});
      sendUser(res, user, req);
    } catch (err) {
      res.status(err.code === "USER_STORE_UNAVAILABLE" ? 503 : 400).json({ ok: false, error: err.message || "登入失敗" });
    }
  });

  app.post("/api/logout", refuseCrossSite, (req, res) => {
    res.setHeader("Set-Cookie", auth.clearCookie(req));
    res.json({ ok: true });
  });

  app.patch("/api/me", refuseCrossSite, async (req, res) => {
    const user = auth.userFromCookie(req.headers.cookie);
    if (!user) {
      res.status(401).json({ ok: false, error: "請先登入" });
      return;
    }
    try {
      const next = await auth.updateNickname(user.id, req.body?.nickname);
      res.json({ ok: true, user: next });
    } catch (err) {
      res.status(err.code === "USER_STORE_UNAVAILABLE" ? 503 : 400).json({ ok: false, error: err.message || "沒能改暱稱" });
    }
  });

  function loginFail(res, message) {
    res.redirect(`/login?error=${encodeURIComponent(message)}`);
  }

  function finishLogin(req, res, user, nextPath) {
    res.setHeader("Set-Cookie", [auth.cookieFor(user.id, req), oauth.clearStateCookie(req)]);
    recordStats({ op: "login", user_id: user.id, ...(options.statsNow ? { now: options.statsNow() } : {}) });
    // Every successful login lands on the home page.
    res.redirect("/");
  }

  app.get("/api/auth/providers", (_req, res) => {
    res.json({ ok: true, providers: oauth.status() });
  });

  app.post("/api/auth/google", refuseCrossSite, async (req, res) => {
    try {
      const payload = await oauth.verifyGoogleCredential(req.body?.credential);
      console.log(`[login] provider=google subject=${payload.sub} nickname=${payload.name || ""}`);
      const user = await auth.findOrCreateExternalUser({
        provider: "google",
        subject: payload.sub,
        nickname: payload.name || payload.email?.split("@")[0] || "Google玩家",
        email: payload.email,
      });
      sendUser(res, user, req);
    } catch (err) {
      res.status(err.code === "USER_STORE_UNAVAILABLE" ? 503 : 400).json({ ok: false, error: err.message || "Google 登入沒完成" });
    }
  });

  app.get("/auth/ob/start", (req, res) => {
    if (!oauth.status().ob.enabled) {
      loginFail(res, "OB 帳號快速登入還沒設定");
      return;
    }
    const state = crypto.randomBytes(16).toString("hex");
    const next = "/";
    const redirectUri = `${appBaseUrl(req, oauth.env)}/auth/ob/callback`;
    res.setHeader("Set-Cookie", oauth.stateCookie({ state, next, kind: "ob" }, req));
    res.redirect(`${oauth.obBase()}/sso/authorize?redirect_uri=${encodeURIComponent(redirectUri)}&state=${encodeURIComponent(state)}&app=OB-PARTY+GAME`);
  });

  app.get("/auth/ob/callback", async (req, res) => {
    const saved = oauth.readState(req);
    res.setHeader("Set-Cookie", oauth.clearStateCookie(req));
    if (req.query.error) {
      loginFail(res, "OB 登入已取消");
      return;
    }
    if (!saved || saved.kind !== "ob" || !req.query.code || req.query.state !== saved.state) {
      loginFail(res, "登入狀態過期，請再試一次");
      return;
    }
    try {
      const redirectUri = `${appBaseUrl(req, oauth.env)}/auth/ob/callback`;
      const exchanged = await oauth.fetchImpl(`${oauth.obBase()}/api/auth/sso/exchange`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-OB-SSO-Secret": oauth.obSecret(),
        },
        body: JSON.stringify({ code: String(req.query.code), redirect_uri: redirectUri }),
      });
      const body = await exchanged.json();
      if (!exchanged.ok || !body?.ok || !body.user?.id) throw new Error("OB 登入沒完成");
      console.log(`[login] provider=ob subject=${body.user.id} nickname=${body.user.display_name || body.user.username || ""}`);
      const user = await auth.findOrCreateExternalUser({
        provider: "ob",
        subject: String(body.user.id),
        nickname: body.user.display_name || body.user.username,
        email: body.user.email,
      });
      finishLogin(req, res, user, saved.next);
    } catch (err) {
      console.error(err);
      loginFail(res, err.code === "USER_STORE_UNAVAILABLE" ? USER_STORE_MESSAGE : "OB 登入沒完成，請再試一次");
    }
  });

  app.get("/auth/line/start", (req, res) => {
    if (!oauth.status().line.enabled) {
      loginFail(res, "LINE 登入還沒設定");
      return;
    }
    const state = crypto.randomBytes(16).toString("hex");
    const nonce = crypto.randomBytes(16).toString("hex");
    const next = "/";
    const redirectUri = `${appBaseUrl(req, oauth.env)}/auth/line/callback`;
    res.setHeader("Set-Cookie", oauth.stateCookie({ state, nonce, next, kind: "line" }, req));
    const params = new URLSearchParams({
      response_type: "code",
      client_id: oauth.lineId(),
      redirect_uri: redirectUri,
      state,
      scope: "profile openid",
      nonce,
    });
    res.redirect(`https://access.line.me/oauth2/v2.1/authorize?${params}`);
  });

  app.get("/auth/line/callback", async (req, res) => {
    const saved = oauth.readState(req);
    res.setHeader("Set-Cookie", oauth.clearStateCookie(req));
    if (req.query.error) {
      loginFail(res, "LINE 登入已取消");
      return;
    }
    if (!saved || saved.kind !== "line" || !req.query.code || req.query.state !== saved.state) {
      loginFail(res, "登入狀態過期，請再試一次");
      return;
    }
    try {
      const redirectUri = `${appBaseUrl(req, oauth.env)}/auth/line/callback`;
      const tokenRes = await oauth.fetchImpl("https://api.line.me/oauth2/v2.1/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code: String(req.query.code),
          redirect_uri: redirectUri,
          client_id: oauth.lineId(),
          client_secret: oauth.lineSecret(),
        }),
      });
      const token = await tokenRes.json();
      if (!tokenRes.ok || !token.access_token) throw new Error("LINE 登入沒完成");
      let subject = "";
      let nickname = "";
      if (token.id_token) {
        const verified = await oauth.fetchImpl("https://api.line.me/oauth2/v2.1/verify", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            id_token: token.id_token,
            client_id: oauth.lineId(),
            nonce: saved.nonce,
          }),
        });
        const claims = await verified.json();
        if (verified.ok && claims.sub) {
          subject = String(claims.sub);
          nickname = claims.name || "";
        }
      }
      if (!subject) {
        const profileRes = await oauth.fetchImpl("https://api.line.me/v2/profile", {
          headers: { Authorization: `Bearer ${token.access_token}` },
        });
        const profile = await profileRes.json();
        if (!profileRes.ok || !profile.userId) throw new Error("LINE 登入沒完成");
        subject = String(profile.userId);
        nickname = profile.displayName || "";
      }
      console.log(`[login] provider=line subject=${subject} nickname=${nickname}`);
      const user = await auth.findOrCreateExternalUser({ provider: "line", subject, nickname });
      finishLogin(req, res, user, saved.next);
    } catch (err) {
      console.error(err);
      loginFail(res, err.code === "USER_STORE_UNAVAILABLE" ? USER_STORE_MESSAGE : "LINE 登入沒完成，請再試一次");
    }
  });


  // ===== Official content + admin backend =====
  const officialEnv = options.env || process.env;
  const official = options.officialStore || createOfficialStore({
    url: officialEnv.OFFICIAL_STORE_URL,
    secret: officialEnv.OFFICIAL_STORE_SECRET,
    fetchImpl: options.storeFetchImpl || fetch,
    memory: officialEnv.OFFICIAL_STORE_MEMORY === "1",
  });
  const admins = adminConfig(officialEnv);

  function adminAccount(req) {
    const account = auth.accountFromCookie(req.headers.cookie);
    return account && isAdminAccount(account, admins) ? account : null;
  }

  app.get("/api/official-content", async (_req, res) => {
    const { content, source } = await official.load();
    res.setHeader("Cache-Control", "public, max-age=15");
    res.json({ ok: true, content, source });
  });

  app.get("/api/admin/status", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const account = auth.accountFromCookie(req.headers.cookie);
    res.json({ ok: true, loggedIn: Boolean(account), admin: Boolean(account && isAdminAccount(account, admins)) });
  });

  function requireAdmin(req, res, next) {
    if (!adminAccount(req)) {
      res.status(403).json({ ok: false, error: "只有官方管理帳號可以使用管理後台" });
      return;
    }
    next();
  }

  app.get("/api/admin/content", requireAdmin, async (_req, res) => {
    const { content, source } = await official.load({ fresh: true });
    res.setHeader("Cache-Control", "no-store");
    res.json({ ok: true, content, defaults: factoryDefaults(), source, storeReady: official.configured });
  });

  let officialWrites = Promise.resolve();
  function serializeOfficial(fn) {
    const run = officialWrites.then(fn, fn);
    officialWrites = run.catch(() => {});
    return run;
  }
  async function visibilityState() {
    try {
      const { content, source } = await official.load();
      if (source === "stale" || source === "default") return { hidden: [], locked: [], available: official.configured ? false : true };
      return { hidden: cleanHidden(content?.hidden), locked: cleanLocked(content?.locked), available: true };
    } catch {
      return { hidden: [], locked: [], available: false };
    }
  }

  app.put("/api/admin/content", refuseCrossSite, requireAdmin, async (req, res) => {
    try {
      const saved = await serializeOfficial(async () => {
        const loaded = await official.load({ fresh: true });
        if (loaded.source === "stale" || (official.configured && loaded.source === "default")) throw new Error("目前讀不到官方儲存空間，請稍後再試");
        const next = applySection(loaded.content, String(req.body?.section || ""), req.body?.items);
        return official.save(sanitizeOfficial(next));
      });
      res.json({ ok: true, content: saved });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message || "沒能儲存" });
    }
  });

  app.put("/api/admin/obhot", refuseCrossSite, requireAdmin, async (req, res) => {
    try {
      const body = req.body || {};
      const available = OBHOT_GAMES.filter((g) => obhotLevel(g.id, "obhot")?.pinned).map((g) => g.id);
      const targets = body.all === true ? available : [String(body.game || "")];
      if (!targets.length || targets.some((g) => !available.includes(g))) throw new Error("沒有這個遊戲");
      let tiers = null;
      if (body.restore !== true) {
        if (!Array.isArray(body.tiers) || body.tiers.length !== 4) throw new Error("需要 4 個恥度等級");
        tiers = body.tiers.map((tier, i) => {
          if (!Array.isArray(tier) || tier.some((x) => typeof x !== "string")) throw new Error("題目格式不正確");
          const list = tier.map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean);
          if (!list.length) throw new Error("恥度 Lv" + (i + 1) + " 至少要有一題");
          if (list.length > 200) throw new Error("每個恥度等級最多 200 題");
          if (list.some((x) => [...x].length > 200)) throw new Error("每題最多 200 字");
          if (list.some((x) => x.includes("<") || x.includes(">"))) throw new Error("題目不能包含 < 或 >");
          return list;
        });
      }
      const saved = await serializeOfficial(async () => {
        const loaded = await official.load({ fresh: true });
        if (loaded.source === "stale" || (official.configured && loaded.source === "default")) throw new Error("目前讀不到官方儲存空間，請稍後再試");
        const next = sanitizeOfficial(loaded.content);
        next.obhot = { ...(next.obhot || {}) };
        for (const g of targets) {
          if (tiers) next.obhot[g] = { name: OBHOT_NAME, tiers: tiers.map((t) => t.slice()) };
          else delete next.obhot[g];
        }
        next.updatedAt = new Date().toISOString();
        return official.save(sanitizeOfficial(next));
      });
      res.json({ ok: true, content: saved });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message || "沒能儲存" });
    }
  });

  app.put("/api/admin/content/bulk", refuseCrossSite, requireAdmin, async (req, res) => {
    try {
      const { section, id, lists, previous } = req.body || {};
      if (!["kings", "truth"].includes(section) || !DECK_OFFICIAL_IDS.includes(id)) throw new Error("沒有這個官方等級");
      const fields = section === "kings" ? ["cards"] : ["truths", "dares"];
      const max = section === "kings" ? 80 : 120;
      const clean = {};
      for (const field of fields) {
        const raw = lists?.[field];
        if (!Array.isArray(raw) || raw.some((item) => typeof item !== "string")) throw new Error("題庫格式不正確");
        const items = raw.map((item) => item.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim()).filter(Boolean);
        if (!items.length) throw new Error("官方題庫不能是空的");
        if (items.length > 120) throw new Error("每一類題目最多 120 條");
        if (items.some((item) => [...item].length > max)) throw new Error("每條題目最多 " + max + " 個字");
        if (items.some((item) => /[<>]/.test(item))) throw new Error("題目不能包含 < 或 >");
        clean[field] = items;
      }
      const saved = await serializeOfficial(async () => {
        const loaded = await official.load({ fresh: true });
        if (loaded.source === "stale" || (official.configured && loaded.source === "default")) throw new Error("目前讀不到官方儲存空間，請稍後再試");
        const existing = loaded.content?.[section]?.[id] || {};
        const defaults = factoryDefaults()[section][id];
        if (previous !== undefined) {
          for (const field of fields) {
            const current = existing[field]?.length ? existing[field] : defaults[field];
            if (JSON.stringify(previous?.[field]) !== JSON.stringify(current)) {
              const err = new Error("這個等級已被更新，請關閉後重新開啟，再重新編輯");
              err.status = 409;
              throw err;
            }
          }
        }
        const next = { ...existing, ...clean };
        return official.save(sanitizeOfficial(applySection(loaded.content, section, { [id]: next })));
      });
      res.json({ ok: true, content: saved });
    } catch (err) {
      res.status(err.status || 400).json({ ok: false, error: err.message || "沒能儲存" });
    }
  });

  // ===== Personal question banks (專屬題庫), stored per account =====
  const userUnlocks = options.userUnlockStore || createUserUnlockStore({
    baseUrl: officialEnv.OFFICIAL_STORE_URL && officialEnv.OFFICIAL_STORE_MEMORY !== "1"
      ? String(officialEnv.OFFICIAL_STORE_URL).replace(/\/content\/?$/, "")
      : "",
    secret: officialEnv.OFFICIAL_STORE_SECRET,
    fetchImpl: options.storeFetchImpl || fetch,
    dataDir: options.dataDir || officialEnv.DATA_DIR || path.join(__dirname, "data"),
  });

  async function isLockedFor(account, keys) {
    if (account && isAdminAccount(account, admins)) return false;
    const state = await visibilityState();
    const list = [].concat(keys || []).filter(Boolean);
    const hit = list.filter((k) => state.locked.includes(k));
    if (!hit.length) return false;
    if (!account) return true;
    const unlocked = new Set(await userUnlocks.keysFor(account.id));
    return hit.some((k) => !unlocked.has(k));
  }

  const userDecks = options.userDeckStore || createUserDeckStore({
    baseUrl: officialEnv.OFFICIAL_STORE_URL && officialEnv.OFFICIAL_STORE_MEMORY !== "1"
      ? String(officialEnv.OFFICIAL_STORE_URL).replace(/\/content\/?$/, "")
      : "",
    secret: officialEnv.OFFICIAL_STORE_SECRET,
    fetchImpl: options.storeFetchImpl || fetch,
    dataDir: options.dataDir || officialEnv.DATA_DIR || path.join(__dirname, "data"),
  });
  const deckWriteTimes = new Map();
  function deckWriteAllowed(userId) {
    const now = Date.now();
    const recent = (deckWriteTimes.get(userId) || []).filter((t) => now - t < 60000);
    if (recent.length >= 40) { deckWriteTimes.set(userId, recent); return false; }
    recent.push(now);
    deckWriteTimes.set(userId, recent);
    if (deckWriteTimes.size > 5000) deckWriteTimes.clear();
    return true;
  }
  function deckAccount(req, res) {
    const account = auth.accountFromCookie(req.headers.cookie);
    if (!account) res.status(401).json({ ok: false, error: "請先登入" });
    return account;
  }
  function deckTarget(req, res) {
    const game = String(req.params.game || "");
    const level = String(req.params.level || "");
    if (!validTarget(game, level)) {
      res.status(400).json({ ok: false, error: "沒有這個等級" });
      return null;
    }
    return { game, level };
  }
  function deckFail(res, err) {
    res.status(err.status || 400).json({ ok: false, error: err.message || "沒能儲存" });
  }

  app.get("/api/my-decks/:game", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const account = deckAccount(req, res);
    if (!account) return;
    const game = String(req.params.game || "");
    if (!registeredGameIds().includes(game)) { res.status(400).json({ ok: false, error: "沒有這個遊戲" }); return; }
    try {
      res.json({ ok: true, levels: await userDecks.list(account.id, game) });
    } catch (err) { deckFail(res, err); }
  });

  app.get("/api/my-decks/:game/:level", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const account = deckAccount(req, res);
    if (!account) return;
    const target = deckTarget(req, res);
    if (!target) return;
    try {
      const levels = await userDecks.list(account.id, target.game);
      res.json({ ok: true, ...(levels[target.level] || { lists: null, hasOrigin: false }) });
    } catch (err) { deckFail(res, err); }
  });

  app.put("/api/my-decks/:game/:level", refuseCrossSite, async (req, res) => {
    const account = deckAccount(req, res);
    if (!account) return;
    const target = deckTarget(req, res);
    if (!target) return;
    if (!deckWriteAllowed(account.id)) { res.status(429).json({ ok: false, error: "操作太頻繁，請稍後再試" }); return; }
    const lockKey = levelLockKey(target.game, target.level);
    if (lockKey && await isLockedFor(account, lockKey)) {
      res.status(403).json({ ok: false, error: "這個等級目前上鎖，" + LOCKED_MESSAGE });
      return;
    }
    try {
      const lists = checkedLists(target, req.body?.lists);
      await userDecks.put(account.id, target.game, target.level, lists);
      res.json({ ok: true, lists });
    } catch (err) { deckFail(res, err); }
  });

  async function deckEditorTarget(req, res) {
    const account = deckAccount(req, res);
    if (!account) return null;
    const target = deckTarget(req, res);
    if (!target) return null;
    if (!deckWriteAllowed(account.id)) { res.status(429).json({ ok: false, error: "操作太頻繁，請稍後再試" }); return null; }
    const lockKey = levelLockKey(target.game, target.level);
    if (lockKey && await isLockedFor(account, lockKey)) {
      res.status(403).json({ ok: false, error: "這個等級目前上鎖，" + LOCKED_MESSAGE });
      return null;
    }
    return { account, target };
  }
  function checkedLists(target, lists, options) {
    const out = validateLists(target.game, lists, options);
    if (out.tiers && target.level !== "obhot") throw new Error("只有 OB熱門精選可以分恥度等級");
    if (out.cells && target.level === "obhot") throw new Error("OB熱門精選請分恥度等級編輯");
    return out;
  }

  // Save a draft to the account without changing what games use.
  app.put("/api/my-decks/:game/:level/draft", refuseCrossSite, async (req, res) => {
    const ctx = await deckEditorTarget(req, res);
    if (!ctx) return;
    try {
      const { account, target } = ctx;
      let draft;
      if (req.body?.useDraft) {
        draft = await userDecks.getDraft(account.id, target.game, target.level);
        if (!draft) throw new Error("沒有已儲存的草稿");
      } else {
        draft = { action: "set", lists: checkedLists(target, req.body?.lists, { allowEmpty: true, draft: true }) };
      }
      await userDecks.putDraft(account.id, target.game, target.level, draft);
      res.json({ ok: true, draft });
    } catch (err) { deckFail(res, err); }
  });

  app.delete("/api/my-decks/:game/:level/draft", refuseCrossSite, async (req, res) => {
    const ctx = await deckEditorTarget(req, res);
    if (!ctx) return;
    try {
      await userDecks.putDraft(ctx.account.id, ctx.target.game, ctx.target.level, null);
      res.json({ ok: true });
    } catch (err) { deckFail(res, err); }
  });

  // Apply the editor content immediately and clear the pending draft atomically.
  app.post("/api/my-decks/:game/:level/publish", refuseCrossSite, async (req, res) => {
    const ctx = await deckEditorTarget(req, res);
    if (!ctx) return;
    try {
      const { account, target } = ctx;
      let lists;
      if (req.body?.useDraft) {
        const draft = await userDecks.getDraft(account.id, target.game, target.level);
        if (!draft) throw new Error("沒有已儲存的草稿");
        if (draft.action === "remove") {
          await userDecks.remove(account.id, target.game, target.level);
          res.json({ ok: true, lists: null });
          return;
        }
        lists = checkedLists(target, draft.lists, { allowEmpty: Boolean(draft.restore) });
      } else {
        lists = checkedLists(target, req.body?.lists);
      }
      await userDecks.put(account.id, target.game, target.level, lists);
      res.json({ ok: true, lists });
    } catch (err) { deckFail(res, err); }
  });

  // Restore default: remove this account's override for the level.
  app.delete("/api/my-decks/:game/:level", refuseCrossSite, async (req, res) => {
    const account = deckAccount(req, res);
    if (!account) return;
    const target = deckTarget(req, res);
    if (!target) return;
    if (!deckWriteAllowed(account.id)) { res.status(429).json({ ok: false, error: "操作太頻繁，請稍後再試" }); return; }
    const lockKey = levelLockKey(target.game, target.level);
    if (lockKey && await isLockedFor(account, lockKey)) {
      res.status(403).json({ ok: false, error: "這個等級目前上鎖，" + LOCKED_MESSAGE });
      return;
    }
    try {
      await userDecks.remove(account.id, target.game, target.level);
      res.json({ ok: true });
    } catch (err) { deckFail(res, err); }
  });

  // Remember the content a custom version had when it was created (first write wins).
  app.post("/api/my-decks/:game/:level/origin", refuseCrossSite, async (req, res) => {
    const account = deckAccount(req, res);
    if (!account) return;
    const target = deckTarget(req, res);
    if (!target) return;
    if (!/^([kt]v-|bv-|(multi|special)-v-)/.test(target.level)) { res.status(400).json({ ok: false, error: "只有自訂版本需要記錄建立時內容" }); return; }
    if (!deckWriteAllowed(account.id)) { res.status(429).json({ ok: false, error: "操作太頻繁，請稍後再試" }); return; }
    try {
      const origin = validateLists(target.game, req.body?.lists, { allowEmpty: true });
      const stored = await userDecks.origin(account.id, target.game, target.level, origin);
      res.json({ ok: true, stored });
    } catch (err) { deckFail(res, err); }
  });

  // Restore a custom version to the content it had when created. Without a record, clear it.
  app.post("/api/my-decks/:game/:level/restore", refuseCrossSite, async (req, res) => {
    const account = deckAccount(req, res);
    if (!account) return;
    const target = deckTarget(req, res);
    if (!target) return;
    if (!deckWriteAllowed(account.id)) { res.status(429).json({ ok: false, error: "操作太頻繁，請稍後再試" }); return; }
    const lockKey = levelLockKey(target.game, target.level);
    if (lockKey && await isLockedFor(account, lockKey)) {
      res.status(403).json({ ok: false, error: "這個等級目前上鎖，" + LOCKED_MESSAGE });
      return;
    }
    try {
      const asDraft = req.body?.draft === true;
      const restoreTo = async (lists, restored) => {
        if (asDraft) {
          const draft = { action: lists === null ? "remove" : "set", lists, restore: restored };
          await userDecks.putDraft(account.id, target.game, target.level, draft);
          res.json({ ok: true, lists, restored, draft });
          return;
        }
        if (lists === null) await userDecks.remove(account.id, target.game, target.level);
        else await userDecks.put(account.id, target.game, target.level, lists);
        res.json({ ok: true, lists, restored });
      };
      if (target.level === "obhot"
        || /^lv[1-5]$/.test(target.level)
        || (target.game === "flychess" && !/^(multi|special)-v-/.test(target.level))
        || (target.game === "balddice" && !/^bv-/.test(target.level))) {
        await restoreTo(null, "official");
        return;
      }
      if (target.level === "lv6" || target.level === "lv7") {
        const builtin = target.game === "kings"
          ? defaultCustomDeck().levels.find((l) => l.id === target.level)
          : defaultTodDeck().levels.find((l) => l.id === target.level);
        const lists = target.game === "kings"
          ? { cards: (builtin?.entries || []).map((e) => e.template) }
          : { truths: (builtin?.truths || []).map((e) => e.text), dares: (builtin?.dares || []).map((e) => e.text) };
        const officialLegacy = (await official.load()).content?.[target.game]?.[target.level] || {};
        for (const field of fieldsOf(target.game)) {
          if (Array.isArray(officialLegacy[field]) && officialLegacy[field].length) lists[field] = officialLegacy[field].slice();
        }
        await restoreTo(lists, "builtin");
        return;
      }
      const origin = await userDecks.getOrigin(account.id, target.game, target.level);
      if (origin) {
        await restoreTo(origin, "origin");
        return;
      }
      const empty = Object.fromEntries(fieldsOf(target.game).map((f) => [f, []]));
      await restoreTo(empty, "cleared");
    } catch (err) { deckFail(res, err); }
  });

  app.get("/api/visibility", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const state = await visibilityState();
    const account = auth.accountFromCookie(req.headers.cookie);
    const unlocks = account ? await userUnlocks.keysFor(account.id) : [];
    res.json({ ok: true, hidden: state.hidden, locked: state.locked, unlocks, admin: Boolean(account && isAdminAccount(account, admins)) });
  });
  app.get("/api/admin/visibility", requireAdmin, async (_req, res) => {
    await official.load({ fresh: true });
    const state = await visibilityState();
    const { content } = await official.load();
    const groups = VISIBILITY_GROUPS.map((g) => ({
      key: g.key, title: g.title,
      items: g.items.map((i) => {
        const custom = i.section && content?.[i.section]?.[i.contentId]?.name;
        let name = i.name;
        if (custom) {
          const sep = i.name.indexOf("・");
          if (sep >= 0) name = i.name.slice(0, sep + 1) + custom;
          else if (/^Lv\d /.test(i.name)) name = i.name.slice(0, 4) + custom;
          else name = custom;
        }
        return { id: i.id, name, lockable: LOCKABLE_IDS.has(i.id), game: i.game || (i.section === "fly" ? "flychess" : i.section === "bald" ? "balddice" : i.section || null), level: i.contentId || null };
      }),
    }));
    res.setHeader("Cache-Control", "no-store");
    res.json({ ok: true, ...state, groups, storeReady: official.configured });
  });
  app.put("/api/admin/visibility", refuseCrossSite, requireAdmin, async (req, res) => {
    const { id, hidden, state: desired } = req.body || {};
    const mode = desired !== undefined ? String(desired) : (typeof hidden === "boolean" ? (hidden ? "hidden" : "public") : "");
    if (!VISIBILITY_IDS.has(id) || !["public", "locked", "hidden"].includes(mode)) {
      res.status(400).json({ ok: false, error: "沒有這個遊戲或開關設定" });
      return;
    }
    if (mode === "locked" && !LOCKABLE_IDS.has(id)) {
      res.status(400).json({ ok: false, error: "這個項目只能設定公開或隱藏" });
      return;
    }
    try {
      const result = await serializeOfficial(async () => {
        const loaded = await official.load({ fresh: true });
        if (loaded.source === "stale" || (official.configured && loaded.source === "default")) throw new Error("目前讀不到官方儲存空間，請稍後再試");
        const next = sanitizeOfficial(loaded.content);
        const hSet = new Set(next.hidden || []);
        const lSet = new Set(next.locked || []);
        hSet.delete(id);
        lSet.delete(id);
        if (mode === "hidden") hSet.add(id);
        if (mode === "locked") lSet.add(id);
        next.hidden = [...hSet];
        next.locked = [...lSet];
        next.updatedAt = new Date().toISOString();
        return official.save(next);
      });
      res.json({ ok: true, hidden: cleanHidden(result.hidden), locked: cleanLocked(result.locked) });
    } catch (err) {
      res.status(503).json({ ok: false, error: err.message || "沒能儲存" });
    }
  });

  app.get("/api/admin/unlocks", requireAdmin, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const q = String(req.query.q || "").trim().toLowerCase();
      let users = [];
      if (userStore) {
        const list = await userStore.call({ op: "list", q });
        users = (list.users || []).map((u) => ({ id: u.id, username: u.username, nickname: u.nickname || "" }));
      } else {
        const all = auth.listUsers ? auth.listUsers() : [];
        users = all
          .filter((u) => !q || String(u.id).toLowerCase().includes(q) || String(u.username || "").toLowerCase().includes(q) || String(u.nickname || "").toLowerCase().includes(q))
          .slice(0, 50)
          .map((u) => ({ id: u.id, username: u.username, nickname: u.nickname || "" }));
      }
      const rows = await userUnlocks.listAll();
      res.json({ ok: true, users, unlocks: rows });
    } catch (err) {
      res.status(err.status || 503).json({ ok: false, error: err.message || "無法讀取解鎖資料" });
    }
  });

  app.post("/api/admin/unlocks", refuseCrossSite, requireAdmin, async (req, res) => {
    const { userId, game, level, source, note } = req.body || {};
    const key = levelLockKey(game, level);
    if (!userId || typeof userId !== "string" || userId.length > 80 || !key) {
      res.status(400).json({ ok: false, error: "請選擇正確的帳號與等級" });
      return;
    }
    try {
      await userUnlocks.grant({ userId, game, level, source: source === "payment" ? "payment" : "admin", note: String(note || "").slice(0, 120) });
      res.json({ ok: true, unlocks: await userUnlocks.listAll() });
    } catch (err) {
      res.status(err.status || 503).json({ ok: false, error: err.message || "沒能授予解鎖" });
    }
  });

  app.delete("/api/admin/unlocks", refuseCrossSite, requireAdmin, async (req, res) => {
    const { userId, game, level } = req.body || {};
    const key = levelLockKey(game, level);
    if (!userId || typeof userId !== "string" || !key) {
      res.status(400).json({ ok: false, error: "請選擇正確的帳號與等級" });
      return;
    }
    try {
      await userUnlocks.revoke({ userId, game, level });
      res.json({ ok: true, unlocks: await userUnlocks.listAll() });
    } catch (err) {
      res.status(err.status || 503).json({ ok: false, error: err.message || "沒能收回解鎖" });
    }
  });

  app.use("/api/share", async (req, res, next) => {
    const state = await visibilityState();
    if (state.hidden.includes("game:share") && !adminAccount(req)) {
      res.setHeader("Cache-Control", "no-store");
      res.status(403).json({ ok: false, error: PREPARING });
      return;
    }
    next();
  });


  // ===== 客服聊天室 =====
  const support = options.supportStore || createSupportStore({
    baseUrl: String(officialEnv.OFFICIAL_STORE_URL || "").replace(/\/content\/?$/, ""),
    secret: officialEnv.OFFICIAL_STORE_SECRET,
    fetchImpl: options.storeFetchImpl || fetch,
    memory: officialEnv.OFFICIAL_STORE_MEMORY === "1" || !officialEnv.OFFICIAL_STORE_URL,
  });
  const vapid = {
    publicKey: String(officialEnv.VAPID_PUBLIC_KEY || "").trim(),
    privateKey: String(officialEnv.VAPID_PRIVATE_KEY || "").trim(),
    subject: String(officialEnv.VAPID_SUBJECT || "mailto:support@ob-taiwan.com").trim(),
  };
  const SUPPORT_MAX = 500;
  const supportHits = new Map();
  function supportRate(key, max, windowMs) {
    const now = Date.now();
    const hits = (supportHits.get(key) || []).filter((t) => now - t < windowMs);
    if (hits.length >= max) { supportHits.set(key, hits); return false; }
    hits.push(now);
    supportHits.set(key, hits);
    if (supportHits.size > 5000) for (const [k, v] of supportHits) if (!v.some((t) => now - t < windowMs)) supportHits.delete(k);
    return true;
  }
  function cleanSupportMessage(value) {
    return String(value ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
  }
  function supportFail(res, err) {
    const status = err && err.status === 404 ? 404 : 503;
    res.status(status).json({ ok: false, error: status === 404 ? "找不到這個對話" : "客服暫時無法使用，請稍後再試，或寄信到 support@ob-taiwan.com" });
  }
  async function supportSettings() {
    try {
      const { content } = await official.load();
      return supportLinks(content && content.support);
    } catch {
      return supportLinks(null);
    }
  }
  const memberKeyOf = (req) => {
    const user = auth.userFromCookie(req.headers.cookie);
    return user ? { key: "user:" + user.id, nickname: String(user.nickname || "會員").slice(0, 20), user } : null;
  };
  const publicThread = (t) => (t ? { id: t.id, status: t.status, unread: t.unread_member || 0 } : null);
  const publicMessages = (list) => (list || []).map((m) => ({ id: m.id, sender: m.sender, body: m.body, createdAt: m.created_at }));

  app.get("/api/support/config", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const links = await supportSettings();
    res.json({ ok: true, loggedIn: Boolean(memberKeyOf(req)), lineUrl: links.lineUrl, telegramUrl: links.telegramUrl, email: "support@ob-taiwan.com" });
  });

  app.get("/api/support/thread", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const me = memberKeyOf(req);
    if (!me) { res.status(401).json({ ok: false, login: true, error: "請先登入，才能使用站內客服" }); return; }
    try {
      const since = typeof req.query.since === "string" ? req.query.since.slice(0, 40) : "";
      const data = await support.call({ op: "member_get", member_key: me.key, since, mark_read: req.query.peek !== "1" });
      res.json({ ok: true, thread: publicThread(data.thread), messages: publicMessages(data.messages) });
    } catch (err) { supportFail(res, err); }
  });

  app.get("/api/support/unread", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const me = memberKeyOf(req);
    if (!me) { res.json({ ok: true, unread: 0 }); return; }
    try {
      const data = await support.call({ op: "member_unread", member_key: me.key });
      res.json({ ok: true, unread: data.unread || 0 });
    } catch { res.json({ ok: true, unread: 0 }); }
  });

  app.post("/api/support/messages", refuseCrossSite, async (req, res) => {
    const me = memberKeyOf(req);
    if (!me) { res.status(401).json({ ok: false, login: true, error: "請先登入，才能使用站內客服" }); return; }
    const body = cleanSupportMessage(req.body && req.body.body);
    if (!body) { res.status(400).json({ ok: false, error: "請輸入訊息" }); return; }
    if ([...body].length > SUPPORT_MAX) { res.status(400).json({ ok: false, error: "訊息最多 " + SUPPORT_MAX + " 字" }); return; }
    if (!supportRate("m:" + me.key, 8, 60000) || !supportRate("ip:" + req.ip, 30, 60000)) {
      res.status(429).json({ ok: false, error: "訊息送太快了，請稍等一下再送" });
      return;
    }
    try {
      const now = new Date().toISOString();
      const sent = await support.call({ op: "member_send", member_key: me.key, nickname: me.nickname, thread_id: crypto.randomBytes(8).toString("hex"), id: crypto.randomBytes(8).toString("hex"), body, created_at: now });
      res.json({ ok: true, message: { id: "", sender: "member", body, createdAt: now } });
      notifyAdmins(me.nickname, body, sent.thread_id).catch(() => {});
    } catch (err) { supportFail(res, err); }
  });

  async function notifyAdmins(nickname, body, threadId) {
    if (!vapid.publicKey || !vapid.privateKey) return;
    const { subscriptions } = await support.call({ op: "push_list" });
    const payload = JSON.stringify({ title: "客服新訊息：" + nickname, body: body.slice(0, 120), url: "/admin#cs" + (threadId ? "=" + threadId : "") });
    await Promise.all((subscriptions || []).map(async (sub) => {
      try {
        const result = await sendWebPush(sub, payload, vapid);
        if (result.gone) await support.call({ op: "push_delete", endpoint: sub.endpoint });
      } catch {}
    }));
  }

  app.get("/api/admin/support/threads", requireAdmin, async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const data = await support.call({ op: "admin_list" });
      res.json({ ok: true, threads: (data.threads || []).map((t) => ({ id: t.id, nickname: t.nickname, status: t.status, lastMessageAt: t.last_message_at, preview: t.last_preview, lastSender: t.last_sender, unread: t.unread_admin || 0 })), unread: data.unread || 0, unreadThreads: data.unread_threads || 0 });
    } catch (err) { supportFail(res, err); }
  });

  app.get("/api/admin/support/threads/:id", requireAdmin, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const since = typeof req.query.since === "string" ? req.query.since.slice(0, 40) : "";
      const data = await support.call({ op: "admin_get", thread_id: String(req.params.id).slice(0, 40), since, mark_read: req.query.peek !== "1" });
      const t = data.thread;
      res.json({ ok: true, thread: { id: t.id, nickname: t.nickname, status: t.status, unread: t.unread_admin || 0 }, messages: publicMessages(data.messages) });
    } catch (err) { supportFail(res, err); }
  });

  app.post("/api/admin/support/threads/:id/messages", refuseCrossSite, requireAdmin, async (req, res) => {
    const body = cleanSupportMessage(req.body && req.body.body);
    if (!body) { res.status(400).json({ ok: false, error: "請輸入回覆" }); return; }
    if ([...body].length > SUPPORT_MAX * 2) { res.status(400).json({ ok: false, error: "回覆最多 " + SUPPORT_MAX * 2 + " 字" }); return; }
    try {
      const now = new Date().toISOString();
      await support.call({ op: "admin_send", thread_id: String(req.params.id).slice(0, 40), id: crypto.randomBytes(8).toString("hex"), body, created_at: now });
      res.json({ ok: true, message: { sender: "admin", body, createdAt: now } });
    } catch (err) { supportFail(res, err); }
  });

  app.post("/api/admin/support/threads/:id/status", refuseCrossSite, requireAdmin, async (req, res) => {
    try {
      const status = req.body && req.body.status === "open" ? "open" : "resolved";
      await support.call({ op: "admin_status", thread_id: String(req.params.id).slice(0, 40), status });
      res.json({ ok: true, status });
    } catch (err) { supportFail(res, err); }
  });

  app.get("/api/admin/support/settings", requireAdmin, async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({ ok: true, ...(await supportSettings()) });
  });

  app.put("/api/admin/support/settings", refuseCrossSite, requireAdmin, async (req, res) => {
    const rawLine = String((req.body && req.body.line) ?? "").trim();
    const rawTg = String((req.body && req.body.telegram) ?? "").trim();
    const clean = cleanSupportSettings({ line: rawLine, telegram: rawTg });
    if (rawLine && !clean.line) { res.status(400).json({ ok: false, error: "LINE 官方帳號 ID 格式不對，例如 @abc1234" }); return; }
    if (rawTg && !clean.telegram) { res.status(400).json({ ok: false, error: "Telegram 使用者名稱格式不對，例如 ob_support" }); return; }
    try {
      await serializeOfficial(async () => {
        const loaded = await official.load({ fresh: true });
        if (loaded.source === "stale" || (official.configured && loaded.source === "default")) throw new Error("目前讀不到官方儲存空間，請稍後再試");
        const next = sanitizeOfficial(loaded.content);
        if (clean.line || clean.telegram) next.support = clean; else delete next.support;
        next.updatedAt = new Date().toISOString();
        return official.save(next);
      });
      res.json({ ok: true, ...supportLinks(clean) });
    } catch (err) {
      res.status(503).json({ ok: false, error: err.message || "沒能儲存" });
    }
  });

  app.get("/api/admin/support/push", requireAdmin, async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    let count = 0;
    try { count = ((await support.call({ op: "push_list" })).subscriptions || []).length; } catch {}
    res.json({ ok: true, enabled: Boolean(vapid.publicKey && vapid.privateKey), publicKey: vapid.publicKey, subscriptions: count });
  });

  app.post("/api/admin/support/push", refuseCrossSite, requireAdmin, async (req, res) => {
    const sub = (req.body && req.body.subscription) || {};
    const keys = sub.keys || {};
    let endpoint = "";
    try { const u = new URL(String(sub.endpoint || "")); if (u.protocol === "https:") endpoint = u.href; } catch {}
    if (!endpoint || endpoint.length > 1000 || !/^[A-Za-z0-9_-]{20,200}$/.test(String(keys.p256dh || "")) || !/^[A-Za-z0-9_-]{10,100}$/.test(String(keys.auth || ""))) {
      res.status(400).json({ ok: false, error: "通知訂閱資料不正確" });
      return;
    }
    try {
      await support.call({ op: "push_save", subscription: { endpoint, p256dh: keys.p256dh, auth: keys.auth } });
      res.json({ ok: true });
    } catch (err) { supportFail(res, err); }
  });

  app.post("/api/admin/support/push/test", refuseCrossSite, requireAdmin, async (_req, res) => {
    if (!vapid.publicKey || !vapid.privateKey) { res.status(503).json({ ok: false, error: "推播金鑰尚未設定" }); return; }
    try {
      const { subscriptions } = await support.call({ op: "push_list" });
      let sent = 0;
      for (const sub of subscriptions || []) {
        try {
          const r = await sendWebPush(sub, JSON.stringify({ title: "OB-PARTY 客服通知", body: "測試通知：之後有會員傳訊息給客服，就會像這樣通知你。", url: "/admin#cs" }), vapid);
          if (r.gone) await support.call({ op: "push_delete", endpoint: sub.endpoint });
          else if (r.status >= 200 && r.status < 300) sent++;
        } catch {}
      }
      res.json({ ok: true, sent });
    } catch (err) { supportFail(res, err); }
  });

  app.post("/api/admin/support/push/delete", refuseCrossSite, requireAdmin, async (req, res) => {
    try {
      await support.call({ op: "push_delete", endpoint: String((req.body && req.body.endpoint) || "") });
      res.json({ ok: true });
    } catch (err) { supportFail(res, err); }
  });

  app.get("/admin/sw.js", (_req, res) => {
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Service-Worker-Allowed", "/admin");
    res.type("application/javascript").sendFile(path.join(__dirname, "admin", "sw.js"));
  });
  app.get(["/admin/icon-192.png", "/admin/icon-512.png"], (req, res) => {
    res.type("png").sendFile(path.join(__dirname, "admin", path.basename(req.path)));
  });
  app.get("/og-image.png", (_req, res) => {
    res.setHeader("Content-Type", "image/png");
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.sendFile(path.join(__dirname, "public", "og-image.png"));
  });
  app.get("/manifest.webmanifest", (_req, res) => {
    res.setHeader("Cache-Control", "no-cache");
    res.type("application/manifest+json").sendFile(path.join(__dirname, "public", "manifest.webmanifest"));
  });
  app.get("/admin/manifest.webmanifest", (_req, res) => {
    res.type("application/manifest+json").sendFile(path.join(__dirname, "admin", "manifest.webmanifest"));
  });


  // ===== 使用數據 =====
  const statsDir = options.dataDir || process.env.DATA_DIR || path.join(process.cwd(), "data");
  const stats = options.statsStore || createStatsStore({
    baseUrl: String(officialEnv.OFFICIAL_STORE_URL || "").replace(/\/content\/?$/, ""),
    secret: officialEnv.OFFICIAL_STORE_SECRET,
    fetchImpl: options.storeFetchImpl || fetch,
    memory: officialEnv.OFFICIAL_STORE_MEMORY === "1" || !officialEnv.OFFICIAL_STORE_URL,
    listUsers: () => {
      try { return JSON.parse(fs.readFileSync(path.join(statsDir, "users.json"), "utf8")).users || []; } catch { return []; }
    },
  });
  const statsHits = new Map();
  const statsRecent = new Map();
  const statsPending = new Set();
  function statsAllow(key, max, windowMs = 60000) {
    const now = Date.now();
    let entry = statsHits.get(key);
    if (!entry || now - entry.start >= windowMs) {
      if (statsHits.size >= 20000) {
        for (const [k, v] of statsHits) if (now - v.start >= windowMs) statsHits.delete(k);
        if (statsHits.size >= 20000 && !statsHits.has(key)) return false;
      }
      entry = { start: now, count: 0 };
      statsHits.set(key, entry);
    }
    entry.count++;
    return entry.count <= max;
  }
  function recordStats(body) {
    // Tracking must never break login or gameplay.
    let p;
    try { p = Promise.resolve(stats.call(body)).catch(() => {}); }
    catch { p = Promise.resolve(); }
    statsPending.add(p);
    p.finally(() => statsPending.delete(p));
    return p;
  }
  function statsTrack(req, res, next) {
    res.setHeader("Cache-Control", "no-store");
    const vid = req.body && req.body.visitor;
    if (typeof vid !== "string" || !/^[a-f0-9]{32}$/.test(vid)) {
      res.status(400).json({ ok: false, error: "bad visitor" });
      return;
    }
    const origin = req.get("origin");
    if (origin) {
      let host = "";
      try { host = new URL(origin).host; } catch {}
      if (host !== req.get("host")) { res.status(403).json({ ok: false, error: "這個請求不是從本站送出的" }); return; }
    }
    if (!statsAllow("ip:" + req.ip, 180) || !statsAllow("v:" + req.path + ":" + vid, req.path.endsWith("play") ? 30 : 6) || !statsAllow("global", 3000)) {
      res.status(429).json({ ok: false, error: "too many requests" });
      return;
    }
    next();
  }
  app.post("/api/stats/heartbeat", refuseCrossSite, statsTrack, async (req, res) => {
    const vid = req.body.visitor;
    const user = auth.userFromCookie(req.headers.cookie);
    const now = options.statsNow ? options.statsNow() : Date.now();
    const day = taipeiDay(now);
    const sig = day + "|" + (user ? user.id : "");
    const prev = statsRecent.get(vid);
    if (prev && prev.sig === sig && now - prev.at < 45000) { res.status(204).end(); return; }
    if (statsRecent.size > 20000) for (const [k, v] of statsRecent) if (now - v.at >= 45000) statsRecent.delete(k);
    if (statsRecent.size <= 20000 || statsRecent.has(vid)) statsRecent.set(vid, { sig, at: now });
    try {
      await stats.call({ op: "heartbeat", visitor: vid, ...(user ? { user_id: user.id } : {}), ...(options.statsNow ? { now } : {}) });
      res.status(204).end();
    } catch {
      statsRecent.delete(vid);
      res.status(503).json({ ok: false, error: "統計暫時無法記錄" });
    }
  });
  app.post("/api/stats/play", refuseCrossSite, statsTrack, async (req, res) => {
    const game = req.body.game;
    if (!["kings", "truth", "flychess", "balddice"].includes(game)) { res.status(400).json({ ok: false, error: "bad game" }); return; }
    try {
      await stats.call({ op: "event", metric: "play:" + game, ...(options.statsNow ? { now: options.statsNow() } : {}) });
      res.status(204).end();
    } catch { res.status(503).json({ ok: false, error: "統計暫時無法記錄" }); }
  });
  app.get("/api/admin/stats", requireAdmin, async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      await Promise.all([...statsPending]);
      res.json(await stats.call({ op: "read", ...(options.statsNow ? { now: options.statsNow() } : {}) }));
    } catch {
      res.status(503).json({ ok: false, error: "數據暫時無法讀取，請稍後再試" });
    }
  });

  const playtimeText = express.text({ type: "text/plain", limit: "16kb" });
  app.post("/api/stats/playtime", refuseCrossSite, playtimeText, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    let b = req.body;
    if (typeof b === "string") {
      try { b = JSON.parse(b); } catch { b = null; }
    }
    const vid = b && b.visitor;
    if (typeof vid !== "string" || !/^[a-f0-9]{32}$/.test(vid)) {
      res.status(400).json({ ok: false, error: "bad visitor" });
      return;
    }
    const origin = req.get("origin");
    if (origin) {
      let host = "";
      try { host = new URL(origin).host; } catch {}
      if (host !== req.get("host")) { res.status(403).json({ ok: false, error: "這個請求不是從本站送出的" }); return; }
    }
    if (!statsAllow("playtime-ip:" + req.ip, 180) || !statsAllow("playtime-v:" + vid, 30) || !statsAllow("playtime-global", 3000)) {
      res.status(429).json({ ok: false, error: "too many requests" });
      return;
    }
    const user = auth.userFromCookie(req.headers.cookie);
    // The client hint only detects an account change in another tab; identity always comes from the session.
    if (typeof b.account === "string" && b.account !== (user ? String(user.id) : "")) {
      res.status(409).json({ ok: false, error: "account changed" });
      return;
    }
    const now = options.statsNow ? options.statsNow() : Date.now();
    const data = normalizePlaytime(b, OBHOT_GAMES.map((g) => g.id), now);
    if (!data) { res.status(400).json({ ok: false, error: "bad playtime" }); return; }
    if (!data.entries.length) { res.status(204).end(); return; }
    try {
      await stats.call({
        op: "playtime_write", id: data.id, actor: user ? "u:" + user.id : "g:" + vid,
        entries: data.entries, ...(options.statsNow ? { now } : {}),
      });
      res.status(204).end();
    } catch {
      res.status(503).json({ ok: false, error: "統計暫時無法記錄" });
    }
  });

  app.get("/api/admin/playtime", requireAdmin, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const range = String(req.query.range || "7");
    const actor = typeof req.query.actor === "string" ? req.query.actor : "";
    if (!PLAYTIME_RANGES.includes(range) || (actor && actor !== "guests" && !/^[ug]:[A-Za-z0-9_-]{1,80}$/.test(actor))) {
      res.status(400).json({ ok: false, error: "查詢條件不正確" });
      return;
    }
    try {
      const d = await stats.call({ op: "playtime_read", range, ...(actor ? { actor } : {}), ...(options.statsNow ? { now: options.statsNow() } : {}) });
      const seconds = (r) => ({ ...r, seconds: Math.round(Number(r.ms || 0) / 1000) });
      res.json({
        ok: true, range, started: d.started, today: d.today, from: d.from,
        games: OBHOT_GAMES.map((g) => ({ id: g.id, name: g.name })),
        users: d.users, rows: d.rows.map(seconds), detail: d.detail.map(seconds),
      });
    } catch {
      res.status(503).json({ ok: false, error: "會員遊戲時間暫時無法讀取，請稍後再試" });
    }
  });

  app.locals.reviewBuild = () => (options.buildId ? options.buildId() : appBuildId());
  mountReviews(app, {
    env: officialEnv, fetchImpl: options.storeFetchImpl || fetch, dataDir: statsDir,
    auth, adminAccount, requireAdmin, refuseCrossSite,
    secret: options.sessionSecret || officialEnv.SESSION_SECRET || officialEnv.OFFICIAL_STORE_SECRET,
    store: options.reviewStore, ...(options.statsNow ? { now: options.statsNow } : {}),
  });

  app.get("/admin", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (!adminAccount(req)) {
      res.status(403).type("html").send("<!doctype html><html lang=\"zh-Hant-TW\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>管理後台</title><body style=\"font-family:sans-serif;padding:24px\"><h1>沒有權限</h1><p>只有官方管理帳號可以進入管理後台。</p><p><a href=\"/\">回首頁</a></p></body></html>");
      return;
    }
    const adminHtml = fs.readFileSync(path.join(__dirname, "admin", "admin.html"), "utf8");
    res.type("html").send(adminHtml.replace("</head>", migrationMeta(req) + "</head>"));
  });


  // ===== 遊戲分享區 =====
  const shareStore = options.shareStore || createShareStore({
    baseUrl: String(officialEnv.OFFICIAL_STORE_URL || "").replace(/\/content\/?$/, ""),
    secret: officialEnv.OFFICIAL_STORE_SECRET,
    memory: officialEnv.OFFICIAL_STORE_MEMORY === "1" || !officialEnv.OFFICIAL_STORE_URL,
  });
  const shareIdOk = (id) => /^[pc]-[a-f0-9]{16}$/.test(String(id || ""));

  function shareViewer(req) {
    const account = auth.accountFromCookie(req.headers.cookie);
    if (!account) return null;
    return { account, key: authorKeyOf(account), admin: isAdminAccount(account, admins) };
  }

  function publicPost(post, viewer) {
    if (!post) return post;
    const { author_key, ...rest } = post;
    let payload = rest.payload;
    if (typeof payload === "string" && payload) { try { payload = JSON.parse(payload); } catch { payload = null; } }
    return { ...rest, payload: payload ?? null, author: authorHash(author_key), mine: Boolean(viewer && viewer.key === author_key) };
  }

  function publicComment(c, viewer) {
    const { author_key, post_id, ...rest } = c;
    return { ...rest, mine: Boolean(viewer && viewer.key === author_key) };
  }

  function requireShareLogin(req, res) {
    const viewer = shareViewer(req);
    if (!viewer) res.status(401).json({ ok: false, error: "請先登入" });
    return viewer;
  }

  function sendStore(res, result, map) {
    const data = result.data || {};
    if (!data.ok) {
      res.status(result.status >= 400 ? result.status : 502).json({ ok: false, error: data.error || "分享區暫時無法使用" });
      return;
    }
    res.json(map ? map(data) : data);
  }

  async function rateOk(viewer, kind) {
    const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const r = await shareStore.recent(viewer.key, hourAgo);
    if (!r.data?.ok) return true;
    if (kind === "post") return (r.data.posts || 0) < 5;
    return (r.data.comments || 0) < 30;
  }

  app.get("/api/share/posts", async (req, res) => {
    const viewer = shareViewer(req);
    const q = {
      game: ["flychess", "bald", "kings", "truth", "play"].includes(req.query.game) ? req.query.game : "",
      sort: req.query.sort === "popular" ? "popular" : "latest",
      limit: String(Math.min(50, Math.max(1, Number(req.query.limit) || 20))),
      offset: String(Math.max(0, Number(req.query.offset) || 0)),
    };
    try {
      const result = await shareStore.list(q);
      res.setHeader("Cache-Control", "no-store");
      sendStore(res, result, (data) => ({ ok: true, posts: (data.posts || []).map((p) => publicPost(p, viewer)), more: Boolean(data.more), loggedIn: Boolean(viewer), admin: Boolean(viewer?.admin) }));
    } catch {
      res.status(502).json({ ok: false, error: "分享區暫時無法使用" });
    }
  });

  app.post("/api/share/posts", refuseCrossSite, async (req, res) => {
    const viewer = requireShareLogin(req, res);
    if (!viewer) return;
    try {
      if (!(await rateOk(viewer, "post"))) {
        res.status(429).json({ ok: false, error: "發文太頻繁，請稍後再試（每小時最多 5 篇）" });
        return;
      }
      const clean = await validatePostInput(req.body || {});
      const id = newId("p-");
      const result = await shareStore.create({ id, author_key: viewer.key, author_name: cleanShareText(viewer.account.nickname, 12) || "玩家", ...clean, created_at: new Date().toISOString() });
      sendStore(res, result, () => ({ ok: true, id }));
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message || "沒能發布" });
    }
  });

  app.get("/api/share/posts/:id", async (req, res) => {
    if (!shareIdOk(req.params.id)) { res.status(404).json({ ok: false, error: "找不到這篇分享" }); return; }
    const viewer = shareViewer(req);
    try {
      const result = await shareStore.get(req.params.id, viewer ? viewer.key : "");
      res.setHeader("Cache-Control", "no-store");
      sendStore(res, result, (data) => ({ ok: true, post: publicPost(data.post, viewer), comments: (data.comments || []).map((c) => publicComment(c, viewer)), liked: Boolean(data.liked), loggedIn: Boolean(viewer), admin: Boolean(viewer?.admin) }));
    } catch {
      res.status(502).json({ ok: false, error: "分享區暫時無法使用" });
    }
  });

  app.post("/api/share/posts/:id/delete", refuseCrossSite, async (req, res) => {
    const viewer = requireShareLogin(req, res);
    if (!viewer) return;
    if (!shareIdOk(req.params.id)) { res.status(404).json({ ok: false, error: "找不到這篇分享" }); return; }
    sendStore(res, await shareStore.deletePost(req.params.id, { author_key: viewer.key, admin: viewer.admin }));
  });

  app.post("/api/share/posts/:id/comments", refuseCrossSite, async (req, res) => {
    const viewer = requireShareLogin(req, res);
    if (!viewer) return;
    if (!shareIdOk(req.params.id)) { res.status(404).json({ ok: false, error: "找不到這篇分享" }); return; }
    const body = cleanShareText(req.body?.body, LIMITS.comment, { multiline: true });
    if (!body) { res.status(400).json({ ok: false, error: "請輸入留言" }); return; }
    if (!(await rateOk(viewer, "comment"))) { res.status(429).json({ ok: false, error: "留言太頻繁，請稍後再試" }); return; }
    const id = newId("c-");
    sendStore(res, await shareStore.comment(req.params.id, { id, author_key: viewer.key, author_name: cleanShareText(viewer.account.nickname, 12) || "玩家", body, created_at: new Date().toISOString() }), () => ({ ok: true, id }));
  });

  app.post("/api/share/comments/:id/delete", refuseCrossSite, async (req, res) => {
    const viewer = requireShareLogin(req, res);
    if (!viewer) return;
    if (!shareIdOk(req.params.id)) { res.status(404).json({ ok: false, error: "找不到這則留言" }); return; }
    sendStore(res, await shareStore.deleteComment(req.params.id, { author_key: viewer.key, admin: viewer.admin }));
  });

  app.post("/api/share/posts/:id/like", refuseCrossSite, async (req, res) => {
    const viewer = requireShareLogin(req, res);
    if (!viewer) return;
    if (!shareIdOk(req.params.id)) { res.status(404).json({ ok: false, error: "找不到這篇分享" }); return; }
    sendStore(res, await shareStore.like(req.params.id, { author_key: viewer.key }));
  });

  app.post("/api/share/posts/:id/apply", refuseCrossSite, async (req, res) => {
    if (!shareIdOk(req.params.id)) { res.status(404).json({ ok: false, error: "找不到這篇分享" }); return; }
    const viewer = shareViewer(req);
    const state = await visibilityState();
    if (state.locked.length && !(viewer && viewer.admin)) {
      const found = await shareStore.get(req.params.id, viewer ? viewer.key : "").catch(() => null);
      const post = found?.data?.post;
      if (post) {
        const keys = [];
        const p = typeof post.payload === "string" ? (() => { try { return JSON.parse(post.payload); } catch { return null; } })() : post.payload;
        if (post.kind === "fly" && p?.level) keys.push("fly:ver:" + p.level);
        if (post.kind === "kings" && p?.level) keys.push("kings:level:" + p.level);
        if (post.kind === "truth" && p?.level) keys.push("truth:level:" + p.level);
        if (post.kind === "bald" && p?.level) keys.push("bald:ver:" + p.level);
        if (keys.length && await isLockedFor(viewer?.account || null, keys)) {
          res.status(403).json({ ok: false, error: "這個等級目前上鎖，" + LOCKED_MESSAGE });
          return;
        }
      }
    }
    sendStore(res, await shareStore.apply(req.params.id));
  });


  app.get("/health", (_req, res) => {
    res.status(200).type("text/plain").send("ok");
  });

  app.get("/rooms/:code/qr.svg", async (req, res) => {
    const code = normalizeCode(req.params.code);
    if (!CODE_PATTERN.test(code)) {
      res.status(404).type("text/plain").send("找不到");
      return;
    }
    const game = req.query.game === "truth" ? "truth" : req.query.game === "flychess" ? "flychess" : "kings";
    const url = `${req.protocol}://${req.get("host")}/${game}?room=${code}`;
    try {
      const svg = await QRCode.toString(url, {
        type: "svg",
        margin: 1,
        width: 168,
        color: { dark: "#241018", light: "#fff7fb" },
      });
      res.set("Cache-Control", "public, max-age=86400");
      res.type("image/svg+xml").send(svg);
    } catch (err) {
      console.error(err);
      res.status(500).type("text/plain").send("QR 沒做成");
    }
  });

  app.get("/js/obhot.js", (_req, res) => {
    const source = fs.readFileSync(path.join(__dirname, "lib", "obhot.js"), "utf8").replace(/^export /gm, "");
    const nl = String.fromCharCode(10);
    res.set("Cache-Control", "no-cache");
    res.type("application/javascript").send("(() => {" + nl + source + nl + "window.OBHotCore = { OBHOT_ID, OBHOT_NAME, OBHOT_EVERY, OBHOT_RANGES, OBHOT_ITEMS, obhotTiers, obhotValidTiers, obhotCreate, obhotDraw, obhotChoose, obhotUpgrade, obhotMove };" + nl + "})();" + nl);
  });

  app.get("/js/game-registry.js", (_req, res) => {
    const shared = fs.readFileSync(path.join(__dirname, "lib", "obhot.js"), "utf8").replace(/^export /gm, "");
    const source = shared + String.fromCharCode(10) + fs.readFileSync(path.join(__dirname, "lib", "game-registry.js"), "utf8").replace(/^import .*$/gm, "").replace(/^export /gm, "");
    res.set("Cache-Control", "no-cache");
    res.type("application/javascript").send("(() => {\n" + source + "\nwindow.GameRegistry = { list: () => GAME_REGISTRY, byId: gameById, levelById, isValidGameLevel, lockKeyFor, register: registerGame };\n})();\n");
  });

  app.get("/js/deck-core.js", (_req, res) => {
    const source = fs.readFileSync(path.join(__dirname, "lib", "deck.js"), "utf8").replace(/^export /gm, "");
    res.set("Cache-Control", "no-cache");
    res.type("application/javascript").send(`(() => {\n${source}\nwindow.DeckCore = {\n  LEVELS, BUILTIN, defaultCustomDeck, normalizeCustomDeck, canonicalDeck,\n  addEntry, updateEntry, deleteEntry, renameLevel, commandsFor, slotsOf,\n  fillTemplate, rollNumbers, labelFor, levelMeta\n};\n})();\n`);
  });

  app.get("/js/party-decks.js", (_req, res) => {
    const source = fs.readFileSync(path.join(__dirname, "lib", "party-decks.js"), "utf8").replace(/^export /gm, "");
    res.set("Cache-Control", "no-cache");
    res.type("application/javascript").send(`(() => {\n${source}\nwindow.PartyDecks = {\n  PARTY_DECKS_KEY, BUILTIN_DECK_ID, cleanDeckCard, cleanDeckCards, parseDeckBulk, formatDeckBulk, migrateBaldQingqu, normalizePartyDecks, findDeck, activeDeckId, activeDeckCards, deckCards, uniqueDeckName, addDeck, renameDeck, removeDeck, setDeckCards, selectDeck\n};\n})();\n`);
  });

  app.get("/js/deck-versions-core.js", (_req, res) => {
    const source = fs.readFileSync(path.join(__dirname, "lib", "deck-versions.js"), "utf8").replace(/^export /gm, "");
    res.set("Cache-Control", "no-cache");
    res.type("application/javascript").send("(() => {\n" + source + "\nwindow.DeckVersionsCore = {\n  KINGS_VERSIONS_KEY, TOD_VERSIONS_KEY, MAX_VERSIONS, MAX_ITEMS, VERSION_ID_RE, cleanVersionName, normalizeVersions, newVersionId, uniqueVersionName,\n  encodeDeckShare, decodeDeckShare, validateDeckShare\n};\n})();\n");
  });

  app.get("/js/tod-deck.js", (_req, res) => {
    const source = fs.readFileSync(path.join(__dirname, "lib", "tod-deck.js"), "utf8").replace(/^export /gm, "");
    res.set("Cache-Control", "no-cache");
    res.type("application/javascript").send(`(() => {\n${source}\nwindow.TodDeck = {\n  TOD_LEVELS, TRUTH, DARE, defaultTodDeck, normalizeTodDeck, canonicalTodDeck, todPrompts, todLevelMeta\n};\n})();\n`);
  });

  app.get("/js/flychess-rules.js", (_req, res) => {
    const tasks = fs.readFileSync(path.join(__dirname, "lib", "obhot.js"), "utf8").replace(/^export /gm, "") + String.fromCharCode(10)
      + fs.readFileSync(path.join(__dirname, "lib", "flychess-tasks.js"), "utf8").replace(/^export /gm, "");
    const boards = fs.readFileSync(path.join(__dirname, "lib", "flychess-boards.js"), "utf8").replace(/^export /gm, "");
    const modes = fs.readFileSync(path.join(__dirname, "lib", "flychess-modes.js"), "utf8").replace(/^export /gm, "");
    const source = fs.readFileSync(path.join(__dirname, "lib", "flychess-rules.js"), "utf8")
      .replace(/^import .*$/gm, "")
      .replace(/^export /gm, "");
    res.set("Cache-Control", "no-cache");
    const share = fs.readFileSync(path.join(__dirname, "lib", "flychess-share.js"), "utf8")
      .replace(/^import .*$/gm, "")
      .replace(/^export /gm, "");
    res.type("application/javascript").send(`(() => {\n${tasks}\n${boards}\n${modes}\n${source}\n${share}\nwindow.FlyRules = { setObhotBoardTiers,\n  FLY_MODES, FLY_TASKS, FLY_BOARDS, FLY_CATEGORIES, FLY_LEVELS, hasPartnerDice, HOT_TIERS, isHotDiceMode, hotTierForCell, hotSpecialIndex, hotOriginalIndex, normalizeSpecialPunishments, applySpecialPunishments, DEFAULT_SPECIAL_PUNISHMENTS, HOT_SPECIAL_CELLS, finishIndex, defaultHotPools, parseHotItems, normalizeHotPools, rollHotDice, HOT_SUGGESTIONS, hotSuggestionsForTier, resetHotDraftTier, eligibleTargets, defaultGender, normalizeGender, normalizePairingRules, canResizePlayers, setPairingRules, setPlayerGenders, addFlyPlayer, removeFlyPlayer, NO_TARGET_HINT, FLY_MAX_PLAYERS, SPIRAL_FINISH, modeById, spiralPath, specialKind, defaultBoard, normalizeBoard,\n  parseBulkTasks, parseBulkDraft, formatBulkTasks, cellEffect, effectLabel, makeCellEffect, parseCellEffect, parseCellLine, encodeShare, decodeShare, migrateBoard, gamePath, pathSpot, pathSpecialIndex, pathRegularNumber, normalizeSpecialList, defaultSpecials, buildFlyPath, pathStep, validateShare, uniqueShareName, SPECIAL_BUILTIN_VERSIONS, normalizeSpecialVersions, specialVersionList, multiVersionList, categoryVersions, withCategoryVersions, isCustomSpecialVersionId, customVersionCategory, renameSpecialVersion, removeSpecialVersion, addSpecialVersion, setSpecialVersions, cleanVersionName, defaultDiceToggle, normalizeDiceToggles, diceToggleFor, flyWizardSteps, diceActive, diceTierForCell, createFlyGame, rollSpiral, resolveSpiral, finishCelebration, rollClassic, moveClassic, skipClassic,
  renamePlayers, partnerPool, rollPartner, cleanFlyName,\n  classicTrack, classicCoord, classicHome, publicFlyGame\n};\n})();\n`);
  });

  const publicDir = path.join(__dirname, "public");
  const seoEnv = options.env || process.env;
  const verification = seoEnv.GOOGLE_SITE_VERIFICATION || "";

  function migrationMeta(req) {
    if (!redirectTo) return "";
    const host = String(req.get("host") || "").toLowerCase().replace(/:\d+$/, "");
    if (OLD_HOSTS.has(host)) return "";
    const target = new URL(redirectTo);
    // Local tests use the same HTTP port on both hosts.
    let oldOrigin = "https://kings-game.onrender.com";
    if (target.protocol === "http:") oldOrigin = "http://kings-game.onrender.com" + (target.port ? ":" + target.port : "");
    return '<meta name="ob-migration-origin" content="' + oldOrigin + '" />';
  }

  let seoLastmod = "2027-01-02";
  try {
    const stamp = execFileSync("git", ["log", "-1", "--format=%cs"], {
      cwd: __dirname, encoding: "utf8", env: { ...process.env, TZ: "Asia/Taipei" }, stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(stamp) && stamp > seoLastmod) seoLastmod = stamp;
  } catch { /* Keep the date of this public-content release. */ }

  app.get("/robots.txt", (_req, res) => {
    res.setHeader("Cache-Control", "public, max-age=300");
    res.type("text/plain").send(robotsTxt());
  });
  app.get("/sitemap.xml", async (_req, res) => {
    const state = await visibilityState();
    res.setHeader("Cache-Control", "no-cache");
    res.type("application/xml").send(sitemapXml(state.hidden, seoLastmod));
  });
  app.get("/favicon.ico", (_req, res) => {
    res.setHeader("Content-Type", "image/x-icon");
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.sendFile(path.join(publicDir, "favicon.ico"));
  });
  app.use((req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    const match = /^\/google([A-Za-z0-9_-]+)\.html$/.exec(req.path);
    if (!match || !verificationTokens(verification).includes(match[1])) return next();
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("X-Robots-Tag", "noindex");
    res.type("html").send("google-site-verification: google" + match[1] + ".html");
  });
  async function sendAppPage(req, res) {
    const state = await visibilityState();
    const admin = Boolean(adminAccount(req));
    const pagePath = req.path.toLowerCase().replace(/\/+$/, "") || "/";
    let required = [];
    const routes = {
      "/kings": "kings", "/truth": "truth", "/flychess": "flychess", "/balddice": "balddice", "/share": "share",
    };
    const game = pagePath.startsWith("/share/") ? "share" : routes[pagePath];
    if (game) required.push("game:" + game);
    if (game && req.query.room && ["kings", "truth", "flychess"].includes(game)) required.push(game + ":join");
    if (game === "balddice" && typeof req.query.mode === "string") required.push("bald:mode:" + req.query.mode);
    if (game === "balddice" && typeof req.query.version === "string") required.push("bald:ver:" + req.query.version);
    if (game === "flychess" && typeof req.query.category === "string") required.push("fly:cat:" + req.query.category);
    if (game === "flychess" && typeof req.query.version === "string") required = required.concat(flyVisibilityKeys(req.query.version));
    if ((game === "kings" || game === "truth") && typeof req.query.level === "string") required.push(game + ":level:" + req.query.level);
    res.setHeader("Cache-Control", "no-store");
    if (!admin && required.some((key) => state.hidden.includes(key))) {
      res.setHeader("X-Robots-Tag", "noindex, follow");
      res.status(403).type("html").send(preparingPage());
      return;
    }
    const pageAccount = auth.accountFromCookie(req.headers.cookie);
    const pageUnlocks = pageAccount ? await userUnlocks.keysFor(pageAccount.id) : [];
    const initial = JSON.stringify({ hidden: state.hidden, locked: state.locked, unlocks: pageUnlocks, admin }).replace(/</g, "\\u003c");
    const build = options.buildId ? options.buildId() : appBuildId();
    const safeBuild = build.replace(/[&<>"']/g, "");
    const seo = applySeo(addSocialMeta(fs.readFileSync(path.join(publicDir, "index.html"), "utf8"), req.path), req, { hidden: state.hidden, verification });
    if (!seo.indexable) res.setHeader("X-Robots-Tag", "noindex, follow");
    const html = seo.html
      .replace(/(<(?:script|link)\b[^>]*?\s(?:src|href)="\/(?:js|css)\/[^"?#]+)(?:\?([^"#]*))?(")/g, (_m, start, query, end) => start + "?build=" + encodeURIComponent(safeBuild) + end)
      .replace("</head>", migrationMeta(req) + "<meta name=\"app-build\" content=\"" + safeBuild + "\"><script>window.__VISIBILITY__=" + initial + ";<\/script>\n</head>");
    res.type("html").send(html);
  }
  app.get("/version.json", (_req, res) => {
    res.set({ "Cache-Control": "no-store, no-cache, must-revalidate", "Pragma": "no-cache", "Expires": "0" });
    res.json({ build: options.buildId ? options.buildId() : appBuildId() });
  });

  app.get("/", sendAppPage);
  app.get("/index.html", sendAppPage);

  app.use(
    express.static(publicDir, {
      index: "index.html",
      setHeaders(res, filePath) {
        if (filePath.endsWith(".html")) res.setHeader("Cache-Control", "no-cache");
      },
    }),
  );

  app.get(["/login", "/kings", "/truth", "/flychess", "/balddice", "/share", "/share/:id"], sendAppPage);

  io.use(async (socket, next) => {
    try {
      const state = auth.remote ? await auth.preload(socket.handshake.headers.cookie) : null;
      const user = state ? (state.user ? auth.publicUser(state.user) : null) : auth.userFromCookie(socket.handshake.headers.cookie);
      if (!user) {
        next(new Error("請先登入"));
        return;
      }
      socket.data.user = user;
      next();
    } catch {
      next(new Error(USER_STORE_MESSAGE));
    }
  });

  function broadcast(room) {
    if (!room) return;
    for (const player of room.players.values()) {
      if (!player.socketId) continue;
      io.to(player.socketId).emit("state", store.view(room, player.id));
    }
  }

  function clearGrace(code, playerId) {
    const key = `${code}:${playerId}`;
    clearTimeout(graceTimers.get(key));
    graceTimers.delete(key);
  }

  function scheduleGrace(grace) {
    if (!grace) return;
    const key = `${grace.code}:${grace.playerId}`;
    clearTimeout(graceTimers.get(key));
    const timer = setTimeout(() => {
      graceTimers.delete(key);
      const result = store.resolveGrace(grace);
      if (result.changed) broadcast(result.room);
    }, store.GRACE_MS);
    timer.unref?.();
    graceTimers.set(key, timer);
  }

  function replaceSocket(previousSocketId) {
    if (!previousSocketId) return;
    const other = io.sockets.sockets.get(previousSocketId);
    if (!other) return;
    other.data.replaced = true;
    other.disconnect(true);
  }

  function publicSession(session) {
    return {
      code: session.code,
      playerId: session.playerId,
      token: session.token,
      nickname: session.nickname,
    };
  }

  async function obhotOfficialTiers(game) {
    const { content } = await official.load();
    const tiers = content?.obhot?.[game]?.tiers;
    return (obhotValidTiers(tiers) ? tiers : obhotTiers()).map((t) => t.slice());
  }

  async function obhotPersonalTiers(game, accountId) {
    if (accountId) {
      const all = await userDecks.overrides(accountId, game);
      const cards = all?.obhot?.cards;
      const savedTiers = all?.obhot?.tiers?.cards;
      if (obhotValidTiers(savedTiers)) return savedTiers.map((t) => t.slice());
      if (Array.isArray(cards) && cards.length) {
        return obhotTiers(cards).map((t, i) => t.length ? t : [cards[cards.length < 4 ? Math.min(i, cards.length - 1) : 0]]);
      }
    }
    return obhotOfficialTiers(game);
  }

  io.on("connection", (socket) => {
    socket.use(async (packet, next) => {
      try {
        const [event, payload] = packet;
        if (typeof event !== "string") return next();
        const state = await visibilityState();
        if (!state.hidden.length && !state.locked.length) return next();
        let account;
        try {
          if (auth.remote) {
            const loaded = await auth.preload(socket.handshake.headers.cookie);
            account = auth.runWithUser(loaded, () => auth.accountFromCookie(socket.handshake.headers.cookie));
          } else account = auth.accountFromCookie(socket.handshake.headers.cookie);
        } catch {
          const ack = packet[packet.length - 1];
          if (typeof ack === "function") ack({ ok: false, error: USER_STORE_MESSAGE });
          return;
        }
        if (account && isAdminAccount(account, admins)) return next();
        const hidden = new Set(state.hidden);
        const [prefix, act] = event.split(":");
        const game = { room: "kings", game: "kings", deck: "kings", tod: "truth", fly: "flychess" }[prefix];
        if (!game || act === "leave") return next();
        const required = ["game:" + game];
        if (act === "create") required.push(game + ":create");
        if (act === "join") required.push(game + ":join");
        if (event === "fly:mode") required.push(...flyVisibilityKeys(typeof payload === "object" && payload ? (payload.mode || payload.modeId) : payload));
        if (event === "fly:start") {
          const binding = fly.bindingFor(socket.id);
          const room = binding && fly.rooms.get(binding.code);
          if (room) required.push(...flyVisibilityKeys(room.mode));
        }
        if (event === "tod:settings" && payload?.level) required.push("truth:level:" + payload.level);
        if (event === "tod:start") {
          const binding = tod.bindingFor(socket.id);
          const room = binding && tod.rooms.get(binding.code);
          if (room) required.push("truth:level:" + room.level);
        }
        if (event === "game:command" && payload?.intensity) required.push("kings:level:" + payload.intensity);
        if (event === "game:obhot-draw") required.push("kings:level:obhot");
        if (event === "tod:choose" || event === "tod:redraw") {
          const binding = tod.bindingFor(socket.id);
          const room = binding && tod.rooms.get(binding.code);
          if (room?.level === "obhot") required.push("truth:level:obhot");
        }
        if (required.some((key) => hidden.has(key))) {
          const ack = packet[packet.length - 1];
          if (typeof ack === "function") ack({ ok: false, error: PREPARING });
          return;
        }
        if (state.locked.length && required.some((key) => state.locked.includes(key))) {
          const unlocked = account ? new Set(await userUnlocks.keysFor(account.id)) : new Set();
          if (required.some((key) => state.locked.includes(key) && !unlocked.has(key))) {
            const ack = packet[packet.length - 1];
            if (typeof ack === "function") ack({ ok: false, error: "這個等級目前上鎖，" + LOCKED_MESSAGE });
            return;
          }
        }
        next();
      } catch {
        next();
      }
    });
    const fail = (ack, error) => {
      if (typeof ack === "function") ack({ ok: false, error });
    };
    const succeed = (ack, extra = {}) => {
      if (typeof ack === "function") ack({ ok: true, ...extra });
    };
    const guard = (ack, fn) => {
      try {
        return fn();
      } catch (err) {
        if (!(err instanceof GameError)) console.error(err);
        fail(ack, err instanceof GameError ? err.message : "發生了一點問題，再試一次");
        return null;
      }
    };

    function actor() {
      const binding = store.bindingFor(socket.id);
      if (!binding) throw new GameError("你不在房間裡");
      return binding;
    }

    function accept(session) {
      const bound = store.bind({
        code: session.code,
        playerId: session.playerId,
        socketId: socket.id,
      });
      clearGrace(session.code, session.playerId);
      replaceSocket(bound.previousSocketId);
      socket.emit("session", publicSession(session));
      broadcast(bound.room);
      return bound.room;
    }

    socket.on("room:create", (payload = {}, ack) => {
      const created = guard(ack, () => store.create({ nickname: payload.nickname }));
      if (!created) return;
      const room = guard(ack, () => accept(created.session));
      if (!room) return;
      recordStats({ op: "event", metric: "rooms" });
      succeed(ack, { session: publicSession(created.session) });
    });

    socket.on("room:join", (payload = {}, ack) => {
      const joined = guard(ack, () => store.join({ code: payload.code, nickname: payload.nickname }));
      if (!joined) return;
      const room = guard(ack, () => accept(joined.session));
      if (!room) return;
      succeed(ack, { session: publicSession(joined.session) });
    });

    socket.on("room:reconnect", (payload = {}, ack) => {
      const found = guard(ack, () => store.reconnect(payload));
      if (!found) return;
      const room = guard(ack, () => accept({
        code: found.room.code,
        playerId: found.player.id,
        token: found.player.token,
        nickname: found.player.nickname,
      }));
      if (!room) return;
      succeed(ack, {
        session: publicSession({
          code: found.room.code,
          playerId: found.player.id,
          token: found.player.token,
          nickname: found.player.nickname,
        }),
      });
    });

    socket.on("room:leave", (_payload = {}, ack) => {
      const binding = store.bindingFor(socket.id);
      if (!binding) {
        succeed(ack);
        return;
      }
      clearGrace(binding.code, binding.playerId);
      const result = guard(ack, () => store.leave(binding.code, binding.playerId));
      if (!result) return;
      if (result.room) broadcast(result.room);
      succeed(ack, { closed: result.closed });
    });

    socket.on("room:kick", (payload = {}, ack) => {
      const result = guard(ack, () => {
        const { code, playerId } = actor();
        return store.kick(code, playerId, payload.playerId);
      });
      if (!result) return;
      if (result.kickedSocketId) {
        const target = io.sockets.sockets.get(result.kickedSocketId);
        if (target) {
          target.emit("room:kicked", { message: "你被主持人移出房間了" });
          target.data.replaced = true;
          target.disconnect(true);
        }
      }
      if (result.room) broadcast(result.room);
      succeed(ack);
    });

    function hostAction(method, payload, ack) {
      const room = guard(ack, () => {
        const { code, playerId } = actor();
        return store[method](code, playerId, payload);
      });
      if (!room) return;
      if (method === "start" || (method === "nextRound" && room.status !== "lobby")) recordStats({ op: "event", metric: "play:kings" });
      broadcast(room);
      succeed(ack);
    }

    socket.on("game:start", (_payload = {}, ack) => hostAction("start", undefined, ack));
    socket.on("game:command", (payload = {}, ack) => hostAction("submitCommand", payload, ack));
    socket.on("game:obhot-draw", async (payload = {}, ack) => {
      try {
        const { code, playerId } = actor();
        const tiers = await obhotPersonalTiers("kings", socket.data.user?.id);
        const room = store.obhotDraw(code, playerId, { tiers, resume: payload?.resume === true });
        broadcast(room);
        if (typeof ack === "function") {
          if (room.obhotResult === "drawn" && room.obhotCard) ack({ ok: true, text: room.obhotCard.text });
          else ack({ ok: false, pending: true, error: "請先選擇是否升級恥度" });
        }
      } catch (err) {
        if (typeof ack === "function") ack({ ok: false, error: err.message || "抽題失敗，請再試一次" });
      }
    });
    socket.on("game:obhot", (payload = {}, ack) => hostAction("obhotChoose", payload, ack));
    socket.on("game:reveal", (_payload = {}, ack) => hostAction("reveal", undefined, ack));
    socket.on("game:next", (_payload = {}, ack) => hostAction("nextRound", undefined, ack));
    socket.on("game:redeal", (_payload = {}, ack) => hostAction("redeal", undefined, ack));
    socket.on("deck:update", (payload = {}, ack) => hostAction("setCustomDeck", payload, ack));
    socket.on("deck:versions", (payload = {}, ack) => hostAction("setDeckVersions", payload, ack));

    function todBroadcast(room) {
      if (!room) return;
      for (const player of room.players.values()) {
        if (!player.socketId) continue;
        io.to(player.socketId).emit("tod:state", tod.view(room, player.id));
      }
    }

    function todGuard(ack, fn) {
      try {
        return fn();
      } catch (err) {
        const error = err instanceof TodError ? err.message : "發生了一點問題，再試一次";
        if (!(err instanceof TodError)) console.error(err);
        if (typeof ack === "function") ack({ ok: false, error });
        return null;
      }
    }

    function todActor() {
      const binding = tod.bindingFor(socket.id);
      if (!binding) throw new TodError("你不在這間真心話房間裡");
      return binding;
    }

    function todAccept(session) {
      const bound = tod.bind({ code: session.code, playerId: session.playerId, socketId: socket.id });
      if (bound.previousSocketId) {
        const other = io.sockets.sockets.get(bound.previousSocketId);
        if (other) {
          other.data.replaced = true;
          other.disconnect(true);
        }
      }
      const boundPlayer = bound.room.players.get(session.playerId);
      if (boundPlayer && socket.data.user?.id) boundPlayer.accountId = socket.data.user.id;
      socket.emit("tod:session", session);
      todBroadcast(bound.room);
      return bound.room;
    }

    socket.on("tod:create", (payload = {}, ack) => {
      const created = todGuard(ack, () => tod.create({ nickname: payload.nickname || socket.data.user.nickname }));
      if (!created) return;
      const room = todGuard(ack, () => todAccept(created.session));
      if (!room) return;
      recordStats({ op: "event", metric: "rooms" });
      if (typeof ack === "function") ack({ ok: true, session: created.session });
    });

    socket.on("tod:join", (payload = {}, ack) => {
      const joined = todGuard(ack, () => tod.join({ code: payload.code, nickname: payload.nickname || socket.data.user.nickname }));
      if (!joined) return;
      const room = todGuard(ack, () => todAccept(joined.session));
      if (!room) return;
      if (typeof ack === "function") ack({ ok: true, session: joined.session });
    });

    socket.on("tod:reconnect", (payload = {}, ack) => {
      const found = todGuard(ack, () => tod.reconnect(payload));
      if (!found) return;
      const session = {
        code: found.room.code,
        playerId: found.player.id,
        token: found.player.token,
        nickname: found.player.nickname,
      };
      const room = todGuard(ack, () => todAccept(session));
      if (!room) return;
      if (typeof ack === "function") ack({ ok: true, session });
    });

    socket.on("tod:leave", (_payload = {}, ack) => {
      const binding = tod.bindingFor(socket.id);
      if (!binding) {
        if (typeof ack === "function") ack({ ok: true });
        return;
      }
      const result = todGuard(ack, () => tod.leave(binding.code, binding.playerId));
      if (!result) return;
      if (result.room) todBroadcast(result.room);
      if (typeof ack === "function") ack({ ok: true });
    });

    function todAction(method, payload, ack) {
      const room = todGuard(ack, () => {
        const { code, playerId } = todActor();
        return tod[method](code, playerId, payload);
      });
      if (!room) return;
      if (method === "start") recordStats({ op: "event", metric: "play:truth" });
      todBroadcast(room);
      if (typeof ack === "function") ack({ ok: true });
    }

    socket.on("tod:settings", (payload = {}, ack) => todAction("setSettings", payload, ack));
    socket.on("tod:deck", (payload = {}, ack) => todAction("setCustomDeck", payload, ack));
    socket.on("tod:versions", (payload = {}, ack) => todAction("setDeckVersions", payload, ack));
    socket.on("tod:start", (_payload = {}, ack) => todAction("start", undefined, ack));
    socket.on("tod:obhot", (payload = {}, ack) => todAction("obhotChoose", payload, ack));
    async function todPersonalDraw(method, payload, ack) {
      let room;
      try {
        const { code, playerId } = todActor();
        const current = tod.currentAccount(code);
        let overrides = current ? await userDecks.overrides(current, "truth") : {};
        const truthOfficial = (await official.load()).content?.truth || {};
        if (truthOfficial.lv6 || truthOfficial.lv7) overrides = { ...overrides, __officialLegacy: { lv6: truthOfficial.lv6, lv7: truthOfficial.lv7 } };
        const hotRoom = tod.rooms.get(code);
        if (hotRoom?.level === "obhot") hotRoom.obhotTiers = await obhotOfficialTiers("truth");
        room = tod[method](code, playerId, payload, overrides);
      } catch (err) {
        if (typeof ack === "function") ack({ ok: false, error: err.message || "操作失敗" });
        return;
      }
      todBroadcast(room);
      if (typeof ack === "function") ack({ ok: true });
    }
    socket.on("tod:choose", (payload = {}, ack) => todPersonalDraw("choose", payload.kind, ack));
    socket.on("tod:redraw", (_payload = {}, ack) => todPersonalDraw("redraw", undefined, ack));
    socket.on("tod:done", (_payload = {}, ack) => todAction("next", undefined, ack));
    socket.on("tod:skip", (_payload = {}, ack) => todAction("next", undefined, ack));

    function flyBroadcast(room) {
      if (!room) return;
      for (const player of room.players.values()) {
        if (!player.socketId) continue;
        io.to(player.socketId).emit("fly:state", fly.view(room, player.id));
      }
    }

    function flyGuard(ack, fn) {
      try {
        return fn();
      } catch (err) {
        const error = err instanceof FlyError ? err.message : "發生了一點問題，再試一次";
        if (!(err instanceof FlyError)) console.error(err);
        if (typeof ack === "function") ack({ ok: false, error });
        return null;
      }
    }

    function flyActor() {
      const binding = fly.bindingFor(socket.id);
      if (!binding) throw new FlyError("你不在這間飛行棋房間裡");
      return binding;
    }

    function flyAccept(session) {
      const bound = fly.bind({ code: session.code, playerId: session.playerId, socketId: socket.id });
      if (bound.previousSocketId) {
        const other = io.sockets.sockets.get(bound.previousSocketId);
        if (other) {
          other.data.replaced = true;
          other.disconnect(true);
        }
      }
      socket.emit("fly:session", session);
      flyBroadcast(bound.room);
      return bound.room;
    }

    socket.on("fly:create", (payload = {}, ack) => {
      const created = flyGuard(ack, () => fly.create({ nickname: payload.nickname || socket.data.user.nickname }));
      if (!created) return;
      const room = flyGuard(ack, () => flyAccept(created.session));
      if (!room) return;
      recordStats({ op: "event", metric: "rooms" });
      if (typeof ack === "function") ack({ ok: true, session: created.session });
    });

    socket.on("fly:join", (payload = {}, ack) => {
      const joined = flyGuard(ack, () => fly.join({ code: payload.code, nickname: payload.nickname || socket.data.user.nickname }));
      if (!joined) return;
      const room = flyGuard(ack, () => flyAccept(joined.session));
      if (!room) return;
      if (typeof ack === "function") ack({ ok: true, session: joined.session });
    });

    socket.on("fly:reconnect", (payload = {}, ack) => {
      const found = flyGuard(ack, () => fly.reconnect(payload));
      if (!found) return;
      const session = {
        code: found.room.code,
        playerId: found.player.id,
        token: found.player.token,
        nickname: found.player.nickname,
      };
      const room = flyGuard(ack, () => flyAccept(session));
      if (!room) return;
      if (typeof ack === "function") ack({ ok: true, session });
    });

    socket.on("fly:leave", (_payload = {}, ack) => {
      const binding = fly.bindingFor(socket.id);
      if (!binding) {
        if (typeof ack === "function") ack({ ok: true });
        return;
      }
      const result = flyGuard(ack, () => fly.leave(binding.code, binding.playerId));
      if (result?.room) flyBroadcast(result.room);
      if (typeof ack === "function") ack({ ok: true });
    });

    function flyAction(method, payload, ack) {
      const room = flyGuard(ack, () => {
        const { code, playerId } = flyActor();
        return fly[method](code, playerId, payload);
      });
      if (!room) return;
      if (method === "start") recordStats({ op: "event", metric: "play:flychess" });
      flyBroadcast(room);
      if (typeof ack === "function") ack({ ok: true });
    }

    socket.on("fly:mode", (payload = {}, ack) => flyAction("setMode", payload.mode, ack));
    socket.on("fly:tasks", (payload = {}, ack) => flyAction("setTasks", payload.tasks, ack));
    socket.on("fly:start", async (_payload = {}, ack) => {
      const binding = fly.bindingFor(socket.id);
      const room = binding && fly.rooms.get(binding.code);
      if (!room || room.mode !== "obhot") return flyAction("start", undefined, ack);
      try {
        const tiers = await obhotPersonalTiers("flychess", socket.data.user?.id);
        flyAction("start", { obhotTiers: tiers }, ack);
      } catch (err) {
        if (typeof ack === "function") ack({ ok: false, error: err.message || "無法載入 OB熱門精選" });
      }
    });
    socket.on("fly:obhot", (payload = {}, ack) => flyAction("obhotChoose", payload, ack));
    socket.on("fly:roll", (_payload = {}, ack) => flyAction("roll", undefined, ack));
    socket.on("fly:move", (payload = {}, ack) => flyAction("move", payload.planeId, ack));
    socket.on("fly:skip", (_payload = {}, ack) => flyAction("skip", undefined, ack));
    socket.on("fly:done", (_payload = {}, ack) => flyAction("resolve", undefined, ack));
    socket.on("fly:cell", (payload = {}, ack) => flyAction("setCell", payload, ack));
    socket.on("fly:board", (payload = {}, ack) => flyAction("setBoard", payload, ack));
    socket.on("fly:settings", (payload = {}, ack) => flyAction("setSettings", payload, ack));
    socket.on("fly:dice-toggle", (payload = {}, ack) => flyAction("setDiceToggle", payload, ack));
    socket.on("fly:special-versions", (payload = {}, ack) => flyAction("setSpecialVersions", payload, ack));
    socket.on("fly:rename", (payload = {}, ack) => flyAction("rename", payload.names, ack));
    socket.on("fly:partner", (_payload = {}, ack) => flyAction("partner", undefined, ack));
    socket.on("fly:hot-roll", (payload = {}, ack) => flyAction("rollHot", payload, ack));
    socket.on("fly:players-meta", (payload = {}, ack) => flyAction("setPlayersMeta", payload, ack));
    socket.on("fly:add-player", (payload = {}, ack) => flyAction("addPlayer", payload, ack));
    socket.on("fly:remove-player", (payload = {}, ack) => flyAction("removePlayer", payload, ack));
    socket.on("fly:hot-pools", (payload = {}, ack) => flyAction("setHotPools", payload, ack));

    socket.on("disconnect", () => {
      if (socket.data.replaced) return;
      const result = store.markDisconnected(socket.id);
      if (result) {
        broadcast(result.room);
        scheduleGrace(result.grace);
      }
      const todGone = tod.markDisconnected(socket.id);
      if (todGone) todBroadcast(todGone.room);
      const flyGone = fly.markDisconnected(socket.id);
      if (flyGone) flyBroadcast(flyGone.room);
    });
  });

  const sweep = setInterval(() => store.sweep(), 60_000);
  sweep.unref?.();

  async function close() {
    clearInterval(sweep);
    for (const timer of graceTimers.values()) clearTimeout(timer);
    graceTimers.clear();
    await new Promise((resolve) => io.close(resolve));
    if (httpServer.listening) {
      await new Promise((resolve) => httpServer.close(resolve));
    }
  }

  return { app, httpServer, io, store, close };
}

const entry = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : "";
if (import.meta.url === entry) {
  const { httpServer } = createServerApp();
  const port = Number(process.env.PORT) || 4721;
  httpServer.listen(port, "0.0.0.0", () => {
    console.log(`OB-PARTY GAME http://0.0.0.0:${port}`);
  });
  const shutdown = () => {
    httpServer.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}
