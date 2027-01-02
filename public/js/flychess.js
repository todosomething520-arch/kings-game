(() => {
  const BOARD_KEY = "flychess-boards-v2";
  const SESSION_KEY = "flychess-session";
  const COLORS = ["#ffc14d", "#6aa4ff", "#3dffb0", "#ff4d8d", "#c084fc", "#ff9f43", "#2ee6d6", "#f472b6", "#a3e635", "#e5e7eb"];
  const META_KEY = "flychess-players-meta-v1";
  const RULES_KEY = "flychess-pairing-rules-v1";
  function readJson(key) { try { return JSON.parse(localStorage.getItem(key) || "{}") || {}; } catch { return {}; } }
  function loadGenders(mode) { const v = readJson(META_KEY)[mode]; return Array.isArray(v) ? v : null; }
  function saveGenders(mode, genders) { const all = readJson(META_KEY); all[mode] = genders; localStorage.setItem(META_KEY, JSON.stringify(all)); }
  function loadPairingRules() { return FlyRules.normalizePairingRules(readJson(RULES_KEY)); }
  function savePairingRules(rules) { localStorage.setItem(RULES_KEY, JSON.stringify(FlyRules.normalizePairingRules(rules))); }
  function flexibleMode(mode) { return mode.category === "multi" || mode.category === "special" || mode.id === "private" || mode.id === "ktv"; }

  function loadBoards() {
    try { return JSON.parse(localStorage.getItem(BOARD_KEY) || "{}"); } catch { return {}; }
  }
  function saveBoards(boards) {
    localStorage.setItem(BOARD_KEY, JSON.stringify(boards));
  }
  function legacyKeys(mode) {
    const info = FlyRules.modeById(mode);
    return info.id === mode && Array.isArray(info.legacy) ? info.legacy : [];
  }
  let flyStoreReady = false;
  const SPECIAL_VERSIONS_KEY = "flychess-special-versions-v1";
  const DICE_TOGGLE_KEY = "flychess-dice-toggle-v1";
  function loadSpecialVersions() {
    if (flyStoreReady && Fly?.mode === "online" && Fly.state?.specialVersions && !Fly.state?.you?.isHost) {
      const remote = FlyRules.normalizeSpecialVersions(Fly.state.specialVersions);
      FlyRules.setSpecialVersions(remote);
      return remote;
    }
    let cfg = FlyRules.normalizeSpecialVersions(readJson(SPECIAL_VERSIONS_KEY));
    FlyRules.setSpecialVersions(cfg);
    return cfg;
  }
  function saveSpecialVersions(cfg) {
    const next = FlyRules.normalizeSpecialVersions(cfg);
    localStorage.setItem(SPECIAL_VERSIONS_KEY, JSON.stringify(next));
    FlyRules.setSpecialVersions(next);
    return next;
  }
  function loadDiceToggles() {
    return FlyRules.normalizeDiceToggles(readJson(DICE_TOGGLE_KEY));
  }
  function diceToggleFor(mode) {
    const all = loadDiceToggles();
    if (Object.hasOwn(all, mode)) return all[mode];
    const official = window.OfficialContent && OfficialContent.fly(mode);
    if (official && typeof official.dice === "boolean") return official.dice;
    return FlyRules.diceToggleFor(mode, all);
  }
  function saveDiceToggle(mode, on) {
    const all = loadDiceToggles();
    all[mode] = Boolean(on);
    localStorage.setItem(DICE_TOGGLE_KEY, JSON.stringify(all));
  }


  function boardFor(mode) {
    const mine = window.MyDeck && MyDeck.flyBoard && MyDeck.flyBoard(mode);
    if (mine) return mine;
    const all = loadBoards();
    if (all[mode]) return FlyRules.normalizeBoard(mode, all[mode]);
    const base = FlyRules.modeById(mode).baseMode;
    if (base && all[base]) return FlyRules.normalizeBoard(mode, all[base]);
    const info = FlyRules.modeById(mode);
    if (info.level === "custom") {
      for (const key of legacyKeys(mode)) {
        if (all[key]) return FlyRules.normalizeBoard(mode, all[key]);
      }
    }
    const official = window.OfficialContent && OfficialContent.fly(mode);
    if (official && Array.isArray(official.board)) return FlyRules.normalizeBoard(mode, official.board);
    return FlyRules.normalizeBoard(mode, null);
  }
  const NAME_KEY = "flychess-names-v1";
  function loadNames(mode) {
    let all = {};
    try { all = JSON.parse(localStorage.getItem(NAME_KEY) || "{}") || {}; } catch { all = {}; }
    if (Array.isArray(all[mode])) return all[mode].length ? all[mode] : null;
    for (const key of legacyKeys(mode)) {
      if (Array.isArray(all[key]) && all[key].length) return all[key];
    }
    return null;
  }
  function saveNames(mode, names) {
    const all = (() => { try { return JSON.parse(localStorage.getItem(NAME_KEY) || "{}"); } catch { return {}; } })();
    all[mode] = names;
    localStorage.setItem(NAME_KEY, JSON.stringify(all));
  }
  function clearNames(mode) {
    const all = (() => { try { return JSON.parse(localStorage.getItem(NAME_KEY) || "{}"); } catch { return {}; } })();
    if (legacyKeys(mode).length) all[mode] = [];
    else delete all[mode];
    localStorage.setItem(NAME_KEY, JSON.stringify(all));
  }

  const HOT_DICE_KEY = "flychess-hot-dice-v1";
  function officialPoolsFor(modeId) {
    const official = modeId && window.OfficialContent && OfficialContent.fly(modeId);
    return official && Array.isArray(official.pools) ? official.pools : null;
  }
  function loadHotPools(category) {
    const cat = category || "couple";
    let all = {};
    try { all = JSON.parse(localStorage.getItem(HOT_DICE_KEY) || "{}") || {}; } catch { all = {}; }
    const scope = arguments.length > 1 ? arguments[1] : null;
    if (scope && all["version:" + scope]) return FlyRules.normalizeHotPools(all["version:" + scope]);
    if (all[cat]) return FlyRules.normalizeHotPools(all[cat]);
    // Optional third argument: the mode/version id, so official per-version dice pools can apply.
    const official = officialPoolsFor(arguments.length > 2 && arguments[2] ? arguments[2] : scope);
    return FlyRules.normalizeHotPools(official || all[cat]);
  }
  const SPECIALS_KEY = "flychess-specials-v2";
  function loadSpecialsFor(modeId) {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(SPECIALS_KEY) || "{}") || {}; } catch { saved = {}; }
    if (Array.isArray(saved[modeId])) return FlyRules.normalizeSpecialList(saved[modeId], modeId);
    const mode = FlyRules.modeById(modeId);
    const base = mode.baseMode || mode.id;
    if (base !== modeId && Array.isArray(saved[base])) return FlyRules.normalizeSpecialList(saved[base], modeId);
    // migrate legacy category special punishments for 熱門 boards
    if (FlyRules.defaultSpecials(modeId).length) {
      let all = {};
      try { all = JSON.parse(localStorage.getItem(HOT_DICE_KEY) || "{}") || {}; } catch { all = {}; }
      const legacy = all[(mode.category || "couple") + "__special"];
      if (Array.isArray(legacy)) return FlyRules.normalizeSpecialList(legacy, modeId);
    }
    const official = window.OfficialContent && OfficialContent.fly(modeId);
    if (official && Array.isArray(official.specials)) return FlyRules.normalizeSpecialList(official.specials, modeId);
    return FlyRules.defaultSpecials(modeId);
  }
  function saveSpecialsFor(modeId, specials) {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(SPECIALS_KEY) || "{}") || {}; } catch { saved = {}; }
    saved[modeId] = FlyRules.normalizeSpecialList(specials, modeId);
    localStorage.setItem(SPECIALS_KEY, JSON.stringify(saved));
  }
  function loadSpecials(category) {
    const cat = category || "couple";
    let all = {};
    try { all = JSON.parse(localStorage.getItem(HOT_DICE_KEY) || "{}") || {}; } catch { all = {}; }
    return FlyRules.normalizeSpecialPunishments(all[cat + "__special"]);
  }
  function saveSpecials(category, specials) {
    const cat = category || "couple";
    let all = {};
    try { all = JSON.parse(localStorage.getItem(HOT_DICE_KEY) || "{}") || {}; } catch { all = {}; }
    all[cat + "__special"] = FlyRules.normalizeSpecialPunishments(specials);
    localStorage.setItem(HOT_DICE_KEY, JSON.stringify(all));
  }
  function saveVersionPools(id, pools) {
    let all = {};
    try { all = JSON.parse(localStorage.getItem(HOT_DICE_KEY) || "{}") || {}; } catch { all = {}; }
    all["version:" + id] = FlyRules.normalizeHotPools(pools);
    localStorage.setItem(HOT_DICE_KEY, JSON.stringify(all));
  }
  function loadVersionPools(id) {
    let all = {};
    try { all = JSON.parse(localStorage.getItem(HOT_DICE_KEY) || "{}") || {}; } catch { all = {}; }
    return all["version:" + id] ? FlyRules.normalizeHotPools(all["version:" + id]) : null;
  }
  function poolScope(modeId) {
    return FlyRules.isCustomSpecialVersionId(modeId) ? modeId : null;
  }
  function saveHotPools(category, pools) {
    const cat = category || "couple";
    let all = {};
    try { all = JSON.parse(localStorage.getItem(HOT_DICE_KEY) || "{}") || {}; } catch { all = {}; }
    all[cat] = FlyRules.normalizeHotPools(pools);
    localStorage.setItem(HOT_DICE_KEY, JSON.stringify(all));
  }
  function clearHotPools(category) {
    const cat = category || "couple";
    let all = {};
    try { all = JSON.parse(localStorage.getItem(HOT_DICE_KEY) || "{}") || {}; } catch { all = {}; }
    delete all[cat];
    localStorage.setItem(HOT_DICE_KEY, JSON.stringify(all));
  }

  const Fly = {
    socket: null,
    mode: null,
    solo: null,
    state: null,
    active: false,
    zoom: 1,
    editing: false,
    editCell: null,
    soundOn: localStorage.getItem("flychess-sound") !== "off",
    spinning: false,
    shownDice: 1,
    diceLanded: false,
    partnerSpin: false,
    hotEditorOpen: false,
    hotTierTab: 0,
    hotDraft: null,
    hotSpin: null,

    init(socket) {
      this.socket = socket;
      socket.on("fly:session", (session) => {
        localStorage.setItem(SESSION_KEY, JSON.stringify(session));
        this.active = true;
      });
      socket.on("fly:state", (state) => {
        if (!this.active) return;
        const prevGame = this.state?.game;
        const nextGame = state?.game;
        const hotChanged = Boolean(prevGame && nextGame && prevGame.status === "task" && nextGame.status === "task" && nextGame.task?.hotResult && JSON.stringify(prevGame.task?.hotResult || null) !== JSON.stringify(nextGame.task.hotResult));
        const rolledNow = Boolean(prevGame && nextGame && nextGame.lastMove && JSON.stringify(prevGame.lastMove || null) !== JSON.stringify(nextGame.lastMove));
        this.state = state;
        this.mode = "online";
        if (rolledNow && nextGame.lastMove?.dice) this.shownDice = nextGame.lastMove.dice;
        if (hotChanged && !this.hotSpin) {
          this.hotSpin = "all";
          clearTimeout(this.hotSpinTimer);
          this.hotSpinTimer = setTimeout(() => { this.hotSpin = null; window.App.repaint(); }, Dice3D.rollDuration(180));
        }
        if (rolledNow && !this.spinning) {
          this.spinning = true;
          clearTimeout(this.onlineSpinTimer);
          this.onlineSpinTimer = setTimeout(() => { this.spinning = false; this.paintDice(); }, Dice3D.rollDuration());
        }
        if (state?.specialVersions) FlyRules.setSpecialVersions(state.specialVersions);
        window.App.showFlyOnline();
      });
    },
    readSession() {
      try { return JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); } catch { return null; }
    },
    emit(event, payload = {}) {
      return new Promise((resolve) => {
        this.socket.emit(event, payload, (res) => resolve(res || { ok: false, error: "沒有回應" }));
      });
    },
    beep(freq = 520) {
      if (!this.soundOn || !window.App) return;
      window.App.blip(freq, 0.08);
    },
    facePips(face) {
      const pips = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
      return Array.from({ length: 9 }, (_, index) => `<i class="${(pips[face] || pips[1]).includes(index) ? "on" : ""}"></i>`).join("");
    },
    faceTurn(face) {
      const turns = {
        1: "rotateX(-22deg) rotateY(-32deg)",
        2: "rotateX(-22deg) rotateY(-122deg)",
        3: "rotateX(-112deg) rotateY(-32deg)",
        4: "rotateX(68deg) rotateY(-32deg)",
        5: "rotateX(-22deg) rotateY(58deg)",
        6: "rotateX(-22deg) rotateY(148deg)",
      };
      return turns[face] || turns[1];
    },
    diceHtml(face, rolling, landed, action, testid) {
      return '<button type="button" class="dice-3d ' + (rolling ? "is-rolling" : "") + " " + (landed ? "is-landed" : "") + '" data-action="' + action + '" data-testid="' + testid + '" data-face="' + face + '" aria-label="擲骰 ' + face + '">'
        + Dice3D.dieHtml({ kind: "pips", face, rolling })
        + '</button>';
    },
    spinTargets() {
      const all = [...document.querySelectorAll(".dice-3d")];
      if (this.partnerSpin) return all.filter((el) => el.dataset.action === "fly-partner");
      return all.filter((el) => el.dataset.action !== "fly-partner");
    },
    paintDice() {
      const targets = this.spinTargets();
      if (!targets.length) { window.App.repaint(); return; }
      for (const el of targets) {
        el.classList.toggle("is-landed", this.diceLanded && !this.partnerSpin);
        el.dataset.face = String(this.shownDice);
        const holder = el.querySelector(".d3-die");
        if (holder) holder.outerHTML = Dice3D.dieHtml({ kind: "pips", face: this.shownDice, rolling: this.spinning });
      }
    },
    diceSound() {
      const fly = this;
      return { on: () => fly.soundOn, blip: (f, d) => window.App && window.App.blip(f, d) };
    },
    playRoll(face, done) {
      if (this.spinning) return;
      this.spinning = true;
      this.diceLanded = false;
      this.shownDice = face;
      this.paintDice();
      this.beep(420);
      Dice3D.bounceTicks(this.diceSound(), 0, 3);
      setTimeout(() => {
        this.spinning = false;
        this.diceLanded = true;
        this.beep(760);
        this.paintDice();
        setTimeout(() => {
          this.diceLanded = false;
          for (const el of document.querySelectorAll(".dice-3d.is-landed")) el.classList.remove("is-landed");
        }, 650);
        done?.();
      }, Dice3D.rollDuration());
    },
    tokenHtml(player, active) {
      const mark = [...(player.nickname || "?")][0];
      return `<i class="fly-token ${active ? "is-active" : ""}" style="background:${COLORS[player.color % 10]}">${KG.esc(mark)}</i>`;
    },
    activeIndex(game) {
      if (game.status === "task" && Number.isInteger(game.lastMoverIndex)) return game.lastMoverIndex;
      return game.turn;
    },
    startLocal(modeId, shellOpts) {
      if (window.Visibility && Visibility.lockBlocked("fly:ver:" + modeId)) {
        Visibility.lockedToast();
        return;
      }
      const mode = FlyRules.modeById(modeId);
      let players;
      if (shellOpts && Array.isArray(shellOpts.players) && shellOpts.players.length >= 2) {
        players = shellOpts.players.map((p, index) => ({
          id: `p${index}`,
          nickname: p.name || ("玩家" + (index + 1)),
          gender: p.gender === "F" ? "F" : p.gender === "M" ? "M" : undefined,
        }));
      } else {
        const party = mode.id === "ktv" || mode.id === "classic" || mode.category === "special" || mode.category === "multi";
        const saved = loadNames(mode.id);
        let count = party ? 4 : mode.min;
        if (mode.id === "classic") count = 4;
        if (flexibleMode(mode) && Array.isArray(saved) && saved.length >= 2) count = Math.min(10, saved.length);
        players = Array.from({ length: count }, (_, index) => ({ id: `p${index}`, nickname: saved?.[index] || mode.defaults[index] || ("玩家" + (index + 1)) }));
        const genders = loadGenders(mode.id);
        players.forEach((player, index) => { if (genders?.[index]) player.gender = genders[index]; });
      }
      this.solo = {
        game: (() => { const g = FlyRules.createFlyGame(players, mode.id, boardFor(mode.id), 4, loadHotPools(mode.category, poolScope(mode.id), mode.id)); if (g.kind === "spiral") { FlyRules.setPairingRules(g, loadPairingRules()); g.diceOn = diceToggleFor(mode.id); } FlyRules.applySpecialPunishments(g, loadSpecialsFor(mode.id)); return g; })(),
        mode: mode.id,
      };
      if (mode.id === "obhot" && window.OBHotUI) {
        FlyRules.setObhotBoardTiers(this.solo.game, OBHotUI.tiers("flychess"));
        this.solo.game.diceOn = false;
      }
      this.mode = "solo";
      this.editing = mode.level === "custom";
      this.editCell = null;
      this.hotEditorOpen = false;
      this.hotDraft = null;
      this.hotSpin = null;
      if (shellOpts && shellOpts.skipWizard) this.wizardStep = 0;
    },
    game() {
      return this.mode === "solo" ? this.solo?.game : this.state?.game;
    },
    categoryPicker(selectedMode, pickAction) {
      const cats = FlyRules.FLY_CATEGORIES.filter((item) => item.id === "multi" || item.id === "special");
      const levels = FlyRules.FLY_LEVELS;
      const officialName = (id, fallback) => (window.OfficialContent && OfficialContent.flyName(id)) || fallback;
      const catId = this.category === "special" ? "special" : "multi";
      let cat = cats.find((item) => item.id === catId) || cats[0];
      if (window.Visibility && Visibility.blocked("fly:cat:" + cat.id)) {
        const available = cats.find((item) => !Visibility.blocked("fly:cat:" + item.id));
        if (available) { cat = available; this.category = available.id; }
        else {
          // Both categories are hidden; classic games may still be available.
          const onlyClassic = [["classic", "經典傳統飛行棋"], ["love", "戀愛版"], ["plus", "進階版"], ["pro", "高級版"]]
            .map(([id, name]) => Visibility.item("fly:legacy:" + id, '<button type="button" class="fly-legacy-btn" data-action="' + pickAction + '" data-mode="' + id + '" data-testid="fly-legacy-' + id + '">' + name + '</button>')).join("");
          return (onlyClassic ? '<div class="fly-legacy" data-testid="fly-legacy"><p>經典玩法</p><div>' + onlyClassic + '</div></div>' : "") + (onlyClassic ? "" : Visibility.preparing());
        }
      }
      const legacy = [
        ["classic", "經典傳統飛行棋"],
        ["love", "戀愛版"],
        ["plus", "進階版"],
        ["pro", "高級版"],
      ];
      const editing = Boolean(this.specialEdit);
      const cfg = loadSpecialVersions();
      const fixedRow = (id, icon, name, hint, testid) => editing
        ? '<div class="fly-version-edit is-fixed" data-testid="fly-version-edit-' + id + '"><span class="fly-version-fixed-name">' + icon + ' ' + KG.esc(name) + '</span><span class="fly-version-lock" data-testid="fly-version-lock-' + id + '">🔒 原始</span></div>'
        : '<button type="button" class="fly-level ' + (selectedMode === id ? "is-on" : "") + '" data-action="' + pickAction + '" data-mode="' + id + '" data-testid="' + testid + '"><span>' + icon + '</span><b>' + KG.esc(name) + '</b><small>' + KG.esc(hint) + '</small></button>';
      const builtinShareRow = (id, icon, name, hint, testid) => {
        const row = fixedRow(id, icon, name, hint, testid);
        if (!editing || !/-custom$/.test(id)) return row;
        return '<div class="fly-version-edit" data-testid="fly-version-edit-' + id + '"><input id="fly-version-name-' + id + '" class="fly-version-name" maxlength="12" value="' + KG.esc(name) + '" data-version-id="' + id + '" aria-label="版本名稱" data-testid="fly-version-name-' + id + '" /><button type="button" class="fly-version-mini" data-action="fly-share" data-mode="' + id + '" data-testid="fly-share-' + id + '">分享</button></div>';
      };
      const customRow = (v) => {
        if (!editing) return '<button type="button" class="fly-level ' + (selectedMode === v.id ? "is-on" : "") + '" data-action="' + pickAction + '" data-mode="' + v.id + '" data-testid="fly-version-' + v.id + '"><span>' + (v.emoji || "🎲") + '</span><b>' + KG.esc(v.name) + '</b><small>' + KG.esc(FlyRules.modeById(v.id).hint) + '</small></button>';
        const confirming = this.specialDeleteConfirm === v.id;
        return '<div class="fly-version-edit" data-testid="fly-version-edit-' + v.id + '">'
          + '<input id="fly-version-name-' + v.id + '" class="fly-version-name" maxlength="12" value="' + KG.esc(v.name) + '" data-version-id="' + v.id + '" aria-label="版本名稱" data-testid="fly-version-name-' + v.id + '" />'
          + '<button type="button" class="fly-version-mini" data-action="fly-share" data-mode="' + v.id + '" data-testid="fly-share-' + v.id + '">分享</button>'
          + (confirming ? '<span class="fly-version-confirm"><button type="button" class="fly-version-del is-yes" data-action="fly-version-delete-yes" data-id="' + v.id + '" data-testid="fly-version-delete-yes">確定刪除</button><button type="button" class="fly-version-mini" data-action="fly-version-delete-no">取消</button></span>'
            : '<button type="button" class="fly-version-del" data-action="fly-version-delete" data-id="' + v.id + '" data-testid="fly-version-delete-' + v.id + '">刪除</button>')
          + '</div>';
      };
      const levelEntry = (level) => {
        const id = cat.id + "-" + level.id;
        const name = officialName(id, level.name);
        return { id, name, custom: level.id === "custom", html: builtinShareRow(id, level.icon, name, level.hint, "fly-level-" + level.id) };
      };
      const customEntry = (v) => ({ id: v.id, name: v.name, custom: true, html: customRow(v) });
      let entries;
      if (cat.id === "special") {
        entries = FlyRules.specialVersionList(cfg).map((v) => {
          if (!v.builtin) return customEntry(v);
          const name = officialName(v.id, v.name);
          return { id: v.id, name, custom: false, html: fixedRow(v.id, v.emoji || "🎲", name, FlyRules.modeById(v.id).hint, "fly-version-" + v.id) };
        }).concat(levels.filter((level) => level.id === "mix" || level.id === "custom").map(levelEntry));
      } else {
        entries = levels.map(levelEntry).concat(FlyRules.multiVersionList(cfg).map(customEntry));
      }
      if (window.Visibility) entries = entries.map((e) => {
        if (e.custom) return e;
        const key = "fly:ver:" + e.id;
        return { ...e, html: Visibility.item(key, e.html), visibilityHidden: Visibility.blocked(key) };
      });
      if (window.OBHotCore) {
        const hotHtml = fixedRow("obhot", "🔥", "OB熱門精選", "置頂 · 從恥度 Lv1 開始，隨時可升級", "fly-level-obhot");
        entries.unshift({
          id: "obhot", name: "OB熱門精選", custom: false, pinned: true,
          html: window.Visibility ? Visibility.item("fly:ver:obhot", hotHtml) : hotHtml,
          visibilityHidden: Boolean(window.Visibility && Visibility.blocked("fly:ver:obhot")),
        });
      }

      const rows = window.VersionOrder ? VersionOrder.rows("flychess-" + cat.id, entries, editing) : entries.filter((e) => !e.visibilityHidden).map((e) => e.html).join("");
      const editTools = editing ? '<div class="fly-version-tools">'
          + '<div class="fly-version-add">'
            + '<input id="fly-version-new-name" maxlength="12" placeholder="新版本名稱" aria-label="新版本名稱" data-testid="fly-version-new-name" value="' + KG.esc(this.specialNewName || "") + '" />'
            + '<button type="button" class="fly-version-mini is-add" data-action="fly-version-add" data-testid="fly-version-add">＋新增版本</button>'
          + '</div>'
          + '<div class="fly-version-add fly-share-import">'
            + '<input id="fly-share-import-input" placeholder="貼上分享連結或分享碼" aria-label="匯入分享碼" data-testid="fly-share-import-input" />'
            + '<button type="button" class="fly-version-mini" data-action="fly-share-import" data-testid="fly-share-import">匯入分享碼</button>'
          + '</div>'
        + '</div>' : "";
      const levelsHtml = '<div class="fly-levels-head"><span>' + (cat.id === "special" ? "特殊版本" : "情趣版本") + '</span><button type="button" class="fly-version-mini" data-action="fly-version-edit-toggle" data-testid="fly-version-edit-toggle">' + (editing ? "完成" : "編輯版本") + '</button></div>'
        + '<div class="fly-levels ' + (editing ? "is-editing" : "") + '" data-testid="fly-levels">' + rows + '</div>' + editTools;
      return '<div class="fly-cats fly-cats-two" data-testid="fly-cats">'
          + cats.map((item) => (window.Visibility ? Visibility.item("fly:cat:" + item.id, '<button type="button" class="fly-cat ' + (item.id === cat.id ? "is-on" : "") + '" data-action="fly-cat" data-cat="' + item.id + '" data-testid="fly-cat-' + item.id + '"><span>' + item.icon + '</span><b>' + item.name + '</b><small>' + (item.min === item.max ? item.min + " 人" : item.min + "–" + item.max + " 人") + '</small></button>') : '<button type="button" class="fly-cat ' + (item.id === cat.id ? "is-on" : "") + '" data-action="fly-cat" data-cat="' + item.id + '" data-testid="fly-cat-' + item.id + '"><span>' + item.icon + '</span><b>' + item.name + '</b><small>' + (item.min === item.max ? item.min + " 人" : item.min + "–" + item.max + " 人") + '</small></button>')).join("")
        + '</div>'
        + '<p class="fly-cat-hint">' + cat.name + ' · ' + KG.esc(cat.hint) + '</p>'
        + levelsHtml
        + (cat.id === "special" ? '<div class="fly-legacy" data-testid="fly-legacy"><p>經典玩法</p><div>' + legacy.map(([id, name]) => (window.Visibility ? Visibility.item("fly:legacy:" + id, '<button type="button" class="fly-legacy-btn ' + (selectedMode === id ? "is-on" : "") + '" data-action="' + pickAction + '" data-mode="' + id + '" data-testid="fly-legacy-' + id + '">' + name + '</button>') : '<button type="button" class="fly-legacy-btn ' + (selectedMode === id ? "is-on" : "") + '" data-action="' + pickAction + '" data-mode="' + id + '" data-testid="fly-legacy-' + id + '">' + name + '</button>')).join("") + '</div></div>' : (window.Visibility ? Visibility.item("fly:legacy:classic", '<button type="button" class="fly-classic-link" data-action="' + pickAction + '" data-mode="classic" data-testid="fly-classic-link">經典傳統飛行棋</button>') : '<button type="button" class="fly-classic-link" data-action="' + pickAction + '" data-mode="classic" data-testid="fly-classic-link">經典傳統飛行棋</button>'));
    },
    shareHtml() {
      const share = this.sharePanel;
      const imp = this.shareImport;
      let html = "";
      if (share) {
        html += '<div class="fly-modal" data-testid="fly-share-modal"><div class="modal-card fly-share-card">'
          + '<h2>分享「' + KG.esc(share.name) + '」</h2>'
          + '<p class="fine">' + KG.esc(share.category === "multi" ? "情趣" : "特殊") + '・' + share.cells + ' 格・四骰' + (share.dice ? "開" : "關") + '。對方打開連結就能直接套用，不含玩家名字與性別。</p>'
          + '<textarea id="fly-share-link" class="fly-share-link" readonly rows="3" data-testid="fly-share-link">' + KG.esc(share.link) + '</textarea>'
          + '<div class="btn-row"><button type="button" class="btn btn-primary" data-action="fly-share-send" data-testid="fly-share-send">分享連結</button>'
          + '<button type="button" class="btn btn-ghost" data-action="fly-share-copy" data-testid="fly-share-copy">複製分享碼</button></div>'
          + '<button type="button" class="btn btn-ghost" data-action="fly-share-close">關閉</button>'
          + '</div></div>';
      }
      if (imp) {
        html += '<div class="fly-modal" data-testid="fly-share-import-modal"><div class="modal-card fly-share-card">';
        if (imp.error) {
          html += '<h2>無法匯入</h2><p class="fine" data-testid="fly-share-error">' + KG.esc(imp.error) + '</p>'
            + '<button type="button" class="btn btn-primary" data-action="fly-share-import-cancel" data-testid="fly-share-import-cancel">知道了</button>';
        } else {
          const d = imp.data;
          html += '<h2 data-testid="fly-share-import-title">匯入『' + KG.esc(d.name) + '』到 ' + (d.cat === "multi" ? "情趣" : "特殊") + '？</h2>'
            + '<p class="fine" data-testid="fly-share-import-preview">共 ' + d.board.length + ' 格・四骰' + (d.dice ? "開" : "關") + (d.pools ? "・含四骰清單設定" : "") + '</p>'
            + '<div class="btn-row"><button type="button" class="btn btn-primary" data-action="fly-share-import-yes" data-testid="fly-share-import-yes">匯入</button>'
            + '<button type="button" class="btn btn-ghost" data-action="fly-share-import-cancel" data-testid="fly-share-import-cancel">取消</button></div>';
        }
        html += '</div></div>';
      }
      return html;
    },
    menuHtml() {
      return `<section class="screen fly-home fly-lobby-pick" data-testid="fly-menu">${this.shareHtml()}
        <p class="eyebrow">飛行棋</p>
        <h1>選擇聯誼類別</h1>
        <p class="fine">僅限 18 歲以上。對方說停就停，不想做可略過或罰喝一杯。</p>
        ${this.categoryPicker(null, "fly-play")}
        <div class="fly-online-row">
          ${window.Visibility ? Visibility.item('flychess:create', `<button type="button" class="btn btn-primary" data-action="fly-create" data-testid="fly-create">線上開房</button>`) : `<button type="button" class="btn btn-primary" data-action="fly-create" data-testid="fly-create">線上開房</button>`}
          ${window.Visibility ? Visibility.item('flychess:join', `<button type="button" class="btn btn-ghost" data-action="fly-join">用房間代碼加入</button>`) : `<button type="button" class="btn btn-ghost" data-action="fly-join">用房間代碼加入</button>`}
        </div>
        <button type="button" class="text-btn" data-action="go-lobby">回派對大廳</button>
      </section>`;
    },
    setupHtml(kind) {
      const nick = KG.esc(window.App.nickname() || "");
      return `<section class="screen">
        <p class="eyebrow">${kind === "create" ? "線上開房" : "加入房間"}</p>
        <h1>飛行棋</h1>
        <form data-action="${kind === "create" ? "fly-create-room" : "fly-join-room"}" class="stack">
          ${kind === "join" ? `<label class="field"><span class="field-label">房間代碼</span><input id="fly-code" class="code-input" name="code" maxlength="6" required value="${KG.esc(window.App.joinCode())}" /></label>` : ""}
          <label class="field"><span class="field-label">暱稱</span><input id="nick-input" name="nickname" maxlength="12" required value="${nick}" /></label>
          <button type="submit" class="btn btn-primary">${kind === "create" ? "建立房間" : "加入房間"}</button>
        </form>
        <button type="button" class="btn btn-ghost" data-action="fly-menu">返回</button>
      </section>`;
    },
    lobbyHtml() {
      const state = this.state;
      return `<section class="screen" data-testid="fly-lobby">
        <p class="eyebrow">飛行棋房間</p>
        <div class="code-row">${[...state.code].map((ch) => `<span>${ch}</span>`).join("")}</div>
        <div class="glass qr-wrap"><img alt="加入房間的 QR code" width="168" height="168" src="/rooms/${KG.esc(state.code)}/qr.svg?game=flychess" /></div>
        ${state.you?.isHost ? this.categoryPicker(state.mode, "fly-mode") : `<p class="fine">主持人選的是 ${KG.esc(state.modeName)}</p>`}
        ${KG.roster(state.players, { hostControls: false })}
        ${state.you?.isHost ? `<button type="button" class="btn btn-primary" data-action="fly-start" data-testid="fly-start">開始</button>` : ""}
        <button type="button" class="text-btn" data-action="fly-leave">離開房間</button>
      </section>`;
    },
    topbar(game) {
      const mode = FlyRules.modeById(game.mode);
      return `<div class="fly-top">
        <button type="button" class="text-btn" data-action="fly-back">返回</button>
        <b>${KG.esc(mode.name)}</b>
        <span>
          <button type="button" class="text-btn" data-action="fly-restart" data-testid="fly-restart">重新開始</button>
          <span class="fly-menu-wrap">
            <button type="button" class="text-btn" data-action="fly-menu-toggle" data-testid="fly-settings">設定</button>
            ${this.settingsMenuOpen ? `<div class="fly-drop" data-testid="fly-settings-menu">
              <button type="button" data-review-open="flychess" data-testid="fly-review">分享心得</button>
              <button type="button" data-action="fly-names" data-testid="fly-menu-players">玩家設定</button>
              ${mode.tasks && game.kind === "spiral" && game.mode !== "obhot" ? `<button type="button" data-action="fly-dice-toggle" data-testid="fly-menu-dice-toggle">四骰：${FlyRules.diceActive(game) ? "開" : "關"}</button>` : ""}
              ${FlyRules.diceActive(game) ? `<button type="button" data-action="fly-hot-editor" data-testid="fly-menu-dice">四骰設定</button>` : ""}
              ${game.kind === "spiral" && Array.isArray(game.board) && (mode.tasks || FlyRules.isHotDiceMode(mode.id)) && game.mode !== "obhot" ? `<button type="button" data-action="fly-cells-editor" data-testid="fly-menu-cells">格子處罰設定</button>` : ""}
              ${FlyRules.isCustomSpecialVersionId(mode.id) || mode.level === "custom" ? `<button type="button" data-action="fly-share" data-mode="${mode.id}" data-testid="fly-menu-share">分享</button>` : ""}
              <button type="button" data-action="fly-settings" data-testid="fly-menu-sound">${this.soundOn === false ? "音效：關" : "音效：開"}</button>
            </div>` : ""}
          </span>
        </span>
      </div>`;
    },
    spiralHtml(game) {
      const path = FlyRules.gamePath(game);
      const hot = FlyRules.isHotDiceMode(game.mode);
      const cells = path.map((cell) => {
        const special = cell.kind === "special" ? cell.special : -1;
        const orig = cell.reg;
        const kind = special >= 0 ? "task" : FlyRules.specialKind(game.mode, orig, game.board);
        const info = special >= 0 ? { text: (game.specials[special] || {}).text || "", label: "" } : (game.board[orig] || { text: "", label: "" });
        const label = special >= 0 ? `⭐特別處罰${special + 1}` : (info.label || info.text);
        const num = special >= 0 ? "" : `<i class="cell-no">${orig + 1}</i>`;
        const active = this.activeIndex(game);
        const here = game.players.filter((player) => player.pos === cell.index);
        const tokens = here.map((player) => this.tokenHtml(player, game.players.indexOf(player) === active)).join("");
        const activeHere = here.some((player) => game.players.indexOf(player) === active);
        const tierCls = FlyRules.diceActive(game) && special < 0 ? `tier-${FlyRules.hotTierForCell(orig)}` : "";
        return `<button type="button" class="spiral-cell kind-${kind} ${tierCls} ${special >= 0 ? "is-milestone" : ""} ${activeHere ? "is-active-cell" : ""} ${(game.mode === "sm" || FlyRules.modeById(game.mode).baseMode === "sm") && kind === "back" ? "kind-purple" : ""}" style="grid-row:${cell.row + 1};grid-column:${cell.col + 1}" data-action="fly-cell" data-cell="${cell.index}" data-testid="fly-cell-${cell.index}">
          ${num}<span>${KG.esc(label)}</span>${tokens}
        </button>`;
      }).join("");
      return `<div class="spiral-wrap ${hot ? "is-hot-board" : ""}" style="transform:scale(${this.zoom})">
        <div class="spiral-board" data-testid="fly-spiral">${cells}
          <div class="fly-center-dice" data-testid="fly-center-dice">
            ${this.diceHtml(this.shownDice, this.spinning && !this.partnerSpin, this.diceLanded && !this.partnerSpin, "fly-roll", "fly-dice")}
            <button type="button" class="fly-center-roll" data-action="fly-roll" data-testid="fly-roll">擲骰</button>
          </div>
        </div>
      </div>`;
    },
    classicHtml(game) {
      const track = FlyRules.classicTrack();
      const cells = track.map((cell) => `<div class="ludo-cell color-${cell.color}" style="grid-row:${cell.row + 1};grid-column:${cell.col + 1}"></div>`).join("");
      const planes = game.players.flatMap((player) => player.planes.map((plane) => {
        const at = FlyRules.classicCoord(game, player.id, plane.id);
        if (!at) return "";
        const mine = game.status === "choose" && game.players[game.turn].id === player.id && game.choices?.includes(plane.id);
        const active = game.players[game.turn].id === player.id;
        return `<button type="button" class="ludo-plane ${mine ? "can-move" : ""} ${active ? "is-active" : ""}" style="grid-row:${at[0] + 1};grid-column:${at[1] + 1};background:${COLORS[player.color]}" data-action="fly-plane" data-plane="${plane.id}" data-testid="fly-plane-${player.id}-${plane.id}">✈</button>`;
      })).join("");
      const homes = game.players.flatMap((player) => (FlyRules.classicHome?.(player.color) || []).map((at, index) => `<div class="ludo-cell color-${player.color}" style="grid-row:${at[0] + 1};grid-column:${at[1] + 1}" data-home="${index}"></div>`)).join("");
      const hangars = game.players.map((player) => {
        const waiting = player.planes.filter((plane) => plane.steps < 0).map((plane) => `<button type="button" class="hangar-plane" data-action="fly-plane" data-plane="${plane.id}" style="background:${COLORS[player.color]}">✈</button>`).join("");
        return `<div class="hangar hangar-${player.color}"><b>${KG.esc(player.nickname)}</b><span>${player.planes.filter((plane) => plane.steps >= 56).length}/${player.planes.length}</span><div>${waiting}</div></div>`;
      }).join("");
      return `<div class="ludo-wrap" style="transform:scale(${this.zoom})"><div class="ludo-board" data-testid="fly-classic">${hangars}${cells}${homes}${planes}<div class="ludo-center">${this.diceHtml(this.shownDice, this.spinning, this.diceLanded, "fly-roll", "fly-dice")}</div></div></div>`;
    },
    bannerHtml(game) {
      if (game.status === "won") {
        const winner = game.players.find((player) => player.id === game.winnerId);
        return `<section class="glass fly-win" data-testid="fly-win"><h2>${KG.esc(winner?.nickname || "")} 贏了</h2></section>`;
      }
      if (game.status === "celebrate") {
        return `<section class="glass fly-win" data-testid="fly-celebrate"><h2>抵達終點</h2><button type="button" class="btn btn-primary" data-action="fly-done">看慶祝</button></section>`;
      }
      if (game.status !== "task" || !game.task) return "";
      const mode = FlyRules.modeById(game.mode);
      if (FlyRules.diceActive(game)) {
        const tier = FlyRules.diceTierForCell(game, game.task.cell);
        const tierInfo = FlyRules.HOT_TIERS[tier] || FlyRules.HOT_TIERS[0];
        const moverName = game.players.find((player) => player.id === game.task.playerId)?.nickname || game.task.playerName;
        const res = game.task.hotResult || null;
        const special = FlyRules.pathSpecialIndex(game, game.task.cell);
        const picked = game.task.punishMode === "chance" || game.task.punishMode === "destiny";
        const choosing = special < 0 && !picked;
        const modeKey = game.task.punishMode === "chance" ? "chance" : "destiny";
        const orig = FlyRules.pathRegularNumber(game, game.task.cell) - 1;
        const spinA = this.hotSpin === "all" || this.hotSpin === "action";
        const spinT = this.hotSpin === "all" || this.hotSpin === "target";
        const spinP = this.hotSpin === "all" || this.hotSpin === "part";
        const spinD = this.hotSpin === "all" || this.hotSpin === "duration";
        const rolling = Boolean(this.hotSpin);
        const hotDie = (which, label, value, face, spinning, testid) => {
          const tierPool = (game.hotPools && game.hotPools[tier]) || {};
          let options = [];
          if (which === "action") options = tierPool.actions || [];
          else if (which === "part") options = tierPool.parts || [];
          else if (which === "duration") options = tierPool.durations || [];
          else options = game.players.map((player) => player.nickname || "").filter(Boolean);
          const shown = value || "？";
          return '<button type="button" class="hot-die-card d3-hot ' + (spinning ? "is-tumbling" : (res ? "" : "is-idle")) + '" data-action="fly-hot-roll" data-which="' + which + '" data-testid="' + testid + '" aria-label="' + KG.esc(label + "：" + (value || "點我抽")) + '" title="' + KG.esc(label) + '">'
            + Dice3D.dieHtml({ kind: "text", text: shown, options, rolling: spinning, label: label + "：" + shown })
            + '</button>';
        };
        const targetDie = hotDie("target", "對象骰", res?.targetName, res?.targetFace, spinT, "hot-die-target");
        const durationDie = hotDie("duration", "時數骰", res?.duration, res?.durationFace, spinD, "hot-die-duration");
        const showChance = special < 0 && modeKey === "chance";
        const area = choosing
          ? '<div class="stable-dice stable-choice-area" data-testid="punish-switch">'
            + '<button type="button" class="punish-card" data-action="fly-punish-mode" data-mode="destiny" data-testid="punish-destiny"><b>✨ 天意</b><small>揭曉此格原始處罰＋對象＆時數骰</small></button>'
            + '<button type="button" class="punish-card" data-action="fly-punish-mode" data-mode="chance" data-testid="punish-chance"><b>🎲 機率</b><small>啟動四顆命運骰子隨機組合</small></button></div>'
          : showChance
            ? '<div class="hot-dice-grid stable-dice stable-four" data-testid="hot-dice-grid">'
              + hotDie("action", "動作骰", res?.action, res?.actionFace, spinA, "hot-die-action")
              + targetDie
              + hotDie("part", "部位骰", res?.part, res?.partFace, spinP, "hot-die-part")
              + durationDie + '</div>'
            : '<div class="hot-dice-grid stable-dice hot-dice-pair" data-testid="hot-dice-pair">' + targetDie + durationDie + '</div>';
        let primary;
        if (choosing) primary = '<button type="button" class="pm-btn pm-btn-primary stable-primary" data-stable-primary disabled>請選擇處罰方式</button>';
        else if (rolling) primary = '<button type="button" class="pm-btn pm-btn-primary stable-primary" data-stable-primary data-testid="hot-roll-all" disabled>擲骰中…</button>';
        else if (!res) primary = '<button type="button" class="pm-btn pm-btn-primary stable-primary hot-roll-btn" data-stable-primary data-action="fly-hot-roll" data-which="all" data-testid="hot-roll-all">' + (showChance ? "🎲 同時擲四顆骰子" : "🎲 擲對象＆時數骰") + '</button>';
        else primary = '<button type="button" class="pm-btn pm-btn-primary stable-primary" data-stable-primary data-action="fly-done" data-testid="fly-done">完成任務</button>';
        const secondary = res && !rolling
          ? '<button type="button" data-action="fly-hot-roll" data-which="all" data-testid="hot-roll-all">重新擲骰</button>'
          : '<button type="button" data-action="fly-done" data-testid="fly-done"' + (rolling ? " disabled" : "") + '>完成任務</button>';
        const summary = res && !rolling
          ? [res.targetName, res.duration].filter(Boolean).join(" · ")
          : (rolling ? "擲骰中…" : choosing ? "請選擇處罰方式" : "點擊下方按鈕擲骰，或單點任一骰子");
        const task = showChance
          ? '<p class="pm-decree-text ' + (res && !rolling ? "" : "stable-placeholder") + '" data-testid="hot-result">' + KG.esc(res && !rolling ? res.sentence : "擲骰後顯示處罰內容") + '</p>'
          : '<p class="pm-decree-text destiny-task" data-testid="destiny-task">' + KG.esc(choosing ? "選擇天意或機率，抽取處罰" : game.task.text) + '</p>'
            + (res && !rolling && res.sentence && res.sentence !== game.task.text ? '<p class="stable-extra" data-testid="hot-result">' + KG.esc(res.sentence) + '</p>' : "");
        return '<section class="fly-banner fly-hot-banner stable-fly ' + (special >= 0 ? "is-special-banner" : "") + (choosing ? " fly-choose-banner" : "") + '" data-testid="fly-banner"' + (choosing ? ' data-choose="1"' : "") + '>'
          + '<div class="stable-heading"><h1 class="pm-court-title">' + (special >= 0 ? "⭐ 特別處罰" : choosing ? "飛行棋處罰" : showChance ? "🎲 機率・四骰" : "✨ 天意") + '</h1>'
          + '</div>'
          + (this.mode === "solo"
            ? '<div class="stable-fly-person fly-person-controls" data-testid="fly-task-who">'
              + '<span class="fly-cell-info" data-testid="hot-tier-badge">第 ' + (orig + 1) + ' 格 · ' + KG.esc(tierInfo.name) + '</span>'
              + '<span class="fly-person-name">莊家：' + KG.esc(moverName) + '</span>'
              + '<button type="button" class="fly-popup-level" data-action="pm-bar-level" data-testid="fly-popup-level" aria-haspopup="dialog">更換等級 ⇅</button></div>'
            : '<div class="stable-fly-person" data-testid="fly-task-who">莊家：' + KG.esc(moverName) + '</div>')
          + '<div class="stable-summary-slot"><p class="stable-summary" title="' + KG.esc(summary) + '"><span class="stable-summary-text">' + KG.esc(summary) + '</span></p></div>'
          + area
          + '<div class="stable-task" data-testid="stable-task">' + (this.mode === "solo" ? TaskActions.controls("flychess", TaskActions.ready("flychess")) : "") + '<div class="stable-task-scroll" tabindex="0">' + task + '</div>'
          + '<p class="partner-alt-note" data-testid="partner-alt-note">⚠️ 若無法配合內容，可改與伴侶執行</p></div>'
          + primary
          + '<div class="stable-secondary stable-two">' + secondary
          + '<button type="button" data-action="fly-skip-task" data-testid="fly-skip-task"' + (rolling ? " disabled" : "") + '>略過／罰喝</button></div>'
          + '</section>';
      }
      const mover = game.players.find((player) => player.id === game.task.playerId)?.nickname || game.task.playerName;
      return '<section class="fly-banner stable-fly" data-testid="fly-banner">'
        + '<div class="stable-heading"><h1 class="pm-court-title">' + KG.esc(mode.banner || "任務") + '</h1></div>'
        + (this.mode === "solo"
          ? '<div class="stable-fly-person fly-person-controls" data-testid="fly-task-who"><span aria-hidden="true"></span><span class="fly-person-name">' + KG.esc(mover) + '</span><button type="button" class="fly-popup-level" data-action="pm-bar-level" data-testid="fly-popup-level" aria-haspopup="dialog">更換等級 ⇅</button></div>'
          : '<div class="stable-fly-person" data-testid="fly-task-who">' + KG.esc(mover) + '</div>')
        + '<div class="stable-summary-slot"><p class="stable-summary">對方說停就停</p></div>'
        + '<div class="stable-fly-middle">' + (FlyRules.hasPartnerDice(game.mode) ? this.partnerHtml(game, true) : '<span class="stable-fly-symbol" aria-hidden="true">✈️</span>') + '</div>'
        + '<div class="stable-task" data-testid="stable-task">' + (this.mode === "solo" ? TaskActions.controls("flychess", TaskActions.ready("flychess")) : "") + '<div class="stable-task-scroll" tabindex="0"><p class="pm-decree-text command-text">' + KG.esc(game.task.text) + '</p></div>'
        + '<p class="partner-alt-note" data-testid="partner-alt-note">⚠️ 若無法配合內容，可改與伴侶執行</p></div>'
        + '<button type="button" class="pm-btn pm-btn-primary stable-primary" data-stable-primary data-action="fly-done" data-testid="fly-done">完成任務</button>'
        + '<div class="stable-secondary stable-two"><button type="button" data-action="fly-skip-task" data-testid="fly-skip-task">略過／罰喝</button></div>'
        + '</section>';
    },
    bulkHtml() {
      if (!this.bulkOpen) return "";
      const game = this.game();
      if (!game || !Array.isArray(game.board)) return "";
      const text = FlyRules.formatBulkTasks(game.board, game.mode);
      return `<div class="fly-modal" data-testid="fly-bulk-modal">
        <div class="modal-card">
          <h2>批次編輯 50 格</h2>
          <p class="fine">一行一格，可寫 1. 開頭，也可以只貼 50 行。</p>
          <textarea id="fly-bulk-text" rows="12">${KG.esc(text)}</textarea>
          <div class="stack">
            <button type="button" class="btn btn-primary" data-action="fly-bulk-apply" data-testid="fly-bulk-apply">套用整盤</button>
            <button type="button" class="btn btn-ghost" data-action="fly-bulk-copy" data-testid="fly-bulk-copy">複製全部</button>
            <button type="button" class="btn btn-ghost" data-action="fly-bulk-reset">還原預設</button>
            <button type="button" class="btn btn-ghost" data-action="fly-bulk-close">取消</button>
          </div>
        </div>
      </div>`;
    },
    editHtml() {
      if (this.editCell == null) return "";
      const game = this.game();
      const cell = game?.board?.[this.editCell];
      if (!cell) return "";
      return `<div class="fly-modal" data-testid="fly-edit-modal">
        <div class="modal-card">
          <h2>修改第${this.editCell}格任務</h2>
          <label class="field"><span class="field-label">任務文案</span><textarea id="fly-cell-text" rows="3">${KG.esc(cell.text)}</textarea></label>
          <label class="field"><span class="field-label">格子短標，最多 8 字</span><input id="fly-cell-label" maxlength="8" value="${KG.esc(cell.label || "")}" /></label>
          <div class="btn-row">
            <button type="button" class="btn btn-primary" data-action="fly-cell-save" data-testid="fly-cell-save">確定</button>
            <button type="button" class="btn btn-ghost" data-action="fly-cell-reset">重置</button>
            <button type="button" class="btn btn-ghost" data-action="fly-cell-cancel">取消</button>
          </div>
        </div>
      </div>`;
    },
    partnerHtml(game, inBanner) {
      const result = game.partner?.empty ? FlyRules.NO_TARGET_HINT : (game.partner?.name ? `🎯 互動對象：${KG.esc(game.partner.name)}` : "還沒抽");
      const face = this.partnerSpin ? this.shownDice : (game.partner?.face || 1);
      return `<div class="partner-dice ${inBanner ? "in-banner" : ""}" data-testid="${inBanner ? "fly-partner-banner" : "fly-partner"}">
        ${this.diceHtml(face, this.partnerSpin, false, "fly-partner", inBanner ? "fly-partner-banner-roll" : "fly-partner-roll")}
        <b data-testid="${inBanner ? "fly-partner-banner-result" : "fly-partner-result"}">${result}</b>
      </div>`;
    },
    hotEditorHtml(game) {
      if (!this.hotEditorOpen || !FlyRules.diceActive(game)) return "";
      const pools = FlyRules.normalizeHotPools(this.hotDraft || game.hotPools);
      const tab = Math.min(3, Math.max(0, Number(this.hotTierTab) || 0));
      const specials = FlyRules.normalizeSpecialPunishments(this.hotSpecialDraft || game.specialPunishments);
      const tierInfo = FlyRules.HOT_TIERS[tab] || FlyRules.HOT_TIERS[0];
      const cur = pools[tab];
      const sug = FlyRules.hotSuggestionsForTier(tab);
      const field = (key, label, list, chips) => `<div class="hot-field" data-testid="fly-hot-field-${key}">
            <span class="field-label">${label}（一行一個，或用頓號／逗號分隔）</span>
            <textarea id="fly-hot-${key}" rows="2" data-testid="fly-hot-${key}">${KG.esc(list.join("\n"))}</textarea>
            <div class="hot-suggest" data-testid="fly-hot-suggest-${key}">
              <span class="hot-suggest-label">建議設定</span>
              ${chips.map((item) => `<button type="button" class="hot-chip ${list.includes(item) ? "is-on" : ""}" data-action="fly-hot-chip" data-key="${key}" data-item="${KG.esc(item)}" data-testid="fly-hot-chip-${key}">${KG.esc(item)}</button>`).join("")}
              <button type="button" class="hot-chip hot-chip-apply" data-action="fly-hot-apply-suggest" data-key="${key}" data-testid="fly-hot-apply-${key}">套用本段建議</button>
            </div>
          </div>`;
      return `<div class="fly-modal" data-testid="fly-hot-editor-modal">
        <div class="modal-card hot-editor-card">
          <h2>自訂四骰：動作・部位・時數</h2>
          <p class="fine">50 格分成 3 段（1–17、18–33、34–50），每段可獨立自訂。點建議設定可加入清單。</p>
          <div class="hot-tabs" data-testid="fly-hot-tabs">
            ${FlyRules.HOT_TIERS.map((t) => `<button type="button" class="hot-tab tier-${t.index} ${t.index === tab ? "is-on" : ""}" data-action="fly-hot-tab" data-tier="${t.index}" data-testid="fly-hot-tab-${t.index}"><b>${t.name}</b><small>${t.range.replace(" 格", "")}</small></button>`).join("")}
          </div>
          <div class="hot-editor-body">
          ${false ? `<p class="hot-tier-desc">⭐ 特別處罰（第17–18格 / 第32–33格中間）</p>
            <label class="hot-field"><span class="field-label">特別處罰 1（第 17–18 格中間）</span><textarea id="fly-special-0" rows="3" data-testid="fly-special-0">${KG.esc(specials[0])}</textarea></label>
            <label class="hot-field"><span class="field-label">特別處罰 2（第 32–33 格中間）</span><textarea id="fly-special-1" rows="3" data-testid="fly-special-1">${KG.esc(specials[1])}</textarea></label>` : `<p class="hot-tier-desc">${tierInfo.name}（${FlyRules.isHotDiceMode(game.mode) ? tierInfo.range : ["1–17 格", "18–33 格", "34–50 格"][tab]}）· ${tierInfo.subtitle}</p>
          ${field("actions", "動作清單", cur.actions, sug.actions)}
          ${field("parts", "部位清單", cur.parts, sug.parts)}
          ${field("durations", "時數清單（時間／次數）", cur.durations, sug.durations)}`}
          </div>
          ${this.hotResetConfirm ? `<div class="hot-reset-confirm" data-testid="fly-hot-reset-confirm">
            <p>確定要還原「${tab === 3 ? "⭐ 特別處罰" : (FlyRules.HOT_TIERS[tab]?.name || "本段")}」預設嗎？</p>
            <div class="hot-reset-confirm-btns">
              <button type="button" class="btn hot-reset-yes" data-action="fly-hot-reset-yes" data-testid="fly-hot-reset-yes">確定還原</button>
              <button type="button" class="btn btn-ghost" data-action="fly-hot-reset-no" data-testid="fly-hot-reset-no">取消</button>
            </div>
          </div>` : ""}
          <div class="hot-editor-btns">
            <button type="button" class="btn btn-primary" data-action="fly-hot-save" data-testid="fly-hot-save">儲存三段設定</button>
            <button type="button" class="btn btn-ghost" data-action="fly-hot-reset" data-testid="fly-hot-reset">${tab === 3 ? "還原特別處罰預設" : "還原本段預設"}</button>
          </div>
          <button type="button" class="btn btn-ghost" data-action="fly-hot-close" data-testid="fly-hot-close">取消</button>
        </div>
      </div>`;
    },
    namesHtml(game) {
      if (!this.namesOpen) return "";
      const mode = FlyRules.modeById(game.mode);
      const resize = game.kind === "spiral" && FlyRules.canResizePlayers(game.mode) && (this.mode === "solo" || this.state?.you?.isHost);
      const rules = FlyRules.normalizePairingRules(game.pairingRules);
      const box = (key, label) => `<label class="fly-rule"><input type="checkbox" id="fly-rule-${key}" data-testid="fly-rule-${key}" ${rules[key] ? "checked" : ""} /><span>${label}</span></label>`;
      return `<div class="fly-modal" data-testid="fly-names-modal">
        <div class="modal-card fly-players-card">
          <h2>玩家設定</h2>
          <p class="fine">名字與性別各自獨立設定，改完立刻套用。${resize ? "多人與特殊可自行增減，2–10 人。" : ""}</p>
          <div class="fly-player-rows">
            ${game.players.map((player, index) => `<div class="fly-player-row" data-testid="fly-player-row-${index}">
              <span class="fly-name-badge" style="background:${COLORS[player.color % 10]}"></span>
              <input id="fly-name-${index}" maxlength="12" value="${KG.esc(player.nickname)}" aria-label="玩家 ${index + 1} 名字" />
              <span class="fly-gender-toggle" role="group" aria-label="性別">
                <button type="button" class="fly-gender-btn is-m ${player.gender !== "F" ? "is-on" : ""}" data-action="fly-gender" data-index="${index}" data-gender="M" data-testid="fly-gender-m-${index}">♂ 男</button>
                <button type="button" class="fly-gender-btn is-f ${player.gender === "F" ? "is-on" : ""}" data-action="fly-gender" data-index="${index}" data-gender="F" data-testid="fly-gender-f-${index}">♀ 女</button>
              </span>
              ${resize && game.players.length > 2 ? `<button type="button" class="fly-remove-btn" data-action="fly-remove-player" data-index="${index}" data-testid="fly-remove-${index}" aria-label="移除 ${KG.esc(player.nickname)}">移除</button>` : ""}
            </div>`).join("")}
          </div>
          ${resize && game.players.length < 10 ? `<button type="button" class="btn btn-ghost fly-add-btn" data-action="fly-add-player" data-testid="fly-add-player">＋ 新增玩家（目前 ${game.players.length} 人）</button>` : ""}
          ${game.kind === "spiral" ? `<div class="fly-rules" data-testid="fly-rules">
            <p class="fly-rules-title">對象骰禁止配對</p>
            <div class="fly-rules-row">${box("forbidMM", "禁止男男")}${box("forbidMF", "禁止男女")}${box("forbidFF", "禁止女女")}</div>
          </div>
          <div class="fly-rules fly-multi-option" data-testid="fly-multi-option">
            <p class="fly-rules-title">多人選項</p>
            <div class="fly-rules-row">${box("multi", "允許多人")}</div>
            <p class="fly-multi-hint" data-testid="fly-multi-hint">打勾後對象骰可能骰出 兩位／三位／所有人</p>
          </div>` : ""}
          <div class="stack">
            <button type="button" class="btn btn-primary" data-action="fly-names-save" data-testid="fly-names-save">儲存設定</button>
            <button type="button" class="btn btn-ghost" data-action="fly-names-reset" data-testid="fly-names-reset">還原預設名字與性別</button>
            <button type="button" class="btn btn-ghost" data-action="fly-names-close">取消</button>
          </div>
        </div>
      </div>`;
    },
    logHtml(game) {
      const text = game.log || "";
      const hit = game.players.find((player) => text.startsWith(player.nickname));
      if (!hit) return KG.esc(text);
      return `<b>${KG.esc(hit.nickname)}</b>${KG.esc(text.slice(hit.nickname.length))}`;
    },
    playHtml() {
      const game = this.game();
      if (!game) return this.menuHtml();
      const current = game.players[game.turn];
      return `<section class="screen fly-play" data-testid="fly-play">
        ${this.topbar(game)}
        <div class="fly-players">${game.players.map((player) => `<button type="button" class="fly-chip ${game.turn === game.players.indexOf(player) ? "is-on" : ""}" data-action="fly-names" data-testid="fly-chip-${game.players.indexOf(player)}"><i style="background:${COLORS[player.color % 10]}"></i>${KG.esc(player.nickname)}${player.gender ? `<em class="fly-gender ${player.gender === "F" ? "is-f" : "is-m"}" data-testid="fly-gender-${game.players.indexOf(player)}">${player.gender === "F" ? "♀" : "♂"}</em>` : ""}</button>`).join("")}</div>
        <p class="fly-log" data-testid="fly-log">${this.logHtml(game)}</p>
        ${game.kind === "classic" ? this.classicHtml(game) : this.spiralHtml(game)}
        ${FlyRules.hasPartnerDice(game.mode) && !FlyRules.diceActive(game) ? this.partnerHtml(game, false) : ""}
        <p class="fly-turn">${game.status === "roll" ? `請 <b>${KG.esc(current.nickname)}</b> 擲骰` : ""}</p>
        ${game.kind === "classic" ? `<div class="btn-row">
          <button type="button" class="btn btn-primary" data-action="fly-roll" data-testid="fly-roll">擲骰</button>
          <button type="button" class="btn btn-ghost" data-action="fly-skip" data-testid="fly-skip">跳過</button>
        </div>` : ""}
        <div class="fly-zoom fly-zoom-inline">
          <button type="button" class="icon-btn" data-action="fly-zoom-out" aria-label="縮小">−</button>
          <button type="button" class="icon-btn" data-action="fly-zoom-in" aria-label="放大">+</button>
        </div>
        ${this.bannerHtml(game)}
        ${this.editHtml()}
        ${this.bulkHtml()}
        ${this.namesHtml(game)}
        ${this.hotEditorHtml(game)}
        ${this.cellsEditorHtml(game)}
        ${this.restartConfirm ? `<div class="fly-modal" data-testid="fly-restart-confirm"><div class="modal-card"><h2>確定要重新開始嗎？</h2><div class="btn-row"><button type="button" class="btn btn-primary" data-action="fly-restart-yes" data-testid="fly-restart-yes">確定重新開始</button><button type="button" class="btn btn-ghost" data-action="fly-restart-no">取消</button></div></div></div>` : ""}
      </section>`;
    },
    cellsEditorHtml(game) {
      if (!this.cellsEditorOpen || !game || game.kind !== "spiral" || !Array.isArray(game.board)) return "";
      const path = FlyRules.spiralPath(game.mode);
      const hot = FlyRules.isHotDiceMode(game.mode);
      const rows = game.board.map((cell, index) => {
        const special = hot ? FlyRules.hotSpecialIndex(index) : -1;
        const orig = hot ? FlyRules.hotOriginalIndex(index) : index;
        const title = special >= 0 ? "⭐特別處罰" + (special + 1) : "第 " + (orig + 1) + " 格";
        if (special >= 0) {
          return '<label class="fly-cell-row"><span>' + KG.esc(title) + '</span><textarea id="fly-board-' + index + '" rows="2" data-testid="fly-board-' + index + '">' + KG.esc(cell.text || "") + '</textarea></label>';
        }
        const effect = FlyRules.cellEffect(game.mode, index, cell);
        const moving = effect.kind !== "task";
        const steps = effect.steps || 1;
        const options = [["task","處罰"],["forward","前進"],["back","後退"],["reroll","重搖一次"]].map(([v,n]) => '<option value="' + v + '"' + (effect.kind === v ? " selected" : "") + '>' + n + '</option>').join("");
        const nums = [1,2,3,4,5,6].map(n => '<option value="' + n + '"' + (steps === n ? " selected" : "") + '>' + n + ' 格</option>').join("");
        return '<div class="fly-cell-row" data-cell-row="' + index + '" data-changed="0">'
          + '<div class="fly-cell-head"><label for="fly-board-' + index + '">' + KG.esc(title) + '</label>'
          + '<select id="fly-board-type-' + index + '" data-cell-type="' + index + '" data-testid="fly-cell-type-' + index + '" aria-label="' + KG.esc(title) + '類型">' + options + '</select>'
          + '<select id="fly-board-steps-' + index + '" class="fly-cell-steps" data-cell-steps="' + index + '" data-testid="fly-cell-steps-' + index + '" aria-label="' + KG.esc(title) + '格數"' + (effect.kind === "forward" || effect.kind === "back" ? "" : " hidden") + '>' + nums + '</select></div>'
          + '<textarea id="fly-board-' + index + '" rows="2" data-testid="fly-board-' + index + '" placeholder="輸入這格的處罰"' + (moving ? " hidden" : "") + '>' + KG.esc(cell.text || "") + '</textarea>'
          + '<div class="fly-cell-effect" id="fly-board-effect-' + index + '"' + (moving ? "" : " hidden") + '>' + KG.esc(moving ? FlyRules.effectLabel(effect.kind, effect.steps) : "") + '</div>'
          + '</div>';
      }).join("");
      return `<div class="fly-modal" data-testid="fly-cells-modal">
        <div class="modal-card fly-cells-card">
          <h2>格子處罰設定</h2>
          <p class="fine">每一格都可以直接改。共 ${game.board.length} 格。</p>
          <button type="button" class="btn btn-ghost fly-cells-bulk-open" data-action="fly-cells-bulk" data-testid="fly-cells-bulk">批次貼上／批次修改</button>
          <p class="fly-cells-status" id="fly-cells-status" data-testid="fly-cells-status" aria-live="polite" hidden></p>
          <div class="fly-cells-bulk-panel" id="fly-cells-bulk-panel" hidden>
            <p class="fine">一行一格，共 ${game.board.length} 格。可保留 1. 這樣的編號，也可以直接貼上文字。可寫「前進2格」「後退3格」「重搖一次」，其他內容會變成處罰。${this.wizardStep ? "按「開始遊戲」就會儲存修改。" : "按下方「儲存格子」就會儲存修改。"}</p>
            <textarea id="fly-cells-bulk-text" data-testid="fly-cells-bulk-text" rows="12" aria-label="批次修改格子處罰"></textarea>
          </div>
          <div class="fly-cell-list">${rows}</div>
          ${this.specialsEditorHtml(game)}
          <div class="btn-row">
            <button type="button" class="btn btn-primary" data-action="fly-cells-save" data-testid="fly-cells-save">儲存格子</button>
            
            <button type="button" class="btn btn-ghost" data-action="fly-cells-close">取消</button>
          </div>
        </div>
      </div>`;
    },
    specialsEditorHtml(game) {
      const list = this.specialsDraft || game.specials || [];
      const rows = list.map((sp, i) => {
        const opts = Array.from({ length: 49 }, (_, k) => '<option value="' + (k + 1) + '" ' + (sp.after === k + 1 ? "selected" : "") + '>' + (k + 1) + '</option>').join("");
        const del = this.specialDeleteConfirm === i
          ? '<button type="button" class="fly-version-mini is-danger" data-action="fly-special-del" data-index="' + i + '" data-testid="fly-special-del-yes-' + i + '">確定刪除？</button>'
          : '<button type="button" class="fly-version-mini" data-action="fly-special-del" data-index="' + i + '" data-testid="fly-special-del-' + i + '">刪除</button>';
        return '<div class="fly-special-row" data-testid="fly-special-row-' + i + '"><textarea id="fly-special-text-' + i + '" rows="2" maxlength="80" data-testid="fly-special-text-' + i + '">' + KG.esc(sp.text) + '</textarea>'
          + '<div class="fly-special-meta"><label>插在第 <select id="fly-special-after-' + i + '" data-testid="fly-special-after-' + i + '">' + opts + '</select> 格後</label>' + del + '</div></div>';
      }).join("");
      return '<section class="fly-specials-editor" data-testid="fly-specials-editor"><h3>⭐ 特別處罰（' + list.length + '）</h3>'
        + '<p class="fine">特別處罰是插在一般格子之間的額外格子，可以自行增減。</p>'
        + (rows || '<p class="fine">目前沒有特別處罰。</p>')
        + '<button type="button" class="btn btn-ghost" data-action="fly-special-add" data-testid="fly-special-add">＋新增特別處罰</button></section>';
    },
    diceSwitchHtml(game, where) {
      const on = FlyRules.diceActive(game);
      return '<div class="fly-dice-switch-row" data-testid="fly-dice-switch-row">'
          + '<span>啟用四骰（天意／機率）</span>'
          + '<button type="button" class="fly-switch ' + (on ? "is-on" : "") + '" role="switch" aria-checked="' + (on ? "true" : "false") + '" data-action="fly-dice-toggle" data-testid="fly-dice-switch-' + where + '"><i></i><b>' + (on ? "開" : "關") + '</b></button>'
        + '</div>';
    },
    wizardHtml() {
      const game = this.game();
      const mode = FlyRules.modeById(game.mode);
      const step = this.wizardStep;
      const hot = FlyRules.diceActive(game);
      let body = "";
      if (step === 1 || FlyRules.flyWizardSteps(game).length === 1) {
        const prev = this.namesOpen;
        this.namesOpen = true;
        body = this.namesHtml(game);
        this.namesOpen = prev;
      } else if (step === 2) {
        if (hot) {
          const prev = this.hotEditorOpen;
          this.hotEditorOpen = true;
          body = this.hotEditorHtml(game);
          this.hotEditorOpen = prev;
        } else {
          body = `<div class="fly-wizard-note" data-testid="fly-wizard-skip"><h2>四骰設定</h2><p>四骰目前是關閉的，踩到格子會直接顯示該格處罰。打開上方開關就能設定四骰。</p></div>`;
        }
        body = this.diceSwitchHtml(game, "wizard") + body;
      } else if (game.kind === "spiral" && Array.isArray(game.board)) {
        const prev = this.cellsEditorOpen;
        this.cellsEditorOpen = true;
        body = this.cellsEditorHtml(game);
        this.cellsEditorOpen = prev;
      }
      const steps = FlyRules.flyWizardSteps(game);
      const last = steps[steps.length - 1][0];
      if (last === 1) body += '<p class="fine" data-testid="fly-classic-note">經典傳統飛行棋使用競賽棋盤，不需要設定四骰或格子處罰。</p>';
      return `<section class="screen fly-wizard" data-testid="fly-wizard" data-step="${step}">
        <div class="fly-wizard-top">
          <button type="button" class="text-btn" data-action="fly-wizard-back" data-testid="fly-wizard-back">返回</button>
          <b>${KG.esc(mode.name)}</b>
        </div>
        <div class="fly-steps" data-testid="fly-steps">${steps.map(([n, label]) => `<span class="${n === step ? "is-on" : ""}">${label}</span>`).join("")}</div>
        <div class="fly-wizard-body">${body}</div>
        <div class="fly-wizard-nav">
          ${step > 1 ? `<button type="button" class="btn btn-ghost" data-action="fly-wizard-prev" data-testid="fly-wizard-prev">上一步</button>` : ""}
          ${step < last ? `<button type="button" class="btn btn-primary" data-action="fly-wizard-next" data-testid="fly-wizard-next">下一步</button>` : `<button type="button" class="btn btn-primary" data-action="fly-wizard-start" data-testid="fly-wizard-start">開始遊戲</button>`}
        </div>
      </section>`;
    },
    html() {
      if (window.Visibility && this.game() && !(this.mode === "online" && this.state?.status === "lobby")) {
        if (Visibility.blocked(Visibility.flyKeys(this.game().mode))) {
          return this.mode === "online" ? Visibility.preparing("fly-leave", "離開房間") : Visibility.preparing("fly-back", "返回");
        }
      }
      if (this.wizardStep && this.game() && !(this.mode === "online" && this.state?.status === "lobby")) return this.wizardHtml();
      if (this.mode === "online" && this.state?.status === "lobby") return this.lobbyHtml();
      if ((this.mode === "solo" || this.mode === "online") && this.game()) return this.playHtml();
      return this.menuHtml();
    },
  };

  window.Fly = Fly;
  flyStoreReady = true;
  window.FlyStore = { saveVersionPools, loadVersionPools, poolScope, loadSpecialVersions, saveSpecialVersions, loadDiceToggles, diceToggleFor, saveDiceToggle, loadGenders, saveGenders, loadPairingRules, savePairingRules, loadBoards, saveBoards, boardFor, loadNames, saveNames, clearNames, loadHotPools, saveHotPools, clearHotPools, loadSpecials, saveSpecials, loadSpecialsFor, saveSpecialsFor };
})();
