import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { createServerApp } from "../server.js";

test("public pages serve social preview metadata and image without JavaScript", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "kg-social-"));
  const rt = createServerApp({ dataDir, sessionSecret: "social-secret", env: { REDIRECT_OLD_HOST_TO: "https://partygame.ob-taiwan.com" } });
  await new Promise(r => rt.httpServer.listen(0, "127.0.0.1", r));
  const port = rt.httpServer.address().port;
  const get = (route, host = "partygame.ob-taiwan.com", method = "GET") => new Promise((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port, path: route, method, headers: { host, "user-agent": "Twitterbot/1.0" } }, res => {
      const chunks = [];
      res.on("data", c => chunks.push(c));
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on("error", reject);
    req.end();
  });
  try {
    const routes = ["/", "/index.html", "/share", "/share/example-post", "/kings", "/truth", "/flychess", "/balddice", "/login"];
    for (const route of routes) {
      const res = await get(route);
      assert.equal(res.status, 200, route);
      const head = res.body.toString("utf8").split("</head>")[0];
      const tags = new Map();
      for (const m of head.matchAll(/<meta\s+(?:name|property)="([^"]+)"\s+content="([^"]*)"\s*\/?>/g)) {
        const list = tags.get(m[1]) || [];
        list.push(m[2]);
        tags.set(m[1], list);
      }
      const required = ["description", "og:type", "og:site_name", "og:title", "og:description", "og:url", "og:image", "og:image:width", "og:image:height", "og:image:alt", "twitter:card", "twitter:title", "twitter:description", "twitter:image"];
      for (const key of required) {
        assert.equal(tags.get(key)?.length, 1, route + " " + key);
        assert.ok(tags.get(key)[0], route + " " + key);
      }
      const image = "https://partygame.ob-taiwan.com/og-image.png?v=1";
      assert.equal(tags.get("og:image")[0], image);
      assert.equal(tags.get("twitter:image")[0], image);
      assert.equal(tags.get("twitter:card")[0], "summary_large_image");
      assert.equal(tags.get("og:image:width")[0], "1200");
      assert.equal(tags.get("og:image:height")[0], "630");
      assert.equal(tags.get("og:url")[0], "https://partygame.ob-taiwan.com" + (route === "/index.html" ? "/" : route));
    }
    for (const host of ["partygame.ob-taiwan.com", "kings-game.onrender.com"]) {
      const res = await get("/og-image.png?v=1", host);
      assert.equal(res.status, 200);
      assert.equal(res.headers.location, undefined);
      assert.match(res.headers["content-type"], /^image\/png/);
      assert.deepEqual(res.body.subarray(0, 8), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
      assert.equal(res.body.readUInt32BE(16), 1200);
      assert.equal(res.body.readUInt32BE(20), 630);
      assert.ok(res.body.length <= 300000);
      const head = await get("/og-image.png?v=1", host, "HEAD");
      assert.equal(head.status, 200);
      assert.match(head.headers["content-type"], /^image\/png/);
    }
  } finally {
    await rt.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
