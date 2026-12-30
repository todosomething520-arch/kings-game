import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { createServerApp } from "../server.js";
import { createMemoryShareStore } from "../lib/share.js";

function cookieFor(id, secret) {
  const exp = Date.now() + 86400000;
  const payload = id + "." + exp;
  return "kg_session=" + payload + "." + crypto.createHmac("sha256", secret).update(payload).digest("base64url");
}

test("share area: login required, escaping, comments, likes, apply count, delete rules", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "kg-share-"));
  const secret = "test-secret";
  fs.writeFileSync(path.join(dataDir, "users.json"), JSON.stringify({ users: [
    { id: "adminuser000001", username: "ob_admin", nickname: "總裁小秘書", identities: [{ provider: "ob", subject: "c5435d14-c104-4de1-bb44-92a6a3203a53" }] },
    { id: "authoruser00001", username: "author", nickname: "作者" },
    { id: "otheruser000001", username: "other", nickname: "路人" },
  ] }));
  const runtime = createServerApp({ dataDir, sessionSecret: secret, shareStore: createMemoryShareStore() });
  try {
    await new Promise((resolve) => runtime.httpServer.listen(0, "127.0.0.1", resolve));
    const url = "http://127.0.0.1:" + runtime.httpServer.address().port;
    const admin = cookieFor("adminuser000001", secret);
    const author = cookieFor("authoruser00001", secret);
    const other = cookieFor("otheruser000001", secret);
    const post = (cookie, body) => fetch(url + "/api/share/posts", { method: "POST", headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });

    assert.equal((await post(null, { game: "play", title: "x", description: "y" })).status, 401);
    const created = await post(author, { game: "play", kind: "text", title: "<b>玩法</b>", description: "內容<script>" });
    assert.equal(created.status, 200);
    const { id } = await created.json();

    const list = await (await fetch(url + "/api/share/posts")).json();
    assert.equal(list.posts.length, 1);
    assert.equal(list.posts[0].title, "b玩法/b");
    assert.equal(list.posts[0].author_key, undefined);

    const long = await post(author, { game: "play", title: "字".repeat(60), description: "ok" });
    const longId = (await long.json()).id;
    const detailLong = await (await fetch(url + "/api/share/posts/" + longId)).json();
    assert.equal([...detailLong.post.title].length, 40);

    assert.equal((await fetch(url + "/api/share/posts/" + id + "/comments", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ body: "hi" }) })).status, 401);
    const c = await fetch(url + "/api/share/posts/" + id + "/comments", { method: "POST", headers: { "content-type": "application/json", cookie: other }, body: JSON.stringify({ body: "留言<i>" }) });
    const cid = (await c.json()).id;
    let detail = await (await fetch(url + "/api/share/posts/" + id, { headers: { cookie: other } })).json();
    assert.equal(detail.comments.length, 1);
    assert.equal(detail.comments[0].body, "留言i");
    assert.equal(detail.comments[0].mine, true);

    const like = await (await fetch(url + "/api/share/posts/" + id + "/like", { method: "POST", headers: { cookie: other } })).json();
    assert.equal(like.liked, true);
    assert.equal(like.like_count, 1);

    assert.equal((await fetch(url + "/api/share/posts/" + id + "/delete", { method: "POST", headers: { cookie: other } })).status, 403);
    assert.equal((await fetch(url + "/api/share/comments/" + cid + "/delete", { method: "POST", headers: { cookie: author } })).status, 403);
    assert.equal((await fetch(url + "/api/share/comments/" + cid + "/delete", { method: "POST", headers: { cookie: other } })).status, 200);
    assert.equal((await fetch(url + "/api/share/posts/" + id + "/delete", { method: "POST", headers: { cookie: admin } })).status, 200);
    assert.equal((await fetch(url + "/api/share/posts/" + id)).status, 404);

    const bad = await post(author, { game: "flychess", kind: "fly", title: "壞版本", payload: "nope" });
    assert.equal(bad.status, 400);

    for (let i = 0; i < 6; i += 1) await post(other, { game: "kings", title: "第" + i, description: "內容" });
    const limited = await post(other, { game: "kings", title: "太多", description: "內容" });
    assert.equal(limited.status, 429);
  } finally {
    await runtime.close();
  }
});
