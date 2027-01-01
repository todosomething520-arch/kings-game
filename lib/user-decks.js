// Personal question banks ("專屬題庫") for 國王遊戲 and 真心話大冒險.
// Each logged-in account can keep its own copy of any level. Production stores rows in D1
// through the official Worker; without the Worker (tests, local dev) rows live in DATA_DIR/user-decks.json.
import fs from "node:fs";
import path from "node:path";
import { GAME_REGISTRY, gameById, isValidGameLevel } from "./game-registry.js";

export const MAX_LINES = 500;
export const MAX_LINE_LENGTH = 200;
export const LEVEL_ID_RE = /^(lv[1-7]|[kt]v-[a-z0-9]{1,20}|(multi|special)-(simple|warm|hot|mix|custom|ktv|private|sub|sm|double|trio|v-[a-z0-9]{1,24})|fly:(couple-simple|couple-warm|couple-hot|couple-mix|ktv|private|sub|sm|double|trio)|custom|bv-[a-z0-9]{1,24})$/;
export const GAMES = ["kings", "truth", "flychess", "balddice"];

export function fieldsOf(game) {
  const cfg = gameById(game);
  return cfg && cfg.contentShape === "truth-dare" ? ["truths", "dares"] : ["cards"];
}

export function validTarget(game, level) {
  return isValidGameLevel(game, level);
}

export function registeredGameIds() {
  return GAME_REGISTRY.map((g) => g.id);
}

function cleanLine(value) {
  return String(value ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim();
}

// Strict validation for API writes. Blank lines are ignored.
export function validateLists(game, lists, { allowEmpty = false } = {}) {
  if (!lists || typeof lists !== "object" || Array.isArray(lists)) throw new Error("題庫格式不正確");
  const out = {};
  let total = 0;
  for (const field of fieldsOf(game)) {
    const raw = lists[field] ?? [];
    if (!Array.isArray(raw) || raw.some((item) => typeof item !== "string")) throw new Error("題庫格式不正確");
    const items = [];
    for (const line of raw) {
      for (const part of line.split(/\r?\n/)) {
        const text = cleanLine(part);
        if (!text) continue;
        if ([...text].length > MAX_LINE_LENGTH) throw new Error("每行最多 " + MAX_LINE_LENGTH + " 個字");
        if (/[<>]/.test(text)) throw new Error("題目不能包含 < 或 >");
        items.push(text);
      }
    }
    if (items.length > MAX_LINES) throw new Error("每個清單最多 " + MAX_LINES + " 行");
    total += items.length;
    out[field] = items;
  }
  if (!allowEmpty && total === 0) throw new Error("請至少輸入一行題目，或使用「還原預設」");
  return out;
}

function createFileBackend(file) {
  let data = null;
  function load() {
    if (data) return data;
    try { data = JSON.parse(fs.readFileSync(file, "utf8")); } catch { data = {}; }
    if (!data || typeof data !== "object") data = {};
    return data;
  }
  function persist() {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = file + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(data));
    fs.renameSync(tmp, file);
  }
  const key = (userId, game, level) => userId + "|" + game + "|" + level;
  return {
    async list(userId, game) {
      const all = load();
      return Object.entries(all).filter(([k]) => k.startsWith(userId + "|" + game + "|")).map(([k, v]) => ({ level: k.split("|")[2], ...v }));
    },
    async put(userId, game, level, lists) {
      const all = load();
      const prev = all[key(userId, game, level)] || {};
      all[key(userId, game, level)] = { ...prev, lists, updatedAt: new Date().toISOString() };
      persist();
    },
    async remove(userId, game, level) {
      const all = load();
      const k = key(userId, game, level);
      if (all[k] && all[k].origin) all[k] = { origin: all[k].origin };
      else delete all[k];
      persist();
    },
    async origin(userId, game, level, origin) {
      const all = load();
      const k = key(userId, game, level);
      if (all[k] && all[k].origin) return false;
      all[k] = { ...(all[k] || {}), origin };
      persist();
      return true;
    },
  };
}

function createRemoteBackend({ baseUrl, secret, fetchImpl }) {
  const url = String(baseUrl).replace(/\/+$/, "") + "/decks";
  async function call(body) {
    const res = await fetchImpl(url, {
      method: "POST",
      headers: { authorization: "Bearer " + secret, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data || !data.ok) {
      const err = new Error("專屬題庫暫時無法讀取，請稍後再試");
      err.status = 503;
      throw err;
    }
    return data;
  }
  const parse = (text) => { try { return text ? JSON.parse(text) : null; } catch { return null; } };
  return {
    async list(userId, game) {
      const data = await call({ op: "list", userId, game });
      return (data.rows || []).map((row) => ({ level: row.level_id, lists: parse(row.json), origin: parse(row.origin_json), updatedAt: row.updated_at }));
    },
    async put(userId, game, level, lists) {
      await call({ op: "put", userId, game, level, json: JSON.stringify(lists) });
    },
    async remove(userId, game, level) {
      await call({ op: "delete", userId, game, level });
    },
    async origin(userId, game, level, origin) {
      const data = await call({ op: "origin", userId, game, level, json: JSON.stringify(origin) });
      return Boolean(data.stored);
    },
  };
}

export function createUserDeckStore({ baseUrl, secret, fetchImpl = fetch, dataDir } = {}) {
  const backend = baseUrl
    ? createRemoteBackend({ baseUrl, secret, fetchImpl })
    : createFileBackend(path.join(dataDir || path.join(process.cwd(), "data"), "user-decks.json"));
  const cache = new Map(); // userId -> { at, games: { kings: Map, truth: Map } }
  const TTL = 60000;

  async function gameRows(userId, game) {
    let entry = cache.get(userId);
    if (!entry || Date.now() - entry.at > TTL) {
      entry = { at: Date.now(), games: {} };
      cache.set(userId, entry);
    }
    if (!entry.games[game]) {
      entry.games[game] = backend.list(userId, game).then((rows) => {
        const map = new Map();
        for (const row of rows) map.set(row.level, { lists: row.lists || null, origin: row.origin || null, updatedAt: row.updatedAt || null });
        return map;
      }).catch((err) => { delete entry.games[game]; throw err; });
    }
    return entry.games[game];
  }
  function invalidate(userId) { cache.delete(userId); }

  return {
    remote: Boolean(baseUrl),
    async list(userId, game) {
      const map = await gameRows(userId, game);
      const out = {};
      for (const [level, row] of map) out[level] = { lists: row.lists, hasOrigin: Boolean(row.origin), updatedAt: row.updatedAt };
      return out;
    },
    // Overrides only, for gameplay. Never throws: on failure the game uses official/local content.
    async overrides(userId, game) {
      if (!userId) return {};
      try {
        const map = await gameRows(userId, game);
        const out = {};
        for (const [level, row] of map) if (row.lists) out[level] = row.lists;
        return out;
      } catch { return {}; }
    },
    async put(userId, game, level, lists) {
      await backend.put(userId, game, level, lists);
      invalidate(userId);
    },
    async remove(userId, game, level) {
      await backend.remove(userId, game, level);
      invalidate(userId);
    },
    async origin(userId, game, level, origin) {
      const stored = await backend.origin(userId, game, level, origin);
      invalidate(userId);
      return stored;
    },
    async getOrigin(userId, game, level) {
      const map = await gameRows(userId, game);
      return map.get(level)?.origin || null;
    },
  };
}
