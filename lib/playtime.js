const taipeiDay = (ms) => new Date(ms + 8 * 3600000).toISOString().slice(0, 10);

const DAY = 86400000;
export const PLAYTIME_RANGES = ["today", "7", "30", "all"];
const validDay = (d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d)
  && Number.isFinite(Date.parse(d + "T00:00:00Z")) && new Date(d + "T00:00:00Z").toISOString().slice(0, 10) === d;

export function normalizePlaytime(b, games, now) {
  if (!b || typeof b.id !== "string" || !/^[a-f0-9]{32}$/.test(b.id) || !Array.isArray(b.entries) || !b.entries.length || b.entries.length > 20) return null;
  const today = taipeiDay(now);
  const oldest = taipeiDay(now - 7 * DAY);
  const offset = Number.isFinite(b.sentAt) ? now - b.sentAt : 0;
  const entries = [];
  for (const e of b.entries) {
    if (!e || typeof e.game !== "string" || !games.includes(e.game)) return null;
    if (!Number.isInteger(e.ms) || e.ms < 0 || e.ms > 86400000) return null;
    if (!Number.isInteger(e.sessions) || e.sessions < 0 || e.sessions > 1000) return null;
    if (e.ms === 0 && e.sessions === 0) return null;
    if (!validDay(e.day) || !Number.isFinite(e.last)) return null;
    const last = Math.min(now, Math.round(e.last + offset));
    let day = e.day;
    if (Math.abs(offset) > 120000) day = taipeiDay(last);
    if (day < oldest) continue;
    if (day > today) day = today;
    if (taipeiDay(last) < oldest) continue;
    entries.push({ game: e.game, day, ms: e.ms, sessions: e.sessions, last: Math.max(last, Date.parse(oldest + "T00:00:00+08:00")) });
  }
  return { id: b.id, entries };
}

export function playtimeFrom(range, now) {
  const today = taipeiDay(now);
  if (range === "all") return "0000-00-00";
  const n = range === "30" ? 30 : range === "7" ? 7 : 1;
  return taipeiDay(Date.parse(today + "T00:00:00+08:00") - (n - 1) * DAY);
}

function profile(u) {
  const providers = [...new Set([
    ...(Array.isArray(u.identities) ? u.identities.map((i) => i && i.provider) : []),
    u.provider,
  ].filter(Boolean))];
  return { id: String(u.id), name: String(u.nickname || u.username || u.id), providers: providers.length ? providers : ["password"] };
}

export function createMemoryPlaytime({ now = Date.now, listUsers = () => [] } = {}) {
  let started = 0;
  const rows = new Map();
  const batches = new Set();
  return (b) => {
    const t = Number.isFinite(b.now) ? b.now : now();
    if (!started) started = t;
    if (b.op === "playtime_write") {
      if (batches.has(b.id)) return { ok: true, duplicate: true };
      batches.add(b.id);
      for (const e of b.entries) {
        const k = JSON.stringify([b.actor, e.day, e.game]);
        const p = rows.get(k) || { actor: b.actor, day: e.day, game: e.game, ms: 0, sessions: 0, last: 0 };
        p.ms += e.ms; p.sessions += e.sessions; p.last = Math.max(p.last, e.last);
        rows.set(k, p);
      }
      return { ok: true };
    }
    if (b.op === "playtime_remove_test") {
      for (const [k, p] of rows) if (p.actor === b.actor) rows.delete(k);
      return { ok: true };
    }
    const today = taipeiDay(t);
    const n = b.range === "30" ? 30 : b.range === "7" ? 7 : 1;
    const from = b.range === "all" ? "" : taipeiDay(Date.parse(today + "T00:00:00+08:00") - (n - 1) * DAY);
    const selected = [...rows.values()].filter((p) => p.day >= from && p.day <= today);
    const summary = new Map();
    for (const p of selected) {
      const k = JSON.stringify([p.actor, p.game]);
      const s = summary.get(k) || { actor: p.actor, game: p.game, ms: 0, sessions: 0, last: 0 };
      s.ms += p.ms; s.sessions += p.sessions; s.last = Math.max(s.last, p.last);
      summary.set(k, s);
    }
    const detail = !b.actor ? [] : selected.filter((p) => b.actor === "guests" ? p.actor.startsWith("g:") : p.actor === b.actor)
      .sort((a, c) => c.day.localeCompare(a.day));
    return { ok: true, started, today, from, rows: [...summary.values()], detail, users: listUsers().map(profile) };
  };
}
