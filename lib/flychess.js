import crypto from "node:crypto";
import {
  createFlyGame,
  setObhotBoardTiers,
  finishCelebration,
  modeById,
  hasPartnerDice,
  isHotDiceMode,
  diceActive,
  diceToggleFor,
  normalizeDiceToggles,
  normalizeSpecialVersions,
  setSpecialVersions as applySpecialVersions,
  getSpecialVersions,
  normalizeHotPools,
  normalizeSpecialPunishments,
  applySpecialPunishments,
  defaultSpecials,
  normalizeSpecialList,
  rollHotDice,
  setPlayerGenders,
  setPairingRules,
  addFlyPlayer,
  removeFlyPlayer,
  canResizePlayers,
  moveClassic,
  normalizeBoard,
  defaultBoard,
  publicFlyGame,
  renamePlayers,
  resolveSpiral,
  rollClassic,
  rollPartner,
  rollSpiral,
  skipClassic,
} from "./flychess-rules.js";

import { obhotChoose, obhotUpgrade } from "./obhot.js";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";


function poolCategory(mode) {
  return mode.category || "couple";
}

function resolveMode(room, modeId) {
  const prev = getSpecialVersions();
  if (room.specialVersions) applySpecialVersions(room.specialVersions);
  try {
    const mode = modeById(modeId);
    return mode.id;
  } finally {
    applySpecialVersions(prev);
  }
}

export class FlyError extends Error {
  constructor(message) {
    super(message);
    this.name = "FlyError";
  }
}

function cleanNickname(input) {
  const text = String(input ?? "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim();
  const chars = [...text];
  if (!chars.length) throw new FlyError("先取一個暱稱");
  if (chars.length > 12) throw new FlyError("暱稱最多 12 個字");
  return chars.join("");
}

function normalizeCode(input) {
  return String(input ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function tokensMatch(a, b) {
  const left = Buffer.from(String(a ?? ""));
  const right = Buffer.from(String(b ?? ""));
  if (!left.length || left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

export function createFlyStore() {
  const rooms = new Map();
  const sockets = new Map();

  function makeCode() {
    for (let i = 0; i < 8; i += 1) {
      let code = "";
      for (let n = 0; n < 4; n += 1) code += ALPHABET[crypto.randomInt(ALPHABET.length)];
      if (!rooms.has(code)) return code;
    }
    throw new FlyError("現在房間有點多，稍後再試");
  }

  function getRoom(code) {
    const room = rooms.get(normalizeCode(code));
    if (!room) throw new FlyError("找不到這間房間，再對一下代碼");
    return room;
  }

  function uniqueNick(room, base) {
    const taken = new Set([...room.players.values()].map((player) => player.nickname));
    if (!taken.has(base)) return base;
    const stem = [...base].slice(0, 10).join("");
    for (let i = 2; i < 100; i += 1) {
      const next = `${stem}${i}`;
      if (!taken.has(next)) return next;
    }
    throw new FlyError("這個暱稱太擠了，換一個吧");
  }

  function makePlayer(nickname) {
    return {
      id: crypto.randomBytes(8).toString("hex"),
      nickname,
      token: crypto.randomBytes(18).toString("base64url"),
      socketId: null,
      connected: false,
      joinedAt: Date.now(),
    };
  }

  function sessionOf(room, player) {
    return { code: room.code, playerId: player.id, token: player.token, nickname: player.nickname };
  }

  function seated(room) {
    return [...room.players.values()].sort((a, b) => a.joinedAt - b.joinedAt);
  }

  function assertHost(room, actorId) {
    if (room.hostId !== actorId) throw new FlyError("只有主持人可以做這個");
  }

  function currentId(room) {
    return room.game?.players[room.game.turn]?.id;
  }

  return {
    rooms,
    create({ nickname }) {
      const room = {
        code: makeCode(),
        hostId: null,
        status: "lobby",
        mode: "classic",
        planeCount: 4,
        boards: {},
        hotPools: {},
        diceToggles: {},
        specialVersions: null,
        genders: {},
        pairingRules: null,
        players: new Map(),
        game: null,
      };
      const player = makePlayer(cleanNickname(nickname));
      room.hostId = player.id;
      room.players.set(player.id, player);
      rooms.set(room.code, room);
      return { session: sessionOf(room, player), room };
    },
    join({ code, nickname }) {
      const room = getRoom(code);
      if (room.status !== "lobby") throw new FlyError("這一局已經開始了");
      if (room.players.size >= 10) throw new FlyError("飛行棋最多 10 人");
      const player = makePlayer(uniqueNick(room, cleanNickname(nickname)));
      room.players.set(player.id, player);
      return { session: sessionOf(room, player), room };
    },
    reconnect({ code, playerId, token }) {
      const room = getRoom(code);
      const player = room.players.get(playerId);
      if (!player || !tokensMatch(player.token, token)) throw new FlyError("重新連線失敗，請再加入一次");
      return { room, player };
    },
    bind({ code, playerId, socketId }) {
      const room = getRoom(code);
      const player = room.players.get(playerId);
      if (!player) throw new FlyError("重新連線失敗，請再加入一次");
      const previousSocketId = player.socketId && player.socketId !== socketId ? player.socketId : null;
      if (player.socketId) sockets.delete(player.socketId);
      player.socketId = socketId;
      player.connected = true;
      sockets.set(socketId, { code: room.code, playerId });
      return { room, previousSocketId };
    },
    bindingFor(socketId) {
      return sockets.get(socketId) ?? null;
    },
    markDisconnected(socketId) {
      const binding = sockets.get(socketId);
      if (!binding) return null;
      sockets.delete(socketId);
      const room = rooms.get(binding.code);
      const player = room?.players.get(binding.playerId);
      if (!player || player.socketId !== socketId) return null;
      player.connected = false;
      player.socketId = null;
      return { room };
    },
    leave(code, playerId) {
      const room = rooms.get(normalizeCode(code));
      if (!room) return { room: null };
      const player = room.players.get(playerId);
      if (!player) return { room };
      if (player.socketId) sockets.delete(player.socketId);
      room.players.delete(playerId);
      if (!room.players.size) {
        rooms.delete(room.code);
        return { room: null };
      }
      if (room.hostId === playerId) room.hostId = seated(room)[0].id;
      return { room };
    },
    setMode(code, actorId, modeId) {
      const room = getRoom(code);
      assertHost(room, actorId);
      if (room.status !== "lobby") throw new FlyError("開始後不能換模式");
      room.mode = resolveMode(room, modeId);
      return room;
    },
    setBoard(code, actorId, payload) {
      const room = getRoom(code);
      assertHost(room, actorId);
      const modeId = resolveMode(room, payload?.mode || room.mode);
      const board = normalizeBoard(modeId, payload?.board);
      room.boards[modeId] = board;
      if (room.game?.kind === "spiral" && room.game.mode === modeId) room.game.board = board;
      return room;
    },
    setCell(code, actorId, payload) {
      const room = getRoom(code);
      assertHost(room, actorId);
      const modeId = resolveMode(room, payload?.mode || room.mode);
      const board = normalizeBoard(modeId, room.boards[modeId] || (room.game?.mode === modeId ? room.game.board : null));
      const cell = Number(payload?.cell);
      if (!Number.isInteger(cell) || cell < 0 || cell >= board.length) throw new FlyError("沒有這一格");
      const previous = board[cell];
      const replacement = payload.reset === true ? defaultBoard(modeId)[cell] : { ...previous, text: payload.text, label: payload.label };
      if (payload.reset !== true && ["back", "forward", "reroll"].some((key) => Object.hasOwn(payload, key))) {
        replacement.back = payload.back ?? 0;
        replacement.forward = payload.forward ?? 0;
        replacement.reroll = payload.reroll === true;
      }
      board[cell] = normalizeBoard(modeId, board.map((item, index) => index === cell ? replacement : item))[cell];
      room.boards[modeId] = board;
      if (room.game?.kind === "spiral" && room.game.mode === modeId) room.game.board = board;
      return room;
    },
    setSettings(code, actorId, payload) {
      const room = getRoom(code);
      assertHost(room, actorId);
      if (room.status !== "lobby") throw new FlyError("開始後不能改設定");
      if (payload?.planeCount) room.planeCount = Math.min(4, Math.max(1, Number(payload.planeCount) || 4));
      return room;
    },
    start(code, actorId, options = null) {
      const room = getRoom(code);
      assertHost(room, actorId);
      if (room.status !== "lobby") throw new FlyError("這一局已經開始了");
      const mode = modeById(room.mode);
      const players = seated(room);
      if (players.length < mode.min || players.length > mode.max) {
        throw new FlyError(`${mode.name}需要 ${mode.min === mode.max ? mode.min : `${mode.min} 到 ${mode.max}`} 人`);
      }
      room.game = createFlyGame(players, room.mode, room.boards[room.mode], room.planeCount, room.hotPools[poolCategory(mode)]);
      if (room.game.mode === "obhot" && options?.obhotTiers) setObhotBoardTiers(room.game, options.obhotTiers);
      if (room.game.kind === "spiral") room.game.diceOn = diceToggleFor(room.mode, room.diceToggles);
      if (room.game.kind === "spiral") {
        const list = room.specialLists?.[room.mode];
        if (Array.isArray(list)) applySpecialPunishments(room.game, list);
        else if (room.hotSpecials?.[poolCategory(mode)] && defaultSpecials(room.mode).length) applySpecialPunishments(room.game, room.hotSpecials[poolCategory(mode)]);
      }
      if (room.game.kind === "spiral") {
        if (room.genders[room.mode]) setPlayerGenders(room.game, room.genders[room.mode]);
        if (room.pairingRules) setPairingRules(room.game, room.pairingRules);
      }
      room.status = "play";
      return room;
    },
    roll(code, actorId, dice = crypto.randomInt(1, 7)) {
      const room = getRoom(code);
      if (!room.game || room.status !== "play") throw new FlyError("還沒開始");
      if (room.game.status !== "roll") throw new FlyError("現在還不能擲骰");
      if (currentId(room) !== actorId && room.hostId !== actorId) throw new FlyError("還沒輪到你");
      const value = Number.isInteger(dice) ? dice : crypto.randomInt(1, 7);
      if (room.game.kind === "classic") rollClassic(room.game, value);
      else rollSpiral(room.game, value);
      return room;
    },
    move(code, actorId, planeId) {
      const room = getRoom(code);
      if (!room.game || room.game.kind !== "classic") throw new FlyError("現在不能選飛機");
      if (currentId(room) !== actorId && room.hostId !== actorId) throw new FlyError("還沒輪到你");
      moveClassic(room.game, planeId);
      if (room.game.status === "won") room.status = "won";
      return room;
    },
    skip(code, actorId) {
      const room = getRoom(code);
      if (!room.game || room.game.kind !== "classic") throw new FlyError("現在不能跳過");
      if (currentId(room) !== actorId && room.hostId !== actorId) throw new FlyError("還沒輪到你");
      skipClassic(room.game);
      return room;
    },
    rename(code, actorId, names) {
      const room = getRoom(code);
      if (!room.players.has(actorId)) throw new FlyError("你不在這間房間裡");
      const list = Array.isArray(names) ? names : [];
      seated(room).forEach((player, index) => {
        if (list[index] == null) return;
        player.nickname = cleanNickname(list[index]);
      });
      if (room.game) renamePlayers(room.game, seated(room).map((player) => player.nickname));
      return room;
    },
    partner(code, actorId, pick) {
      const room = getRoom(code);
      if (!room.game || !hasPartnerDice(room.game.mode)) throw new FlyError("只有 3P 版有互動對象骰子");
      if (!room.players.has(actorId)) throw new FlyError("你不在這間房間裡");
      const slot = Number.isInteger(pick) ? pick : crypto.randomInt(0, 2);
      rollPartner(room.game, slot);
      return room;
    },
    setHotPools(code, actorId, payload) {
      const room = getRoom(code);
      assertHost(room, actorId);
      const mode = modeById(payload?.mode || room.mode);
      const cat = payload?.category || mode.category || "couple";
      const pools = normalizeHotPools(payload?.pools);
      room.hotPools[cat] = pools;
      if (Array.isArray(payload?.specials)) {
        room.specialLists = room.specialLists || {};
        room.specialLists[mode.id] = normalizeSpecialList(payload.specials, mode.id);
      }
      if (room.game?.kind === "spiral") {
        if ((modeById(room.game.mode).category || "couple") === cat) room.game.hotPools = pools;
        if (Array.isArray(payload?.specials) && room.game.mode === mode.id) applySpecialPunishments(room.game, room.specialLists[mode.id]);
      }
      return room;
    },
    setPlayersMeta(code, actorId, payload) {
      const room = getRoom(code);
      if (!room.players.has(actorId)) throw new FlyError("你不在這間房間裡");
      const mode = modeById(payload?.mode || room.game?.mode || room.mode);
      if (Array.isArray(payload?.genders)) room.genders[mode.id] = payload.genders.map((g) => (g === "F" ? "F" : "M"));
      if (payload?.pairingRules) room.pairingRules = payload.pairingRules;
      if (room.game?.kind === "spiral") {
        if (Array.isArray(payload?.genders)) setPlayerGenders(room.game, payload.genders);
        if (payload?.pairingRules) setPairingRules(room.game, payload.pairingRules);
        if (room.game.partner) room.game.partner = null;
        if (room.game.task?.hotResult) room.game.task.hotResult = null;
      }
      return room;
    },
    addPlayer(code, actorId, payload) {
      const room = getRoom(code);
      assertHost(room, actorId);
      if (!room.game || room.game.kind !== "spiral") throw new FlyError("開始後才能新增玩家");
      try { addFlyPlayer(room.game, payload?.nickname, payload?.gender); } catch (err) { throw new FlyError(err.message); }
      return room;
    },
    removePlayer(code, actorId, payload) {
      const room = getRoom(code);
      assertHost(room, actorId);
      if (!room.game || room.game.kind !== "spiral") throw new FlyError("開始後才能移除玩家");
      try { removeFlyPlayer(room.game, payload?.index); } catch (err) { throw new FlyError(err.message); }
      return room;
    },
    rollHot(code, actorId, payload) {
      const room = getRoom(code);
      if (!room.game || !diceActive(room.game)) throw new FlyError("這一局沒有開啟四骰");
      if (!room.players.has(actorId)) throw new FlyError("你不在這間房間裡");
      const which = ["all", "action", "target", "part", "duration", "mode"].includes(payload?.which) ? payload.which : "all";
      rollHotDice(room.game, which, room.game.hotPools, { punishMode: payload?.punishMode });
      return room;
    },
    obhotChoose(code, actorId, payload = {}) {
      const room = getRoom(code);
      const g = room.game;
      if (!g?.obhot || room.status !== "play") throw new FlyError("現在還不能調整恥度");
      if (room.hostId !== actorId && currentId(room) !== actorId) throw new FlyError("只有主持人或目前的玩家可以調整恥度");
      const action = payload?.action;
      const ok = action === "manual" ? obhotUpgrade(g.obhot)
        : (action === "upgrade" || action === "stay") ? obhotChoose(g.obhot, action === "upgrade") : false;
      if (!ok) throw new FlyError("現在還不能調整恥度");
      return room;
    },
    resolve(code, actorId) {
      const room = getRoom(code);
      if (!room.game) throw new FlyError("還沒開始");
      if (room.game.status === "celebrate") {
        finishCelebration(room.game);
        room.status = "won";
        return room;
      }
      if (room.game.status !== "task") throw new FlyError("現在沒有任務");
      if (room.game.task.playerId !== actorId && room.hostId !== actorId) throw new FlyError("輪到踩到任務的人");
      resolveSpiral(room.game);
      return room;
    },
    setDiceToggle(code, actorId, payload) {
      const room = getRoom(code);
      assertHost(room, actorId);
      const modeId = resolveMode(room, payload?.mode || room.game?.mode || room.mode);
      const on = payload?.on === true;
      room.diceToggles = normalizeDiceToggles(room.diceToggles);
      room.diceToggles[modeId] = on;
      if (room.game?.kind === "spiral" && room.game.mode === modeId) {
        room.game.diceOn = on;
        if (room.game.task) {
          room.game.task.hotResult = null;
          if (!on) room.game.task.punishMode = null;
        }
      }
      return room;
    },
    setSpecialVersions(code, actorId, payload) {
      const room = getRoom(code);
      assertHost(room, actorId);
      room.specialVersions = normalizeSpecialVersions(payload?.versions);
      return room;
    },
    view(room, viewerId) {
      const viewer = room.players.get(viewerId);
      const prevVersions = getSpecialVersions();
      if (room.specialVersions) applySpecialVersions(room.specialVersions);
      const mode = modeById(room.mode);
      applySpecialVersions(prevVersions);
      return {
        code: room.code,
        status: room.status,
        mode: room.mode,
        modeName: mode.name,
        minPlayers: mode.min,
        maxPlayers: mode.max,
        planeCount: room.planeCount,
        boards: room.boards,
        hotPools: room.hotPools,
        specialLists: room.specialLists || {},
        diceToggles: room.diceToggles || {},
        specialVersions: room.specialVersions || null,
        pairingRules: room.pairingRules,
        game: room.game ? publicFlyGame(room.game) : null,
        currentId: room.game ? currentId(room) : null,
        you: viewer ? { id: viewer.id, nickname: viewer.nickname, isHost: room.hostId === viewer.id } : null,
        players: seated(room).map((player) => ({
          id: player.id,
          nickname: player.nickname,
          isHost: room.hostId === player.id,
          connected: player.connected,
          isYou: player.id === viewerId,
        })),
      };
    },
  };
}
