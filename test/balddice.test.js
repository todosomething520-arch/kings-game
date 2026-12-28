import test from "node:test";
import assert from "node:assert/strict";
import { createServerApp } from "../server.js";
import "../public/js/balddice-rules.js";

const R = globalThis.BaldRules;

test("one-sided dice only show 0 or their own face", () => {
  for (let face = 1; face <= 6; face++) {
    assert.equal(R.rollDie(face, () => 0.0), face);
    assert.equal(R.rollDie(face, () => 0.1666), face);
    assert.equal(R.rollDie(face, () => 0.17), 0);
    assert.equal(R.rollDie(face, () => 0.99), 0);
  }
  let hits = 0;
  const N = 60000;
  for (let i = 0; i < N; i++) {
    const dice = R.rollAll();
    assert.equal(R.isValidRoll(dice), true);
    if (dice[2] === 3) hits++;
  }
  assert.equal(Math.abs(hits / N - 1 / 6) < 0.02, true, String(hits / N));
  assert.equal(R.isValidRoll([1, 3, 0, 0, 0, 0]), false);
});

test("classic pool outcomes and zero-sum conservation", () => {
  const setup = { count: 3, names: ["A", "B", "C"], stake: 7, multiplier: 1, baldPenalty: false };
  const fresh = (extra = {}) => R.createPoolGame({ ...setup, ...extra });
  const check = (g) => assert.equal(R.conservedTotal(g), g.startPool);

  let g = fresh();
  assert.equal(g.pool, 21);
  let r = R.applyRoll(g, [0, 0, 0, 0, 0, 0]);
  assert.equal(r.kind, "bald");
  assert.equal(g.pool, 21);
  assert.equal(g.players[0].score, 0);
  assert.equal(g.turn, 1);
  check(g);

  g = fresh({ baldPenalty: true });
  r = R.applyRoll(g, [0, 0, 0, 0, 0, 0]);
  assert.equal(r.kind, "bald-penalty");
  assert.equal(g.pool, 22);
  assert.equal(g.players[0].score, -1);
  check(g);

  g = fresh();
  r = R.applyRoll(g, [1, 2, 3, 0, 0, 0]);
  assert.equal(r.kind, "take");
  assert.equal(g.pool, 15);
  assert.equal(g.players[0].score, 6);
  check(g);

  g = fresh({ stake: 1 });
  assert.equal(g.pool, 3);
  r = R.applyRoll(g, [0, 0, 0, 0, 5, 0]);
  assert.equal(r.kind, "burst");
  assert.equal(g.pool, 5);
  assert.equal(g.players[0].score, -2);
  check(g);

  g = fresh({ stake: 2 });
  assert.equal(g.pool, 6);
  r = R.applyRoll(g, [1, 2, 3, 0, 0, 0]);
  assert.equal(r.kind, "exact");
  assert.equal(g.status, "over");
  assert.equal(g.pool, 0);
  assert.equal(g.players[0].score, 6 + 6 * 2);
  assert.equal(g.players[1].score, -6);
  assert.equal(g.players[2].score, -6);
  check(g);

  g = fresh();
  r = R.applyRoll(g, [1, 2, 3, 4, 5, 6]);
  assert.equal(r.kind, "grand");
  assert.equal(g.status, "over");
  assert.equal(g.players[0].score, 21 + 21 * 2);
  assert.equal(g.players[1].score, -21);
  check(g);

  g = fresh({ multiplier: 2 });
  R.applyRoll(g, [1, 2, 3, 4, 5, 6]);
  assert.equal(g.players[1].score, -42);
  check(g);
});

test("/balddice is served", async () => {
  const runtime = createServerApp({ sessionSecret: "test-secret" });
  await new Promise((resolve) => runtime.httpServer.listen(0, "127.0.0.1", resolve));
  const { port } = runtime.httpServer.address();
  for (const p of ["/balddice", "/js/balddice.js", "/js/balddice-rules.js"]) {
    const res = await fetch(`http://127.0.0.1:${port}${p}`);
    assert.equal(res.status, 200, p);
  }
  await runtime.close();
});
