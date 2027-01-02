
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import express from "express";
import { ICON_LINKS } from "./seo.js";

export const REVIEW_GAMES = { site: "全站", kings: "國王遊戲", truth: "真心話大冒險", flychess: "飛行棋", balddice: "光頭骰子" };
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const WINDOW = 10 * 60000;

function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|amp|quot|apos|colon|period|sol);?/gi, (all, code) => {
    const c = code.toLowerCase();
    if (c[0] === "#") {
      const n = c[1] === "x" ? parseInt(c.slice(2), 16) : parseInt(c.slice(1), 10);
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
    }
    return { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'", colon: ":", period: ".", sol: "/" }[c] || all;
  });
}

export function cleanReviewText(value, multiline = true) {
  let s = String(value ?? "");
  for (let i = 0; i < 3; i++) {
    const next = decodeEntities(s);
    if (next === s) break;
    s = next;
  }
  s = s.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<[^>]*>/g, "")
    .replace(/[<>]/g, "")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "");
  s = s.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/(?:https?|ftp|hxxps?|javascript|data)\s*:\s*[^\s\u3000，。！？、）)]*/gi, "")
    .replace(/\bwww\.[^\s\u3000，。！？、）)]+/gi, "")
    .replace(/(?:[a-z0-9](?:[a-z0-9-]{0,62})\.)+(?:com|net|org|tw|io|co|me|gg|ly|app|dev|info|xyz|link|site|online|store|shop|top|cc|cn|jp|uk|ru|edu|gov)(?:\/[^\s\u3000，。！？、）)]*)?/gi, "");
  s = multiline ? s.replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim() : s.replace(/\s+/g, " ").trim();
  return s;
}

function imageInfo(value, max) {
  if (typeof value !== "string") return { error: "截圖格式不正確" };
  const m = /^data:(image\/(?:jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!m || m[2].length % 4) return { error: "截圖只接受 JPEG 或 WebP" };
  const buf = Buffer.from(m[2], "base64");
  if (buf.length > max) return { error: "截圖太大，請重新選擇圖片", status: 413 };
  if (m[1] === "image/jpeg") {
    if (buf.length < 4 || buf[0] !== 255 || buf[1] !== 216 || buf[2] !== 255) return { error: "截圖格式不正確" };
  } else if (buf.length < 12 || buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WEBP") {
    return { error: "截圖格式不正確" };
  }
  return { ok: true };
}

export function validateReview(b) {
  if (!b || typeof b !== "object" || Array.isArray(b)) return { error: "內容不正確" };
  if (typeof b.game !== "string" || !Object.hasOwn(REVIEW_GAMES, b.game)) return { error: "請選擇遊戲" };
  const stars = b.stars;
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) return { error: "請選擇 1 到 5 顆星" };
  const fields = {};
  for (const [key, label, max, required] of [
    ["text", "心得", 500, true], ["improvement", "哪裡需要改進", 500, false], ["nickname", "暱稱", 20, true],
  ]) {
    const raw = b[key] ?? "";
    if (typeof raw !== "string") return { error: label + "格式不正確" };
    if ([...raw].length > max) return { error: label + "最多 " + max + " 個字" };
    fields[key] = cleanReviewText(raw, key !== "nickname");
    if (required && !fields[key]) return { error: "請填寫" + label };
  }
  if (b.image != null && b.image !== "") {
    const full = imageInfo(b.image, 300000);
    if (full.error) return full;
    const thumb = imageInfo(b.thumb || b.image, 300000);
    if (thumb.error) return thumb;
    return { value: { game: b.game, stars, ...fields, image: b.image, thumb: b.thumb || b.image } };
  }
  return { value: { game: b.game, stars, ...fields } };
}

function publicView(r) {
  if (!r) return null;
  return { id: r.id, game: r.game, stars: r.stars, nickname: r.nickname, text: r.text, hasImage: Boolean(r.hasImage), createdAt: r.createdAt };
}
function adminView(r) {
  return { ...publicView(r), improvement: r.improvement || "", device: r.device || "", page: r.page || "", hidden: Boolean(r.hidden), imageStorage: r.imageStorage || "" };
}

function localStore(dir, now) {
  const file = path.join(dir, "player-reviews.json");
  let state;
  try { state = JSON.parse(fs.readFileSync(file, "utf8")); } catch { state = { reviews: [], rates: [] }; }
  const save = () => {
    fs.mkdirSync(dir, { recursive: true });
    const tmp = file + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(state));
    fs.renameSync(tmp, file);
  };
  return {
    async call(b) {
      const t = now();
      if (b.op === "create") {
        const r = b.review;
        state.rates = state.rates.filter((x) => x.at > t - WINDOW);
        if (r.rateKeys.some((k) => state.rates.filter((x) => x.key === k).length >= 3) || state.rates.filter((x) => x.key === "global").length >= 100) {
          return { ok: false, status: 429, error: "送出次數太多，請 10 分鐘後再試" };
        }
        const { rateKeys, ...rest } = r;
        const row = { ...rest, hasImage: Boolean(r.image), imageStorage: r.image ? "local" : "", createdAt: t, hidden: false };
        state.reviews.unshift(row);
        for (const k of [...new Set([...rateKeys, "global"])]) state.rates.push({ key: k, at: t });
        save();
        return { ok: true, review: publicView(row) };
      }
      if (b.op === "list") {
        const admin = b.admin === true;
        let list = state.reviews.filter((r) => admin || !r.hidden);
        if (admin && b.status === "hidden") list = list.filter((r) => r.hidden);
        if (admin && b.status === "visible") list = list.filter((r) => !r.hidden);
        if (b.game) list = list.filter((r) => r.game === b.game);
        if (admin && b.stars) list = list.filter((r) => r.stars === Number(b.stars));
        if (admin && b.suggestions) list = list.filter((r) => r.improvement);
        list = [...list].sort((a, c) => c.createdAt - a.createdAt);
        const summary = Object.keys(REVIEW_GAMES).map((game) => {
          const rows = state.reviews.filter((r) => !r.hidden && r.game === game);
          return { game, count: rows.length, average: rows.length ? rows.reduce((n, r) => n + r.stars, 0) / rows.length : 0 };
        }).filter((r) => r.count);
        const offset = Math.max(0, Number(b.offset) || 0), limit = Math.min(100, Math.max(1, Number(b.limit) || 20));
        return { ok: true, reviews: list.slice(offset, offset + limit).map(admin ? adminView : publicView), more: list.length > offset + limit, total: list.length, summary };
      }
      const row = state.reviews.find((r) => r.id === b.id);
      if (!row) return { ok: false, status: 404, error: "找不到這篇心得" };
      if (b.op === "image") {
        if (!row.image || (row.hidden && !b.admin)) return { ok: false, status: 404, error: "找不到截圖" };
        const m = /^data:([^;]+);base64,(.+)$/.exec(b.variant === "thumb" ? (row.thumb || row.image) : row.image);
        return { ok: true, type: m[1], base64: m[2] };
      }
      if (b.op === "hide") { row.hidden = Boolean(b.hidden); save(); return { ok: true }; }
      if (b.op === "delete") { state.reviews = state.reviews.filter((r) => r.id !== b.id); save(); return { ok: true }; }
      return { ok: false, status: 400, error: "bad operation" };
    },
  };
}

export function createReviewStore({ env = {}, fetchImpl = fetch, dataDir, now = Date.now } = {}) {
  if (env.OFFICIAL_STORE_URL && env.OFFICIAL_STORE_MEMORY !== "1") {
    const url = String(env.OFFICIAL_STORE_URL).replace(/\/content\/?$/, "").replace(/\/+$/, "") + "/reviews";
    return {
      async call(body) {
        const res = await fetchImpl(url, {
          method: "POST",
          headers: { "content-type": "application/json", authorization: "Bearer " + env.OFFICIAL_STORE_SECRET },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(15000),
        });
        const data = await res.json().catch(() => null);
        if (!data) throw new Error("review store unavailable");
        if (!res.ok && res.status >= 500 && res.status !== 507) throw new Error("review store unavailable");
        return { ...data, status: res.status };
      },
    };
  }
  return null;
}

export function deviceName(ua) {
  ua = String(ua || "");
  const os = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS X|Macintosh/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "未知裝置";
  const browser = /Line\//i.test(ua) ? "LINE" : /FBAN|FBAV/.test(ua) ? "Facebook" : /Instagram/.test(ua) ? "Instagram" : /EdgA?\/|EdgiOS\//.test(ua) ? "Edge" : /SamsungBrowser/.test(ua) ? "Samsung Internet" : /Firefox|FxiOS/.test(ua) ? "Firefox" : /Chrome|CriOS/.test(ua) ? "Chrome" : /Safari/.test(ua) ? "Safari" : "未知瀏覽器";
  return os + " · " + browser;
}

function csvCell(v) {
  let s = String(v ?? "");
  if (/^[\s]*[=+\-@]/.test(s) || /^[\t\r\n]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}
const taipei = (ms) => new Date(Number(ms) + 8 * 3600000).toISOString().slice(0, 19).replace("T", " ");

export function mountReviews(app, { env, fetchImpl, dataDir, auth, adminAccount, requireAdmin, refuseCrossSite, secret, now = Date.now, store: customStore }) {
  let store = customStore || createReviewStore({ env, fetchImpl });
  const getStore = () => store || (store = localStore(dataDir, now));
  const hash = (v) => crypto.createHmac("sha256", String(secret || env.OFFICIAL_STORE_SECRET || "ob-party-reviews")).update(String(v)).digest("hex");
  const attempts = new Map();

  const fail = (res, d) => {
    const status = [400, 403, 404, 413, 429, 507].includes(Number(d && d.status)) ? Number(d.status) : 503;
    if (status === 429) res.setHeader("Retry-After", "600");
    res.status(status).json({ ok: false, error: status === 503 ? "玩家心得暫時無法使用，請稍後再試" : (d.error || "內容不正確") });
  };
  const wrap = (fn) => async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try { await fn(req, res); } catch { fail(res, null); }
  };
  const filters = (q, admin) => {
    const f = {
      offset: Math.max(0, Math.min(1000000, Math.floor(Number(q.offset) || 0))),
      limit: Math.max(1, Math.min(100, Math.floor(Number(q.limit) || 20))),
    };
    if (typeof q.game === "string" && Object.hasOwn(REVIEW_GAMES, q.game)) f.game = q.game;
    if (admin) {
      f.admin = true;
      if (q.status === "hidden" || q.status === "visible") f.status = q.status;
      if (/^[1-5]$/.test(String(q.stars || ""))) f.stars = Number(q.stars);
      if (q.suggestions === "1") f.suggestions = true;
    }
    return f;
  };
  const sameOrigin = (req, res, next) => {
    const origin = req.get("origin");
    if (origin) {
      let host = "";
      try { host = new URL(origin).host; } catch {}
      if (host !== req.get("host")) { res.status(403).json({ ok: false, error: "這個請求不是從本站送出的" }); return; }
    }
    next();
  };
  const attemptsGuard = (req, res, next) => {
    const t = now(), key = hash("attempt:" + req.ip);
    if (attempts.size > 10000) {
      for (const [k, v] of attempts) if (t - v.at >= WINDOW) attempts.delete(k);
      if (attempts.size > 10000 && !attempts.has(key)) { fail(res, { status: 429, error: "送出次數太多，請稍後再試" }); return; }
    }
    let a = attempts.get(key);
    if (!a || t - a.at >= WINDOW) { a = { at: t, n: 0 }; attempts.set(key, a); }
    a.n++;
    if (a.n > 20) { fail(res, { status: 429, error: "送出次數太多，請 10 分鐘後再試" }); return; }
    next();
  };

  app.get("/reviews", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Robots-Tag", "noindex, follow");
    const build = typeof app.locals.reviewBuild === "string" ? app.locals.reviewBuild : String(app.locals.reviewBuild?.() || "");
    const v = build ? "?build=" + encodeURIComponent(build) : "";
    res.type("html").send('<!doctype html><html lang="zh-Hant-TW"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
      + '<meta name="robots" content="noindex, follow"><meta name="description" content="OB-PARTY GAME 玩家心得，分享你的使用體驗。">'
      + '<title>玩家心得｜OB-PARTY GAME</title>' + ICON_LINKS
      + '<link rel="stylesheet" href="/css/reviews.css' + v + '"></head><body class="reviews-page">'
      + '<header class="rv-top"><a href="/">← OB-PARTY GAME</a></header>'
      + '<main class="rv-main" id="reviews-board"><h1>玩家心得</h1><p>載入中…</p></main>'
      + '<noscript><p>請開啟 JavaScript 以查看和分享玩家心得。</p></noscript>'
      + '<script src="/js/reviews.js' + v + '" defer><\/script></body></html>');
  });

  app.get("/api/reviews", wrap(async (req, res) => {
    const d = await getStore().call({ op: "list", ...filters(req.query, false) });
    if (!d.ok) return fail(res, d);
    res.json({ ok: true, reviews: d.reviews.map(publicView), more: Boolean(d.more), total: d.total, summary: (d.summary || []).map((s) => ({ game: s.game, count: s.count, average: s.average })) });
  }));

  app.post("/api/reviews", refuseCrossSite, sameOrigin, attemptsGuard, wrap(async (req, res) => {
    if (!req.is("application/json")) { res.status(415).json({ ok: false, error: "內容格式不正確" }); return; }
    const b = req.body || {};
    if (b.website) { res.status(400).json({ ok: false, error: "無法送出，請重新整理後再試" }); return; }
    const checked = validateReview(b);
    if (checked.error) { res.status(checked.status || 400).json({ ok: false, error: checked.error }); return; }
    const cookies = String(req.headers.cookie || "");
    let visitor = /(?:^|;\s*)ob_review_visitor=([a-f0-9]{32})(?:;|$)/.exec(cookies)?.[1];
    if (!visitor) {
      visitor = crypto.randomBytes(16).toString("hex");
      res.append("Set-Cookie", "ob_review_visitor=" + visitor + "; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax" + (req.secure ? "; Secure" : ""));
    }
    const user = auth.userFromCookie(req.headers.cookie);
    const rateKeys = ["ip:" + hash(req.ip || "unknown"), "visitor:" + hash(visitor)];
    if (user) rateKeys.push("user:" + hash("user:" + user.id));
    let page = "/";
    if (typeof b.page === "string" && /^\/[a-zA-Z0-9/_-]{0,100}$/.test(b.page)) page = b.page;
    const ua = String(req.get("user-agent") || "").replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 380);
    const screen = typeof b.screen === "string" && /^\d{1,5}x\d{1,5}$/.test(b.screen) ? b.screen : "";
    const device = deviceName(ua) + (screen ? " · " + screen : "") + (ua ? " | " + ua : "");
    const d = await getStore().call({ op: "create", review: { id: crypto.randomBytes(16).toString("hex"), ...checked.value, page, device, rateKeys } });
    if (!d.ok) return fail(res, d);
    res.status(201).json({ ok: true, review: publicView(d.review) });
  }));

  app.get("/api/reviews/:id/image", wrap(async (req, res) => {
    if (!/^[a-f0-9]{32}$/.test(req.params.id)) { res.sendStatus(404); return; }
    const admin = req.query.admin === "1" && Boolean(adminAccount(req));
    const d = await getStore().call({ op: "image", id: req.params.id, variant: req.query.size === "thumb" ? "thumb" : "full", admin });
    if (!d.ok) return fail(res, d);
    if (!["image/jpeg", "image/webp"].includes(d.type)) { res.sendStatus(404); return; }
    res.setHeader("Content-Type", d.type);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
    res.send(Buffer.from(d.base64, "base64"));
  }));

  app.get("/api/admin/reviews", requireAdmin, wrap(async (req, res) => {
    const d = await getStore().call({ op: "list", ...filters(req.query, true) });
    if (!d.ok) return fail(res, d);
    res.json({ ok: true, reviews: d.reviews.map(adminView), more: Boolean(d.more), total: d.total, summary: d.summary || [] });
  }));

  app.get("/api/admin/reviews.csv", requireAdmin, wrap(async (req, res) => {
    const f = filters(req.query, true);
    const rows = [["時間（台灣）", "遊戲", "星等", "暱稱", "心得", "哪裡需要改進", "裝置與瀏覽器", "頁面", "狀態", "有截圖"]];
    let offset = 0;
    for (;;) {
      const d = await getStore().call({ op: "list", ...f, offset, limit: 100 });
      if (!d.ok) return fail(res, d);
      for (const r of d.reviews) rows.push([taipei(r.createdAt), REVIEW_GAMES[r.game] || r.game, r.stars, r.nickname, r.text, r.improvement, r.device, r.page, r.hidden ? "已隱藏" : "公開", r.hasImage ? "是" : "否"]);
      if (!d.more || !d.reviews.length) break;
      offset += d.reviews.length;
    }
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", "attachment; filename=\"player-reviews-" + taipei(now()).slice(0, 10) + ".csv\"");
    res.send("\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n"));
  }));

  app.post("/api/admin/reviews/:id/:action", refuseCrossSite, sameOrigin, requireAdmin, wrap(async (req, res) => {
    const { id, action } = req.params;
    if (!/^[a-f0-9]{32}$/.test(id) || !["hide", "show", "delete"].includes(action)) { res.status(404).json({ ok: false, error: "找不到這篇心得" }); return; }
    const d = await getStore().call(action === "delete" ? { op: "delete", id } : { op: "hide", id, hidden: action === "hide" });
    if (!d.ok) return fail(res, d);
    res.json({ ok: true });
  }));
}
