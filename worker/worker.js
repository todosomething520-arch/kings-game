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
  if (body.op === "list") {
    const q = String(body.q || "").trim();
    const stmt = q
      ? db.prepare("SELECT json FROM app_users WHERE id = ? OR username LIKE ? ORDER BY created_at DESC LIMIT 50").bind(q, "%" + q + "%")
      : db.prepare("SELECT json FROM app_users ORDER BY created_at DESC LIMIT 50");
    const rows = await stmt.all();
    return json({ ok: true, users: (rows.results || []).map((r) => JSON.parse(r.json)) });
  }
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
    const hasPlaytime = await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'stats_playtime'").first();
    if (hasPlaytime) await db.prepare("DELETE FROM stats_playtime WHERE actor = ?").bind("u:" + id).run();
    await db.batch([
      db.prepare("DELETE FROM app_identities WHERE user_id = ?").bind(id),
      db.prepare("DELETE FROM app_users WHERE id = ?").bind(id),
    ]);
    return json({ ok: true });
  }
  return json({ ok: false, error: "bad operation" }, 400);
}


let supportReady = null;
function ensureSupport(db) {
  if (!supportReady) {
    supportReady = db.batch([
      db.prepare("CREATE TABLE IF NOT EXISTS support_threads (id TEXT PRIMARY KEY, member_key TEXT NOT NULL UNIQUE, nickname TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', last_message_at TEXT NOT NULL, last_preview TEXT NOT NULL DEFAULT '', last_sender TEXT NOT NULL DEFAULT '', unread_admin INTEGER NOT NULL DEFAULT 0, unread_member INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL)"),
      db.prepare("CREATE TABLE IF NOT EXISTS support_messages (id TEXT PRIMARY KEY, thread_id TEXT NOT NULL, sender TEXT NOT NULL, body TEXT NOT NULL, created_at TEXT NOT NULL)"),
      db.prepare("CREATE INDEX IF NOT EXISTS support_messages_thread ON support_messages(thread_id, created_at)"),
      db.prepare("CREATE TABLE IF NOT EXISTS support_push (endpoint TEXT PRIMARY KEY, p256dh TEXT NOT NULL, auth TEXT NOT NULL, created_at TEXT NOT NULL)"),
    ]).catch((err) => { supportReady = null; throw err; });
  }
  return supportReady;
}

async function support(request, env) {
  if (!(await authorized(request, env))) return json({ ok: false, error: "forbidden" }, 403);
  if (request.method !== "POST") return json({ ok: false, error: "method" }, 405);
  const text = await request.text();
  if (text.length > 20000) return json({ ok: false, error: "too large" }, 413);
  let b;
  try { b = JSON.parse(text); } catch { return json({ ok: false, error: "bad json" }, 400); }
  if (!b || typeof b !== "object") return json({ ok: false, error: "bad json" }, 400);
  const db = env.DB;
  await ensureSupport(db);
  const op = b.op;
  const threadByKey = (key) => db.prepare("SELECT * FROM support_threads WHERE member_key = ?").bind(String(key || "")).first();
  const threadById = (id) => db.prepare("SELECT * FROM support_threads WHERE id = ?").bind(String(id || "")).first();
  const messages = async (threadId, since) => {
    const rows = since
      ? await db.prepare("SELECT id, sender, body, created_at FROM support_messages WHERE thread_id = ? AND created_at > ? ORDER BY created_at ASC LIMIT 300").bind(threadId, String(since)).all()
      : await db.prepare("SELECT id, sender, body, created_at FROM (SELECT id, sender, body, created_at FROM support_messages WHERE thread_id = ? ORDER BY created_at DESC LIMIT 200) ORDER BY created_at ASC").bind(threadId).all();
    return rows.results || [];
  };

  if (op === "member_get") {
    const t = await threadByKey(b.member_key);
    if (!t) return json({ ok: true, thread: null, messages: [] });
    const list = await messages(t.id, b.since);
    if (b.mark_read && t.unread_member) await db.prepare("UPDATE support_threads SET unread_member = 0 WHERE id = ?").bind(t.id).run();
    return json({ ok: true, thread: t, messages: list });
  }
  if (op === "member_unread") {
    const t = await threadByKey(b.member_key);
    return json({ ok: true, unread: t ? t.unread_member : 0 });
  }
  if (op === "member_send") {
    const now = String(b.created_at || new Date().toISOString());
    let t = await threadByKey(b.member_key);
    if (!t) {
      await db.prepare("INSERT OR IGNORE INTO support_threads (id, member_key, nickname, status, last_message_at, created_at) VALUES (?, ?, ?, 'open', ?, ?)")
        .bind(String(b.thread_id), String(b.member_key), String(b.nickname || "會員"), now, now).run();
      t = await threadByKey(b.member_key);
    }
    await db.batch([
      db.prepare("INSERT INTO support_messages (id, thread_id, sender, body, created_at) VALUES (?, ?, 'member', ?, ?)").bind(String(b.id), t.id, String(b.body), now),
      db.prepare("UPDATE support_threads SET status = 'open', nickname = ?, last_message_at = ?, last_preview = ?, last_sender = 'member', unread_admin = unread_admin + 1, unread_member = 0 WHERE id = ?")
        .bind(String(b.nickname || t.nickname), now, String(b.body).slice(0, 80), t.id),
    ]);
    return json({ ok: true, thread_id: t.id });
  }
  if (op === "admin_list") {
    const rows = await db.prepare("SELECT * FROM support_threads ORDER BY last_message_at DESC LIMIT 200").all();
    const unread = await db.prepare("SELECT COALESCE(SUM(unread_admin), 0) AS n, COALESCE(SUM(CASE WHEN unread_admin > 0 THEN 1 ELSE 0 END), 0) AS threads FROM support_threads").first();
    return json({ ok: true, threads: rows.results || [], unread: (unread && unread.n) || 0, unread_threads: (unread && unread.threads) || 0 });
  }
  if (op === "admin_get") {
    const t = await threadById(b.thread_id);
    if (!t) return json({ ok: false, error: "找不到這個對話" }, 404);
    const list = await messages(t.id, b.since);
    if (b.mark_read && t.unread_admin) await db.prepare("UPDATE support_threads SET unread_admin = 0 WHERE id = ?").bind(t.id).run();
    return json({ ok: true, thread: t, messages: list });
  }
  if (op === "admin_send") {
    const t = await threadById(b.thread_id);
    if (!t) return json({ ok: false, error: "找不到這個對話" }, 404);
    const now = String(b.created_at || new Date().toISOString());
    await db.batch([
      db.prepare("INSERT INTO support_messages (id, thread_id, sender, body, created_at) VALUES (?, ?, 'admin', ?, ?)").bind(String(b.id), t.id, String(b.body), now),
      db.prepare("UPDATE support_threads SET last_message_at = ?, last_preview = ?, last_sender = 'admin', unread_member = unread_member + 1, unread_admin = 0 WHERE id = ?").bind(now, String(b.body).slice(0, 80), t.id),
    ]);
    return json({ ok: true });
  }
  if (op === "admin_status") {
    const status = b.status === "resolved" ? "resolved" : "open";
    await db.prepare("UPDATE support_threads SET status = ?, unread_admin = CASE WHEN ? = 'resolved' THEN 0 ELSE unread_admin END WHERE id = ?").bind(status, status, String(b.thread_id || "")).run();
    return json({ ok: true, status });
  }
  if (op === "admin_delete") {
    const id = String(b.thread_id || "");
    await db.batch([
      db.prepare("DELETE FROM support_messages WHERE thread_id = ?").bind(id),
      db.prepare("DELETE FROM support_threads WHERE id = ?").bind(id),
    ]);
    return json({ ok: true });
  }
  if (op === "push_save") {
    const s = b.subscription || {};
    if (!s.endpoint || !s.p256dh || !s.auth) return json({ ok: false, error: "bad subscription" }, 400);
    await db.prepare("INSERT INTO support_push (endpoint, p256dh, auth, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth")
      .bind(String(s.endpoint), String(s.p256dh), String(s.auth), new Date().toISOString()).run();
    return json({ ok: true });
  }
  if (op === "push_delete") {
    await db.prepare("DELETE FROM support_push WHERE endpoint = ?").bind(String(b.endpoint || "")).run();
    return json({ ok: true });
  }
  if (op === "push_list") {
    const rows = await db.prepare("SELECT endpoint, p256dh, auth FROM support_push LIMIT 50").all();
    return json({ ok: true, subscriptions: rows.results || [] });
  }
  return json({ ok: false, error: "bad operation" }, 400);
}


const statsReady = new WeakMap();
let statsPrunedAt = 0;
const STATS_DAY = 86400000;
const statsDay = (ms) => new Date(ms + 8 * 3600000).toISOString().slice(0, 10);
const statsStart = (day) => Date.parse(day + "T00:00:00+08:00");
const statsAgo = (day, n) => statsDay(statsStart(day) - n * STATS_DAY);
const STATS_METRICS = ["play:kings", "play:truth", "play:flychess", "play:balddice", "rooms"];

function ensureStats(db, now) {
  if (!statsReady.has(db)) {
    const p = (async () => {
      await ensureUsers(db);
      const cols = await db.prepare("PRAGMA table_info(app_users)").all();
      const names = new Set((cols.results || []).map((c) => c.name));
      for (const col of ["last_login", "last_seen"]) {
        if (!names.has(col)) {
          try { await db.prepare("ALTER TABLE app_users ADD COLUMN " + col + " INTEGER").run(); }
          catch (err) { if (!/duplicate column/i.test(String(err && err.message || err))) throw err; }
        }
      }
      await db.batch([
        db.prepare("CREATE TABLE IF NOT EXISTS stats_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)"),
        db.prepare("CREATE TABLE IF NOT EXISTS stats_daily (day TEXT NOT NULL, metric TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, metric))"),
        db.prepare("CREATE TABLE IF NOT EXISTS stats_presence (visitor_id TEXT PRIMARY KEY, last_seen INTEGER NOT NULL)"),
        db.prepare("CREATE INDEX IF NOT EXISTS stats_presence_seen ON stats_presence(last_seen)"),
        db.prepare("CREATE TABLE IF NOT EXISTS stats_visitors (day TEXT NOT NULL, visitor_id TEXT NOT NULL, PRIMARY KEY (day, visitor_id)) WITHOUT ROWID"),
        db.prepare("CREATE INDEX IF NOT EXISTS stats_visitors_id ON stats_visitors(visitor_id, day)"),
        db.prepare("CREATE TRIGGER IF NOT EXISTS stats_visitor_added AFTER INSERT ON stats_visitors BEGIN INSERT INTO stats_daily (day, metric, count) VALUES (NEW.day, 'visitors', 1) ON CONFLICT(day, metric) DO UPDATE SET count = count + 1; END"),
        db.prepare("INSERT OR IGNORE INTO stats_meta (key, value) VALUES ('started', ?)").bind(statsDay(now)),
      ]);
    })().catch((err) => { statsReady.delete(db); throw err; });
    statsReady.set(db, p);
  }
  return statsReady.get(db);
}

const playtimeReady = new WeakMap();
let playtimePrunedAt = 0;

async function playtime(b, env, now) {
  const db = env.DB;
  if (!playtimeReady.has(db)) {
    const p = db.batch([
      db.prepare("CREATE TABLE IF NOT EXISTS stats_playtime (actor TEXT NOT NULL, day TEXT NOT NULL, game TEXT NOT NULL, ms INTEGER NOT NULL DEFAULT 0, sessions INTEGER NOT NULL DEFAULT 0, last INTEGER NOT NULL, PRIMARY KEY (actor, day, game)) WITHOUT ROWID"),
      db.prepare("CREATE INDEX IF NOT EXISTS stats_playtime_day ON stats_playtime(day)"),
      db.prepare("CREATE TABLE IF NOT EXISTS stats_playtime_batches (id TEXT PRIMARY KEY, created_at INTEGER NOT NULL) WITHOUT ROWID"),
      db.prepare("CREATE INDEX IF NOT EXISTS stats_playtime_batches_created ON stats_playtime_batches(created_at)"),
      db.prepare("INSERT OR IGNORE INTO stats_meta (key, value) VALUES ('playtime_started', ?)").bind(String(now)),
    ]).catch((err) => { playtimeReady.delete(db); throw err; });
    playtimeReady.set(db, p);
  }
  await playtimeReady.get(db);

  if (b.op === "playtime_write") {
    const actor = String(b.actor || "");
    if (!/^[ug]:[A-Za-z0-9_-]{1,80}$/.test(actor) || typeof b.id !== "string" || !/^[a-f0-9]{32}$/.test(b.id) || !Array.isArray(b.entries) || b.entries.length > 20) {
      return json({ ok: false, error: "bad playtime" }, 400);
    }
    const id = actor + ":" + b.id;
    const stmts = b.entries.map((e) => db.prepare(
      "INSERT INTO stats_playtime (actor, day, game, ms, sessions, last) SELECT ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM stats_playtime_batches WHERE id = ?) ON CONFLICT(actor, day, game) DO UPDATE SET ms = ms + excluded.ms, sessions = sessions + excluded.sessions, last = MAX(last, excluded.last)"
    ).bind(actor, e.day, e.game, e.ms, e.sessions, e.last, id));
    stmts.push(db.prepare("INSERT OR IGNORE INTO stats_playtime_batches (id, created_at) VALUES (?, ?)").bind(id, now));
    if (Math.abs(now - playtimePrunedAt) > 3600000) {
      playtimePrunedAt = now;
      stmts.push(db.prepare("DELETE FROM stats_playtime_batches WHERE created_at < ?").bind(now - 8 * STATS_DAY));
    }
    await db.batch(stmts);
    return json({ ok: true });
  }
  if (b.op === "playtime_remove_test") {
    const actor = String(b.actor || "");
    if (!/^g:[a-f0-9]{32}$/.test(actor)) return json({ ok: false, error: "bad actor" }, 400);
    await db.batch([
      db.prepare("DELETE FROM stats_playtime WHERE actor = ?").bind(actor),
      db.prepare("DELETE FROM stats_playtime_batches WHERE id >= ? AND id < ?").bind(actor + ":", actor + ";"),
    ]);
    return json({ ok: true });
  }
  if (b.op !== "playtime_read") return json({ ok: false, error: "bad operation" }, 400);

  const today = statsDay(now);
  const from = b.range === "all" ? "0000-00-00" : statsAgo(today, b.range === "30" ? 29 : b.range === "7" ? 6 : 0);
  const queries = [
    db.prepare("SELECT actor, game, SUM(ms) AS ms, SUM(sessions) AS sessions, MAX(last) AS last FROM stats_playtime WHERE day >= ? AND day <= ? GROUP BY actor, game").bind(from, today).all(),
    db.prepare("SELECT json FROM app_users").all(),
    db.prepare("SELECT value FROM stats_meta WHERE key = 'playtime_started'").first(),
  ];
  if (b.actor === "guests") {
    queries.push(db.prepare("SELECT actor, day, game, ms, sessions, last FROM stats_playtime WHERE actor >= 'g:' AND actor < 'g;' AND day >= ? AND day <= ? ORDER BY day DESC, game").bind(from, today).all());
  } else if (b.actor) {
    queries.push(db.prepare("SELECT actor, day, game, ms, sessions, last FROM stats_playtime WHERE actor = ? AND day >= ? AND day <= ? ORDER BY day DESC, game").bind(String(b.actor), from, today).all());
  }
  const [rows, userRows, meta, detail] = await Promise.all(queries);
  const users = (userRows.results || []).map((r) => {
    const u = JSON.parse(r.json);
    const providers = [...new Set([
      ...(Array.isArray(u.identities) ? u.identities.map((i) => i && i.provider) : []),
      u.provider,
    ].filter(Boolean))];
    return { id: String(u.id), name: String(u.nickname || u.username || u.id), providers: providers.length ? providers : ["password"] };
  });
  return json({ ok: true, started: Number(meta && meta.value) || now, today, from, rows: rows.results || [], detail: detail ? detail.results || [] : [], users });
}

async function stats(request, env) {
  if (!(await authorized(request, env))) return json({ ok: false, error: "forbidden" }, 403);
  if (request.method !== "POST") return json({ ok: false, error: "method" }, 405);
  const text = await request.text();
  if (text.length > 16000) return json({ ok: false, error: "too large" }, 413);
  let b;
  try { b = JSON.parse(text); } catch { return json({ ok: false, error: "bad json" }, 400); }
  if (text.length > 5000 && !(b && b.op === "playtime_write")) return json({ ok: false, error: "too large" }, 413);
  if (!b || typeof b !== "object") return json({ ok: false, error: "bad json" }, 400);
  const db = env.DB;
  const now = Number.isFinite(b.now) ? b.now : Date.now();
  const day = statsDay(now);
  await ensureStats(db, now);
  const prune = async (force = false) => {
    if (!force && Math.abs(now - statsPrunedAt) < 60000) return;
    statsPrunedAt = now;
    await db.batch([
      db.prepare("DELETE FROM stats_presence WHERE last_seen < ?").bind(now - 180000),
      db.prepare("DELETE FROM stats_visitors WHERE day < ?").bind(statsAgo(day, 29)),
    ]);
  };

  if (typeof b.op === "string" && b.op.startsWith("playtime_")) return playtime(b, env, now);

  if (b.op === "heartbeat") {
    const vid = String(b.visitor || "");
    if (!/^[a-f0-9]{32}$/.test(vid)) return json({ ok: false, error: "bad visitor" }, 400);
    await prune();
    const stmts = [
      db.prepare("INSERT INTO stats_presence (visitor_id, last_seen) VALUES (?, ?) ON CONFLICT(visitor_id) DO UPDATE SET last_seen = excluded.last_seen").bind(vid, now),
      db.prepare("INSERT OR IGNORE INTO stats_visitors (day, visitor_id) VALUES (?, ?)").bind(day, vid),
    ];
    if (b.user_id) {
      stmts.push(db.prepare("UPDATE app_users SET last_seen = ? WHERE id = ? AND (last_seen IS NULL OR last_seen < ?)").bind(now, String(b.user_id), Math.max(statsStart(day), now - 240000)));
    }
    await db.batch(stmts);
    return json({ ok: true });
  }
  if (b.op === "login") {
    await db.prepare("UPDATE app_users SET last_login = ?, last_seen = ? WHERE id = ?").bind(now, now, String(b.user_id || "")).run();
    return json({ ok: true });
  }
  if (b.op === "event") {
    if (!STATS_METRICS.includes(b.metric)) return json({ ok: false, error: "bad metric" }, 400);
    await db.prepare("INSERT INTO stats_daily (day, metric, count) VALUES (?, ?, 1) ON CONFLICT(day, metric) DO UPDATE SET count = count + 1").bind(day, b.metric).run();
    return json({ ok: true });
  }
  if (b.op === "remove_test_visitor") {
    const vid = String(b.visitor || "");
    const rows = await db.prepare("SELECT day FROM stats_visitors WHERE visitor_id = ?").bind(vid).all();
    const stmts = [db.prepare("DELETE FROM stats_presence WHERE visitor_id = ?").bind(vid)];
    for (const r of rows.results || []) {
      stmts.push(db.prepare("DELETE FROM stats_visitors WHERE day = ? AND visitor_id = ?").bind(r.day, vid));
      stmts.push(db.prepare("UPDATE stats_daily SET count = MAX(0, count - 1) WHERE day = ? AND metric = 'visitors'").bind(r.day));
    }
    await db.batch(stmts);
    return json({ ok: true });
  }
  if (b.op === "read") {
    await prune(true);
    const d7 = statsAgo(day, 6);
    const d30 = statsAgo(day, 29);
    const todayStart = statsStart(day);
    const weekStart = statsStart(d7);
    const [presence, daily, unique, members, identities, meta] = await Promise.all([
      db.prepare("SELECT COUNT(*) AS n FROM stats_presence WHERE last_seen >= ?").bind(now - 180000).first(),
      db.prepare("SELECT day, metric, count FROM stats_daily WHERE day >= ? AND day <= ?").bind(d30, day).all(),
      db.prepare("SELECT COUNT(DISTINCT CASE WHEN day >= ? THEN visitor_id END) AS today, COUNT(DISTINCT CASE WHEN day >= ? THEN visitor_id END) AS week, COUNT(DISTINCT visitor_id) AS month FROM stats_visitors WHERE day >= ? AND day <= ?").bind(day, d7, d30, day).all(),
      db.prepare("SELECT COUNT(*) AS total, COALESCE(SUM(created_at >= ?), 0) AS new_today, COALESCE(SUM(last_seen >= ? OR last_login >= ?), 0) AS logged_today, COALESCE(SUM(last_login >= ?), 0) AS login_events_today, COALESCE(SUM(last_seen >= ? OR last_login >= ?), 0) AS active_week FROM app_users").bind(todayStart, todayStart, todayStart, todayStart, weekStart, weekStart).first(),
      db.prepare("SELECT COUNT(DISTINCT a.user_id) AS linked, (SELECT COUNT(*) FROM app_users u2 WHERE NOT EXISTS (SELECT 1 FROM app_identities i2 WHERE i2.user_id = u2.id)) AS password FROM app_identities a JOIN app_users u ON u.id = a.user_id").first(),
      db.prepare("SELECT value FROM stats_meta WHERE key = 'started'").first(),
    ]);
    // COUNT(DISTINCT CASE...) with day >= ? for today: rows are only within the selected range.
    const rows = daily.results || [];
    const u = (unique.results || [])[0] || {};
    return json({
      ok: true,
      started: meta ? meta.value : day,
      ...buildStats(day, rows, {
        online: Number(presence && presence.n) || 0,
        visitors: { today: Number(u.today) || 0, week: Number(u.week) || 0, month: Number(u.month) || 0 },
        members: {
          total: Number(members.total) || 0,
          newToday: Number(members.new_today) || 0,
          loggedToday: Number(members.logged_today) || 0,
          loginEventsToday: Number(members.login_events_today) || 0,
          activeWeek: Number(members.active_week) || 0,
          external: Number(identities.linked) || 0,
          password: Number(identities.password) || 0,
        },
      }),
      updatedAt: now,
    });
  }
  return json({ ok: false, error: "bad operation" }, 400);
}

function buildStats(day, rows, extra) {
  const map = new Map(rows.map((r) => [r.day + "|" + r.metric, Number(r.count) || 0]));
  const get = (d, m) => map.get(d + "|" + m) || 0;
  const daily = [];
  for (let i = 0; i < 30; i++) {
    const d = statsAgo(day, i);
    daily.push({ day: d, visitors: get(d, "visitors") });
  }
  const metric = (m) => {
    let week = 0;
    for (let i = 0; i < 7; i++) week += get(statsAgo(day, i), m);
    return { today: get(day, m), week };
  };
  return {
    today: day,
    ...extra,
    daily,
    games: {
      kings: metric("play:kings"),
      truth: metric("play:truth"),
      flychess: metric("play:flychess"),
      balddice: metric("play:balddice"),
    },
    rooms: metric("rooms"),
  };
}


let decksReady = null;
function ensureDecks(db) {
  if (!decksReady) {
    decksReady = db.batch([
      db.prepare("CREATE TABLE IF NOT EXISTS user_decks (user_id TEXT NOT NULL, game TEXT NOT NULL, level_id TEXT NOT NULL, json TEXT, origin_json TEXT, updated_at TEXT NOT NULL, PRIMARY KEY (user_id, game, level_id))"),
      db.prepare("CREATE TABLE IF NOT EXISTS user_deck_drafts (user_id TEXT NOT NULL, game TEXT NOT NULL, level_id TEXT NOT NULL, json TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY (user_id, game, level_id))"),
    ]).catch((err) => { decksReady = null; throw err; });
  }
  return decksReady;
}

// Personal question banks. Only the Render server calls this, with the shared secret.
// Applied content remains in user_decks; unpublished drafts are stored separately.
async function decks(request, env) {
  if (!(await authorized(request, env))) return json({ ok: false, error: "forbidden" }, 403);
  if (request.method !== "POST") return json({ ok: false, error: "method" }, 405);
  const text = await request.text();
  if (text.length > 400000) return json({ ok: false, error: "too large" }, 413);
  let body;
  try { body = JSON.parse(text); } catch { return json({ ok: false, error: "bad json" }, 400); }
  const userId = String(body?.userId || "");
  const game = String(body?.game || "");
  const level = String(body?.level || "");
  if (!userId || userId.length > 80 || !["kings", "truth", "flychess", "balddice"].includes(game)) return json({ ok: false, error: "bad key" }, 400);
  if (body.op !== "list" && !/^[a-z0-9:_-]{1,40}$/i.test(level)) return json({ ok: false, error: "bad key" }, 400);
  const db = env.DB;
  await ensureDecks(db);
  const now = new Date().toISOString();
  const clearDraft = () => db.prepare("DELETE FROM user_deck_drafts WHERE user_id = ? AND game = ? AND level_id = ?").bind(userId, game, level);
  if (body.op === "list") {
    const rows = await db.prepare(
      "SELECT u.level_id, u.json, u.origin_json, u.updated_at, d.json AS draft_json, d.updated_at AS draft_updated_at FROM user_decks u LEFT JOIN user_deck_drafts d ON d.user_id = u.user_id AND d.game = u.game AND d.level_id = u.level_id WHERE u.user_id = ? AND u.game = ? "
      + "UNION ALL SELECT d.level_id, NULL, NULL, NULL, d.json, d.updated_at FROM user_deck_drafts d WHERE d.user_id = ? AND d.game = ? AND NOT EXISTS (SELECT 1 FROM user_decks u WHERE u.user_id = d.user_id AND u.game = d.game AND u.level_id = d.level_id)"
    ).bind(userId, game, userId, game).all();
    return json({ ok: true, rows: rows.results || [] });
  }
  if (body.op === "draft") {
    if (typeof body.json !== "string") return json({ ok: false, error: "bad json" }, 400);
    await db.prepare("INSERT INTO user_deck_drafts (user_id, game, level_id, json, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(user_id, game, level_id) DO UPDATE SET json = excluded.json, updated_at = excluded.updated_at")
      .bind(userId, game, level, body.json, now).run();
    return json({ ok: true });
  }
  if (body.op === "draft-delete") {
    await clearDraft().run();
    return json({ ok: true });
  }
  if (body.op === "put") {
    if (typeof body.json !== "string") return json({ ok: false, error: "bad json" }, 400);
    await db.batch([
      db.prepare("INSERT INTO user_decks (user_id, game, level_id, json, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(user_id, game, level_id) DO UPDATE SET json = excluded.json, updated_at = excluded.updated_at")
        .bind(userId, game, level, body.json, now),
      clearDraft(),
    ]);
    return json({ ok: true });
  }
  if (body.op === "delete") {
    await db.batch([
      db.prepare("UPDATE user_decks SET json = NULL, updated_at = ? WHERE user_id = ? AND game = ? AND level_id = ?").bind(now, userId, game, level),
      db.prepare("DELETE FROM user_decks WHERE user_id = ? AND game = ? AND level_id = ? AND origin_json IS NULL").bind(userId, game, level),
      clearDraft(),
    ]);
    return json({ ok: true });
  }
  if (body.op === "origin") {
    if (typeof body.json !== "string") return json({ ok: false, error: "bad json" }, 400);
    const result = await db.prepare("INSERT INTO user_decks (user_id, game, level_id, json, origin_json, updated_at) VALUES (?, ?, ?, NULL, ?, ?) ON CONFLICT(user_id, game, level_id) DO UPDATE SET origin_json = excluded.origin_json WHERE user_decks.origin_json IS NULL")
      .bind(userId, game, level, body.json, now).run();
    return json({ ok: true, stored: Boolean(result.meta && result.meta.changes) });
  }
  return json({ ok: false, error: "bad operation" }, 400);
}


let unlocksReady = null;
function ensureUnlocks(db) {
  if (!unlocksReady) {
    unlocksReady = db.batch([
      db.prepare("CREATE TABLE IF NOT EXISTS user_unlocks (user_id TEXT NOT NULL, game TEXT NOT NULL, level_id TEXT NOT NULL, source TEXT NOT NULL DEFAULT 'admin', note TEXT NOT NULL DEFAULT '', granted_at TEXT NOT NULL, PRIMARY KEY (user_id, game, level_id))"),
    ]).catch((err) => { unlocksReady = null; throw err; });
  }
  return unlocksReady;
}

async function unlocks(request, env) {
  if (!(await authorized(request, env))) return json({ ok: false, error: "forbidden" }, 403);
  if (request.method !== "POST") return json({ ok: false, error: "method" }, 405);
  let body;
  try { body = JSON.parse(await request.text()); } catch { return json({ ok: false, error: "bad json" }, 400); }
  const db = env.DB;
  await ensureUnlocks(db);
  if (body.op === "all") {
    const rows = await db.prepare("SELECT user_id, game, level_id, source, note, granted_at FROM user_unlocks ORDER BY granted_at DESC LIMIT 500").all();
    return json({ ok: true, rows: rows.results || [] });
  }
  const userId = String(body?.userId || "");
  if (!userId || userId.length > 80) return json({ ok: false, error: "bad user" }, 400);
  if (body.op === "list") {
    const rows = await db.prepare("SELECT user_id, game, level_id, source, note, granted_at FROM user_unlocks WHERE user_id = ?").bind(userId).all();
    return json({ ok: true, rows: rows.results || [] });
  }
  const game = String(body?.game || "");
  const level = String(body?.level || "");
  if (!["kings", "truth", "flychess", "balddice"].includes(game) || !/^[a-z0-9:_-]{1,40}$/i.test(level)) return json({ ok: false, error: "bad key" }, 400);
  if (body.op === "grant") {
    const source = String(body.source || "admin").slice(0, 32);
    const note = String(body.note || "").slice(0, 120);
    await db.prepare("INSERT INTO user_unlocks (user_id, game, level_id, source, note, granted_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(user_id, game, level_id) DO UPDATE SET source = excluded.source, note = excluded.note, granted_at = excluded.granted_at")
      .bind(userId, game, level, source, note, new Date().toISOString()).run();
    return json({ ok: true });
  }
  if (body.op === "revoke") {
    await db.prepare("DELETE FROM user_unlocks WHERE user_id = ? AND game = ? AND level_id = ?").bind(userId, game, level).run();
    return json({ ok: true });
  }
  return json({ ok: false, error: "bad operation" }, 400);
}


// ===== Player reviews =====
const reviewsReady = new WeakMap();
function ensureReviews(db) {
  if (!reviewsReady.has(db)) {
    reviewsReady.set(db, db.batch([
      db.prepare("CREATE TABLE IF NOT EXISTS player_reviews (seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE, game TEXT NOT NULL, stars INTEGER NOT NULL, nickname TEXT NOT NULL, text TEXT NOT NULL, improvement TEXT NOT NULL DEFAULT '', device TEXT NOT NULL DEFAULT '', page TEXT NOT NULL DEFAULT '', hidden INTEGER NOT NULL DEFAULT 0, image_store TEXT NOT NULL DEFAULT '', image_type TEXT NOT NULL DEFAULT '', thumb_type TEXT NOT NULL DEFAULT '', image_size INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL)"),
      db.prepare("CREATE INDEX IF NOT EXISTS player_reviews_game ON player_reviews(game, hidden, created_at)"),
      db.prepare("CREATE TABLE IF NOT EXISTS player_review_images (id TEXT PRIMARY KEY, full TEXT NOT NULL, thumb TEXT NOT NULL, bytes INTEGER NOT NULL DEFAULT 0)"),
      db.prepare("CREATE TABLE IF NOT EXISTS player_review_rates (id TEXT NOT NULL, key TEXT NOT NULL, created_at INTEGER NOT NULL)"),
      db.prepare("CREATE INDEX IF NOT EXISTS player_review_rates_key ON player_review_rates(key, created_at)"),
    ]).catch((err) => { reviewsReady.delete(db); throw err; }));
  }
  return reviewsReady.get(db);
}

function reviewBytes(dataUrl) {
  const m = /^data:(image\/(?:jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(String(dataUrl || ""));
  if (!m || m[2].length % 4 !== 0) return null;
  let bin;
  try { bin = atob(m[2]); } catch { return null; }
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  if (m[1] === "image/jpeg") {
    if (bytes.length < 4 || bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255) return null;
  } else {
    if (bytes.length < 12 || bin.slice(0, 4) !== "RIFF" || bin.slice(8, 12) !== "WEBP") return null;
  }
  return { type: m[1], bytes, base64: m[2] };
}

function reviewBase64(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  let out = "";
  for (let i = 0; i < bytes.length; i += 8192) out += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
  return btoa(out);
}

function reviewView(r, admin) {
  const out = {
    id: r.id, game: r.game, stars: r.stars, nickname: r.nickname, text: r.text,
    hasImage: Boolean(r.image_store), createdAt: r.created_at,
  };
  if (admin) Object.assign(out, { improvement: r.improvement, device: r.device, page: r.page, hidden: Boolean(r.hidden), imageStorage: r.image_store });
  return out;
}

async function reviews(request, env) {
  if (!(await authorized(request, env))) return json({ ok: false, error: "forbidden" }, 403);
  if (request.method !== "POST") return json({ ok: false, error: "method" }, 405);
  const raw = await request.text();
  if (raw.length > 600000) return json({ ok: false, error: "截圖太大" }, 413);
  let b;
  try { b = JSON.parse(raw); } catch { return json({ ok: false, error: "bad json" }, 400); }
  if (!b || typeof b !== "object") return json({ ok: false, error: "bad json" }, 400);
  const db = env.DB;
  await ensureReviews(db);
  const games = ["site", "kings", "truth", "flychess", "balddice"];
  const now = Date.now();

  if (b.op === "create") {
    const r = b.review || {};
    if (!/^[a-f0-9]{32}$/.test(String(r.id || "")) || !games.includes(r.game) || !Number.isInteger(r.stars) || r.stars < 1 || r.stars > 5
      || typeof r.text !== "string" || !r.text || [...r.text].length > 500
      || typeof r.nickname !== "string" || !r.nickname || [...r.nickname].length > 20
      || typeof r.improvement !== "string" || [...r.improvement].length > 500
      || !Array.isArray(r.rateKeys) || r.rateKeys.length < 1 || r.rateKeys.length > 3) {
      return json({ ok: false, error: "內容不正確" }, 400);
    }
    let full = null, thumb = null;
    if (r.image) {
      full = reviewBytes(r.image);
      thumb = reviewBytes(r.thumb || r.image);
      if (!full || !thumb || full.bytes.length > 300000 || thumb.bytes.length > 300000) return json({ ok: false, error: "截圖格式或大小不正確" }, 400);
    }
    const keys = [...new Set([r.rateKeys[0]])];
    for (const k of r.rateKeys) if (!keys.includes(k)) keys.push(k);
    const since = now - 10 * 60000;
    const limited = async () => {
      for (const k of keys) {
        const n = await db.prepare("SELECT COUNT(*) AS n FROM player_review_rates WHERE key = ? AND created_at > ?").bind(String(k), since).first();
        if (Number(n && n.n) >= 3) return true;
      }
      const all = await db.prepare("SELECT COUNT(*) AS n FROM player_review_rates WHERE key = 'global' AND created_at > ?").bind(since).first();
      return Number(all && all.n) >= 100;
    };
    if (await limited()) return json({ ok: false, error: "送出次數太多，請 10 分鐘後再試" }, 429);

    let storage = "";
    const objectKey = (variant) => "reviews/" + r.id + "/" + variant;
    if (full) {
      storage = env.REVIEWS_BUCKET ? "r2" : "d1";
      if (storage === "d1") {
        const size = full.bytes.length + thumb.bytes.length;
        if (full.bytes.length > 300000 || thumb.bytes.length > 300000) return json({ ok: false, error: "截圖太大，請重新選擇或縮小後再試" }, 413);
        const total = await db.prepare("SELECT COALESCE(SUM(bytes), 0) AS n FROM player_review_images").first();
        if (Number(total && total.n) + size > 100000000) return json({ ok: false, error: "截圖儲存空間已滿，請先移除截圖再送出" }, 507);
      } else {
        try {
          await env.REVIEWS_BUCKET.put(objectKey("full"), full.bytes, { httpMetadata: { contentType: full.type } });
          await env.REVIEWS_BUCKET.put(objectKey("thumb"), thumb.bytes, { httpMetadata: { contentType: thumb.type } });
        } catch (err) {
          await env.REVIEWS_BUCKET.delete([objectKey("full"), objectKey("thumb")]).catch(() => {});
          throw err;
        }
      }
    }

    const conditions = keys.map(() => "(SELECT COUNT(*) FROM player_review_rates WHERE key = ? AND created_at > ?) < 3");
    conditions.push("(SELECT COUNT(*) FROM player_review_rates WHERE key = 'global' AND created_at > ?) < 100");
    const conditionArgs = [];
    for (const k of keys) conditionArgs.push(String(k), since);
    conditionArgs.push(since);
    const stmts = [
      db.prepare("INSERT INTO player_reviews (id, game, stars, nickname, text, improvement, device, page, image_store, image_type, thumb_type, image_size, created_at) SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE " + conditions.join(" AND "))
        .bind(r.id, r.game, r.stars, r.nickname, r.text, r.improvement, String(r.device || "").slice(0, 500), String(r.page || "").slice(0, 200),
          storage, full ? full.type : "", thumb ? thumb.type : "", full ? full.bytes.length : 0, now, ...conditionArgs),
    ];
    for (const k of [...keys, "global"]) {
      stmts.push(db.prepare("INSERT INTO player_review_rates (id, key, created_at) SELECT ?, ?, ? WHERE EXISTS (SELECT 1 FROM player_reviews WHERE id = ?)").bind(r.id, String(k), now, r.id));
    }
    if (storage === "d1") {
      stmts.push(db.prepare("INSERT INTO player_review_images (id, full, thumb, bytes) SELECT ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM player_reviews WHERE id = ?)")
        .bind(r.id, full.base64, thumb.base64, full.bytes.length + thumb.bytes.length, r.id));
    }
    stmts.push(db.prepare("DELETE FROM player_review_rates WHERE created_at <= ?").bind(since));
    let inserted;
    try {
      await db.batch(stmts);
      inserted = await db.prepare("SELECT * FROM player_reviews WHERE id = ?").bind(r.id).first();
    } catch (err) {
      const existing = await db.prepare("SELECT id FROM player_reviews WHERE id = ?").bind(r.id).first().catch(() => ({ id: "unknown" }));
      if (!existing && storage === "r2") await env.REVIEWS_BUCKET.delete([objectKey("full"), objectKey("thumb")]).catch(() => {});
      throw err;
    }
    if (!inserted) {
      if (storage === "r2") await env.REVIEWS_BUCKET.delete([objectKey("full"), objectKey("thumb")]).catch(() => {});
      return json({ ok: false, error: "送出次數太多，請 10 分鐘後再試" }, 429);
    }
    return json({ ok: true, review: reviewView(inserted, false) });
  }

  if (b.op === "list") {
    const admin = b.admin === true;
    const where = [], args = [];
    if (!admin) where.push("hidden = 0");
    else if (b.status === "hidden") where.push("hidden = 1");
    else if (b.status === "visible") where.push("hidden = 0");
    if (b.game && games.includes(b.game)) { where.push("game = ?"); args.push(b.game); }
    if (admin && Number.isInteger(Number(b.stars)) && Number(b.stars) >= 1 && Number(b.stars) <= 5) { where.push("stars = ?"); args.push(Number(b.stars)); }
    if (admin && b.suggestions) where.push("improvement <> ''");
    const clause = where.length ? " WHERE " + where.join(" AND ") : "";
    const limit = Math.min(100, Math.max(1, Math.floor(Number(b.limit) || 20)));
    const offset = Math.max(0, Math.floor(Number(b.offset) || 0));
    const rows = await db.prepare("SELECT * FROM player_reviews" + clause + " ORDER BY created_at DESC, seq DESC LIMIT ? OFFSET ?").bind(...args, limit + 1, offset).all();
    const count = await db.prepare("SELECT COUNT(*) AS n FROM player_reviews" + clause).bind(...args).first();
    const summary = await db.prepare("SELECT game, COUNT(*) AS count, AVG(stars) AS average FROM player_reviews WHERE hidden = 0 GROUP BY game").all();
    const list = rows.results || [];
    return json({
      ok: true, reviews: list.slice(0, limit).map((r) => reviewView(r, admin)), more: list.length > limit,
      total: Number(count && count.n) || 0, summary: summary.results || [],
    });
  }

  if (!/^[a-f0-9]{32}$/.test(String(b.id || ""))) return json({ ok: false, error: "找不到這篇心得" }, 404);
  const row = await db.prepare("SELECT * FROM player_reviews WHERE id = ?").bind(b.id).first();
  if (!row) return json({ ok: false, error: "找不到這篇心得" }, 404);

  if (b.op === "image") {
    if (!row.image_store || (row.hidden && b.admin !== true)) return json({ ok: false, error: "找不到截圖" }, 404);
    const variant = b.variant === "thumb" ? "thumb" : "full";
    const type = variant === "thumb" ? row.thumb_type : row.image_type;
    let base64 = "";
    if (row.image_store === "r2") {
      if (!env.REVIEWS_BUCKET) return json({ ok: false, error: "截圖暫時無法讀取" }, 503);
      const obj = await env.REVIEWS_BUCKET.get("reviews/" + row.id + "/" + variant);
      if (!obj) return json({ ok: false, error: "找不到截圖" }, 404);
      base64 = reviewBase64(await obj.arrayBuffer());
    } else {
      const img = await db.prepare("SELECT " + variant + " AS data FROM player_review_images WHERE id = ?").bind(row.id).first();
      if (!img) return json({ ok: false, error: "找不到截圖" }, 404);
      base64 = img.data;
    }
    return json({ ok: true, type, base64 });
  }
  if (b.op === "hide") {
    await db.prepare("UPDATE player_reviews SET hidden = ? WHERE id = ?").bind(b.hidden ? 1 : 0, row.id).run();
    return json({ ok: true });
  }
  if (b.op === "delete") {
    if (row.image_store === "r2") {
      if (!env.REVIEWS_BUCKET) return json({ ok: false, error: "截圖暫時無法刪除" }, 503);
      await env.REVIEWS_BUCKET.delete(["reviews/" + row.id + "/full", "reviews/" + row.id + "/thumb"]);
    }
    await db.batch([
      db.prepare("DELETE FROM player_review_images WHERE id = ?").bind(row.id),
      db.prepare("DELETE FROM player_reviews WHERE id = ?").bind(row.id),
    ]);
    return json({ ok: true });
  }
  return json({ ok: false, error: "bad operation" }, 400);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/reviews") {
      try { return await reviews(request, env); } catch (err) { return json({ ok: false, error: "store error" }, 500); }
    }
    if (url.pathname === "/stats") {
      try { return await stats(request, env); } catch (err) { return json({ ok: false, error: "store error" }, 500); }
    }
    if (url.pathname === "/support") {
      try { return await support(request, env); } catch (err) { return json({ ok: false, error: "store error" }, 500); }
    }
    if (url.pathname === "/unlocks") {
      try { return await unlocks(request, env); } catch (err) { return json({ ok: false, error: "store error" }, 500); }
    }
    if (url.pathname === "/decks") {
      try { return await decks(request, env); } catch (err) { return json({ ok: false, error: "store error" }, 500); }
    }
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
