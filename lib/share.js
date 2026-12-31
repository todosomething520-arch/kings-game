import crypto from "node:crypto";
import { decodeShare } from "./flychess-share.js";
import { validateDeckShare } from "./deck-versions.js";

export const SHARE_GAMES = ["flychess", "bald", "kings", "truth", "play"];
export const SHARE_KINDS = ["text", "fly", "bald", "kings", "truth"];
export const LIMITS = { title: 40, description: 1000, comment: 300, cards: 200, card: 120 };

export function cleanShareText(value, max, { multiline = false } = {}) {
  let text = String(value ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").replace(/[<>]/g, "");
  text = multiline ? text.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim() : text.replace(/\s+/g, " ").trim();
  return [...text].slice(0, max).join("");
}

// Stable author identity: login provider + subject survives disk wipes; password accounts fall back to username.
export function authorKeyOf(account) {
  if (!account) return "";
  const identity = (account.identities || [])[0];
  if (identity) return (identity.provider + ":" + identity.subject).toLowerCase();
  return "local:" + String(account.username || account.id).toLowerCase();
}

export function authorHash(key) {
  return crypto.createHash("sha256").update(String(key)).digest("hex").slice(0, 16);
}

export async function validatePostInput(body) {
  let game = SHARE_GAMES.includes(body?.game) ? body.game : null;
  if (!game) throw new Error("請選擇分類");
  const kind = SHARE_KINDS.includes(body?.kind) ? body.kind : "text";
  const title = cleanShareText(body?.title, LIMITS.title);
  if (!title) throw new Error("請輸入標題");
  const description = cleanShareText(body?.description, LIMITS.description, { multiline: true });
  let payload = "";
  if (kind === "text") {
    if (!description) throw new Error("請輸入內容");
  } else if (kind === "fly") {
    const code = String(body?.payload ?? "").trim();
    const data = await decodeShare(code);
    payload = JSON.stringify({ v: 2, cat: data.cat, name: data.name, board: data.board, dice: data.dice, pools: data.pools, specials: data.specials });
  } else if (kind === "bald") {
    const raw = body?.payload && typeof body.payload === "object" ? body.payload : {};
    const name = cleanShareText(raw.name, 12) || title.slice(0, 12);
    const cards = (Array.isArray(raw.cards) ? raw.cards : []).map((c) => cleanShareText(c, LIMITS.card)).filter(Boolean).slice(0, LIMITS.cards);
    if (!cards.length) throw new Error("這個版本沒有處罰卡片");
    payload = JSON.stringify({ v: 1, game: "bald", name, cards });
  } else if (kind === "kings" || kind === "truth") {
    const raw = body?.payload && typeof body.payload === "object" ? body.payload : {};
    const clean = validateDeckShare({ ...raw, v: 1, game: kind, name: cleanShareText(raw.name, 12) || title.slice(0, 12) });
    payload = JSON.stringify(clean);
    game = kind;
  }
  if (payload.length > 200000) throw new Error("分享內容太大了");
  return { game, kind, title, description, payload };
}

export function newId(prefix) {
  return prefix + crypto.randomBytes(8).toString("hex");
}

// Store client: remote Worker, or in-memory for local tests.
export function createShareStore({ baseUrl, secret, fetchImpl = fetch, memory = false } = {}) {
  if (memory || !baseUrl) return createMemoryShareStore();
  async function call(path, { method = "GET", body } = {}) {
    const res = await fetchImpl(baseUrl.replace(/\/$/, "") + path, {
      method,
      headers: { authorization: "Bearer " + secret, ...(body ? { "content-type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(10000),
    });
    const data = await res.json().catch(() => ({ ok: false, error: "儲存空間回應錯誤" }));
    return { status: res.status, data };
  }
  return {
    list: (q) => call("/share/posts?" + new URLSearchParams(q)),
    create: (post) => call("/share/posts", { method: "POST", body: post }),
    get: (id, viewer) => call("/share/posts/" + encodeURIComponent(id) + (viewer ? "?viewer=" + encodeURIComponent(viewer) : "")),
    deletePost: (id, who) => call("/share/posts/" + encodeURIComponent(id) + "/delete", { method: "POST", body: who }),
    comment: (id, c) => call("/share/posts/" + encodeURIComponent(id) + "/comments", { method: "POST", body: c }),
    deleteComment: (id, who) => call("/share/comments/" + encodeURIComponent(id) + "/delete", { method: "POST", body: who }),
    like: (id, who) => call("/share/posts/" + encodeURIComponent(id) + "/like", { method: "POST", body: who }),
    apply: (id) => call("/share/posts/" + encodeURIComponent(id) + "/apply", { method: "POST", body: {} }),
    recent: (author, since) => call("/share/recent?" + new URLSearchParams({ author, since })),
  };
}

export function createMemoryShareStore() {
  const posts = new Map();
  const comments = new Map();
  const likes = new Set();
  const ok = (data) => ({ status: 200, data: { ok: true, ...data } });
  const fail = (status, error) => ({ status, data: { ok: false, error } });
  const pub = (p, withPayload) => {
    const { payload, deleted_at, ...rest } = p;
    return withPayload ? { ...rest, payload } : rest;
  };
  const recount = (id) => {
    const p = posts.get(id);
    if (!p) return;
    p.comment_count = [...comments.values()].filter((c) => c.post_id === id && !c.deleted_at).length;
    p.like_count = [...likes].filter((k) => k.startsWith(id + "|")).length;
  };
  return {
    async list(q) {
      const game = q.game || "";
      let list = [...posts.values()].filter((p) => !p.deleted_at && (!game || p.game === game));
      if (q.sort === "popular") list.sort((a, b) => (b.like_count * 2 + b.apply_count * 3 + b.comment_count) - (a.like_count * 2 + a.apply_count * 3 + a.comment_count) || b.created_at.localeCompare(a.created_at));
      else list.sort((a, b) => b.created_at.localeCompare(a.created_at));
      const offset = Number(q.offset) || 0;
      const limit = Number(q.limit) || 20;
      return ok({ posts: list.slice(offset, offset + limit).map((p) => pub(p)), more: list.length > offset + limit });
    },
    async create(p) { posts.set(p.id, { ...p, description: p.description || "", apply_count: 0, like_count: 0, comment_count: 0, deleted_at: null }); return ok({ id: p.id }); },
    async get(id, viewer) {
      const p = posts.get(id);
      if (!p || p.deleted_at) return fail(404, "找不到這篇分享");
      const list = [...comments.values()].filter((c) => c.post_id === id && !c.deleted_at).map(({ deleted_at, post_id, ...c }) => ({ ...c, post_id }));
      return ok({ post: pub(p, true), comments: list, liked: viewer ? likes.has(id + "|" + viewer) : false });
    },
    async deletePost(id, who) {
      const p = posts.get(id);
      if (!p || p.deleted_at) return fail(404, "找不到這篇分享");
      if (!who.admin && p.author_key !== who.author_key) return fail(403, "只能刪除自己的分享");
      p.deleted_at = new Date().toISOString();
      return ok({});
    },
    async comment(id, c) {
      const p = posts.get(id);
      if (!p || p.deleted_at) return fail(404, "找不到這篇分享");
      comments.set(c.id, { ...c, post_id: id, deleted_at: null });
      recount(id);
      return ok({ id: c.id });
    },
    async deleteComment(id, who) {
      const c = comments.get(id);
      if (!c || c.deleted_at) return fail(404, "找不到這則留言");
      if (!who.admin && c.author_key !== who.author_key) return fail(403, "只能刪除自己的留言");
      c.deleted_at = new Date().toISOString();
      recount(c.post_id);
      return ok({});
    },
    async like(id, who) {
      const p = posts.get(id);
      if (!p || p.deleted_at) return fail(404, "找不到這篇分享");
      const k = id + "|" + who.author_key;
      const had = likes.has(k);
      if (had) likes.delete(k); else likes.add(k);
      recount(id);
      return ok({ liked: !had, like_count: p.like_count });
    },
    async apply(id) {
      const p = posts.get(id);
      if (p && !p.deleted_at && p.kind !== "text") p.apply_count += 1;
      return ok({ apply_count: p ? p.apply_count : 0 });
    },
    async recent(author, since) {
      return ok({
        posts: [...posts.values()].filter((p) => p.author_key === author && p.created_at > since).length,
        comments: [...comments.values()].filter((c) => c.author_key === author && c.created_at > since).length,
      });
    },
  };
}
