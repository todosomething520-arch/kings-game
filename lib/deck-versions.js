// Extra custom versions for 國王遊戲 / 真心話大冒險, plus share-link codec.
// Lv6 / Lv7 stay in the original keys (kings-game-custom-deck, tod-custom-deck); this only
// describes the additional versions stored in kings-game-versions-v1 / tod-versions-v1.

export const KINGS_VERSIONS_KEY = "kings-game-versions-v1";
export const TOD_VERSIONS_KEY = "tod-versions-v1";
export const MAX_VERSIONS = 30;
export const MAX_ITEMS = 60;
export const VERSION_ID_RE = /^(kv|tv)-[a-z0-9]{1,20}$/;

function cleanText(value, max) {
  const text = String(value ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim();
  if (!text || /[<>]/.test(text)) return "";
  return [...text].slice(0, max).join("");
}

export function cleanVersionName(value, fallback = "自訂版本") {
  const text = String(value ?? "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim();
  return [...text].slice(0, 12).join("") || fallback;
}

function cleanEntryId(value, prefix) {
  const id = String(value ?? "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 24);
  return id || prefix + Math.random().toString(36).slice(2, 10);
}

function cleanItems(list, max, field) {
  const out = [];
  const seen = new Set();
  for (const raw of Array.isArray(list) ? list : []) {
    if (out.length >= MAX_ITEMS) break;
    const text = cleanText(raw && typeof raw === "object" ? raw[field] : raw, max);
    if (!text) continue;
    let id = cleanEntryId(raw && typeof raw === "object" ? raw.id : "", field[0]);
    if (seen.has(id)) id = field[0] + Math.random().toString(36).slice(2, 10);
    seen.add(id);
    out.push({ id, [field]: text });
  }
  return out;
}

export function normalizeVersions(game, input) {
  const prefix = game === "truth" ? "tv-" : "kv-";
  const list = Array.isArray(input) ? input : input && Array.isArray(input.versions) ? input.versions : [];
  const out = [];
  const seen = new Set();
  for (const raw of list) {
    if (out.length >= MAX_VERSIONS) break;
    if (!raw || typeof raw !== "object") continue;
    const id = String(raw.id ?? "");
    if (!id.startsWith(prefix) || !VERSION_ID_RE.test(id) || seen.has(id)) continue;
    seen.add(id);
    if (game === "truth") {
      out.push({ id, name: cleanVersionName(raw.name), truths: cleanItems(raw.truths, 120, "text"), dares: cleanItems(raw.dares, 120, "text") });
    } else {
      out.push({ id, name: cleanVersionName(raw.name), entries: cleanItems(raw.entries, 80, "template") });
    }
  }
  return out;
}

export function newVersionId(game) {
  return (game === "truth" ? "tv-" : "kv-") + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

export function uniqueVersionName(name, existing) {
  const taken = new Set(existing);
  const base = cleanVersionName(name);
  if (!taken.has(base)) return base;
  for (let n = 2; n < 1000; n += 1) {
    const suffix = "(" + n + ")";
    const candidate = [...base].slice(0, 12 - suffix.length).join("") + suffix;
    if (!taken.has(candidate)) return candidate;
  }
  return base;
}

// Share links: /kings#deckshare=dv1.<base64url json> or /truth#deckshare=...
export const DECK_SHARE_PREFIX = "dv1.";

function toB64(bytes) {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  const b64 = typeof btoa === "function" ? btoa(bin) : Buffer.from(bytes).toString("base64");
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64(text) {
  const b64 = text.replace(/-/g, "+").replace(/_/g, "/");
  if (typeof atob === "function") {
    const bin = atob(b64);
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  }
  return new Uint8Array(Buffer.from(b64, "base64"));
}

export function encodeDeckShare(payload) {
  return DECK_SHARE_PREFIX + toB64(new TextEncoder().encode(JSON.stringify(payload)));
}

export function validateDeckShare(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("分享資料格式不對");
  if (raw.v !== 1) throw new Error("這個分享版本不支援");
  const game = raw.game === "kings" || raw.game === "truth" ? raw.game : null;
  if (!game) throw new Error("分享的遊戲不對");
  const name = cleanVersionName(raw.name, "");
  if (!name) throw new Error("分享資料沒有名稱");
  if (game === "kings") {
    const entries = cleanItems(raw.entries, 80, "template");
    if (!entries.length) throw new Error("這個版本沒有懲罰內容");
    return { v: 1, game, name, entries: entries.map((e) => e.template) };
  }
  const truths = cleanItems(raw.truths, 120, "text").map((e) => e.text);
  const dares = cleanItems(raw.dares, 120, "text").map((e) => e.text);
  if (!truths.length && !dares.length) throw new Error("這個版本沒有題目");
  return { v: 1, game, name, truths, dares };
}

export function decodeDeckShare(input) {
  let text = String(input ?? "").trim();
  const at = text.indexOf("#deckshare=");
  if (at >= 0) text = text.slice(at + 11);
  else if (/^deckshare=/.test(text)) text = text.slice(10);
  text = text.split(/[&\s]/)[0];
  if (!text.startsWith(DECK_SHARE_PREFIX)) throw new Error("這不是國王遊戲或真心話的分享連結");
  if (text.length > 60000) throw new Error("分享內容太大了");
  let raw;
  try {
    raw = JSON.parse(new TextDecoder().decode(fromB64(text.slice(DECK_SHARE_PREFIX.length))));
  } catch {
    throw new Error("分享連結讀不出來");
  }
  return validateDeckShare(raw);
}
