(() => {
  const KEY = "balddice-setup-v1";
  const COLORS = ["#ffc14d", "#6aa4ff", "#3dffb0", "#ff4d8d", "#c084fc", "#ff9f43", "#2ee6d6", "#f472b6", "#a3e635", "#e5e7eb"];
  const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

  function loadSetup() {
    try { return BaldRules.normalizeSetup(JSON.parse(localStorage.getItem(KEY) || "null")); } catch { return BaldRules.defaultSetup(); }
  }
  function saveSetup(setup) {
    localStorage.setItem(KEY, JSON.stringify(BaldRules.normalizeSetup(setup)));
  }


  function flyPoolsFor(versionId) {
    let all = {};
    try { all = JSON.parse(localStorage.getItem("flychess-hot-dice-v1") || "{}") || {}; } catch { all = {}; }
    const saved = all["bald:" + versionId] || all["version:" + versionId.replace(/^fly:/, "")] || all.couple;
    return FlyRules.normalizeHotPools(saved);
  }
  function saveFlyPoolsFor(versionId, pools) {
    let all = {};
    try { all = JSON.parse(localStorage.getItem("flychess-hot-dice-v1") || "{}") || {}; } catch { all = {}; }
    all["bald:" + versionId] = FlyRules.normalizeHotPools(pools);
    localStorage.setItem("flychess-hot-dice-v1", JSON.stringify(all));
  }
  function builtinFlyCards(modeId) {
    const board = FlyRules.defaultBoard(modeId);
    const cards = [];
    board.forEach((cell, i) => {
      if (FlyRules.specialKind(modeId, i, board) !== "task") return;
      if (cell.text) cards.push(cell.text);
    });
    return cards.length ? cards : board.map((c) => c.text);
  }

  const Bald = {
    screen: "lobby",
    mode: "pool",
    setup: null,
    game: null,
    free: { dice: [0, 0, 0, 0, 0, 0], rolled: false, history: [] },
    rolling: false,
    rulesOpen: false,

    init() { this.setup = loadSetup(); },
    open() {
      if (!this.setup) this.init();
      this.screen = "lobby";
      this.rulesOpen = false;
    },
    sound() {
      if (!window.App || localStorage.getItem("kg-sound") === "off") return;
      for (let i = 0; i < 4; i++) setTimeout(() => window.App.blip(300 + Math.random() * 500, 0.05), i * 55);
    },
    readSetupForm() {
      const setup = { ...this.setup };
      const count = Number(document.getElementById("bald-count")?.value);
      if (count) setup.count = count;
      setup.names = Array.from({ length: 10 }, (_, i) => document.getElementById("bald-name-" + i)?.value ?? setup.names[i]);
      const stake = document.getElementById("bald-stake")?.value;
      if (stake != null && stake !== "") setup.stake = Number(stake);
      const mult = document.getElementById("bald-mult")?.value;
      if (mult != null && mult !== "") setup.multiplier = Number(mult);
      const pen = document.getElementById("bald-penalty");
      if (pen) setup.baldPenalty = pen.checked;
      this.setup = BaldRules.normalizeSetup(setup);
      saveSetup(this.setup);
    },
    startPool() {
      this.readSetupForm();
      this.game = BaldRules.createPoolGame(this.setup);
      this.mode = "pool";
      this.screen = "play";
    },
    startFree() {
      this.mode = "free";
      this.screen = "play";
    },
    roll() {
      if (this.mode === "qingqu") return this.qingquRoll();
      if (this.rolling) return;
      if (this.mode === "pool" && (!this.game || this.game.status !== "play")) return;
      const dice = BaldRules.rollAll();
      this.beginRoll(dice);
      setTimeout(() => {
        this.pendingDice = null;
        if (this.mode === "pool") {
          BaldRules.applyRoll(this.game, dice);
        } else {
          this.free.dice = dice;
          this.free.rolled = true;
          this.free.history.unshift(BaldRules.totalOf(dice));
          this.free.history = this.free.history.slice(0, 12);
        }
        this.rolling = false;
        window.App.repaint();
      }, Dice3D.rollDuration(120));
    },
    dieHtml(face, value, index) {
      const shown = this.rolling && this.pendingDice ? this.pendingDice[index] : value;
      const blank = !shown;
      const delay = this.rolling ? [0, 50, 90, 30, 120, 70][index % 6] : 0;
      return '<span class="bald-die d3-bald-slot ' + (blank ? "is-blank" : "") + '" data-testid="bald-die-' + face + '" data-value="' + (shown || 0) + '" aria-label="第 ' + face + ' 顆：' + (blank ? "光頭" : shown) + '">'
        + Dice3D.dieHtml({ kind: "bald", value: shown, pipFace: face, rolling: this.rolling, delay, scatter: 10 })
        + '</span>';
    },
    bowlHtml(dice) {
      return '<button type="button" class="bald-bowl" data-action="bald-roll" data-testid="bald-bowl" aria-label="搖骰碗，點一下擲骰">'
        + dice.map((value, i) => this.dieHtml(i + 1, value, i)).join("")
        + '</button>';
    },
    textDie(label, value, options, rolling, delay, testid) {
      const shown = value || "？";
      return '<div class="bald-text-die" data-testid="' + testid + '">'
        + Dice3D.dieHtml({ kind: "text", text: shown, options, rolling, delay })
        + '<small>' + label + '</small><b>' + KG.esc(value || "？") + '</b></div>';
    },
    tierPool(g) {
      const pools = g.pools || [];
      return pools[BaldRules.baldDurationTier(g.round)] || {};
    },
    targetOptions(g) {
      return g.players.map((p) => p.name);
    },
    diceSound() {
      return { on: () => localStorage.getItem("kg-sound") !== "off", blip: (f, d) => window.App && window.App.blip(f, d) };
    },
    beginRoll(dice) {
      this.pendingDice = dice;
      this.rolling = true;
      this.sound();
      Dice3D.bounceTicks(this.diceSound(), 0, 3);
      window.App.repaint();
    },
    tabsHtml() {
      return `<div class="bald-tabs" data-testid="bald-tabs">
        <button type="button" class="bald-tab ${this.mode === "pool" ? "is-on" : ""}" data-action="bald-mode" data-mode="pool" data-testid="bald-tab-pool">經典彩池積分</button>
        <button type="button" class="bald-tab ${this.mode === "free" ? "is-on" : ""}" data-action="bald-mode" data-mode="free" data-testid="bald-tab-free">自由搖骰碗</button>
        <button type="button" class="bald-tab ${this.mode === "qingqu" ? "is-on" : ""}" data-action="bald-mode" data-mode="qingqu" data-testid="bald-tab-qingqu">情趣模式</button>
      </div>`;
    },
    lobbyHtml() {
      const s = this.setup || (this.setup = loadSetup());
      const stakeOptions = [10, 21, 50, 100];
      const setup = `<div class="bald-setup" data-testid="bald-setup">
          <div class="bald-setup-row">
            <label class="field"><span class="field-label">人數</span>
              <select id="bald-count" data-testid="bald-count">${Array.from({ length: 9 }, (_, i) => `<option value="${i + 2}" ${s.count === i + 2 ? "selected" : ""}>${i + 2} 人</option>`).join("")}</select>
            </label>
            <label class="field"><span class="field-label">每人出資</span>
              <select id="bald-stake" data-testid="bald-stake">${[...new Set([...stakeOptions, s.stake])].sort((a, b) => a - b).map((n) => `<option value="${n}" ${s.stake === n ? "selected" : ""}>${n} 點</option>`).join("")}</select>
            </label>
            <label class="field"><span class="field-label">倍率</span>
              <select id="bald-mult" data-testid="bald-mult">${[...new Set([1, 2, 5, 10, s.multiplier])].sort((a, b) => a - b).map((n) => `<option value="${n}" ${s.multiplier === n ? "selected" : ""}>${n} 分/點</option>`).join("")}</select>
            </label>
          </div>
          <div class="bald-names">${Array.from({ length: s.count }, (_, i) => `<label class="bald-name"><i style="background:${COLORS[i]}"></i><input id="bald-name-${i}" maxlength="12" value="${KG.esc(s.names[i])}" aria-label="玩家 ${i + 1} 名字" /></label>`).join("")}</div>
          <label class="bald-check"><input type="checkbox" id="bald-penalty" data-testid="bald-penalty" ${s.baldPenalty ? "checked" : ""} /><span>光頭罰補 1 點進彩池</span></label>
          <button type="button" class="btn btn-primary" data-action="bald-start" data-testid="bald-start">開始彩池對戰</button>
        </div>`;
      return `<section class="screen bald-screen" data-testid="bald-lobby">
        <p class="eyebrow">光頭骰子</p>
        <h1>盲公骰・單面骰子</h1>
        <p class="fine">6 顆單面骰，每顆只有一面有點數，其餘五面是光頭。純派對積分，不涉及金錢。</p>
        ${this.tabsHtml()}
        ${this.mode === "qingqu" ? this.qingquSetupHtml() : this.mode === "pool" ? setup : `<div class="bald-setup"><p class="fine">單機純骰碗，適合搭配現場籌碼或飲料。搖出總點數，全部光頭就是 0 點。</p><button type="button" class="btn btn-primary" data-action="bald-start-free" data-testid="bald-start-free">開始自由搖骰</button></div>`}
        <button type="button" class="text-btn" data-action="bald-rules" data-testid="bald-rules">規則說明</button>
        <button type="button" class="text-btn" data-action="go-lobby">回派對大廳</button>
        ${this.rulesHtml()}
      </section>`;
    },
    rulesHtml() {
      if (!this.rulesOpen) return "";
      return `<div class="bald-modal" data-testid="bald-rules-modal">
        <div class="bald-modal-card">
          <h2>光頭骰子規則</h2>
          <ul class="bald-rules-list">
            <li>6 顆骰子，第 N 顆只有一面是 N 點，其餘五面空白（光頭）。</li>
            <li>每人先出一樣的點數放進彩池，輪流擲 6 顆。</li>
            <li><b>0 點（光頭）</b>：沒拿到籌碼。若開啟罰補，補 1 點進彩池。</li>
            <li><b>點數小於彩池</b>：從彩池拿走該點數。</li>
            <li><b>點數大於彩池（爆池）</b>：補「點數 − 彩池剩餘」進彩池。</li>
            <li><b>點數等於彩池（精準清空）</b>：全拿彩池，其他每位玩家再各付同等點數，本局結束。</li>
            <li><b>21 點大滿貫</b>：通殺彩池，其他每位玩家各付 21 點，本局結束。</li>
          </ul>
          <button type="button" class="btn btn-primary" data-action="bald-rules-close">知道了</button>
        </div>
      </div>`;
    },
    scoreStrip(game) {
      return `<div class="bald-scores" data-testid="bald-scores">${game.players.map((p, i) => `<span class="bald-score ${game.status === "play" && game.turn === i ? "is-on" : ""} ${game.winnerId === p.id ? "is-winner" : ""}" data-testid="bald-score-${i}"><i style="background:${COLORS[i]}"></i>${KG.esc(p.name)}<b>${p.score > 0 ? "+" : ""}${p.score}</b></span>`).join("")}</div>`;
    },
    resultHtml(game) {
      if (game.status === "over") {
        const rows = BaldRules.standings(game).map((p, rank) => `<li><span>${rank + 1}. ${KG.esc(p.name)}</span><b>${p.score > 0 ? "+" : ""}${p.score}</b></li>`).join("");
        return `<div class="bald-result is-${game.last.kind}" data-testid="bald-result">${KG.esc(game.log)}</div>
          <ol class="bald-standings" data-testid="bald-standings">${rows}</ol>`;
      }
      const kind = game.last?.kind || "idle";
      return `<div class="bald-result is-${kind}" data-testid="bald-result">${this.rolling ? "骰子滾動中…" : KG.esc(game.log)}</div>`;
    },
    poolPlayHtml() {
      const game = this.game;
      const over = game.status === "over";
      return `<section class="screen bald-play" data-testid="bald-play">
        <div class="bald-top">
          <button type="button" class="text-btn" data-action="bald-lobby">返回</button>
          ${this.tabsHtml()}
          <button type="button" class="text-btn" data-action="bald-rules" data-testid="bald-rules">規則</button>
        </div>
        <div class="bald-pool" data-testid="bald-pool"><small>彩池剩餘</small><b>${game.pool}</b><span>第 ${game.round} 局・起始 ${game.startPool}</span></div>
        ${this.scoreStrip(game)}
        ${this.bowlHtml(game.dice)}
        ${this.resultHtml(game)}
        ${over
          ? `<button type="button" class="btn btn-primary bald-roll-btn" data-action="bald-again" data-testid="bald-again">再來一局</button>`
          : `<button type="button" class="btn btn-primary bald-roll-btn" data-action="bald-roll" data-testid="bald-roll" ${this.rolling ? "disabled" : ""}>擲骰</button>`}
        ${this.rulesHtml()}
      </section>`;
    },
    freePlayHtml() {
      const total = BaldRules.totalOf(this.free.dice);
      let badge = this.free.rolled ? `本次總點數 <b>${total}</b>` : "點骰碗或按擲骰";
      if (this.free.rolled && total === 0) badge = `<b class="bald-big">光頭！(0 點)</b>`;
      if (this.free.rolled && total === 21) badge = `<b class="bald-big">21 點大滿貫！</b>`;
      return `<section class="screen bald-play" data-testid="bald-free-play">
        <div class="bald-top">
          <button type="button" class="text-btn" data-action="bald-lobby">返回</button>
          ${this.tabsHtml()}
          <button type="button" class="text-btn" data-action="bald-rules">規則</button>
        </div>
        <div class="bald-pool bald-free-total" data-testid="bald-free-total">${this.rolling ? "骰子滾動中…" : badge}</div>
        ${this.bowlHtml(this.free.dice)}
        <div class="bald-history" data-testid="bald-history">${this.free.history.length ? this.free.history.map((n) => `<span class="${n === 0 ? "is-bald" : ""}">${n === 0 ? "光頭" : n}</span>`).join("") : "<small>最近紀錄會出現在這裡</small>"}</div>
        <button type="button" class="btn btn-primary bald-roll-btn" data-action="bald-roll" data-testid="bald-roll">擲骰</button>
        ${this.rulesHtml()}
      </section>`;
    },
    html() {
      if (this.screen === "deck") return this.deckHtml();
      if (this.screen === "play" && this.mode === "qingqu" && this.qgame) return this.qingquPlayHtml();
      if (this.screen === "play") return this.mode === "pool" ? this.poolPlayHtml() : this.freePlayHtml();
      return this.lobbyHtml();
    },
    switchMode(mode) {
      if (this.screen === "lobby" && this.mode === "pool") this.readSetupForm();
      if (this.screen === "lobby" && this.mode === "qingqu") this.readQingquForm();
      this.mode = mode === "free" || mode === "qingqu" ? mode : "pool";
      if (this.screen === "deck") this.screen = "lobby";
      if (this.screen === "play" && this.mode === "qingqu" && !this.qgame) this.qgame = BaldRules.createQingquGame(this.q());
      if (this.screen === "play" && this.mode === "pool" && !this.game) this.game = BaldRules.createPoolGame(this.setup);
      window.App.repaint();
    },
  };


  const QKEY = "balddice-qingqu-v1";
  function loadQingqu() {
    try { return BaldRules.normalizeQingqu(JSON.parse(localStorage.getItem(QKEY) || "null")); } catch { return BaldRules.defaultQingqu(); }
  }
  function saveQingqu(setup) {
    localStorage.setItem(QKEY, JSON.stringify(BaldRules.normalizeQingqu(setup)));
  }
  const genderMark = (g) => (g === "F" ? "♀" : "♂");

  Object.assign(Bald, {
    qsetup: null,
    qgame: null,
    deckDraft: null,
    bulkText: "",
    bulkNote: "",
    resetConfirm: false,
    targetRolling: false,
    targetTick: "",

    q() {
      if (!this.qsetup) { this.qsetup = loadQingqu(); this.ensureVersionDecks(); }
      return this.qsetup;
    },
    ensureVersionDecks() {
      const s = this.qsetup;
      if (!s || !s.versions || !s.versions.length || !window.PartyDeckStore || !window.FlyRules) return;
      try {
        const store = PartyDeckStore.load(BaldRules.DEFAULT_QINGQU_CARDS);
        const missing = s.versions.some((v) => { const d = v.deckId && PartyDecks.findDeck(store, v.deckId); return !d || d.builtin; });
        if (!missing) return;
        const linked = BaldRules.linkBaldVersionDecks(s, store, PartyDecks, (v) => {
          if (String(v.base).startsWith("fly:")) return builtinFlyCards(v.base.slice(4));
          if (v.base === "custom") return BaldRules.drawableCards(PartyDecks.activeDeckCards(store, "balddice"));
          return [];
        });
        if (linked.changed) {
          PartyDeckStore.save(linked.store);
          this.qsetup = linked.setup;
          saveQingqu(this.qsetup);
        }
      } catch (err) {
        if (window.KG) KG.toast("版本卡組儲存失敗，請稍後再試");
      }
    },
    versionInfo(id) {
      const s = this.qsetup || loadQingqu();
      return BaldRules.baldVersionList(s).find((v) => v.id === id) || null;
    },
    versionDeckId(id) {
      if (String(id).startsWith("fly:")) return id;
      if (id === "custom") return PartyDecks.activeDeckId(this.dstore(), "balddice");
      const v = this.versionInfo(id);
      return v && v.deckId ? v.deckId : "default";
    },
    openVersionCards(id) {
      this.q();
      if (this.mode === "qingqu" && this.screen === "lobby") this.readQingquForm();
      if (!this.versionInfo(id)) id = "custom";
      this.ensureVersionDecks();
      const store = this.dstore();
      const deckId = this.versionDeckId(id);
      this.dm = PartyDeckUI.stateFor(store, PartyDecks.findDeck(store, deckId) ? deckId : "default");
      this.dm.versionId = id;
      this.screen = "deck";
    },
    createVersion(base) {
      this.q();
      this.readQingquForm();
      if ((this.qsetup.versions || []).length >= 30) { KG.toast("最多 30 個自訂版本"); return; }
      const store = this.dstore();
      if (store.decks.filter((d) => !d.builtin).length >= 50) { KG.toast("卡組已達上限，請先刪除不用的卡組"); return; }
      let n = Date.now().toString(36);
      while ((this.qsetup.versions || []).some((v) => v.id === "bv-" + n)) n += "a";
      const id = "bv-" + n;
      const cards = base !== "blank" ? this.versionCards(base) : [];
      const baseInfo = this.versionInfo(base);
      const name = base === "blank" ? "自訂版本" : [...((baseInfo && baseInfo.name) || "版本")].slice(0, 9).join("") + "新版";
      const s = BaldRules.normalizeQingqu({ ...this.qsetup, versions: [...(this.qsetup.versions || []), { id, name, cards, base: base === "blank" ? "blank" : base }], activeVersion: id });
      const linked = BaldRules.linkBaldVersionDecks(s, store, PartyDecks, null);
      try {
        PartyDeckStore.save(linked.store);
        saveQingqu(linked.setup);
      } catch (err) { KG.toast("版本儲存失敗"); return; }
      this.qsetup = linked.setup;
      this.versionAddOpen = false;
    },
    renameVersion(id, name) {
      this.q();
      const v = (this.qsetup.versions || []).find((x) => x.id === id);
      if (!v) return;
      const clean = String(name || "").trim();
      if (!clean || clean === v.name) return;
      const versions = this.qsetup.versions.map((x) => x.id === id ? { ...x, name: clean } : x);
      this.qsetup = BaldRules.normalizeQingqu({ ...this.qsetup, versions });
      const next = this.qsetup.versions.find((x) => x.id === id);
      if (next.deckId) PartyDeckStore.save(PartyDecks.renameDeck(this.dstore(), next.deckId, next.name));
      saveQingqu(this.qsetup);
    },
    deleteVersion(id, deleteDeck) {
      this.q();
      const v = (this.qsetup.versions || []).find((x) => x.id === id);
      if (!v) return;
      if (deleteDeck && v.deckId && !this.qsetup.versions.some((x) => x.id !== id && x.deckId === v.deckId)) {
        PartyDeckStore.save(PartyDecks.removeDeck(this.dstore(), v.deckId));
      }
      const versions = this.qsetup.versions.filter((x) => x.id !== id);
      const diceToggles = { ...(this.qsetup.diceToggles || {}) };
      delete diceToggles[id];
      const activeVersion = this.qsetup.activeVersion === id ? "custom" : this.qsetup.activeVersion;
      this.qsetup = BaldRules.normalizeQingqu({ ...this.qsetup, versions, activeVersion, diceToggles });
      saveQingqu(this.qsetup);
      this.versionDeleteConfirm = null;
    },
    linkedVersion(deckId) {
      return (this.q().versions || []).find((v) => v.deckId === deckId) || null;
    },

    readQingquForm() {
      const s = { ...this.q() };
      const count = Number(document.getElementById("bald-q-count")?.value);
      if (count) s.count = count;
      s.names = Array.from({ length: 10 }, (_, i) => document.getElementById("bald-q-name-" + i)?.value ?? s.names[i]);
      for (const key of ["allowMM", "allowMF", "allowFF", "multi"]) {
        const el = document.getElementById("bald-q-" + key);
        if (el) s[key] = el.checked;
      }
      this.qsetup = BaldRules.normalizeQingqu({ ...s, genders: this.q().genders });
      saveQingqu(this.qsetup);
    },
    setGender(index, gender) {
      this.readQingquForm();
      const genders = this.qsetup.genders.slice();
      genders[index] = gender === "F" ? "F" : "M";
      this.qsetup = BaldRules.normalizeQingqu({ ...this.qsetup, genders });
      saveQingqu(this.qsetup);
      window.App.repaint();
    },
    dstore() {
      this.deckStore = PartyDeckStore.load(BaldRules.DEFAULT_QINGQU_CARDS);
      return this.deckStore;
    },
    saveDstore() { PartyDeckStore.save(this.deckStore); },
    activeCards() { return PartyDecks.activeDeckCards(this.dstore(), "balddice"); },
    startQingqu() {
      this.readQingquForm();
      this.qgame = BaldRules.createQingquGame(this.qsetup);
      const versionId = this.qsetup.activeVersion || "custom";
      BaldRules.setQingquDeck(this.qgame, this.versionCards(versionId));
      this.qgame.versionId = versionId;
      this.qgame.diceOn = BaldRules.baldDiceOn(this.qsetup, versionId);
      this.qgame.pools = flyPoolsFor(versionId);
      this.mode = "qingqu";
      this.screen = "play";
    },
    qingquRoll() {
      const g = this.qgame;
      if (this.rolling || !g || g.phase !== "roll") return;
      const dice = BaldRules.rollAll();
      this.beginRoll(dice);
      setTimeout(() => {
        this.pendingDice = null;
        BaldRules.applyQingquRoll(g, dice);
        this.rolling = false;
        window.App.repaint();
      }, Dice3D.rollDuration(120));
    },
    drawCard() {
      const g = this.qgame;
      if (!g?.current || g.current.card) return;
      BaldRules.drawQingquCard(g);
      window.App.repaint();
    },
    rollTarget() {
      const g = this.qgame;
      if (!g?.current || !g.current.card || (g.current.target && g.current.duration) || this.targetRolling) return;
      this.targetRolling = true;
      this.sound();
      if (!g.current.target) BaldRules.rollQingquTarget(g);
      if (!g.current.duration) BaldRules.rollQingquDuration(g, g.pools);
      Dice3D.bounceTicks(this.diceSound(), 40, 3);
      window.App.repaint();
      setTimeout(() => {
        this.targetRolling = false;
        window.App.repaint();
      }, Dice3D.rollDuration(80));
    },
    finishPunish(outcome) {
      const cur = this.qgame?.current;
      if (!cur) return;
      if (cur.punishMode === "chance" ? !cur.sentence : !(cur.target && cur.duration)) return;
      BaldRules.finishPunishment(this.qgame, outcome);
      window.App.repaint();
    },
    nextRound() {
      if (!this.qgame || this.qgame.phase !== "roundDone") return;
      BaldRules.nextQingquRound(this.qgame);
      window.App.repaint({ resetScroll: true });
    },

    openDeck() {
      if (this.screen === "play" && this.qgame) { this.openVersionCards(this.qgame.versionId || "custom"); return; }
      this.openVersionCards(this.q().activeVersion || "custom");
    },
    applyBulk() {
      const st = this.dm;
      if (st.editId === "default") return;
      PartyDeckUI.readDraft(st, "bald-q");
      try {
        st.draft = PartyDecks.parseDeckBulk(st.bulkText);
        st.note = "已套用 " + st.draft.length + " 張，按「儲存」才會保存。";
      } catch (err) {
        st.note = err.message;
      }
      window.App.repaint();
    },
    saveDeck() {
      const st = this.dm;
      if (st.editId === "default") return;
      PartyDeckUI.readDraft(st, "bald-q");
      this.deckStore = PartyDeckUI.commitNames(this.dstore(), "bald-q");
      const cards = st.draft.map((t) => String(t || "").trim()).filter(Boolean);
      this.deckStore = PartyDecks.setDeckCards(this.deckStore, st.editId, cards);
      this.saveDstore();
      this.syncGameDeck();
      const id = st.editId;
      this.dm = PartyDeckUI.stateFor(this.deckStore, id);
      this.dm.note = cards.length ? "已儲存 " + cards.length + " 張卡片。" : "已儲存。空白卡組使用時會改用預設卡組。";
      window.App.repaint();
    },
    resetDeck() {
      const st = this.dm;
      if (st.editId === "default") return;
      if (!st.resetConfirm) { PartyDeckUI.readDraft(st, "bald-q"); st.resetConfirm = true; window.App.repaint(); return; }
      st.draft = BaldRules.DEFAULT_QINGQU_CARDS.slice();
      st.bulkText = PartyDecks.formatDeckBulk(st.draft);
      st.resetConfirm = false;
      st.note = "已還原成預設 50 張，按「儲存」才會保存。";
      window.App.repaint();
    },
    closeDeck() {
      this.deckStore = PartyDeckUI.commitNames(this.dstore(), "bald-q");
      this.saveDstore();
      this.syncGameDeck();
      this.screen = this.qgame && this.deckReturn === "play" ? "play" : "lobby";
    },
    commitDeckNames() {
      this.deckStore = PartyDeckUI.commitNames(this.dstore(), "bald-q");
      this.saveDstore();
    },
    syncGameDeck() {
      if (this.qsetup && this.qsetup.versions && this.qsetup.versions.length) {
        const store = this.dstore();
        let changed = false;
        for (const v of this.qsetup.versions) {
          const d = v.deckId && PartyDecks.findDeck(store, v.deckId);
          if (d && JSON.stringify(d.cards) !== JSON.stringify(v.cards)) { v.cards = d.cards.slice(); changed = true; }
        }
        if (changed) { try { saveQingqu(this.qsetup); } catch { /* shared deck is already saved */ } }
        this.ensureVersionDecks();
      }
      if (this.qgame) BaldRules.setQingquDeck(this.qgame, this.versionCards(this.qgame.versionId || "custom"));
    },
    selectDeck(id) {
      if (this.screen === "deck") PartyDeckUI.readDraft(this.dm, "bald-q");
      this.deckStore = PartyDeckUI.commitNames(this.dstore(), "bald-q");
      this.deckStore = PartyDecks.selectDeck(this.deckStore, "balddice", id);
      this.saveDstore();
      this.syncGameDeck();
      if (this.screen === "deck") this.dm = PartyDeckUI.stateFor(this.deckStore, id);
      window.App.repaint();
    },
    openDeckForEdit(id) {
      PartyDeckUI.readDraft(this.dm, "bald-q");
      this.deckStore = PartyDeckUI.commitNames(this.dstore(), "bald-q");
      this.saveDstore();
      this.dm = PartyDeckUI.stateFor(this.deckStore, id);
      window.App.repaint({ resetScroll: true });
    },
    addDeck(copy) {
      const st = this.dm;
      PartyDeckUI.readDraft(st, "bald-q");
      this.deckStore = PartyDeckUI.commitNames(this.dstore(), "bald-q");
      const sourceDeck = PartyDecks.findDeck(this.deckStore, st.editId);
      const source = copy ? (st.draft || []) : [];
      const added = PartyDecks.addDeck(this.deckStore, copy ? (sourceDeck?.name || "預設卡組") + " 複本" : "自訂卡組", source);
      this.deckStore = added.store;
      this.saveDstore();
      this.dm = PartyDeckUI.stateFor(this.deckStore, added.id);
      this.dm.note = copy ? "已複製成新卡組，可以修改後按「儲存」。" : "已新增空白卡組，按「＋新增卡片」或批次匯入。";
      window.App.repaint();
    },
    deleteDeck(id) {
      const st = this.dm;
      if (st.deckDeleteConfirm !== id) { PartyDeckUI.readDraft(st, "bald-q"); this.deckStore = PartyDeckUI.commitNames(this.dstore(), "bald-q"); st.deckDeleteConfirm = id; window.App.repaint(); return; }
      const linked = this.linkedVersion(id);
      if (linked) {
        st.deckDeleteConfirm = null;
        KG.toast("這個卡組屬於版本「" + linked.name + "」，請到版本列表刪除該版本");
        window.App.repaint();
        return;
      }
      const editing = st.editId === id;
      this.deckStore = PartyDecks.removeDeck(this.dstore(), id);
      this.saveDstore();
      this.syncGameDeck();
      if (editing) this.dm = PartyDeckUI.stateFor(this.deckStore, PartyDecks.activeDeckId(this.deckStore, "balddice"));
      else st.deckDeleteConfirm = null;
      window.App.repaint();
    },
    addCard() {
      const st = this.dm;
      if (st.editId === "default") return;
      PartyDeckUI.readDraft(st, "bald-q");
      if (st.draft.length >= 200) { st.note = "最多 200 張。"; window.App.repaint(); return; }
      st.draft.push("");
      window.App.repaint();
      const el = document.getElementById("bald-q-card-" + (st.draft.length - 1));
      if (el) el.focus({ preventScroll: false });
    },
    deleteCard(index) {
      const st = this.dm;
      if (st.editId === "default") return;
      PartyDeckUI.readDraft(st, "bald-q");
      if (st.cardDeleteConfirm !== index) { st.cardDeleteConfirm = index; window.App.repaint(); return; }
      st.draft.splice(index, 1);
      st.cardDeleteConfirm = null;
      st.bulkText = PartyDecks.formatDeckBulk(st.draft);
      window.App.repaint();
    },

    qingquSetupHtml() {
      const s = this.q();
      const rows = Array.from({ length: s.count }, (_, i) => '<div class="bald-q-player">'
        + '<i style="background:' + COLORS[i] + '"></i>'
        + '<input id="bald-q-name-' + i + '" maxlength="12" value="' + KG.esc(s.names[i]) + '" aria-label="玩家 ' + (i + 1) + ' 名字" data-testid="bald-q-name-' + i + '" />'
        + '<span class="bald-q-gender" role="group" aria-label="性別">'
        + '<button type="button" class="bald-q-g ' + (s.genders[i] !== "F" ? "is-on" : "") + '" data-action="bald-q-gender" data-index="' + i + '" data-gender="M" data-testid="bald-q-gender-m-' + i + '">♂</button>'
        + '<button type="button" class="bald-q-g is-f ' + (s.genders[i] === "F" ? "is-on" : "") + '" data-action="bald-q-gender" data-index="' + i + '" data-gender="F" data-testid="bald-q-gender-f-' + i + '">♀</button>'
        + '</span></div>').join("");
      const check = (key, label) => '<label class="bald-check"><input type="checkbox" id="bald-q-' + key + '" data-testid="bald-q-' + key + '" ' + (s[key] ? "checked" : "") + ' /><span>' + label + '</span></label>';
      const versions = this.versionsHtml();
      return '<div class="bald-setup" data-testid="bald-q-setup">'
        + this.diceSetupHtml()
        + '<p class="fine">每人輪流搖骰碗。搖到光頭喝一杯 🍺；點數最小（光頭不算）的人抽處罰卡片，再搖對象骰。同分的人都要抽，一次一位。對方說停就停，可以略過或罰喝一杯。</p>'
        + '<label class="field"><span class="field-label">人數</span><select id="bald-q-count" data-testid="bald-q-count">' + Array.from({ length: 9 }, (_, i) => '<option value="' + (i + 2) + '" ' + (s.count === i + 2 ? "selected" : "") + '>' + (i + 2) + ' 人</option>').join("") + '</select></label>'
        + '<div class="bald-q-players">' + rows + '</div>'
        + '<div class="bald-q-rules" data-testid="bald-q-target-rules"><b>對象骰</b><small>預設單人：隨機一位其他玩家</small>'
        + '<div class="bald-q-checks">' + check("allowMM", "允許 男男") + check("allowMF", "允許 男女") + check("allowFF", "允許 女女") + check("multi", "多人（兩位／三位／所有人）") + '</div></div>'
        + versions
        + this.deckSettingsLine()
        + '<button type="button" class="btn btn-primary" data-action="bald-q-start" data-testid="bald-q-start">開始情趣模式</button>'
        + '<p class="fine">僅限 18 歲以上。對方說停就停。</p>'
        + '</div>';
    },


    versionCards(versionId) {
      const s = this.q();
      if (versionId === "custom") return BaldRules.drawableCards(this.activeCards());
      if (String(versionId).startsWith("fly:")) return builtinFlyCards(versionId.slice(4));
      const v = (s.versions || []).find((x) => x.id === versionId);
      if (!v) return BaldRules.drawableCards(this.activeCards());
      const deck = v.deckId ? PartyDecks.findDeck(this.dstore(), v.deckId) : null;
      if (deck) {
        if (deck.cards.length) return BaldRules.drawableCards(deck.cards);
        return BaldRules.drawableCards(this.activeCards());
      }
      if (v.cards && v.cards.length) return BaldRules.drawableCards(v.cards);
      if (String(v.base).startsWith("fly:")) return builtinFlyCards(v.base.slice(4));
      return BaldRules.drawableCards(this.activeCards());
    },
    deckSettingsLine() {
      const id = this.q().activeVersion || "custom";
      const v = this.versionInfo(id);
      const deck = PartyDecks.findDeck(this.dstore(), this.versionDeckId(id));
      const selector = id === "custom"
        ? '<label class="field"><span class="field-label">「自訂」版本使用的卡組</span>' + PartyDeckUI.selectHtml(this.dstore(), "balddice", "bald-q") + '</label>'
        : "";
      return selector + '<button type="button" class="btn btn-ghost" data-action="bald-q-deck" data-testid="bald-q-deck">處罰卡片設定（' + KG.esc(v ? v.name : "") + '・卡組「' + KG.esc(deck ? deck.name : "") + '」・' + (deck ? deck.cards.length : 0) + ' 張）</button>';
    },
    diceSetupHtml() {
      const s = this.q();
      const active = s.activeVersion || "custom";
      const list = BaldRules.baldVersionList(s);
      const on = BaldRules.baldDiceOn(s, active);
      return '<div class="bald-dice-setup" data-testid="bald-dice-setup">'
        + '<label class="field bald-dice-version"><span class="field-label">目前版本</span><select id="bald-q-version-select" data-testid="bald-q-version-select">'
        + list.map((v) => '<option value="' + KG.esc(v.id) + '"' + (v.id === active ? " selected" : "") + '>' + KG.esc(v.name) + '</option>').join("")
        + '</select></label>'
        + '<label class="bald-dice-switch"><span class="bald-dice-switch-text"><b>四骰（天意／機率）</b><small data-testid="bald-dice-switch-hint">' + (on ? "受罰時可選天意或機率" : "已關閉，受罰時直接抽處罰卡") + '</small></span>'
        + '<span class="bald-dice-state" data-testid="bald-dice-state">' + (on ? "開" : "關") + '</span>'
        + '<input type="checkbox" role="switch" class="bald-dice-input" data-bald-dice="' + KG.esc(active) + '" aria-label="四骰（天意／機率）" data-testid="bald-dice-switch" ' + (on ? "checked" : "") + ' /><span class="bald-switch-track" aria-hidden="true"></span></label>'
        + '</div>';
    },
    versionsHtml() {
      const s = this.q();
      this.ensureVersionDecks();
      const store = this.dstore();
      const list = BaldRules.baldVersionList(this.qsetup || s);
      const active = (this.qsetup || s).activeVersion || "custom";
      const rows = list.map((v) => {
        const on = v.id === active;
        const dice = BaldRules.baldDiceOn(this.qsetup, v.id);
        const tid = v.id.replace(":", "-");
        const deck = PartyDecks.findDeck(store, this.versionDeckId(v.id));
        const editable = Boolean(deck && !deck.builtin && (!v.builtin || v.id === "custom"));
        const lock = v.builtin ? '<span class="bald-ver-lock">🔒 原始</span>' : '';
        const cardsBtn = '<button type="button" class="fly-version-mini" data-action="bald-ver-cards" data-id="' + v.id + '" data-testid="bald-ver-cards-' + tid + '">' + (editable ? "編輯卡片" : "查看卡片") + '</button>';
        let actions = cardsBtn;
        let confirm = "";
        if (!v.builtin) {
          actions = '<input class="bald-ver-name" id="bald-ver-name-' + v.id + '" maxlength="12" value="' + KG.esc(v.name) + '" aria-label="版本名稱" data-testid="bald-ver-name-' + v.id + '" />' + cardsBtn
            + '<button type="button" class="fly-version-mini" data-action="bald-ver-delete" data-id="' + v.id + '" data-testid="bald-ver-delete-' + v.id + '">刪除</button>';
          if (this.versionDeleteConfirm === v.id) {
            confirm = '<div class="bald-ver-confirm" data-testid="bald-ver-delete-confirm"><p>確定刪除「' + KG.esc(v.name) + '」？對應的卡組「' + KG.esc(deck ? deck.name : v.name) + '」要一起刪除嗎？</p>'
              + '<div class="btn-row"><button type="button" class="btn btn-primary" data-action="bald-ver-delete-keep" data-id="' + v.id + '" data-testid="bald-ver-delete-yes">刪除版本，保留卡組</button>'
              + '<button type="button" class="btn btn-ghost" data-action="bald-ver-delete-both" data-id="' + v.id + '" data-testid="bald-ver-delete-both">版本和卡組都刪除</button>'
              + '<button type="button" class="btn btn-ghost" data-action="bald-ver-delete-cancel" data-id="' + v.id + '">取消</button></div></div>';
          }
        }
        return '<div class="bald-ver-row ' + (on ? "is-on" : "") + '" data-testid="bald-ver-' + tid + '">'
          + '<button type="button" class="bald-ver-use" data-action="bald-ver-use" data-id="' + v.id + '" data-testid="bald-ver-use-' + tid + '">' + (on ? "● " : "○ ") + KG.esc(v.name) + '</button>'
          + lock + actions
          + '<label class="bald-ver-dice"><input type="checkbox" data-bald-dice="' + v.id + '" data-testid="bald-ver-dice-' + tid + '" ' + (dice ? "checked" : "") + ' /><span>四骰</span></label>'
          + confirm + '</div>';
      }).join("");
      const bases = list.filter((v) => v.builtin).map((v) => '<option value="' + v.id + '"' + (v.id === active ? " selected" : "") + '>' + KG.esc(v.name) + '</option>').join("");
      const add = this.versionAddOpen
        ? '<div class="bald-ver-add" data-testid="bald-ver-add-panel"><label class="field-label" for="bald-ver-base">以哪個版本為底</label><select id="bald-ver-base" data-testid="bald-ver-base"><option value="blank">空白</option>' + bases + '</select><button type="button" class="btn btn-primary" data-action="bald-ver-add-yes" data-testid="bald-ver-add-yes">新增</button></div>'
        : '<button type="button" class="btn btn-ghost" data-action="bald-ver-add" data-testid="bald-ver-add">＋新增版本</button>';
      return '<div class="bald-versions" data-testid="bald-versions"><b>版本</b><small class="fine">🔒 原始版本不能改名或刪除。四骰開啟時，受罰的人先選天意（抽卡）或機率（四骰）。時數依輪數分段：第 1–3 輪第 1 段、4–6 輪第 2 段、第 7 輪起第 3 段。</small>'
        + rows + add
        + '<button type="button" class="btn btn-ghost" data-action="bald-dur-edit" data-testid="bald-dur-edit">編輯「' + KG.esc((list.find((v) => v.id === active) || {}).name || "") + '」的時數骰</button>'
        + (this.durEditOpen ? this.durationEditorHtml(active) : "")
        + '</div>';
    },
    durationEditorHtml(versionId) {
      const pools = flyPoolsFor(versionId);
      return '<div class="bald-dur-editor" data-testid="bald-dur-editor">' + pools.map((t, i) => '<label class="field"><span class="field-label">第 ' + (i + 1) + ' 段時數（一行一個）</span><textarea id="bald-dur-' + i + '" rows="3" data-testid="bald-dur-' + i + '">' + KG.esc(t.durations.join("\n")) + '</textarea></label>').join("")
        + '<button type="button" class="btn btn-primary" data-action="bald-dur-save" data-testid="bald-dur-save">儲存時數</button></div>';
    },
    qScoresHtml(g) {
      return '<div class="bald-scores" data-testid="bald-q-scores">' + g.players.map((p, i) => {
        const r = g.rolls[i];
        const on = g.phase === "roll" && g.turn === i;
        const label = r ? (r.total === 0 ? "光頭" : r.total + " 點") : "—";
        return '<span class="bald-score ' + (on ? "is-on" : "") + ' ' + (r && r.total === 0 ? "is-bald" : "") + '" data-testid="bald-q-score-' + i + '"><i style="background:' + COLORS[i] + '"></i>' + KG.esc(p.name) + '<em>' + genderMark(p.gender) + '</em><b>' + label + '</b></span>';
      }).join("") + '</div>';
    },

    qResultHtml(g) {
      const res = g.result;
      const name = (i) => KG.esc(g.players[i].name);
      let html = '<div class="bald-q-summary" data-testid="bald-q-summary"><b>第 ' + g.round + ' 輪結果</b>';
      html += '<div class="bald-q-lines">' + g.players.map((p, i) => '<span>' + KG.esc(p.name) + '：' + (g.rolls[i].total === 0 ? "光頭" : g.rolls[i].total + " 點") + '</span>').join("") + '</div>';
      if (res.bald.length) html += '<p class="bald-q-bald" data-testid="bald-q-bald">光頭喝一杯 🍺：' + res.bald.map(name).join("、") + '</p>';
      if (res.allBald) html += '<p data-testid="bald-q-allbald">全部都是光頭，這一輪沒有人抽處罰卡片。</p>';
      else html += '<p class="fine">最低 ' + res.lowest + ' 點：' + res.punished.map(name).join("、") + ' 抽處罰卡片</p>';
      html += '</div>';

      if (g.current) {
        const c = g.current;
        const p = g.players[c.playerIndex];
        html += '<div class="bald-q-card" data-testid="bald-q-punish"><div class="bald-q-card-head"><b>' + KG.esc(p.name) + ' ' + genderMark(p.gender) + ' 抽處罰卡片</b><small>第 ' + (g.queueAt + 1) + ' / ' + g.queue.length + ' 位・剩 ' + g.pile.length + ' 張</small></div>';
        const tier = BaldRules.baldDurationTier(g.round);
        html += '<small class="bald-q-tier" data-testid="bald-q-tier">時數：第 ' + (tier + 1) + ' 段（第 ' + g.round + ' 輪）</small>';
        const needsChoice = g.diceOn && c.punishMode !== "destiny" && c.punishMode !== "chance";
        if (needsChoice) {
          html += '<p class="choose-prompt" data-testid="bald-q-choose">請選擇處罰方式</p><div class="punish-choice" data-testid="bald-q-punish-switch">'
            + '<button type="button" class="punish-card" data-action="bald-q-mode" data-mode="destiny" data-testid="bald-q-destiny"><b>✨ 天意</b><small>抽處罰卡＋對象骰＋時數骰</small></button>'
            + '<button type="button" class="punish-card" data-action="bald-q-mode" data-mode="chance" data-testid="bald-q-chance"><b>🎲 機率</b><small>動作＋對象＋部位＋時數 四骰</small></button></div>';
        } else if (c.punishMode === "chance") {
          html += '<p class="punish-locked" data-testid="bald-q-locked">🎲 機率</p>';
          if (!c.sentence) {
            html += '<button type="button" class="btn btn-primary" data-action="bald-q-chance-roll" data-testid="bald-q-chance-roll">🎲 擲四骰</button>';
          } else {
            const pool = this.tierPool(g);
            const spin = Boolean(this.chanceRolling);
            html += '<div class="bald-q-dice-row bald-q-four" data-testid="bald-q-four">'
              + this.textDie("動作骰", c.action, pool.actions, spin, 0, "bald-q-die-action")
              + this.textDie("對象骰", c.target ? c.target.label : "", this.targetOptions(g), spin, 70, "bald-q-die-target")
              + this.textDie("部位骰", c.part, pool.parts, spin, 30, "bald-q-die-part")
              + this.textDie("時數骰", c.duration, pool.durations, spin, 110, "bald-q-die-duration")
              + '</div>';
            if (!spin) html += '<p class="bald-q-card-text" data-testid="bald-q-chance-result">' + KG.esc(c.sentence) + '</p>';
            html += '<p class="partner-alt-note" data-testid="partner-alt-note">⚠️ 若無法配合內容，可改與伴侶執行</p>';
            html += '<div class="btn-row"><button type="button" class="btn btn-primary" data-action="bald-q-done" data-testid="bald-q-done">完成</button>'
              + '<button type="button" class="btn btn-ghost" data-action="bald-q-skip" data-testid="bald-q-skip">略過／罰喝一杯</button></div>';
          }
        } else {
          if (g.diceOn) html += '<p class="punish-locked" data-testid="bald-q-locked">✨ 天意</p>';
          if (!c.card) {
            html += '<button type="button" class="btn btn-primary" data-action="bald-q-draw" data-testid="bald-q-draw">抽處罰卡片</button>';
          } else {
            html += '<p class="bald-q-card-text" data-testid="bald-q-card">' + KG.esc(c.card) + '</p>';
            if (g.reshuffled) html += '<small class="fine">牌抽完了，已重新洗牌。</small>';
            if (!c.target || !c.duration) {
              html += '<div class="bald-q-dice-row" data-testid="bald-q-dice-row">'
                + this.textDie("對象骰", c.target ? c.target.label : "", this.targetOptions(g), this.targetRolling, 0, "bald-q-target-die")
                + this.textDie("時數骰", c.duration || "", this.tierPool(g).durations, this.targetRolling, 80, "bald-q-duration-die")
                + '</div>';
              if (c.target) html += '<p class="bald-q-target" data-testid="bald-q-target-result">對象：' + KG.esc(c.target.label) + '</p>';
              html += '<button type="button" class="btn btn-primary" data-action="bald-q-target" data-testid="bald-q-target" ' + (this.targetRolling ? "disabled" : "") + '>' + (this.targetRolling ? "骰子滾動中…" : "搖對象骰＋時數骰") + '</button>';
            } else {
              html += '<div class="bald-q-dice-row" data-testid="bald-q-dice-row">'
                + this.textDie("對象骰", c.target ? c.target.label : "", this.targetOptions(g), false, 0, "bald-q-target-die")
                + this.textDie("時數骰", c.duration || "", this.tierPool(g).durations, false, 0, "bald-q-duration-die")
                + '</div>';
              html += '<p class="bald-q-target ' + (c.target.empty ? "is-empty" : "") + '" data-testid="bald-q-target-result">對象：' + KG.esc(c.target.label) + '</p>';
              html += '<p class="bald-q-duration" data-testid="bald-q-duration">時數：' + KG.esc(c.duration) + '</p>';
              html += '<p class="partner-alt-note" data-testid="partner-alt-note">⚠️ 若無法配合內容，可改與伴侶執行</p>';
              html += '<div class="btn-row"><button type="button" class="btn btn-primary" data-action="bald-q-done" data-testid="bald-q-done">完成</button>'
                + '<button type="button" class="btn btn-ghost" data-action="bald-q-skip" data-testid="bald-q-skip">略過／罰喝一杯</button></div>';
            }
          }
        }
        html += '</div>';
      }

      if (g.punishLog.length) {
        html += '<ul class="bald-q-log" data-testid="bald-q-log">' + g.punishLog.map((e) => '<li>' + KG.esc(e.name) + '：' + KG.esc(e.card || "") + '（對象：' + KG.esc(e.target) + '）' + (e.outcome === "skip" ? "・略過／罰喝一杯" : "・完成") + '</li>').join("") + '</ul>';
      }
      if (g.phase === "roundDone") html += '<button type="button" class="btn btn-primary bald-roll-btn" data-action="bald-q-next" data-testid="bald-q-next">下一輪</button>';
      return html;
    },

    qHistoryHtml(g) {
      if (!g.history.length) return "";
      return '<details class="bald-q-history" data-testid="bald-q-history"><summary>輪次紀錄（' + g.history.length + '）</summary>' + g.history.map((h) => '<p>第 ' + h.round + ' 輪：' + h.scores.map((s) => KG.esc(s.name) + " " + (s.total === 0 ? "光頭" : s.total)).join("、") + (h.bald.length ? "｜光頭喝一杯：" + h.bald.map(KG.esc).join("、") : "") + (h.punished.length ? "｜" + h.punished.map((e) => KG.esc(e.name) + "→" + KG.esc(e.target)).join("、") : "") + '</p>').join("") + '</details>';
    },

    qingquPlayHtml() {
      const g = this.qgame;
      const top = '<div class="bald-top"><button type="button" class="text-btn" data-action="bald-lobby">返回</button>' + this.tabsHtml() + '<button type="button" class="text-btn" data-action="bald-rules">規則</button></div>';
      let body = "";
      if (g.phase === "roll") {
        const p = g.players[g.turn];
        const last = g.rolled && !this.rolling ? "" : "";
        body = '<div class="bald-pool bald-q-turn" data-testid="bald-q-turn"><small>第 ' + g.round + ' 輪・處罰卡片剩 ' + g.pile.length + ' 張</small><b>' + KG.esc(p.name) + '</b><span>' + (this.rolling ? "骰子滾動中…" : "輪到你搖骰碗") + '</span></div>'
          + this.qScoresHtml(g)
          + this.bowlHtml(g.dice)
          + '<button type="button" class="btn btn-primary bald-roll-btn" data-action="bald-roll" data-testid="bald-roll" ' + (this.rolling ? "disabled" : "") + '>擲骰</button>';
      } else {
        body = this.qResultHtml(g);
      }
      return '<section class="screen bald-play" data-testid="bald-q-play">' + top + body + this.qHistoryHtml(g)
        + '<button type="button" class="text-btn" data-action="bald-q-deck" data-testid="bald-q-deck-play">處罰卡片設定</button>'
        + this.rulesHtml() + '</section>';
    },

    deckHtml() {
      if (!this.dm) this.dm = PartyDeckUI.openState(this.dstore(), "balddice");
      const store = this.dstore();
      const deck = PartyDecks.findDeck(store, this.dm.editId) || store.decks[0];
      const linked = this.linkedVersion(deck.id);
      const opening = this.dm.versionId ? this.versionInfo(this.dm.versionId) : null;
      let label;
      if (deck.builtin) {
        const users = BaldRules.baldVersionList(this.q()).filter((v) => v.builtin && this.versionDeckId(v.id) === deck.id).map((v) => v.name);
        label = (users.length ? "版本「" + users.join("、") + "」・" : "") + "卡組「" + deck.name + "」";
      } else if (linked) {
        label = "版本「" + linked.name + "」・卡組「" + deck.name + "」";
      } else {
        const custom = this.versionDeckId("custom") === deck.id;
        label = (custom ? "版本「自訂」・" : "") + "卡組「" + deck.name + "」";
      }
      const context = '<p class="bald-deck-context" data-testid="bald-deck-context"><b>' + (deck.builtin ? "目前查看：" : "目前編輯：") + KG.esc(label) + '</b>'
        + (deck.builtin ? '<br><small>🔒 原始卡組，只能查看。</small>' : '')
        + (opening && this.versionDeckId(opening.id) !== deck.id ? '<br><small>從版本「' + KG.esc(opening.name) + '」開啟，你已切換到其他卡組。</small>' : '')
        + '</p>';
      return '<section class="screen bald-screen bald-q-deck" data-testid="bald-q-deck-editor">'
        + '<div class="bald-top"><button type="button" class="text-btn" data-action="bald-q-deck-close" data-testid="bald-q-deck-close">返回</button><b>處罰卡片設定</b><span></span></div>'
        + context
        + PartyDeckUI.managerHtml(store, this.dm, { game: "balddice", prefix: "bald-q", editorFirst: true })
        + '</section>';
    },
  });

  window.Bald = Bald;
})();
