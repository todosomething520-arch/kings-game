// Single source of truth for all party games, their modes, levels, player limits, and rules.
// Both the Express server (visibility, locks, unlocks, personal decks) and the browser
// (unified GameShell menu/setup/rules + MyDeck editor + Admin UI) read from this registry.

import { OBHOT_ID, OBHOT_NAME, OBHOT_ITEMS } from "./obhot.js";

export const GAME_REGISTRY = [
  {
    id: "kings",
    name: "國王遊戲",
    eyebrow: "手機開局 · 不用下載",
    title: "誰是國王",
    menuLines: ["國王一聲令下，群臣無人敢違抗。", "系統隨機點名兩位群臣，一做一接。", "完成聖旨，或略過罰喝一杯，再回朝待命。"],
    lede: "每人秘密抽一張牌。國王對號碼下成人懲罰，揭曉之前，沒人知道中招的是誰。",
    fine: "僅限 18 歲以上。可以跳過，也可以喝酒代替。",
    contentShape: "lines",
    hasLevels: true,
    modes: [
      { id: "solo", label: "單機同一支手機", desc: "大家圍著同一支手機輪流看牌" },
      { id: "create", label: "線上開房", desc: "開房產生代碼或 QR 邀請朋友", visKey: "kings:create" },
      { id: "join", label: "加入房間", desc: "輸入朋友的房間代碼加入", visKey: "kings:join" },
    ],
    players: { min: 3, max: 12, countPills: [3, 4, 5, 6, 7, 8], defaultCount: 3, genders: false, defaults: ["阿光", "小雨", "豆子"] },
    levels: [
      { id: "lv1", tag: "Lv1", name: "微醺破冰", visId: "kings:level:lv1", section: "kings", official: true, heat: 1 },
      { id: "lv2", tag: "Lv2", name: "曖昧", visId: "kings:level:lv2", section: "kings", official: true, heat: 2 },
      { id: "lv3", tag: "Lv3", name: "親密", visId: "kings:level:lv3", section: "kings", official: true, heat: 3 },
      { id: "lv4", tag: "Lv4", name: "火辣", visId: "kings:level:lv4", section: "kings", official: true, heat: 4 },
      { id: "lv5", tag: "Lv5", name: "極限", visId: "kings:level:lv5", section: "kings", official: true, heat: 5 },
      { id: "lv6", tag: "Lv6", name: "自訂一", official: false, legacy: true, heat: 6 },
      { id: "lv7", tag: "Lv7", name: "自訂二", official: false, legacy: true, heat: 7 },
    ],
    customIdRe: /^kv-[a-z0-9]{1,20}$/,
    rules: [
      "每人秘密抽一張牌，只有抽到王冠的是國王，其餘人拿到號碼。",
      "國王挑選等級與懲罰，只點號碼、不點人名。",
      "公布命令後再揭曉被點到的是誰。不想做隨時可以跳過或喝酒代替。",
    ],
    hint: "選好玩法、等級與玩家，按「開始遊戲」就能馬上發牌；下次會自動記住你的設定。",
  },
  {
    id: "truth",
    name: "真心話大冒險",
    eyebrow: "真心話大冒險",
    title: "下一題，誰來抽",
    menuLines: ["拉霸一轉，看看這輪輪到誰。", "真心話還是大冒險，由你自己選。", "不想說、不想做，可以換一題或罰喝一杯。"],
    lede: "隨機抽人或依序輪流。抽到的人自己選真心話、大冒險，或讓系統幫你選。",
    fine: "不想做隨時可以略過或罰喝一杯。",
    contentShape: "truth-dare",
    hasLevels: true,
    modes: [
      { id: "solo", label: "單機同一支手機", desc: "在同一支手機上輪流抽題" },
      { id: "create", label: "線上開房", desc: "開房產生代碼或 QR 邀請朋友", visKey: "truth:create" },
      { id: "join", label: "加入房間", desc: "輸入朋友的房間代碼加入", visKey: "truth:join" },
    ],
    players: { min: 2, max: 12, countPills: [2, 3, 4, 5, 6, 7, 8], defaultCount: 3, genders: false, defaults: ["阿光", "小雨", "豆子"] },
    levels: [
      { id: "lv1", tag: "Lv1", name: "微醺破冰", visId: "truth:level:lv1", section: "truth", official: true, heat: 1 },
      { id: "lv2", tag: "Lv2", name: "曖昧", visId: "truth:level:lv2", section: "truth", official: true, heat: 2 },
      { id: "lv3", tag: "Lv3", name: "親密", visId: "truth:level:lv3", section: "truth", official: true, heat: 3 },
      { id: "lv4", tag: "Lv4", name: "火辣", visId: "truth:level:lv4", section: "truth", official: true, heat: 4 },
      { id: "lv5", tag: "Lv5", name: "極限", visId: "truth:level:lv5", section: "truth", official: true, heat: 5 },
      { id: "lv6", tag: "Lv6", name: "自訂一", official: false, legacy: true, heat: 6 },
      { id: "lv7", tag: "Lv7", name: "自訂二", official: false, legacy: true, heat: 7 },
    ],
    customIdRe: /^tv-[a-z0-9]{1,20}$/,
    rules: [
      "系統隨機抽人或依序輪流點名一位玩家。",
      "被抽到的人選「真心話」、「大冒險」或「幫我選」。",
      "題庫抽完會自動重新洗牌，不想回答可以略過或罰喝一杯。",
    ],
    hint: "選好玩法、等級與玩家，按「開始遊戲」直接開抽；下次會自動沿用上次設定。",
  },
  {
    id: "flychess",
    name: "飛行棋",
    eyebrow: "飛行棋",
    title: "派對飛行棋",
    menuLines: ["擲出骰子，沿著棋盤前進。", "踩到任務格，就接受格子上的挑戰。", "先繞完一圈回到終點的人獲勝。"],
    lede: "50 格派對任務棋盤，支援情趣與特殊主題，搭配對象骰與四骰互動。",
    fine: "僅限 18 歲以上。對方說停就停，不想做可略過或罰喝一杯。",
    contentShape: "board-50",
    hasLevels: true,
    modes: [
      { id: "solo", label: "單機同一支手機", desc: "同桌輪流擲骰走棋盤" },
      { id: "create", label: "線上開房", desc: "開房產生代碼或 QR 邀請朋友", visKey: "flychess:create" },
      { id: "join", label: "加入房間", desc: "輸入朋友的房間代碼加入", visKey: "flychess:join" },
    ],
    players: { min: 2, max: 10, countPills: [2, 3, 4, 5, 6, 7, 8], defaultCount: 4, genders: true, defaults: ["玩家1", "玩家2", "玩家3", "玩家4"] },
    levels: [
      { id: "multi-simple", tag: "Lv1", name: "單純", category: "multi", visId: "fly:ver:multi-simple", section: "fly", official: true, heat: 1 },
      { id: "multi-warm", tag: "Lv2", name: "熱情", category: "multi", visId: "fly:ver:multi-warm", section: "fly", official: true, heat: 2 },
      { id: "multi-hot", tag: "Lv3", name: "火辣", category: "multi", visId: "fly:ver:multi-hot", section: "fly", official: true, heat: 4 },
      { id: "multi-mix", tag: "Lv4", name: "熱門", category: "multi", visId: "fly:ver:multi-mix", section: "fly", official: true, heat: 5 },
      { id: "multi-custom", tag: "Lv5", name: "情趣自訂", category: "multi", official: false, legacy: true, heat: 6 },
      { id: "special-ktv", tag: "特殊1", name: "KTV版", category: "special", visId: "fly:ver:special-ktv", section: "fly", official: true, heat: 3 },
      { id: "special-private", tag: "特殊2", name: "私密派對版", category: "special", visId: "fly:ver:special-private", section: "fly", official: true, heat: 4 },
      { id: "special-sub", tag: "特殊3", name: "女M版", category: "special", visId: "fly:ver:special-sub", section: "fly", official: true, heat: 4 },
      { id: "special-sm", tag: "特殊4", name: "SM版", category: "special", visId: "fly:ver:special-sm", section: "fly", official: true, heat: 5 },
      { id: "special-double", tag: "特殊5", name: "雙飛", category: "special", visId: "fly:ver:special-double", section: "fly", official: true, heat: 5 },
      { id: "special-trio", tag: "特殊6", name: "3P版", category: "special", visId: "fly:ver:special-trio", section: "fly", official: true, heat: 5 },
      { id: "special-mix", tag: "特殊7", name: "特殊熱門", category: "special", visId: "fly:ver:special-mix", section: "fly", official: true, heat: 5 },
      { id: "special-custom", tag: "特殊自訂", name: "特殊自訂", category: "special", official: false, legacy: true, heat: 6 },
    ],
    customIdRe: /^(multi|special)-v-[a-z0-9]{1,24}$/,
    rules: [
      "輪流擲骰子前進，停在任務格就執行該格內容或擲四骰。",
      "格子支援「前進N格」「後退N格」「重搖一次」等效果，也可在專屬題庫一次編輯 50 格。",
      "先抵達第 50 格終點者獲勝。任何任務對方說停就停。",
    ],
    hint: "選好玩法、等級棋盤與玩家性別，按「開始遊戲」立刻開局。",
  },
  {
    id: "balddice",
    name: "光頭骰子",
    eyebrow: "光頭骰子",
    title: "盲公骰・單面骰子",
    menuLines: ["六顆單面骰，光頭就是零點。", "搖出最低點數的人，接受這一張處罰卡。", "也可以玩彩池積分或自由搖骰碗。"],
    lede: "6 顆單面骰，每顆只有一面有點數，其餘五面是光頭。支援情趣處罰、彩池積分與自由搖骰。",
    fine: "純派對遊戲，不涉及金錢。不想做可略過或罰喝一杯。",
    contentShape: "lines",
    hasLevels: true,
    modes: [
      { id: "qingqu", label: "情趣模式", desc: "搖出最低點數者接受該等級處罰卡", visKey: "bald:mode:qingqu", usesLevels: true },
      { id: "pool", label: "經典彩池積分", desc: "點數對戰彩池，無處罰題庫", visKey: "bald:mode:pool", usesLevels: false },
      { id: "free", label: "自由搖骰碗", desc: "純單機搖骰碗，無處罰題庫", visKey: "bald:mode:free", usesLevels: false },
    ],
    players: { min: 2, max: 10, countPills: [2, 3, 4, 5, 6, 7, 8], defaultCount: 4, genders: true, defaults: ["玩家1", "玩家2", "玩家3", "玩家4"] },
    levels: [
      { id: "fly:couple-simple", tag: "Lv1", name: "單純", visId: "bald:ver:fly:couple-simple", section: "bald", official: true, heat: 1 },
      { id: "fly:couple-warm", tag: "Lv2", name: "熱情", visId: "bald:ver:fly:couple-warm", section: "bald", official: true, heat: 2 },
      { id: "fly:couple-hot", tag: "Lv3", name: "火辣版", visId: "bald:ver:fly:couple-hot", section: "bald", official: true, heat: 4 },
      { id: "fly:couple-mix", tag: "Lv4", name: "熱門", visId: "bald:ver:fly:couple-mix", section: "bald", official: true, heat: 5 },
      { id: "fly:ktv", tag: "Lv5", name: "KTV版", visId: "bald:ver:fly:ktv", section: "bald", official: true, heat: 3 },
      { id: "fly:private", tag: "Lv6", name: "私密派對版", visId: "bald:ver:fly:private", section: "bald", official: true, heat: 4 },
      { id: "fly:sub", tag: "Lv7", name: "女M版", visId: "bald:ver:fly:sub", section: "bald", official: true, heat: 4 },
      { id: "fly:sm", tag: "Lv8", name: "SM版", visId: "bald:ver:fly:sm", section: "bald", official: true, heat: 5 },
      { id: "fly:double", tag: "Lv9", name: "雙飛", visId: "bald:ver:fly:double", section: "bald", official: true, heat: 5 },
      { id: "fly:trio", tag: "Lv10", name: "3P版", visId: "bald:ver:fly:trio", section: "bald", official: true, heat: 5 },
      { id: "custom", tag: "自訂", name: "自訂", official: false, legacy: true, heat: 6 },
    ],
    customIdRe: /^bv-[a-z0-9]{1,24}$/,
    rules: [
      "6 顆骰子中，第 N 顆只有一面是 N 點，其餘五面空白（光頭）。",
      "情趣模式：每輪最低點者抽處罰卡（或擲四骰），全光頭直接喝一杯。",
      "經典彩池：低於彩池拿點數、高於彩池補差額、剛好等於彩池或 21 點大滿貫通殺。",
    ],
    hint: "情趣模式可選處罰等級與玩家性別；經典彩池與自由搖骰不需要選等級。",
  },
];

// Every game with levels automatically gets the same pinned official collection.
export function pinSharedLevels(config) {
  if (!config) return config;
  if (config.hasLevels === false || config.obhot === false) return config;
  config.levels = (config.levels || []).filter((l) => !l.shared && l.id !== OBHOT_ID);
  const visId = config.id === "flychess" ? "fly:ver:" + OBHOT_ID
    : config.id === "balddice" ? "bald:ver:" + OBHOT_ID
    : config.id + ":level:" + OBHOT_ID;
  const section = config.id === "flychess" ? "fly" : config.id === "balddice" ? "bald" : config.id;
  config.levels.unshift({
    id: OBHOT_ID, tag: "置頂", name: OBHOT_NAME, visId, section, official: true,
    heat: 1, pinned: true, shared: true, ...(config.id === "flychess" ? { category: "multi" } : {}),
    defaultCards: [...OBHOT_ITEMS], defaultTruths: [...OBHOT_ITEMS], defaultDares: [...OBHOT_ITEMS],
  });
  return config;
}
for (const g of GAME_REGISTRY) pinSharedLevels(g);

export function gameById(id) {
  return GAME_REGISTRY.find((g) => g.id === id) || null;
}

export function levelById(gameId, levelId) {
  const g = gameById(gameId);
  return g ? g.levels.find((l) => l.id === levelId) || null : null;
}

export function isValidGameLevel(gameId, levelId) {
  const g = gameById(gameId);
  if (!g) return false;
  const id = String(levelId || "");
  if (g.levels.some((l) => l.id === id)) return true;
  return Boolean(g.customIdRe && g.customIdRe.test(id));
}

export function lockKeyFor(gameId, levelId) {
  const level = levelById(gameId, levelId);
  return level && level.official && level.visId ? level.visId : null;
}

export function registerGame(config) {
  if (!config || !config.id) throw new Error("game config needs id");
  pinSharedLevels(config);
  const idx = GAME_REGISTRY.findIndex((g) => g.id === config.id);
  if (idx >= 0) GAME_REGISTRY[idx] = config;
  else GAME_REGISTRY.push(config);
  return config;
}
