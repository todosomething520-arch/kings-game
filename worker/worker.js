// Durable store for OB-PARTY GAME: official content + community share area (D1 ob-party-official).
// Every /share route requires the shared secret held only by the Render server, which does
// login checks, validation and rate limiting before calling here.
const MAX_BYTES = 900000;

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
}

async function authorized(request, env) {
  const header = request.headers.get("authorization") || "";
  const given = header.startsWith("Bearer ") ? header.slice(7) : "";
  const secret = env.STORE_SECRET || "";
  if (!secret || !given) return false;
  const enc = new TextEncoder();
  const a = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(given)));
  const b = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(secret)));
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

const POST_COLS = "id, author_key, author_name, game, kind, title, description, apply_count, like_count, comment_count, created_at";

async function share(request, env, url) {
  if (!(await authorized(request, env))) return json({ ok: false, error: "forbidden" }, 403);
  const db = env.DB;
  const parts = url.pathname.split("/").filter(Boolean); // ["share", ...]
  const m = request.method;
  const body = m === "POST" ? await request.json().catch(() => ({})) : {};

  if (parts[1] === "posts" && parts.length === 2 && m === "GET") {
    const game = url.searchParams.get("game") || "";
    const sort = url.searchParams.get("sort") === "popular" ? "popular" : "latest";
    const limit = Math.min(50, Math.max(1, Number(url.searchParams.get("limit")) || 20));
    const offset = Math.max(0, Number(url.searchParams.get("offset")) || 0);
    const order = sort === "popular" ? "(like_count * 2 + apply_count * 3 + comment_count) DESC, created_at DESC" : "created_at DESC";
    const where = game ? "deleted_at IS NULL AND game = ?" : "deleted_at IS NULL";
    const stmt = db.prepare("SELECT " + POST_COLS + " FROM share_posts WHERE " + where + " ORDER BY " + order + " LIMIT ? OFFSET ?");
    const rows = await (game ? stmt.bind(game, limit + 1, offset) : stmt.bind(limit + 1, offset)).all();
    const list = rows.results || [];
    return json({ ok: true, posts: list.slice(0, limit), more: list.length > limit });
  }

  if (parts[1] === "posts" && parts.length === 2 && m === "POST") {
    const p = body;
    await db.prepare("INSERT INTO share_posts (id, author_key, author_name, game, kind, title, description, payload, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(p.id, p.author_key, p.author_name, p.game, p.kind, p.title, p.description || "", p.payload || "", p.created_at).run();
    return json({ ok: true, id: p.id });
  }

  if (parts[1] === "recent" && m === "GET") {
    const key = url.searchParams.get("author") || "";
    const since = url.searchParams.get("since") || "";
    const a = await db.prepare("SELECT COUNT(*) AS n FROM share_posts WHERE author_key = ? AND created_at > ?").bind(key, since).first();
    const b = await db.prepare("SELECT COUNT(*) AS n FROM share_comments WHERE author_key = ? AND created_at > ?").bind(key, since).first();
    return json({ ok: true, posts: (a && a.n) || 0, comments: (b && b.n) || 0 });
  }

  if (parts[1] === "posts" && parts.length === 3 && m === "GET") {
    const viewer = url.searchParams.get("viewer") || "";
    const post = await db.prepare("SELECT " + POST_COLS + ", payload FROM share_posts WHERE id = ? AND deleted_at IS NULL").bind(parts[2]).first();
    if (!post) return json({ ok: false, error: "找不到這篇分享" }, 404);
    const comments = await db.prepare("SELECT id, author_key, author_name, body, created_at FROM share_comments WHERE post_id = ? AND deleted_at IS NULL ORDER BY created_at ASC LIMIT 500").bind(parts[2]).all();
    let liked = false;
    if (viewer) liked = Boolean(await db.prepare("SELECT 1 AS x FROM share_likes WHERE post_id = ? AND author_key = ?").bind(parts[2], viewer).first());
    return json({ ok: true, post, comments: comments.results || [], liked });
  }

  if (parts[1] === "posts" && parts.length === 4 && parts[3] === "delete" && m === "POST") {
    const post = await db.prepare("SELECT author_key FROM share_posts WHERE id = ? AND deleted_at IS NULL").bind(parts[2]).first();
    if (!post) return json({ ok: false, error: "找不到這篇分享" }, 404);
    if (!body.admin && post.author_key !== body.author_key) return json({ ok: false, error: "只能刪除自己的分享" }, 403);
    const now = new Date().toISOString();
    await db.prepare("UPDATE share_posts SET deleted_at = ? WHERE id = ?").bind(now, parts[2]).run();
    await db.prepare("UPDATE share_comments SET deleted_at = ? WHERE post_id = ? AND deleted_at IS NULL").bind(now, parts[2]).run();
    return json({ ok: true });
  }

  if (parts[1] === "posts" && parts.length === 4 && parts[3] === "comments" && m === "POST") {
    const post = await db.prepare("SELECT id FROM share_posts WHERE id = ? AND deleted_at IS NULL").bind(parts[2]).first();
    if (!post) return json({ ok: false, error: "找不到這篇分享" }, 404);
    await db.prepare("INSERT INTO share_comments (id, post_id, author_key, author_name, body, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(body.id, parts[2], body.author_key, body.author_name, body.body, body.created_at).run();
    await db.prepare("UPDATE share_posts SET comment_count = (SELECT COUNT(*) FROM share_comments WHERE post_id = ? AND deleted_at IS NULL) WHERE id = ?").bind(parts[2], parts[2]).run();
    return json({ ok: true, id: body.id });
  }

  if (parts[1] === "comments" && parts.length === 4 && parts[3] === "delete" && m === "POST") {
    const c = await db.prepare("SELECT post_id, author_key FROM share_comments WHERE id = ? AND deleted_at IS NULL").bind(parts[2]).first();
    if (!c) return json({ ok: false, error: "找不到這則留言" }, 404);
    if (!body.admin && c.author_key !== body.author_key) return json({ ok: false, error: "只能刪除自己的留言" }, 403);
    await db.prepare("UPDATE share_comments SET deleted_at = ? WHERE id = ?").bind(new Date().toISOString(), parts[2]).run();
    await db.prepare("UPDATE share_posts SET comment_count = (SELECT COUNT(*) FROM share_comments WHERE post_id = ? AND deleted_at IS NULL) WHERE id = ?").bind(c.post_id, c.post_id).run();
    return json({ ok: true });
  }

  if (parts[1] === "posts" && parts.length === 4 && parts[3] === "like" && m === "POST") {
    const post = await db.prepare("SELECT id FROM share_posts WHERE id = ? AND deleted_at IS NULL").bind(parts[2]).first();
    if (!post) return json({ ok: false, error: "找不到這篇分享" }, 404);
    const existing = await db.prepare("SELECT 1 AS x FROM share_likes WHERE post_id = ? AND author_key = ?").bind(parts[2], body.author_key).first();
    if (existing) await db.prepare("DELETE FROM share_likes WHERE post_id = ? AND author_key = ?").bind(parts[2], body.author_key).run();
    else await db.prepare("INSERT OR IGNORE INTO share_likes (post_id, author_key, created_at) VALUES (?, ?, ?)").bind(parts[2], body.author_key, new Date().toISOString()).run();
    await db.prepare("UPDATE share_posts SET like_count = (SELECT COUNT(*) FROM share_likes WHERE post_id = ?) WHERE id = ?").bind(parts[2], parts[2]).run();
    const row = await db.prepare("SELECT like_count FROM share_posts WHERE id = ?").bind(parts[2]).first();
    return json({ ok: true, liked: !existing, like_count: row ? row.like_count : 0 });
  }

  if (parts[1] === "posts" && parts.length === 4 && parts[3] === "apply" && m === "POST") {
    await db.prepare("UPDATE share_posts SET apply_count = apply_count + 1 WHERE id = ? AND deleted_at IS NULL AND kind <> 'text'").bind(parts[2]).run();
    const row = await db.prepare("SELECT apply_count FROM share_posts WHERE id = ?").bind(parts[2]).first();
    return json({ ok: true, apply_count: row ? row.apply_count : 0 });
  }

  return json({ ok: false, error: "not found" }, 404);
}


let usersReady = null;
function ensureUsers(db) {
  if (!usersReady) {
    usersReady = db.batch([
      db.prepare("CREATE TABLE IF NOT EXISTS app_users (id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE, json TEXT NOT NULL, created_at INTEGER NOT NULL)"),
      db.prepare("CREATE TABLE IF NOT EXISTS app_identities (identity TEXT PRIMARY KEY, user_id TEXT NOT NULL)"),
      db.prepare("CREATE INDEX IF NOT EXISTS app_identities_user ON app_identities(user_id)"),
    ]).catch((err) => { usersReady = null; throw err; });
  }
  return usersReady;
}

function userIdentityKey(provider, subject) {
  return JSON.stringify([String(provider).toLowerCase(), String(subject)]);
}

function userIdentities(user) {
  const list = Array.isArray(user.identities) ? [...user.identities] : [];
  if (user.provider && (user.providerId || user.subject)) list.push({ provider: user.provider, subject: String(user.providerId || user.subject) });
  return [...new Set(list.filter((i) => i && i.provider && i.subject != null && String(i.subject) !== "").map((i) => userIdentityKey(i.provider, i.subject)))];
}

async function users(request, env) {
  if (!(await authorized(request, env))) return json({ ok: false, error: "forbidden" }, 403);
  if (request.method !== "POST") return json({ ok: false, error: "method" }, 405);
  const text = await request.text();
  if (text.length > 50000) return json({ ok: false, error: "too large" }, 413);
  let body;
  try { body = JSON.parse(text); } catch { return json({ ok: false, error: "bad json" }, 400); }
  if (!body || typeof body !== "object") return json({ ok: false, error: "bad json" }, 400);
  const db = env.DB;
  await ensureUsers(db);
  const byId = async (id) => {
    const row = await db.prepare("SELECT json FROM app_users WHERE id = ?").bind(String(id || "")).first();
    return row ? JSON.parse(row.json) : null;
  };

  if (body.op === "get") return json({ ok: true, user: await byId(body.id) });
  if (body.op === "username") {
    const row = await db.prepare("SELECT json FROM app_users WHERE username = ?").bind(String(body.username || "")).first();
    return json({ ok: true, user: row ? JSON.parse(row.json) : null });
  }
  if (body.op === "identity") {
    const key = userIdentityKey(body.provider, body.subject);
    const row = await db.prepare("SELECT u.json FROM app_identities i JOIN app_users u ON u.id = i.user_id WHERE i.identity = ?").bind(key).first();
    return json({ ok: true, user: row ? JSON.parse(row.json) : null });
  }
  if (body.op === "create") {
    const u = body.user;
    if (!u || typeof u.id !== "string" || !u.id || typeof u.username !== "string" || !u.username) return json({ ok: false, error: "bad user" }, 400);
    try {
      await db.batch([
        db.prepare("INSERT INTO app_users (id, username, json, created_at) VALUES (?, ?, ?, ?)").bind(u.id, u.username, JSON.stringify(u), Number(u.createdAt) || Date.now()),
        ...userIdentities(u).map((key) => db.prepare("INSERT INTO app_identities (identity, user_id) VALUES (?, ?)").bind(key, u.id)),
      ]);
      return json({ ok: true, user: u });
    } catch (err) {
      if (!/UNIQUE|constraint/i.test(String(err && err.message || err))) throw err;
      for (const key of userIdentities(u)) {
        const row = await db.prepare("SELECT u.json FROM app_identities i JOIN app_users u ON u.id = i.user_id WHERE i.identity = ?").bind(key).first();
        if (row) return json({ ok: false, conflict: "identity", user: JSON.parse(row.json) }, 409);
      }
      return json({ ok: false, conflict: "username" }, 409);
    }
  }
  if (body.op === "patch") {
    const current = await db.prepare("SELECT json FROM app_users WHERE id = ?").bind(String(body.id || "")).first();
    if (!current) return json({ ok: false, error: "not found" }, 404);
    const u = JSON.parse(current.json);
    const p = body.patch || {};
    if (typeof p.nickname === "string") u.nickname = p.nickname;
    if (typeof p.email === "string" && !u.email) u.email = p.email;
    if (Array.isArray(p.identities) && !Array.isArray(u.identities)) u.identities = p.identities;
    // Optimistic concurrency: only replace the record if it has not changed meanwhile.
    const result = await db.prepare("UPDATE app_users SET json = ? WHERE id = ? AND json = ?").bind(JSON.stringify(u), u.id, current.json).run();
    if (!result.meta || !result.meta.changes) return json({ ok: false, conflict: "changed" }, 409);
    return json({ ok: true, user: u });
  }
  if (body.op === "delete") {
    const id = String(body.id || "");
    if (!id) return json({ ok: false, error: "bad id" }, 400);
    await db.batch([
      db.prepare("DELETE FROM app_identities WHERE user_id = ?").bind(id),
      db.prepare("DELETE FROM app_users WHERE id = ?").bind(id),
    ]);
    return json({ ok: true });
  }
  return json({ ok: false, error: "bad operation" }, 400);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/users") {
      try { return await users(request, env); } catch (err) { return json({ ok: false, error: "store error" }, 500); }
    }
    if (url.pathname === "/share" || url.pathname.startsWith("/share/")) {
      try { return await share(request, env, url); } catch (err) { return json({ ok: false, error: "store error" }, 500); }
    }
    if (url.pathname !== "/content") return json({ ok: false, error: "not found" }, 404);
    if (request.method === "GET") {
      const row = await env.DB.prepare("SELECT json FROM official_content WHERE id = ?").bind("official-content-v1").first();
      let content = null;
      try { content = row && row.json ? JSON.parse(row.json) : null; } catch { content = null; }
      return json({ ok: true, content });
    }
    if (request.method === "PUT") {
      if (!(await authorized(request, env))) return json({ ok: false, error: "forbidden" }, 403);
      const text = await request.text();
      if (text.length > MAX_BYTES) return json({ ok: false, error: "too large" }, 413);
      let parsed;
      try { parsed = JSON.parse(text); } catch { return json({ ok: false, error: "bad json" }, 400); }
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return json({ ok: false, error: "bad content" }, 400);
      await env.DB.prepare("INSERT INTO official_content (id, json, updated_at) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET json = excluded.json, updated_at = excluded.updated_at")
        .bind("official-content-v1", JSON.stringify(parsed), new Date().toISOString()).run();
      return json({ ok: true });
    }
    return json({ ok: false, error: "method" }, 405);
  },
};
