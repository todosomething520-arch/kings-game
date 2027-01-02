import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "/usr/local/lib/pnpm/5/.pnpm/playwright-core@1.59.1/node_modules/playwright-core/index.mjs";

test("truth dares roll dice inside the fixed choice boxes", async () => {
  const production = process.env.SWAP_PRODUCTION_URL;
  let runtime, dataDir, browser;
  const writes = [];
  try {
    let url = production;
    browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
    let state;
    if (!production) {
      const { createServerApp } = await import("../server.js");
      dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "kg-swap-"));
      runtime = createServerApp({ dataDir, sessionSecret: "swap-secret", env: {} });
      await new Promise(r => runtime.httpServer.listen(0, "127.0.0.1", r));
      url = "http://127.0.0.1:" + runtime.httpServer.address().port;
      const first = await browser.newContext();
      assert.equal((await first.request.post(url + "/api/register", { data: { username: "swapper", password: "swap-password", nickname: "小秘書" } })).status(), 200);
      state = await first.storageState();
      await first.close();
    }

    for (const [width, height] of [[390, 844], [375, 667]]) {
      const context = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, serviceWorkers: "block", storageState: state });
      if (production) {
        await context.route("**/*", async route => {
          const req = route.request(), u = new URL(req.url()), p = u.pathname, method = req.method();
          if (u.origin !== url) return route.continue();
          if (p === "/api/me") return route.fulfill({ json: { ok: true, user: { id: "browser-only-test", username: "browser-only-test", nickname: "阿光" } } });
          if (p.startsWith("/api/my-decks")) {
            if (method !== "GET") writes.push(method + " " + p);
            return route.fulfill({ json: p.split("/").length > 3 ? { ok: true, lists: null, hasOrigin: false } : { ok: true, levels: {} } });
          }
          if (p === "/socket.io/socket.io.js") return route.continue();
          if (p.startsWith("/socket.io") || method !== "GET") {
            if (method !== "GET") writes.push(method + " " + p);
            return route.fulfill({ status: 200, json: { ok: true } });
          }
          return route.continue();
        });
        await context.routeWebSocket(/.*/, ws => {
          ws.send('0{"sid":"browser-only","upgrades":[],"pingInterval":25000,"pingTimeout":60000,"maxPayload":1000000}');
          ws.onMessage(msg => { if (msg === "40") ws.send('40{"sid":"browser-only"}'); });
        });
      }
      await context.addInitScript(() => localStorage.setItem("kings-game-adult-ok", "yes"));
      const page = await context.newPage();
      page.setDefaultTimeout(6000);
      const errors = [];
      page.on("pageerror", e => errors.push(e.message));
      page.on("dialog", async d => { errors.push("unexpected dialog: " + d.message()); await d.dismiss(); });
      const L = id => page.locator('[data-testid="' + id + '"]');

      const start = async (game, level) => {
        await page.goto(url + "/" + game, { waitUntil: "load" });
        await page.waitForFunction(() => window.GameShell && window.App && App.user() && window.TaskActions);
        await L("shell-start-" + game).click();
        if (await L("shell-count-3").isVisible()) await L("shell-count-3").click();
        for (const [i, n] of ["小秘書", "呀呀", "豆子"].entries()) {
          if (await L("shell-player-" + i).isVisible()) await L("shell-player-" + i).fill(n);
        }
        if (await L("shell-level-" + level).count()) await L("shell-level-" + level).click();
        else throw new Error("Missing level " + game + " " + level);
        await L("shell-play-" + game).click();
        await L("pm-gear").waitFor();
      };

      const measure = () => page.evaluate(() => {
        const els = [
          ...document.querySelectorAll(".stable-tod-area .tod-slot, [data-testid='kings-die-target'], [data-testid='kings-die-duration']"),
          ...document.querySelectorAll(".stable-task, .stable-secondary, [data-stable-primary]")
        ];
        return els.map(el => { const r=el.getBoundingClientRect(); return [r.x,r.y,r.width,r.height]; });
      });
      const same = (a,b,label) => {
        assert.equal(a.length,b.length,label);
        a.forEach((r,i)=>r.forEach((v,j)=>assert.ok(Math.abs(v-b[i][j])<=1,label+" region "+i+" "+JSON.stringify({a,b}))));
      };
      const shot = !production && width === 390;
      const configure = (target=true,duration=true,rules={}) => page.evaluate(({target,duration,rules}) => {
        localStorage.setItem("party-court-dice-v1", JSON.stringify({...JSON.parse(localStorage.getItem("party-court-dice-v1")||"{}"),truth:{target,duration}}));
        localStorage.setItem("flychess-pairing-rules-v1", JSON.stringify(rules));
      },{target,duration,rules});
      const getState = () => page.evaluate(() => JSON.parse(JSON.stringify({
        current:Tod.solo.current,cursor:Tod.solo.cursor,dare:Tod.solo.dare,card:Tod.solo.card,
        status:Tod.solo.status,obhot:Tod.solo.obhot||null,history:Tod.solo.swapHistory||[]
      })));
      const next = async () => {
        await L("tod-done").click();
        await L("tod-truth").waitFor();
        assert.equal(await page.locator(".stable-tod-area .d3-die").count(),0);
      };

      await start("kings","lv1");
      const kings=await measure();

      await start("truth","lv1");
      await L("tod-truth").waitFor();
      const initial=await measure();
      assert.equal(await page.locator(".stable-tod-area .d3-die").count(),0);
      same(initial.slice(0,3),kings.slice(0,3),width+" truth matches kings boxes");
      assert.deepEqual((await page.locator(".stable-secondary button").allInnerTexts()).map(t=>t.trim()),["← 返回設定","典籍回顧","略過／罰喝"]);
      assert.equal(await page.locator('.stable-secondary [data-action="tod-redraw"]').count(),0);
      assert.equal((await L("task-swap").innerText()).trim(),"更換處罰 🔄");
      assert.equal(await L("task-action-placeholder").isVisible(),false);
      assert.equal(await L("task-level").count(),0);
      assert.equal((await L("stable-bar-level").innerText()).trim(),"更換等級 ⇅");
      const centered=await page.evaluate(()=>{
        const h=document.querySelector(".stable-heading"),t=h.querySelector("h1");
        const a=h.getBoundingClientRect(),b=t.getBoundingClientRect();
        return Math.abs(a.x+a.width/2-b.x-b.width/2);
      });
      assert.ok(centered<=1);
      if(shot){await page.waitForTimeout(180);await page.screenshot({path:"/workspace/truth-choice.png"});}

      await page.evaluate(()=>{window.__slots=[...document.querySelectorAll(".tod-slot")];});
      await L("tod-truth").click();
      await L("tod-card").waitFor();
      assert.equal(await page.locator(".stable-tod-area .d3-die").count(),0);
      assert.equal(await L("tod-selected-truth").getAttribute("data-slot-state"),"selected");
      assert.equal(await L("tod-selected-dare").getAttribute("data-slot-state"),"unselected");
      assert.equal((await L("task-title").innerText()).trim(),"真心話");
      same(await measure(),initial,"truth");
      await next();

      await page.evaluate(()=>{window.__slots=[...document.querySelectorAll(".tod-slot")];});
      const before=await getState();
      await L("tod-dare").click();
      await L("tod-rolling").waitFor();
      assert.equal(await page.locator(".stable-tod-area .d3-die.is-rolling").count(),2);
      assert.equal(await L("task-swap").isDisabled(),true);
      assert.ok(await page.evaluate(()=>window.__slots.every((el,i)=>el===document.querySelectorAll(".tod-slot")[i])),"same box elements");
      same(await measure(),initial,"rolling");
      await L("tod-card").waitFor();
      let dare=await getState();
      assert.equal(dare.current,before.current);
      assert.equal(dare.cursor,before.cursor);
      assert.ok(dare.dare.target.indices.every(i=>i!==dare.cursor));
      assert.equal((await L("task-title").innerText()).trim(),"大冒險");
      assert.deepEqual(await page.locator(".tod-die-label").allInnerTexts(),["對象骰","時數骰"]);
      assert.ok((await L("tod-dare-summary").innerText()).includes(dare.current+" 對 "+dare.dare.target.label));
      same(await measure(),initial,"dare");
      await L("task-swap").click();
      const swapped=await getState();
      assert.notEqual(swapped.card.text,dare.card.text);
      assert.deepEqual(swapped.dare,dare.dare);
      assert.equal(swapped.history.at(-1).label,"換題");
      if(shot){
        await page.evaluate(()=>{
          const s=Tod.solo;
          s.card.raw="{a} 對 {b} 說三句好聽的話";
          s.card.text=Tod.personalize(s.card.raw,s);
          App.repaint();
        });
        assert.ok(!(await L("tod-card").innerText()).includes("{a}"));
        await page.waitForTimeout(180);
        await page.screenshot({path:"/workspace/truth-dare-dice.png"});
        await page.screenshot({path:"/workspace/truth-v3.png"});
      }
      await next();

      await L("tod-history").click();
      await L("task-history-dialog").waitFor();
      const history=await L("task-history-dialog").innerText();
      assert.match(history,/真心話・完成/);
      assert.match(history,/大冒險・完成/);
      assert.match(history,/換題/);
      await L("task-history-dialog").locator("[data-modal-close]").click();

      // Pairing restrictions and multi-target choices never select the current player.
      await page.evaluate(()=>{Tod.solo.genders=["M","M","F"];});
      await configure(true,true,{forbidMM:true,multi:true});
      let kinds=await page.evaluate(()=>{
        const s=Tod.solo,old=s.cursor;s.cursor=0;
        const picks=Array.from({length:60},()=>Tod.pickDareTarget(s));
        s.cursor=old;return picks;
      });
      assert.ok(kinds.every(p=>p.indices.length===1&&p.indices[0]===2),JSON.stringify(kinds));
      await configure(true,true,{multi:true});
      kinds=await page.evaluate(()=>Array.from({length:100},()=>Tod.pickDareTarget(Tod.solo)));
      const current=await page.evaluate(()=>Tod.solo.cursor);
      assert.ok(kinds.every(p=>!p.indices.includes(current)));
      assert.deepEqual([...new Set(kinds.map(p=>p.kind))].sort(),["all","one","two"]);

      for(const [target,duration] of [[true,false],[false,true],[false,false]]){
        await configure(target,duration);
        await L("tod-dare").click();
        if(target||duration) await L("tod-rolling").waitFor();
        await L("tod-card").waitFor();
        assert.equal(await page.locator(".stable-tod-area .d3-die").count(),Number(target)+Number(duration));
        assert.equal(await L("tod-die-target").getAttribute("data-slot-state"),target?"dice":"off");
        assert.equal(await L("tod-die-duration").getAttribute("data-slot-state"),duration?"dice":"off");
        same(await measure(),initial,"toggles "+target+" "+duration);
        if(target||duration){
          const text=await L("tod-dare-summary").innerText();
          assert.equal(text.includes(" 對 "),target,text);
          assert.equal(await L("tod-duration").count(),Number(duration));
        }else assert.equal(await L("tod-dare-summary").count(),0);
        await L("tod-skip").click();
        await L("tod-truth").waitFor();
      }

      await configure(true,true);
      await start("truth","obhot");
      await L("tod-dare").click();
      await L("tod-card").waitFor();
      const hot=await getState();
      await L("task-swap").click();
      const hotAfter=await getState();
      assert.deepEqual(hotAfter.dare,hot.dare);
      assert.equal(hotAfter.obhot.count,hot.obhot.count);
      assert.equal(hotAfter.obhot.total,hot.obhot.total);
      assert.equal((await L("stable-bar-level").innerText()).trim(),"更換等級 ⇅");

      await L("tod-back-setup").click();
      await L("shell-setup-truth").waitFor();

      assert.deepEqual(errors,[],width+"x"+height+" browser errors");
      console.log("PASS truth dice",width+"x"+height);
      await context.close();
    }
  } finally {
    if(browser) await browser.close();
    if(runtime) runtime.httpServer.close();
    if(dataDir) fs.rmSync(dataDir,{recursive:true,force:true});
  }
});
