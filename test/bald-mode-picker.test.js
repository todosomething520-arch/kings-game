import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

test("bald dice mode picker highlights the hero only when it is selected", () => {
  const css = fs.readFileSync(new URL("../public/css/styles.css", import.meta.url), "utf8");
  const rule = (selector) => {
    const start = css.indexOf("\n" + selector + " {");
    assert.notEqual(start, -1, selector);
    return css.slice(css.indexOf("{", start) + 1, css.indexOf("}", start));
  };
  const hero = rule(".bald-mode-hero");
  assert.match(hero, /border:\s*1px solid rgba\(255,255,255,0\.18\)/);
  assert.match(hero, /background:\s*#1b1428/);
  assert.doesNotMatch(hero, /#ff4d8d|box-shadow|outline/);
  const activeHero = rule(".bald-mode-hero.is-on");
  const activeSmall = rule(".bald-mode-small.is-on");
  assert.equal(activeHero.trim(), activeSmall.trim());
});
