(() => {
  function shuffle(list) {
    const arr = list.slice();
    const rand = (max) => {
      if (crypto?.getRandomValues) {
        const buf = new Uint32Array(1);
        crypto.getRandomValues(buf);
        return buf[0] % max;
      }
      return Math.floor(Math.random() * max);
    };
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = rand(i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  const Solo = {
    active: false,
    model: null,
    playedFlip: "",

    start() {
      this.active = true;
      this.model = {
        phase: "setup",
        names: [window.App?.nickname?.() || "阿光", "小雨", "豆子"],
        round: 0,
        seats: [],
        cursor: 0,
        command: null,
        draft: Deck.newDraft(),
      };
      this.playedFlip = "";
    },

    stop() {
      this.active = false;
      this.model = null;
    },

    setName(index, value) {
      if (!this.model) return;
      this.model.names[index] = value;
    },

    deal() {
      const names = this.model.names.map((name) => name.trim()).filter(Boolean);
      const unique = [];
      const seen = new Set();
      names.forEach((name, index) => {
        const base = [...name].slice(0, 12).join("") || `玩家${index + 1}`;
        let next = base;
        let n = 2;
        while (seen.has(next)) {
          next = `${[...base].slice(0, 10).join("")}${n}`;
          n += 1;
        }
        seen.add(next);
        unique.push(next);
      });
      while (unique.length < 3) unique.push(`玩家${unique.length + 1}`);
      const cards = shuffle([
        { role: "king" },
        ...Array.from({ length: unique.length - 1 }, (_, i) => ({ role: "number", value: i + 1 })),
      ]);
      this.model.names = unique;
      this.model.seats = unique.map((name, index) => ({ name, card: cards[index] }));
      this.model.cursor = 0;
      this.model.command = null;
      const previous = this.model.draft?.intensity;
      this.model.draft = Deck.newDraft();
      if (previous === "obhot" && this.model.obhot) this.model.draft.intensity = "obhot";
      this.model.round += 1;
      this.model.phase = "cover";
      this.playedFlip = "";
    },

    publish(payload) {
      this.model.command = payload;
      this.model.phase = "announced";
    },


    // ---- playmingle-style court flow: 群臣就位 → 國王下令 → A → B 聖旨 → 完成任務 ----
    courtPlayers() {
      const m = this.model;
      const genders = m.genders || [];
      return m.names.map((n, i) => ({ name: String(n || "").trim(), gender: genders[i] === "F" ? "F" : "M" })).filter((p) => p.name);
    },

    courtStart(players) {
      const m = this.model;
      if (Array.isArray(players) && players.length) {
        m.names = players.map((p) => p.name);
        m.genders = players.map((p) => (p.gender === "F" ? "F" : "M"));
      }
      m.court = true;
      m.round = Math.max(1, m.round || 1);
      m.courtTask = null;
      m.courtPair = null;
      m.courtHistory = [];
      m.courtRecorded = false;
      m.phase = "court";
    },

    courtDice() {
      return window.GameShell && GameShell.courtDice ? GameShell.courtDice("kings") : { target: true, duration: true };
    },

    durationPool() {
      let pool = null;
      try {
        const pools = window.FlyStore && FlyStore.loadHotPools ? FlyStore.loadHotPools("multi") : null;
        pool = pools && pools[0] && pools[0].durations;
      } catch { pool = null; }
      return Array.isArray(pool) && pool.length ? pool : ["10下", "15下", "15秒", "30秒"];
    },

    courtPickPair() {
      const players = this.courtPlayers();
      const n = players.length;
      const R = window.FlyRules;
      const rules = window.GameShell && GameShell.pairingRules ? GameShell.pairingRules() : {};
      const last = this.model.courtLast;
      let doer = Math.floor(Math.random() * n);
      if (last && n > 2 && doer === last.doer) doer = (doer + 1 + Math.floor(Math.random() * (n - 1))) % n;
      const others = players.map((_, i) => i).filter((i) => i !== doer);
      const allowed = (i) => {
        const ga = players[doer].gender;
        const gb = players[i].gender;
        if (ga === "M" && gb === "M") return !rules.forbidMM;
        if (ga === "F" && gb === "F") return !rules.forbidFF;
        return !rules.forbidMF;
      };
      let eligible = others.filter(allowed);
      if (!eligible.length) eligible = others; // every pairing forbidden: fall back so the game can continue
      const options = eligible.map((i) => ({ kind: "one", indices: [i] }));
      if (rules.multi && n >= 3) {
        if (eligible.length >= 2) options.push({ kind: "two" });
        if (eligible.length >= 3) options.push({ kind: "three" });
        if (eligible.length >= 2) options.push({ kind: "all" });
      }
      const pick = options[Math.floor(Math.random() * options.length)];
      let receivers;
      if (pick.kind === "one") receivers = pick.indices;
      else {
        const shuffled = eligible.slice().sort(() => Math.random() - 0.5);
        receivers = pick.kind === "two" ? shuffled.slice(0, 2) : pick.kind === "three" ? shuffled.slice(0, 3) : eligible.slice();
        receivers.sort((a, b) => a - b);
      }
      const names = receivers.map((i) => players[i].name).join("、");
      const label = pick.kind === "one" ? names : (pick.kind === "two" ? "兩位" : pick.kind === "three" ? "三位" : "所有人") + "（" + names + "）";
      return { doer, receiver: receivers[0], receivers, kind: pick.kind, label };
    },

    courtDrawText() {
      const m = this.model;
      const level = m.draft?.intensity || "lv1";
      if (level === "obhot" && window.OBHotUI) {
        if (!m.obhot) m.obhot = OBHotCore.obhotCreate();
        const drawn = OBHotUI.draw("kings", m.obhot);
        const text = drawn ? drawn.text : "";
        return text || "";
      }
      const numberMax = Math.max(1, this.courtPlayers().length - 1);
      Deck.ensure(m.draft, numberMax);
      Deck.pick(m.draft, numberMax);
      return m.draft.command ? m.draft.command.template : "";
    },

    courtPersonalize(text, a, b) {
      return String(text || "")
        .replace(/\{a\}號?/g, a)
        .replace(/\{b\}號?/g, b)
        .replace(/\{c\}號?/g, b)
        .replace(/\{d\}號?/g, a);
    },

    courtOrder() {
      const m = this.model;
      const text = this.courtDrawText();
      if (!text) return false;
      const pair = this.courtPickPair();
      const players = this.courtPlayers();
      m.courtPair = pair;
      m.courtLast = pair;
      m.courtTask = this.courtPersonalize(text, players[pair.doer].name, players[pair.receiver].name);
      m.courtRaw = text;
      const dice = this.courtDice();
      const pool = this.durationPool();
      m.courtDuration = dice.duration ? pool[Math.floor(Math.random() * pool.length)] : "";
      m.courtDiceOn = dice;
      m.courtRecorded = false;
      m.courtSkipped = false;
      m.phase = dice.target || dice.duration ? "fate" : "decree";
      return true;
    },

    courtRedraw(recordType) {
      const m = this.model;
      if (!m || m.phase !== "decree" || !m.courtPair) return false;
      const players = this.courtPlayers();
      const a = players[m.courtPair.doer];
      const b = players[m.courtPair.receiver];
      if (!a || !b) return false;
      const renderText = (t) => this.courtPersonalize(t, a.name, b.name);
      const level = m.draft?.intensity || "lv1";
      let text = "";
      if (level === "obhot" && window.OBHotUI) {
        if (!m.obhot) m.obhot = OBHotCore.obhotCreate();
        const drawn = OBHotUI.redraw("kings", m.obhot, undefined, m.courtTask || "", renderText);
        text = drawn ? drawn.text : "";
      } else {
        const numberMax = Math.max(1, players.length - 1);
        const pool = Deck.courtPool(level, numberMax).filter((c) => c.template && renderText(c.template) !== m.courtTask);
        if (pool.length) {
          const command = pool[Math.floor(Math.random() * pool.length)];
          m.draft.command = command;
          m.draft.initialized = true;
          m.draft.numbers = Deck.roll(command.slots, numberMax);
          text = command.template;
        }
      }
      if (!text) {
        if (recordType !== "level") KG.toast("這個等級沒有其他可更換的題目");
        return false;
      }
      const next = renderText(text);
      if (!Array.isArray(m.courtHistory)) m.courtHistory = [];
      m.courtHistory.push({
        round: m.round, a: a.name, b: b.name, ga: a.gender, gb: b.gender,
        task: m.courtTask || "", replacement: next, duration: m.courtDuration || "",
        target: m.courtPair.label || b.name, swapped: true,
        swapLabel: recordType === "level" ? "換等級・換題" : "換題", level,
      });
      m.courtTask = next;
      m.courtRaw = text;
      return true;
    },

    courtRecord(skipped) {
      const m = this.model;
      if (m.courtRecorded || !m.courtPair) return;
      const players = this.courtPlayers();
      const a = players[m.courtPair.doer];
      const b = players[m.courtPair.receiver];
      if (!a || !b) return;
      if (!Array.isArray(m.courtHistory)) m.courtHistory = [];
      m.courtHistory.push({ round: m.round, a: a.name, b: b.name, ga: a.gender, gb: b.gender, task: m.courtTask || "", duration: m.courtDuration || "", target: (m.courtPair && m.courtPair.label) || b.name, skipped: Boolean(skipped), level: m.draft?.intensity || "lv1" });
      m.courtRecorded = true;
    },

    courtReveal() {
      const m = this.model;
      if (m && m.court && m.phase === "fate") m.phase = "decree";
    },

    courtNext() {
      const m = this.model;
      this.courtRecord(m.courtSkipped);
      m.round += 1;
      m.courtTask = null;
      m.courtPair = null;
      m.phase = "court";
    },

    courtAvatar(p, i, extra = "") {
      const initial = [...String(p.name || "").trim()][0] || String(i + 1);
      return '<span class="pm-person ' + extra + '"><span class="pm-avatar pm-avatar-lg is-' + (p.gender === "F" ? "f" : "m") + '">' + KG.esc(initial) + '</span><span class="pm-person-name">' + KG.esc(p.name) + "</span></span>";
    },

    courtHtml() {
      const m = this.model;
      const players = this.courtPlayers();
      const e = KG.esc;
      const level = GameShell.levelLabel("kings", m.draft?.intensity || "lv1");
      const dice = m.courtDiceOn || this.courtDice();
      const rolling = m.phase === "fate";
      const revealed = m.phase === "decree";
      const active = rolling || revealed;
      const pair = m.courtPair || { doer: 0, receiver: 1 };
      const a = players[pair.doer] || players[0];
      const b = players[pair.receiver] || players[1];
      const bLabel = pair.label || b.name;
      const bNames = (pair.receivers || [pair.receiver]).map((k) => players[k]).filter(Boolean);
      const dieCard = (label, value, options, testid) => '<div class="hot-die-card d3-hot pm-die' + (rolling ? " is-tumbling" : "") + (active ? "" : " is-idle") + '" data-testid="' + testid + '" data-keep="' + testid + '" title="' + e(label) + '">'
        + Dice3D.dieHtml({ kind: "text", text: active ? (value || "？") : "？", options: active ? options : ["？"], rolling, label: label + "：" + (active ? (value || "") : "尚未擲骰") })
        + "</div>";
      const hasDice = (dice.target || dice.duration) && window.Dice3D;
      const diceRow = '<div class="pm-dice-row stable-dice" data-keep="dice" data-testid="kings-dice">'
        + (hasDice
          ? (dice.target ? dieCard("對象骰", bLabel, players.map((p) => p.name), "kings-die-target") : "")
            + (dice.duration ? dieCard("時數骰", m.courtDuration, this.durationPool(), "kings-die-duration") : "")
          : '<p class="stable-placeholder">本次未使用骰子</p>')
        + "</div>";
      const title = rolling ? "擲骰中…" : revealed ? "皇命已下" : "群臣就位";
      const people = revealed
        ? '<div class="pm-pair">' + this.courtAvatar(a, pair.doer, "is-doer") + '<span class="pm-arrow" aria-hidden="true">→</span>'
          + (bNames.length > 1 ? '<span class="pm-multi-receivers">' + bNames.map((p, k) => this.courtAvatar(p, k, "is-receiver")).join("") + "</span>" : this.courtAvatar(b, pair.receiver, "is-receiver")) + "</div>"
        : '<div class="pm-court-grid">' + players.map((p, i) => this.courtAvatar(p, i)).join("") + "</div>";
      const targetLine = a.name + " 對 " + bLabel;
      const duration = dice.duration && m.courtDuration ? m.courtDuration : "";
      const summary = revealed
        ? '<p class="stable-summary pm-pair-note" data-testid="kings-pair" title="' + e(targetLine + (duration ? " · " + duration : "")) + '"><span class="stable-summary-text">' + e(targetLine) + "</span>"
          + (duration ? '<span class="stable-summary-duration" data-testid="kings-duration"> · ' + e(duration) + "</span>" : "") + "</p>"
        : '<p class="stable-summary" data-testid="kings-court-count">' + (rolling ? "骰子決定中…" : "共 " + players.length + " 位群臣") + "</p>";
      const testid = rolling ? "kings-dice-roll" : revealed ? "kings-decree" : "kings-court";
      const action = revealed ? "court-done" : "court-order";
      const buttonId = rolling ? "kings-rolling" : revealed ? "kings-done" : "kings-order";
      const buttonText = rolling ? "擲骰中…" : revealed ? "完成任務" : "國王下令";
      return '<section class="screen pm-screen pm-play stable-play" data-stable-game="kings" data-keep="screen" data-state="' + m.phase + '" data-testid="' + testid + '">'
        + '<div class="pm-frame stable-frame" data-keep="frame" data-testid="stable-stage">'
        + '<div class="stable-heading"><h1 class="pm-court-title">' + title + '</h1><p class="pm-level-label" data-testid="kings-court-level">' + e(level) + "</p></div>"
        + '<div class="stable-players" data-keep="players" data-testid="stable-players"><div class="stable-content stable-people">' + people + "</div></div>"
        + '<div class="stable-summary-slot">' + summary + "</div>"
        + diceRow
        + '<div class="stable-task pm-decree" data-keep="task" data-testid="stable-task">' + TaskActions.controls("kings", revealed && Boolean(m.courtTask) && !rolling)
        + '<div class="stable-task-scroll" tabindex="0" aria-label="聖旨">'
        + (revealed
          ? '<p class="pm-decree-text" data-testid="kings-task">「' + e(m.courtTask || "") + "」</p>"
          : '<p class="pm-decree-text stable-placeholder">' + (rolling ? "正在抽取聖旨…" : "按國王下令抽聖旨") + "</p>")
        + "</div>"
        + '<p class="partner-alt-note"' + (revealed ? ' data-testid="partner-alt-note"' : ' aria-hidden="true" style="visibility:hidden"') + '>⚠️ 若無法配合內容，可改與伴侶執行</p>'
        + "</div></div>"
        + '<button type="button" class="pm-btn pm-btn-primary pm-start stable-primary" data-keep="primary" data-stable-primary data-action="' + action + '" data-testid="' + buttonId + '"' + (rolling ? " disabled" : "") + ">" + buttonText + "</button>"
        + '<div class="pm-court-links stable-secondary" data-keep="secondary">'
        + '<button type="button" class="pm-back-link pm-back-setup" data-action="court-setup" data-testid="kings-back-setup">← 返回設定</button>'
        + '<button type="button" class="pm-back-link pm-history-link" data-action="court-history" data-testid="kings-history"' + ((m.courtHistory || []).length ? "" : " disabled") + ">典籍回顧</button>"
        + '<button type="button" class="pm-back-link pm-skip-link" data-action="court-skip" data-testid="kings-skip"' + (revealed ? "" : " disabled") + ">略過／罰喝</button>"
        + "</div></section>";
    },

    html() {
      const model = this.model;
      if (!model) return "";
      if (model.court && (model.phase === "court" || model.phase === "decree" || model.phase === "fate")) return this.courtHtml();
      if (model.phase === "setup") return this.setupHtml();
      if (model.phase === "cover") return this.coverHtml();
      if (model.phase === "peek") return this.peekHtml();
      if (model.phase === "kingCover") return this.kingCoverHtml();
      if (model.phase === "command") return this.commandHtml();
      if (model.phase === "announced") return this.announcedHtml();
      return this.revealHtml();
    },

    setupHtml() {
      const names = this.model.names;
      return `<section class="screen" data-testid="solo-setup">
        <p class="eyebrow">單機模式</p>
        <h1>傳一支手機</h1>
        <p class="lede">大家圍著同一支手機。輪到的人自己看牌，看完蓋上，再傳給下一位。</p>
        <div class="name-editor">${names.map((name, index) => `
          <div class="name-row">
            <label class="sr-only" for="solo-name-${index}">玩家 ${index + 1}</label>
            <input id="solo-name-${index}" data-field="solo-name" data-index="${index}" maxlength="12" value="${KG.esc(name)}" />
            ${names.length > 3 ? `<button type="button" class="text-btn danger" data-action="solo-remove" data-index="${index}">刪除</button>` : ""}
          </div>`).join("")}
        </div>
        ${names.length < 12 ? `<button type="button" class="btn btn-ghost" data-action="solo-add">再加一個人</button>` : ""}
        <p class="fine">3 到 12 人。空白的名字會自動變成「玩家 1」這樣的稱呼。</p>
        <button type="button" class="btn btn-ghost" data-action="open-editor" data-testid="open-editor">編輯自訂懲罰</button>
        <div class="dock">
          <button type="button" class="btn btn-primary" data-action="solo-start" data-testid="solo-start">開始發牌</button>
          <button type="button" class="text-btn" data-action="rules">怎麼玩</button>
        </div>
      </section>`;
    },

    coverHtml() {
      const seat = this.model.seats[this.model.cursor];
      const total = this.model.seats.length;
      return `<section class="screen">
        <div class="cover glass">
          <p class="eyebrow">第 ${this.model.round} 回合 · ${this.model.cursor + 1} / ${total}</p>
          <p class="fine">其他人請看別處</p>
          <h1>交給 ${KG.esc(seat.name)}</h1>
          <p class="lede">拿到手機的人再按下面。牌只會出現一下下。</p>
          <button type="button" class="btn btn-primary" data-action="solo-peek" data-testid="solo-peek">我是${KG.esc(seat.name)}，看牌</button>
        </div>
      </section>`;
    },

    peekHtml() {
      const seat = this.model.seats[this.model.cursor];
      const last = this.model.cursor === this.model.seats.length - 1;
      return `<section class="screen">
        <p class="secret-note">${KG.esc(seat.name)} 的牌 · 看完就蓋起來</p>
        ${KG.cardHtml(seat.card, { testId: "solo-card" })}
        <div class="dock">
          <button type="button" class="btn btn-primary" data-action="solo-hide" data-testid="solo-hide">${last ? "看完了，交給國王" : "看完了，傳給下一位"}</button>
        </div>
      </section>`;
    },

    kingCoverHtml() {
      return `<section class="screen">
        <div class="cover glass">
          <p class="eyebrow">第 ${this.model.round} 回合</p>
          ${KG.crown("crown-lg")}
          <h1>交給國王</h1>
          <p class="lede">抽到王冠的人請拿起手機。其他人先別看這支螢幕。</p>
          <button type="button" class="btn btn-primary" data-action="solo-king">我是國王，下命令</button>
        </div>
      </section>`;
    },

    commandHtml() {
      const numberMax = this.model.seats.length - 1;
      return `<section class="screen">
        <p class="eyebrow">第 ${this.model.round} 回合</p>
        <h1>國王下令</h1>
        <p class="fine">只點號碼，不要點人名。旁邊的人請稍微離遠一點。</p>
        ${KG.composerHtml(this.model.draft, numberMax, { canEdit: true })}
        <div class="dock">
          <button type="button" class="btn btn-primary" data-action="publish" data-testid="publish-command">公布這條命令</button>
        </div>
      </section>`;
    },

    announcedHtml() {
      return `<section class="screen">
        <p class="eyebrow">第 ${this.model.round} 回合</p>
        ${KG.commandBanner(this.model.command)}
        <p class="partner-alt-note" data-testid="partner-alt-note">⚠️ 若無法配合內容，可改與伴侶執行</p>
        <p class="fine">先讓大家聽清楚。準備好再揭曉是誰拿到那些號碼。</p>
        <div class="dock">
          <button type="button" class="btn btn-primary" data-action="solo-reveal" data-testid="reveal-button">揭曉誰被點到</button>
        </div>
      </section>`;
    },

    revealHtml() {
      const targets = new Set(this.model.command?.targets || []);
      const players = this.model.seats.map((seat) => ({
        id: seat.name,
        nickname: seat.name,
        card: seat.card,
        connected: true,
        left: false,
        targeted: seat.card.role === "number" && targets.has(seat.card.value),
        isKing: seat.card.role === "king",
      }));
      return `<section class="screen">
        <p class="eyebrow">第 ${this.model.round} 回合</p>
        ${KG.commandBanner(this.model.command)}
        ${KG.revealBoard(players)}
        <p class="fine consent-note">不想做就直接說。可以跳過，也可以喝酒代替。</p>
        <p class="partner-alt-note" data-testid="partner-alt-note">⚠️ 若無法配合內容，可改與伴侶執行</p>
        <div class="dock">
          <button type="button" class="btn btn-primary" data-action="solo-again">再來一回合</button>
          <button type="button" class="btn btn-ghost" data-action="solo-setup">改名單</button>
        </div>
      </section>`;
    },
  };

  window.Solo = Solo;
})();
