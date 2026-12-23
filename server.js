import express from "express";
import fs from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Server } from "socket.io";
import QRCode from "qrcode";
import { createStore, GameError, normalizeCode } from "./lib/game.js";
import { createAuth } from "./lib/auth.js";
import { createTodStore, TodError } from "./lib/tod.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CODE_PATTERN = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$/;

export function createServerApp(options = {}) {
  const app = express();
  const httpServer = createServer(app);
  const io = new Server(httpServer, { maxHttpBufferSize: 100_000 });
  const store = createStore();
  const tod = createTodStore();
  const auth = createAuth({ dataDir: options.dataDir, secret: options.sessionSecret });
  const graceTimers = new Map();

  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "32kb" }));

  function refuseCrossSite(req, res, next) {
    const site = req.get("sec-fetch-site");
    if (site && site !== "same-origin" && site !== "none") {
      res.status(403).json({ ok: false, error: "這個請求不是從本站送出的" });
      return;
    }
    next();
  }

  function sendUser(res, user, req) {
    res.setHeader("Set-Cookie", auth.cookieFor(user.id, req));
    res.json({ ok: true, user });
  }

  app.get("/api/me", (req, res) => {
    const user = auth.userFromCookie(req.headers.cookie);
    res.json({ ok: true, user });
  });

  app.post("/api/register", refuseCrossSite, (req, res) => {
    try {
      const user = auth.register(req.body || {});
      sendUser(res, user, req);
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message || "註冊失敗" });
    }
  });

  app.post("/api/login", refuseCrossSite, (req, res) => {
    try {
      const user = auth.login(req.body || {});
      sendUser(res, user, req);
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message || "登入失敗" });
    }
  });

  app.post("/api/logout", refuseCrossSite, (req, res) => {
    res.setHeader("Set-Cookie", auth.clearCookie(req));
    res.json({ ok: true });
  });

  app.patch("/api/me", refuseCrossSite, (req, res) => {
    const user = auth.userFromCookie(req.headers.cookie);
    if (!user) {
      res.status(401).json({ ok: false, error: "請先登入" });
      return;
    }
    try {
      const next = auth.updateNickname(user.id, req.body?.nickname);
      res.json({ ok: true, user: next });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message || "沒能改暱稱" });
    }
  });

  app.get("/health", (_req, res) => {
    res.status(200).type("text/plain").send("ok");
  });

  app.get("/rooms/:code/qr.svg", async (req, res) => {
    const code = normalizeCode(req.params.code);
    if (!CODE_PATTERN.test(code)) {
      res.status(404).type("text/plain").send("找不到");
      return;
    }
    const game = req.query.game === "truth" ? "truth" : "kings";
    const url = `${req.protocol}://${req.get("host")}/${game}?room=${code}`;
    try {
      const svg = await QRCode.toString(url, {
        type: "svg",
        margin: 1,
        width: 168,
        color: { dark: "#241018", light: "#fff7fb" },
      });
      res.set("Cache-Control", "public, max-age=86400");
      res.type("image/svg+xml").send(svg);
    } catch (err) {
      console.error(err);
      res.status(500).type("text/plain").send("QR 沒做成");
    }
  });

  app.get("/js/deck-core.js", (_req, res) => {
    const source = fs.readFileSync(path.join(__dirname, "lib", "deck.js"), "utf8").replace(/^export /gm, "");
    res.set("Cache-Control", "no-cache");
    res.type("application/javascript").send(`(() => {\n${source}\nwindow.DeckCore = {\n  LEVELS, BUILTIN, defaultCustomDeck, normalizeCustomDeck, canonicalDeck,\n  addEntry, updateEntry, deleteEntry, renameLevel, commandsFor, slotsOf,\n  fillTemplate, rollNumbers, labelFor, levelMeta\n};\n})();\n`);
  });

  app.get("/js/tod-deck.js", (_req, res) => {
    const source = fs.readFileSync(path.join(__dirname, "lib", "tod-deck.js"), "utf8").replace(/^export /gm, "");
    res.set("Cache-Control", "no-cache");
    res.type("application/javascript").send(`(() => {\n${source}\nwindow.TodDeck = {\n  TOD_LEVELS, TRUTH, DARE, defaultTodDeck, normalizeTodDeck, canonicalTodDeck, todPrompts, todLevelMeta\n};\n})();\n`);
  });

  const publicDir = path.join(__dirname, "public");
  app.use(
    express.static(publicDir, {
      index: "index.html",
      setHeaders(res, filePath) {
        if (filePath.endsWith(".html")) res.setHeader("Cache-Control", "no-cache");
      },
    }),
  );

  app.get(["/login", "/kings", "/truth"], (_req, res) => {
    res.setHeader("Cache-Control", "no-cache");
    res.sendFile(path.join(publicDir, "index.html"));
  });

  io.use((socket, next) => {
    const user = auth.userFromCookie(socket.handshake.headers.cookie);
    if (!user) {
      next(new Error("請先登入"));
      return;
    }
    socket.data.user = user;
    next();
  });

  function broadcast(room) {
    if (!room) return;
    for (const player of room.players.values()) {
      if (!player.socketId) continue;
      io.to(player.socketId).emit("state", store.view(room, player.id));
    }
  }

  function clearGrace(code, playerId) {
    const key = `${code}:${playerId}`;
    clearTimeout(graceTimers.get(key));
    graceTimers.delete(key);
  }

  function scheduleGrace(grace) {
    if (!grace) return;
    const key = `${grace.code}:${grace.playerId}`;
    clearTimeout(graceTimers.get(key));
    const timer = setTimeout(() => {
      graceTimers.delete(key);
      const result = store.resolveGrace(grace);
      if (result.changed) broadcast(result.room);
    }, store.GRACE_MS);
    timer.unref?.();
    graceTimers.set(key, timer);
  }

  function replaceSocket(previousSocketId) {
    if (!previousSocketId) return;
    const other = io.sockets.sockets.get(previousSocketId);
    if (!other) return;
    other.data.replaced = true;
    other.disconnect(true);
  }

  function publicSession(session) {
    return {
      code: session.code,
      playerId: session.playerId,
      token: session.token,
      nickname: session.nickname,
    };
  }

  io.on("connection", (socket) => {
    const fail = (ack, error) => {
      if (typeof ack === "function") ack({ ok: false, error });
    };
    const succeed = (ack, extra = {}) => {
      if (typeof ack === "function") ack({ ok: true, ...extra });
    };
    const guard = (ack, fn) => {
      try {
        return fn();
      } catch (err) {
        if (!(err instanceof GameError)) console.error(err);
        fail(ack, err instanceof GameError ? err.message : "發生了一點問題，再試一次");
        return null;
      }
    };

    function actor() {
      const binding = store.bindingFor(socket.id);
      if (!binding) throw new GameError("你不在房間裡");
      return binding;
    }

    function accept(session) {
      const bound = store.bind({
        code: session.code,
        playerId: session.playerId,
        socketId: socket.id,
      });
      clearGrace(session.code, session.playerId);
      replaceSocket(bound.previousSocketId);
      socket.emit("session", publicSession(session));
      broadcast(bound.room);
      return bound.room;
    }

    socket.on("room:create", (payload = {}, ack) => {
      const created = guard(ack, () => store.create({ nickname: payload.nickname }));
      if (!created) return;
      const room = guard(ack, () => accept(created.session));
      if (!room) return;
      succeed(ack, { session: publicSession(created.session) });
    });

    socket.on("room:join", (payload = {}, ack) => {
      const joined = guard(ack, () => store.join({ code: payload.code, nickname: payload.nickname }));
      if (!joined) return;
      const room = guard(ack, () => accept(joined.session));
      if (!room) return;
      succeed(ack, { session: publicSession(joined.session) });
    });

    socket.on("room:reconnect", (payload = {}, ack) => {
      const found = guard(ack, () => store.reconnect(payload));
      if (!found) return;
      const room = guard(ack, () => accept({
        code: found.room.code,
        playerId: found.player.id,
        token: found.player.token,
        nickname: found.player.nickname,
      }));
      if (!room) return;
      succeed(ack, {
        session: publicSession({
          code: found.room.code,
          playerId: found.player.id,
          token: found.player.token,
          nickname: found.player.nickname,
        }),
      });
    });

    socket.on("room:leave", (_payload = {}, ack) => {
      const binding = store.bindingFor(socket.id);
      if (!binding) {
        succeed(ack);
        return;
      }
      clearGrace(binding.code, binding.playerId);
      const result = guard(ack, () => store.leave(binding.code, binding.playerId));
      if (!result) return;
      if (result.room) broadcast(result.room);
      succeed(ack, { closed: result.closed });
    });

    socket.on("room:kick", (payload = {}, ack) => {
      const result = guard(ack, () => {
        const { code, playerId } = actor();
        return store.kick(code, playerId, payload.playerId);
      });
      if (!result) return;
      if (result.kickedSocketId) {
        const target = io.sockets.sockets.get(result.kickedSocketId);
        if (target) {
          target.emit("room:kicked", { message: "你被主持人移出房間了" });
          target.data.replaced = true;
          target.disconnect(true);
        }
      }
      if (result.room) broadcast(result.room);
      succeed(ack);
    });

    function hostAction(method, payload, ack) {
      const room = guard(ack, () => {
        const { code, playerId } = actor();
        return store[method](code, playerId, payload);
      });
      if (!room) return;
      broadcast(room);
      succeed(ack);
    }

    socket.on("game:start", (_payload = {}, ack) => hostAction("start", undefined, ack));
    socket.on("game:command", (payload = {}, ack) => hostAction("submitCommand", payload, ack));
    socket.on("game:reveal", (_payload = {}, ack) => hostAction("reveal", undefined, ack));
    socket.on("game:next", (_payload = {}, ack) => hostAction("nextRound", undefined, ack));
    socket.on("game:redeal", (_payload = {}, ack) => hostAction("redeal", undefined, ack));
    socket.on("deck:update", (payload = {}, ack) => hostAction("setCustomDeck", payload, ack));

    function todBroadcast(room) {
      if (!room) return;
      for (const player of room.players.values()) {
        if (!player.socketId) continue;
        io.to(player.socketId).emit("tod:state", tod.view(room, player.id));
      }
    }

    function todGuard(ack, fn) {
      try {
        return fn();
      } catch (err) {
        const error = err instanceof TodError ? err.message : "發生了一點問題，再試一次";
        if (!(err instanceof TodError)) console.error(err);
        if (typeof ack === "function") ack({ ok: false, error });
        return null;
      }
    }

    function todActor() {
      const binding = tod.bindingFor(socket.id);
      if (!binding) throw new TodError("你不在這間真心話房間裡");
      return binding;
    }

    function todAccept(session) {
      const bound = tod.bind({ code: session.code, playerId: session.playerId, socketId: socket.id });
      if (bound.previousSocketId) {
        const other = io.sockets.sockets.get(bound.previousSocketId);
        if (other) {
          other.data.replaced = true;
          other.disconnect(true);
        }
      }
      socket.emit("tod:session", session);
      todBroadcast(bound.room);
      return bound.room;
    }

    socket.on("tod:create", (payload = {}, ack) => {
      const created = todGuard(ack, () => tod.create({ nickname: payload.nickname || socket.data.user.nickname }));
      if (!created) return;
      const room = todGuard(ack, () => todAccept(created.session));
      if (!room) return;
      if (typeof ack === "function") ack({ ok: true, session: created.session });
    });

    socket.on("tod:join", (payload = {}, ack) => {
      const joined = todGuard(ack, () => tod.join({ code: payload.code, nickname: payload.nickname || socket.data.user.nickname }));
      if (!joined) return;
      const room = todGuard(ack, () => todAccept(joined.session));
      if (!room) return;
      if (typeof ack === "function") ack({ ok: true, session: joined.session });
    });

    socket.on("tod:reconnect", (payload = {}, ack) => {
      const found = todGuard(ack, () => tod.reconnect(payload));
      if (!found) return;
      const session = {
        code: found.room.code,
        playerId: found.player.id,
        token: found.player.token,
        nickname: found.player.nickname,
      };
      const room = todGuard(ack, () => todAccept(session));
      if (!room) return;
      if (typeof ack === "function") ack({ ok: true, session });
    });

    socket.on("tod:leave", (_payload = {}, ack) => {
      const binding = tod.bindingFor(socket.id);
      if (!binding) {
        if (typeof ack === "function") ack({ ok: true });
        return;
      }
      const result = todGuard(ack, () => tod.leave(binding.code, binding.playerId));
      if (!result) return;
      if (result.room) todBroadcast(result.room);
      if (typeof ack === "function") ack({ ok: true });
    });

    function todAction(method, payload, ack) {
      const room = todGuard(ack, () => {
        const { code, playerId } = todActor();
        return tod[method](code, playerId, payload);
      });
      if (!room) return;
      todBroadcast(room);
      if (typeof ack === "function") ack({ ok: true });
    }

    socket.on("tod:settings", (payload = {}, ack) => todAction("setSettings", payload, ack));
    socket.on("tod:deck", (payload = {}, ack) => todAction("setCustomDeck", payload, ack));
    socket.on("tod:start", (_payload = {}, ack) => todAction("start", undefined, ack));
    socket.on("tod:choose", (payload = {}, ack) => todAction("choose", payload.kind, ack));
    socket.on("tod:redraw", (_payload = {}, ack) => todAction("redraw", undefined, ack));
    socket.on("tod:done", (_payload = {}, ack) => todAction("next", undefined, ack));
    socket.on("tod:skip", (_payload = {}, ack) => todAction("next", undefined, ack));

    socket.on("disconnect", () => {
      if (socket.data.replaced) return;
      const result = store.markDisconnected(socket.id);
      if (result) {
        broadcast(result.room);
        scheduleGrace(result.grace);
      }
      const todGone = tod.markDisconnected(socket.id);
      if (todGone) todBroadcast(todGone.room);
    });
  });

  const sweep = setInterval(() => store.sweep(), 60_000);
  sweep.unref?.();

  async function close() {
    clearInterval(sweep);
    for (const timer of graceTimers.values()) clearTimeout(timer);
    graceTimers.clear();
    await new Promise((resolve) => io.close(resolve));
    if (httpServer.listening) {
      await new Promise((resolve) => httpServer.close(resolve));
    }
  }

  return { app, httpServer, io, store, close };
}

const entry = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : "";
if (import.meta.url === entry) {
  const { httpServer } = createServerApp();
  const port = Number(process.env.PORT) || 4721;
  httpServer.listen(port, "0.0.0.0", () => {
    console.log(`OB-PARTY GAME http://0.0.0.0:${port}`);
  });
  const shutdown = () => {
    httpServer.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}
