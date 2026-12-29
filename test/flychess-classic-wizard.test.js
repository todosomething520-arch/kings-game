import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import * as F from "../lib/flychess-rules.js";
import "../public/js/dice3d.js";

function loadFly() {
  const data = new Map();
  const context = {
    FlyRules: F,
    Dice3D: globalThis.Dice3D,
    PartyDeckUI: { selectHtml: () => "<select></select>" },
    PartyDeckStore: { load: () => ({ decks: [] }) },
    BaldRules: { DEFAULT_QINGQU_CARDS: [] },
    KG: { esc: (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])) },
    localStorage: {
      getItem: (k) => data.has(k) ? data.get(k) : null,
      setItem: (k, v) => data.set(k, String(v)),
      removeItem: (k) => data.delete(k),
    },
    document: { querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, addEventListener() {} },
    setTimeout, clearTimeout, console,
  };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(new URL("../public/js/flychess.js", import.meta.url), "utf8"), context);
  return context.Fly;
}

test("classic race board wizard and settings render without punishment cells", () => {
  const Fly = loadFly();
  Fly.startLocal("classic");
  const game = Fly.game();
  assert.equal(game.kind, "classic");
  assert.deepEqual(F.flyWizardSteps(game).map(([n]) => n), [1]);

  for (const step of [1, 2, 3]) {
    Fly.wizardStep = step;
    const html = Fly.html();
    assert.match(html, /data-testid="fly-wizard-start"/);
    assert.match(html, /data-testid="fly-classic-note"/);
    assert.doesNotMatch(html, /data-testid="fly-wizard-next"/);
    assert.doesNotMatch(html, /data-testid="fly-cells-modal"/);
  }

  Fly.wizardStep = 0;
  Fly.settingsMenuOpen = true;
  let html = Fly.html();
  assert.match(html, /data-testid="fly-settings-menu"/);
  assert.match(html, /data-testid="fly-menu-players"/);
  assert.doesNotMatch(html, /data-testid="fly-menu-cells"/);
  assert.doesNotMatch(html, /data-testid="fly-menu-dice-toggle"/);

  Fly.cellsEditorOpen = true;
  Fly.bulkOpen = true;
  Fly.editCell = 0;
  Fly.namesOpen = true;
  assert.doesNotThrow(() => { html = Fly.html(); });
  assert.match(html, /data-testid="fly-play"/);
  assert.doesNotMatch(html, /data-testid="fly-cells-modal"/);
});

test("legacy spiral modes keep all three wizard steps", () => {
  const Fly = loadFly();
  for (const mode of ["love", "plus", "pro"]) {
    Fly.startLocal(mode);
    assert.equal(Fly.game().kind, "spiral", mode);
    assert.deepEqual(F.flyWizardSteps(Fly.game()).map(([n]) => n), [1, 2, 3], mode);
    for (const step of [1, 2, 3]) {
      Fly.wizardStep = step;
      const html = Fly.html();
      assert.match(html, new RegExp('data-step="' + step + '"'), mode + " step " + step);
      assert.equal(html.includes('data-testid="fly-wizard-start"'), step === 3, mode + " step " + step);
    }
    Fly.wizardStep = 0;
    Fly.settingsMenuOpen = true;
    assert.match(Fly.html(), /data-testid="fly-menu-cells"/, mode);
  }
});
