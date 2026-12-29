import test from "node:test";
import assert from "node:assert/strict";
import "../public/js/balddice-rules.js";
import * as P from "../lib/party-decks.js";
const B = globalThis.BaldRules;

test("custom bald versions link to shared decks and migrate only once", () => {
  const legacy = B.normalizeQingqu({
    activeVersion: "bv-a1",
    versions: [
      { id: "bv-a1", name: "朋友局", cards: ["舊卡片一", "舊卡片二"], base: "fly:ktv" },
      { id: "bv-a2", name: "空白", cards: [], base: "blank" },
    ],
  });
  const base = P.normalizePartyDecks({ decks: [], active: { kings: "level" } }, ["預設"]);
  const first = B.linkBaldVersionDecks(legacy, base, P);
  assert.equal(first.changed, true);
  const [v1, v2] = first.setup.versions;
  assert.match(v1.deckId, /^deck-/);
  assert.notEqual(v1.deckId, v2.deckId);
  assert.equal(P.findDeck(first.store, v1.deckId).name, "朋友局");
  assert.deepEqual(P.deckCards(first.store, v1.deckId), ["舊卡片一", "舊卡片二"]);
  assert.deepEqual(P.deckCards(first.store, v2.deckId), []);

  const edited = P.setDeckCards(first.store, v1.deckId, ["改過的卡片"]);
  const again = B.linkBaldVersionDecks(JSON.parse(JSON.stringify(first.setup)), edited, P);
  assert.equal(again.changed, false);
  assert.equal(again.store.decks.length, first.store.decks.length);
  assert.equal(again.setup.versions[0].deckId, v1.deckId);
  assert.deepEqual(again.setup.versions[0].cards, ["改過的卡片"]);
  assert.equal(again.setup.activeVersion, "bv-a1");

  const renamed = P.renameDeck(edited, v1.deckId, "新名字");
  assert.equal(P.findDeck(renamed, v1.deckId).name, "新名字");
});

test("built-in decks do not reduce the shared library limit for custom decks", () => {
  const extras = Array.from({ length: 28 }, (_, i) => ({ id: "builtin-x" + i, name: "內建" + i, cards: ["a"] }));
  const custom = Array.from({ length: 30 }, (_, i) => ({ id: "deck-c" + i, name: "卡組" + i, cards: ["b"] }));
  const store = P.normalizePartyDecks({ decks: custom, active: {} }, ["預設"], "預設卡組", extras);
  assert.equal(store.decks.filter((d) => !d.builtin).length, 30);
});
