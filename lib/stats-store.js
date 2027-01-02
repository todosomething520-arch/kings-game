import { createMemoryPlaytime } from "./playtime.js";
// Usage statistics. Production stores them in D1 through the official Worker.
const DAY = 86400000;
export const taipeiDay = (ms = Date.now()) => new Date(ms + 8 * 3600000).toISOString().slice(0, 10);
const dayStart = (day) => Date.parse(day + "T00:00:00+08:00");
const ago = (day, n) => taipeiDay(dayStart(day) - n * DAY);

export function createStatsStore({ baseUrl, secret, fetchImpl = fetch, memory = false, listUsers = () => [], now = Date.now } = {}) {
  if (!memory && baseUrl) {
    const url = String(baseUrl).replace(/\/+$/, "") + "/stats";
    return {
      async call(body) {
        const res = await fetchImpl(url, {
          method: "POST",
          headers: { "content-type": "application/json", authorization: "Bearer " + secret },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(8000),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data || !data.ok) throw new Error("stats store unavailable");
        return data;
      },
    };
  }

  const playtime = createMemoryPlaytime({ now, listUsers: listUsers });
  const started = taipeiDay(now());
  const presence = new Map();
  const visitors = new Map();
  const daily = new Map();
  const activity = new Map();
  const inc = (day, metric, n = 1) => {
    const k = day + "|" + metric;
    daily.set(k, Math.max(0, (daily.get(k) || 0) + n));
  };
  return {
    async call(b) {
      const t = Number.isFinite(b.now) ? b.now : now();
      const day = taipeiDay(t);
      for (const [id, seen] of presence) if (seen < t - 180000) presence.delete(id);
      for (const d of visitors.keys()) if (d < ago(day, 29)) visitors.delete(d);
      if (typeof b.op === "string" && b.op.startsWith("playtime_")) return playtime(b);
      if (b.op === "heartbeat") {
        presence.set(b.visitor, t);
        if (!visitors.has(day)) visitors.set(day, new Set());
        if (!visitors.get(day).has(b.visitor)) { visitors.get(day).add(b.visitor); inc(day, "visitors"); }
        if (b.user_id) activity.set(b.user_id, { ...(activity.get(b.user_id) || {}), seen: t });
        return { ok: true };
      }
      if (b.op === "login") {
        activity.set(b.user_id, { login: t, seen: t });
        return { ok: true };
      }
      if (b.op === "event") { inc(day, b.metric); return { ok: true }; }
      if (b.op === "remove_test_visitor") {
        presence.delete(b.visitor);
        for (const [d, set] of visitors) if (set.delete(b.visitor)) inc(d, "visitors", -1);
        return { ok: true };
      }
      if (b.op !== "read") throw new Error("bad operation");
      const unique = (n) => {
        const set = new Set();
        for (let i = 0; i < n; i++) for (const v of visitors.get(ago(day, i)) || []) set.add(v);
        return set.size;
      };
      const get = (d, m) => daily.get(d + "|" + m) || 0;
      const metric = (m) => {
        let week = 0;
        for (let i = 0; i < 7; i++) week += get(ago(day, i), m);
        return { today: get(day, m), week };
      };
      const users = listUsers();
      const todayStart = dayStart(day);
      const weekStart = dayStart(ago(day, 6));
      const seen = (u) => (activity.get(u.id) || {}).seen || 0;
      const external = users.filter((u) => (u.identities && u.identities.length) || u.provider).length;
      return {
        ok: true, started, today: day, updatedAt: t, online: presence.size,
        visitors: { today: unique(1), week: unique(7), month: unique(30) },
        daily: Array.from({ length: 30 }, (_, i) => ({ day: ago(day, i), visitors: get(ago(day, i), "visitors") })),
        members: {
          total: users.length,
          newToday: users.filter((u) => Number(u.createdAt) >= todayStart).length,
          loggedToday: users.filter((u) => seen(u) >= todayStart).length,
          loginEventsToday: users.filter((u) => ((activity.get(u.id) || {}).login || 0) >= todayStart).length,
          activeWeek: users.filter((u) => seen(u) >= weekStart).length,
          external,
          password: users.length - external,
        },
        games: { kings: metric("play:kings"), truth: metric("play:truth"), flychess: metric("play:flychess"), balddice: metric("play:balddice") },
        rooms: metric("rooms"),
      };
    },
  };
}
