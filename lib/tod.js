import { normalizeVersions } from "./deck-versions.js";
import crypto from "node:crypto";
import { defaultTodDeck, normalizeTodDeck, todPrompts } from "./tod-deck.js";
import { obhotCreate, obhotDraw, obhotChoose, obhotUpgrade, obhotTiers, obhotValidTiers } from "./obhot.js";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const TOD_MIN = 2;
export const TOD_MAX = 12;

export class TodError extends Error {
  constructor(message) {
    super(message);
    this.name = "TodError";
  }
}

function cleanNickname(input) {
  const text = String(input ?? "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim();
  const chars = [...text];
  if (!chars.length) throw new TodError("先取一個暱稱");
  if (chars.length > 12) throw new TodError("暱稱最多 12 個字");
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

export function createTodStore() {
  const rooms = new Map();
  const sockets = new Map();

  function makeCode() {
    for (let i = 0; i < 8; i += 1) {
      let code = "";
      for (let n = 0; n < 4; n += 1) code += ALPHABET[crypto.randomInt(ALPHABET.length)];
      if (!rooms.has(code)) return code;
    }
    throw new TodError("現在房間有點多，稍後再試");
  }

  function getRoom(code) {
    const room = rooms.get(normalizeCode(code));
    if (!room) throw new TodError("找不到這間房間，再對一下代碼");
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
    throw new TodError("這個暱稱太擠了，換一個吧");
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

  function connected(room) {
    return [...room.players.values()].filter((player) => player.connected).sort((a, b) => a.joinedAt - b.joinedAt);
  }

  function assertHost(room, actorId) {
    if (room.hostId !== actorId) throw new TodError("只有主持人可以做這個");
  }

  function pickPlayer(room) {
    const pool = connected(room);
    if (pool.length < TOD_MIN) throw new TodError("至少要 2 個人在線上");
    if (room.pickMode === "sequential") {
      room.cursor = (room.cursor + 1) % pool.length;
      return pool[room.cursor];
    }
    const index = crypto.randomInt(pool.length);
    room.cursor = index;
    room.spin = Date.now();
    return pool[index];
  }

  function personalPool(room, kind, overrides) {
    const own = overrides && overrides[room.level];
    if (!own) return null;
    const list = kind === "dare" ? own.dares : own.truths;
    if (!Array.isArray(list)) return null;
    return list.map((text, i) => ({ id: "mine-" + room.level + "-" + kind + "-" + i, text, kind, level: room.level }));
  }

  function draw(room, kind, overrides) {
    if (room.level === "obhot") {
      if (!room.obhot) room.obhot = obhotCreate();
      if (room.obhot.pending) throw new TodError("請先選擇是否升級恥度");
      let list = null;
      const own = overrides && overrides.obhot;
      if (own) {
        const first = kind === "dare" ? own.dares : own.truths;
        const second = kind === "dare" ? own.truths : own.dares;
        list = Array.isArray(first) && first.length ? first : Array.isArray(second) && second.length ? second : null;
      }
      let tiers = obhotValidTiers(room.obhotTiers) ? room.obhotTiers : obhotTiers();
      if (list) tiers = obhotTiers(list).map((t, i) => t.length ? t : [list[list.length < 4 ? Math.min(i, list.length - 1) : 0]]);
      if (own && own.tiers) {
        const key = kind === "dare" ? "dares" : "truths";
        const other = key === "dares" ? "truths" : "dares";
        const selected = Array.isArray(own[key]) && own[key].length ? key : other;
        if (obhotValidTiers(own.tiers[selected])) tiers = own.tiers[selected].map((t) => t.slice());
      }
      const drawn = obhotDraw(room.obhot, tiers, () => crypto.randomInt(1000000) / 1000000);
      if (!drawn) throw new TodError("這一層還沒有題目");
      room.reshuffled = false;
      room.card = { kind, text: drawn.text, level: room.level, tier: drawn.tier };
      room.status = "card";
      return;
    }
    let legacyOfficial = null;
    const legacyDefault = overrides && (room.level === "lv6" || room.level === "lv7") && overrides.__officialLegacy?.[room.level];
    if (legacyDefault && !(room.deckRemoved || []).includes(room.level)) {
      const key = kind === "dare" ? "dares" : "truths";
      const factory = defaultTodDeck().levels.find((l) => l.id === room.level);
      const current = todPrompts(room.level, kind, room.customDeck);
      if (Array.isArray(legacyDefault[key]) && legacyDefault[key].length
        && JSON.stringify(current.map((x) => x.text)) === JSON.stringify(factory[key].map((x) => x.text))) {
        legacyOfficial = legacyDefault[key].map((text, i) => ({ id: "official-" + room.level + "-" + key + "-" + i, text, kind, level: room.level }));
      }
    }
    const pool = personalPool(room, kind, overrides) || extraPrompts(room, kind) || legacyOfficial || todPrompts(room.level, kind, room.customDeck);
    if (!pool.length) throw new TodError("這一層還沒有題目，請主持人先加幾條");
    const key = `${room.level}:${kind}`;
    const used = room.used[key] || [];
    let fresh = pool.filter((item) => !used.includes(item.id));
    if (!fresh.length) {
      room.used[key] = [];
      fresh = pool;
      room.reshuffled = true;
    } else {
      room.reshuffled = false;
    }
    const card = fresh[crypto.randomInt(fresh.length)];
    room.used[key] = [...(room.used[key] || []), card.id];
    room.card = { kind: card.kind, text: card.text, level: room.level };
    room.status = "card";
  }

  function beginTurn(room) {
    const player = pickPlayer(room);
    room.currentId = player.id;
    room.card = null;
    room.status = "choose";
    room.round += 1;
  }

  return {
    rooms,
    create({ nickname }) {
      const room = {
        code: makeCode(),
        hostId: null,
        status: "lobby",
        pickMode: "random",
        level: "lv1",
        players: new Map(),
        cursor: -1,
        currentId: null,
        card: null,
        used: {},
        round: 0,
        spin: 0,
        reshuffled: false,
        customDeck: defaultTodDeck(),
        notice: null,
        noticeSeq: 0,
      };
      const player = makePlayer(cleanNickname(nickname));
      room.hostId = player.id;
      room.players.set(player.id, player);
      rooms.set(room.code, room);
      return { session: sessionOf(room, player), room };
    },
    join({ code, nickname }) {
      const room = getRoom(code);
      if (room.players.size >= TOD_MAX) throw new TodError("這個房間滿了（最多 12 人）");
      const player = makePlayer(uniqueNick(room, cleanNickname(nickname)));
      room.players.set(player.id, player);
      return { session: sessionOf(room, player), room };
    },
    reconnect({ code, playerId, token }) {
      const room = getRoom(code);
      const player = room.players.get(playerId);
      if (!player || !tokensMatch(player.token, token)) throw new TodError("重新連線失敗，請再加入一次");
      return { room, player };
    },
    bind({ code, playerId, socketId }) {
      const room = getRoom(code);
      const player = room.players.get(playerId);
      if (!player) throw new TodError("重新連線失敗，請再加入一次");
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
      if (room.hostId === playerId) {
        const next = connected(room)[0] || [...room.players.values()][0];
        room.hostId = next.id;
      }
      if (room.currentId === playerId && room.status !== "lobby") beginTurn(room);
      return { room };
    },
    setSettings(code, actorId, payload) {
      const room = getRoom(code);
      assertHost(room, actorId);
      if (payload?.pickMode === "sequential" || payload?.pickMode === "random") room.pickMode = payload.pickMode;
      if (/^(lv[1-7]|obhot|tv-[a-z0-9]{1,20})$/.test(payload?.level)) {
        if (payload.level === "obhot" && room.level !== "obhot") room.obhot = obhotCreate();
        room.level = payload.level;
      }
      return room;
    },
    setDeckVersions(code, actorId, payload) {
      const room = getRoom(code);
      assertHost(room, actorId);
      room.deckVersions = normalizeVersions("truth", payload);
      room.deckRemoved = Array.isArray(payload?.removed) ? payload.removed.filter((id) => id === "lv6" || id === "lv7") : [];
      return room;
    },

    setCustomDeck(code, actorId, payload) {
      const room = getRoom(code);
      assertHost(room, actorId);
      room.customDeck = normalizeTodDeck(payload);
      return room;
    },
    start(code, actorId) {
      const room = getRoom(code);
      assertHost(room, actorId);
      if (room.status !== "lobby") throw new TodError("這一局已經開始了");
      if (connected(room).length < TOD_MIN) throw new TodError("至少要 2 個人在線上才能開始");
      room.cursor = -1;
      room.round = 0;
      room.used = {};
      if (room.level === "obhot") room.obhot = obhotCreate();
      beginTurn(room);
      return room;
    },
    obhotChoose(code, actorId, payload = {}) {
      const room = getRoom(code);
      if (room.level !== "obhot" || !room.obhot || room.status === "lobby") throw new TodError("現在還不能調整恥度");
      if (room.hostId !== actorId && room.currentId !== actorId) throw new TodError("只有主持人或目前的玩家可以調整恥度");
      const action = payload?.action;
      const ok = action === "manual" ? obhotUpgrade(room.obhot)
        : (action === "upgrade" || action === "stay") ? obhotChoose(room.obhot, action === "upgrade") : false;
      if (!ok) throw new TodError("現在還不能調整恥度");
      return room;
    },
    currentAccount(code) {
      const room = getRoom(code);
      const player = room.players.get(room.currentId);
      return player?.accountId || null;
    },
    choose(code, actorId, kind, overrides) {
      const room = getRoom(code);
      if (room.status !== "choose") throw new TodError("現在還不能選");
      if (room.currentId !== actorId && room.hostId !== actorId) throw new TodError("輪到被抽中的人來選");
      const picked = kind === "random" ? (crypto.randomInt(2) === 0 ? "truth" : "dare") : kind;
      if (picked !== "truth" && picked !== "dare") throw new TodError("請選真心話或大冒險");
      draw(room, picked, overrides);
      return room;
    },
    redraw(code, actorId, overrides) {
      const room = getRoom(code);
      if (room.status !== "card" || !room.card) throw new TodError("現在沒有題目可以換");
      if (room.currentId !== actorId && room.hostId !== actorId) throw new TodError("輪到被抽中的人來換");
      draw(room, room.card.kind, overrides);
      return room;
    },
    next(code, actorId) {
      const room = getRoom(code);
      if (room.status !== "card" && room.status !== "choose") throw new TodError("現在還不能換人");
      if (room.currentId !== actorId && room.hostId !== actorId) throw new TodError("輪到被抽中的人或主持人");
      beginTurn(room);
      return room;
    },
    view(room, viewerId) {
      const viewer = room.players.get(viewerId);
      const current = room.players.get(room.currentId);
      return {
        code: room.code,
        status: room.status,
        pickMode: room.pickMode,
        level: room.level,
        ...(room.level === "obhot" && room.obhot ? { obhot: { tier: room.obhot.tier, count: room.obhot.count, total: room.obhot.total, pending: room.obhot.pending } } : {}),
        round: room.round,
        spin: room.spin,
        reshuffled: room.reshuffled,
        minPlayers: TOD_MIN,
        maxPlayers: TOD_MAX,
        connectedCount: connected(room).length,
        customDeck: room.customDeck,
        deckVersions: room.deckVersions || [],
        deckRemoved: room.deckRemoved || [],
        current: current ? { id: current.id, nickname: current.nickname } : null,
        card: room.card,
        you: viewer ? {
          id: viewer.id,
          nickname: viewer.nickname,
          isHost: room.hostId === viewer.id,
          isCurrent: room.currentId === viewer.id,
        } : null,
        players: [...room.players.values()].sort((a, b) => a.joinedAt - b.joinedAt).map((player) => ({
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

function extraPrompts(room, kind) {
  const level = room.level;
  if (level === "lv6" || level === "lv7") {
    if ((room.deckRemoved || []).includes(level)) return [];
    return null;
  }
  if (!/^tv-[a-z0-9]{1,20}$/.test(String(level))) return null;
  const v = (room.deckVersions || []).find((x) => x.id === level);
  const list = v ? (kind === "dare" ? v.dares : v.truths) : [];
  return (list || []).map((e) => ({ id: e.id, text: e.text, kind, level }));
}
