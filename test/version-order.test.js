import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

function setup(initial = {}) {
  const map = new Map(Object.entries(initial));
  const writes = [];
  const window = {
    localStorage: {
      getItem: (k) => map.has(k) ? map.get(k) : null,
      setItem: (k, v) => { writes.push(k); map.set(k, String(v)); },
    },
  };
  vm.runInNewContext(fs.readFileSync(new URL("../public/js/version-order.js", import.meta.url), "utf8"), { window });
  return { O: window.VersionOrder, map, writes };
}
const entry = (id, custom = false) => ({
  id, name: id, custom,
  html: '<div class="fly-version-edit" data-testid="' + id + '">' + id + '</div>',
});
const ids = (o, key, entries) => Array.from(o.order(key, entries), (e) => e.id);

test("custom versions move past originals, persist per list, and new versions append", () => {
  const { O, map, writes } = setup({ "flychess-boards-v2": "original data" });
  const list = [entry("a"), entry("b"), entry("custom", true), entry("c"), entry("mine", true)];
  const html = O.rows("flychess-special", list, true);
  assert.equal((html.match(/data-action="version-move"/g) || []).length, 4);
  assert.equal(O.move("flychess-special", "a", 1), false);
  assert.equal(O.move("flychess-special", "custom", -1), true);
  assert.equal(O.move("flychess-special", "custom", -1), true);
  assert.equal(O.move("flychess-special", "custom", -1), false);
  assert.equal(O.move("flychess-special", "mine", -1), true);
  assert.deepEqual(ids(O, "flychess-special", list), ["custom", "a", "b", "mine", "c"]);

  const expanded = [list[0], list[1], entry("new", true), ...list.slice(2)];
  assert.deepEqual(ids(O, "flychess-special", expanded), ["custom", "a", "b", "mine", "c", "new"]);
  const normal = O.rows("flychess-special", expanded, false);
  assert.equal(normal.includes("version-move"), false);
  assert.match(normal, /^<div class="fly-version-edit" data-testid="custom"/);

  O.rows("balddice-qingqu", list, true);
  assert.deepEqual(ids(O, "balddice-qingqu", list), ["a", "b", "custom", "c", "mine"]);
  const reloaded = setup(Object.fromEntries(map)).O;
  assert.deepEqual(ids(reloaded, "flychess-special", expanded), ["custom", "a", "b", "mine", "c", "new"]);
  assert.deepEqual([...new Set(writes)], ["party-version-order-v1"]);
  assert.equal(map.get("flychess-boards-v2"), "original data");
});

test("corrupt saved order falls back safely and originals keep their relative order", () => {
  const list = [entry("a"), entry("b"), entry("custom", true)];
  const bad = setup({ "party-version-order-v1": "{bad" }).O;
  assert.deepEqual(Array.from(bad.order("kings", list), (e) => e.id), ["a", "b", "custom"]);
  const odd = setup({ "party-version-order-v1": JSON.stringify({ kings: ["custom", "b", "b", "a"] }) }).O;
  assert.deepEqual(ids(odd, "kings", list), ["custom", "a", "b"]);
});
