import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import * as R from "../lib/flychess-rules.js";

test("built-in 自訂 slots can be renamed locally without changing existing storage", async () => {
  const initial = {
    "flychess-boards-v2": JSON.stringify({ "multi-custom": [{ text: "保留" }] }),
    "balddice-builtin-cards-v1": JSON.stringify({ custom: ["保留卡片"] }),
    "balddice-qingqu-v1": JSON.stringify({ versions: [] }),
  };
  const map = new Map(Object.entries(initial));
  const writes = [];
  const bald = { BALD_BUILTIN_VERSIONS: [{ id: "custom", name: "自訂" }, { id: "fly:ktv", name: "KTV版" }] };
  const multi = { id: "multi-custom", name: "情趣・自訂", category: "multi" };
  const window = { FlyRules: { FLY_MODES: [multi], SPECIAL_BUILTIN_VERSIONS: [] }, BaldRules: bald };
  const ctx = vm.createContext({
    window, document: { addEventListener() {} },
    localStorage: { getItem: (k) => map.has(k) ? map.get(k) : null, setItem: (k, v) => { writes.push(k); map.set(k, v); } },
    sessionStorage: { getItem: () => null, setItem() {} },
    fetch: async () => ({ ok: true, json: async () => ({ ok: true, content: { fly: { "multi-custom": { name: "官方舊名" } } } }) }),
    setTimeout,
  });
  vm.runInContext(fs.readFileSync(new URL("../public/js/official.js", import.meta.url), "utf8"), ctx);
  const O = window.OfficialContent;
  await O.ready;
  assert.equal(O.renamePersonal("flychess", "multi-custom", "我的棋盤"), true);
  assert.equal(O.renamePersonal("flychess", "special-custom", "特殊我的"), true);
  assert.equal(O.renamePersonal("balddice", "custom", "我的骰子"), true);
  assert.equal(O.renamePersonal("flychess", "multi-simple", "不能改"), false);
  assert.equal(multi.name, "情趣・我的棋盤");
  assert.equal(bald.BALD_BUILTIN_VERSIONS[0].name, "我的骰子");
  O.apply({ fly: { "multi-custom": { name: "官方新名" } } });
  assert.equal(O.flyName("multi-custom"), "我的棋盤");
  assert.deepEqual([...new Set(writes)], ["party-custom-version-names-v1"]);
  for (const [k, v] of Object.entries(initial)) assert.equal(map.get(k), v);
  assert.equal(R.modeById("multi-custom").id, "multi-custom");
});
