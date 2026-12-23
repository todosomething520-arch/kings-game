import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createServerApp } from "../server.js";

test("register, session, nickname, login, and logout", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "kg-users-"));
  const runtime = createServerApp({ dataDir, sessionSecret: "test-secret" });
  try {
    await new Promise((resolve) => runtime.httpServer.listen(0, "127.0.0.1", resolve));
    const { port } = runtime.httpServer.address();
    const url = `http://127.0.0.1:${port}`;

    const created = await fetch(`${url}/api/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: "rain@example.com", password: "password1", nickname: "小雨" }),
    });
    assert.equal(created.status, 200);
    const cookie = created.headers.get("set-cookie");
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /kg_session=/);
    const session = cookie.split(";")[0];

    const me = await fetch(`${url}/api/me`, { headers: { cookie: session } });
    const meBody = await me.json();
    assert.equal(meBody.user.nickname, "小雨");
    assert.equal(meBody.user.username, "rain@example.com");

    const renamed = await fetch(`${url}/api/me`, {
      method: "PATCH",
      headers: { "content-type": "application/json", cookie: session },
      body: JSON.stringify({ nickname: "雨雨" }),
    });
    assert.equal((await renamed.json()).user.nickname, "雨雨");

    const stored = JSON.parse(fs.readFileSync(path.join(dataDir, "users.json"), "utf8"));
    assert.equal(stored.users.length, 1);
    assert.equal(stored.users[0].hash.includes("password1"), false);
    assert.ok(stored.users[0].salt);

    const bad = await fetch(`${url}/api/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: "rain@example.com", password: "wrongpass" }),
    });
    assert.equal(bad.status, 400);

    await fetch(`${url}/api/logout`, { method: "POST", headers: { cookie: session } });
    const loggedOut = await fetch(`${url}/api/me`, { headers: { cookie: "kg_session=" } });
    assert.equal((await loggedOut.json()).user, null);

    const login = await fetch(`${url}/api/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: "rain@example.com", password: "password1" }),
    });
    assert.equal(login.status, 200);
    assert.equal((await login.json()).user.nickname, "雨雨");

    const dup = await fetch(`${url}/api/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: "rain@example.com", password: "password1", nickname: "別人" }),
    });
    assert.equal(dup.status, 400);

    const lobby = await fetch(`${url}/`);
    assert.equal(lobby.status, 200);
    const game = await fetch(`${url}/truth`);
    assert.equal(game.status, 200);
  } finally {
    await runtime.close();
  }
});
