import crypto from "node:crypto";

const STATE_COOKIE = "kg_oauth";
const STATE_MAX_AGE = 10 * 60;

function envOf(env, key, fallback = "") {
  const value = env?.[key];
  return value == null || value === "" ? fallback : String(value);
}

export function safeNext(input) {
  const value = String(input ?? "");
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\") || value.includes("\n")) return "/";
  return value;
}

export function appBaseUrl(req, env) {
  // Keep OAuth callbacks on the custom domain even before APP_URL is switched.
  const host = String(req.get("host") || "").toLowerCase();
  if (host === "partygame.ob-taiwan.com") return "https://partygame.ob-taiwan.com";
  const configured = envOf(env, "APP_URL").replace(/\/$/, "");
  if (configured) return configured;
  return `${req.protocol}://${req.get("host")}`;
}

export function providerStatus(env = process.env) {
  const googleId = envOf(env, "GOOGLE_CLIENT_ID");
  return {
    ob: { enabled: Boolean(envOf(env, "OB_SSO_SECRET")) },
    google: { enabled: Boolean(googleId), clientId: googleId },
    line: { enabled: Boolean(envOf(env, "LINE_CHANNEL_ID") && envOf(env, "LINE_CHANNEL_SECRET")) },
  };
}

export function createOAuth({ secret, env = process.env, fetchImpl = fetch, googleJwksUrl = "https://www.googleapis.com/oauth2/v3/certs" } = {}) {
  const signingSecret = secret || envOf(env, "SESSION_SECRET") || crypto.randomBytes(32).toString("hex");
  let jwksCache = { keys: [], expiresAt: 0 };

  function sign(payload) {
    const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
    const sig = crypto.createHmac("sha256", signingSecret).update(body).digest("base64url");
    return `${body}.${sig}`;
  }

  function unsign(token) {
    const [body, sig] = String(token || "").split(".");
    if (!body || !sig) return null;
    const expected = crypto.createHmac("sha256", signingSecret).update(body).digest("base64url");
    const left = Buffer.from(sig);
    const right = Buffer.from(expected);
    if (left.length !== right.length || !crypto.timingSafeEqual(left, right)) return null;
    try {
      const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
      if (!payload?.exp || payload.exp < Date.now()) return null;
      return payload;
    } catch {
      return null;
    }
  }

  function stateCookie(payload, req) {
    const secure = req.secure ? "; Secure" : "";
    return `${STATE_COOKIE}=${sign({ ...payload, exp: Date.now() + STATE_MAX_AGE * 1000 })}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${STATE_MAX_AGE}${secure}`;
  }

  function clearStateCookie(req) {
    const secure = req.secure ? "; Secure" : "";
    return `${STATE_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`;
  }

  function readState(req) {
    const header = req.headers.cookie || "";
    let token = "";
    for (const part of header.split(";")) {
      const [key, ...rest] = part.trim().split("=");
      if (key === STATE_COOKIE) token = decodeURIComponent(rest.join("="));
    }
    return unsign(token);
  }

  async function loadJwks(force = false) {
    if (!force && jwksCache.keys.length && jwksCache.expiresAt > Date.now()) return jwksCache.keys;
    const res = await fetchImpl(googleJwksUrl);
    if (!res.ok) throw new Error("Google 憑證讀不到");
    const body = await res.json();
    const cacheControl = res.headers.get("cache-control") || "";
    const maxAge = Number((cacheControl.match(/max-age=(\d+)/) || [])[1] || 3600);
    jwksCache = { keys: Array.isArray(body.keys) ? body.keys : [], expiresAt: Date.now() + maxAge * 1000 };
    return jwksCache.keys;
  }

  async function verifyGoogleCredential(credential) {
    const clientId = envOf(env, "GOOGLE_CLIENT_ID");
    if (!clientId) throw new Error("Google 登入還沒設定");
    const parts = String(credential || "").split(".");
    if (parts.length !== 3) throw new Error("Google 登入資料不完整");
    const header = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
    if (header.alg !== "RS256" || !header.kid) throw new Error("Google 登入資料不完整");
    let keys = await loadJwks();
    let jwk = keys.find((key) => key.kid === header.kid);
    if (!jwk) {
      keys = await loadJwks(true);
      jwk = keys.find((key) => key.kid === header.kid);
    }
    if (!jwk) throw new Error("Google 登入驗證失敗");
    const key = crypto.createPublicKey({ key: jwk, format: "jwk" });
    const ok = crypto.verify("RSA-SHA256", Buffer.from(`${parts[0]}.${parts[1]}`), key, Buffer.from(parts[2], "base64url"));
    if (!ok) throw new Error("Google 登入驗證失敗");
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    const issuerOk = payload.iss === "accounts.google.com" || payload.iss === "https://accounts.google.com";
    if (payload.aud !== clientId || !issuerOk || !(Number(payload.exp) > Date.now() / 1000) || !payload.sub) {
      throw new Error("Google 登入驗證失敗");
    }
    return payload;
  }

  return {
    env,
    fetchImpl,
    status: () => providerStatus(env),
    stateCookie,
    clearStateCookie,
    readState,
    verifyGoogleCredential,
    obBase: () => envOf(env, "OB_SSO_BASE_URL", "https://ob-taiwan.com").replace(/\/$/, ""),
    obSecret: () => envOf(env, "OB_SSO_SECRET"),
    lineId: () => envOf(env, "LINE_CHANNEL_ID"),
    lineSecret: () => envOf(env, "LINE_CHANNEL_SECRET"),
  };
}
