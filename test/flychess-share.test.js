import test from "node:test";
import assert from "node:assert/strict";
import * as R from "../lib/flychess-rules.js";
import * as S from "../lib/flychess-share.js";

test("share code round-trips board cell types, dice toggle and pools", async () => {
  const board = R.defaultBoard("special-custom");
  board[2] = R.makeCellEffect("forward", 3);
  board[5] = R.makeCellEffect("back", 2);
  board[8] = R.makeCellEffect("reroll");
  board[9] = R.makeCellEffect("task", 0, "分享測試處罰");
  const pools = R.defaultHotPools();
  pools[1].actions = ["測試動作"];
  const payload = { v: 1, cat: "special", name: "好友局", board, dice: true, pools };
  const code = await S.encodeShare(payload);
  assert.ok(code.startsWith("1d.") || code.startsWith("1p."));
  const decoded = await S.decodeShare("https://kings-game.onrender.com/flychess#share=" + code);
  assert.equal(decoded.name, "好友局");
  assert.equal(decoded.cat, "special");
  assert.equal(decoded.dice, true);
  assert.equal(decoded.board.length, 50);
  assert.equal(decoded.board[2].forward, 3);
  assert.equal(decoded.board[5].back, 2);
  assert.equal(decoded.board[8].reroll, true);
  assert.equal(decoded.board[9].text, "分享測試處罰");
  assert.deepEqual(decoded.pools[1].actions, ["測試動作"]);
  const plain = "1p." + Buffer.from(JSON.stringify({ ...payload, cat: "multi" })).toString("base64url");
  assert.equal((await S.decodeShare(plain)).cat, "multi");
});

test("corrupt or invalid share codes are rejected and values are clamped", async () => {
  for (const bad of ["", "hello", "1d.@@@@", "1d.AAAA", "2d.abcd", "1p." + Buffer.from("{bad json").toString("base64url"), "1p." + Buffer.from(JSON.stringify({ v: 1, cat: "couple", name: "x", board: [] })).toString("base64url")]) {
    await assert.rejects(() => S.decodeShare(bad), /分享/);
  }
  const board = R.defaultBoard("multi-custom");
  board[1] = { text: "x", forward: 99 };
  const ok = S.validateShare({ v: 1, cat: "multi", name: "<b>名字</b>很長很長很長很長很長", board, dice: "yes", pools: [{ actions: ["<i>a</i>"] }] });
  assert.equal(ok.board[1].forward, 6);
  assert.equal(ok.name.includes("<"), false);
  assert.equal([...ok.name].length <= 12, true);
  assert.equal(ok.dice, false);
  assert.equal(ok.pools[0].actions[0].includes("<"), false);
  assert.throws(() => S.validateShare({ v: 1, cat: "multi", name: "x", board: new Array(51).fill({ text: "a" }) }), /格子/);
});

test("imported names avoid collisions with (2), (3)", () => {
  assert.equal(S.uniqueShareName("好友局", ["KTV版"]), "好友局");
  assert.equal(S.uniqueShareName("好友局", ["好友局"]), "好友局(2)");
  assert.equal(S.uniqueShareName("好友局", ["好友局", "好友局(2)"]), "好友局(3)");
});
