import test from "node:test";
import assert from "node:assert/strict";
import "../public/js/balddice-rules.js";

const R = globalThis.BaldRules;
const roll = (total) => ({ dice: [0, 0, 0, 0, 0, 0], total });

test("qingqu: 光頭 detection, lowest score, ties, all 光頭", () => {
  const a = R.qingquRoundOutcome([roll(0), roll(3), roll(5), roll(3)]);
  assert.deepEqual(a.bald, [0]);
  assert.deepEqual(a.punished, [1, 3]);
  assert.equal(a.lowest, 3);
  const b = R.qingquRoundOutcome([roll(0), roll(0), roll(0)]);
  assert.equal(b.allBald, true);
  assert.deepEqual(b.punished, []);
  assert.deepEqual(b.bald, [0, 1, 2]);
  const c = R.qingquRoundOutcome([roll(6), roll(1), roll(2)]);
  assert.deepEqual(c.punished, [1]);
});

test("qingqu: round flow draws one at a time for ties and records history", () => {
  const g = R.createQingquGame({ count: 3, names: ["A", "B", "C"] });
  R.applyQingquRoll(g, [0, 0, 0, 0, 0, 0]);
  R.applyQingquRoll(g, [2, 0, 0, 0, 0, 0]);
  assert.equal(g.phase, "roll");
  R.applyQingquRoll(g, [2, 0, 0, 0, 0, 0]);
  assert.equal(g.phase, "result");
  assert.deepEqual(g.result.bald, [0]);
  assert.deepEqual(g.queue, [1, 2]);
  assert.equal(g.current.playerIndex, 1);
  R.drawQingquCard(g);
  R.rollQingquTarget(g);
  R.finishPunishment(g, "done");
  assert.equal(g.current.playerIndex, 2);
  R.drawQingquCard(g);
  R.rollQingquTarget(g);
  R.finishPunishment(g, "skip");
  assert.equal(g.phase, "roundDone");
  R.nextQingquRound(g);
  assert.equal(g.round, 2);
  assert.equal(g.phase, "roll");
  assert.equal(g.history.length, 1);
  assert.deepEqual(g.history[0].bald, ["A"]);
  assert.equal(g.history[0].punished[1].outcome, "skip");
});

test("qingqu deck: 50 defaults, draw without replacement, reshuffle when empty", () => {
  assert.equal(R.DEFAULT_QINGQU_CARDS.length, 50);
  assert.equal(new Set(R.DEFAULT_QINGQU_CARDS).size, 50);
  const g = R.createQingquGame({ count: 2 });
  g.phase = "result";
  g.current = { playerIndex: 0, card: null };
  const seen = [];
  for (let i = 0; i < 50; i++) {
    g.current = { playerIndex: 0, card: null };
    seen.push(R.drawQingquCard(g));
  }
  assert.equal(new Set(seen).size, 50);
  assert.equal(g.pile.length, 0);
  g.current = { playerIndex: 0, card: null };
  const again = R.drawQingquCard(g);
  assert.ok(R.DEFAULT_QINGQU_CARDS.includes(again));
  assert.equal(g.reshuffled, true);
  assert.equal(g.pile.length, 49);
});

test("qingqu bulk parse strips numbering and accepts 1-200", () => {
  assert.deepEqual(R.parseQingquBulk("1. 第一張\n12) 第二張\n3、第三張\n\n  第四張 "), ["第一張", "第二張", "第三張", "第四張"]);
  assert.throws(() => R.parseQingquBulk("\n\n"));
  const many = Array.from({ length: 201 }, (_, i) => "卡" + i).join("\n");
  assert.throws(() => R.parseQingquBulk(many));
  assert.equal(R.parseQingquBulk(Array.from({ length: 200 }, (_, i) => (i + 1) + ". 卡" + i).join("\n")).length, 200);
  assert.deepEqual(R.parseQingquBulk("<b>安全</b>"), ["b安全/b"]);
});

test("qingqu target eligibility respects gender filters and 多人", () => {
  const setup = { count: 4, genders: ["M", "M", "F", "F"], allowMM: true, allowMF: true, allowFF: true, multi: false };
  const g = R.createQingquGame(setup);
  assert.deepEqual(R.eligibleQingquTargets(g, 0), [1, 2, 3]);
  g.setup.allowMM = false;
  assert.deepEqual(R.eligibleQingquTargets(g, 0), [2, 3]);
  g.setup.allowMF = false;
  assert.deepEqual(R.eligibleQingquTargets(g, 0), []);
  g.setup.allowMM = true;
  g.setup.allowMF = true;
  g.setup.allowFF = false;
  assert.deepEqual(R.eligibleQingquTargets(g, 2), [0, 1]);
  g.setup.allowFF = true;
  g.setup.multi = true;
  const kinds = R.qingquTargetOptions(g, 0).map((o) => o.kind);
  assert.ok(kinds.includes("one") && kinds.includes("two") && kinds.includes("three") && kinds.includes("all"));
  g.setup.multi = false;
  assert.ok(R.qingquTargetOptions(g, 0).every((o) => o.kind === "one"));

  const two = R.createQingquGame({ count: 2, genders: ["M", "M"], allowMM: false });
  two.phase = "result";
  two.current = { playerIndex: 0, card: "x" };
  const target = R.rollQingquTarget(two);
  assert.equal(target.empty, true);
  assert.equal(target.label, "沒有符合的對象，罰喝一杯");

  const solo = R.createQingquGame({ count: 3, genders: ["M", "F", "M"] });
  solo.current = { playerIndex: 1, card: "x" };
  for (let i = 0; i < 30; i++) {
    solo.current.target = null;
    const t = R.rollQingquTarget(solo);
    assert.equal(t.indices.length, 1);
    assert.notEqual(t.indices[0], 1);
  }
});

test("qingqu setup normalizes and keeps defaults", () => {
  const d = R.defaultQingqu();
  assert.equal(d.allowMM && d.allowMF && d.allowFF, true);
  assert.equal(d.multi, false);
  const n = R.normalizeQingqu({ count: 99, genders: ["F"], deck: [] });
  assert.equal(n.count, 10);
  assert.equal(n.genders[0], "F");
  assert.equal(n.deck.length, 50);
});

test("qingqu decks: default fixed, add/rename/delete custom decks, active selection", () => {
  let s = R.normalizeQingqu(null);
  assert.equal(s.activeDeck, "default");
  assert.equal(s.deck.length, 50);
  const a = R.addQingquDeck(s, "朋友局", ["卡片一", "卡片二"]);
  s = a.setup;
  assert.equal(s.decks.length, 1);
  assert.equal(s.activeDeck, "default");
  s = R.selectQingquDeck(s, a.id);
  assert.equal(s.activeDeck, a.id);
  assert.deepEqual(s.deck, ["卡片一", "卡片二"]);
  const b = R.addQingquDeck(s, "朋友局", []);
  assert.equal(b.setup.decks[1].name, "朋友局(2)");
  s = R.renameQingquDeck(b.setup, b.id, "預設卡組");
  assert.equal(s.decks[1].name, "預設卡組(2)");
  s = R.renameQingquDeck(s, "default", "亂改");
  assert.equal(s.decks.length, 2);
  s = R.setQingquDeckCards(s, a.id, ["新卡"]);
  assert.deepEqual(s.deck, ["新卡"]);
  s = R.setQingquDeckCards(s, a.id, ["新卡", ""]);
  s = R.removeQingquDeck(s, a.id);
  assert.equal(s.activeDeck, "default");
  assert.equal(s.deck.length, 50);
  assert.equal(s.decks.length, 1);
  const round = R.normalizeQingqu(JSON.parse(JSON.stringify(s)));
  assert.equal(round.decks[0].name, "預設卡組(2)");
});

test("qingqu decks: legacy single deck migrates to a custom deck", () => {
  const legacy = R.normalizeQingqu({ count: 3, deck: ["舊卡一", "舊卡二"] });
  assert.equal(legacy.decks.length, 1);
  assert.equal(legacy.decks[0].name, "自訂卡組");
  assert.deepEqual(legacy.deck, ["舊卡一", "舊卡二"]);
  const same = R.normalizeQingqu({ deck: R.DEFAULT_QINGQU_CARDS.slice() });
  assert.equal(same.decks.length, 0);
  assert.equal(same.activeDeck, "default");
  const empty = R.addQingquDeck(R.normalizeQingqu(null), "空白", []);
  const active = R.selectQingquDeck(empty.setup, empty.id);
  assert.equal(active.deck.length, 50);
});
