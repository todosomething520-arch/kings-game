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
      if (this.rolling) return;
      if (this.mode === "pool" && (!this.game || this.game.status !== "play")) return;
      this.rolling = true;
      this.sound();
      window.App.repaint();
      setTimeout(() => {
        const dice = BaldRules.rollAll();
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
      }, 420);
    },
    dieHtml(face, value, index) {
      const blank = !value;
      const red = value === 1 || value === 4;
      const pips = blank ? "" : Array.from({ length: 9 }, (_, i) => `<i class="${PIPS[value].includes(i) ? "on" : ""}${red ? " red" : ""}"></i>`).join("");
      return `<span class="bald-die ${blank ? "is-blank" : ""} ${this.rolling ? "is-tumbling" : ""}" style="--d:${index}" data-testid="bald-die-${face}" data-value="${value || 0}" aria-label="第 ${face} 顆：${blank ? "光頭" : value}">
        ${blank ? `<span class="bald-shine"></span>` : `<span class="bald-pips">${pips}</span>`}
      </span>`;
    },
    bowlHtml(dice) {
      return `<button type="button" class="bald-bowl" data-action="bald-roll" data-testid="bald-bowl" aria-label="搖骰碗，點一下擲骰">
        ${dice.map((value, i) => this.dieHtml(i + 1, value, i)).join("")}
      </button>`;
    },
    tabsHtml() {
      return `<div class="bald-tabs" data-testid="bald-tabs">
        <button type="button" class="bald-tab ${this.mode === "pool" ? "is-on" : ""}" data-action="bald-mode" data-mode="pool" data-testid="bald-tab-pool">經典彩池積分</button>
        <button type="button" class="bald-tab ${this.mode === "free" ? "is-on" : ""}" data-action="bald-mode" data-mode="free" data-testid="bald-tab-free">自由搖骰碗</button>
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
        ${this.mode === "pool" ? setup : `<div class="bald-setup"><p class="fine">單機純骰碗，適合搭配現場籌碼或飲料。搖出總點數，全部光頭就是 0 點。</p><button type="button" class="btn btn-primary" data-action="bald-start-free" data-testid="bald-start-free">開始自由搖骰</button></div>`}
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
      if (this.screen === "play") return this.mode === "pool" ? this.poolPlayHtml() : this.freePlayHtml();
      return this.lobbyHtml();
    },
    switchMode(mode) {
      if (this.screen === "lobby" && this.mode === "pool") this.readSetupForm();
      this.mode = mode === "free" ? "free" : "pool";
      if (this.screen === "play" && this.mode === "pool" && !this.game) this.game = BaldRules.createPoolGame(this.setup);
      window.App.repaint();
    },
  };

  window.Bald = Bald;
})();
