(() => {
  const DECK_KEY = "tod-custom-deck";
  const SESSION_KEY = "tod-session";

  function loadDeck() {
    try {
      const raw = JSON.parse(localStorage.getItem(DECK_KEY) || "null");
      return raw ? TodDeck.normalizeTodDeck(raw) : TodDeck.defaultTodDeck();
    } catch {
      return TodDeck.defaultTodDeck();
    }
  }

  function saveDeck(deck) {
    const clean = TodDeck.normalizeTodDeck(deck);
    localStorage.setItem(DECK_KEY, JSON.stringify(clean));
    return clean;
  }

  function drawLocal(state, kind) {
    if (state.level === "obhot" && window.OBHotUI) {
      if (!state.obhot) state.obhot = OBHotCore.obhotCreate();
      const drawn = OBHotUI.draw("truth", state.obhot, kind);
      state.reshuffled = false;
      return drawn ? { kind, text: drawn.text, level: state.level, tier: drawn.tier } : null;
    }
    const mine = window.MyDeck && MyDeck.truthPool(state.level, kind);
    if (mine) {
      const key0 = state.level + ":" + kind;
      const used0 = state.used[key0] || [];
      let fresh0 = mine.filter((item) => !used0.includes(item.id));
      if (!fresh0.length) { state.used[key0] = []; fresh0 = mine; state.reshuffled = true; } else state.reshuffled = false;
      if (!fresh0.length) return null;
      const card0 = fresh0[Math.floor(Math.random() * fresh0.length)];
      state.used[key0] = [...(state.used[key0] || []), card0.id];
      return { kind: card0.kind, text: card0.text, level: state.level };
    }
    const DV = window.DeckVersions;
    const pool = DV && DV.isCustomId(state.level) && (DV.find("truth", state.level) || !(state.level === "lv6" || state.level === "lv7"))
      ? DV.truthPrompts(state.level, kind)
      : TodDeck.todPrompts(state.level, kind, state.customDeck);
    if (!pool.length) return null;
    const key = `${state.level}:${kind}`;
    const used = state.used[key] || [];
    let fresh = pool.filter((item) => !used.includes(item.id));
    if (!fresh.length) {
      state.used[key] = [];
      fresh = pool;
      state.reshuffled = true;
    } else state.reshuffled = false;
    const card = fresh[Math.floor(Math.random() * fresh.length)];
    state.used[key] = [...(state.used[key] || []), card.id];
    return { kind: card.kind, text: card.text, level: state.level };
  }

  let dareTimer = null;

  const Tod = {
    socket: null,
    mode: null,
    solo: null,
    state: null,
    active: false,
    spinName: "",
    spinning: false,
    lastSpin: 0,

    init(socket) {
      this.socket = socket;
      socket.on("tod:session", (session) => {
        localStorage.setItem(SESSION_KEY, JSON.stringify(session));
        this.active = true;
      });
      socket.on("tod:state", (state) => this.onState(state));
    },

    readSession() {
      try { return JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); } catch { return null; }
    },

    emit(event, payload = {}) {
      return new Promise((resolve) => {
        this.socket.emit(event, payload, (res) => resolve(res || { ok: false, error: "沒有回應" }));
      });
    },

    onState(state) {
      if (!this.active) return;
      const prevSpin = this.state?.spin || 0;
      this.state = state;
      this.mode = "online";
      if (window.DeckVersions) {
        DeckVersions.setRoom("truth", { versions: state.deckVersions || [], removed: state.deckRemoved || [], legacy: state.customDeck || null, isHost: Boolean(state.you?.isHost) });
        if (state.you?.isHost) {
          const key = JSON.stringify([state.customDeck, DeckVersions.syncPayload("truth")]);
          if (this.dvSyncKey !== key) {
            this.dvSyncKey = key;
            window.TodStore && this.emit("tod:deck", TodStore.loadDeck()).catch(() => {});
            this.emit("tod:versions", DeckVersions.syncPayload("truth")).catch(() => {});
          }
        }
      }
      if (state.pickMode === "random" && state.spin && state.spin !== prevSpin && state.current) {
        this.animate(state);
      }
      window.App.showTodOnline();
    },

    animate(state) {
      const names = state.players.filter((player) => player.connected).map((player) => player.nickname);
      if (names.length < 2) return;
      this.spinning = true;
      let step = 0;
      const timer = setInterval(() => {
        this.spinName = names[step % names.length];
        step += 1;
        window.App.repaint();
        if (step > 10) {
          clearInterval(timer);
          this.spinning = false;
          this.spinName = state.current.nickname;
          window.App.repaint();
        }
      }, 80);
    },

    startSolo(names, pickMode, level) {
      const clean = names.map((name) => name.trim()).filter(Boolean).slice(0, 12);
      if (clean.length < 2) throw new Error("至少要 2 個人");
      this.solo = {
        names: clean,
        pickMode,
        level,
        cursor: -1,
        current: null,
        card: null,
        status: "choose",
        used: {},
        customDeck: loadDeck(),
        round: 0,
        reshuffled: false,
      };
      if (level === "obhot" && window.OBHotCore) this.solo.obhot = OBHotCore.obhotCreate();
      this.mode = "solo";
      this.nextSolo();
    },

    diceSettings() {
      return window.GameShell && GameShell.courtDice ? GameShell.courtDice("truth") : { target: true, duration: true };
    },

    durationPool() {
      if (window.Solo && Solo.durationPool) return Solo.durationPool();
      return ["10下", "15下", "15秒", "30秒"];
    },

    pickDareTarget(solo) {
      const doer = solo.cursor;
      const gender = (i) => solo.genders?.[i] === "F" ? "F" : "M";
      const rules = window.GameShell && GameShell.pairingRules ? GameShell.pairingRules() : {};
      const eligible = solo.names.map((_, i) => i).filter((i) => {
        if (i === doer) return false;
        const a = gender(doer), b = gender(i);
        if (a === "M" && b === "M") return !rules.forbidMM;
        if (a === "F" && b === "F") return !rules.forbidFF;
        return !rules.forbidMF;
      });
      if (!eligible.length) return { indices: [], kind: "none", label: "沒有符合的對象" };
      const options = eligible.map((i) => ({ kind: "one", indices: [i] }));
      if (rules.multi && solo.names.length >= 3) {
        if (eligible.length >= 2) options.push({ kind: "two" }, { kind: "all" });
        if (eligible.length >= 3) options.push({ kind: "three" });
      }
      const pick = options[Math.floor(Math.random() * options.length)];
      let indices = pick.indices;
      if (!indices) {
        const shuffled = eligible.slice();
        for (let i = shuffled.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }
        const count = pick.kind === "two" ? 2 : pick.kind === "three" ? 3 : shuffled.length;
        indices = shuffled.slice(0, count).sort((a, b) => a - b);
      }
      const names = indices.map((i) => solo.names[i]).join("、");
      const prefix = { two: "兩位", three: "三位", all: "所有人" }[pick.kind];
      return { indices, kind: pick.kind, label: prefix ? prefix + "（" + names + "）" : names };
    },

    personalize(text, solo = this.solo) {
      if (!solo) return String(text || "");
      const a = String(solo.current || "");
      const target = solo.dare?.target;
      const b = target ? (target.kind === "one" ? target.label : target.indices.map((i) => solo.names[i]).join("、")) : "";
      return String(text || "").replace(/{([abcd])}號?/g, (match, key) => {
        if (key === "a" || key === "d") return a;
        return b || match;
      });
    },

    nextSolo() {
      const solo = this.solo;
      clearTimeout(dareTimer);
      solo.dare = null;
      if (solo.pickMode === "sequential") solo.cursor = (solo.cursor + 1) % solo.names.length;
      else solo.cursor = Math.floor(Math.random() * solo.names.length);
      solo.current = solo.names[solo.cursor];
      solo.card = null;
      solo.status = "choose";
      solo.round += 1;
    },

    chooseSolo(kind) {
      if (this.solo?.status !== "choose") return;
      const picked = kind === "random" ? (Math.random() < 0.5 ? "truth" : "dare") : kind;
      if (this.solo?.level === "obhot" && this.solo.obhot?.pending) {
        this.solo.obhotShow = true;
        window.App.repaint();
        return;
      }
      const card = drawLocal(this.solo, picked);
      if (!card) {
        KG.toast("這一層還沒有題目");
        return;
      }
      const solo = this.solo;
      solo.card = card;
      solo.status = "card";
      solo.dare = null;
      card.raw = card.text;
      if (card.kind === "dare") {
        const dice = this.diceSettings();
        const pool = this.durationPool();
        solo.dare = {
          dice: { ...dice },
          target: dice.target ? this.pickDareTarget(solo) : null,
          duration: dice.duration ? pool[Math.floor(Math.random() * pool.length)] : "",
        };
        if (dice.target || dice.duration) {
          solo.status = "rolling";
          clearTimeout(dareTimer);
          const round = solo.round;
          dareTimer = setTimeout(() => {
            if (this.solo !== solo || this.mode !== "solo" || solo.round !== round || solo.status !== "rolling") return;
            solo.status = "card";
            if (window.App && document.body.dataset.mode === "tod-solo") App.repaint();
          }, window.Dice3D ? Dice3D.rollDuration() : 1000);
        }
      }
      card.text = this.personalize(card.raw, solo);
    },

    dareSummary(solo = this.solo) {
      const d = solo?.dare;
      if (!d) return "";
      const target = d.dice.target && d.target ? solo.current + " 對 " + d.target.label : solo.current;
      return target + (d.dice.duration && d.duration ? " · " + d.duration : "");
    },

    finishSolo(skipped) {
      const solo = this.solo;
      if (!solo || solo.status !== "card" || !solo.card) return false;
      if (!Array.isArray(solo.swapHistory)) solo.swapHistory = [];
      solo.swapHistory.push({
        round: solo.round, who: solo.dare ? this.dareSummary(solo) : solo.current,
        before: solo.card.text, after: "",
        label: (solo.card.kind === "dare" ? "大冒險" : "真心話") + "・" + (skipped ? "略過／罰喝" : "完成"),
        level: solo.card.level || solo.level, completed: true,
      });
      this.nextSolo();
      return true;
    },


    redrawSolo(silent) {
      const solo = this.solo;
      if (!solo || solo.status !== "card" || !solo.card) return false;
      const old = solo.card;
      const kind = old.kind || "truth";
      let next = null;
      if (solo.level === "obhot" && window.OBHotUI) {
        if (!solo.obhot) solo.obhot = OBHotCore.obhotCreate();
        const drawn = OBHotUI.redraw("truth", solo.obhot, kind, old.text, (t) => this.personalize(t, solo));
        if (drawn) next = { kind, text: drawn.text, level: solo.level, tier: drawn.tier };
      } else {
        const mine = window.MyDeck && MyDeck.truthPool(solo.level, kind);
        const DV = window.DeckVersions;
        const pool = mine || (DV && DV.isCustomId(solo.level) && (DV.find("truth", solo.level) || !(solo.level === "lv6" || solo.level === "lv7"))
          ? DV.truthPrompts(solo.level, kind)
          : TodDeck.todPrompts(solo.level, kind, solo.customDeck));
        const available = (pool || []).filter((item) => item.text && this.personalize(item.text, solo) !== old.text);
        const key = solo.level + ":" + kind;
        const used = solo.used[key] || [];
        let fresh = available.filter((item) => !used.includes(item.id));
        solo.reshuffled = false;
        if (!fresh.length && available.length) { fresh = available; solo.used[key] = []; solo.reshuffled = true; }
        if (fresh.length) {
          const item = fresh[Math.floor(Math.random() * fresh.length)];
          solo.used[key] = [...(solo.used[key] || []), item.id];
          next = { kind: item.kind || kind, text: item.text, level: solo.level };
        }
      }
      if (!next) {
        if (!silent) KG.toast("這個等級沒有其他可更換的題目");
        return false;
      }
      next.raw = next.text;
      next.text = this.personalize(next.raw, solo);
      solo.card = next;
      return true;
    },

    soloPlayHtml() {
      const solo = this.solo;
      const esc = KG.esc;
      const names = solo.names;
      const genders = solo.genders || [];
      const idx = solo.cursor >= 0 ? solo.cursor : Math.max(0, names.indexOf(solo.current));
      const gender = genders[idx] === 'F' ? 'F' : 'M';
      const choosing = solo.status === 'choose';
      const rolling = solo.status === 'rolling';
      const card = solo.status === 'card' && solo.card;
      const dare = !choosing && solo.card?.kind === 'dare' ? solo.dare : null;
      const dice = dare ? dare.dice : this.diceSettings();
      const avatar = '<span class="pm-avatar pm-avatar-lg is-' + (gender === 'F' ? 'f' : 'm') + '" data-testid="tod-avatar">' + esc([...String(solo.current || '').trim()][0] || '?') + '</span>';
      const slot = (side) => {
        const left = side === 0;
        const kind = left ? "truth" : "dare";
        const label = left ? "對象骰" : "時數骰";
        let classes = "pm-choice tod-slot is-" + kind;
        let state = "choose";
        let testid = left ? "tod-truth" : "tod-dare";
        let content;
        const choice = '<b>' + (left ? "真心話" : "大冒險") + '</b><span>' + (left ? "誠實回答一個問題" : "完成一個挑戰") + '</span>';
        if (choosing) {
          content = choice;
        } else if (dare) {
          const enabled = left ? dare.dice.target : dare.dice.duration;
          testid = left ? "tod-die-target" : "tod-die-duration";
          if (enabled) {
            state = "dice";
            classes += " tod-slot-dice d3-hot";
            const value = (left ? dare.target?.label : dare.duration) || "？";
            const options = left ? names.filter((_, i) => i !== idx) : this.durationPool();
            content = '<div class="tod-slot-content tod-die-content">'
              + '<b class="tod-die-label">' + label + '</b>'
              + (window.Dice3D
                ? Dice3D.dieHtml({ kind: "text", text: value, options, rolling, label: label + "：" + value })
                : '<span>' + esc(value) + '</span>')
              + '</div>';
          } else {
            state = "off";
            classes += " is-unselected";
            content = '<div class="tod-slot-content"><b>' + label + '</b><span>未使用</span></div>';
          }
        } else {
          const selected = solo.card?.kind !== "dare" && left;
          state = selected ? "selected" : "unselected";
          classes += selected ? " is-selected" : " is-unselected";
          testid = left ? "tod-selected-truth" : "tod-selected-dare";
          content = '<div class="tod-slot-content">' + choice + '</div>';
        }
        if (choosing) content = '<div class="tod-slot-content">' + content + '</div>';
        return '<button type="button" class="' + classes + '" data-keep="tod-slot-' + side + '" data-slot-state="' + state + '" data-testid="' + testid + '"'
          + (choosing ? ' data-action="tod-' + kind + '"' : ' aria-disabled="true" tabindex="-1"')
          + '>' + content + '</button>';
      };
      const area = '<div class="pm-choice-grid stable-tod-choices" data-keep="tod-choice-grid">' + slot(0) + slot(1) + '</div>';
      let summary;
      if (rolling) summary = '<p class="stable-summary">骰子決定中…</p>';
      else if (card && dare && (dare.dice.target || dare.dice.duration)) {
        const targetLine = dare.dice.target && dare.target ? solo.current + " 對 " + dare.target.label : solo.current;
        summary = '<p class="stable-summary pm-pair-note" data-testid="tod-dare-summary" title="' + esc(this.dareSummary(solo)) + '"><span class="stable-summary-text">' + esc(targetLine) + '</span>'
          + (dare.dice.duration && dare.duration ? '<span class="stable-summary-duration" data-testid="tod-duration"> · ' + esc(dare.duration) + '</span>' : '') + '</p>';
      } else {
        summary = '<p class="stable-summary">' + (card ? (solo.reshuffled ? '這一層抽完了，已經重新洗牌。' : solo.card.kind === 'dare' ? '大冒險' : '真心話') : '選一個：真心話或大冒險。') + '</p>';
      }
      const history = (solo.swapHistory || []).length > 0;
      return '<section class="screen pm-screen pm-play stable-play" data-stable-game="truth" data-keep="screen" data-state="' + solo.status + '" data-testid="tod-play">'
        + '<div class="pm-frame stable-frame" data-keep="frame" data-testid="stable-stage">'
        + '<div class="stable-heading"><h1 class="pm-court-title">這一輪輪到</h1></div>'
        + '<div class="stable-players" data-keep="players" data-testid="stable-players"><div class="stable-content stable-people"><div class="pm-court-grid"><span class="pm-person">' + avatar + '<span class="pm-person-name" data-testid="tod-current">' + esc(solo.current) + '</span></span></div></div></div>'
        + '<div class="stable-summary-slot">' + summary + '</div>'
        + '<div class="stable-dice stable-tod-area" data-keep="choices" data-testid="stable-choices">' + area + '</div>'
        + '<div class="stable-task pm-decree" data-keep="task" data-testid="' + (card ? 'tod-card' : 'stable-task') + '">' + TaskActions.controls("truth", Boolean(card) && !this.spinning) + '<div class="stable-task-scroll">'
        + (card ? '<p class="pm-decree-text">「' + esc(solo.card.text) + '」</p>' : '<p class="pm-decree-text stable-placeholder">' + (rolling ? '骰子決定中…' : '選擇真心話或大冒險抽題') + '</p>')
        + '</div><p class="partner-alt-note"' + (card ? ' data-testid="partner-alt-note"' : ' aria-hidden="true" style="visibility:hidden"') + '>⚠️ 若無法配合內容，可改與伴侶執行</p></div>'
        + '</div>'
        + '<button type="button" class="pm-btn pm-btn-primary pm-start stable-primary" data-keep="primary" data-stable-primary '
        + (card ? 'data-action="tod-done" data-testid="tod-done">下一輪'
          : rolling ? 'disabled data-testid="tod-rolling">擲骰中…'
          : 'data-action="tod-random" data-testid="tod-random"' + (choosing ? '' : ' disabled') + '>讓系統隨機幫我選') + '</button>'
        + '<div class="pm-court-links stable-secondary" data-keep="secondary">'
        + '<button type="button" class="pm-back-link pm-back-setup" data-action="tod-back-setup" data-testid="tod-back-setup">← 返回設定</button>'
        + '<button type="button" class="pm-back-link pm-history-link" data-action="task-history" data-game="truth" data-testid="tod-history"' + (history ? '' : ' disabled') + '>典籍回顧</button>'
        + '<button type="button" class="pm-back-link pm-skip-link" data-action="tod-skip" data-testid="tod-skip"' + (card ? '' : ' disabled') + '>略過／罰喝</button>'
        + '</div></section>';
    },

    html() {
      if (this.mode === "solo" && this.solo) return this.soloPlayHtml();
      if (this.mode === "online" && this.state) return this.onlineHtml();
      return this.menuHtml();
    },

    soloView() {
      const solo = this.solo;
      return {
        status: solo.status,
        pickMode: solo.pickMode,
        level: solo.level,
        round: solo.round,
        current: { nickname: solo.current },
        card: solo.card,
        reshuffled: solo.reshuffled,
        you: { isHost: true, isCurrent: true, nickname: solo.current },
        players: solo.names.map((name) => ({ nickname: name, connected: true })),
        customDeck: solo.customDeck,
      };
    },

    menuHtml() {
      return `<section class="screen" data-testid="tod-menu">
        <p class="eyebrow">真心話大冒險</p>
        <h1>下一題，誰來抽</h1>
        <p class="lede">隨機抽人或依序輪流。抽到的人自己選真心話、大冒險，或讓系統幫你選。</p>
        <p class="fine consent-note">不想做隨時可以略過或罰喝一杯。</p>
        <div class="stack">
          ${window.Visibility ? Visibility.item('truth:create', `<button type="button" class="btn btn-primary" data-action="tod-create">開一間房</button>`) : `<button type="button" class="btn btn-primary" data-action="tod-create">開一間房</button>`}
          ${window.Visibility ? Visibility.item('truth:join', `<button type="button" class="btn btn-ghost" data-action="tod-join">我有房間代碼</button>`) : `<button type="button" class="btn btn-ghost" data-action="tod-join">我有房間代碼</button>`}
          <button type="button" class="btn btn-ghost" data-action="tod-solo" data-testid="tod-solo">單機傳手機</button>
        </div>
        <button type="button" class="btn btn-ghost mydeck-entry" data-action="mydeck-open" data-game="truth" data-testid="mydeck-entry-truth">專屬題庫</button>
        <button type="button" class="btn btn-ghost" data-action="tod-editor" data-testid="tod-open-editor">編輯自訂題庫</button>
        <button type="button" class="text-btn" data-action="go-lobby">回派對大廳</button>
      </section>`;
    },

    setupHtml(kind) {
      const nick = window.App.nickname() || "阿光";
      const second = nick === "小雨" ? "阿光" : "小雨";
      if (kind === "solo") {
        return `<section class="screen" data-testid="tod-solo-setup">
          <p class="eyebrow">單機模式</p>
          <h1>誰在這支手機上</h1>
          <label class="field"><span class="field-label">玩家，一行一個</span>
            <textarea id="tod-names" rows="5">${KG.esc(nick)}\n${KG.esc(second)}\n豆子</textarea>
          </label>
          ${this.settingsHtml(window.App.todPick(), window.App.todLevel())}
          <button type="button" class="btn btn-primary" data-action="tod-solo-start" data-testid="tod-solo-start">開始</button>
          <button type="button" class="btn btn-ghost" data-action="tod-menu">返回</button>
        </section>`;
      }
      const invited = Boolean(window.App.joinCode());
      return `<section class="screen">
        <p class="eyebrow">${kind === "create" ? "開房間" : "加入房間"}</p>
        <h1>${kind === "create" ? "真心話開局" : "進這一局"}</h1>
        <form data-action="${kind === "create" ? "tod-create-room" : "tod-join-room"}" class="stack">
          ${kind === "join" ? `<label class="field"><span class="field-label">房間代碼</span>
            <input id="tod-code" class="code-input" name="code" maxlength="6" required value="${KG.esc(window.App.joinCode())}" /></label>` : ""}
          <label class="field"><span class="field-label">暱稱</span>
            <input id="nick-input" name="nickname" maxlength="12" required value="${nick}" /></label>
          <button type="submit" class="btn btn-primary" data-testid="${kind === "create" ? "tod-create-room" : "tod-join-room"}">${kind === "create" ? "建立房間" : "加入房間"}</button>
        </form>
        <button type="button" class="btn btn-ghost" data-action="tod-menu">返回</button>
      </section>`;
    },

    settingsHtml(mode, level) {
      const renderItem = (item) => (
        `<button type="button" class="level-btn heat-${item.heat} ${level === item.id ? "is-on" : ""}" data-action="tod-level" data-level="${item.id}"><b>${item.custom ? "自訂" : item.id === "obhot" ? "置頂" : "Lv" + item.heat}</b><span>${KG.esc(item.name)}</span></button>`
      );
      const picker = window.VersionOrder
        ? VersionOrder.levels("truth", window.DeckVersions ? DeckVersions.allLevels("truth") : TodDeck.todLevelMeta(loadDeck()), renderItem)
        : '<div class="level-picker" data-testid="tod-level-picker">' + TodDeck.todLevelMeta(loadDeck()).map(renderItem).join("") + '</div>';
      const manage = window.DeckVersions ? DeckVersions.manageHtml("truth") : "";
      return `${picker}${manage}
        <div class="btn-row">
          <button type="button" class="btn ${mode === "random" ? "btn-primary" : "btn-ghost"}" data-action="tod-mode" data-mode="random">隨機抽人</button>
          <button type="button" class="btn ${mode === "sequential" ? "btn-primary" : "btn-ghost"}" data-action="tod-mode" data-mode="sequential">依序輪流</button>
        </div>`;
    },

    onlineHtml() {
      const state = this.state;
      if (state.status === "lobby") {
        const chars = [...state.code];
        return `<section class="screen" data-testid="tod-lobby">
          <p class="eyebrow">真心話房間</p>
          <div class="code-row" data-testid="tod-code">${chars.map((ch) => `<span>${KG.esc(ch)}</span>`).join("")}</div>
          <div class="glass qr-wrap">
            <img alt="加入房間的 QR code" width="168" height="168" src="/rooms/${KG.esc(state.code)}/qr.svg?game=truth" />
          </div>
          ${state.you?.isHost ? this.settingsHtml(state.pickMode, state.level) : `<p class="fine">主持人選好等級和抽人方式後就會開始。</p>`}
          ${KG.roster(state.players, { hostControls: false })}
          <p class="fine">線上 ${state.connectedCount} 人 · 至少 2 人</p>
          ${state.you?.isHost ? `<button type="button" class="btn btn-primary" data-action="tod-start" data-testid="tod-start" ${state.connectedCount >= 2 ? "" : "disabled"}>開始</button>
            <button type="button" class="btn btn-ghost" data-action="tod-editor">編輯自訂題庫</button>` : ""}
          <button type="button" class="text-btn" data-action="tod-leave">離開房間</button>
        </section>`;
      }
      return this.playHtml(state, false);
    },

    playHtml(state, solo) {
      const current = this.spinning ? this.spinName : (state.current?.nickname || "");
      const canAct = solo || state.you?.isCurrent || state.you?.isHost;
      const levelName = (window.DeckVersions && DeckVersions.label("truth", state.level)) || TodDeck.todLevelMeta(state.customDeck || loadDeck()).find((item) => item.id === state.level)?.name || "";
      let body = "";
      if (state.status === "choose") {
        body = `<div class="stack">
          <button type="button" class="btn btn-primary" data-action="tod-truth" data-testid="tod-truth" ${canAct ? "" : "disabled"}>真心話</button>
          <button type="button" class="btn btn-ghost" data-action="tod-dare" data-testid="tod-dare" ${canAct ? "" : "disabled"}>大冒險</button>
          <button type="button" class="btn btn-ghost" data-action="tod-random" ${canAct ? "" : "disabled"}>隨機幫我選</button>
        </div>`;
      } else if (state.card) {
        body = `<section class="glass command-banner" data-testid="tod-card">
          <div class="banner-top"><span class="pill">${state.card.kind === "dare" ? "大冒險" : "真心話"}</span><span class="banner-kicker">${KG.esc(levelName)}</span></div>
          <p class="command-text">${KG.esc(state.card.text)}</p>
          <p class="partner-alt-note" data-testid="partner-alt-note">⚠️ 若無法配合內容，可改與伴侶執行</p>
        </section>
        ${state.reshuffled ? `<p class="fine">這一層抽完了，已經重新洗牌。</p>` : ""}
        <div class="stack">
          <button type="button" class="btn btn-ghost" data-action="tod-redraw" data-testid="tod-redraw" ${canAct ? "" : "disabled"}>換一題</button>
          <button type="button" class="btn btn-primary" data-action="tod-done" data-testid="tod-done" ${canAct ? "" : "disabled"}>完成！下一位</button>
          <button type="button" class="btn btn-ghost" data-action="tod-skip" data-testid="tod-skip" ${canAct ? "" : "disabled"}>略過／罰喝一杯</button>
        </div>`;
      }
      return `<section class="screen" data-testid="tod-play">
        <p class="eyebrow">第 ${state.round} 題 · ${state.pickMode === "sequential" ? "依序輪流" : "隨機抽人"}</p>
        <h1 data-testid="tod-current">${this.spinning ? "抽人中…" : KG.esc(current)}</h1>
        <p class="lede">${this.spinning ? "看看這次輪到誰。" : "輪到這個人選真心話或大冒險。"}</p>
        <p class="fine consent-note">不想做隨時可以略過或罰喝一杯。</p>
        ${body}
        <button type="button" class="text-btn" data-action="${solo ? "tod-menu" : "tod-leave"}">${solo ? "結束單機" : "離開房間"}</button>
      </section>`;
    },

    editorHtml(deck) {
      return `<section class="screen" data-testid="tod-editor">
        <p class="eyebrow">自訂 Lv6 / Lv7</p>
        <h1>自訂題庫</h1>
        <p class="lede">真心話和大冒險分開寫。存在這台手機，開房時同步給這一房。</p>
        ${deck.levels.map((level, index) => `
          <section class="glass editor-level">
            <label class="field"><span class="field-label">Lv${index + 6} 名稱</span>
              <input data-field="tod-level-name" data-level="${level.id}" maxlength="8" value="${KG.esc(level.name)}" /></label>
            ${["truths", "dares"].map((kind) => `
              <p class="field-label">${kind === "truths" ? "真心話" : "大冒險"}</p>
              ${level[kind].map((entry) => `<div class="entry-row">
                <input data-field="tod-entry" data-level="${level.id}" data-kind="${kind}" data-id="${KG.esc(entry.id)}" maxlength="120" value="${KG.esc(entry.text)}" />
                <button type="button" class="text-btn danger" data-action="tod-delete" data-level="${level.id}" data-kind="${kind}" data-id="${KG.esc(entry.id)}">刪除</button>
              </div>`).join("")}
              <input id="tod-new-${level.id}-${kind}" maxlength="120" placeholder="寫一題" />
              <button type="button" class="btn btn-ghost" data-action="tod-add" data-level="${level.id}" data-kind="${kind}">加入</button>
            `).join("")}
          </section>`).join("")}
        <button type="button" class="btn btn-primary" data-action="tod-save-deck" data-testid="tod-save-deck">儲存並同步</button>
        <button type="button" class="btn btn-ghost" data-action="tod-editor-back">返回</button>
      </section>`;
    },
  };

  window.Tod = Tod;
  window.TodStore = { loadDeck, saveDeck };
})();
