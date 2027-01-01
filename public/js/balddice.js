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
    let board;
    let specials;
    try {
      board = window.FlyStore ? FlyStore.boardFor(modeId) : FlyRules.defaultBoard(modeId);
      specials = window.FlyStore ? FlyStore.loadSpecialsFor(modeId) : FlyRules.defaultSpecials(modeId);
    } catch {
      board = FlyRules.defaultBoard(modeId);
      specials = FlyRules.defaultSpecials(modeId);
    }
    const cards = [];
    const add = (text) => {
      if (text && !BaldRules.isMoveCardText(text)) cards.push(text);
    };
    board.forEach((cell, i) => {
      if (FlyRules.cellEffect(modeId, i, cell).kind === "task") add(cell.text);
      (specials || []).forEach((sp) => {
        if (sp.after === i + 1) add(sp.text);
      });
    });
    (specials || []).forEach((sp) => {
      if (!(sp.after >= 1 && sp.after <= board.length)) add(sp.text);
    });
    return cards;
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
      if (this.mode === "qingqu") this.leaveQingqu();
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
      window.OBStats?.play("balddice");
    },
    startFree() {
      this.mode = "free";
      this.screen = "play";
      this.freeStatsSent = false;
    },
    roll() {
      if (this.mode === "qingqu") return this.qingquRoll();
      if (this.rolling) return;
      if (this.mode === "pool" && (!this.game || this.game.status !== "play")) return;
      const dice = BaldRules.rollAll();
      if (this.mode !== "pool" && !this.freeStatsSent) { this.freeStatsSent = true; window.OBStats?.play("balddice"); }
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
    gatedTab(mode, html) {
      return window.Visibility ? Visibility.item("bald:mode:" + mode, html) : html;
    },
    tabsHtml() {
      return `<div class="bald-tabs" data-testid="bald-tabs">
        ${this.gatedTab('pool', `<button type="button" class="bald-tab ${this.mode === "pool" ? "is-on" : ""}" data-action="bald-mode" data-mode="pool" data-testid="bald-tab-pool">經典彩池積分</button>`)}
        ${this.gatedTab('free', `<button type="button" class="bald-tab ${this.mode === "free" ? "is-on" : ""}" data-action="bald-mode" data-mode="free" data-testid="bald-tab-free">自由搖骰碗</button>`)}
        ${this.gatedTab('qingqu', `<button type="button" class="bald-tab ${this.mode === "qingqu" ? "is-on" : ""}" data-action="bald-mode" data-mode="qingqu" data-testid="bald-tab-qingqu">情趣模式</button>`)}
      </div>`;
    },
    // Mode selection on the lobby: 情趣模式 is the large hero card on top.
    modePickerHtml() {
      const on = (m) => (this.mode === m ? " is-on" : "");
      return '<div class="bald-mode-picker" data-testid="bald-tabs">'
        + this.gatedTab('qingqu', '<button type="button" class="bald-mode-hero' + on("qingqu") + '" data-action="bald-mode" data-mode="qingqu" data-testid="bald-tab-qingqu" aria-pressed="' + (this.mode === "qingqu") + '">' + '<span class="bald-mode-hero-icon" aria-hidden="true">🎲</span><span class="bald-mode-hero-text"><b>情趣模式</b><small>輪流搖骰，抽處罰卡片，多種版本可選</small></span><span class="bald-mode-hero-go" aria-hidden="true">›</span></button>')
        + '<div class="bald-mode-minor">'
        + this.gatedTab('pool', '<button type="button" class="bald-mode-small' + on("pool") + '" data-action="bald-mode" data-mode="pool" data-testid="bald-tab-pool" aria-pressed="' + (this.mode === "pool") + '"><b>經典彩池積分</b><small>出資進彩池，比點數</small></button>')
        + this.gatedTab('free', '<button type="button" class="bald-mode-small' + on("free") + '" data-action="bald-mode" data-mode="free" data-testid="bald-tab-free" aria-pressed="' + (this.mode === "free") + '"><b>自由搖骰碗</b><small>單純搖骰看點數</small></button>')
        + '</div></div>';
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
        ${this.modePickerHtml()}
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
      if (window.Visibility) {
        if (Visibility.blocked("bald:mode:" + this.mode)) {
          const available = ["pool", "free", "qingqu"].find((m) => !Visibility.blocked("bald:mode:" + m));
          if (!available) return Visibility.preparing();
          this.mode = available;
          this.screen = "lobby";
        }
        if (this.mode === "qingqu" && (this.screen === "qwizard" || this.screen === "play")) {
          const id = this.qVersionId();
          if (Visibility.blocked("bald:ver:" + id)) {
            this.screen = "lobby";
            this.qgame = null;
          }
        }
      }
      if (this.screen === "qwizard" && this.mode === "qingqu") return this.qWizardHtml();
      if (this.screen === "play" && this.mode === "qingqu" && this.qgame) return this.qingquPlayHtml();
      if (this.screen === "play") return this.mode === "pool" ? this.poolPlayHtml() : this.freePlayHtml();
      return this.lobbyHtml();
    },
    switchMode(mode) {
      if (this.screen === "lobby" && this.mode === "pool") this.readSetupForm();
      if (this.screen === "lobby" && this.mode === "qingqu") this.readQingquForm();
      if (window.Visibility && Visibility.blocked("bald:mode:" + mode)) { Visibility.toast(); return; }
      this.mode = mode === "free" || mode === "qingqu" ? mode : "pool";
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
        if (window.KG) KG.toast("處罰卡片儲存失敗，請稍後再試");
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
    createVersion(base) {
      this.q();
      this.readQingquForm();
      if ((this.qsetup.versions || []).length >= 30) { KG.toast("最多 30 個自訂版本"); return; }
      const store = this.dstore();
      if (store.decks.filter((d) => !d.builtin).length >= 50) { KG.toast("已達處罰卡片儲存上限"); return; }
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
      if (id === "custom") {
        if (window.OfficialContent) OfficialContent.renamePersonal("balddice", "custom", name);
        return;
      }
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

    dstore() {
      this.deckStore = PartyDeckStore.load(BaldRules.DEFAULT_QINGQU_CARDS);
      return this.deckStore;
    },
    saveDstore() { PartyDeckStore.save(this.deckStore); },
    activeCards() { return PartyDecks.activeDeckCards(this.dstore(), "balddice"); },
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



    versionCards(versionId) {
      if (versionId === "custom") {
        const mineCustom = window.MyDeck && MyDeck.baldCards && MyDeck.baldCards(versionId);
        if (mineCustom && mineCustom.length) return BaldRules.drawableCards(mineCustom);
        const officialCustom = this.officialBuiltinCards("custom");
        if (officialCustom) {
          const store = this.dstore();
          const active = PartyDecks.findDeck(store, PartyDecks.activeDeckId(store, "balddice"));
          if (!active || active.builtin || !active.cards.length) return officialCustom;
        }
      }
      if (versionId === "obhot" && window.OBHotUI) return OBHotUI.tiers("balddice").flat();
      const mine = window.MyDeck && MyDeck.baldCards && MyDeck.baldCards(versionId);
      if (mine && mine.length) return BaldRules.drawableCards(mine);
      if (BaldRules.isBaldBuiltinVersion(versionId)) {
        let override = null;
        try { override = BaldRules.baldBuiltinOverride(localStorage, versionId); } catch { /* use default */ }
        if (override) return override.length ? BaldRules.drawableCards(override) : BaldRules.drawableCards(this.defaultBuiltinCards(versionId));
        const official = this.officialBuiltinCards(versionId);
        if (official) return official;
        return this.defaultBuiltinCards(versionId);
      }
      const s = this.q();
      return this.customVersionCards(versionId, s);
    },
    officialBuiltinCards(versionId) {
      const item = window.OfficialContent && OfficialContent.bald(versionId);
      if (!item || !Array.isArray(item.cards) || !item.cards.length) return null;
      return BaldRules.drawableCards(item.cards);
    },
    defaultBuiltinCards(versionId) {
      if (versionId === "obhot" && window.OBHotCore) return OBHotCore.OBHOT_ITEMS.slice();
      if (versionId === "custom") return BaldRules.drawableCards(this.activeCards());
      if (String(versionId).startsWith("fly:")) return builtinFlyCards(versionId.slice(4));
      return BaldRules.drawableCards(this.activeCards());
    },
    customVersionCards(versionId, s) {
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
      const top = this.qTopbar();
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
      return '<section class="screen bald-play" data-testid="bald-q-play">' + top + body + this.qHistoryHtml(g) + this.qModalsHtml() + '</section>';
    },

  });

  Object.assign(Bald, {
    qWizard: 0,
    qModal: null,
    qMenuOpen: false,
    qRestartConfirm: false,

    qVersionId() {
      if (this.screen === "play" && this.qgame) return this.qgame.versionId || "custom";
      return this.q().activeVersion || "custom";
    },
    qEditable(id) {
      const v = this.versionInfo(id);
      if (v && v.builtin) return true;
      if (!v) return false;
      const d = v.deckId && PartyDecks.findDeck(this.dstore(), v.deckId);
      return Boolean(d && !d.builtin);
    },
    readQingquForm() {
      const d = this.qPlayerDraft;
      if (!d) return;
      d.players.forEach((p, i) => {
        const input = document.getElementById("bald-q-name-" + i);
        if (input) p.nickname = input.value;
      });
      if (document.getElementById("bald-q-rule-forbidMM")) {
        d.forbidMM = document.getElementById("bald-q-rule-forbidMM").checked;
        d.forbidMF = document.getElementById("bald-q-rule-forbidMF").checked;
        d.forbidFF = document.getElementById("bald-q-rule-forbidFF").checked;
        d.multi = document.getElementById("bald-q-rule-multi").checked;
      }
    },
    initQPlayers() {
      const s = this.q();
      this.qPlayerDraft = {
        players: Array.from({ length: s.count }, (_, i) => ({ id: "q" + i, nickname: s.names[i], gender: s.genders[i] || "M", color: i })),
        forbidMM: !s.allowMM, forbidMF: !s.allowMF, forbidFF: !s.allowFF, multi: Boolean(s.multi),
      };
    },
    saveQPlayers() {
      if (!this.qPlayerDraft) return true;
      this.readQingquForm();
      const d = this.qPlayerDraft;
      const s = this.q();
      const names = d.players.map((p, i) => {
        const clean = String(p.nickname || "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim();
        return clean ? [...clean].slice(0, 12).join("") : "玩家" + (i + 1);
      });
      const genders = d.players.map((p) => p.gender === "F" ? "F" : "M");
      const count = d.players.length;
      while (names.length < 10) { names.push(s.names[names.length] || "玩家" + (names.length + 1)); }
      while (genders.length < 10) { genders.push(s.genders[genders.length] || (genders.length % 2 ? "F" : "M")); }
      try {
        const next = BaldRules.normalizeQingqu({ ...s, count, names, genders, allowMM: !d.forbidMM, allowMF: !d.forbidMF, allowFF: !d.forbidFF, multi: d.multi });
        saveQingqu(next);
        this.qsetup = next;
      } catch { KG.toast("玩家設定儲存失敗"); return false; }
      if (this.screen === "play" && this.qgame) {
        const g = this.qgame;
        const fresh = BaldRules.createQingquGame(this.qsetup);
        const sameList = g.players.length === fresh.players.length && !d.changed;
        Object.assign(g.setup, { allowMM: this.qsetup.allowMM, allowMF: this.qsetup.allowMF, allowFF: this.qsetup.allowFF, multi: this.qsetup.multi });
        if (!this.qPlayersPending && sameList) {
          g.players.forEach((p, i) => { p.name = fresh.players[i].name; p.gender = fresh.players[i].gender; });
          g.setup.names = this.qsetup.names.slice();
          g.setup.genders = this.qsetup.genders.slice();
        } else if (g.phase === "roll" && g.rolls.every((r) => !r)) {
          this.applyQLineup(g);
        } else {
          this.qPlayersPending = true;
          KG.toast("玩家名單會在下一輪套用");
        }
      }
      this.initQPlayers();
      return true;
    },
    applyQLineup(g) {
      const fresh = BaldRules.createQingquGame(this.qsetup);
      g.players = fresh.players;
      g.setup.names = this.qsetup.names.slice();
      g.setup.genders = this.qsetup.genders.slice();
      g.setup.count = this.qsetup.count;
      g.rolls = Array.from({ length: g.players.length }, () => null);
      g.turn = 0;
      this.qPlayersPending = false;
    },
    qFlyContext(extra) {
      return Object.assign(Object.create(Fly), { mode: "solo" }, extra);
    },
    qPlayersHtml() {
      if (!this.qPlayerDraft) this.initQPlayers();
      const d = this.qPlayerDraft;
      const game = {
        kind: "spiral", mode: "ktv", players: d.players,
        pairingRules: { forbidMM: d.forbidMM, forbidMF: d.forbidMF, forbidFF: d.forbidFF, multi: d.multi },
      };
      return this.qRemap(this.qFlyContext({ namesOpen: true }).namesHtml(game))
        .replace("名字與性別各自獨立設定，改完立刻套用。多人與特殊可自行增減，2–10 人。", "名字與性別各自獨立設定，可自行增減，2–10 人。對方說停就停。");
    },
    qRemap(html) {
      return html.replace(/\b(id|for|data-testid)="fly-/g, '$1="bald-q-')
        .replace(/data-action="fly-([^"]+)"/g, 'data-action="bq-$1"');
    },
    initQHot() {
      const id = this.qVersionId();
      const base = this.screen === "play" && this.qgame && this.qgame.pools ? this.qgame.pools : flyPoolsFor(id);
      this.qHotDraft = FlyRules.normalizeHotPools(base);
      this.qHotTab = 0;
      this.qHotReset = false;
    },
    syncQHot() {
      if (!this.qHotDraft) return;
      const a = document.getElementById("bald-q-hot-actions");
      const p = document.getElementById("bald-q-hot-parts");
      const d = document.getElementById("bald-q-hot-durations");
      if (!a || !p || !d) return;
      this.qHotDraft[this.qHotTab || 0] = {
        actions: FlyRules.parseHotItems(a.value),
        parts: FlyRules.parseHotItems(p.value),
        durations: FlyRules.parseHotItems(d.value),
      };
    },
    saveQHot() {
      const id = this.qVersionId();
      if (!this.qHotDraft || !BaldRules.baldDiceOn(this.q(), id)) return true;
      this.syncQHot();
      try {
        const pools = FlyRules.normalizeHotPools(this.qHotDraft);
        const previous = flyPoolsFor(id);
        if (JSON.stringify(previous) !== JSON.stringify(pools)) saveFlyPoolsFor(id, pools);
        this.qHotDraft = pools;
        if (this.screen === "play" && this.qgame) this.qgame.pools = pools;
        return true;
      } catch { KG.toast("四骰設定儲存失敗"); return false; }
    },
    qDiceHtml() {
      const id = this.qVersionId();
      const on = BaldRules.baldDiceOn(this.q(), id);
      if (on && !this.qHotDraft) this.initQHot();
      const game = { kind: "spiral", mode: "ktv", diceOn: on, hotPools: this.qHotDraft || flyPoolsFor(id) };
      const ctx = this.qFlyContext({
        hotEditorOpen: true, hotDraft: this.qHotDraft, hotTierTab: this.qHotTab || 0,
        hotResetConfirm: Boolean(this.qHotReset), hotSpecialDraft: null,
      });
      let sw = this.qRemap(ctx.diceSwitchHtml(game, this.screen === "qwizard" ? "wizard" : "play"));
      const ranges = ["第 1–3 輪", "第 4–6 輪", "第 7 輪起"];
      if (!on) {
        return this.screen === "qwizard"
          ? sw + '<div class="fly-wizard-note" data-testid="bald-q-wizard-skip"><h2>四骰設定</h2><p>四骰目前是關閉的，受罰時會直接抽處罰卡片。打開上方開關就能設定四骰。</p></div>'
          : '<div class="fly-modal" data-testid="bald-q-hot-editor-modal"><div class="modal-card"><h2>四骰設定</h2>' + sw
            + '<p class="fine">四骰目前是關閉的，受罰時會直接抽處罰卡片。打開上方開關就能設定四骰。</p>'
            + '<button type="button" class="btn btn-primary" data-action="bq-hot-save" data-testid="bald-q-hot-save">儲存</button>'
            + '<button type="button" class="btn btn-ghost" data-action="bq-hot-close">取消</button></div></div>';
      }
      let html = this.qRemap(ctx.hotEditorHtml(game));
      html = html.replace("50 格分成 3 段（1–17、18–33、34–50），每段可獨立自訂。點建議設定可加入清單。", "依輪數分成 3 段，每段可獨立自訂。點建議設定可加入清單。");
      FlyRules.HOT_TIERS.forEach((t, i) => {
        html = html.split(t.range).join(ranges[i]).split(t.range.replace(" 格", "")).join(ranges[i]);
      });
      if (this.screen === "qwizard") return sw + html;
      return html.replace('<p class="fine">依輪數', sw + '<p class="fine">依輪數');
    },
    initQCards() {
      const id = this.qVersionId();
      this.ensureVersionDecks();
      const editable = this.qEditable(id);
      let cards;
      const builtin = BaldRules.isBaldBuiltinVersion(id);
      if (builtin) {
        let override = null;
        try { override = BaldRules.baldBuiltinOverride(localStorage, id); } catch { /* use default */ }
        cards = override || this.officialBuiltinCards(id) || this.defaultBuiltinCards(id);
      } else if (editable) cards = PartyDecks.deckCards(this.dstore(), this.versionDeckId(id));
      else cards = this.versionCards(id);
      this.qCards = { versionId: id, builtin, editable, draft: cards.slice(), original: cards.slice(), bulkOpen: false, bulkText: "", bulkInitial: "", status: "", deleteConfirm: null, resetConfirm: false, resetPending: false };
    },
    syncQCards() {
      const c = this.qCards;
      if (!c || c.editable === false) return;
      c.draft = c.draft.map((text, i) => {
        const el = document.getElementById("bald-q-card-" + i);
        return el ? el.value : text;
      });
      const bulk = document.getElementById("bald-q-bulk");
      if (bulk && c.bulkOpen) c.bulkText = bulk.value;
    },
    applyQBulk() {
      const c = this.qCards;
      if (!c || !c.editable || !c.bulkOpen) return true;
      if (c.bulkText === c.bulkInitial) return true;
      try {
        c.draft = PartyDecks.parseDeckBulk(c.bulkText);
        c.bulkInitial = c.bulkText;
        c.status = "已套用 " + c.draft.length + " 張";
        return true;
      } catch {
        c.status = "請輸入 1 到 200 張卡片，一行一張。";
        KG.toast(c.status);
        return false;
      }
    },
    saveQCards() {
      const c = this.qCards;
      if (!c || !c.editable) return true;
      this.syncQCards();
      if (!this.applyQBulk()) return false;
      if (!this.qEditable(c.versionId)) return false;
      const cards = PartyDecks.cleanDeckCards(c.draft);
      try {
        if (c.builtin) {
          const changed = JSON.stringify(cards) !== JSON.stringify(c.original);
          if (c.resetPending || changed) {
            const restore = c.resetPending && JSON.stringify(cards) === JSON.stringify(PartyDecks.cleanDeckCards(this.officialBuiltinCards(c.versionId) || this.defaultBuiltinCards(c.versionId)));
            BaldRules.saveBaldBuiltinOverride(localStorage, c.versionId, restore ? null : cards);
            if (this.qgame && this.qgame.versionId === c.versionId) BaldRules.setQingquDeck(this.qgame, this.versionCards(c.versionId));
          }
        } else if (JSON.stringify(cards) !== JSON.stringify(c.original)) {
          const store = PartyDecks.setDeckCards(this.dstore(), this.versionDeckId(c.versionId), cards);
          PartyDeckStore.save(store);
          this.deckStore = store;
          const v = (this.q().versions || []).find((x) => x.id === c.versionId);
          if (v) { v.cards = cards.slice(); saveQingqu(this.qsetup); }
          if (this.qgame && this.qgame.versionId === c.versionId) BaldRules.setQingquDeck(this.qgame, this.versionCards(c.versionId));
        }
      } catch { KG.toast("處罰卡片儲存失敗，請稍後再試"); return false; }
      c.draft = cards.slice();
      c.original = cards.slice();
      c.bulkOpen = false;
      c.resetPending = false;
      c.resetConfirm = false;
      return true;
    },
    openVersionCards(id) {
      this.q();
      if (BaldRules.isBaldBuiltinVersion(id) || this.versionInfo(id)) {
        this.openQWizard(id, 3);
      }
    },
    qCardsHtml() {
      if (!this.qCards) this.initQCards();
      const c = this.qCards;
      const esc = (v) => KG.esc(v);
      const wizard = this.screen === "qwizard";
      let hasOverride = false;
      if (c.builtin) { try { hasOverride = BaldRules.baldBuiltinOverride(localStorage, c.versionId) !== null; } catch { /* use default */ } }
      const sourceHint = c.builtin && c.versionId !== "custom"
        ? '<p class="fine" data-testid="bald-q-source-hint">預設內容與飛行棋同版本相同。' + (hasOverride ? "此版本已儲存光頭骰子自己的修改，修改不會影響飛行棋。" : "尚未修改時，會自動跟著飛行棋的內容更新。") + '</p>'
        : "";
      const reset = c.builtin
        ? '<div class="bald-builtin-tools">' + (c.versionId === "custom" ? '<span class="fine" data-testid="bald-q-custom-note">我的自訂版本</span>' : '<span class="fine" data-testid="bald-q-builtin-lock">🔒 原始版本（名稱固定）</span>')
          + '<button type="button" class="fly-version-mini" data-action="bq-cards-reset" data-testid="bald-q-cards-reset">還原預設</button></div>'
          + (c.resetConfirm ? '<div class="hot-reset-confirm" data-testid="bald-q-cards-reset-confirm"><p>確定要把「' + esc((this.versionInfo(c.versionId) || {}).name || "") + '」的處罰卡片還原成預設嗎？</p>'
            + '<div class="hot-reset-confirm-btns"><button type="button" class="btn hot-reset-yes" data-action="bq-cards-reset-yes" data-testid="bald-q-cards-reset-yes">確定還原</button>'
            + '<button type="button" class="btn btn-ghost" data-action="bq-cards-reset-no" data-testid="bald-q-cards-reset-no">取消</button></div></div>' : "")
        : "";
      const rows = c.draft.map((text, i) => '<div class="fly-cell-row" data-bald-card-row="' + i + '">'
        + '<div class="fly-cell-head"><label for="bald-q-card-' + i + '">第 ' + (i + 1) + ' 張</label>'
        + (c.editable ? '<button type="button" class="fly-version-mini' + (c.deleteConfirm === i ? " is-danger" : "") + '" data-action="bq-card-delete" data-index="' + i + '" data-testid="bald-q-card-delete-' + i + '">' + (c.deleteConfirm === i ? "確定刪除？" : "刪除") + '</button>' : "")
        + '</div><textarea id="bald-q-card-' + i + '" rows="2" maxlength="80" data-testid="bald-q-card-' + i + '" placeholder="輸入這張的處罰"' + (c.editable ? "" : " readonly") + '>' + esc(text) + '</textarea></div>').join("");
      return '<div class="fly-modal" data-testid="bald-q-deck-editor"><div class="modal-card fly-cells-card" data-bald-cards="1">'
        + '<h2>處罰卡片設定</h2>'
        + reset
        + sourceHint
        + (c.editable
          ? '<p class="fine">每一張都可以直接改。共 ' + c.draft.length + ' 張。</p>'
            + '<button type="button" class="btn btn-ghost fly-cells-bulk-open" data-action="bq-cards-bulk" data-testid="bald-q-cards-bulk">' + (c.bulkOpen ? "返回逐張編輯" : "批次貼上／批次修改") + '</button>'
            + '<p class="fly-cells-status" id="bald-q-cards-status" data-testid="bald-q-cards-status" aria-live="polite"' + (c.status ? "" : " hidden") + '>' + esc(c.status) + '</p>'
            + '<div class="fly-cells-bulk-panel" id="bald-q-bulk-panel"' + (c.bulkOpen ? "" : " hidden") + '>'
            + '<p class="fine">一行一張，最多 200 張。可保留 1. 這樣的編號，也可以直接貼上文字。' + (wizard ? "按「開始遊戲」就會儲存修改。" : "按下方「儲存」就會儲存修改。") + '</p>'
            + '<textarea id="bald-q-bulk" data-testid="bald-q-bulk" rows="12" aria-label="批次修改處罰卡片">' + esc(c.bulkText) + '</textarea></div>'
          : '<p class="fine">共 ' + c.draft.length + ' 張。</p>')
        + '<div class="fly-cell-list"' + (c.bulkOpen ? " hidden" : "") + '>' + rows
        + (c.editable ? '<button type="button" class="btn btn-ghost fly-add-btn" data-action="bq-card-add" data-testid="bald-q-card-add">＋新增卡片</button>' : "")
        + '</div>'
        + '<div class="btn-row">'
        + (c.editable ? '<button type="button" class="btn btn-primary" data-action="bq-cards-save" data-testid="bald-q-cards-save">儲存</button>' : "")
        + '<button type="button" class="btn btn-ghost" data-action="bq-cards-close">' + (c.editable ? "取消" : "關閉") + '</button>'
        + '</div></div></div>';
    },
    qingquSetupHtml() {
      const s = this.q();
      this.ensureVersionDecks();
      const rawList = BaldRules.baldVersionList(this.qsetup || s);
      const baldEntry = (v, html) => ({ id: v.id, name: v.name, custom: !v.builtin || v.id === "custom", html });
      const list = window.VersionOrder ? VersionOrder.order("balddice-qingqu", rawList.map((v) => baldEntry(v, ""))).map((e) => rawList.find((v) => v.id === e.id)) : rawList;
      const baldEntries = [];
      const active = this.qsetup.activeVersion || "custom";
      const store = this.dstore();
      const editing = Boolean(this.qVersionEdit);
      list.forEach((v) => {
        baldEntries.push(baldEntry(v, (() => {
        const tid = v.id.replace(":", "-");
        if (editing) {
          if (v.id === "custom") return '<div class="fly-version-edit" data-testid="bald-ver-' + tid + '"><input id="bald-ver-name-custom" class="fly-version-name" maxlength="12" value="' + KG.esc(v.name) + '" aria-label="版本名稱" data-testid="bald-ver-name-custom" /></div>';
          if (v.builtin) return '<div class="fly-version-edit is-fixed" data-testid="bald-ver-' + tid + '"><span class="fly-version-fixed-name">🎲 ' + KG.esc(v.name) + '</span><span class="fly-version-lock">🔒 原始版本（名稱固定）</span></div>';
          const confirm = this.versionDeleteConfirm === v.id
            ? '<div class="fly-version-confirm" data-testid="bald-ver-delete-confirm"><p>確定刪除「' + KG.esc(v.name) + '」？這個版本的處罰卡片要一起刪除嗎？</p>'
              + '<button type="button" class="fly-version-mini" data-action="bald-ver-delete-keep" data-id="' + v.id + '" data-testid="bald-ver-delete-yes">刪除版本，保留處罰卡片</button>'
              + '<button type="button" class="fly-version-del" data-action="bald-ver-delete-both" data-id="' + v.id + '" data-testid="bald-ver-delete-both">版本和處罰卡片都刪除</button>'
              + '<button type="button" class="fly-version-mini" data-action="bald-ver-delete-cancel" data-id="' + v.id + '">取消</button></div>'
            : '<button type="button" class="fly-version-del" data-action="bald-ver-delete" data-id="' + v.id + '" data-testid="bald-ver-delete-' + v.id + '">刪除</button>';
          return '<div class="fly-version-edit" data-testid="bald-ver-' + tid + '"><input id="bald-ver-name-' + v.id + '" class="fly-version-name" maxlength="12" value="' + KG.esc(v.name) + '" aria-label="版本名稱" data-testid="bald-ver-name-' + v.id + '" />' + confirm + '</div>';
        }
        const deck = PartyDecks.findDeck(store, this.versionDeckId(v.id));
        let override = null;
        if (v.builtin) { try { override = BaldRules.baldBuiltinOverride(localStorage, v.id); } catch { /* use default */ } }
        const count = v.builtin ? (override ? BaldRules.drawableCards(override).length : this.versionCards(v.id).length) : deck ? deck.cards.length : (v.cards || []).length;
        return '<button type="button" class="fly-level ' + (v.id === active ? "is-on" : "") + '" data-action="bald-ver-use" data-id="' + v.id + '" data-testid="bald-ver-use-' + tid + '"><span>🎲</span><b>' + KG.esc(v.name) + '</b><small>' + (v.id === "custom" ? "我的自訂版本" : v.builtin ? "🔒 原始版本（名稱固定）" : "自訂版本") + '・' + count + ' 張處罰卡片</small></button>';
        })()));
      });
      if (window.Visibility) {
        baldEntries.forEach((e) => {
          if (e.custom) return;
          const key = "bald:ver:" + e.id;
          e.html = Visibility.item(key, e.html);
          e.visibilityHidden = Visibility.blocked(key);
        });
      }
      const rows = window.VersionOrder ? VersionOrder.rows("balddice-qingqu", baldEntries, editing) : baldEntries.filter((e) => !e.visibilityHidden).map((e) => e.html).join("");
      const bases = list.filter((v) => !window.Visibility || !Visibility.blocked("bald:ver:" + v.id)).map((v) => '<option value="' + v.id + '"' + (v.id === active ? " selected" : "") + '>' + KG.esc(v.name) + '</option>').join("");
      const add = this.versionAddOpen
        ? '<div class="fly-version-tools" data-testid="bald-ver-add-panel"><label class="field"><span class="field-label">以哪個版本為底</span><select id="bald-ver-base" data-testid="bald-ver-base"><option value="blank">空白</option>' + bases + '</select></label><button type="button" class="btn btn-primary" data-action="bald-ver-add-yes" data-testid="bald-ver-add-yes">新增</button></div>'
        : '<button type="button" class="btn btn-ghost" data-action="bald-ver-add" data-testid="bald-ver-add">＋新增版本</button>';
      return '<div class="bald-setup" data-testid="bald-q-setup">'
        + '<p class="fine">每人輪流搖骰碗。搖到光頭喝一杯 🍺；點數最小（光頭不算）的人受罰。四骰開啟時，可選天意（抽卡）或機率（四骰）。</p>'
        + '<div data-testid="bald-versions"><div class="fly-levels-head"><span>選擇版本</span><button type="button" class="fly-version-mini" data-action="bald-ver-manage" data-testid="bald-ver-manage">' + (editing ? "完成" : "編輯版本") + '</button></div>'
        + '<div class="fly-levels">' + rows + '</div></div>'
        + '<div class="fly-version-tools">' + add + '</div>'
        + '<p class="fine">僅限 18 歲以上。對方說停就停，可以略過或罰喝一杯。</p>'
        + '</div>';
    },
    openQWizard(id, step = 1) {
      const s = this.q();
      if (window.Visibility && Visibility.blocked("bald:ver:" + (id || s.activeVersion || "custom"))) { Visibility.toast(); return; }
      id = id || s.activeVersion || "custom";
      if (!this.versionInfo(id)) id = "custom";
      this.qsetup = BaldRules.normalizeQingqu({ ...s, activeVersion: id });
      try { saveQingqu(this.qsetup); } catch { KG.toast("版本儲存失敗"); return; }
      this.qgame = null;
      this.mode = "qingqu";
      this.screen = "qwizard";
      this.qModal = null;
      this.qPlayersPending = false;
      this.initQPlayers();
      this.qHotDraft = null;
      this.qCards = null;
      this.enterQStep(step);
    },
    enterQStep(step) {
      this.qWizard = step;
      if (step === 1) this.initQPlayers();
      if (step === 2) this.initQHot();
      if (step === 3) this.initQCards();
    },
    saveQStep() {
      if (this.qWizard === 1) return this.saveQPlayers();
      if (this.qWizard === 2) return this.saveQHot();
      if (this.qWizard === 3) return this.saveQCards();
      return true;
    },
    qWizardHtml() {
      const step = this.qWizard || 1;
      const v = this.versionInfo(this.qVersionId());
      const body = step === 1 ? this.qPlayersHtml() : step === 2 ? this.qDiceHtml() : this.qCardsHtml();
      const steps = [[1, "① 玩家設定"], [2, "② 四骰設定"], [3, "③ 處罰卡片設定"]];
      return '<section class="screen fly-wizard" data-testid="bald-q-wizard" data-step="' + step + '">'
        + '<div class="fly-wizard-top"><button type="button" class="text-btn" data-action="bq-wizard-back" data-testid="bald-q-wizard-back">返回</button><b>' + KG.esc(v ? v.name : "") + '</b></div>'
        + '<div class="fly-steps" data-testid="bald-q-steps">' + steps.map(([n, label]) => '<span class="' + (n === step ? "is-on" : "") + '">' + label + '</span>').join("") + '</div>'
        + '<div class="fly-wizard-body">' + body + '</div>'
        + '<div class="fly-wizard-nav">'
        + (step > 1 ? '<button type="button" class="btn btn-ghost" data-action="bq-wizard-prev" data-testid="bald-q-wizard-prev">上一步</button>' : "")
        + (step < 3 ? '<button type="button" class="btn btn-primary" data-action="bq-wizard-next" data-testid="bald-q-wizard-next">下一步</button>' : '<button type="button" class="btn btn-primary" data-action="bq-wizard-start" data-testid="bald-q-wizard-start">開始遊戲</button>')
        + '</div></section>';
    },
    startFromShell({ mode, level, players }) {
      this.open();
      if (mode === "free") {
        this.mode = "free";
        this.startFree();
        return;
      }
      if (mode === "pool") {
        this.mode = "pool";
        if (Array.isArray(players) && players.length >= 2) {
          this.setup = BaldRules.normalizeSetup({
            ...this.setup,
            players: players.map((p, i) => ({ name: p.name || ("玩家 " + (i + 1)) })),
          });
          saveSetup(this.setup);
        }
        this.startPool();
        return;
      }
      this.q();
      if (level && window.Visibility && Visibility.lockBlocked("bald:ver:" + level)) {
        Visibility.lockedToast();
        return;
      }
      if (level) this.qsetup.activeVersion = level;
      if (Array.isArray(players) && players.length >= 2) {
        this.qsetup.players = players.map((p, i) => ({
          name: p.name || ("玩家 " + (i + 1)),
          gender: p.gender === "F" ? "F" : p.gender === "M" ? "M" : "any",
        }));
      }
      saveQingqu(this.qsetup);
      this.mode = "qingqu";
      this.startQingqu();
    },
    startQingqu() {
      this.q();
      this.qgame = BaldRules.createQingquGame(this.qsetup);
      const versionId = this.qsetup.activeVersion || "custom";
      BaldRules.setQingquDeck(this.qgame, this.versionCards(versionId));
      this.qgame.versionId = versionId;
      this.qgame.diceOn = BaldRules.baldDiceOn(this.qsetup, versionId);
      if (versionId === "obhot" && window.OBHotCore) {
        this.qgame.obhot = OBHotCore.obhotCreate();
        this.qgame.obhotTiers = window.OBHotUI ? OBHotUI.tiers("balddice") : OBHotCore.obhotTiers();
        this.qgame.diceOn = false;
      }
      this.qgame.pools = flyPoolsFor(versionId);
      this.mode = "qingqu";
      this.screen = "play";
      this.qWizard = 0;
      window.OBStats?.play("balddice");
      this.qModal = null;
      this.qMenuOpen = false;
      this.qRestartConfirm = false;
      this.qPlayersPending = false;
      this.qPlayerDraft = null;
      this.qCards = null;
      this.qHotDraft = null;
    },
    nextRound() {
      if (!this.qgame || this.qgame.phase !== "roundDone") return;
      BaldRules.nextQingquRound(this.qgame);
      if (this.qPlayersPending) this.applyQLineup(this.qgame);
      window.App.repaint();
    },
    qTopbar() {
      const v = this.versionInfo(this.qVersionId());
      const sound = localStorage.getItem("kg-sound") !== "off";
      return '<div class="fly-top" data-testid="bald-q-topbar">'
        + '<button type="button" class="text-btn" data-action="bq-leave">返回</button>'
        + '<b>' + KG.esc(v ? v.name : "情趣模式") + '</b>'
        + '<span><button type="button" class="text-btn" data-action="bq-restart" data-testid="bald-q-restart">重新開始</button>'
        + '<span class="fly-menu-wrap"><button type="button" class="text-btn" data-action="bq-menu" data-testid="bald-q-settings">設定</button>'
        + (this.qMenuOpen ? '<div class="fly-drop" data-testid="bald-q-settings-menu">'
          + '<button type="button" data-action="bq-open-players" data-testid="bald-q-menu-players">玩家設定</button>'
          + '<button type="button" data-action="bq-open-dice" data-testid="bald-q-menu-dice">四骰設定</button>'
          + '<button type="button" data-action="bq-open-cards" data-testid="bald-q-menu-cards">處罰卡片設定</button>'
          + '<button type="button" data-action="bq-sound" data-testid="bald-q-menu-sound">音效：' + (sound ? "開" : "關") + '</button>'
          + '</div>' : "")
        + '</span></span></div>';
    },
    qModalsHtml() {
      let html = "";
      if (this.qModal === "players") html = this.qPlayersHtml();
      if (this.qModal === "dice") html = this.qDiceHtml();
      if (this.qModal === "cards") html = this.qCardsHtml();
      if (this.qRestartConfirm) html += '<div class="fly-modal" data-testid="bald-q-restart-confirm"><div class="modal-card"><h2>確定要重新開始嗎？</h2><div class="btn-row"><button type="button" class="btn btn-primary" data-action="bq-restart-yes" data-testid="bald-q-restart-yes">確定重新開始</button><button type="button" class="btn btn-ghost" data-action="bq-restart-no">取消</button></div></div></div>';
      return html;
    },
    qBusy() { return Boolean(this.rolling || this.targetRolling || this.chanceRolling); },
    closeQModal() {
      this.qModal = null;
      this.qPlayerDraft = null;
      this.qHotDraft = null;
      this.qCards = null;
    },
    leaveQingqu() {
      this.screen = "lobby";
      this.closeQModal();
      this.qMenuOpen = false;
      this.qRestartConfirm = false;
      this.qWizard = 0;
    },
    qAction(action, el) {
      const a = action.slice(3);
      const repaint = (resetScroll = false) => window.App.repaint({ resetScroll });
      if (a === "menu") { this.qMenuOpen = !this.qMenuOpen; repaint(); return; }
      this.qMenuOpen = false;
      if (a === "leave") { this.leaveQingqu(); repaint(true); return; }
      if (a === "restart") {
        if (this.qBusy()) { KG.toast("骰子還在轉動，請稍後再試"); repaint(); return; }
        this.qRestartConfirm = true; repaint(); return;
      }
      if (a === "restart-no") { this.qRestartConfirm = false; repaint(); return; }
      if (a === "restart-yes") {
        if (this.qBusy()) { KG.toast("骰子還在轉動，請稍後再試"); return; }
        this.startQingqu(); repaint(true); return;
      }
      if (a === "sound") {
        const on = localStorage.getItem("kg-sound") !== "off";
        localStorage.setItem("kg-sound", on ? "off" : "on");
        KG.toast(on ? "音效關" : "音效開"); repaint(); return;
      }
      if (a.startsWith("open-")) {
        if (this.qBusy()) { KG.toast("骰子還在轉動，請稍後再試"); repaint(); return; }
        this.closeQModal();
        const which = a.slice(5);
        if (which === "players") {
          this.initQPlayers();
          this.qModal = "players";
        } else if (which === "dice") {
          this.initQHot();
          this.qModal = "dice";
        } else if (which === "cards") {
          this.initQCards();
          this.qModal = "cards";
        }
        repaint(); return;
      }
      if (a === "wizard-next" || a === "wizard-prev") {
        if (!this.saveQStep()) return;
        this.enterQStep(this.qWizard + (a === "wizard-next" ? 1 : -1));
        repaint(true); return;
      }
      if (a === "wizard-back") {
        if (!this.saveQStep()) return;
        this.leaveQingqu(); repaint(true); return;
      }
      if (a === "wizard-start") {
        if (!this.saveQStep()) return;
        this.startQingqu(); repaint(true); return;
      }
      if (a === "gender") {
        this.readQingquForm();
        const p = this.qPlayerDraft.players[Number(el.dataset.index)];
        if (p) p.gender = el.dataset.gender === "F" ? "F" : "M";
        repaint(); return;
      }
      if (a === "add-player") {
        this.readQingquForm();
        const list = this.qPlayerDraft.players;
        if (list.length >= 10) return;
        const i = list.length;
        list.push({ id: "new" + Date.now(), nickname: "玩家" + (i + 1), gender: i % 2 ? "F" : "M", color: i, origin: -1 });
        this.qPlayerDraft.changed = true;
        repaint(); return;
      }
      if (a === "remove-player") {
        this.readQingquForm();
        const list = this.qPlayerDraft.players;
        if (list.length <= 2) return;
        list.splice(Number(el.dataset.index), 1);
        list.forEach((p, i) => { p.color = i; });
        this.qPlayerDraft.changed = true;
        repaint(); return;
      }
      if (a === "names-reset") {
        this.readQingquForm();
        const d = BaldRules.defaultQingqu();
        this.qPlayerDraft.players.forEach((p, i) => { p.nickname = d.names[i]; p.gender = d.genders[i]; });
        return this.qAction("bq-names-save", el);
      }
      if (a === "names-save") {
        if (!this.saveQPlayers()) return;
        if (this.screen === "qwizard") { repaint(); return; }
        this.closeQModal(); repaint(); KG.toast("已儲存玩家設定"); return;
      }
      if (a === "names-close" || a === "cards-close") { this.closeQModal(); repaint(); return; }
      if (a === "dice-toggle") {
        const id = this.qVersionId();
        this.syncQHot();
        const on = !BaldRules.baldDiceOn(this.q(), id);
        const next = BaldRules.normalizeQingqu({ ...this.qsetup, diceToggles: { ...(this.qsetup.diceToggles || {}), [id]: on } });
        try { saveQingqu(next); this.qsetup = next; } catch { KG.toast("四骰設定儲存失敗"); return; }
        if (this.screen === "play" && this.qgame) {
          this.qgame.diceOn = on;
          const c = this.qgame.current;
          if (!on && c && c.punishMode === "chance" && !c.sentence) c.punishMode = null;
          if (!on && c && c.punishMode === "destiny" && !c.card) c.punishMode = null;
        }
        if (on && !this.qHotDraft) this.initQHot();
        repaint(); return;
      }
      if (a === "hot-tab") {
        this.syncQHot();
        this.qHotTab = Math.min(2, Math.max(0, Number(el.dataset.tier) || 0));
        this.qHotReset = false; repaint(); return;
      }
      if (a === "hot-chip" || a === "hot-apply-suggest") {
        this.syncQHot();
        const key = el.dataset.key;
        if (!["actions", "parts", "durations"].includes(key)) return;
        const tab = this.qHotTab || 0;
        const list = this.qHotDraft[tab][key];
        const items = a === "hot-chip" ? [el.dataset.item] : FlyRules.hotSuggestionsForTier(tab)[key];
        for (const item of items) if (!list.includes(item)) list.push(item);
        this.qHotDraft = FlyRules.normalizeHotPools(this.qHotDraft);
        repaint(); return;
      }
      if (a === "hot-reset") { this.syncQHot(); this.qHotReset = true; repaint(); return; }
      if (a === "hot-reset-no") { this.syncQHot(); this.qHotReset = false; repaint(); return; }
      if (a === "hot-reset-yes") {
        this.syncQHot();
        this.qHotDraft = FlyRules.resetHotDraftTier(this.qHotDraft, null, this.qHotTab || 0).pools;
        this.qHotReset = false;
        KG.toast(this.screen === "qwizard" ? "已還原本段草稿，進入下一步就會保存" : "已還原本段草稿，按儲存三段設定才會保存");
        repaint(); return;
      }
      if (a === "hot-save") {
        if (!this.saveQHot()) return;
        if (this.screen === "qwizard") { repaint(); return; }
        this.closeQModal(); repaint(); KG.toast("已儲存四骰設定"); return;
      }
      if (a === "hot-close") { this.closeQModal(); repaint(); return; }
      if (a === "cards-reset" || a === "cards-reset-no" || a === "cards-reset-yes") {
        this.syncQCards();
        const c = this.qCards;
        if (!c || !c.builtin) return;
        c.resetConfirm = a === "cards-reset";
        if (a === "cards-reset-yes") {
          c.draft = (this.officialBuiltinCards(c.versionId) || this.defaultBuiltinCards(c.versionId)).slice();
          c.bulkOpen = false;
          c.bulkText = "";
          c.bulkInitial = "";
          c.deleteConfirm = null;
          c.resetPending = true;
          c.status = this.screen === "qwizard" ? "已還原預設，離開此步驟或開始遊戲時會儲存。" : "已還原預設，按下方「儲存」就會儲存。";
        }
        repaint(); return;
      }
      if (a === "cards-bulk") {
        this.syncQCards();
        const c = this.qCards;
        if (!c.editable) return;
        if (!c.bulkOpen) {
          c.bulkText = PartyDecks.formatDeckBulk(c.draft);
          c.bulkInitial = c.bulkText;
          c.bulkOpen = true;
          c.status = "";
        } else {
          if (!this.applyQBulk()) { const st = document.getElementById("bald-q-cards-status"); if (st) { st.textContent = c.status; st.hidden = false; } return; }
          c.bulkOpen = false;
        }
        repaint();
        const card = document.querySelector("[data-bald-cards]");
        if (card) card.scrollTop = 0;
        return;
      }
      if (a === "card-add") {
        this.syncQCards();
        const c = this.qCards;
        if (!c.editable) return;
        if (c.draft.length >= 200) { KG.toast("最多 200 張"); return; }
        c.draft.push("");
        c.deleteConfirm = null;
        repaint();
        document.getElementById("bald-q-card-" + (c.draft.length - 1))?.focus();
        return;
      }
      if (a === "card-delete") {
        this.syncQCards();
        const c = this.qCards;
        if (!c.editable) return;
        const i = Number(el.dataset.index);
        if (c.deleteConfirm !== i) c.deleteConfirm = i;
        else { c.draft.splice(i, 1); c.deleteConfirm = null; }
        repaint(); return;
      }
      if (a === "cards-save") {
        if (!this.saveQCards()) return;
        if (this.screen === "qwizard") { repaint(); return; }
        this.closeQModal(); repaint(); KG.toast("已儲存處罰卡片"); return;
      }
    },
  });

  window.Bald = Bald;
})();
