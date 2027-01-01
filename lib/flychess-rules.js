import { FLY_TASKS } from "./flychess-tasks.js";
import { OBHOT_ID, OBHOT_NAME, OBHOT_ITEMS, obhotTiers, obhotValidTiers, obhotCreate, obhotDraw } from "./obhot.js";
import { FLY_BOARDS } from "./flychess-boards.js";
import { FLY_CATEGORIES, FLY_LEVELS, FLY_LEVEL_MODES, FLY_LEVEL_BOARDS } from "./flychess-modes.js";

export { FLY_TASKS, FLY_BOARDS, FLY_CATEGORIES, FLY_LEVELS };

Object.assign(FLY_BOARDS, FLY_LEVEL_BOARDS);

// PLA-17: every spiral board has 50 regular cells. Append two non-explicit cells matching each board's tone.
const EXTRA_CELLS = {
  simple: ["和大家一起比一個大愛心，停三秒。", "抵達終點！和大家擊掌慶祝，說一句「謝謝大家」。"],
  warm: ["對你選的人說一句今天最想說的稱讚。", "抵達終點！和你選的人擊掌，一起說「玩得開心」。"],
  hot: ["和你選的人對視五秒，誰先笑就稱讚對方。對方說停就停。", "抵達終點！和你選的人輕輕擁抱慶祝。對方說停就停。"],
  mix: ["第 3 段：和大家一起倒數，抽一位對象說一句稱讚。", "抵達終點！第 3 段：擲動作＋對象＋部位＋時數四骰抽處罰"],
  custom: ["自訂第 49 格，點一下就能修改。", "自訂第 50 格，點一下就能修改。"],
  love: ["牽起對方的手，說一句甜蜜的話。對方說停就停。", "完成一次浪漫告白，對方說停就停。"],
  plus: ["和對方一起擺一個勝利姿勢拍照。", "勝利者指令互動3分鐘"],
  pro: ["和對方擊掌，說一句只有你們懂的暗號。", "抱緊對方，用只有你們聽得見的聲音說一句挑戰。對方說停就停。"],
  sub: ["替主人倒一杯飲料，並說「請慢用」。", "替主人按摩後腰二十秒。對方說停就停。"],
  sm: ["勝者指定對方做一個搞怪表情。", "勝者可提出一個願望由對方執行"],
  double: ["兩位同伴一起對落子者說一句稱讚。", "隔著衣服，兩位同伴輪流輕拍落子者的肩。對方說停就停。"],
  trio: ["兩位同伴一起對落子者比一個愛心。", "隔著衣服，兩位同伴輪流輕拍落子者的背。對方說停就停。"],
  private: ["指定兩人互相說一句稱讚。", "指定兩人互相按摩後腰二十秒。對方說停就停。"],
  ktv: ["唱一句歌給大家聽。", "聽從勝者吩咐完成指定任務"],
};
function extraTone(id) {
  const m = id.match(/-(simple|warm|hot|mix|custom)$/);
  if (m) return m[1];
  return EXTRA_CELLS[id] ? id : "love";
}
for (const [id, board] of Object.entries(FLY_BOARDS)) {
  if (!Array.isArray(board) || board.length !== 48) continue;
  const texts = EXTRA_CELLS[extraTone(id)];
  const last = board[47];
  board.push({ r: 5, c: 3, text: texts[0], label: "", back: 0, forward: 0, reroll: false });
  board.push({ r: 6, c: 3, text: texts[1], label: "", back: 0, forward: 0, reroll: false });
  void last;
}
export const FLY_REGULAR_CELLS = 50;


export const SPIRAL_ROWS = 10;
export const SPIRAL_COLS = 8;
export const SPIRAL_FINISH = 47;

export const FLY_MODES = [
  { id: "classic", name: "經典模式", icon: "✈️", tag: "經典", min: 2, max: 4, defaults: ["玩家一", "玩家二", "玩家三", "玩家四"], hint: "規則跟純粹，適合多人輪流對戰", tasks: false },
  { id: "love", name: "飛行棋-戀愛版", icon: "💗", tag: "雙人", min: 2, max: 2, defaults: ["帥哥", "美女"], hint: "一步一心動，把曖昧玩出火花", tasks: true, banner: "情侶任務" },
  { id: "plus", name: "飛行棋-進階版", icon: "💕", tag: "雙人", min: 2, max: 2, defaults: ["帥哥", "美女"], hint: "二人世界，曖昧越滾越熱", tasks: true, banner: "進階任務" },
  { id: "pro", name: "飛行棋-高級版", icon: "🔥", tag: "雙人", min: 2, max: 2, defaults: ["帥哥", "美女"], hint: "高能雙人局，放飛心情", tasks: true, banner: "高級任務" },
  { id: "sub", name: "飛行棋-女M版", icon: "🎀", tag: "雙人", min: 2, max: 2, defaults: ["主人", "女M"], hint: "角色扮演，指令停在安全範圍", tasks: true, banner: "女M任務" },
  { id: "sm", name: "飛行棋-SM版", icon: "⛓️", tag: "雙人", min: 2, max: 2, defaults: ["主人", "奴"], hint: "指令與回應，對方說停就停", tasks: true, banner: "SM任務", purpleBack: true },
  { id: "double", name: "飛行棋-雙飛版", icon: "✨", tag: "三人", min: 3, max: 3, defaults: ["帥哥", "妲己", "魅魔"], hint: "三人輪流，互動慢慢升溫", tasks: true, banner: "雙飛任務" },
  { id: "trio", name: "飛行棋-3P版", icon: "💋", tag: "三人", min: 3, max: 3, defaults: ["彥祖", "美女", "于晏"], hint: "三人同樂，玩笑停在界線內", tasks: true, banner: "3P任務" },
  { id: "private", name: "飛行棋-私密派對版", icon: "🌙", tag: "四人", min: 2, max: 10, defaults: ["先生", "小姐", "才子", "佳人"], hint: "兩對同伴，交叉互動升溫", tasks: true, banner: "私密任務" },
  { id: "ktv", name: "飛行棋-KTV版", icon: "🎤", tag: "派對", min: 2, max: 10, defaults: ["玩家一", "玩家二", "玩家三", "玩家四"], hint: "包廂唱歌、乾杯、貼身小挑戰", tasks: true, banner: "KTV任務", noSpecial: true },
  ...FLY_LEVEL_MODES,
];

const BACK_CELLS = { 4: 2, 11: 2, 18: 3, 25: 2, 33: 2, 40: 3 };
const FORWARD_CELLS = { 8: 2, 15: 2, 22: 2, 29: 3, 36: 2, 43: 2 };

export function hasPartnerDice(modeId) {
  const mode = modeById(modeId);
  const id = mode.baseMode || mode.id;
  return id === "trio" || id.startsWith("trio-") || id === "private" || mode.category === "multi";
}

export const HOT_TIERS = [
  {
    index: 0,
    name: "第 1 段",
    range: "1–17 格",
    subtitle: "微醺暖身",
    actions: ["揉", "捏", "拍打", "愛撫", "親"],
    parts: ["脖子", "胸部", "屁股", "大腿內側"],
    durations: ["10下", "15下", "15秒", "30秒"],
  },
  {
    index: 1,
    name: "第 2 段",
    range: "18–33 格",
    subtitle: "熱情升溫",
    actions: ["揉", "捏", "拍打", "愛撫", "親"],
    parts: ["熱狗/海鮮", "奶奶", "屁屁"],
    durations: ["10下", "20下", "30秒", "1分鐘"],
  },
  {
    index: 2,
    name: "第 3 段",
    range: "34–50 格",
    subtitle: "火辣高潮",
    actions: ["女在上", "狗狗", "正常", "側身"],
    parts: ["XX", "咬咬"],
    durations: ["20下", "30下", "1分鐘", "2分鐘"],
  },
];

export const HOT_SUGGESTIONS = {
  actions: ["揉", "捏", "拍打", "愛撫", "親"],
  parts: ["脖子", "胸部", "屁股", "大腿內側"],
  durations: ["10下", "15下", "15秒", "30秒"],
  tiers: [
    { actions: ["揉", "捏", "拍打", "愛撫", "親"], parts: ["脖子", "胸部", "屁股", "大腿內側"], durations: ["10下", "15下", "15秒", "30秒"] },
    { actions: ["揉", "捏", "拍打", "愛撫", "親"], parts: ["熱狗/海鮮", "奶奶", "屁屁"], durations: ["10下", "20下", "30秒", "1分鐘"] },
    { actions: ["女在上", "狗狗", "正常", "側身"], parts: ["XX", "咬咬"], durations: ["20下", "30下", "1分鐘", "2分鐘"] },
  ],
};

export function hotSuggestionsForTier(tierIndex) {
  const idx = Math.min(2, Math.max(0, Number(tierIndex) || 0));
  return HOT_SUGGESTIONS.tiers[idx];
}

export function resetHotDraftTier(pools, specials, tab) {
  const nextPools = normalizeHotPools(pools).map((tier) => ({
    actions: [...tier.actions],
    parts: [...tier.parts],
    durations: [...tier.durations],
  }));
  let nextSpecials = normalizeSpecialPunishments(specials);
  const index = Number(tab);
  if (index === 3) {
    nextSpecials = normalizeSpecialPunishments(null);
  } else if (index >= 0 && index <= 2) {
    const base = defaultHotPools()[index];
    nextPools[index] = { actions: [...base.actions], parts: [...base.parts], durations: [...base.durations] };
  }
  return { pools: nextPools, specials: nextSpecials };
}

export function isHotDiceMode(modeId) {
  return Boolean(modeById(modeId).hotDice);
}

export function hotTierForCell(cellIndex) {
  const idx = Math.max(0, Math.min(49, Number(cellIndex) || 0));
  if (idx <= 16) return 0;
  if (idx <= 32) return 1;
  return 2;
}

export function defaultHotPools() {
  return HOT_TIERS.map((tier) => ({
    actions: [...tier.actions],
    parts: [...tier.parts],
    durations: [...tier.durations],
  }));
}

export function parseHotItems(input) {
  const raw = Array.isArray(input) ? input : String(input ?? "").split(/[\n、,，]+/);
  return raw
    .map((item) => String(item ?? "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim())
    .map((item) => [...item].slice(0, 24).join(""))
    .filter(Boolean)
    .slice(0, 40);
}

export function normalizeHotPools(input) {
  const fallback = defaultHotPools();
  const list = Array.isArray(input) ? input : [];
  return fallback.map((base, index) => {
    const raw = list[index] || {};
    const actions = parseHotItems(raw.actions);
    const parts = parseHotItems(raw.parts);
    const durations = parseHotItems(raw.durations);
    return {
      actions: actions.length ? actions : base.actions,
      parts: parts.length ? parts : base.parts,
      durations: durations.length ? durations : base.durations,
    };
  });
}

export function rollHotDice(game, which = "all", poolsInput, picks = {}) {
  if (!diceActive(game)) throw new Error("這一局沒有開啟四骰");
  if (game.status !== "task" || !game.task) throw new Error("現在沒有進行中的處罰任務");
  const specialCell = Number.isInteger(game.task.special) && game.task.special >= 0;
  const locked = game.task.punishMode === "destiny" || game.task.punishMode === "chance";
  if (!locked && picks && (picks.punishMode === "destiny" || picks.punishMode === "chance")) {
    game.task.punishMode = picks.punishMode;
  }
  if (specialCell && game.task.punishMode !== "chance" && game.task.punishMode !== "destiny") game.task.punishMode = "destiny";
  if (which === "mode") return game.task.hotResult || null;
  if (!specialCell && game.task.punishMode !== "destiny" && game.task.punishMode !== "chance") throw new Error("請先選擇天意或機率");
  const pools = normalizeHotPools(poolsInput || game.hotPools);
  game.hotPools = pools;
  const tier = diceTierForCell(game, game.task.cell);
  const tierPool = pools[tier];
  const moverIndex = Number.isInteger(game.lastMoverIndex) ? game.lastMoverIndex : game.turn;
  const moverName = game.players[moverIndex]?.nickname || game.task.playerName;
  const targets = eligibleTargets(game);

  const prev = game.task.hotResult || {};
  const needAll = which === "all";

  let action = prev.action;
  let actionFace = prev.actionFace;
  if (needAll || which === "action" || !action) {
    const idx = Number.isInteger(picks.action)
      ? Math.abs(picks.action) % tierPool.actions.length
      : Math.floor(Math.random() * tierPool.actions.length);
    action = tierPool.actions[idx];
    actionFace = (idx % 6) + 1;
  }

  const options = hotTargetOptions(game);
  let targetIndex = prev.targetIndex;
  let targetName = prev.targetName;
  let targetFace = prev.targetFace;
  let targetKind = prev.targetKind || "one";
  let targetIndexes = Array.isArray(prev.targetIndexes) ? prev.targetIndexes : (Number.isInteger(prev.targetIndex) ? [prev.targetIndex] : []);
  const prevValid = targetIndexes.length > 0 && options.some((opt) => opt.kind === targetKind && targetIndexes.every((i) => opt.indices.includes(i)) && (targetKind !== "allOpp" || targetIndexes.length === opt.indices.length) && (targetKind !== "two" || targetIndexes.length === 2) && (targetKind !== "three" || targetIndexes.length === 3));
  if (!options.length) {
    targetIndex = null;
    targetName = null;
    targetFace = 1;
    targetKind = "one";
    targetIndexes = [];
  } else if (needAll || which === "target" || !prevValid) {
    const slot = Number.isInteger(picks.target)
      ? Math.abs(picks.target) % options.length
      : Math.floor(Math.random() * options.length);
    const opt = options[slot];
    targetKind = opt.kind;
    if (opt.kind === "two") targetIndexes = opt.pool.length === 2 ? [...opt.pool] : pickDistinct(opt.pool, 2);
    else if (opt.kind === "three") targetIndexes = opt.pool.length === 3 ? [...opt.pool] : pickDistinct(opt.pool, 3);
    else targetIndexes = [...opt.indices];
    targetIndex = targetIndexes[0];
    targetFace = (slot % 6) + 1;
    targetName = hotTargetLabel(game, targetKind, targetIndexes);
  } else {
    targetName = hotTargetLabel(game, targetKind, targetIndexes);
  }

  let part = prev.part;
  let partFace = prev.partFace;
  if (needAll || which === "part" || !part) {
    const idx = Number.isInteger(picks.part)
      ? Math.abs(picks.part) % tierPool.parts.length
      : Math.floor(Math.random() * tierPool.parts.length);
    part = tierPool.parts[idx];
    partFace = (idx % 6) + 1;
  }

  let duration = prev.duration;
  let durationFace = prev.durationFace;
  if (needAll || which === "duration" || !duration || !tierPool.durations.includes(duration)) {
    const idx = Number.isInteger(picks.duration)
      ? Math.abs(picks.duration) % tierPool.durations.length
      : Math.floor(Math.random() * tierPool.durations.length);
    duration = tierPool.durations[idx];
    durationFace = (idx % 6) + 1;
  }

  const sentence = options.length ? `${moverName} 對 ${targetName} 的 ${part} 執行「${action}」× ${duration}` : NO_TARGET_HINT;
  game.task.hotResult = {
    tier,
    moverIndex,
    moverName,
    action,
    actionFace,
    targetIndex,
    targetName,
    targetFace,
    targetKind,
    targetIndexes,
    part,
    partFace,
    duration,
    durationFace,
    sentence,
    punishMode: game.task.punishMode,
  };
  const special = Number.isInteger(game.task.special) ? game.task.special : -1;
  if (special >= 0) {
    const text = (game.task.contentTask || game.task.swappedTask) ? game.task.text : (game.specials?.[special]?.text || DEFAULT_SPECIAL_PUNISHMENTS[special] || "");
    game.task.hotResult.special = special;
    game.task.hotResult.sentence = options.length ? `${moverName} 對 ${targetName}：⭐ ${text} × ${duration}` : NO_TARGET_HINT;
  } else if (game.task.punishMode === "destiny" && options.length) {
    game.task.hotResult.sentence = `${moverName} 對 ${targetName} 執行「${game.task.text}」× ${duration}`;
  }
  return game.task.hotResult;
}

export const FLY_MAX_PLAYERS = 10;
export const NO_TARGET_HINT = "無符合條件對象（請調整性別禁止設定）";

export function normalizeGender(value, fallback = "M") {
  if (value === "F" || value === "女" || value === "female") return "F";
  if (value === "M" || value === "男" || value === "male") return "M";
  return fallback;
}

export function defaultGender(modeId, index) {
  const mode = modeById(modeId);
  if (mode.category === "trio" || mode.id === "trio" || mode.id === "double") return ["M", "F", "M"][index] || (index % 2 ? "F" : "M");
  return index % 2 ? "F" : "M";
}

export function genderMark(gender) {
  return gender === "F" ? "♀" : "♂";
}

export function canResizePlayers(modeId) {
  const mode = modeById(modeId);
  if (mode.id === "classic") return false;
  return mode.category === "multi" || mode.category === "special" || mode.id === "private" || mode.id === "ktv";
}

export function normalizePairingRules(input) {
  return {
    forbidMM: Boolean(input?.forbidMM),
    forbidMF: Boolean(input?.forbidMF),
    forbidFF: Boolean(input?.forbidFF),
    multi: Boolean(input?.multi),
  };
}

export function pairingAllowed(a, b, rules) {
  const r = normalizePairingRules(rules);
  const ga = normalizeGender(a);
  const gb = normalizeGender(b);
  if (ga === "M" && gb === "M") return !r.forbidMM;
  if (ga === "F" && gb === "F") return !r.forbidFF;
  return !r.forbidMF;
}

export function setPlayerGenders(game, genders) {
  if (!game?.players || !Array.isArray(genders)) return game;
  game.players.forEach((player, index) => {
    if (genders[index] == null) return;
    player.gender = normalizeGender(genders[index], player.gender || defaultGender(game.mode, index));
  });
  return game;
}

export function setPairingRules(game, rules) {
  if (!game) return game;
  game.pairingRules = normalizePairingRules(rules);
  return game;
}

function moverIndexOf(game) {
  return Number.isInteger(game.lastMoverIndex) ? game.lastMoverIndex : game.turn;
}

function genderOf(game, index) {
  return game.players[index]?.gender || defaultGender(game.mode, index);
}

export function hotTargetOptions(game) {
  const eligible = eligibleTargets(game);
  const options = eligible.map((index) => ({ kind: "one", indices: [index] }));
  const rules = normalizePairingRules(game.pairingRules);
  if (!rules.multi || game.players.length < 3) return options;
  if (eligible.length >= 2) options.push({ kind: "two", indices: eligible, pool: eligible });
  if (eligible.length >= 3) options.push({ kind: "three", indices: eligible, pool: eligible });
  if (eligible.length >= 2) options.push({ kind: "all", indices: eligible.slice(), pool: eligible });
  return options;
}

function pickDistinct(pool, count, random) {
  const list = [...pool];
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor((typeof random === "function" ? random() : Math.random()) * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list.slice(0, count).sort((a, b) => a - b);
}

export function hotTargetLabel(game, kind, indices) {
  const names = indices.map((i) => game.players[i]?.nickname || "").filter(Boolean).join("、");
  if (kind === "two") return `兩位（${names}）`;
  if (kind === "three") return `三位（${names}）`;
  if (kind === "all" || kind === "allOpp") return `所有人（${names}）`;
  return names;
}

export function eligibleTargets(game) {
  const mover = moverIndexOf(game);
  const moverGender = game.players[mover]?.gender || defaultGender(game.mode, mover);
  return partnerPool(game).filter((index) => pairingAllowed(moverGender, game.players[index].gender || defaultGender(game.mode, index), game.pairingRules));
}

function nextPlayerId(game) {
  let n = game.players.length;
  while (game.players.some((p) => p.id === "x" + n)) n += 1;
  return "x" + n;
}

export function addFlyPlayer(game, nickname, gender) {
  if (!game || game.kind !== "spiral") throw new Error("這個模式不能增減玩家");
  if (!canResizePlayers(game.mode)) throw new Error("只有多人與特殊可以增減玩家");
  if (game.players.length >= FLY_MAX_PLAYERS) throw new Error("最多 10 位玩家");
  const index = game.players.length;
  const name = cleanFlyName(nickname, "玩家" + (index + 1));
  game.players.push({
    id: nextPlayerId(game),
    nickname: name,
    gender: normalizeGender(gender, defaultGender(game.mode, index)),
    color: index % FLY_MAX_PLAYERS,
    pos: 0,
  });
  return game;
}

export function removeFlyPlayer(game, index) {
  if (!game || game.kind !== "spiral") throw new Error("這個模式不能增減玩家");
  if (!canResizePlayers(game.mode)) throw new Error("只有多人與特殊可以增減玩家");
  if (game.players.length <= 2) throw new Error("至少保留 2 位玩家");
  const at = Number(index);
  if (!Number.isInteger(at) || at < 0 || at >= game.players.length) throw new Error("找不到這位玩家");
  const removed = game.players[at];
  game.players.splice(at, 1);
  game.players.forEach((player, i) => { player.color = i % FLY_MAX_PLAYERS; });
  if (game.turn > at) game.turn -= 1;
  if (game.turn >= game.players.length) game.turn = 0;
  if (Number.isInteger(game.lastMoverIndex)) {
    if (game.lastMoverIndex === at) game.lastMoverIndex = game.turn;
    else if (game.lastMoverIndex > at) game.lastMoverIndex -= 1;
  }
  if (game.task && game.task.playerId === removed.id) {
    game.task = null;
    game.reroll = false;
    game.status = "roll";
    game.log = "輪到 " + game.players[game.turn].nickname + " 擲骰。";
  } else if (game.task?.hotResult) {
    game.task.hotResult = null;
  }
  if (game.partner) game.partner = null;
  if (game.winnerId === removed.id) game.winnerId = null;
  return game;
}

// ===== 特殊 category versions (built-in six + user versions) =====
export const SPECIAL_BUILTIN_VERSIONS = [
  { id: "special-ktv", name: "KTV版", baseMode: "ktv", emoji: "🎤" },
  { id: "special-private", name: "私密派對版", baseMode: "private", emoji: "🌙" },
  { id: "special-sub", name: "女M版", baseMode: "sub", emoji: "🎀" },
  { id: "special-sm", name: "SM版", baseMode: "sm", emoji: "⛓️" },
  { id: "special-double", name: "雙飛", baseMode: "double", emoji: "✨" },
  { id: "special-trio", name: "3P版", baseMode: "trio", emoji: "💋" },
];
const SPECIAL_VERSION_BASES = ["ktv", "private", "sub", "sm", "double", "trio", "special-custom"];
const SPECIAL_CATEGORY = FLY_CATEGORIES.find((c) => c.id === "special");

export function cleanVersionName(value, fallback = "新版本") {
  const text = String(value ?? "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim();
  return text ? [...text].slice(0, 12).join("") : fallback;
}

export function isCustomSpecialVersionId(id) {
  return typeof id === "string" && /^(special|multi)-v-[a-z0-9]{1,24}$/.test(id);
}

export function customVersionCategory(id) {
  return typeof id === "string" && id.startsWith("multi-v-") ? "multi" : "special";
}

export function defaultSpecialVersions() {
  return { renames: {}, hidden: [], custom: [], multi: { custom: [] } };
}

function normalizeCustomList(list, category) {
  const out = [];
  const seen = new Set();
  for (const item of Array.isArray(list) ? list : []) {
    if (!item || !isCustomSpecialVersionId(item.id) || customVersionCategory(item.id) !== category || seen.has(item.id)) continue;
    seen.add(item.id);
    const fallbackBase = category === "multi" ? "multi-custom" : "special-custom";
    out.push({
      id: item.id,
      name: cleanVersionName(item.name),
      baseMode: typeof item.baseMode === "string" && FLY_BOARDS[item.baseMode] ? item.baseMode : fallbackBase,
      emoji: typeof item.emoji === "string" && item.emoji ? [...item.emoji].slice(0, 2).join("") : "🎲",
    });
    if (out.length >= 30) break;
  }
  return out;
}

export function categoryVersions(store, category) {
  const cfg = normalizeSpecialVersions(store);
  return category === "multi" ? cfg.multi : { custom: cfg.custom };
}

export function withCategoryVersions(store, category, cfg) {
  const next = normalizeSpecialVersions(store);
  const list = normalizeCustomList(cfg && cfg.custom, category);
  if (category === "multi") next.multi = { custom: list };
  else next.custom = list;
  return next;
}

// Accepts the legacy flat shape ({ renames, hidden, custom }) as the 特殊 list,
// or the per-category shape ({ custom, multi: { custom } }).
export function normalizeSpecialVersions(input) {
  const src = input && typeof input === "object" && !Array.isArray(input) ? input : {};
  const out = defaultSpecialVersions();
  out.multi = { custom: normalizeCustomList(src.multi && src.multi.custom, "multi") };
  // Built-in versions are fixed originals: stored renames/hidden flags are ignored.
  out.custom = normalizeCustomList(src.custom, "special");
  return out;
}

export function specialVersionList(input, includeHidden = false) {
  const cfg = normalizeSpecialVersions(input);
  const builtins = SPECIAL_BUILTIN_VERSIONS
    .filter((v) => includeHidden || !cfg.hidden.includes(v.id))
    .map((v) => ({ ...v, builtin: true, hidden: false }));
  return [...builtins, ...cfg.custom.map((v) => ({ ...v, builtin: false, hidden: false }))];
}

export function multiVersionList(store) {
  return normalizeSpecialVersions(store).multi.custom.map((v) => ({ ...v, builtin: false, hidden: false }));
}

export function renameSpecialVersion(input, id, name) {
  const cfg = normalizeSpecialVersions(input);
  const clean = cleanVersionName(name, "");
  if (!clean) return cfg;
  if (SPECIAL_BUILTIN_VERSIONS.some((v) => v.id === id)) return cfg;
  {
    const item = [...cfg.custom, ...cfg.multi.custom].find((v) => v.id === id);
    if (item) item.name = clean;
  }
  return cfg;
}

export function removeSpecialVersion(input, id) {
  const cfg = normalizeSpecialVersions(input);
  if (SPECIAL_BUILTIN_VERSIONS.some((v) => v.id === id)) return cfg;
  {
    cfg.custom = cfg.custom.filter((v) => v.id !== id);
    cfg.multi.custom = cfg.multi.custom.filter((v) => v.id !== id);
  }
  return cfg;
}

export function addSpecialVersion(input, name, id, baseMode = "special-custom") {
  const cfg = normalizeSpecialVersions(input);
  if (typeof id === "string" && id.startsWith("multi-v-")) {
    if (cfg.multi.custom.some((v) => v.id === id)) return cfg;
    cfg.multi.custom.push({ id, name: cleanVersionName(name), baseMode: "multi-custom", emoji: "🎲" });
    return cfg;
  }
  const vid = id || ("special-v-" + Math.random().toString(36).slice(2, 10));
  if (!isCustomSpecialVersionId(vid)) throw new Error("版本代碼不對");
  if (cfg.custom.some((v) => v.id === vid)) return cfg;
  cfg.custom.push({ id: vid, name: cleanVersionName(name), baseMode: SPECIAL_VERSION_BASES.includes(baseMode) ? baseMode : "special-custom", emoji: "🎲" });
  return cfg;
}

function specialVersionMode(id, versions) {
  const store = versions === undefined ? currentSpecialVersions : versions;
  const multi = customVersionCategory(id) === "multi" && id.startsWith("multi-v-");
  const list = multi ? multiVersionList(store) : specialVersionList(store, true);
  let v = list.find((item) => item.id === id);
  if (!v && isCustomSpecialVersionId(id)) v = { id, name: "自訂版本", baseMode: multi ? "multi-custom" : "special-custom", emoji: "🎲" };
  if (!v) return null;
  const base = FLY_MODES.find((m) => m.id === v.baseMode) || {};
  const catInfo = multi ? FLY_CATEGORIES.find((c) => c.id === "multi") : SPECIAL_CATEGORY;
  return {
    id: v.id,
    name: (multi ? "情趣・" : "特殊・") + v.name,
    icon: v.emoji || "🎲",
    tag: multi ? "情趣" : "特殊",
    category: multi ? "multi" : "special",
    level: "version",
    min: catInfo.min,
    max: catInfo.max,
    defaults: [...catInfo.defaults],
    hint: base.hint || "特殊版本",
    tasks: true,
    banner: v.name + "任務",
    legacy: [v.baseMode],
    baseMode: v.baseMode,
    noSpecial: Boolean(base.noSpecial),
    purpleBack: Boolean(base.purpleBack),
    lobby: true,
  };
}

FLY_MODES.push({
  ...FLY_LEVEL_MODES.find((m) => m.id === "multi-simple"),
  id: OBHOT_ID, name: OBHOT_NAME, icon: "🔥", tag: "OB", category: "multi",
  hint: "從恥度 Lv1 開始，每 15 格可選擇升級", banner: OBHOT_NAME, hotDice: false, noSpecial: true, legacy: [],
});
FLY_BOARDS[OBHOT_ID] = FLY_BOARDS["multi-simple"].map((c, i) => ({ ...c, text: OBHOT_ITEMS[i], label: "", back: 0, forward: 0, reroll: false }));

export function modeById(id, versions) {
  const found = FLY_MODES.find((mode) => mode.id === id);
  if (found) return found;
  if (typeof id === "string" && (id.startsWith("special-") || id.startsWith("multi-v-"))) {
    const v = specialVersionMode(id, versions === undefined ? currentSpecialVersions : versions);
    if (v) return v;
  }
  return FLY_MODES[0];
}

let currentSpecialVersions = defaultSpecialVersions();
export function setSpecialVersions(input) {
  currentSpecialVersions = normalizeSpecialVersions(input);
  return currentSpecialVersions;
}
export function getSpecialVersions() {
  return currentSpecialVersions;
}

export function boardSourceMode(modeId) {
  const mode = modeById(modeId);
  return mode.baseMode || mode.id;
}

// ===== 四骰 on/off per mode/version =====
export function defaultDiceToggle(modeId) {
  return isHotDiceMode(modeId);
}

export function normalizeDiceToggles(input) {
  const out = {};
  if (input && typeof input === "object" && !Array.isArray(input)) {
    for (const [key, value] of Object.entries(input)) {
      if (/^[a-z0-9-]{1,40}$/.test(key) && typeof value === "boolean") out[key] = value;
    }
  }
  return out;
}

export function diceToggleFor(modeId, toggles) {
  if (modeId === OBHOT_ID) return false;
  const all = normalizeDiceToggles(toggles);
  return Object.hasOwn(all, modeId) ? all[modeId] : defaultDiceToggle(modeId);
}

// Only spiral boards have punishment cells and four-dice settings.
export function flyWizardSteps(game) {
  if (!game || game.kind !== "spiral" || !Array.isArray(game.board)) return [[1, "① 玩家設定"]];
  return [[1, "① 玩家設定"], [2, "② 四骰設定"], [3, "③ 格子處罰設定"]];
}

export function diceActive(game) {
  if (!game || game.kind !== "spiral") return false;
  if (game.mode === OBHOT_ID) return false;
  return typeof game.diceOn === "boolean" ? game.diceOn : defaultDiceToggle(game.mode);
}

export function diceTierForCell(game, cellIndex) {
  const spot = pathSpot(game, cellIndex);
  const reg = spot && spot.reg >= 0 ? spot.reg : (spot ? Math.max(0, spot.after - 1) : (Number(cellIndex) || 0));
  return hotTierForCell(reg);
}

export const HOT_SPECIAL_CELLS = [17, 33];
export const HOT_FINISH = 49;
export const DEFAULT_SPECIAL_PUNISHMENTS = [
  "中場特別處罰：選一位對象深情對視 15 秒，並大聲說出他／她的三個優點。對方說停就停。",
  "終極特別處罰：由全場指定一個動作與一位對象，完成互動。對方說停就停。",
];
export const MAX_SPECIALS = 12;

function cleanSpecialText(value, fallback) {
  const text = String(value ?? "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim();
  return text ? [...text].slice(0, 80).join("") : fallback;
}

export function defaultSpecials(modeId) {
  const mode = modeById(modeId);
  const base = mode.baseMode || mode.id;
  if (!isHotDiceMode(mode.id) && !isHotDiceMode(base)) return [];
  return [
    { text: DEFAULT_SPECIAL_PUNISHMENTS[0], after: 17 },
    { text: DEFAULT_SPECIAL_PUNISHMENTS[1], after: 32 },
  ];
}

// Accepts new [{text, after}] or legacy [text, text] (熱門 milestones after 17 and 32).
export function normalizeSpecialList(input, modeId) {
  if (input == null) return defaultSpecials(modeId);
  if (!Array.isArray(input)) return defaultSpecials(modeId);
  if (input.length && input.every((item) => typeof item === "string")) {
    const legacy = normalizeSpecialPunishments(input);
    return legacy.map((text, i) => ({ text, after: i === 0 ? 17 : 32 }));
  }
  if (!input.length) return [];
  const out = [];
  for (const item of input) {
    if (!item || typeof item !== "object") continue;
    const after = Math.round(Number(item.after));
    out.push({
      text: cleanSpecialText(item.text, "特別處罰：由大家指定一個任務。對方說停就停。"),
      after: Number.isFinite(after) ? Math.min(49, Math.max(1, after)) : 17,
    });
    if (out.length >= MAX_SPECIALS) break;
  }
  return out;
}

export function normalizeSpecialPunishments(input) {
  const list = Array.isArray(input) ? input : [];
  return DEFAULT_SPECIAL_PUNISHMENTS.map((fallback, i) => {
    const raw = list[i] && typeof list[i] === "object" ? list[i].text : list[i];
    return cleanSpecialText(raw, fallback);
  });
}

function regularCoords() {
  return FLY_BOARDS.love.map((cell) => ({ row: cell.r, col: cell.c }));
}

const SPECIAL_SLOTS = (() => {
  const occ = new Set(regularCoords().map((c) => c.row + "," + c.col));
  const slots = [];
  for (let r = 0; r < 10; r += 1) for (let c = 0; c < 8; c += 1) if (!occ.has(r + "," + c)) slots.push({ row: r, col: c });
  return slots;
})();

function placeSpecials(specials) {
  const coords = regularCoords();
  const used = new Set();
  return specials.map((sp) => {
    const a = coords[Math.max(0, Math.min(coords.length - 1, sp.after - 1))];
    const b = coords[Math.max(0, Math.min(coords.length - 1, sp.after))] || a;
    let best = null;
    let bestScore = Infinity;
    for (const slot of SPECIAL_SLOTS) {
      const key = slot.row + "," + slot.col;
      if (used.has(key)) continue;
      const da = Math.abs(slot.row - a.row) + Math.abs(slot.col - a.col);
      const db = Math.abs(slot.row - b.row) + Math.abs(slot.col - b.col);
      const score = da + db + (da === 0 || db === 0 ? 5 : 0);
      if (score < bestScore) { bestScore = score; best = slot; }
    }
    if (!best) best = SPECIAL_SLOTS[0];
    used.add(best.row + "," + best.col);
    return { row: best.row, col: best.col };
  });
}

export function buildFlyPath(specials) {
  const coords = regularCoords();
  const list = Array.isArray(specials) ? specials : [];
  const spots = placeSpecials(list);
  const path = [];
  coords.forEach((coord, reg) => {
    path.push({ row: coord.row, col: coord.col, kind: "cell", reg, special: -1 });
    list.forEach((sp, si) => {
      if (sp.after === reg + 1) path.push({ row: spots[si].row, col: spots[si].col, kind: "special", reg: -1, special: si, after: sp.after });
    });
  });
  return path.map((cell, index) => ({ ...cell, index }));
}

export function gamePath(game) {
  if (!game || game.kind !== "spiral") return buildFlyPath([]);
  if (!game._path || game._pathKey !== JSON.stringify(game.specials || [])) {
    game._path = buildFlyPath(game.specials || []);
    game._pathKey = JSON.stringify(game.specials || []);
  }
  return game._path;
}

export function pathSpot(game, pos) {
  if (!game || game.kind !== "spiral") return null;
  return gamePath(game)[pos] || null;
}

export function spiralPath(modeId, specials) {
  const list = specials === undefined ? defaultSpecials(modeId) : normalizeSpecialList(specials, modeId);
  return buildFlyPath(list);
}

export function hotOriginalIndex(cellIndex) {
  return Number(cellIndex) || 0;
}

export function hotSpecialIndex(cellIndex) {
  return -1;
}

export function pathSpecialIndex(game, pos) {
  const spot = pathSpot(game, pos);
  return spot && spot.kind === "special" ? spot.special : -1;
}

export function pathRegularNumber(game, pos) {
  const spot = pathSpot(game, pos);
  if (!spot) return (Number(pos) || 0) + 1;
  if (spot.reg >= 0) return spot.reg + 1;
  return spot.after;
}

export function finishIndex(modeId, game) {
  if (game && game.kind === "spiral") return gamePath(game).length - 1;
  return buildFlyPath(defaultSpecials(modeId)).length - 1;
}


function boardMeta(modeId, cell) {
  const mode = boardSourceMode(modeById(modeId).id);
  let idx = cell;
  if (isHotDiceMode(mode)) {
    idx = hotOriginalIndex(cell);
    if (idx < 0) return { back: 0, forward: 0, reroll: false, label: "", text: "" };
  }
  return (FLY_BOARDS[mode] || FLY_BOARDS.love)[idx] || { back: 0, forward: 0, reroll: false, label: "", text: "" };
}

function hasCellEffect(cell) {
  return Boolean(cell && typeof cell === "object" && (Object.hasOwn(cell, "back") || Object.hasOwn(cell, "forward") || Object.hasOwn(cell, "reroll")));
}

function effectSteps(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(6, Math.max(1, Math.round(n)));
}

export function effectLabel(kind, steps) {
  if (kind === "forward") return "前進" + steps + "格";
  if (kind === "back") return "後退" + steps + "格";
  if (kind === "reroll") return "重搖一次";
  return "";
}

export function cellEffect(modeId, index, cell) {
  if (isHotDiceMode(modeId) && hotSpecialIndex(index) >= 0) return { kind: "task", steps: 0, custom: true };
  if (hasCellEffect(cell)) {
    const back = effectSteps(cell.back), forward = effectSteps(cell.forward);
    if (back) return { kind: "back", steps: back, custom: true };
    if (forward) return { kind: "forward", steps: forward, custom: true };
    if (cell.reroll === true) return { kind: "reroll", steps: 0, custom: true };
    return { kind: "task", steps: 0, custom: true };
  }
  const mode = modeById(modeId);
  if (!mode.tasks || mode.noSpecial) return { kind: "task", steps: 0, custom: false };
  const meta = boardMeta(modeId, index);
  if (meta.back) return { kind: "back", steps: meta.back, custom: false };
  if (meta.forward) return { kind: "forward", steps: meta.forward, custom: false };
  if (meta.reroll) return { kind: "reroll", steps: 0, custom: false };
  return { kind: "task", steps: 0, custom: false };
}

export function makeCellEffect(kind, steps, text, previousLabel = "") {
  const n = effectSteps(steps) || 1;
  if (kind === "back" || kind === "forward" || kind === "reroll") {
    const label = effectLabel(kind, n);
    return { text: label, label, back: kind === "back" ? n : 0, forward: kind === "forward" ? n : 0, reroll: kind === "reroll" };
  }
  const clean = String(text ?? "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim();
  return { text: [...(clean || "說出一件你今天開心的事。")].slice(0, 80).join(""), label: [...String(previousLabel || "")].slice(0, 8).join(""), back: 0, forward: 0, reroll: false };
}

export function parseCellEffect(input) {
  const raw = String(input ?? "").replace(/^\s*\d+[\.\)、]\s*/, "").trim();
  if (/^(重搖一次|重搖|再擲一次|重骰一次)$/.test(raw)) return { kind: "reroll", steps: 0 };
  const m = raw.match(/^(前進|後退|退)\s*(\d+)\s*(?:格|步)?$/);
  if (m) return { kind: m[1] === "前進" ? "forward" : "back", steps: effectSteps(m[2]) || 1 };
  return { kind: "task", steps: 0 };
}

export function parseCellLine(input) {
  const effect = parseCellEffect(input);
  const raw = String(input ?? "").replace(/^\s*\d+[\.\)、]\s*/, "").trim();
  return makeCellEffect(effect.kind, effect.steps, raw);
}

export function specialKind(modeId, cell, board) {
  const mode = modeById(modeId);
  if (board && hasCellEffect(board[cell])) return cellEffect(modeId, cell, board[cell]).kind;
  if (!mode.tasks || mode.noSpecial) return "task";
  const meta = boardMeta(modeId, cell);
  if (meta.back) return "back";
  if (meta.forward) return "forward";
  if (meta.reroll) return "reroll";
  return "task";
}

export function specialStep(modeId, cell, board) {
  if (board && hasCellEffect(board[cell])) return cellEffect(modeId, cell, board[cell]).steps;
  const meta = boardMeta(modeId, cell);
  return meta.back || meta.forward || 0;
}

export function defaultLabel(modeId, cell) {
  return boardMeta(modeId, cell).label || "";
}

function hotPresetText(modeId, orig) {
  const cat = modeById(modeId).category || "couple";
  const tier = orig <= 16 ? "simple" : orig <= 31 ? "warm" : "hot";
  const src = FLY_BOARDS[`${cat}-${tier}`] || FLY_BOARDS.love;
  return src[orig]?.text || "";
}

export function hotDefaultBoard(modeId) {
  return defaultBoard(modeId);
}

function regularDefault(modeId) {
  const board = FLY_BOARDS[modeId] || FLY_BOARDS.love;
  if (!isHotDiceMode(modeId)) return board.map((cell) => ({ text: cell.text, label: cell.label || "" }));
  return board.map((cell, orig) => {
    const special = Boolean(cell.back || cell.forward || cell.reroll);
    const text = special ? (cell.text || "") : hotPresetText(modeId, orig);
    return { text, label: special ? (cell.label || "") : "" };
  });
}

export function defaultBoard(modeId) {
  if (modeById(modeId).baseMode) modeId = modeById(modeId).baseMode;
  return regularDefault(modeId).map(({ text, label }) => ({ text, label: label || "" }));
}

export function parseBulkTasks(input) {
  const lines = String(input ?? "").split(/\n/).map((line) => line.replace(/^\s*\d+[\.\)、]\s*/, "").trim()).filter(Boolean);
  if (lines.length !== 50) throw new Error("要剛好 50 行，一格一行");
  return lines.map((text) => [...text.replace(/[<>]/g, "")].slice(0, 80).join(""));
}

export function parseBulkDraft(input, count) {
  const lines = String(input ?? "").split(/\n/).map((line) => line.replace(/^\s*\d+[\.\)、]\s*/, "").trim()).filter(Boolean);
  const clean = lines.map((text) => [...text.replace(/[<>]/g, "")].slice(0, 80).join(""));
  return { texts: clean.slice(0, count), given: clean.length, mismatch: clean.length !== count };
}

export function formatBulkTasks(board, modeId) {
  return board.map((cell, index) => {
    let text = cell.text;
    if (modeId) {
      const effect = cellEffect(modeId, index, cell);
      if (effect.kind !== "task") text = effectLabel(effect.kind, effect.steps);
    } else if (hasCellEffect(cell)) {
      if (cell.back) text = effectLabel("back", cell.back);
      else if (cell.forward) text = effectLabel("forward", cell.forward);
      else if (cell.reroll) text = effectLabel("reroll");
    }
    return (index + 1) + ". " + text;
  }).join("\n");
}

function isLegacyHotPath(board) {
  if (!Array.isArray(board) || board.length !== 50) return false;
  return [17, 33].some((i) => board[i] && (/特別處罰/.test(String(board[i].label || "")) || /特別處罰/.test(String(board[i].text || ""))));
}

export function migrateBoard(modeId, input) {
  if (input && !Array.isArray(input) && Array.isArray(input.cells)) input = input.cells;
  if (!Array.isArray(input)) return { cells: null, specials: null };
  let specials = null;
  let cells = input;
  if (isLegacyHotPath(input)) {
    specials = [17, 33].map((i, k) => ({ text: cleanSpecialText(input[i]?.text, DEFAULT_SPECIAL_PUNISHMENTS[k]), after: k === 0 ? 17 : 32 }));
    cells = input.filter((_, i) => i !== 17 && i !== 33);
  }
  const legacy48 = cells.length === 48;
  if (cells.length === 48) {
    const base = modeById(modeId).baseMode || modeId;
    const src = FLY_BOARDS[base] || FLY_BOARDS.love;
    cells = [...cells, { text: src[48].text, label: "" }, { text: src[49].text, label: "" }];
  }
  return { cells, specials, legacy48 };
}

export function normalizeBoard(modeId, input) {
  const fallback = defaultBoard(modeId);
  const migrated = migrateBoard(modeId, input);
  input = migrated.cells;
  if (!Array.isArray(input)) return fallback;
  if (migrated.legacy48) {
    input = input.map((raw, index) => {
      if (!raw) return raw;
      const label = String(raw.label || "");
      if (/^[一二三]段抽獎$/.test(label) || /^第 \d 段/.test(String(raw.text || ""))) return fallback[index];
      return raw;
    });
  }
  return fallback.map((cell, index) => {
    const raw = input[index] || {};
    const text = String(raw.text ?? cell.text).replace(/[<>]/g, "").replace(/\s+/g, " ").trim();
    const label = String(raw.label ?? cell.label).replace(/[<>]/g, "").trim();
    if (hasCellEffect(raw)) {
      const effect = cellEffect(modeId, index, raw);
      if (effect.kind !== "task") return makeCellEffect(effect.kind, effect.steps, text);
      return makeCellEffect("task", 0, text || cell.text, label);
    }
    return {
      text: [...(text || cell.text)].slice(0, 80).join(""),
      label: [...label].slice(0, 8).join(""),
    };
  });
}

function cloneBoard(board) {
  return board.map((cell) => ({ ...cell, text: cell.text, label: cell.label }));
}

export function setObhotBoardTiers(game, tiers) {
  if (game && game.mode === OBHOT_ID && obhotValidTiers(tiers)) {
    game.obhotTiers = tiers.map((t) => [...t]);
    const flat = tiers.flat();
    // Keep a 50-cell neutral board: tasks are drawn when a player lands.
    game.board = game.board.map((c) => ({ ...c, text: "抽題", label: "", back: 0, forward: 0, reroll: false }));
    return flat;
  }
  return null;
}

export function createSpiralGame(players, modeId, board, hotPools) {
  const mode = modeById(modeId);
  if (mode.id === OBHOT_ID) {
    const source = Array.isArray(board) && board.length ? board.map((c) => typeof c === "string" ? c : String(c?.text || "")).filter(Boolean) : OBHOT_ITEMS;
    const g = buildSpiralGame(players, modeId, OBHOT_ITEMS.map((text) => ({ text, label: "", back: 0, forward: 0, reroll: false })), hotPools);
    g.specials = [];
    g.diceOn = false;
    g.obhot = obhotCreate();
    setObhotBoardTiers(g, obhotTiers(source));
    return g;
  }
  return buildSpiralGame(players, modeId, board, hotPools);
}

function buildSpiralGame(players, modeId, board, hotPools) {
  const mode = modeById(modeId);
  return {
    kind: "spiral",
    mode: mode.id,
    players: players.map((player, index) => ({ id: player.id, nickname: player.nickname, gender: normalizeGender(player.gender, defaultGender(mode.id, index)), color: index % FLY_MAX_PLAYERS, pos: 0 })),
    pairingRules: normalizePairingRules(null),
    turn: 0,
    dice: 0,
    status: "roll",
    winnerId: null,
    task: null,
    board: normalizeBoard(mode.id, board),
    hotPools: normalizeHotPools(hotPools),
    specials: (() => {
      const legacy = migrateBoard(mode.id, board).specials;
      if (hotPools && !Array.isArray(hotPools) && Array.isArray(hotPools.specials)) return normalizeSpecialList(hotPools.specials, mode.id);
      if (legacy) return legacy;
      return defaultSpecials(mode.id);
    })(),
    diceOn: defaultDiceToggle(mode.id),
    lastMove: null,
    log: "擲骰後直接前進。",
  };
}

export function applySpecialPunishments(game, specials) {
  if (!game || game.kind !== "spiral") return game;
  if (game.mode === OBHOT_ID) { game.specials = []; game._path = null; return game; }
  game.specials = normalizeSpecialList(specials, game.mode);
  game._path = null;
  return game;
}

export function pathStep(game, pos, delta) {
  const path = gamePath(game);
  return Math.max(0, Math.min(path.length - 1, pos + delta));
}

function chainSpecial(game, player) {
  const hops = [];
  for (let step = 0; step < 24; step += 1) {
    const spot = pathSpot(game, player.pos);
    if (!spot || spot.kind === "special") break;
    const kind = specialKind(game.mode, spot.reg, game.board);
    if (kind !== "back" && kind !== "forward") break;
    const delta = specialStep(game.mode, spot.reg, game.board);
    const next = kind === "back" ? pathStep(game, player.pos, -delta) : pathStep(game, player.pos, delta);
    if (next === player.pos) break;
    hops.push({ from: player.pos, to: next, kind });
    player.pos = next;
  }
  return hops;
}

export function rollSpiral(game, dice) {
  if (!game.contentLevel) return rollOriginalSpiral(game, dice);
  if (game.status !== "roll") throw new Error("現在還不能擲骰");
  const level = game.contentLevel;
  const hot = level === OBHOT_ID;
  if (hot && game.obhot?.pending) throw new Error("請先選擇是否升級恥度");
  const value = Number(dice);
  if (!Number.isInteger(value) || value < 1 || value > 6) throw new Error("骰子不對");
  const player = game.players[game.turn];
  const from = player.pos;
  let drawn = null;
  if (hot) {
    if (!game.obhot) game.obhot = obhotCreate();
    drawn = obhotDraw(game.obhot, game.obhotTiers || obhotTiers());
    if (!drawn) throw new Error("現在沒有可抽的題目");
  }
  player.pos = pathStep(game, player.pos, value);
  const landed = player.pos;
  const hops = [];
  let movement = null;
  if (drawn) movement = drawn.move;
  else {
    const spot = pathSpot(game, player.pos);
    if (spot && spot.kind !== "special") {
      const cell = game.contentBoard?.[spot.reg];
      if (cell) movement = cellEffect(level, spot.reg, cell);
    }
  }
  if (movement && (movement.kind === "back" || movement.kind === "forward") && landed !== finishIndex(game.mode, game)) {
    const steps = movement.steps || 1;
    const to = pathStep(game, landed, movement.kind === "back" ? -steps : steps);
    if (to !== landed) {
      player.pos = to;
      hops.push({ from: landed, to, kind: movement.kind });
    }
  }
  game.dice = value;
  game.lastMoverIndex = game.turn;
  game.lastMove = { playerId: player.id, from, to: player.pos, dice: value, hops };
  const spot = pathSpot(game, player.pos);
  const milestone = !hot && spot && spot.kind === "special" ? spot.special : -1;
  const cellIndex = spot ? (spot.reg >= 0 ? spot.reg : pathRegularNumber(game, player.pos) - 1) : player.pos;
  const cell = game.contentBoard?.[cellIndex] || {};
  const text = drawn ? drawn.text
    : milestone >= 0 ? (game.contentSpecials?.[milestone]?.text || game.specials?.[milestone]?.text || "")
    : (cell.text || "");
  const finish = landed === finishIndex(game.mode, game) || player.pos === finishIndex(game.mode, game);
  game.task = {
    cell: hot ? landed : player.pos, text, playerId: player.id, playerName: player.nickname,
    finish, special: milestone,
  };
  if (drawn) game.task.obhotTier = drawn.tier;
  if (milestone >= 0) game.task.contentTask = true;
  game.status = "task";
  game.reroll = hot ? drawn.move.kind === "reroll" : Boolean(!hops.length && movement?.kind === "reroll");
  if (finish && hot) game.obhot.pending = false;
  game.log = player.nickname + " 走到第 " + player.pos + " 格。";
  return game;
}

function rollOriginalSpiral(game, dice) {
  if (game.status !== "roll") throw new Error("現在還不能擲骰");
  if (game.obhot?.pending) throw new Error("請先選擇是否升級恥度");
  const value = Number(dice);
  if (!Number.isInteger(value) || value < 1 || value > 6) throw new Error("骰子不對");
  if (game.mode === OBHOT_ID && game.obhot) {
    const player = game.players[game.turn];
    const from = player.pos;
    player.pos = pathStep(game, player.pos, value);
    const landed = player.pos;
    const drawn = obhotDraw(game.obhot, game.obhotTiers);
    const hops = [];
    if (landed !== finishIndex(game.mode, game) && (drawn.move.kind === "back" || drawn.move.kind === "forward")) {
      const to = pathStep(game, landed, drawn.move.kind === "back" ? -drawn.move.steps : drawn.move.steps);
      if (to !== landed) {
        player.pos = to;
        hops.push({ from: landed, to, kind: drawn.move.kind });
      }
    }
    game.dice = value;
    game.lastMoverIndex = game.turn;
    game.lastMove = { playerId: player.id, from, to: player.pos, dice: value, hops };
    const finish = landed === finishIndex(game.mode, game) || player.pos === finishIndex(game.mode, game);
    game.task = {
      cell: landed, text: drawn.text, playerId: player.id, playerName: player.nickname,
      finish, special: -1, obhotTier: drawn.tier,
    };
    if (finish) game.obhot.pending = false;
    game.status = "task";
    game.reroll = drawn.move.kind === "reroll";
    game.log = hops.length
      ? player.nickname + " 走到第 " + landed + " 格，" + (drawn.move.kind === "back" ? "後退 " : "前進 ") + drawn.move.steps + " 格到第 " + player.pos + " 格。"
      : player.nickname + " 走到第 " + player.pos + " 格。";
    return game;
  }
  const player = game.players[game.turn];
  const from = player.pos;
  player.pos = pathStep(game, player.pos, value);
  const hops = chainSpecial(game, player);
  game.dice = value;
  game.lastMoverIndex = game.turn;
  game.lastMove = { playerId: player.id, from, to: player.pos, dice: value, hops };
  const spot = pathSpot(game, player.pos);
  const milestone = spot && spot.kind === "special" ? spot.special : -1;
  const cell = milestone >= 0 ? { text: game.specials[milestone].text } : (game.board[spot ? spot.reg : player.pos] || { text: "" });
  game.task = {
    cell: player.pos,
    text: cell.text,
    playerId: player.id,
    playerName: player.nickname,
    finish: player.pos === finishIndex(game.mode, game),
    special: milestone,
  };
  game.status = "task";
  const reg = spot && spot.reg >= 0 ? spot.reg : -1;
  game.reroll = milestone < 0 && reg >= 0 && (hasCellEffect(game.board[reg]) ? specialKind(game.mode, reg, game.board) === "reroll" : Boolean(boardMeta(game.mode, reg).reroll));
  game.log = `${player.nickname} 走到第 ${player.pos} 格。`;
  return game;
}

export function resolveSpiral(game) {
  if (game.status !== "task" || !game.task) throw new Error("現在沒有任務");
  if (game.reroll) {
    game.reroll = false;
    game.task = null;
    game.status = "roll";
    game.log = `${game.players[game.turn].nickname} 重搖一次。`;
    return game;
  }
  if (game.task.finish) {
    game.status = "celebrate";
    game.winnerId = game.task.playerId;
    game.log = `${game.task.playerName} 抵達終點！`;
    return game;
  }
  game.task = null;
  game.turn = (game.turn + 1) % game.players.length;
  game.status = "roll";
  game.log = `輪到 ${game.players[game.turn].nickname} 擲骰。`;
  return game;
}

export function finishCelebration(game) {
  if (game.status !== "celebrate") throw new Error("還沒到慶祝");
  game.status = "won";
  game.task = null;
  return game;
}

const TRACK = buildTrack();

function buildTrack() {
  return [
    [6, 1], [6, 2], [6, 3], [6, 4], [5, 4], [4, 4], [3, 4], [2, 4], [1, 4], [0, 4], [0, 5], [0, 6],
    [1, 6], [2, 6], [3, 6], [4, 6], [5, 6], [5, 7], [5, 8], [6, 8], [6, 9], [6, 10], [6, 11], [6, 12],
    [6, 13], [7, 13], [8, 13], [8, 12], [8, 11], [8, 10], [8, 9], [8, 8], [9, 8], [10, 8], [11, 8], [12, 8],
    [13, 8], [14, 8], [14, 7], [14, 6], [13, 6], [12, 6], [11, 6], [10, 6], [9, 6], [8, 6], [8, 5], [8, 4],
    [8, 3], [8, 2], [8, 1], [7, 1],
  ].map(([row, col]) => ({ row, col }));
}

export function classicTrack() {
  return TRACK.map((cell, index) => ({ ...cell, index, color: index % 4 }));
}

const START_INDEX = [0, 13, 26, 39];
const HOME = [
  [[7, 2], [7, 3], [7, 4], [7, 5], [7, 6], [7, 7]],
  [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7], [6, 7]],
  [[7, 12], [7, 11], [7, 10], [7, 9], [7, 8], [7, 7]],
  [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7], [8, 7]],
];

export function createClassicGame(players, planeCount = 4) {
  const count = Math.min(4, Math.max(1, Number(planeCount) || 4));
  const slots = players.length === 2 ? [0, 2] : players.map((_, index) => index);
  return {
    kind: "classic",
    mode: "classic",
    planeCount: count,
    players: players.map((player, index) => ({
      id: player.id,
      nickname: player.nickname,
      color: slots[index],
      planes: Array.from({ length: count }, (_, plane) => ({ id: plane, steps: -1 })),
    })),
    turn: 0,
    dice: 0,
    status: "roll",
    winnerId: null,
    pendingDice: 0,
    extra: false,
    lastMove: null,
    log: "擲出 5 或 6 才能起飛。",
  };
}

function planeCoord(player, plane) {
  if (plane.steps < 0) return null;
  if (plane.steps >= 51) return HOME[player.color][Math.min(5, plane.steps - 51)];

  const trackIndex = (START_INDEX[player.color] + plane.steps) % 52;
  return [TRACK[trackIndex].row, TRACK[trackIndex].col];
}

export function classicCoord(game, playerId, planeId) {
  const player = game.players.find((item) => item.id === playerId);
  const plane = player?.planes[planeId];
  if (!player || !plane) return null;
  return planeCoord(player, plane);
}

function legalPlanes(game, dice) {
  const player = game.players[game.turn];
  return player.planes.filter((plane) => {
    if (plane.steps >= 56) return false;
    if (plane.steps < 0) return dice === 5 || dice === 6;
    if (plane.steps >= 51) return plane.steps + dice <= 56;
    const next = plane.steps + dice;
    if (next > 50) return next - 50 <= 6;
    return true;
  }).map((plane) => plane.id);
}

function captureAt(game, mover, coord) {
  if (!coord) return;
  for (const other of game.players) {
    if (other.id === mover.id) continue;
    for (const plane of other.planes) {
      const at = planeCoord(other, plane);
      if (at && at[0] === coord[0] && at[1] === coord[1]) plane.steps = -1;
    }
  }
}

export function rollClassic(game, dice) {
  if (game.status !== "roll") throw new Error("現在還不能擲骰");
  const value = Number(dice);
  if (!Number.isInteger(value) || value < 1 || value > 6) throw new Error("骰子不對");
  game.dice = value;
  game.pendingDice = value;
  const options = legalPlanes(game, value);
  if (!options.length) {
    game.status = "skip";
    game.log = `${game.players[game.turn].nickname} 擲到 ${value}，沒有能走的飛機。`;
    return game;
  }
  game.status = "choose";
  game.log = `${game.players[game.turn].nickname} 擲到 ${value}，選一架飛機。`;
  game.choices = options;
  return game;
}

export function moveClassic(game, planeId) {
  if (game.status !== "choose") throw new Error("現在不能選飛機");
  const dice = game.pendingDice;
  if (!game.choices.includes(Number(planeId))) throw new Error("這架飛機現在不能走");
  const player = game.players[game.turn];
  const plane = player.planes[Number(planeId)];
  const from = plane.steps;
  const tookOff = plane.steps < 0;
  if (tookOff) plane.steps = 0;
  else plane.steps += dice;
  if (!tookOff && plane.steps >= 0 && plane.steps <= 50) {
    const trackIndex = (START_INDEX[player.color] + plane.steps) % 52;
    if (trackIndex % 4 === player.color && plane.steps + 4 <= 50) plane.steps += 4;
  }
  captureAt(game, player, planeCoord(player, plane));
  game.lastMove = { playerId: player.id, planeId: plane.id, from, to: plane.steps, dice };
  game.choices = [];
  if (player.planes.every((item) => item.steps >= 56)) {
    game.status = "won";
    game.winnerId = player.id;
    game.log = `${player.nickname} 的飛機都回家了！`;
    return game;
  }
  if (dice === 6) {
    game.status = "roll";
    game.log = `${player.nickname} 擲到 6，再擲一次。`;
    return game;
  }
  game.turn = (game.turn + 1) % game.players.length;
  game.status = "roll";
  game.log = `輪到 ${game.players[game.turn].nickname} 擲骰。`;
  return game;
}

export function skipClassic(game) {
  if (game.status !== "skip" && game.status !== "choose") throw new Error("現在不能跳過");
  const dice = game.dice;
  game.choices = [];
  if (dice === 6 && game.status === "choose") {
    game.status = "roll";
    game.log = "跳過這次移動，但 6 還能再擲。";
    return game;
  }
  game.turn = (game.turn + 1) % game.players.length;
  game.status = "roll";
  game.log = `輪到 ${game.players[game.turn].nickname} 擲骰。`;
  return game;
}

export function cleanFlyName(input, fallback = "玩家") {
  const text = String(input ?? "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim();
  const chars = [...text].slice(0, 12);
  return chars.length ? chars.join("") : fallback;
}

export function renamePlayers(game, names) {
  game.players.forEach((player, index) => {
    const next = Array.isArray(names) ? names[index] : names?.[player.id];
    if (next == null) return;
    player.nickname = cleanFlyName(next, player.nickname);
  });
  if (game.task) {
    const mover = game.players.find((player) => player.id === game.task.playerId);
    if (mover) game.task.playerName = mover.nickname;
    if (game.task.hotResult) {
      const hr = game.task.hotResult;
      if (game.players[hr.moverIndex]) hr.moverName = game.players[hr.moverIndex].nickname;
      if (Array.isArray(hr.targetIndexes) && hr.targetIndexes.length) hr.targetName = hotTargetLabel(game, hr.targetKind || "one", hr.targetIndexes);
      else if (game.players[hr.targetIndex]) hr.targetName = game.players[hr.targetIndex].nickname;
      if (Number.isInteger(hr.targetIndex)) hr.sentence = `${hr.moverName} 對 ${hr.targetName} 的 ${hr.part} 執行「${hr.action}」${hr.duration ? ` × ${hr.duration}` : ""}`;
    }
  }
  if (game.partner && game.players[game.partner.index]) {
    game.partner.name = game.players[game.partner.index].nickname;
  }
  return game;
}

export function partnerPool(game) {
  const mover = moverIndexOf(game);
  return game.players.map((_, index) => index).filter((index) => index !== mover);
}

export function rollPartner(game, pick) {
  if (!hasPartnerDice(game.mode)) throw new Error("只有三人局有互動對象骰子");
  const pool = eligibleTargets(game);
  if (!pool.length) {
    game.partner = { index: null, name: null, empty: true, moverIndex: moverIndexOf(game), face: 1 };
    return game.partner;
  }
  const slot = Number.isInteger(pick) ? Math.abs(pick) % pool.length : Math.floor(Math.random() * pool.length);
  const index = pool[slot];
  game.partner = {
    index,
    name: game.players[index].nickname,
    moverIndex: Number.isInteger(game.lastMoverIndex) ? game.lastMoverIndex : game.turn,
    face: (slot % 6) + 1,
  };
  return game.partner;
}

export function createFlyGame(players, modeId, board, planeCount, hotPools) {
  if (modeById(modeId).id === "classic") return createClassicGame(players, planeCount);
  return createSpiralGame(players, modeId, board, hotPools);
}

export function publicFlyGame(game) {
  return JSON.parse(JSON.stringify(game));
}

export function classicHome(color) {
  return HOME[color] || [];
}

export { TRACK, HOME, START_INDEX };
