import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createServerApp } from "../server.js";
import { createAuth } from "../lib/auth.js";

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "kg-oauth-"));
}

async function listen(runtime) {
  await new Promise((resolve) => runtime.httpServer.listen(0, "127.0.0.1", resolve));
  const { port } = runtime.httpServer.address();
  return `http://127.0.0.1:${port}`;
}

function cookieValue(header, name) {
  const parts = Array.isArray(header) ? header : [header];
  for (const item of parts) {
    const match = String(item || "").match(new RegExp(`${name}=([^;]+)`));
    if (match) return match[1];
  }
  return "";
}

test("findOrCreateExternalUser reuses the account and keeps a custom nickname", () => {
  const auth = createAuth({ dataDir: tempDir(), secret: "test-secret" });
  const first = auth.findOrCreateExternalUser({
    provider: "ob",
    subject: "ob-1",
    nickname: "原本暱稱很長會被截斷",
    email: "ob@example.com",
  });
  auth.updateNickname(first.id, "自訂名");
  const again = auth.findOrCreateExternalUser({
    provider: "ob",
    subject: "ob-1",
    nickname: "新的顯示名",
    email: "ob@example.com",
  });
  assert.equal(again.id, first.id);
  assert.equal(again.nickname, "自訂名");
  const stored = JSON.parse(fs.readFileSync(auth.file, "utf8"));
  assert.equal(stored.users.length, 1);
  assert.equal(stored.users[0].hash, undefined);
  assert.deepEqual(stored.users[0].identities, [{ provider: "ob", subject: "ob-1" }]);
});

test("provider discovery reflects configured secrets", async () => {
  const off = createServerApp({ dataDir: tempDir(), sessionSecret: "test-secret", env: {} });
  const on = createServerApp({
    dataDir: tempDir(),
    sessionSecret: "test-secret",
    env: {
      OB_SSO_SECRET: "ob-secret",
      GOOGLE_CLIENT_ID: "google-client",
      LINE_CHANNEL_ID: "line-id",
      LINE_CHANNEL_SECRET: "line-secret",
    },
  });
  try {
    const offUrl = await listen(off);
    const disabled = await (await fetch(`${offUrl}/api/auth/providers`)).json();
    assert.equal(disabled.ok, true);
    assert.equal(disabled.providers.ob.enabled, false);
    assert.equal(disabled.providers.google.enabled, false);
    assert.equal(disabled.providers.line.enabled, false);

    const onUrl = await listen(on);
    const enabled = await (await fetch(`${onUrl}/api/auth/providers`)).json();
    assert.equal(enabled.providers.ob.enabled, true);
    assert.equal(enabled.providers.google.enabled, true);
    assert.equal(enabled.providers.google.clientId, "google-client");
    assert.equal(enabled.providers.line.enabled, true);
  } finally {
    await off.close();
    await on.close();
  }
});

test("OB SSO start and callback exchange a code", async () => {
  const calls = [];
  const runtime = createServerApp({
    dataDir: tempDir(),
    sessionSecret: "test-secret",
    env: { OB_SSO_SECRET: "ob-secret", OB_SSO_BASE_URL: "https://ob.example", APP_URL: "https://party.example" },
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      return {
        ok: true,
        json: async () => ({ ok: true, user: { id: 42, username: "obuser", display_name: "阿光", email: "aku@example.com" } }),
      };
    },
  });
  try {
    const url = await listen(runtime);
    const start = await fetch(`${url}/auth/ob/start?next=/kings`, { redirect: "manual" });
    assert.equal(start.status, 302);
    const location = start.headers.get("location");
    assert.match(location, /^https:\/\/ob\.example\/sso\/authorize\?/);
    assert.match(location, /redirect_uri=https%3A%2F%2Fparty\.example%2Fauth%2Fob%2Fcallback/);
    assert.match(location, /app=OB-PARTY\+GAME/);
    const stateCookie = start.headers.get("set-cookie");
    assert.match(stateCookie, /kg_oauth=/);
    assert.match(stateCookie, /HttpOnly/i);
    const state = new URL(location).searchParams.get("state");

    const badNext = await fetch(`${url}/auth/ob/start?next=//evil.example`, { redirect: "manual" });
    const badState = new URL(badNext.headers.get("location")).searchParams.get("state");
    assert.ok(badState);

    const callback = await fetch(`${url}/auth/ob/callback?code=abc&state=${state}`, {
      redirect: "manual",
      headers: { cookie: `kg_oauth=${cookieValue(stateCookie, "kg_oauth")}` },
    });
    assert.equal(callback.status, 302);
    assert.equal(callback.headers.get("location"), "/kings");
    assert.match(String(callback.headers.get("set-cookie")), /kg_session=/);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "https://ob.example/api/auth/sso/exchange");
    assert.equal(calls[0].init.headers["X-OB-SSO-Secret"], "ob-secret");
    assert.deepEqual(JSON.parse(calls[0].init.body), {
      code: "abc",
      redirect_uri: "https://party.example/auth/ob/callback",
    });

    const session = cookieValue(callback.headers.get("set-cookie"), "kg_session");
    const me = await (await fetch(`${url}/api/me`, { headers: { cookie: `kg_session=${session}` } })).json();
    assert.equal(me.user.nickname, "阿光");
  } finally {
    await runtime.close();
  }
});

test("Google ID token is verified against a mocked JWKS", async () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  const jwk = publicKey.export({ format: "jwk" });
  jwk.kid = "kid-1";
  jwk.alg = "RS256";
  jwk.use = "sig";
  const clientId = "google-client";
  function token(claims) {
    const header = Buffer.from(JSON.stringify({ alg: "RS256", kid: "kid-1", typ: "JWT" })).toString("base64url");
    const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
    const sig = crypto.sign("RSA-SHA256", Buffer.from(`${header}.${payload}`), privateKey).toString("base64url");
    return `${header}.${payload}.${sig}`;
  }
  const runtime = createServerApp({
    dataDir: tempDir(),
    sessionSecret: "test-secret",
    env: { GOOGLE_CLIENT_ID: clientId },
    googleJwksUrl: "https://jwks.example/certs",
    fetchImpl: async (url) => {
      assert.equal(url, "https://jwks.example/certs");
      return {
        ok: true,
        headers: { get: () => "max-age=60" },
        json: async () => ({ keys: [jwk] }),
      };
    },
  });
  try {
    const url = await listen(runtime);
    const good = token({
      aud: clientId,
      iss: "https://accounts.google.com",
      exp: Math.floor(Date.now() / 1000) + 600,
      sub: "google-sub",
      name: "Google玩家本人",
      email: "g@example.com",
    });
    const login = await fetch(`${url}/api/auth/google`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ credential: good }),
    });
    assert.equal(login.status, 200);
    const body = await login.json();
    assert.equal(body.ok, true);
    assert.equal(body.user.nickname, "Google玩家本人".slice(0, 12));
    assert.match(login.headers.get("set-cookie") || "", /kg_session=/);

    const bad = await fetch(`${url}/api/auth/google`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        credential: token({
          aud: "other-client",
          iss: "https://accounts.google.com",
          exp: Math.floor(Date.now() / 1000) + 600,
          sub: "google-sub",
        }),
      }),
    });
    assert.equal(bad.status, 400);
  } finally {
    await runtime.close();
  }
});

test("LINE login start and callback use the token and profile", async () => {
  const calls = [];
  const runtime = createServerApp({
    dataDir: tempDir(),
    sessionSecret: "test-secret",
    env: { LINE_CHANNEL_ID: "line-id", LINE_CHANNEL_SECRET: "line-secret", APP_URL: "https://party.example" },
    fetchImpl: async (url, init = {}) => {
      calls.push(String(url));
      if (String(url).includes("/oauth2/v2.1/token")) {
        return { ok: true, json: async () => ({ access_token: "access", id_token: "id-token" }) };
      }
      if (String(url).includes("/oauth2/v2.1/verify")) {
        const params = new URLSearchParams(init.body);
        assert.equal(params.get("client_id"), "line-id");
        assert.ok(params.get("nonce"));
        return { ok: true, json: async () => ({ sub: "U123", name: "LINE玩家" }) };
      }
      throw new Error(`unexpected ${url}`);
    },
  });
  try {
    const url = await listen(runtime);
    const start = await fetch(`${url}/auth/line/start?next=/truth`, { redirect: "manual" });
    assert.equal(start.status, 302);
    const location = new URL(start.headers.get("location"));
    assert.equal(location.origin + location.pathname, "https://access.line.me/oauth2/v2.1/authorize");
    assert.equal(location.searchParams.get("response_type"), "code");
    assert.equal(location.searchParams.get("client_id"), "line-id");
    assert.equal(location.searchParams.get("redirect_uri"), "https://party.example/auth/line/callback");
    assert.equal(location.searchParams.get("scope"), "profile openid");
    assert.ok(location.searchParams.get("nonce"));
    const state = location.searchParams.get("state");
    const stateCookie = cookieValue(start.headers.get("set-cookie"), "kg_oauth");

    const callback = await fetch(`${url}/auth/line/callback?code=line-code&state=${state}`, {
      redirect: "manual",
      headers: { cookie: `kg_oauth=${stateCookie}` },
    });
    assert.equal(callback.status, 302);
    assert.equal(callback.headers.get("location"), "/truth");
    const session = cookieValue(callback.headers.get("set-cookie"), "kg_session");
    const me = await (await fetch(`${url}/api/me`, { headers: { cookie: `kg_session=${session}` } })).json();
    assert.equal(me.user.nickname, "LINE玩家");
    assert.equal(calls.some((item) => item.includes("/oauth2/v2.1/token")), true);
    assert.equal(calls.some((item) => item.includes("/oauth2/v2.1/verify")), true);
  } finally {
    await runtime.close();
  }
});
