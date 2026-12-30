import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const COOKIE = "kg_session";
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

function cleanUsername(input) {
  const value = String(input ?? "").trim().toLowerCase();
  if (!/^[a-z0-9._%+-]{3,64}$/.test(value) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    throw new Error("帳號請用 3 到 64 個英數，或一個 Email");
  }
  if (value.length > 64) throw new Error("帳號太長了");
  return value;
}

function cleanNickname(input) {
  const text = String(input ?? "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim();
  const chars = [...text];
  if (!chars.length) throw new Error("先取一個暱稱");
  if (chars.length > 12) throw new Error("暱稱最多 12 個字");
  return chars.join("");
}

function cleanPassword(input) {
  const password = String(input ?? "");
  if (password.length < 8) throw new Error("密碼至少 8 個字");
  if (password.length > 72) throw new Error("密碼太長了");
  return password;
}

function hashPassword(password, salt = crypto.randomBytes(16)) {
  const hash = crypto.scryptSync(password, salt, 32);
  return { salt: salt.toString("base64"), hash: hash.toString("base64") };
}

function passwordMatches(password, salt, hash) {
  if (!salt || !hash) return false;
  const next = crypto.scryptSync(password, Buffer.from(salt, "base64"), 32);
  const prev = Buffer.from(hash, "base64");
  return next.length === prev.length && crypto.timingSafeEqual(next, prev);
}

function clipNickname(input, fallback = "玩家") {
  const text = String(input ?? "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim();
  const chars = [...text].slice(0, 12);
  return chars.length ? chars.join("") : fallback;
}

function identitiesOf(user) {
  const list = Array.isArray(user.identities) ? user.identities.map((item) => ({
    provider: item.provider,
    subject: String(item.subject ?? ""),
  })) : [];
  if (user.provider && (user.providerId || user.subject)) {
    list.push({ provider: user.provider, subject: String(user.providerId || user.subject) });
  }
  return list.filter((item) => item.provider && item.subject);
}

export function readCookie(header, name = COOKIE) {
  for (const part of String(header || "").split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return "";
}

export function createAuth({ dataDir, secret } = {}) {
  const dir = dataDir || process.env.DATA_DIR || path.join(process.cwd(), "data");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "users.json");
  const signingSecret = secret || process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex");
  if (!secret && !process.env.SESSION_SECRET) {
    console.warn("SESSION_SECRET 未設定，這次啟動使用暫時密鑰，重開後需要重新登入。");
  }

  function load() {
    if (!fs.existsSync(file)) return { users: [] };
    try {
      const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
      return { users: Array.isArray(parsed.users) ? parsed.users : [] };
    } catch {
      return { users: [] };
    }
  }

  function save(db) {
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
    fs.renameSync(tmp, file);
  }

  function publicUser(user) {
    return { id: user.id, username: user.username, nickname: user.nickname };
  }

  function sign(userId) {
    const exp = Date.now() + MAX_AGE_MS;
    const payload = `${userId}.${exp}`;
    const sig = crypto.createHmac("sha256", signingSecret).update(payload).digest("base64url");
    return `${payload}.${sig}`;
  }

  function verifyToken(token) {
    const parts = String(token || "").split(".");
    if (parts.length !== 3) return null;
    const [userId, exp, sig] = parts;
    if (!userId || !/^\d+$/.test(exp) || Number(exp) < Date.now()) return null;
    const payload = `${userId}.${exp}`;
    const expected = crypto.createHmac("sha256", signingSecret).update(payload).digest("base64url");
    const left = Buffer.from(sig);
    const right = Buffer.from(expected);
    if (left.length !== right.length || !crypto.timingSafeEqual(left, right)) return null;
    return userId;
  }

  function findById(id) {
    return load().users.find((user) => user.id === id) || null;
  }

  return {
    file,
    publicUser,
    register({ username, password, nickname }) {
      const db = load();
      const name = cleanUsername(username);
      const nick = cleanNickname(nickname);
      const pass = cleanPassword(password);
      if (db.users.some((user) => user.username === name)) throw new Error("這個帳號已經有人用了");
      const hashed = hashPassword(pass);
      const user = {
        id: crypto.randomBytes(8).toString("hex"),
        username: name,
        nickname: nick,
        salt: hashed.salt,
        hash: hashed.hash,
        createdAt: Date.now(),
      };
      db.users.push(user);
      save(db);
      return publicUser(user);
    },
    login({ username, password }) {
      const name = cleanUsername(username);
      const user = load().users.find((item) => item.username === name);
      if (!user || !user.salt || !user.hash) {
        throw new Error(user ? "這個帳號請用快速登入" : "帳號或密碼不對");
      }
      if (!passwordMatches(String(password ?? ""), user.salt, user.hash)) {
        throw new Error("帳號或密碼不對");
      }
      return publicUser(user);
    },
    findOrCreateExternalUser({ provider, subject, nickname, email }) {
      if (!["ob", "google", "line"].includes(provider)) throw new Error("不支援這個登入方式");
      const sub = String(subject ?? "").trim();
      if (!sub) throw new Error("登入資料不完整");
      const db = load();
      const existing = db.users.find((user) => identitiesOf(user).some((item) => item.provider === provider && item.subject === sub));
      if (existing) {
        const linked = identitiesOf(existing);
        existing.identities = linked;
        if (email && !existing.email) existing.email = String(email).slice(0, 120);
        save(db);
        return publicUser(existing);
      }
      const taken = new Set(db.users.map((user) => user.username));
      const emailName = String(email ?? "").trim().toLowerCase();
      let username = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailName) && !taken.has(emailName)
        ? emailName
        : `${provider}_${sub.replace(/[^a-zA-Z0-9]/g, "").slice(0, 24) || crypto.randomBytes(4).toString("hex")}`;
      username = username.slice(0, 64).toLowerCase();
      if (taken.has(username) || username.length < 3) {
        username = `${provider}_${crypto.randomBytes(4).toString("hex")}`;
      }
      const user = {
        id: crypto.randomBytes(8).toString("hex"),
        username,
        nickname: clipNickname(nickname, provider === "google" ? "Google玩家" : "玩家"),
        email: email ? String(email).slice(0, 120) : "",
        identities: [{ provider, subject: sub }],
        createdAt: Date.now(),
      };
      db.users.push(user);
      save(db);
      return publicUser(user);
    },
    updateNickname(userId, nickname) {
      const db = load();
      const user = db.users.find((item) => item.id === userId);
      if (!user) throw new Error("請先登入");
      user.nickname = cleanNickname(nickname);
      save(db);
      return publicUser(user);
    },
    userFromCookie(header) {
      const userId = verifyToken(readCookie(header));
      if (!userId) return null;
      const user = findById(userId);
      return user ? publicUser(user) : null;
    },
    // Server-side only: login identities (provider + subject) and email, never sent to browsers.
    accountFromCookie(header) {
      const userId = verifyToken(readCookie(header));
      if (!userId) return null;
      const user = findById(userId);
      if (!user) return null;
      return { ...publicUser(user), email: String(user.email || ""), identities: identitiesOf(user) };
    },
    cookieFor(userId, req) {
      const secure = req.secure ? "; Secure" : "";
      return `${COOKIE}=${sign(userId)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${Math.floor(MAX_AGE_MS / 1000)}${secure}`;
    },
    clearCookie(req) {
      const secure = req.secure ? "; Secure" : "";
      return `${COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`;
    },
  };
}
