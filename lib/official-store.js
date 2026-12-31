import { emptyOfficial, sanitizeOfficial } from "./official-content.js";

// Reads/writes the official content document in the durable store (Cloudflare Worker + KV).
// If the store is not configured or unreachable, callers keep the last good copy or code defaults.
export function createOfficialStore({ url, secret, fetchImpl = fetch, ttlMs = 20000, memory = false } = {}) {
  let cached = null;
  let cachedAt = 0;
  let inflight = null;
  let lastError = "";
  let failedAt = 0;
  let memDoc = emptyOfficial();

  const configured = Boolean(url) || memory;

  async function fetchRemote() {
    const res = await fetchImpl(url, { method: "GET", headers: { accept: "application/json" }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error("store status " + res.status);
    const body = await res.json();
    return sanitizeOfficial(body && body.content);
  }

  async function load({ fresh = false } = {}) {
    if (memory) return { content: memDoc, source: "memory" };
    if (!url) return { content: cached || emptyOfficial(), source: "default" };
    if (!fresh && failedAt && Date.now() - failedAt < 5000) return { content: cached || emptyOfficial(), source: cached ? "stale" : "default", error: lastError };
    if (!fresh && cached && Date.now() - cachedAt < ttlMs) return { content: cached, source: "cache" };
    if (!inflight) {
      inflight = fetchRemote().then((doc) => {
        cached = doc;
        cachedAt = Date.now();
        lastError = "";
        failedAt = 0;
        return doc;
      }).catch((err) => {
        lastError = String(err && err.message || err);
        failedAt = Date.now();
        return null;
      }).finally(() => { inflight = null; });
    }
    const doc = await inflight;
    if (doc) return { content: doc, source: "store" };
    return { content: cached || emptyOfficial(), source: cached ? "stale" : "default", error: lastError };
  }

  async function save(doc) {
    const clean = sanitizeOfficial(doc);
    if (memory) {
      memDoc = clean;
      return clean;
    }
    if (!url || !secret) throw new Error("官方內容儲存空間還沒設定");
    const res = await fetchImpl(url, {
      method: "PUT",
      headers: { "content-type": "application/json", authorization: "Bearer " + secret },
      body: JSON.stringify(clean),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error("儲存失敗（" + res.status + "）");
    cached = clean;
    cachedAt = Date.now();
    failedAt = 0;
    return clean;
  }

  return { load, save, configured, get lastError() { return lastError; } };
}
