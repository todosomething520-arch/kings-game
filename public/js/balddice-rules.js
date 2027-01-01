(function (root) {
  const FACES = [1, 2, 3, 4, 5, 6];

  function rollDie(face, random) {
    const r = typeof random === "function" ? random() : Math.random();
    return r < 1 / 6 ? face : 0;
  }

  function rollAll(random) {
    return FACES.map((face) => rollDie(face, random));
  }

  function totalOf(dice) {
    return (dice || []).reduce((sum, value) => sum + (Number(value) || 0), 0);
  }

  function isValidRoll(dice) {
    return Array.isArray(dice) && dice.length === 6 && dice.every((value, index) => value === 0 || value === index + 1);
  }

  function defaultSetup() {
    return {
      count: 4,
      names: ["玩家1", "玩家2", "玩家3", "玩家4"],
      stake: 21,
      multiplier: 1,
      baldPenalty: false,
    };
  }

  function cleanName(value, fallback) {
    const text = String(value ?? "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim();
    return text ? [...text].slice(0, 12).join("") : fallback;
  }

  function normalizeSetup(input) {
    const base = defaultSetup();
    const src = input && typeof input === "object" ? input : {};
    const count = Math.min(10, Math.max(2, Math.round(Number(src.count) || base.count)));
    const stakeRaw = Math.round(Number(src.stake));
    const multRaw = Number(src.multiplier);
    const names = Array.from({ length: 10 }, (_, i) => cleanName(Array.isArray(src.names) ? src.names[i] : "", "玩家" + (i + 1)));
    return {
      count,
      names,
      stake: Number.isFinite(stakeRaw) && stakeRaw >= 1 ? Math.min(999, stakeRaw) : base.stake,
      multiplier: Number.isFinite(multRaw) && multRaw > 0 ? Math.min(100, multRaw) : base.multiplier,
      baldPenalty: Boolean(src.baldPenalty),
    };
  }

  function createPoolGame(setupInput) {
    const setup = normalizeSetup(setupInput);
    const players = setup.names.slice(0, setup.count).map((name, index) => ({ id: "p" + index, name, score: 0 }));
    return {
      setup,
      players,
      pool: setup.stake * setup.count,
      startPool: setup.stake * setup.count,
      turn: 0,
      round: 1,
      dice: [0, 0, 0, 0, 0, 0],
      rolled: false,
      status: "play",
      last: null,
      winnerId: null,
      log: "彩池 " + setup.stake * setup.count + " 點，請 " + players[0].name + " 擲骰。",
      history: [],
    };
  }

  function applyRoll(game, dice) {
    if (!game || game.status !== "play") throw new Error("這一局已經結束了");
    if (!isValidRoll(dice)) throw new Error("骰子結果不對");
    const mult = game.setup.multiplier;
    const rollerIndex = game.turn;
    const roller = game.players[rollerIndex];
    const total = totalOf(dice);
    const before = game.pool;
    const others = game.players.filter((_, index) => index !== rollerIndex);
    let kind;
    let text;
    if (total === 21) {
      kind = "grand";
      const bonus = 21 * mult;
      roller.score += game.pool + bonus * others.length;
      others.forEach((p) => { p.score -= bonus; });
      game.pool = 0;
      game.status = "over";
      game.winnerId = roller.id;
      text = "21 點大滿貫！" + roller.name + " 通殺彩池 " + before + " 點，其他每位玩家各付 " + bonus + " 點。";
    } else if (total === 0) {
      if (game.setup.baldPenalty) {
        kind = "bald-penalty";
        roller.score -= 1 * mult;
        game.pool += 1 * mult;
        text = "光頭！" + roller.name + " 補 " + mult + " 點進彩池。";
      } else {
        kind = "bald";
        text = "光頭！" + roller.name + " 這手沒拿到籌碼。";
      }
    } else if (total < game.pool) {
      kind = "take";
      roller.score += total;
      game.pool -= total;
      text = roller.name + " 擲出 " + total + " 點，從彩池拿走 " + total + " 點。";
    } else if (total > game.pool) {
      kind = "burst";
      const diff = total - game.pool;
      roller.score -= diff;
      game.pool += diff;
      text = "爆池！" + roller.name + " 擲出 " + total + " 點，比彩池多 " + diff + " 點，補 " + diff + " 點進彩池。";
    } else {
      kind = "exact";
      const pay = total * mult;
      roller.score += game.pool + pay * others.length;
      others.forEach((p) => { p.score -= pay; });
      game.pool = 0;
      game.status = "over";
      game.winnerId = roller.id;
      text = "精準清空！" + roller.name + " 拿走彩池 " + before + " 點，其他每位玩家再各付 " + pay + " 點。";
    }
    game.dice = dice.slice();
    game.rolled = true;
    game.last = { kind, total, rollerIndex, rollerName: roller.name, poolBefore: before, poolAfter: game.pool, text };
    game.log = text;
    game.history.unshift({ name: roller.name, dice: dice.slice(), total, kind });
    game.history = game.history.slice(0, 12);
    if (game.status === "play") game.turn = (game.turn + 1) % game.players.length;
    return game.last;
  }

  function conservedTotal(game) {
    return game.players.reduce((sum, p) => sum + p.score, 0) + game.pool;
  }

  function standings(game) {
    return game.players.map((p, index) => ({ ...p, index })).sort((a, b) => b.score - a.score || a.index - b.index);
  }


  const DEFAULT_QINGQU_CARDS = [
    "對對象說一句真心的稱讚，看著對方的眼睛說完。",
    "和對象擊掌後，用一句話形容對方今天的樣子。",
    "請對象選一首歌，一起哼前兩句。",
    "和對象隔著一步的距離，互相說一個優點。",
    "幫對象倒一杯飲料，並說「請慢用」。",
    "和對象玩一次猜拳，輸的人學對方做一個鬼臉。",
    "對對象比一個愛心，維持三秒。",
    "請對象出一個簡單的姿勢，你跟著做。",
    "用三種不同的語氣說「你好可愛」。",
    "和對象一起拍一張搞怪合照，對方說停就停。",
    "輕聲對對象說一句今天最想聽的稱讚。",
    "和對象交換一個只有你們懂的暗號手勢。",
    "請對象說一個喜歡的小習慣，你認真聽完再複述。",
    "和對象面對面數到十，誰先笑誰再稱讚對方一次。",
    "送對象一句土味情話，說完自己先笑也可以。",
    "和對象擊掌三次，最後一次停住對看一秒。",
    "請對象指定一個暱稱，接下來這一輪都這樣叫對方。",
    "和對象一起做一個勝利姿勢。",
    "對對象說「謝謝你今天陪我玩」，語氣要真誠。",
    "模仿對象的一個小動作，讓大家猜你在學誰。",
    "和對象玩石頭剪刀布，贏的人可以指定對方說一句稱讚。",
    "請對象閉眼聽你說一句溫柔的話，對方說停就停。",
    "和對象隔空乾杯，並說一個祝福。",
    "用手指在空中寫出對象名字的第一個字。",
    "請對象選一個表情，你維持那個表情五秒。",
    "和對象一起猜彼此今天笑了幾次，猜錯就再稱讚一次。",
    "對對象眨一下眼，然後正經地說「換你了」。",
    "請對象出題：用一句話介紹你自己，要讓對方想認識你。",
    "和對象擊掌後互相說「辛苦了」。",
    "選一個食物形容對象，並解釋為什麼。",
    "和對象一起擺出雜誌封面姿勢，對方說停就停。",
    "輕聲問對象「今天過得還好嗎」，聽完再回應。",
    "請對象指定你用哪種動物的聲音說「哈囉」。",
    "和對象玩「我說你做」，只做揮手、點頭這類小動作。",
    "對對象說一個你欣賞的地方，不要重複別人說過的。",
    "和對象一起比出同一個手勢，維持三秒。",
    "請對象選左邊或右邊，你往那個方向對他微笑。",
    "和對象交換一句今天的心情，用一個詞就好。",
    "對對象說「如果可以，我想再跟你玩一局」。",
    "請對象出一個繞口令，你試著說一次。",
    "和對象隔著桌子擊掌，並說「合作愉快」。",
    "用誇張的語氣稱讚對象的笑容。",
    "請對象指定一個顏色，你說出一樣這個顏色、讓你想到對方的東西。",
    "和對象一起倒數三二一，然後同時說「乾杯」。",
    "對對象做一個邀請的手勢，請對方決定要不要擊掌。",
    "說一個關於對象的優點，讓旁邊的人也聽得到。",
    "和對象玩眼神接觸三秒，誰先移開就再稱讚對方，對方說停就停。",
    "請對象選一首歌名，你用說話的方式「唱」出歌名。",
    "和對象互相說「你今天很棒」。",
    "對對象輕輕揮手，並說「下一輪見」，對方說停就停。"
];


  const BALD_BUILTIN_VERSIONS = [
    { id: "fly:couple-simple", name: "單純", modeId: "couple-simple" },
    { id: "fly:couple-warm", name: "熱情", modeId: "couple-warm" },
    { id: "fly:couple-hot", name: "火辣版", modeId: "couple-hot" },
    { id: "fly:ktv", name: "KTV版", modeId: "ktv" },
    { id: "fly:private", name: "私密派對版", modeId: "private" },
    { id: "fly:sub", name: "女M版", modeId: "sub" },
    { id: "fly:sm", name: "SM版", modeId: "sm" },
    { id: "fly:double", name: "雙飛", modeId: "double" },
    { id: "fly:trio", name: "3P版", modeId: "trio" },
    { id: "fly:couple-mix", name: "熱門", modeId: "couple-mix" },
    { id: "custom", name: "自訂", modeId: null },
  ];

  if (root.OBHotCore) BALD_BUILTIN_VERSIONS.unshift({ id: "obhot", name: "OB熱門精選", modeId: null });

  function isBaldBuiltinVersion(id) {
    return BALD_BUILTIN_VERSIONS.some((v) => v.id === id);
  }

  function baldVersionList(setup) {
    const custom = Array.isArray(setup?.versions) ? setup.versions : [];
    return BALD_BUILTIN_VERSIONS.map((v) => ({ ...v, builtin: true })).concat(custom.map((v) => ({ ...v, builtin: false })));
  }

  function normalizeBaldVersions(input) {
    const out = [];
    const seen = new Set();
    for (const item of Array.isArray(input) ? input : []) {
      if (!item || typeof item !== "object") continue;
      const id = String(item.id || "");
      if (!/^bv-[a-z0-9]+$/.test(id) || seen.has(id)) continue;
      seen.add(id);
      const v = { id, name: cleanName(item.name, "自訂版本"), cards: cleanDeckCards(item.cards), base: typeof item.base === "string" ? item.base : "" };
      if (/^deck-[a-z0-9]+$/.test(String(item.deckId || ""))) v.deckId = item.deckId;
      out.push(v);
      if (out.length >= 30) break;
    }
    return out;
  }

  // Link every custom version to a shared custom deck. Re-running keeps existing links.
  function linkBaldVersionDecks(setupInput, storeInput, P, fallbackCards) {
    const setup = normalizeQingqu(setupInput);
    let store = storeInput;
    let changed = false;
    setup.versions = setup.versions.map((v) => {
      const linked = v.deckId ? P.findDeck(store, v.deckId) : null;
      if (linked && !linked.builtin) return { ...v, cards: linked.cards.slice() };
      let cards = v.cards.slice();
      if (!cards.length && !v.deckId && typeof fallbackCards === "function") cards = fallbackCards(v) || [];
      const added = P.addDeck(store, v.name, cards);
      store = added.store;
      changed = true;
      return { ...v, deckId: added.id, cards: cards.slice() };
    });
    return { setup, store, changed };
  }

  const BALD_BUILTIN_CARDS_KEY = "balddice-builtin-cards-v1";

  function loadBaldBuiltinOverrides(storage) {
    try {
      const raw = JSON.parse(storage.getItem(BALD_BUILTIN_CARDS_KEY) || "{}");
      return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    } catch { return {}; }
  }

  function baldBuiltinOverride(storage, id) {
    if (!isBaldBuiltinVersion(id)) return null;
    const all = loadBaldBuiltinOverrides(storage);
    return Array.isArray(all[id]) ? cleanDeckCards(all[id]) : null;
  }

  // cards === null restores the derived default for this version only.
  function saveBaldBuiltinOverride(storage, id, cards) {
    if (!isBaldBuiltinVersion(id)) throw new Error("Unknown built-in version");
    const all = loadBaldBuiltinOverrides(storage);
    if (cards === null) delete all[id];
    else all[id] = cleanDeckCards(cards);
    storage.setItem(BALD_BUILTIN_CARDS_KEY, JSON.stringify(all));
    return all;
  }

  function baldDurationTier(round) {
    const n = Math.max(1, Math.round(Number(round) || 1));
    if (n <= 3) return 0;
    if (n <= 6) return 1;
    return 2;
  }

  function isMoveCardText(text) {
    return /^(前進|後退|重搖)/.test(String(text || "").trim());
  }

  function drawableCards(cards) {
    const list = (cards || []).map(cleanCard).filter(Boolean);
    const kept = list.filter((t) => !isMoveCardText(t));
    return kept.length ? kept : list;
  }

  function defaultQingqu() {
    return {
      count: 4,
      names: Array.from({ length: 10 }, (_, i) => "玩家" + (i + 1)),
      genders: Array.from({ length: 10 }, (_, i) => (i % 2 ? "F" : "M")),
      allowMM: true,
      allowMF: true,
      allowFF: true,
      multi: false,
      deck: DEFAULT_QINGQU_CARDS.slice(),
    };
  }

  function cleanCard(value) {
    const text = String(value ?? "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim();
    return [...text].slice(0, 80).join("");
  }

  function normalizeDeck(input) {
    if (!Array.isArray(input)) return DEFAULT_QINGQU_CARDS.slice();
    const deck = input.map(cleanCard).filter(Boolean).slice(0, 200);
    return deck.length ? deck : DEFAULT_QINGQU_CARDS.slice();
  }

  function normalizeQingqu(input) {
    const base = defaultQingqu();
    const src = input && typeof input === "object" ? input : {};
    const count = Math.min(10, Math.max(2, Math.round(Number(src.count) || base.count)));
    const names = Array.from({ length: 10 }, (_, i) => cleanName(Array.isArray(src.names) ? src.names[i] : "", "玩家" + (i + 1)));
    const genders = Array.from({ length: 10 }, (_, i) => {
      const g = Array.isArray(src.genders) ? src.genders[i] : null;
      return g === "F" || g === "M" ? g : base.genders[i];
    });
    const flag = (key) => (src[key] == null ? base[key] : Boolean(src[key]));
    const decks = normalizeQingquDecks(src);
    let activeDeck = typeof src.activeDeck === "string" ? src.activeDeck : null;
    if (!activeDeck || (activeDeck !== "default" && !decks.some((d) => d.id === activeDeck))) {
      activeDeck = decks.length && !Array.isArray(src.decks) ? decks[0].id : "default";
    }
    const active = decks.find((d) => d.id === activeDeck);
    const deck = active && active.cards.length ? active.cards.slice() : DEFAULT_QINGQU_CARDS.slice();
    const versions = normalizeBaldVersions(src.versions);
    let activeVersion = typeof src.activeVersion === "string" ? src.activeVersion : "custom";
    if (!isBaldBuiltinVersion(activeVersion) && !versions.some((v) => v.id === activeVersion)) activeVersion = "custom";
    const diceToggles = {};
    if (src.diceToggles && typeof src.diceToggles === "object") {
      for (const [k, v] of Object.entries(src.diceToggles)) if (typeof v === "boolean") diceToggles[k] = v;
    }
    return { count, names, genders, allowMM: flag("allowMM"), allowMF: flag("allowMF"), allowFF: flag("allowFF"), multi: flag("multi"), deck, decks, activeDeck, versions, activeVersion, diceToggles };
  }

  function parseQingquBulk(input) {
    const lines = String(input ?? "").split(/\n/).map((line) => line.replace(/^\s*\d+\s*[\.\)、．]\s*/, "").trim()).map(cleanCard).filter(Boolean);
    if (lines.length < 1 || lines.length > 200) throw new Error("請輸入 1 到 200 張卡片，一張一行");
    return lines;
  }

  function formatQingquBulk(deck) {
    return (deck || []).map((text, i) => (i + 1) + ". " + text).join("\n");
  }

  function shuffleList(list, random) {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i -= 1) {
      const j = Math.floor((typeof random === "function" ? random() : Math.random()) * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  function createQingquGame(setupInput, random) {
    const setup = normalizeQingqu(setupInput);
    const players = setup.names.slice(0, setup.count).map((name, index) => ({ id: "q" + index, name, gender: setup.genders[index] }));
    return {
      setup, players, round: 1, turn: 0, phase: "roll",
      dice: [0, 0, 0, 0, 0, 0], rolled: false,
      rolls: Array.from({ length: players.length }, () => null),
      result: null, queue: [], queueAt: 0, current: null, punishLog: [],
      deck: setup.deck.slice(), pile: shuffleList(setup.deck, random), reshuffled: false, history: [],
    };
  }

  function qingquRoundOutcome(rolls) {
    const list = rolls.map((roll, index) => ({ index, total: roll ? roll.total : null }));
    const bald = list.filter((r) => r.total === 0).map((r) => r.index);
    const scored = list.filter((r) => r.total > 0);
    let punished = [];
    let lowest = null;
    if (scored.length) {
      lowest = Math.min(...scored.map((r) => r.total));
      punished = scored.filter((r) => r.total === lowest).map((r) => r.index);
    }
    return { bald, punished, lowest, allBald: scored.length === 0 };
  }

  function beginPunishment(game) {
    game.current = { playerIndex: game.queue[game.queueAt], card: null, target: null, done: null };
  }

  function settleQingquRound(game) {
    const outcome = qingquRoundOutcome(game.rolls);
    game.result = outcome;
    game.queue = outcome.punished.slice();
    game.queueAt = 0;
    game.phase = "result";
    game.current = null;
    game.punishLog = [];
    if (game.queue.length) beginPunishment(game);
    else game.phase = "roundDone";
    return outcome;
  }

  function applyQingquRoll(game, dice) {
    if (!game || game.phase !== "roll") return null;
    const total = totalOf(dice);
    game.dice = dice.slice();
    game.rolled = true;
    game.rolls[game.turn] = { dice: dice.slice(), total };
    if (game.rolls.every(Boolean)) settleQingquRound(game);
    else game.turn = (game.turn + 1) % game.players.length;
    return total;
  }

  function drawQingquCard(game, random) {
    if (!game.current) return null;
    if (game.current.card) return game.current.card;
    if (game.obhot && root.OBHotCore) {
      const tiers = root.OBHotUI ? root.OBHotUI.tiers("balddice") : game.obhotTiers;
      const drawn = root.OBHotCore.obhotDraw(game.obhot, tiers, typeof random === "function" ? random : Math.random);
      if (!drawn) {
        if (game.obhot.pending) game.current.obhotWaiting = true;
        return null;
      }
      game.current.obhotWaiting = false;
      game.reshuffled = false;
      game.current.card = drawn.text;
      return game.current.card;
    }
    game.reshuffled = false;
    if (!game.pile.length) {
      game.pile = shuffleList(game.deck, random);
      game.reshuffled = true;
    }
    game.current.card = game.pile.pop();
    return game.current.card;
  }

  function pairingAllowedQ(a, b, rules) {
    if (a === "M" && b === "M") return rules.allowMM !== false;
    if (a === "F" && b === "F") return rules.allowFF !== false;
    return rules.allowMF !== false;
  }

  function eligibleQingquTargets(game, playerIndex) {
    const me = game.players[playerIndex];
    return game.players.map((_, i) => i).filter((i) => i !== playerIndex && pairingAllowedQ(me.gender, game.players[i].gender, game.setup));
  }

  function qingquTargetOptions(game, playerIndex) {
    const eligible = eligibleQingquTargets(game, playerIndex);
    const options = eligible.map((i) => ({ kind: "one", indices: [i] }));
    if (game.setup.multi) {
      if (eligible.length >= 2) options.push({ kind: "two", pool: eligible });
      if (eligible.length >= 3) options.push({ kind: "three", pool: eligible });
      if (eligible.length >= 2) options.push({ kind: "all", indices: eligible.slice() });
    }
    return options;
  }

  function qingquTargetLabel(game, kind, indices) {
    const names = indices.map((i) => game.players[i].name).join("、");
    if (kind === "two") return "兩位（" + names + "）";
    if (kind === "three") return "三位（" + names + "）";
    if (kind === "all") return "所有人（" + names + "）";
    return names;
  }

  function rollQingquTarget(game, random, pick) {
    if (!game.current) return null;
    if (!game.current.card && game.current.punishMode !== "chance") return null;
    const rnd = typeof random === "function" ? random : Math.random;
    const options = qingquTargetOptions(game, game.current.playerIndex);
    if (!options.length) {
      game.current.target = { empty: true, label: "沒有符合的對象，罰喝一杯", indices: [], kind: "none" };
      return game.current.target;
    }
    const slot = Number.isInteger(pick) ? Math.abs(pick) % options.length : Math.floor(rnd() * options.length);
    const opt = options[slot];
    let indices = opt.indices;
    if (opt.kind === "two" || opt.kind === "three") {
      const pool = shuffleList(opt.pool, rnd);
      indices = pool.slice(0, opt.kind === "two" ? 2 : 3).sort((a, b) => a - b);
    }
    game.current.target = { empty: false, kind: opt.kind, indices, label: qingquTargetLabel(game, opt.kind, indices) };
    return game.current.target;
  }


  function baldDiceOn(setup, versionId) {
    const id = versionId || setup?.activeVersion || "custom";
    if (id === "obhot") return false;
    // Only explicit user changes are stored in diceToggles; every version defaults to on.
    if (setup?.diceToggles && typeof setup.diceToggles[id] === "boolean") return setup.diceToggles[id];
    return true;
  }

  function pickFrom(list, random) {
    const arr = Array.isArray(list) && list.length ? list : ["—"];
    const r = typeof random === "function" ? random() : Math.random();
    const idx = Math.floor(r * arr.length);
    return { value: arr[idx], face: (idx % 6) + 1 };
  }

  function chooseQingquMode(game, mode) {
    const cur = game?.current;
    if (!cur || !game.diceOn) return null;
    if (cur.punishMode === "destiny" || cur.punishMode === "chance") return cur.punishMode;
    if (mode !== "destiny" && mode !== "chance") return null;
    cur.punishMode = mode;
    if (mode === "chance") cur.card = null;
    return mode;
  }

  function rollQingquDuration(game, pools, random) {
    const cur = game?.current;
    if (!cur) return null;
    const tier = baldDurationTier(game.round);
    const list = pools?.[tier]?.durations;
    const pick = pickFrom(list, random);
    cur.duration = pick.value;
    cur.durationFace = pick.face;
    cur.tier = tier;
    return cur.duration;
  }

  function rollQingquChance(game, pools, random) {
    const cur = game?.current;
    if (!cur || cur.punishMode !== "chance") return null;
    const tier = baldDurationTier(game.round);
    const pool = pools?.[tier] || {};
    cur.tier = tier;
    cur.action = pickFrom(pool.actions, random).value;
    cur.part = pickFrom(pool.parts, random).value;
    if (!cur.target) rollQingquTarget(game, random);
    if (!cur.duration) rollQingquDuration(game, pools, random);
    const who = game.players[cur.playerIndex]?.name || "";
    const target = cur.target?.label || "";
    cur.sentence = cur.target?.empty ? "沒有符合的對象，罰喝一杯" : who + " 對 " + target + " 的 " + cur.part + " 執行「" + cur.action + "」× " + cur.duration;
    return cur.sentence;
  }

  function finishPunishment(game, outcome) {
    if (!game.current) return;
    const cur = game.current;
    cur.done = outcome === "skip" ? "skip" : "done";
    game.punishLog.push({
      playerIndex: cur.playerIndex,
      name: game.players[cur.playerIndex].name,
      card: cur.card,
      target: cur.target ? cur.target.label : "",
      outcome: cur.done,
    });
    game.queueAt += 1;
    if (game.queueAt < game.queue.length) beginPunishment(game);
    else { game.current = null; game.phase = "roundDone"; }
  }

  function nextQingquRound(game) {
    game.history.unshift({
      round: game.round,
      scores: game.rolls.map((r, i) => ({ name: game.players[i].name, total: r ? r.total : null })),
      bald: (game.result?.bald || []).map((i) => game.players[i].name),
      punished: (game.punishLog || []).slice(),
    });
    game.history = game.history.slice(0, 12);
    game.punishLog = [];
    game.round += 1;
    game.turn = 0;
    game.phase = "roll";
    game.dice = [0, 0, 0, 0, 0, 0];
    game.rolled = false;
    game.rolls = Array.from({ length: game.players.length }, () => null);
    game.result = null;
    game.queue = [];
    game.queueAt = 0;
    game.current = null;
  }

  function setQingquDeck(game, deck) {
    game.deck = normalizeDeck(deck);
    game.setup.deck = game.deck.slice();
    game.pile = shuffleList(game.deck);
  }


  function cleanDeckCards(input) {
    if (!Array.isArray(input)) return [];
    return input.map(cleanCard).filter(Boolean).slice(0, 200);
  }

  function normalizeQingquDecks(src) {
    const out = [];
    const seen = new Set(["default"]);
    if (Array.isArray(src.decks)) {
      for (const item of src.decks) {
        if (!item || typeof item !== "object") continue;
        const id = String(item.id || "");
        if (!/^deck-[a-z0-9]+$/.test(id) || seen.has(id)) continue;
        seen.add(id);
        out.push({ id, name: cleanName(item.name, "自訂卡組"), cards: cleanDeckCards(item.cards) });
        if (out.length >= 30) break;
      }
      return out;
    }
    if (Array.isArray(src.deck)) {
      const cards = cleanDeckCards(src.deck);
      const same = cards.length === DEFAULT_QINGQU_CARDS.length && cards.every((c, i) => c === DEFAULT_QINGQU_CARDS[i]);
      if (cards.length && !same) out.push({ id: "deck-legacy", name: "自訂卡組", cards });
    }
    return out;
  }

  function newDeckId(setup) {
    let n = Date.now().toString(36);
    while (setup.decks.some((d) => d.id === "deck-" + n)) n += "x";
    return "deck-" + n;
  }

  function uniqueDeckName(name, setup) {
    const taken = new Set(["預設卡組", ...setup.decks.map((d) => d.name)]);
    if (!taken.has(name)) return name;
    for (let i = 2; i < 1000; i += 1) {
      const suffix = "(" + i + ")";
      const cand = [...name].slice(0, 12 - suffix.length).join("") + suffix;
      if (!taken.has(cand)) return cand;
    }
    return name;
  }

  function addQingquDeck(setupInput, name, cards) {
    const setup = normalizeQingqu(setupInput);
    const id = newDeckId(setup);
    setup.decks.push({ id, name: uniqueDeckName(cleanName(name, "自訂卡組"), setup), cards: cleanDeckCards(cards) });
    return { setup: normalizeQingqu(setup), id };
  }

  function renameQingquDeck(setupInput, id, name) {
    const setup = normalizeQingqu(setupInput);
    const deck = setup.decks.find((d) => d.id === id);
    if (deck) {
      const next = cleanName(name, deck.name);
      if (next !== deck.name) deck.name = uniqueDeckName(next, { decks: setup.decks.filter((d) => d.id !== id) });
    }
    return normalizeQingqu(setup);
  }

  function removeQingquDeck(setupInput, id) {
    const setup = normalizeQingqu(setupInput);
    setup.decks = setup.decks.filter((d) => d.id !== id);
    if (setup.activeDeck === id) setup.activeDeck = "default";
    return normalizeQingqu(setup);
  }

  function setQingquDeckCards(setupInput, id, cards) {
    const setup = normalizeQingqu(setupInput);
    const deck = setup.decks.find((d) => d.id === id);
    if (deck) deck.cards = cleanDeckCards(cards);
    return normalizeQingqu(setup);
  }

  function selectQingquDeck(setupInput, id) {
    const setup = normalizeQingqu(setupInput);
    if (id === "default" || setup.decks.some((d) => d.id === id)) setup.activeDeck = id;
    return normalizeQingqu(setup);
  }

  function qingquDeckCards(setup, id) {
    if (id === "default") return DEFAULT_QINGQU_CARDS.slice();
    const deck = (setup.decks || []).find((d) => d.id === id);
    return deck ? deck.cards.slice() : [];
  }

  const api = { BALD_BUILTIN_CARDS_KEY, baldBuiltinOverride, saveBaldBuiltinOverride, FACES, rollDie, rollAll, totalOf, isValidRoll, defaultSetup, normalizeSetup, createPoolGame, applyRoll, conservedTotal, standings, DEFAULT_QINGQU_CARDS, defaultQingqu, normalizeQingqu, normalizeDeck, parseQingquBulk, formatQingquBulk, createQingquGame, applyQingquRoll, qingquRoundOutcome, drawQingquCard, eligibleQingquTargets, qingquTargetOptions, rollQingquTarget, finishPunishment, nextQingquRound, setQingquDeck, addQingquDeck, renameQingquDeck, removeQingquDeck, setQingquDeckCards, selectQingquDeck, qingquDeckCards, uniqueDeckName, baldDiceOn, chooseQingquMode, rollQingquDuration, rollQingquChance, linkBaldVersionDecks, BALD_BUILTIN_VERSIONS, isBaldBuiltinVersion, baldVersionList, baldDurationTier, drawableCards, isMoveCardText };
  root.BaldRules = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
