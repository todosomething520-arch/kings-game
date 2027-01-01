
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "/usr/local/lib/pnpm/5/.pnpm/playwright-core@1.59.1/node_modules/playwright-core/index.mjs";
import { createServerApp } from "../server.js";

test("dice remain fully visible throughout rolling and at rest in every game", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "kg-overflow-"));
  const runtime = createServerApp({ dataDir, sessionSecret: "overflow-secret", env: {} });
  let browser;
  const failures = [];
  try {
    await new Promise(r => runtime.httpServer.listen(0, "127.0.0.1", r));
    const url = "http://127.0.0.1:" + runtime.httpServer.address().port;
    browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
    const first = await browser.newContext();
    assert.equal((await first.request.post(url + "/api/register", { data: { username: "overflow", password: "overflow-password", nickname: "測試" } })).status(), 200);
    const state = await first.storageState();
    await first.close();

    const debug = Boolean(process.env.DICE_DEBUG);
    for (const width of [320, 375, 390]) {
      const context = await browser.newContext({ viewport: { width, height: 812 }, isMobile: true, hasTouch: true, serviceWorkers: "block", storageState: state });
      await context.addInitScript(() => localStorage.setItem("kings-game-adult-ok", "yes"));
      const page = await context.newPage();
      page.setDefaultTimeout(10000);
      const errors = [];
      page.on("pageerror", e => errors.push(e.message));
      const L = id => page.locator('[data-testid="' + id + '"]');
      const go = async g => {
        await page.goto(url + "/" + g, { waitUntil: "load" });
        await page.waitForFunction(() => window.GameShell && window.App && App.user());
      };
      const start = async g => {
        await go(g);
        await L("shell-start-" + g).click();
        await L("shell-play-" + g).click();
        await L("pm-gear").waitFor();
      };

      const sample = async (label, selector, rolling, shot) => {
        const result = await page.evaluate(({ selector, rolling }) => {
          const roots = [...document.querySelectorAll(selector)];
          const dice = roots.flatMap(r => r.matches(".d3-die") ? [r] : [...r.querySelectorAll(".d3-die")]);
          const issues = [];
          const extents = [];
          const name = el => el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") + (el.className ? "." + String(el.className).trim().replace(/\s+/g, ".") : "");
          let rollingCount = 0;
          // Finish entrance animations on surrounding cards so they don't affect the measurement.
          for (const a of document.getAnimations()) {
            const t = a.effect && a.effect.target;
            if (t && !t.closest(".d3-die") && t !== document.documentElement) {
              const timing = a.effect.getComputedTiming();
              if (Number.isFinite(timing.endTime)) { try { a.finish(); } catch {} }
            }
          }
          const frames = rolling ? [0, 80, 160, 250, 310, 400, 500, 600, 700, 780, 860, 940, 1000] : [null];
          for (const die of dice) {
            const animations = die.getAnimations({ subtree: true });
            if (die.classList.contains("is-rolling")) rollingCount++;
            for (const frame of frames) {
              if (frame !== null) {
                for (const a of animations) {
                  a.pause();
                  const delay = Number(a.effect.getComputedTiming().delay) || 0;
                  a.currentTime = frame + delay;
                }
              }
              const faces = [...die.querySelectorAll(".d3-face")].map(f => f.getBoundingClientRect());
              const bb = {
                left: Math.min(...faces.map(f => f.left)), top: Math.min(...faces.map(f => f.top)),
                right: Math.max(...faces.map(f => f.right)), bottom: Math.max(...faces.map(f => f.bottom)),
              };
              const scene = die.getBoundingClientRect();
              const size = parseFloat(die.querySelector(".d3-cube").offsetWidth);
              extents.push([
                (die.clientWidth ? (bb.left - scene.left) : 0) / size,
                (bb.top - scene.top) / size,
                (bb.right - scene.left) / size,
                (bb.bottom - scene.top) / size,
              ].map(v => +v.toFixed(2)).join(","));
              const parents = [die];
              const bowl = die.closest(".bald-bowl");
              if (bowl) parents.push(bowl);
              else parents.push(die.parentElement);
              const center = die.closest(".fly-center-dice");
              if (center) {
                const roll = center.querySelector(".fly-center-roll");
                if (roll) {
                  const r = roll.getBoundingClientRect();
                  const overlapX = Math.min(bb.right, r.right) - Math.max(bb.left, r.left);
                  const overlapY = Math.min(bb.bottom, r.bottom) - Math.max(bb.top, r.top);
                  if (overlapX > 1 && overlapY > 1) issues.push("frame " + frame + " die overlaps the fly roll button");
                }
              }
              for (let p = die.parentElement; p && p !== document.documentElement; p = p.parentElement) {
                const cs = getComputedStyle(p);
                if ([cs.overflowX, cs.overflowY].some(v => v === "hidden" || v === "clip" || v === "auto" || v === "scroll")) {
                  if (!parents.includes(p)) parents.push(p);
                  // Long task dialogs must remain vertically scrollable to reach their buttons.
                  const taskDialog = p.matches(".fly-banner") && cs.overflowY === "auto";
                  if (frame === frames[0] && !taskDialog) issues.push("clipping ancestor " + name(p) + " " + cs.overflowX + "/" + cs.overflowY);
                }
              }
              for (const p of parents) {
                const r = p.getBoundingClientRect();
                const tol = 1.5;
                if (bb.left < r.left - tol || bb.top < r.top - tol || bb.right > r.right + tol || bb.bottom > r.bottom + tol) {
                  issues.push("frame " + frame + " " + name(die.parentElement) + " outside " + name(p) +
                    " die=[" + [bb.left, bb.top, bb.right, bb.bottom].map(Math.round) + "] parent=[" +
                    [r.left, r.top, r.right, r.bottom].map(Math.round) + "]");
                }
              }
              if (bb.left < -1 || bb.right > innerWidth + 1) issues.push("die outside viewport at frame " + frame);
            }
            for (const face of die.querySelectorAll(".d3-face")) {
              const text = face.querySelector(".d3-text");
              if (!text) continue;
              const lines = [...text.querySelectorAll(".d3-line")];
              if (!lines.length || lines.length > 3) issues.push("invalid label lines: " + text.textContent);
              if (text.offsetHeight > face.clientHeight || text.scrollWidth > face.clientWidth) {
                issues.push("label spills: " + text.textContent + " " + text.scrollWidth + "x" + text.offsetHeight + " face " + face.clientWidth + "x" + face.clientHeight);
              }
              for (const line of lines) {
                const range = document.createRange();
                range.selectNodeContents(line);
                const rangeWidth = range.getBoundingClientRect().width;
                const faceWidth = face.getBoundingClientRect().width;
                if (rangeWidth > faceWidth + 1) issues.push("label line spills: " + line.textContent);
              }
            }
            if (rolling) for (const a of animations) { try { a.play(); } catch {} }
          }
          if (document.scrollingElement.scrollWidth > innerWidth) issues.push("page horizontal overflow " + document.scrollingElement.scrollWidth);
          return { count: dice.length, rollingCount, issues: [...new Set(issues)], extents };
        }, { selector, rolling });
        assert.ok(result.count > 0, width + " " + label + " has dice");
        if (rolling && !result.rollingCount) failures.push(width + " " + label + ": no rolling dice");
        if (result.issues.length) failures.push(width + " " + label + ": " + result.issues.slice(0, debug ? 100 : 5).join(" | "));
        if (debug) {
          const rows = result.extents.map(e => e.split(",").map(Number));
          console.log(width, label, "count", result.count, "extents", [0, 1].map(i => Math.min(...rows.map(r => r[i]))), [2, 3].map(i => Math.max(...rows.map(r => r[i]))));
        }
        if (shot && width === 375 && process.env.DICE_SHOT) {
          await page.evaluate(selector => {
            const root = document.querySelector(selector);
            if (root) root.scrollIntoView({ block: "center" });
          }, selector);
          await page.screenshot({ path: shot });
        }
      };

      // 國王：多對象骰
      await go("kings");
      await L("shell-start-kings").click();
      await L("shell-count-3").click();
      for (const [i, n] of ["阿光", "小秘書", "呀呀"].entries()) await L("shell-player-" + i).fill(n);
      await L("shell-play-kings").click();
      await L("kings-court").waitFor();
      await page.evaluate(() => {
        Solo.courtPickPair = function () {
          return { doer: 0, receiver: 1, receivers: [1, 2], kind: "multi", label: "兩位（小秘書、呀呀）" };
        };
      });
      await L("kings-order").click();
      await L("kings-dice-roll").waitFor();
      await sample("kings rolling", '[data-testid="kings-dice"]', true);
      await L("kings-decree").waitFor();
      await page.waitForTimeout(350);
      await sample("kings rest", '[data-testid="kings-dice"]', false, "/workspace/dice-fixed-kings.png");
      assert.equal(await L("kings-die-target").locator(".d3-f1 .d3-text").textContent(), "兩位（小秘書、呀呀）");

      // 飛行棋
      await start("flychess");
      await L("fly-play").waitFor();
      for (const kind of ["default", "classic"]) {
        if (kind === "classic") {
          await page.evaluate(() => {
            Fly.startLocal("classic", { skipWizard: true, players: [{ name: "阿光" }, { name: "小秘書" }] });
            App.repaint();
          });
        }
        await page.evaluate(() => { clearTimeout(Fly.spinTimer); });
        const main = '[data-testid="fly-dice"]';
        // Render the same shared die inside each existing fly scene, then restore it after checking.
        await page.evaluate(sel => {
          for (const die of document.querySelectorAll(sel + " .d3-die")) {
            die.outerHTML = Dice3D.dieHtml({ kind: "pips", face: 5, rolling: true });
          }
        }, main);
        await sample("fly " + kind + " main rolling", main, true);
        await page.evaluate(sel => {
          for (const die of document.querySelectorAll(sel + " .d3-die")) {
            die.outerHTML = Dice3D.dieHtml({ kind: "pips", face: 5, rolling: false });
          }
        }, main);
        await sample("fly " + kind + " main rest", main, false, kind === "default" ? "/workspace/dice-fixed-flychess.png" : "");
      }

      await page.evaluate(() => {
        Fly.startLocal("multi-simple", { skipWizard: true, players: [{ name: "阿光" }, { name: "小秘書" }, { name: "呀呀" }] });
        Fly.solo.game.diceOn = false;
        App.repaint();
      });
      for (const rolling of [true, false]) {
        await page.evaluate(rolling => {
          Fly.partnerSpin = rolling;
          App.repaint();
        }, rolling);
        await sample("fly partner " + (rolling ? "rolling" : "rest"), '[data-testid="fly-partner"]', rolling);
      }

      for (const mode of ["chance", "destiny"]) {
        for (const rolling of [true, false]) {
          await page.evaluate(({ mode, rolling }) => {
            const g = Fly.solo.game;
            Fly.partnerSpin = false;
            g.diceOn = true;
            g.status = "task";
            const cell = FlyRules.gamePath(g).find(c => c.index >= 0 && FlyRules.pathSpecialIndex(g, c.index) < 0 && c.index > 0).index;
            g.task = {
              cell, text: "一起喝一杯", playerId: g.players[0].id, playerName: g.players[0].nickname, punishMode: mode,
              hotResult: { action: "輕輕擁抱", targetName: "兩位（小秘書、呀呀）", part: "肩膀", duration: "15秒", sentence: "測試結果" },
            };
            Fly.hotSpin = rolling ? "all" : null;
            App.repaint();
          }, { mode, rolling });
          await sample("fly " + mode + " " + (rolling ? "rolling" : "rest"), ".fly-hot-banner", rolling);
        }
      }
      await page.evaluate(() => {
        Fly.startLocal("multi-mix", { skipWizard: true, players: [{ name: "阿光" }, { name: "小秘書" }, { name: "呀呀" }] });
        Fly.solo.game.diceOn = true;
        Fly.solo.game.status = "roll";
        Fly.solo.game.task = null;
        Fly.hotSpin = null;
        App.repaint();
      });
      assert.equal(await page.locator(".spiral-wrap.is-hot-board").count(), 1);
      for (const rolling of [true, false]) {
        await page.evaluate(rolling => {
          const die = document.querySelector('[data-testid="fly-dice"] .d3-die');
          die.outerHTML = Dice3D.dieHtml({ kind: "pips", face: 3, rolling });
        }, rolling);
        await sample("fly hot board main " + (rolling ? "rolling" : "rest"), '[data-testid="fly-dice"]', rolling);
      }

      // 光頭骰子
      await start("balddice");
      await L("bald-bowl").waitFor();
      await L("bald-bowl").click();
      await sample("bald bowl rolling", '[data-testid="bald-bowl"]', true);
      await page.waitForFunction(() => !Bald.rolling);
      await page.waitForTimeout(300);
      await sample("bald bowl rest", '[data-testid="bald-bowl"]', false);
      if (width === 375 && process.env.DICE_SHOT) {
        await page.evaluate(() => {
          [...document.querySelectorAll(".bald-bowl .d3-die")].forEach((die, i) => {
            const value = i === 2 ? 0 : i + 1;
            die.outerHTML = Dice3D.dieHtml({ kind: "bald", value, pipFace: i + 1, rolling: false });
          });
          document.querySelector(".bald-bowl").scrollIntoView({ block: "center" });
        });
        await page.screenshot({ path: "/workspace/dice-fixed-balddice.png" });
      }

      for (const mode of ["chance", "destiny"]) {
        for (const rolling of [true, false]) {
          await page.evaluate(({ mode, rolling }) => {
            const g = Bald.qgame;
            g.phase = "punish";
            g.diceOn = true;
            g.result = { bald: [], allBald: false, punished: [0] };
            g.rolls = g.players.map(() => ({ total: 3 }));
            g.queueAt = 0;
            g.queue = [0];
            g.current = {
              playerIndex: 0, punishMode: mode, action: "輕輕擁抱", part: "肩膀",
              target: mode === "chance" || !rolling ? { label: "兩位（小秘書、呀呀）" } : null,
              duration: mode === "chance" || !rolling ? "15秒" : "",
              sentence: "測試結果", card: "唱一首歌",
            };
            Bald.chanceRolling = mode === "chance" && rolling;
            Bald.targetRolling = mode === "destiny" && rolling;
            App.repaint();
          }, { mode, rolling });
          await sample("bald " + mode + " " + (rolling ? "rolling" : "rest"), (mode === "chance" ? '[data-testid="bald-q-four"]' : '[data-testid="bald-q-dice-row"]'), rolling);
        }
      }

      // Long labels, including unbroken Latin text, fit every face.
      await page.evaluate(() => {
        const labels = ["兩位（小秘書、呀呀）", "所有人（" + "很長的名字、".repeat(6) + "）", "WWWWWWWWWWWWWWWWWW", "AB CD EF", "🎲😀親吻", "揉", ""];
        const host = document.createElement("div");
        host.className = "hot-dice-grid";
        host.id = "label-check";
        const options = labels.slice();
        host.innerHTML = labels.map(label => '<div class="hot-die-card d3-hot">' + Dice3D.dieHtml({ kind: "text", text: label || "？", options }) + "</div>").join("");
        document.querySelector("#view .screen").appendChild(host);
      });
      await sample("long labels", "#label-check", false);

      assert.deepEqual(errors, [], width + " page errors");
      await context.close();
    }
    if (debug) console.log(failures.join("\n"));
    assert.deepEqual(failures, []);
  } finally {
    if (browser) await browser.close();
    runtime.httpServer.close();
  }
});
