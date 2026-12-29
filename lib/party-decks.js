// Shared, game-agnostic punishment deck storage.
// Key: party-decks-v1 = { v: 1, decks: [{ id, name, builtin, cards: [] }], active: { [game]: deckId } }
export const PARTY_DECKS_KEY = "party-decks-v1";
export const BUILTIN_DECK_ID = "default";
export const MAX_DECKS = 50;
export const MAX_CARDS = 200;

export function cleanDeckCard(value) {
  const text = String(value ?? "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim();
  return [...text].slice(0, 80).join("");
}

export function cleanDeckName(value, fallback) {
  const text = String(value ?? "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim();
  return text ? [...text].slice(0, 12).join("") : fallback;
}

export function cleanDeckCards(input) {
  if (!Array.isArray(input)) return [];
  return input.map(cleanDeckCard).filter(Boolean).slice(0, MAX_CARDS);
}

export function parseDeckBulk(input) {
  const lines = String(input ?? "").split(/\n/).map((line) => line.replace(/^\s*\d+\s*[\.\)、．]\s*/, "").trim()).map(cleanDeckCard).filter(Boolean);
  if (lines.length < 1 || lines.length > MAX_CARDS) throw new Error("請輸入 1 到 200 張卡片，一張一行");
  return lines;
}

export function formatDeckBulk(cards) {
  return (cards || []).map((text, i) => (i + 1) + ". " + text).join("\n");
}

function builtinEntry(builtinCards, builtinName) {
  return { id: BUILTIN_DECK_ID, name: builtinName || "預設卡組", builtin: true, cards: cleanDeckCards(builtinCards) };
}

function sameCards(a, b) {
  return a.length === b.length && a.every((c, i) => c === b[i]);
}

// Legacy balddice-qingqu-v1: { decks: [{id,name,cards}], activeDeck } or older { deck: [...] }.
export function migrateBaldQingqu(legacy, builtinCards) {
  const src = legacy && typeof legacy === "object" ? legacy : {};
  const decks = [];
  if (Array.isArray(src.decks)) {
    for (const d of src.decks) if (d && typeof d === "object") decks.push({ id: d.id, name: d.name, cards: d.cards });
  } else if (Array.isArray(src.deck)) {
    const cards = cleanDeckCards(src.deck);
    if (cards.length && !sameCards(cards, cleanDeckCards(builtinCards))) decks.push({ id: "deck-legacy", name: "自訂卡組", cards });
  }
  const active = {};
  if (typeof src.activeDeck === "string") active.balddice = src.activeDeck;
  else if (decks.length && !Array.isArray(src.decks)) active.balddice = decks[0].id;
  return { v: 1, decks, active };
}

export function normalizePartyDecks(input, builtinCards, builtinName, extraBuiltins) {
  const src = input && typeof input === "object" ? input : {};
  const builtin = builtinEntry(builtinCards, builtinName);
  const decks = [builtin];
  const seen = new Set([BUILTIN_DECK_ID]);
  for (const extra of Array.isArray(extraBuiltins) ? extraBuiltins : []) {
    if (!extra || !/^(builtin-[a-z0-9-]+|fly:[a-z0-9-]+)$/.test(String(extra.id || "")) || seen.has(extra.id)) continue;
    seen.add(extra.id);
    decks.push({ id: extra.id, name: cleanDeckName(extra.name, "原始卡組"), builtin: true, cards: cleanDeckCards(extra.cards) });
  }
  for (const item of Array.isArray(src.decks) ? src.decks : []) {
    if (!item || typeof item !== "object" || item.builtin) continue;
    const id = String(item.id || "");
    if (!/^deck-[a-z0-9]+$/.test(id) || seen.has(id)) continue;
    seen.add(id);
    decks.push({ id, name: cleanDeckName(item.name, "自訂卡組"), builtin: false, cards: cleanDeckCards(item.cards) });
    if (decks.filter((d) => !d.builtin).length >= MAX_DECKS) break;
  }
  const active = {};
  const rawActive = src.active && typeof src.active === "object" ? src.active : {};
  for (const [game, id] of Object.entries(rawActive)) {
    if (!/^[a-z0-9_-]{1,32}$/i.test(game)) continue;
    active[game] = id === "level" || decks.some((d) => d.id === id) || (typeof id === "string" && /^builtin-[a-z0-9-]+$/.test(id)) ? id : BUILTIN_DECK_ID;
  }
  return { v: 1, decks, active };
}

export function findDeck(store, id) {
  return store.decks.find((d) => d.id === id) || null;
}

export function activeDeckId(store, game, fallbackId) {
  const id = store.active?.[game];
  if (id && findDeck(store, id)) return id;
  if (fallbackId && findDeck(store, fallbackId)) return fallbackId;
  return BUILTIN_DECK_ID;
}

// Cards used by a game. An empty custom deck falls back to the built-in deck.
export function activeDeckCards(store, game) {
  const deck = findDeck(store, activeDeckId(store, game));
  if (deck && !deck.builtin && deck.cards.length) return deck.cards.slice();
  return store.decks[0].cards.slice();
}

export function deckCards(store, id) {
  const deck = findDeck(store, id);
  return deck ? deck.cards.slice() : [];
}

function newId(store) {
  let n = Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
  while (store.decks.some((d) => d.id === "deck-" + n)) n += "x";
  return "deck-" + n;
}

export function uniqueDeckName(name, store, exceptId) {
  const taken = new Set(store.decks.filter((d) => d.id !== exceptId).map((d) => d.name));
  if (!taken.has(name)) return name;
  for (let i = 2; i < 1000; i += 1) {
    const suffix = "(" + i + ")";
    const cand = [...name].slice(0, 12 - suffix.length).join("") + suffix;
    if (!taken.has(cand)) return cand;
  }
  return name;
}

export function addDeck(store, name, cards) {
  const next = structuredClone(store);
  const id = newId(next);
  next.decks.push({ id, name: uniqueDeckName(cleanDeckName(name, "自訂卡組"), next), builtin: false, cards: cleanDeckCards(cards) });
  return { store: next, id };
}

export function renameDeck(store, id, name) {
  const next = structuredClone(store);
  const deck = findDeck(next, id);
  if (!deck || deck.builtin) return next;
  const clean = cleanDeckName(name, deck.name);
  if (clean !== deck.name) deck.name = uniqueDeckName(clean, next, id);
  return next;
}

export function removeDeck(store, id) {
  const next = structuredClone(store);
  const deck = findDeck(next, id);
  if (!deck || deck.builtin) return next;
  next.decks = next.decks.filter((d) => d.id !== id);
  for (const game of Object.keys(next.active)) if (next.active[game] === id) next.active[game] = BUILTIN_DECK_ID;
  return next;
}

export function setDeckCards(store, id, cards) {
  const next = structuredClone(store);
  const deck = findDeck(next, id);
  if (deck && !deck.builtin) deck.cards = cleanDeckCards(cards);
  return next;
}

export function selectDeck(store, game, id) {
  const next = structuredClone(store);
  if (findDeck(next, id)) next.active[game] = id;
  return next;
}
