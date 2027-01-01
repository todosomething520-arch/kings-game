// Official content overrides managed from /admin. Only overrides are stored;
// anything missing falls back to the built-in code defaults.
import { normalizeBoard, normalizeSpecialList, normalizeHotPools, defaultBoard, defaultSpecials, defaultDiceToggle, defaultHotPools, cellEffect, SPECIAL_BUILTIN_VERSIONS, FLY_LEVELS } from "./flychess-rules.js";
import { LEVELS, BUILTIN, defaultCustomDeck } from "./deck.js";
import { TOD_LEVELS, TRUTH, DARE, defaultTodDeck } from "./tod-deck.js";
import { OBHOT_NAME, obhotTiers, obhotValidTiers } from "./obhot.js";

export const FLY_OFFICIAL_IDS = [
  "multi-simple", "multi-warm", "multi-hot", "multi-mix", "multi-custom",
  "special-ktv", "special-private", "special-sub", "special-sm", "special-double", "special-trio", "special-mix", "special-custom",
];
export const BALD_OFFICIAL_IDS = [
  "fly:couple-simple", "fly:couple-warm", "fly:couple-hot", "fly:ktv", "fly:private", "fly:sub", "fly:sm", "fly:double", "fly:trio", "fly:couple-mix", "custom",
];
export const DECK_OFFICIAL_IDS = ["lv1", "lv2", "lv3", "lv4", "lv5"];

const SPECIAL_SHORT = Object.fromEntries(SPECIAL_BUILTIN_VERSIONS.map((v) => [v.id, v.name]));
const LEVEL_SHORT = Object.fromEntries(FLY_LEVELS.map((l) => [l.id, l.name]));

export function flyFactoryName(id) {
  if (SPECIAL_SHORT[id]) return SPECIAL_SHORT[id];
  const level = id.replace(/^(multi|special)-/, "");
  return LEVEL_SHORT[level] || id;
}

const BALD_NAMES = {
  "fly:couple-simple": "單純", "fly:couple-warm": "熱情", "fly:couple-hot": "火辣版", "fly:ktv": "KTV版", "fly:private": "私密派對版",
  "fly:sub": "女M版", "fly:sm": "SM版", "fly:double": "雙飛", "fly:trio": "3P版", "fly:couple-mix": "熱門", custom: "自訂",
};

function cleanText(value, max) {
  const text = String(value ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/[<>]/g, "").replace(/\s+/g, " ").trim();
  return [...text].slice(0, max).join("");
}

function cleanName(value) {
  return cleanText(value, 12);
}

function cleanLines(list, max, count) {
  if (!Array.isArray(list)) return null;
  const out = list.map((item) => cleanText(item, max)).filter(Boolean).slice(0, count);
  return out.length ? out : null;
}

function cleanBoard(id, board) {
  if (!Array.isArray(board) || board.length !== 50) return null;
  return normalizeBoard(id, board).map((cell) => {
    const out = { text: cell.text, label: cell.label || "" };
    for (const key of ["back", "forward", "reroll"]) if (Object.hasOwn(cell, key)) out[key] = cell[key];
    return out;
  });
}

function cleanSpecials(id, list) {
  if (!Array.isArray(list)) return null;
  return normalizeSpecialList(list, id).map((sp) => ({ text: sp.text, after: sp.after }));
}

function cleanPools(pools) {
  if (!Array.isArray(pools)) return null;
  return normalizeHotPools(pools).map((tier) => ({ actions: [...tier.actions], parts: [...tier.parts], durations: [...tier.durations] }));
}

function cleanFly(id, raw) {
  if (!raw || typeof raw !== "object") return null;
  const out = {};
  const name = cleanName(raw.name);
  if (name) out.name = name;
  const board = cleanBoard(id, raw.board);
  if (board) out.board = board;
  const specials = cleanSpecials(id, raw.specials);
  if (specials) out.specials = specials;
  if (typeof raw.dice === "boolean") out.dice = raw.dice;
  const pools = cleanPools(raw.pools);
  if (pools) out.pools = pools;
  const suggestions = cleanPools(raw.suggestions);
  if (suggestions) out.suggestions = suggestions;
  return Object.keys(out).length ? out : null;
}

function cleanBald(_id, raw) {
  if (!raw || typeof raw !== "object") return null;
  const out = {};
  const name = cleanName(raw.name);
  if (name) out.name = name;
  const cards = cleanLines(raw.cards, 120, 200);
  if (cards) out.cards = cards;
  return Object.keys(out).length ? out : null;
}

function cleanKings(_id, raw) {
  if (!raw || typeof raw !== "object") return null;
  const out = {};
  const name = cleanText(raw.name, 8);
  if (name) out.name = name;
  const cards = cleanLines(raw.cards, 80, 120);
  if (cards) out.cards = cards;
  return Object.keys(out).length ? out : null;
}

function cleanTruth(_id, raw) {
  if (!raw || typeof raw !== "object") return null;
  const out = {};
  const name = cleanText(raw.name, 8);
  if (name) out.name = name;
  const truths = cleanLines(raw.truths, 120, 120);
  if (truths) out.truths = truths;
  const dares = cleanLines(raw.dares, 120, 120);
  if (dares) out.dares = dares;
  return Object.keys(out).length ? out : null;
}

const SECTIONS = {
  fly: { ids: FLY_OFFICIAL_IDS, clean: cleanFly },
  bald: { ids: BALD_OFFICIAL_IDS, clean: cleanBald },
  kings: { ids: [...DECK_OFFICIAL_IDS, "lv6", "lv7"], clean: cleanKings },
  truth: { ids: [...DECK_OFFICIAL_IDS, "lv6", "lv7"], clean: cleanTruth },
};

// Legacy names used by the original exclusive collection in the official D1 store.
const LEGACY_OBHOT_NAMES = new Set(["OB獨家熱門", "OB獨家精選"]);

function cleanObhotTiers(tiers) {
  if (!Array.isArray(tiers) || tiers.length !== 4) return null;
  const out = tiers.map((t) => cleanLines(t, 200, 200));
  return obhotValidTiers(out) ? out : null;
}

function migrateObhot(input) {
  const src = input && typeof input === "object" ? { ...input } : {};
  const legacy = [
    { game: "flychess", section: "fly", id: "special-mix", key: "fly:ver:special-mix", next: "fly:ver:obhot" },
    { game: "balddice", section: "bald", id: "fly:couple-mix", key: "fly", next: "bald:ver:obhot" },
  ];
  legacy[1].key = "bald:ver:fly:couple-mix";
  const hot = src.obhot && typeof src.obhot === "object" ? { ...src.obhot } : {};
  for (const l of legacy) {
    const old = src[l.section] && src[l.section][l.id];
    if (!old || !LEGACY_OBHOT_NAMES.has(old.name)) continue;
    const cards = l.section === "fly"
      ? (Array.isArray(old.board) ? old.board.map((c) => c && c.text).filter(Boolean) : [])
      : (Array.isArray(old.cards) ? old.cards : []);
    if (!hot[l.game]) hot[l.game] = { name: OBHOT_NAME, tiers: obhotTiers(cards.length ? cards : undefined) };
    // The renamed collection moves to the pinned entry; the former slot returns to its original version.
    src[l.section] = { ...src[l.section] };
    delete src[l.section][l.id];
    for (const field of ["hidden", "locked"]) {
      if (Array.isArray(src[field]) && src[field].includes(l.key)) {
        src[field] = [...new Set([...src[field].filter((x) => x !== l.key), l.next])];
      }
    }
  }
  src.obhot = hot;
  return src;
}

export function emptyOfficial() {
  return { v: 1, fly: {}, bald: {}, kings: {}, truth: {} };
}

export function sanitizeOfficial(input) {
  const src = migrateObhot(input);
  const out = emptyOfficial();
  for (const [game, item] of Object.entries(src.obhot || {})) {
    if (!/^[a-z0-9_-]{1,40}$/i.test(game) || !item || typeof item !== "object") continue;
    const tiers = cleanObhotTiers(item.tiers);
    if (tiers) out.obhot = { ...(out.obhot || {}), [game]: { name: OBHOT_NAME, tiers } };
  }
  for (const [section, spec] of Object.entries(SECTIONS)) {
    const items = src[section] && typeof src[section] === "object" ? src[section] : {};
    for (const id of spec.ids) {
      const clean = spec.clean(id, items[id]);
      if (clean) out[section][id] = clean;
    }
  }
  if (Array.isArray(src.hidden)) {
    const hidden = [...new Set(src.hidden.filter((id) => typeof id === "string" && /^[a-z0-9:_-]{1,80}$/i.test(id)))].slice(0, 200);
    if (hidden.length) out.hidden = hidden;
  }
  if (Array.isArray(src.locked)) {
    const locked = [...new Set(src.locked.filter((id) => typeof id === "string" && /^[a-z0-9:_-]{1,80}$/i.test(id)))].slice(0, 200);
    if (locked.length) out.locked = locked;
  }
  const support = cleanSupportSettings(src.support);
  if (support.line || support.telegram) out.support = support;
  if (typeof src.updatedAt === "string") out.updatedAt = src.updatedAt.slice(0, 40);
  return out;
}

// Replace one section's items. items maps id -> value, or null to restore factory default.
export function applySection(current, section, items) {
  const spec = SECTIONS[section];
  if (!spec) throw new Error("沒有這個分類");
  const next = sanitizeOfficial(current);
  const src = items && typeof items === "object" ? items : {};
  for (const [id, value] of Object.entries(src)) {
    if (!spec.ids.includes(id)) throw new Error("沒有這個版本");
    if (value === null) {
      delete next[section][id];
      continue;
    }
    const clean = spec.clean(id, value);
    if (clean) next[section][id] = clean;
    else delete next[section][id];
  }
  next.updatedAt = new Date().toISOString();
  return next;
}

function boardWithEffects(id, board) {
  return board.map((cell, index) => {
    const effect = cellEffect(id, index, cell);
    const out = { text: cell.text || "", label: cell.label || "", kind: effect.kind, steps: effect.steps || 0 };
    return out;
  });
}

export function factoryDefaults() {
  const fly = {};
  for (const id of FLY_OFFICIAL_IDS) {
    fly[id] = {
      name: flyFactoryName(id),
      board: boardWithEffects(id, normalizeBoard(id, defaultBoard(id))),
      specials: defaultSpecials(id),
      dice: defaultDiceToggle(id),
      pools: defaultHotPools(),
      suggestions: defaultHotPools(),
    };
  }
  const bald = {};
  for (const id of BALD_OFFICIAL_IDS) bald[id] = { name: BALD_NAMES[id] || id };
  const kings = {};
  const truth = {};
  for (const id of DECK_OFFICIAL_IDS) {
    const level = LEVELS.find((l) => l.id === id);
    kings[id] = { name: level?.name || id, cards: BUILTIN.filter((row) => row[0] === id).map((row) => row[2]) };
    const tl = TOD_LEVELS.find((l) => l.id === id);
    truth[id] = { name: tl?.name || id, truths: [...(TRUTH[id] || [])], dares: [...(DARE[id] || [])] };
  }
  for (const level of defaultCustomDeck().levels) kings[level.id] = { name: level.name, cards: level.entries.map((e) => e.template) };
  for (const level of defaultTodDeck().levels) truth[level.id] = { name: level.name, truths: level.truths.map((e) => e.text), dares: level.dares.map((e) => e.text) };
  return { fly, bald, kings, truth };
}

// Customer-service contact settings (LINE official account id, Telegram username).
export function cleanSupportSettings(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  let line = String(src.line ?? "").trim().replace(/^https?:\/\/(www\.)?line\.me\/(R\/ti\/p\/|ti\/p\/)?/i, "");
  try { line = decodeURIComponent(line); } catch {}
  line = line.replace(/^@/, "").replace(/[\/?#].*$/, "");
  let telegram = String(src.telegram ?? "").trim().replace(/^https?:\/\/(www\.)?(t\.me|telegram\.me)\//i, "").replace(/^@/, "").replace(/[\/?#].*$/, "");
  const out = {};
  if (/^[A-Za-z0-9._-]{1,40}$/.test(line)) out.line = "@" + line;
  if (/^[A-Za-z0-9_]{4,32}$/.test(telegram)) out.telegram = telegram;
  return out;
}

export function supportLinks(settings) {
  const s = cleanSupportSettings(settings);
  return {
    line: s.line || "",
    telegram: s.telegram || "",
    lineUrl: s.line ? "https://line.me/R/ti/p/" + s.line : "",
    telegramUrl: s.telegram ? "https://t.me/" + s.telegram : "",
  };
}
