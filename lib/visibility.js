import { ICON_LINKS } from "./seo.js";
import { GAME_REGISTRY, lockKeyFor } from "./game-registry.js";
import { FLY_OFFICIAL_IDS, BALD_OFFICIAL_IDS, DECK_OFFICIAL_IDS, flyFactoryName } from "./official-content.js";
import { LEVELS } from "./deck.js";
import { TOD_LEVELS } from "./tod-deck.js";

const BALD_NAMES = {
  "fly:couple-simple": "單純", "fly:couple-warm": "熱情", "fly:couple-hot": "火辣版", "fly:ktv": "KTV版", "fly:private": "私密派對版",
  "fly:sub": "女M版", "fly:sm": "SM版", "fly:double": "雙飛", "fly:trio": "3P版", "fly:couple-mix": "熱門",
};
const online = (game) => [
  { id: game + ":create", name: "線上開房" },
  { id: game + ":join", name: "用房間代碼加入" },
];

export const VISIBILITY_GROUPS = [
  { key: "games", title: "遊戲", items: [
    { id: "game:kings", name: "國王遊戲" },
    { id: "game:truth", name: "真心話大冒險" },
    { id: "game:flychess", name: "飛行棋" },
    { id: "game:balddice", name: "光頭骰子" },
    { id: "game:share", name: "遊戲分享區" },
  ] },
  { key: "bald-modes", title: "光頭骰子模式", items: [
    { id: "bald:mode:qingqu", name: "情趣模式" },
    { id: "bald:mode:pool", name: "經典彩池積分" },
    { id: "bald:mode:free", name: "自由搖骰碗" },
    ...BALD_OFFICIAL_IDS.filter((id) => id !== "custom").map((id) => ({ id: "bald:ver:" + id, name: "情趣模式・" + BALD_NAMES[id], section: "bald", contentId: id })),
  ] },
  { key: "fly", title: "飛行棋", items: [
    { id: "fly:cat:multi", name: "情趣類別" },
    { id: "fly:cat:special", name: "特殊類別" },
    ...online("flychess"),
    ...[["classic", "經典傳統飛行棋"], ["love", "戀愛版"], ["plus", "進階版"], ["pro", "高級版"]].map(([id, name]) => ({ id: "fly:legacy:" + id, name: "經典玩法・" + name })),
    ...FLY_OFFICIAL_IDS.filter((id) => !id.endsWith("-custom")).map((id) => ({
      id: "fly:ver:" + id,
      name: (id.startsWith("special-") ? "特殊・" : "情趣・") + flyFactoryName(id),
      section: "fly", contentId: id,
    })),
  ] },
  { key: "kings", title: "國王遊戲", items: [
    ...online("kings"),
    ...DECK_OFFICIAL_IDS.map((id, i) => ({ id: "kings:level:" + id, name: "Lv" + (i + 1) + " " + LEVELS.find((l) => l.id === id).name, section: "kings", contentId: id })),
  ] },
  { key: "truth", title: "真心話大冒險", items: [
    ...online("truth"),
    ...DECK_OFFICIAL_IDS.map((id, i) => ({ id: "truth:level:" + id, name: "Lv" + (i + 1) + " " + TOD_LEVELS.find((l) => l.id === id).name, section: "truth", contentId: id })),
  ] },
];
for (const g of GAME_REGISTRY) {
  const gamesGroup = VISIBILITY_GROUPS.find((x) => x.key === "games");
  if (gamesGroup && !gamesGroup.items.some((i) => i.id === "game:" + g.id)) {
    gamesGroup.items.push({ id: "game:" + g.id, name: g.name });
  }
  const existingIds = new Set(VISIBILITY_GROUPS.flatMap((x) => x.items.map((i) => i.id)));
  const pinned = (g.levels || []).find((l) => l.pinned && l.official && l.visId);
  const home = VISIBILITY_GROUPS.find((x) => x.key === (g.id === "flychess" ? "fly" : g.id === "balddice" ? "bald-modes" : g.id));
  if (pinned && home && !home.items.some((i) => i.id === pinned.visId)) {
    home.items.unshift({ id: pinned.visId, name: pinned.name, section: pinned.section, contentId: pinned.id, game: g.id, pinned: true });
  }
  const extraItems = (g.levels || [])
    .filter((l) => l.official && l.visId && !existingIds.has(l.visId) && !(l.pinned && home))
    .map((l) => ({ id: l.visId, name: (l.tag ? l.tag + " " : "") + l.name, section: l.section || g.id, contentId: l.id, game: g.id }));
  if (extraItems.length) {
    VISIBILITY_GROUPS.push({ key: g.id, title: g.name, items: extraItems });
  }
}

export const VISIBILITY_IDS = new Set(VISIBILITY_GROUPS.flatMap((g) => g.items.map((i) => i.id)));
export const LOCKABLE_IDS = new Set(
  VISIBILITY_GROUPS.flatMap((g) => g.items.filter((i) => i.section).map((i) => i.id))
);
export const LOCKED_MESSAGE = "即將開放解鎖";

export function cleanLocked(input) {
  return Array.isArray(input) ? [...new Set(input.filter((id) => typeof id === "string" && LOCKABLE_IDS.has(id)))] : [];
}

export function levelLockKey(game, level) {
  const key = lockKeyFor(game, level);
  return key && LOCKABLE_IDS.has(key) ? key : null;
}

export function cleanHidden(input) {
  return Array.isArray(input) ? [...new Set(input.filter((id) => typeof id === "string" && VISIBILITY_IDS.has(id)))] : [];
}

export function flyVisibilityKeys(id) {
  id = String(id || "");
  const keys = [];
  if (["classic", "love", "plus", "pro"].includes(id)) return ["fly:legacy:" + id];
  if (id.startsWith("multi-") || id === "obhot") keys.push("fly:cat:multi");
  else if (id.startsWith("special-")) keys.push("fly:cat:special");
  if (VISIBILITY_IDS.has("fly:ver:" + id)) keys.push("fly:ver:" + id);
  return keys;
}

export const MESSAGE = "準備中，敬請期待";
export function preparingPage() {
  return '<!doctype html><html lang="zh-Hant-TW"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>準備中，敬請期待 · OB-PARTY GAME</title>'
    + '<meta name="robots" content="noindex, follow" />' + ICON_LINKS + '<style>body{margin:0;background:#09060f;color:#f4eef8;font-family:-apple-system,BlinkMacSystemFont,"Noto Sans TC",sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:24px;box-sizing:border-box}main{text-align:center;max-width:420px}h1{font-size:1.8rem}p{color:#cbbfd8;line-height:1.6}a{display:inline-block;margin-top:16px;padding:12px 22px;border:1px solid #ffffff40;border-radius:12px;color:#ffd166;text-decoration:none}</style></head>'
    + '<body><main data-testid="hidden-game"><p>OB-PARTY GAME</p><h1>準備中，敬請期待</h1><p>這個內容還在準備，開放後就能遊玩。</p><a href="/">回派對大廳</a></main></body></html>';
}
