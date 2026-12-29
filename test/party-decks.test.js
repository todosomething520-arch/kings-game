import test from "node:test";
import assert from "node:assert/strict";
import * as P from "../lib/party-decks.js";
import "../public/js/balddice-rules.js";

const builtin = globalThis.BaldRules.DEFAULT_QINGQU_CARDS;

test("party decks: builtin first and fixed, custom add/rename/delete, per-game active", () => {
  let s = P.normalizePartyDecks(null, builtin);
  assert.equal(s.decks.length, 1);
  assert.equal(s.decks[0].builtin, true);
  assert.equal(s.decks[0].cards.length, 50);
  const a = P.addDeck(s, "朋友局", ["一", "二"]);
  s = a.store;
  s = P.selectDeck(s, "balddice", a.id);
  assert.deepEqual(P.activeDeckCards(s, "balddice"), ["一", "二"]);
  assert.equal(P.activeDeckId(s, "flychess"), "default");
  s = P.renameDeck(s, a.id, "朋友局");
  s = P.renameDeck(s, "default", "亂改");
  assert.equal(s.decks[0].name, "預設卡組");
  s = P.setDeckCards(s, "default", ["x"]);
  assert.equal(s.decks[0].cards.length, 50);
  const b = P.addDeck(s, "朋友局", []);
  assert.equal(b.store.decks[2].name, "朋友局(2)");
  s = P.selectDeck(b.store, "balddice", b.id);
  assert.equal(P.activeDeckCards(s, "balddice").length, 50);
  s = P.removeDeck(s, "default");
  assert.equal(s.decks.length, 3);
  s = P.removeDeck(s, b.id);
  assert.equal(P.activeDeckId(s, "balddice"), "default");
});

test("party decks: migrate from balddice-qingqu-v1", () => {
  const m1 = P.normalizePartyDecks(P.migrateBaldQingqu({ decks: [{ id: "deck-abc", name: "朋友局", cards: ["a"] }], activeDeck: "deck-abc" }, builtin), builtin);
  assert.equal(m1.decks.length, 2);
  assert.equal(P.activeDeckId(m1, "balddice"), "deck-abc");
  assert.deepEqual(P.activeDeckCards(m1, "balddice"), ["a"]);
  const m2 = P.normalizePartyDecks(P.migrateBaldQingqu({ deck: ["舊一", "舊二"] }, builtin), builtin);
  assert.equal(m2.decks[1].id, "deck-legacy");
  assert.equal(P.activeDeckId(m2, "balddice"), "deck-legacy");
  const m3 = P.normalizePartyDecks(P.migrateBaldQingqu({ deck: builtin.slice() }, builtin), builtin);
  assert.equal(m3.decks.length, 1);
  const m4 = P.normalizePartyDecks(P.migrateBaldQingqu(null, builtin), builtin);
  assert.equal(m4.decks.length, 1);
});

test("party decks: bulk parse", () => {
  assert.deepEqual(P.parseDeckBulk("1. 甲\n2) 乙\n丙"), ["甲", "乙", "丙"]);
  assert.throws(() => P.parseDeckBulk(""));
});
