import { migrateBoard, defaultSpecials, normalizeSpecialList, normalizeBoard, normalizeHotPools, normalizeSpecialPunishments, defaultDiceToggle } from "./flychess-rules.js";

export const SHARE_PREFIX_DEFLATE = "1d.";
export const SHARE_PREFIX_PLAIN = "1p.";
export const SHARE_MAX_CHARS = 60000;

function toBase64Url(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text) {
  if (!/^[A-Za-z0-9_-]+$/.test(text)) throw new Error("bad base64");
  const b64 = text.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((text.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

async function pipe(bytes, stream) {
  const writer = stream.writable.getWriter();
  writer.write(bytes).catch(() => {});
  writer.close().catch(() => {});
  const reader = stream.readable.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.length;
    if (total > 400000) throw new Error("too large");
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}

export async function encodeShare(payload) {
  const json = new TextEncoder().encode(JSON.stringify(payload));
  if (typeof CompressionStream === "function") {
    try {
      const packed = await pipe(json, new CompressionStream("deflate-raw"));
      return SHARE_PREFIX_DEFLATE + toBase64Url(packed);
    } catch { /* fall back to plain */ }
  }
  return SHARE_PREFIX_PLAIN + toBase64Url(json);
}

function cleanText(value, max) {
  const text = String(value ?? "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim();
  return [...text].slice(0, max).join("");
}

export function validateShare(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("分享資料格式不對");
  if (raw.v !== 1 && raw.v !== 2) throw new Error("這個分享版本不支援");
  const category = raw.cat === "multi" ? "multi" : raw.cat === "special" ? "special" : null;
  if (!category) throw new Error("分享的類別不對");
  const name = cleanText(raw.name, 12);
  if (!name) throw new Error("分享資料沒有名稱");
  if (!Array.isArray(raw.board) || ![48, 50, 52].includes(raw.board.length)) throw new Error("分享的格子資料不對");
  const modeId = category === "multi" ? "multi-custom" : "special-custom";
  const incoming = raw.board.map((cell) => (cell && typeof cell === "object" ? cell : { text: String(cell ?? "") }));
  const migrated = migrateBoard(modeId, incoming);
  const board = normalizeBoard(modeId, migrated.cells);
  let specials;
  if (raw.v === 2 && Array.isArray(raw.specials)) specials = normalizeSpecialList(raw.specials, modeId);
  else if (migrated.specials) specials = migrated.specials;
  else specials = defaultSpecials(modeId);
  const diceOn = typeof raw.dice === "boolean" ? raw.dice : defaultDiceToggle(modeId);
  return { v: raw.v, cat: category, name, board, dice: diceOn, pools: raw.pools ? normalizeHotPools(raw.pools) : null, specials };
}

export async function decodeShare(input) {
  let text = String(input ?? "").trim();
  const hashAt = text.indexOf("#share=");
  if (hashAt >= 0) text = text.slice(hashAt + 7);
  else if (/^share=/.test(text)) text = text.slice(6);
  text = text.split(/[&#\s]/)[0];
  try { text = decodeURIComponent(text); } catch { /* keep */ }
  if (!text || text.length > SHARE_MAX_CHARS) throw new Error("分享碼不完整或太長");
  let bytes;
  let json;
  try {
    if (text.startsWith(SHARE_PREFIX_DEFLATE)) {
      bytes = fromBase64Url(text.slice(SHARE_PREFIX_DEFLATE.length));
      if (typeof DecompressionStream !== "function") throw new Error("no inflate");
      json = new TextDecoder().decode(await pipe(bytes, new DecompressionStream("deflate-raw")));
    } else if (text.startsWith(SHARE_PREFIX_PLAIN)) {
      json = new TextDecoder().decode(fromBase64Url(text.slice(SHARE_PREFIX_PLAIN.length)));
    } else {
      throw new Error("unknown prefix");
    }
    return validateShare(JSON.parse(json));
  } catch (err) {
    if (err && /分享/.test(err.message)) throw err;
    throw new Error("分享碼無法讀取，可能不完整或已損壞");
  }
}

export function uniqueShareName(name, existingNames) {
  const taken = new Set(existingNames);
  if (!taken.has(name)) return name;
  for (let n = 2; n < 1000; n += 1) {
    const suffix = "(" + n + ")";
    const candidate = [...name].slice(0, 12 - suffix.length).join("") + suffix;
    if (!taken.has(candidate)) return candidate;
  }
  return name + "(2)";
}

export { normalizeSpecialPunishments };
