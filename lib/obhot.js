// Shared official collection for every game. Import order is preserved.
export const OBHOT_ID = "obhot";
export const OBHOT_NAME = "OB熱門精選";
export const OBHOT_EVERY = 15;
export const OBHOT_RANGES = [[1, 12], [13, 25], [26, 37], [38, 50]];
export const OBHOT_ITEMS = [
  "親臉頰，說出自己/或伴侶敏感部位",
  "被愛撫胸部屁股並說出自己羞恥的性癖好",
  "被愛撫私密處並說出另一半的性癖好",
  "被脫去上衣並讓大家看一下內褲",
  "被隔著內衣褲愛撫，並告诉大家你今天最想要看到的玩法",
  "被背後摟抱摸胸部",
  "女生幫男生胸部洗臉",
  "被舔三角地帶，並告訴對方怎樣用才舒服",
  "被愛撫下半身直到下一次當莊",
  "手口並用挑逗對方（三點部位）",
  "用腳丫子按摩私密處讓對方起生理反硬",
  "被用嘴巴玩弄挑逗胸部（說出自己喜歡被怎麼挑逗）",
  "被愛撫上下其手並說出自己最容易高潮的方式",
  "被玩弄乳頭並說出不可告人的性癖好",
  "被挑逗敏感部位",
  "被伸到褲子內玩弄下半身",
  "用腳愛撫男生棒棒",
  "所有人喝一杯並坦承相見",
  "女上位 私密處互相磨蹭",
  "被用鼻子或嘴巴磨蹭私密處",
  "被手淫調情直到下次當莊",
  "被後入式 磨蹭並拍打女生屁股",
  "被愛撫私密處直到下一次當莊",
  "被親舔胸部挑逗",
  "後退3格：互相脫光衣服及褲子",
  "被矇眼玩弄馬眼",
  "被矇眼跪躺全身挑逗30秒",
  "女生用下體磨蹭大腿",
  "退後3格：潮吹一次",
  "被口交時說出自己最喜歡的點",
  "被舔敏感带30秒",
  "足交挑戰：幫男生足交",
  "被玩弄陰蒂",
  "現場女生都體驗潮吹一次",
  "被矇眼後跪躺上下同時愛撫",
  "被矇眼後女上姿勢私密處互相磨蹭",
  "69式口交",
  "用棒棒拍打穴穴口",
  "被手口並用玩弄下體",
  "傳教士插入（限只能龜頭而已）",
  "女生指定喜歡的姿勢插入並高潮一次",
  "男生指定喜歡的姿勢插入並高潮一次",
  "女上姿勢，持續抽插直到下一次處罰",
  "後入姿勢，持續抽插直到下一次處罰",
  "傳教士插入，同時被玩弄陰蒂",
  "女上位插入，同時幫另一人口交",
  "後入式插入，同時幫另一人口交",
  "傳教士插入，同時幫另一人口交",
  "指定誰跟誰在你面前性交高潮一次",
  "你指定一個對象讓你高潮一次"
];

export function obhotTiers(list) {
  const items = Array.isArray(list) ? list : OBHOT_ITEMS;
  if (items.length === 50) return OBHOT_RANGES.map(([a, b]) => items.slice(a - 1, b));
  return OBHOT_RANGES.map(([a, b], i) => {
    const start = i === 0 ? 0 : Math.round((a - 1) * items.length / 50);
    const end = i === 3 ? items.length : Math.round(b * items.length / 50);
    return items.slice(start, end);
  });
}

export function obhotValidTiers(tiers) {
  return Array.isArray(tiers) && tiers.length === 4 && tiers.every((t) => Array.isArray(t) && t.length > 0);
}

export function obhotCreate() {
  return { tier: 1, count: 0, total: 0, used: [], last: null, pending: false };
}

export function obhotDraw(state, tiers, random = Math.random) {
  if (!state || state.pending) return null;
  const tier = obhotValidTiers(tiers) ? tiers : obhotTiers();
  const pool = tier[state.tier - 1] || [];
  if (!pool.length) return null;
  let candidates = pool.map((_, i) => i).filter((i) => !state.used.includes(i));
  if (!candidates.length) {
    state.used = [];
    candidates = pool.map((_, i) => i);
  }
  let available = candidates.filter((i) => pool[i] !== state.last);
  if (!available.length && candidates.length < pool.length) {
    available = pool.map((_, i) => i).filter((i) => pool[i] !== state.last);
    state.used = [];
  }
  if (!available.length) available = candidates;
  const index = available[Math.min(available.length - 1, Math.floor(random() * available.length))];
  const text = pool[index];
  state.used.push(index);
  state.last = text;
  state.count += 1;
  state.total += 1;
  if (state.count >= OBHOT_EVERY) {
    if (state.tier < 4) state.pending = true;
    else state.count = 0;
  }
  return { text, index, tier: state.tier, move: obhotMove(text) };
}

export function obhotChoose(state, upgrade) {
  if (!state || !state.pending) return false;
  if (upgrade && state.tier < 4) {
    state.tier += 1;
    state.used = [];
    state.last = null;
  }
  state.count = 0;
  state.pending = false;
  return true;
}

// Manual upgrade is available at any time during play, below Lv4.
export function obhotUpgrade(state) {
  if (!state || state.tier >= 4) return false;
  state.tier += 1;
  state.used = [];
  state.last = null;
  state.count = 0;
  state.pending = false;
  return true;
}

export function obhotMove(text) {
  const m = String(text ?? "").trim().match(/^(前進|後退|退後|退)\s*(\d+)\s*(?:格|步)/);
  if (m) return { kind: m[1] === "前進" ? "forward" : "back", steps: Math.min(6, Math.max(1, Number(m[2]) || 1)) };
  if (/^(重搖一次|再擲一次|重骰一次)/.test(String(text ?? "").trim())) return { kind: "reroll", steps: 0 };
  return { kind: "task", steps: 0 };
}
