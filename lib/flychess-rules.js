export const FLY_FINISH = 37;
export const FLY_TILES = 36;

export const FLY_MODES = [
  { id: "classic", name: "經典飛行棋", icon: "✈️", min: 2, max: 4, tasks: false, hint: "純規則走棋，先到終點的人贏" },
  { id: "couple", name: "情侶微醺版", icon: "💗", min: 2, max: 2, tasks: true, hint: "兩人甜蜜升溫" },
  { id: "spicy", name: "情侶火辣版", icon: "🔥", min: 2, max: 2, tasks: true, hint: "更大膽，但對方說停就停" },
  { id: "ktv", name: "KTV 派對版", icon: "🎤", min: 2, max: 4, tasks: true, hint: "情歌、乾杯、包廂小挑戰" },
  { id: "night", name: "深夜派對版", icon: "🌙", min: 3, max: 4, tasks: true, hint: "多人交叉互動" },
  { id: "custom", name: "自訂任務版", icon: "✏️", min: 2, max: 4, tasks: true, hint: "自己寫每一格任務" },
];

const SHORTCUTS = { 5: 3, 14: 3, 23: 4, 31: 3 };
const BACKS = { 8: 3, 17: 2, 26: 3, 34: 2 };
const TASK_TILES = [3, 7, 11, 15, 19, 22, 27, 30, 33, 35];

export const FLY_TASKS = {
  couple: [
    "牽起對方的手，對看十秒，先笑的人喝一小口。",
    "對對方說一句今晚最想聽的稱讚。",
    "坐近一點，肩膀靠著對方，一起數到十。",
    "幫對方把頭髮撥到耳後，動作放慢。",
    "在對方耳邊說一句只准對方聽見的話。",
    "額頭相貼，停五秒再分開。",
    "擁抱十秒，胸口可以靠近。",
    "十指交扣，一起對大家比個勝利手勢。",
    "親一下對方的手背，眼睛看著對方。",
    "餵對方喝一小口，喝不喝由對方決定。",
    "用三種語氣叫一次對方的名字。",
    "讓對方選：被你抱十秒，或牽手走回座位。",
    "把臉靠近對方頸側，只靠近不親，停三秒。",
    "幫對方整理衣領，手指多停一下。",
    "和對方一起哼四句兩人都會的歌。",
    "說一件你第一次注意到對方的小事。",
    "讓對方靠在你肩上，停八秒。",
    "親一下對方的臉頰，對方說停就停。",
    "從背後輕輕抱住對方，數到五。",
    "和對方碰杯，眼睛不要移開。",
    "在對方手心寫一個字，讓對方猜。",
    "坐到對方旁邊，膝蓋可以輕輕碰到。",
    "對對方眨眼，然後說「換你了」。",
    "讓對方把下巴靠在你肩上，停五秒。",
    "說一個你希望今晚一起完成的小事。",
    "和對方擊掌後再抱一下。",
    "用氣音對對方說「再靠近一點」。",
    "牽手轉一圈，然後回到座位。",
  ],
  spicy: [
    "和對方接吻五秒，對方說停就停。",
    "慢慢親對方的脖子，手只扶在後腰，對方說停就停。",
    "隔著衣服，從對方的肩膀慢慢撫到腰，對方說停就停。",
    "隔著衣服撫過對方的手臂，再停在肩上，對方說停就停。",
    "把手伸進對方衣服，只按摩背和肩膀，對方說停就停。",
    "把手放進對方衣服裡，只停在腰，不往上也不往下，對方說停就停。",
    "隔著衣服，手停在對方大腿外側，不要往內，對方說停就停。",
    "坐上對方的腿，雙手環住脖子，十秒後下來。",
    "在對方耳邊說一句大膽的話，說完親一下臉頰。",
    "含住對方的耳垂輕吻一下，對方說停就停。",
    "讓對方把一小杯酒靠在鎖骨外側，你低頭喝掉。可以拒絕。",
    "跨坐貼身慢搖十秒，手不伸進衣服，對方說停就停。",
    "蒙上對方的眼，隔著衣服慢撫背、腰或手臂，讓對方猜。",
    "吻住對方，手只准放在臉側或後頸，對方說停就停。",
    "從對方耳後親到頸側，只做一次，對方說停就停。",
    "雙手伸進對方衣服，只沿脊椎按摩，手不繞到前面，對方說停就停。",
    "和對方額頭相貼，再親一下嘴角，對方說停就停。",
    "隔著衣服按摩對方的後腰二十秒，對方說停就停。",
    "讓對方選唇吻或頸吻，選完就做五秒，對方說停就停。",
    "抱緊對方，在耳邊把呼吸放慢，停八秒。",
    "親一下對方的鎖骨外側，不解開衣服，對方說停就停。",
    "坐在對方腿上，隔著衣服環抱，手停在後腰。",
    "用手指沿著對方的手臂滑到肩膀，對方說停就停。",
    "和對方進門邊抱一分鐘，可以親也可以只抱，對方說停就停。",
    "脫掉最外面一件外套，內衣必須留著。可以拒絕。",
    "長吻對方直到需要換氣，手只放在後頸和腰外側，對方說停就停。",
    "讓對方靠著牆，你靠近到只剩一點距離，再問要不要親。",
    "隔著衣服從對方的背撫到腰，再抱緊，對方說停就停。",
  ],
  ktv: [
    "選一首情歌，和右手邊的人對唱兩句。",
    "拿起麥克風，用氣音唱一句副歌。",
    "和在場一個人乾杯，並說一句今晚的祝詞。",
    "模仿一位歌手的招牌動作，唱完一句就停。",
    "指定一個人，和他擊掌後一起喊「再一首」。",
    "把麥克風交給左手邊的人，請他唱你點的歌名。",
    "和旁邊的人肩並肩，一起搖八拍。",
    "說出你的 KTV 必點歌，並清唱第一句。",
    "讓大家跟著你拍手，你唱一句就換人。",
    "和你選的人面對面，合唱一句副歌。",
    "用播報腔介紹下一首「今晚主打」。",
    "跟大家說一個你唱歌時的小習慣。",
    "和你選的人碰杯，杯子要舉高。",
    "唱一句歌，最後一個字拉長三秒。",
    "請在場一個人幫你打拍子，你再唱兩句。",
    "和右手邊的人交換一個只有你們懂的手勢。",
    "站起來對麥克風說「這首送給在場的人」。",
    "選一個人，和他一起比出歌曲的動作。",
    "用三種情緒說「再來一首」。",
    "把手機燈光打開，當十秒的小舞台。可以拒絕。",
    "和你選的人背對背，一起唱一句。",
    "說一個你想在包廂聽到的歌名。",
    "帶大家喊一次「乾杯」，喝不喝自己決定。",
    "和旁邊的人擊掌，再一起坐下。",
    "清唱一句，唱完對大家鞠躬。",
    "指定一首慢歌，和你選的人輕輕晃八拍。",
    "把麥克風當訪問，問旁邊的人今晚最開心的事。",
    "和全場一起倒數三二一，再乾杯。",
  ],
  night: [
    "和左手邊的人對看八秒，再和右手邊的人擊掌。",
    "對在場每個人說一個今晚的優點。",
    "坐到你選的人旁邊，肩膀靠一下。",
    "在你選的人耳邊說一句只准對方聽見的話。",
    "和你選的人擁抱八秒。",
    "讓兩個人交換座位，你負責喊開始。",
    "牽起你選的人的手，停五秒。",
    "對你選的人說「你今晚有點危險」，然後笑開。",
    "和你選的人額頭相貼，停三秒。",
    "指定兩個人互相稱讚一句。",
    "坐上你選的人旁邊，輕聲數到五。",
    "幫你選的人整理衣領或袖口。",
    "和你選的人十指交扣，對看三秒。",
    "親一下你選的人的臉頰，對方說停就停。",
    "從背後抱住你選的人，輕聲數到五，對方說停就停。",
    "讓你選的人坐近一點，一起喝一小口。可以拒絕。",
    "對全場說一個你現在的心情，只能用一個詞。",
    "和你選的人碰杯，眼睛看著對方。",
    "在你選的人耳邊把名字叫一次。",
    "讓大家閉眼三秒，你對一個人說「換你了」。",
    "和你選的人肩並肩慢晃八拍。",
    "說一件只有這桌的人可以聽的小事。",
    "把手放在你選的人的手背上，數到五。",
    "和你選的人一起對大家眨眼。",
    "隔著衣服，輕拍你選的人的肩膀兩下，對方說停就停。",
    "讓你選的人選：被你抱，或和你乾杯。",
    "對右手邊的人說一句今晚的真心話，可以講短一點。",
    "和全場一起舉杯，你負責說今晚的結尾詞。",
  ],
};

export function modeById(id) {
  return FLY_MODES.find((mode) => mode.id === id) || FLY_MODES[0];
}

export function tileKind(index) {
  if (index === 1) return "start";
  if (index === FLY_TILES) return "finish";
  if (SHORTCUTS[index]) return "shortcut";
  if (BACKS[index]) return "back";
  if (TASK_TILES.includes(index)) return "task";
  return "normal";
}

export function defaultCustomTasks() {
  return TASK_TILES.map((tile, index) => `第 ${tile} 格：完成一個你們事先說好的小任務 ${index + 1}。`);
}

export function normalizeTasks(input) {
  const source = Array.isArray(input) ? input : defaultCustomTasks();
  const tasks = source.map((item) => String(item ?? "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim()).filter(Boolean);
  return (tasks.length ? tasks : defaultCustomTasks()).slice(0, 40).map((text) => [...text].slice(0, 80).join(""));
}

export function createFlyGame(players, modeId, customTasks) {
  const mode = modeById(modeId);
  return {
    mode: mode.id,
    players: players.map((player, index) => ({
      id: player.id,
      nickname: player.nickname,
      color: index,
      pos: 0,
    })),
    turn: 0,
    dice: 0,
    status: "roll",
    winnerId: null,
    task: null,
    usedTasks: [],
    customTasks: normalizeTasks(customTasks),
    lastMove: null,
    extra: false,
    log: "擲出 6 才能起飛。",
  };
}

function current(game) {
  return game.players[game.turn];
}

function drawTask(game) {
  const pool = game.mode === "custom" ? game.customTasks : (FLY_TASKS[game.mode] || []);
  if (!pool.length) return "完成一個大家同意的小任務。對方說停就停。";
  let fresh = pool.filter((text) => !game.usedTasks.includes(text));
  if (!fresh.length) {
    game.usedTasks = [];
    fresh = pool;
  }
  const text = fresh[Math.floor(Math.random() * fresh.length)];
  game.usedTasks.push(text);
  return text;
}

function land(game, player) {
  const notes = [];
  if (SHORTCUTS[player.pos]) {
    player.pos = Math.min(FLY_FINISH, player.pos + SHORTCUTS[player.pos]);
    notes.push("捷徑往前");
  } else if (BACKS[player.pos]) {
    player.pos = Math.max(1, player.pos - BACKS[player.pos]);
    notes.push("退後");
  }
  if (player.pos > 0 && player.pos < FLY_FINISH) {
    for (const other of game.players) {
      if (other.id !== player.id && other.pos === player.pos) {
        other.pos = 0;
        notes.push(`${other.nickname} 被撞回起點`);
      }
    }
  }
  if (player.pos >= FLY_FINISH) {
    player.pos = FLY_FINISH;
    game.status = "won";
    game.winnerId = player.id;
    game.task = null;
    game.log = `${player.nickname} 抵達終點！`;
    return;
  }
  const mode = modeById(game.mode);
  if (mode.tasks && tileKind(player.pos) === "task") {
    game.status = "task";
    game.task = { tile: player.pos, text: drawTask(game), playerId: player.id };
    game.log = `${player.nickname} 踩到任務格。${notes.join("，")}`;
    return;
  }
  game.log = `${player.nickname} 走到第 ${player.pos} 格。${notes.join("，")}`;
  advance(game);
}

function advance(game) {
  if (game.status === "won") return;
  if (game.dice === 6) {
    game.extra = true;
    game.status = "roll";
    game.log += " 擲到 6，再擲一次。";
    return;
  }
  game.extra = false;
  game.turn = (game.turn + 1) % game.players.length;
  game.status = "roll";
}

export function applyRoll(game, dice) {
  if (game.status !== "roll") throw new Error("現在還不能擲骰");
  const value = Number(dice);
  if (!Number.isInteger(value) || value < 1 || value > 6) throw new Error("骰子不對");
  const player = current(game);
  game.dice = value;
  game.task = null;
  const from = player.pos;
  if (player.pos === 0) {
    if (value !== 6) {
      game.lastMove = { playerId: player.id, from, to: 0, dice: value };
      game.log = `${player.nickname} 擲到 ${value}，還沒起飛。`;
      advance(game);
      return game;
    }
    player.pos = 1;
    game.lastMove = { playerId: player.id, from, to: 1, dice: value };
    land(game, player);
    return game;
  }
  player.pos = Math.min(FLY_FINISH, player.pos + value);
  game.lastMove = { playerId: player.id, from, to: player.pos, dice: value };
  land(game, player);
  return game;
}

export function resolveTask(game) {
  if (game.status !== "task") throw new Error("現在沒有任務");
  game.task = null;
  game.status = "roll";
  advance(game);
  return game;
}

export function publicFlyGame(game) {
  return {
    mode: game.mode,
    players: game.players,
    turn: game.turn,
    dice: game.dice,
    status: game.status,
    winnerId: game.winnerId,
    task: game.task,
    customTasks: game.customTasks,
    lastMove: game.lastMove,
    extra: game.extra,
    log: game.log,
    tiles: Array.from({ length: FLY_TILES }, (_, index) => ({ index: index + 1, kind: tileKind(index + 1) })),
  };
}
