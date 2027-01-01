// Per-account level entitlements (user_unlocks).
// Admin can grant/revoke today; web payments can insert rows with source="payment" later.
import fs from "node:fs";
import path from "node:path";
import { levelLockKey } from "./visibility.js";

function createFileBackend(file) {
  let data = null;
  function load() {
    if (data) return data;
    try { data = JSON.parse(fs.readFileSync(file, "utf8")); } catch { data = []; }
    if (!Array.isArray(data)) data = [];
    return data;
  }
  function persist() {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = file + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(data));
    fs.renameSync(tmp, file);
  }
  return {
    async listUser(userId) {
      return load().filter((r) => r.user_id === userId);
    },
    async listAll() {
      return load().slice();
    },
    async grant({ userId, game, level, source = "admin", note = "" }) {
      const rows = load();
      const now = new Date().toISOString();
      const idx = rows.findIndex((r) => r.user_id === userId && r.game === game && r.level_id === level);
      const row = { user_id: userId, game, level_id: level, source, note: String(note || "").slice(0, 120), granted_at: now };
      if (idx >= 0) rows[idx] = row; else rows.push(row);
      persist();
      return row;
    },
    async revoke({ userId, game, level }) {
      const rows = load();
      const next = rows.filter((r) => !(r.user_id === userId && r.game === game && r.level_id === level));
      data = next;
      persist();
    },
  };
}

function createRemoteBackend({ baseUrl, secret, fetchImpl }) {
  const url = String(baseUrl).replace(/\/+$/, "") + "/unlocks";
  async function call(body) {
    const res = await fetchImpl(url, {
      method: "POST",
      headers: { authorization: "Bearer " + secret, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data || !data.ok) {
      const err = new Error("解鎖資料暫時無法讀取，請稍後再試");
      err.status = 503;
      throw err;
    }
    return data;
  }
  return {
    async listUser(userId) { return (await call({ op: "list", userId })).rows || []; },
    async listAll() { return (await call({ op: "all" })).rows || []; },
    async grant({ userId, game, level, source = "admin", note = "" }) {
      await call({ op: "grant", userId, game, level, source, note: String(note || "").slice(0, 120) });
    },
    async revoke({ userId, game, level }) {
      await call({ op: "revoke", userId, game, level });
    },
  };
}

export function createUserUnlockStore({ baseUrl, secret, fetchImpl = fetch, dataDir } = {}) {
  const backend = baseUrl
    ? createRemoteBackend({ baseUrl, secret, fetchImpl })
    : createFileBackend(path.join(dataDir || path.join(process.cwd(), "data"), "user-unlocks.json"));
  const cache = new Map();
  const TTL = 30000;

  async function rowsFor(userId) {
    if (!userId) return [];
    const hit = cache.get(userId);
    if (hit && Date.now() - hit.at < TTL) return hit.rows;
    const rows = await backend.listUser(userId);
    cache.set(userId, { at: Date.now(), rows });
    return rows;
  }

  return {
    remote: Boolean(baseUrl),
    async keysFor(userId) {
      if (!userId) return [];
      try {
        const rows = await rowsFor(userId);
        return [...new Set(rows.map((r) => levelLockKey(r.game, r.level_id)).filter(Boolean))];
      } catch {
        return [];
      }
    },
    async listUser(userId) { return rowsFor(userId); },
    async listAll() { return backend.listAll(); },
    async grant(entry) {
      await backend.grant(entry);
      cache.delete(entry.userId);
    },
    async revoke(entry) {
      await backend.revoke(entry);
      cache.delete(entry.userId);
    },
  };
}
