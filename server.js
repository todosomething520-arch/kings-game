import crypto from "node:crypto";
import express from "express";
import fs from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Server } from "socket.io";
import QRCode from "qrcode";
import { createStore, GameError, normalizeCode } from "./lib/game.js";
import { createAuth } from "./lib/auth.js";
import { createUserStore, USER_STORE_MESSAGE } from "./lib/user-store.js";
import { appBaseUrl, createOAuth } from "./lib/oauth.js";
import { createTodStore, TodError } from "./lib/tod.js";
import { createFlyStore, FlyError } from "./lib/flychess.js";
import { adminConfig, isAdminAccount } from "./lib/admin.js";
import { applySection, factoryDefaults, sanitizeOfficial } from "./lib/official-content.js";
import { createOfficialStore } from "./lib/official-store.js";
import { VISIBILITY_GROUPS, VISIBILITY_IDS, cleanHidden, flyVisibilityKeys, MESSAGE as PREPARING, preparingPage } from "./lib/visibility.js";
import { authorHash, authorKeyOf, cleanShareText, createShareStore, LIMITS, newId, validatePostInput } from "./lib/share.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CODE_PATTERN = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$/;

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
  app.use(async (req, res, next) => {
    if (!auth.remote || !req.headers.cookie || req.path === "/api/logout" || req.path === "/health" || req.path.startsWith("/socket.io/")) return next();
    if (/^\/(js|css|img|images|assets|fonts|icons|sounds|audio|media)\//.test(req.path)) return next();
    let state;
    try {
      state = await auth.preload(req.headers.cookie);
    } catch {
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("Retry-After", "10");
      if (req.path.startsWith("/api/")) {
        res.status(503).json({ ok: false, error: USER_STORE_MESSAGE });
      } else {
        res.status(503).type("html").send('<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>請稍後再試</title><body style="font-family:sans-serif;padding:24px"><h1>請稍後再試</h1><p>' + USER_STORE_MESSAGE + '</p><p><a href="">重新載入</a></p></body></html>');
      }
      return;
    }
    auth.runWithUser(state, next);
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
      if (source === "stale" || source === "default") return { hidden: [], available: official.configured ? false : true };
      return { hidden: cleanHidden(content?.hidden), available: true };
    } catch {
      return { hidden: [], available: false };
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

  app.get("/api/visibility", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const state = await visibilityState();
    res.json({ ok: true, hidden: state.hidden, admin: Boolean(adminAccount(req)) });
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
        return { id: i.id, name };
      }),
    }));
    res.setHeader("Cache-Control", "no-store");
    res.json({ ok: true, ...state, groups, storeReady: official.configured });
  });
  app.put("/api/admin/visibility", refuseCrossSite, requireAdmin, async (req, res) => {
    const { id, hidden } = req.body || {};
    if (!VISIBILITY_IDS.has(id) || typeof hidden !== "boolean") {
      res.status(400).json({ ok: false, error: "沒有這個遊戲或開關設定" });
      return;
    }
    try {
      const result = await serializeOfficial(async () => {
        const loaded = await official.load({ fresh: true });
        if (loaded.source === "stale" || (official.configured && loaded.source === "default")) throw new Error("目前讀不到官方儲存空間，請稍後再試");
        const next = sanitizeOfficial(loaded.content);
        const set = new Set(next.hidden || []);
        if (hidden) set.add(id); else set.delete(id);
        next.hidden = [...set];
        next.updatedAt = new Date().toISOString();
        return official.save(next);
      });
      res.json({ ok: true, hidden: cleanHidden(result.hidden) });
    } catch (err) {
      res.status(503).json({ ok: false, error: err.message || "沒能儲存" });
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

  app.get("/admin", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (!adminAccount(req)) {
      res.status(403).type("html").send("<!doctype html><html lang=\"zh-Hant\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>管理後台</title><body style=\"font-family:sans-serif;padding:24px\"><h1>沒有權限</h1><p>只有官方管理帳號可以進入管理後台。</p><p><a href=\"/\">回首頁</a></p></body></html>");
      return;
    }
    res.sendFile(path.join(__dirname, "admin", "admin.html"));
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
    const tasks = fs.readFileSync(path.join(__dirname, "lib", "flychess-tasks.js"), "utf8").replace(/^export /gm, "");
    const boards = fs.readFileSync(path.join(__dirname, "lib", "flychess-boards.js"), "utf8").replace(/^export /gm, "");
    const modes = fs.readFileSync(path.join(__dirname, "lib", "flychess-modes.js"), "utf8").replace(/^export /gm, "");
    const source = fs.readFileSync(path.join(__dirname, "lib", "flychess-rules.js"), "utf8")
      .replace(/^import .*$/gm, "")
      .replace(/^export /gm, "");
    res.set("Cache-Control", "no-cache");
    const share = fs.readFileSync(path.join(__dirname, "lib", "flychess-share.js"), "utf8")
      .replace(/^import .*$/gm, "")
      .replace(/^export /gm, "");
    res.type("application/javascript").send(`(() => {\n${tasks}\n${boards}\n${modes}\n${source}\n${share}\nwindow.FlyRules = {\n  FLY_MODES, FLY_TASKS, FLY_BOARDS, FLY_CATEGORIES, FLY_LEVELS, hasPartnerDice, HOT_TIERS, isHotDiceMode, hotTierForCell, hotSpecialIndex, hotOriginalIndex, normalizeSpecialPunishments, applySpecialPunishments, DEFAULT_SPECIAL_PUNISHMENTS, HOT_SPECIAL_CELLS, finishIndex, defaultHotPools, parseHotItems, normalizeHotPools, rollHotDice, HOT_SUGGESTIONS, hotSuggestionsForTier, resetHotDraftTier, eligibleTargets, defaultGender, normalizeGender, normalizePairingRules, canResizePlayers, setPairingRules, setPlayerGenders, addFlyPlayer, removeFlyPlayer, NO_TARGET_HINT, FLY_MAX_PLAYERS, SPIRAL_FINISH, modeById, spiralPath, specialKind, defaultBoard, normalizeBoard,\n  parseBulkTasks, parseBulkDraft, formatBulkTasks, cellEffect, effectLabel, makeCellEffect, parseCellEffect, parseCellLine, encodeShare, decodeShare, migrateBoard, gamePath, pathSpot, pathSpecialIndex, pathRegularNumber, normalizeSpecialList, defaultSpecials, buildFlyPath, pathStep, validateShare, uniqueShareName, SPECIAL_BUILTIN_VERSIONS, normalizeSpecialVersions, specialVersionList, multiVersionList, categoryVersions, withCategoryVersions, isCustomSpecialVersionId, customVersionCategory, renameSpecialVersion, removeSpecialVersion, addSpecialVersion, setSpecialVersions, cleanVersionName, defaultDiceToggle, normalizeDiceToggles, diceToggleFor, flyWizardSteps, diceActive, diceTierForCell, createFlyGame, rollSpiral, resolveSpiral, finishCelebration, rollClassic, moveClassic, skipClassic,
  renamePlayers, partnerPool, rollPartner, cleanFlyName,\n  classicTrack, classicCoord, classicHome, publicFlyGame\n};\n})();\n`);
  });

  const publicDir = path.join(__dirname, "public");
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
      res.status(403).type("html").send(preparingPage());
      return;
    }
    const initial = JSON.stringify({ hidden: state.hidden, admin }).replace(/</g, "\\u003c");
    const html = fs.readFileSync(path.join(publicDir, "index.html"), "utf8")
      .replace("</head>", "<script>window.__VISIBILITY__=" + initial + ";<\/script>\n</head>");
    res.type("html").send(html);
  }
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

  io.on("connection", (socket) => {
    socket.use(async (packet, next) => {
      try {
        const [event, payload] = packet;
        if (typeof event !== "string") return next();
        const state = await visibilityState();
        if (!state.hidden.length) return next();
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
        if (event === "game:command" && payload?.intensity) required.push("kings:level:" + payload.intensity);
        if (required.some((key) => hidden.has(key))) {
          const ack = packet[packet.length - 1];
          if (typeof ack === "function") ack({ ok: false, error: PREPARING });
          return;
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
      broadcast(room);
      succeed(ack);
    }

    socket.on("game:start", (_payload = {}, ack) => hostAction("start", undefined, ack));
    socket.on("game:command", (payload = {}, ack) => hostAction("submitCommand", payload, ack));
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
      socket.emit("tod:session", session);
      todBroadcast(bound.room);
      return bound.room;
    }

    socket.on("tod:create", (payload = {}, ack) => {
      const created = todGuard(ack, () => tod.create({ nickname: payload.nickname || socket.data.user.nickname }));
      if (!created) return;
      const room = todGuard(ack, () => todAccept(created.session));
      if (!room) return;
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
      todBroadcast(room);
      if (typeof ack === "function") ack({ ok: true });
    }

    socket.on("tod:settings", (payload = {}, ack) => todAction("setSettings", payload, ack));
    socket.on("tod:deck", (payload = {}, ack) => todAction("setCustomDeck", payload, ack));
    socket.on("tod:versions", (payload = {}, ack) => todAction("setDeckVersions", payload, ack));
    socket.on("tod:start", (_payload = {}, ack) => todAction("start", undefined, ack));
    socket.on("tod:choose", (payload = {}, ack) => todAction("choose", payload.kind, ack));
    socket.on("tod:redraw", (_payload = {}, ack) => todAction("redraw", undefined, ack));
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
      flyBroadcast(room);
      if (typeof ack === "function") ack({ ok: true });
    }

    socket.on("fly:mode", (payload = {}, ack) => flyAction("setMode", payload.mode, ack));
    socket.on("fly:tasks", (payload = {}, ack) => flyAction("setTasks", payload.tasks, ack));
    socket.on("fly:start", (_payload = {}, ack) => flyAction("start", undefined, ack));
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
