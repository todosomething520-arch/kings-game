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

  const api = { FACES, rollDie, rollAll, totalOf, isValidRoll, defaultSetup, normalizeSetup, createPoolGame, applyRoll, conservedTotal, standings };
  root.BaldRules = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
