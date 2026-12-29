import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import * as F from "../lib/flychess-rules.js";
import * as P from "../lib/party-decks.js";
import "../public/js/balddice-rules.js";

function load() {
  const data = new Map();
  const localStorage = {
    getItem: (k) => data.has(k) ? data.get(k) : null,
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
  };
  const context = {
    FlyRules: F, PartyDecks: P, BaldRules: globalThis.BaldRules, localStorage,
    KG: { esc: (v) => String(v ?? ""), toast() {} },
    document: { querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, addEventListener() {} },
    window: null, setTimeout, clearTimeout, console, structuredClone,
  };
  context.window = context;
  vm.createContext(context);
  for (const file of ["dice3d.js", "decks.js", "flychess.js", "balddice.js"]) {
    vm.runInContext(fs.readFileSync(new URL("../public/js/" + file, import.meta.url), "utf8"), context);
  }
  context.App = { repaint() {} };
  context.Bald.init();
  return { context, data, Bald: context.Bald };
}

test("original bald versions follow current flychess punishments and specials", () => {
  const { context, data, Bald } = load();
  const mode = "couple-simple";
  const board = F.defaultBoard(mode);
  board[0] = F.makeCellEffect("task", 0, "飛行棋改過的處罰");
  board[1] = F.makeCellEffect("forward", 2, "");
  board[2] = F.makeCellEffect("reroll", 0, "");
  board[3] = F.makeCellEffect("back", 1, "");
  const moving = F.defaultBoard(mode).findIndex((c, i) => F.cellEffect(mode, i, c).kind !== "task");
  if (moving >= 0) board[moving] = F.makeCellEffect("task", 0, "移動格改成處罰");
  data.set("flychess-boards-v2", JSON.stringify({ [mode]: board }));
  data.set("flychess-specials-v2", JSON.stringify({ [mode]: [{ text: "飛行棋特別處罰", after: 3 }] }));

  const cards = Array.from(Bald.versionCards("fly:" + mode));
  assert.equal(cards[0], "飛行棋改過的處罰");
  assert(cards.includes("飛行棋特別處罰"));
  if (moving >= 0) assert(cards.includes("移動格改成處罰"));
  assert(!cards.some((c) => context.BaldRules.isMoveCardText(c)));
  assert(!data.has("balddice-builtin-cards-v1"));

  Bald.openQWizard("fly:" + mode, 3);
  assert.equal(Bald.qCards.editable, true);
  Bald.qCards.draft = ["光頭骰子自己的卡片"];
  const beforeFly = [data.get("flychess-boards-v2"), data.get("flychess-specials-v2")];
  assert(Bald.saveQCards());
  assert.deepEqual(JSON.parse(data.get("balddice-builtin-cards-v1")), { "fly:couple-simple": ["光頭骰子自己的卡片"] });
  assert.deepEqual([data.get("flychess-boards-v2"), data.get("flychess-specials-v2")], beforeFly);

  board[0] = F.makeCellEffect("task", 0, "飛行棋再次修改");
  data.set("flychess-boards-v2", JSON.stringify({ [mode]: board }));
  assert.deepEqual(Array.from(Bald.versionCards("fly:" + mode)), ["光頭骰子自己的卡片"]);

  Bald.initQCards();
  Bald.qAction("bq-cards-reset", { dataset: {} });
  assert.equal(Bald.qCards.resetConfirm, true);
  assert.deepEqual(Array.from(Bald.qCards.draft), ["光頭骰子自己的卡片"]);
  Bald.qAction("bq-cards-reset-yes", { dataset: {} });
  assert.equal(Bald.qCards.draft[0], "飛行棋再次修改");
  assert(Bald.saveQCards());
  assert.deepEqual(JSON.parse(data.get("balddice-builtin-cards-v1")), {});
  assert.equal(Bald.versionCards("fly:" + mode)[0], "飛行棋再次修改");

  Bald.renameVersion("fly:" + mode, "新名字");
  Bald.deleteVersion("fly:" + mode, true);
  assert.equal(Bald.versionInfo("fly:" + mode).name, "單純");
});
