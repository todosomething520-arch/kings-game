// Customer-service chat storage. Remote mode talks to the official Worker (/support, D1);
// memory mode is used for local runs and tests.
export class SupportStoreError extends Error {
  constructor(message = "客服暫時無法使用，請稍後再試") {
    super(message);
    this.status = 503;
  }
}

function memoryDb() {
  const threads = new Map();
  const messages = [];
  const push = new Map();
  return { threads, messages, push };
}

export function createSupportStore({ baseUrl, secret, fetchImpl = fetch, memory = false } = {}) {
  if (memory || !baseUrl) {
    const db = memoryDb();
    const byKey = (key) => [...db.threads.values()].find((t) => t.member_key === key) || null;
    const list = (id, since) => db.messages.filter((m) => m.thread_id === id && (!since || m.created_at > since)).sort((a, b) => a.created_at.localeCompare(b.created_at)).slice(-200).map(({ id, sender, body, created_at }) => ({ id, sender, body, created_at }));
    const copy = (t) => (t ? { ...t } : null);
    return {
      remote: false,
      async call(b) {
        switch (b.op) {
          case "member_get": {
            const t = byKey(b.member_key);
            if (!t) return { thread: null, messages: [] };
            const msgs = list(t.id, b.since);
            if (b.mark_read) t.unread_member = 0;
            return { thread: copy(t), messages: msgs };
          }
          case "member_unread": { const t = byKey(b.member_key); return { unread: t ? t.unread_member : 0 }; }
          case "member_send": {
            let t = byKey(b.member_key);
            if (!t) {
              t = { id: b.thread_id, member_key: b.member_key, nickname: b.nickname, status: "open", last_message_at: b.created_at, last_preview: "", last_sender: "", unread_admin: 0, unread_member: 0, created_at: b.created_at };
              db.threads.set(t.id, t);
            }
            db.messages.push({ id: b.id, thread_id: t.id, sender: "member", body: b.body, created_at: b.created_at });
            Object.assign(t, { status: "open", nickname: b.nickname || t.nickname, last_message_at: b.created_at, last_preview: b.body.slice(0, 80), last_sender: "member", unread_admin: t.unread_admin + 1, unread_member: 0 });
            return { thread_id: t.id };
          }
          case "admin_list": {
            const all = [...db.threads.values()].sort((a, b2) => b2.last_message_at.localeCompare(a.last_message_at)).map(copy);
            return { threads: all, unread: all.reduce((n, t) => n + t.unread_admin, 0), unread_threads: all.filter((t) => t.unread_admin > 0).length };
          }
          case "admin_get": {
            const t = db.threads.get(b.thread_id);
            if (!t) { const e = new Error("找不到這個對話"); e.status = 404; throw e; }
            const msgs = list(t.id, b.since);
            if (b.mark_read) t.unread_admin = 0;
            return { thread: copy(t), messages: msgs };
          }
          case "admin_send": {
            const t = db.threads.get(b.thread_id);
            if (!t) { const e = new Error("找不到這個對話"); e.status = 404; throw e; }
            db.messages.push({ id: b.id, thread_id: t.id, sender: "admin", body: b.body, created_at: b.created_at });
            Object.assign(t, { last_message_at: b.created_at, last_preview: b.body.slice(0, 80), last_sender: "admin", unread_member: t.unread_member + 1, unread_admin: 0 });
            return {};
          }
          case "admin_status": {
            const t = db.threads.get(b.thread_id);
            if (t) { t.status = b.status === "resolved" ? "resolved" : "open"; if (t.status === "resolved") t.unread_admin = 0; }
            return {};
          }
          case "admin_delete": {
            db.threads.delete(b.thread_id);
            for (let i = db.messages.length - 1; i >= 0; i--) if (db.messages[i].thread_id === b.thread_id) db.messages.splice(i, 1);
            return {};
          }
          case "push_save": db.push.set(b.subscription.endpoint, { ...b.subscription }); return {};
          case "push_delete": db.push.delete(b.endpoint); return {};
          case "push_list": return { subscriptions: [...db.push.values()] };
          default: throw new Error("bad op");
        }
      },
    };
  }
  const url = String(baseUrl).replace(/\/+$/, "") + "/support";
  return {
    remote: true,
    async call(body) {
      let res;
      try {
        res = await fetchImpl(url, {
          method: "POST",
          headers: { "content-type": "application/json", authorization: "Bearer " + secret },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(8000),
        });
      } catch {
        throw new SupportStoreError();
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        if (res.status === 404) { const e = new Error(data.error || "找不到這個對話"); e.status = 404; throw e; }
        throw new SupportStoreError();
      }
      return data;
    },
  };
}
