// Reusable, config-driven Game Shell, playmingle-style flow.
// Owns: game menu page (framed card, stacked buttons), separate 派對玩家設定 page
// (player count stepper, level chips, player rows with 男/女 chips), 遊戲說明, and the
// shared in-game chrome (minimal header + gear menu) used by every game's play screens.
// Each game registers metadata in lib/game-registry.js and attaches runtime hooks via GameShell.attach().
(() => {
  const PREFS_KEY = "party-flow-prefs-v1";
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const handlers = new Map();
  let activeGame = null;

  function loadAllPrefs() {
    try { return JSON.parse(localStorage.getItem(PREFS_KEY) || "{}") || {}; } catch { return {}; }
  }
  function saveAllPrefs(all) {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(all)); } catch { /* ignore */ }
  }

  function cfgFor(gameId) {
    return window.GameRegistry ? window.GameRegistry.byId(gameId) : null;
  }

  function visibleModes(cfg) {
    return (cfg.modes || []).filter((m) => !m.visKey || !window.Visibility || !Visibility.blocked(m.visKey));
  }

  const ordering = new Map();
  function customVersions(gameId) {
    if (gameId !== "balddice") return [];
    try {
      const live = window.Bald && window.Bald.qsetup;
      const saved = live || JSON.parse(localStorage.getItem("balddice-qingqu-v1") || "null");
      if (!saved || !Array.isArray(saved.versions)) return [];
      return saved.versions.filter((v) => v && typeof v.id === "string" && v.id.startsWith("bv-"));
    } catch { return []; }
  }
  function orderKey(gameId, level) {
    if (gameId === "kings" || gameId === "truth") return gameId;
    if (gameId === "balddice") return "balddice-qingqu";
    if (gameId === "flychess") return "flychess-" + (level.category === "special" || String(level.id).startsWith("special-") ? "special" : "multi");
    return "";
  }
  function isCustomLevel(level) {
    return Boolean(level && level.id !== "obhot" && !level.pinned && (level.custom || level.official === false));
  }
  function orderedLevels(gameId, list, register = false) {
    const V = window.VersionOrder;
    if (!V || !["kings", "truth", "flychess", "balddice"].includes(gameId)) return list;
    const groups = new Map();
    for (const l of list) {
      if (l.id === "obhot" || l.pinned) continue;
      const key = orderKey(gameId, l);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({ ...l, custom: isCustomLevel(l) });
    }
    const sorted = new Map();
    const pin = list.find((l) => l.id === "obhot" || l.pinned);
    for (const [key, group] of groups) {
      const entries = pin ? [{ ...pin, custom: false, pinned: true }, ...group] : group;
      if (register && V.register) {
        const visibility = entries.map((e) => ({ ...e, visibilityHidden: Boolean(e.visId && window.Visibility && Visibility.blocked(e.visId)) }));
        V.register(key, visibility);
      }
      const result = V.order(key, entries).filter((e) => !(e.id === "obhot" || e.pinned));
      sorted.set(key, result);
    }
    const offsets = new Map();
    return list.map((l) => {
      if (l.id === "obhot" || l.pinned) return l;
      const key = orderKey(gameId, l);
      const n = offsets.get(key) || 0;
      offsets.set(key, n + 1);
      return sorted.get(key)[n];
    });
  }

  function levelsFor(gameId, modeId, register = false) {
    const cfg = cfgFor(gameId);
    if (!cfg) return [];
    const mode = (cfg.modes || []).find((m) => m.id === modeId);
    if (mode && (mode.usesLevels === false || mode.id === "create" || mode.id === "join")) return [];
    const h = handlers.get(gameId);
    let list = h && typeof h.getLevels === "function" ? [...h.getLevels(modeId)] : [...(cfg.levels || [])];
    const pinned = (cfg.levels || []).find((l) => l.pinned);
    if (pinned) list = [pinned, ...list.filter((l) => l.id !== pinned.id)];
    list = orderedLevels(gameId, list, register);
    return list.filter((l) => {
      if (!l.visId || !window.Visibility) return true;
      return !Visibility.blocked(l.visId);
    });
  }

  let wrapOrder = (html) => html;
  function orderWrapper(gameId, levels) {
    let index = 0;
    return (html) => {
      const l = levels[index++];
      if (!l || !window.VersionOrder || !ordering.get(gameId) || !isCustomLevel(l)) return html;
      const key = orderKey(gameId, l);
      const group = levels.filter((x) => x.id === "obhot" || x.pinned || orderKey(gameId, x) === key);
      const i = group.findIndex((x) => x.id === l.id);
      const upDisabled = i <= 0 || group[i - 1].id === "obhot" || group[i - 1].pinned;
      const downDisabled = i < 0 || i === group.length - 1;
      const button = (dir, delta, text, disabled) => '<button type="button" class="version-move" data-action="version-move" data-shell-order="1" data-order-list="' + esc(key) + '" data-order-id="' + esc(l.id) + '" data-order-dir="' + delta + '" data-testid="version-' + dir + '-' + esc(key + "-" + l.id) + '" aria-label="' + (delta < 0 ? "上移 " : "下移 ") + esc(l.name) + '"' + (disabled ? " disabled" : "") + '>' + text + '</button>';
      return '<div class="shell-order-item" data-testid="shell-order-' + esc(l.id) + '">' + html + '<div class="shell-order-moves">' + button("up", -1, "↑ 上移", upDisabled) + button("down", 1, "↓ 下移", downDisabled) + '</div></div>';
    };
  }

  function isLevelLocked(level) {
    if (!level || !level.visId || !window.Visibility) return false;
    return Visibility.lockBlocked(level.visId);
  }

  // Same label everywhere: setup chips, play header chip, gear level list, 群臣就位 card.
  function levelLabel(gameId, levelId) {
    if (!levelId) return "";
    const list = levelsFor(gameId, "solo");
    const l = list.find((x) => String(x.id) === String(levelId))
      || (cfgFor(gameId)?.levels || []).find((x) => String(x.id) === String(levelId));
    if (!l) return "";
    if (l.id === "obhot" || l.pinned) return l.name || "OB熱門精選";
    const tag = l.tag || (l.custom || l.official === false ? (l.legacy ? "Lv" + l.heat : "自訂") : "Lv" + l.heat);
    return (tag ? tag + " " : "") + (l.name || "");
  }

  // 國王 follows the playmingle recording: count bubbles 2–8, default 4.
  function rangeFor(gameId, cfg) {
    if (gameId === "kings") return { min: 2, max: 8, def: 4, bubbles: true };
    return { min: cfg.players?.min || 2, max: cfg.players?.max || 10, def: cfg.players?.defaultCount || cfg.players?.min || 2, bubbles: false };
  }


  // 對象骰 / 時數骰 settings shared with 飛行棋 / 光頭骰子.
  const COURT_DICE_KEY = "party-court-dice-v1";
  function readJsonKey(key) { try { return JSON.parse(localStorage.getItem(key) || "{}") || {}; } catch { return {}; } }
  function pairingRules() {
    const raw = readJsonKey("flychess-pairing-rules-v1");
    return window.FlyRules ? FlyRules.normalizePairingRules(raw) : { forbidMM: Boolean(raw.forbidMM), forbidMF: Boolean(raw.forbidMF), forbidFF: Boolean(raw.forbidFF), multi: Boolean(raw.multi) };
  }
  function setPairingRule(key, on) {
    const next = { ...pairingRules(), [key]: Boolean(on) };
    localStorage.setItem("flychess-pairing-rules-v1", JSON.stringify(window.FlyRules ? FlyRules.normalizePairingRules(next) : next));
  }
  function courtDice(gameId) {
    const all = readJsonKey(COURT_DICE_KEY);
    const cur = all[gameId] || {};
    return { target: cur.target !== false, duration: cur.duration !== false };
  }
  function setCourtDice(gameId, key, on) {
    const all = readJsonKey(COURT_DICE_KEY);
    all[gameId] = { ...courtDice(gameId), [key]: Boolean(on) };
    localStorage.setItem(COURT_DICE_KEY, JSON.stringify(all));
  }
  function diceSettingsHtml(gameId) {
    if (gameId !== "kings" && gameId !== "truth") return "";
    const dice = courtDice(gameId);
    const rules = pairingRules();
    const box = (attr, key, label, on, testid) => '<label class="pm-check"><input type="checkbox" ' + attr + '="' + key + '" data-game="' + esc(gameId) + '"' + (on ? " checked" : "") + ' data-testid="' + testid + '" /><span>' + label + "</span></label>";
    return '<div class="pm-block pm-dice-settings" data-testid="shell-dice-settings">'
      + '<p class="pm-label">骰子</p><div class="pm-checks">'
      + box("data-court-dice", "target", "對象骰", dice.target, "shell-dice-target")
      + box("data-court-dice", "duration", "時數骰", dice.duration, "shell-dice-duration")
      + "</div>"
      + (dice.target ? '<p class="pm-label pm-sub">對象骰禁止配對</p><div class="pm-checks">'
        + box("data-pairing-rule", "forbidMM", "禁止男男", rules.forbidMM, "shell-rule-forbidMM")
        + box("data-pairing-rule", "forbidMF", "禁止男女", rules.forbidMF, "shell-rule-forbidMF")
        + box("data-pairing-rule", "forbidFF", "禁止女女", rules.forbidFF, "shell-rule-forbidFF")
        + '</div><p class="pm-label pm-sub">多人選項</p><div class="pm-checks">'
        + box("data-pairing-rule", "multi", "允許多人", rules.multi, "shell-rule-multi")
        + '</div><p class="pm-note pm-note-left">打勾後對象骰可能骰出 兩位／三位／所有人</p>' : "")
      + "</div>";
  }

  function defaultPlayers(cfg, gameId) {
    const count = gameId ? rangeFor(gameId, cfg).def : (cfg.players?.defaultCount || cfg.players?.min || 2);
    const defaults = cfg.players?.defaults || [];
    const nick = window.App && App.nickname ? App.nickname() : "";
    const out = [];
    for (let i = 0; i < count; i += 1) {
      out.push({
        name: i === 0 && nick ? nick : (defaults[i] || ("玩家 " + (i + 1))),
        gender: i % 2 === 0 ? "M" : "F",
      });
    }
    return out;
  }

  function getPrefs(gameId) {
    const cfg = cfgFor(gameId);
    if (!cfg) return {};
    const all = loadAllPrefs();
    const cur = all[gameId] || {};
    const modes = visibleModes(cfg);
    // Online rooms are started from the menu; the setup page is always for one shared phone.
    const local = modes.filter((m) => m.id !== "create" && m.id !== "join");
    const modeId = local.some((m) => m.id === cur.mode) ? cur.mode : (local[0] && local[0].id) || "solo";
    const levels = levelsFor(gameId, modeId);
    let levelId = cur.level;
    const picked = levels.find((l) => l.id === levelId);
    if (!picked || isLevelLocked(picked)) {
      // Keep the previous default level for first-time players; the pinned collection is opt-in.
      const firstOpen = levels.find((l) => !l.pinned && !isCustomLevel(l) && !isLevelLocked(l))
        || levels.find((l) => !l.pinned && !isLevelLocked(l)) || levels.find((l) => !isLevelLocked(l));
      levelId = firstOpen ? firstOpen.id : (levels[0] ? levels[0].id : "");
    }
    const { min, max } = rangeFor(gameId, cfg);
    const defaults = cfg.players?.defaults || [];
    const players = Array.isArray(cur.players) && cur.players.length >= min
      ? cur.players.slice(0, max).map((p, i) => ({
          name: String(p?.name ?? defaults[i] ?? ("玩家 " + (i + 1))).slice(0, 12),
          gender: p?.gender === "F" ? "F" : "M",
        }))
      : defaultPlayers(cfg, gameId);
    return {
      mode: modeId,
      level: levelId,
      players,
      hintDismissed: Boolean(cur.hintDismissed),
    };
  }

  function patchPrefs(gameId, patch) {
    const all = loadAllPrefs();
    all[gameId] = { ...getPrefs(gameId), ...patch };
    saveAllPrefs(all);
    return all[gameId];
  }

  function attach(gameId, runtime) {
    handlers.set(gameId, runtime || {});
  }

  function repaint(resetScroll = false) {
    if (window.App && App.repaint) App.repaint();
    if (resetScroll) window.scrollTo(0, 0);
  }

  const ICONS = {
    kings: '<svg viewBox="0 0 64 48" aria-hidden="true"><path fill="currentColor" d="M6 40 12 16l12 12L32 6l8 22 12-12 6 24H6Z"/><path fill="currentColor" d="M8 40h48v5a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3v-5Z"/></svg>',
    truth: '<svg viewBox="0 0 64 40" aria-hidden="true"><path fill="currentColor" d="M32 10C26 2 8 2 6 16c-2 12 10 18 26 8 16 10 28 4 26-8C56 2 38 2 32 10Zm-14 2c4 0 7 3 7 7 0 1-3-2-7-2s-7 3-7 2c0-4 3-7 7-7Zm28 0c4 0 7 3 7 7 0 1-3-2-7-2s-7 3-7 2c0-4 3-7 7-7Z"/></svg>',
    flychess: '<svg viewBox="0 0 64 64" aria-hidden="true"><path fill="currentColor" d="M32 4 60 32 32 60 4 32Z"/><circle cx="32" cy="32" r="9" fill="#1a0d24"/></svg>',
    balddice: '<svg viewBox="0 0 64 64" aria-hidden="true"><rect x="6" y="6" width="52" height="52" rx="12" fill="currentColor"/><circle cx="32" cy="32" r="8" fill="#1a0d24"/></svg>',
  };
  function iconFor(gameId) {
    return '<span class="pm-icon" aria-hidden="true">' + (ICONS[gameId] || ICONS.kings) + "</span>";
  }

  function menuHtml(gameId) {
    const cfg = cfgFor(gameId);
    if (!cfg) return "";
    const h = handlers.get(gameId) || {};
    const createMode = (cfg.modes || []).find((m) => m.id === "create");
    const joinMode = (cfg.modes || []).find((m) => m.id === "join");
    const onlineBtns = [];
    if (createMode) {
      const btn = '<button type="button" class="pm-btn" data-action="' + esc(h.createAction || "shell-online-create") + '" data-game="' + esc(gameId) + '" data-testid="shell-create-' + esc(gameId) + '">線上開房</button>';
      onlineBtns.push(window.Visibility && createMode.visKey ? Visibility.item(createMode.visKey, btn) : btn);
    }
    if (joinMode) {
      const btn = '<button type="button" class="pm-btn" data-action="' + esc(h.joinAction || "shell-online-join") + '" data-game="' + esc(gameId) + '" data-testid="shell-join-' + esc(gameId) + '">加入房間</button>';
      onlineBtns.push(window.Visibility && joinMode.visKey ? Visibility.item(joinMode.visKey, btn) : btn);
    }
    const lines = Array.isArray(cfg.menuLines) && cfg.menuLines.length ? cfg.menuLines : [cfg.lede || ""];
    const extra = typeof h.extraMenuHtml === "function" ? h.extraMenuHtml() : "";
    return '<section class="screen pm-screen pm-menu" data-testid="shell-menu-' + esc(gameId) + '">'
      + (window.Visibility ? Visibility.notice("game:" + gameId) : "")
      + '<div class="pm-frame pm-menu-card">'
      + iconFor(gameId)
      + '<p class="pm-kicker">' + esc(cfg.eyebrow || "OB-PARTY GAME") + '</p>'
      + '<h1 class="pm-title">' + esc(cfg.name) + '</h1>'
      + '<div class="pm-tagline" data-testid="shell-tagline-' + esc(gameId) + '">' + lines.map((t) => "<p>" + esc(t) + "</p>").join("") + "</div>"
      + '<div class="pm-menu-actions">'
      + '<button type="button" class="pm-btn pm-btn-primary" data-action="shell-open-setup" data-game="' + esc(gameId) + '" data-testid="shell-start-' + esc(gameId) + '">開始派對</button>'
      + '<button type="button" class="pm-btn mydeck-entry" data-action="mydeck-open" data-game="' + esc(gameId) + '" data-testid="mydeck-entry-' + esc(gameId) + '">專屬題庫</button>'
      + '<button type="button" class="pm-btn" data-action="shell-rules" data-game="' + esc(gameId) + '" data-testid="shell-rules-' + esc(gameId) + '">遊戲說明</button>'
      + (onlineBtns.filter(Boolean).length ? '<div class="pm-online-row">' + onlineBtns.filter(Boolean).join("") + "</div>" : "")
      + (window.OBReviews ? window.OBReviews.entry(gameId) : "")
      + '<button type="button" class="pm-back-link" data-action="go-lobby" data-testid="shell-home-' + esc(gameId) + '">← 返回首頁</button>'
      + "</div></div>"
      + extra
      + "</section>";
  }

  function heatBars(l) {
    if (l.id === "obhot" || l.pinned) return '<span class="pm-heat is-hot" aria-hidden="true">🔥</span>';
    const n = Math.max(1, Math.min(5, Number(l.heat) || 1));
    let s = '<span class="pm-heat" aria-hidden="true">';
    for (let i = 1; i <= 5; i += 1) s += '<i class="' + (i <= n ? "on" : "") + '"></i>';
    return s + "</span>";
  }

  function levelChip(gameId, l, prefs) {
    const locked = isLevelLocked(l);
    const adminLocked = !locked && l.visId && window.Visibility && Visibility.isAdmin() && Visibility.isLocked(l.visId);
    const on = !locked && prefs.level === l.id;
    const pinned = l.id === "obhot" || l.pinned;
    const tag = pinned ? "置頂" : (l.tag || (isCustomLevel(l) ? (l.legacy ? "Lv" + l.heat : "自訂") : "Lv" + l.heat));
    return '<button type="button" class="pm-level' + (pinned ? " is-pinned" : "") + (on ? " is-on" : "") + (locked ? " is-locked" : "") + '"'
      + ' data-action="shell-pick-level" data-game="' + esc(gameId) + '" data-level="' + esc(l.id) + '" data-locked="' + (locked ? "1" : "0") + '"'
      + ' aria-pressed="' + on + '" data-testid="shell-level-' + esc(l.id) + '">'
      + '<span class="pm-level-tag">' + esc(tag) + "</span>"
      + '<span class="pm-level-name">' + esc(l.name) + (locked ? ' <span class="pm-lock" data-testid="shell-lock-' + esc(l.id) + '">🔒</span>' : adminLocked ? ' <span class="pm-lock">🔒</span>' : "") + "</span>"
      + heatBars(l)
      + "</button>";
  }

  function setupHtml(gameId) {
    const cfg = cfgFor(gameId);
    if (!cfg) return "";
    const prefs = getPrefs(gameId);
    const modes = visibleModes(cfg).filter((m) => m.id !== "create" && m.id !== "join");
    const currentMode = modes.find((m) => m.id === prefs.mode) || modes[0];
    const usesLevels = Boolean(cfg.hasLevels) && (!currentMode || currentMode.usesLevels !== false);
    const levels = usesLevels ? levelsFor(gameId, prefs.mode, true) : [];
    const showPlayers = !currentMode || (currentMode.usesPlayers !== false && currentMode.id !== "free");
    const range = rangeFor(gameId, cfg);
    const min = range.min;
    const max = range.max;
    const count = prefs.players.length;

    wrapOrder = orderWrapper(gameId, levels);
    const modeSection = modes.length > 1
      ? '<div class="pm-block" data-testid="shell-modes"><p class="pm-label">玩法</p><div class="pm-modes">'
        + modes.map((m) => '<button type="button" class="pm-mode' + (prefs.mode === m.id ? " is-on" : "") + '" data-action="shell-pick-mode" data-game="' + esc(gameId) + '" data-mode="' + esc(m.id) + '" data-testid="shell-mode-' + esc(m.id) + '">' + esc(m.label) + "</button>").join("")
        + "</div></div>"
      : "";

    const stepper = '<div class="pm-stepper" role="group" aria-label="玩家人數">'
        + '<button type="button" class="pm-step" data-action="shell-player-step" data-game="' + esc(gameId) + '" data-delta="-1" data-testid="shell-count-minus" aria-label="減少人數"' + (count <= min ? " disabled" : "") + ">−</button>"
        + '<span class="pm-step-value" data-testid="shell-count-value">' + count + "</span>"
        + '<button type="button" class="pm-step" data-action="shell-player-step" data-game="' + esc(gameId) + '" data-delta="1" data-testid="shell-count-plus" aria-label="增加人數"' + (count >= max ? " disabled" : "") + ">＋</button>"
        + "</div>";
    let bubbles = '<div class="pm-bubbles" role="group" aria-label="玩家人數" data-testid="shell-count-bubbles">';
    for (let n = min; n <= max; n += 1) {
      bubbles += '<button type="button" class="pm-bubble' + (n === count ? " is-on" : "") + '" data-action="shell-player-count" data-game="' + esc(gameId) + '" data-count="' + n + '" aria-pressed="' + (n === count) + '" data-testid="shell-count-' + n + '">' + n + "</button>";
    }
    bubbles += "</div>";
    const countBlock = showPlayers
      ? '<div class="pm-block" data-testid="shell-players-count"><p class="pm-label' + (range.bubbles ? "" : "") + '">人數</p>'
        + (range.bubbles ? bubbles : stepper)
        + '<p class="pm-range">' + min + "–" + max + " 人</p></div>"
      : "";

    const levelSection = usesLevels
      ? '<div class="pm-block" data-testid="shell-levels"><div class="pm-block-head"><p class="pm-label">題庫難度</p>'
        + '<button type="button" class="pm-mini" data-action="mydeck-open" data-game="' + esc(gameId) + '" data-level="' + esc(prefs.level) + '" data-testid="shell-edit-deck">專屬題庫</button></div>'
        + (window.VersionOrder && levels.some(isCustomLevel) ? '<button type="button" class="pm-mini pm-order-toggle" data-action="shell-order-toggle" data-game="' + esc(gameId) + '" aria-pressed="' + Boolean(ordering.get(gameId)) + '" data-testid="shell-order-toggle">' + (ordering.get(gameId) ? "完成排序" : "調整自訂版本順序") + "</button>" : "")
        + '<div class="pm-levels">' + levels.map((l) => levelChip(gameId, l, prefs)).map(wrapOrder).join("") + "</div>"
        + (levels.some((l) => isLevelLocked(l)) ? '<p class="pm-note" data-testid="shell-lock-note">🔒 標示上鎖的等級即將開放解鎖，可先選其他等級開始。</p>' : "")
        + "</div>"
      : "";

    const playerSection = showPlayers
      ? '<div class="pm-block" data-testid="shell-players"><p class="pm-label pm-label-center">名冊</p>'
        + '<div class="pm-roster">'
        + prefs.players.map((p, i) => '<div class="pm-player">'
          + '<span class="pm-avatar is-' + (p.gender === "F" ? "f" : "m") + '" aria-hidden="true">' + esc([...String(p.name || "").trim()][0] || String(i + 1)) + "</span>"
          + '<input type="text" class="pm-player-input" maxlength="12" value="' + esc(p.name) + '" placeholder="玩家 ' + (i + 1) + ' 的名字…" aria-label="玩家 ' + (i + 1) + ' 名字" data-shell-name="' + i + '" data-game="' + esc(gameId) + '" data-testid="shell-player-' + i + '" />'
          + (gameId === "kings"
            ? '<select class="pm-gender-select is-' + (p.gender === "F" ? "f" : "m") + '" aria-label="玩家 ' + (i + 1) + ' 性別" data-shell-gender="' + i + '" data-game="' + esc(gameId) + '" data-testid="shell-gender-' + i + '">'
              + '<option value="M"' + (p.gender !== "F" ? " selected" : "") + '>男</option><option value="F"' + (p.gender === "F" ? " selected" : "") + '>女</option></select>'
            : '<span class="pm-gender" role="group" aria-label="玩家 ' + (i + 1) + ' 性別">'
          + '<button type="button" class="pm-gender-chip is-m' + (p.gender !== "F" ? " is-on" : "") + '" data-action="shell-set-gender" data-game="' + esc(gameId) + '" data-index="' + i + '" data-gender="M" aria-pressed="' + (p.gender !== "F") + '" data-testid="shell-gender-' + i + '-m">男</button>'
          + '<button type="button" class="pm-gender-chip is-f' + (p.gender === "F" ? " is-on" : "") + '" data-action="shell-set-gender" data-game="' + esc(gameId) + '" data-index="' + i + '" data-gender="F" aria-pressed="' + (p.gender === "F") + '" data-testid="shell-gender-' + i + '-f">女</button>'
          + "</span>")
          + "</div>").join("")
        + "</div></div>"
      : "";

    return '<section class="screen pm-screen pm-setup" data-testid="shell-setup-' + esc(gameId) + '">'
      + '<div class="pm-page-head">'
      + '<button type="button" class="pm-back-pill" data-action="shell-back" data-game="' + esc(gameId) + '" data-testid="shell-back-' + esc(gameId) + '">← 返回</button>'
      + '<div class="pm-page-title"><h1>派對玩家設定</h1><p>' + esc(cfg.name) + "</p></div>"
      + '<span class="pm-page-spacer" aria-hidden="true"></span>'
      + "</div>"
      + '<div class="pm-frame pm-setup-card">'
      + modeSection
      + countBlock
      + levelSection
      + playerSection
      + diceSettingsHtml(gameId)
      + "</div>"
      + '<button type="button" class="pm-btn pm-btn-primary pm-start" data-action="shell-play" data-game="' + esc(gameId) + '" data-testid="shell-play-' + esc(gameId) + '">開始遊戲</button>'
      + "</section>";
  }

  function rulesHtml(gameId) {
    const cfg = cfgFor(gameId);
    if (!cfg) return "";
    const bullets = (cfg.rules || []).map((r) => "<li>" + esc(r) + "</li>").join("");
    return '<div class="pm-rules" data-testid="shell-rules-page-' + esc(gameId) + '">'
      + '<p class="pm-label">遊戲說明</p><ul class="rules-list">' + bullets + "</ul>"
      + (cfg.fine ? '<p class="pm-note">' + esc(cfg.fine) + "</p>" : "") + "</div>";
  }

  function openRules(gameId) {
    const cfg = cfgFor(gameId);
    if (!cfg || !window.KG || !KG.openModal) return;
    const bullets = (cfg.rules || []).map((r) => "<li>" + esc(r) + "</li>").join("");
    KG.openModal(
      '<div class="modal-back"><div class="modal-card pm-rules-modal" role="dialog" aria-modal="true" data-testid="shell-rules-modal">'
      + '<h2>' + esc(cfg.name) + ' · 遊戲說明</h2>'
      + '<ul class="rules-list">' + bullets + '</ul>'
      + '<button type="button" class="btn btn-primary" data-modal-close="1">我知道了</button>'
      + '</div></div>'
    );
  }

  function openSetup(gameId) {
    activeGame = gameId;
    if (window.App && App.showShellSetup) App.showShellSetup(gameId);
  }

  function setCount(gameId, count) {
    const cfg = cfgFor(gameId);
    const rg = rangeFor(gameId, cfg);
    const next = Math.max(rg.min, Math.min(rg.max, count));
    const cur = getPrefs(gameId);
    const defaults = cfg.players?.defaults || [];
    const players = cur.players.slice(0, next);
    while (players.length < next) {
      players.push({ name: defaults[players.length] || ("玩家 " + (players.length + 1)), gender: players.length % 2 === 0 ? "M" : "F" });
    }
    patchPrefs(gameId, { players });
  }

  function handle(action, el) {
    if (!action || !action.startsWith("shell-")) return false;
    const gameId = el.dataset.game || activeGame;
    const cfg = cfgFor(gameId);
    if (!cfg) return true;

    if (action === "shell-open-setup") { openSetup(gameId); return true; }
    if (action === "shell-rules") { openRules(gameId); return true; }
    if (action === "shell-dismiss-hint") {
      patchPrefs(gameId, { hintDismissed: true });
      repaint();
      return true;
    }
    if (action === "shell-pick-mode") {
      const nextMode = el.dataset.mode;
      const levels = levelsFor(gameId, nextMode);
      const cur = getPrefs(gameId);
      const keepLevel = levels.some((l) => l.id === cur.level && !isLevelLocked(l))
        ? cur.level
        : (levels.find((l) => !l.pinned && !isLevelLocked(l))?.id || levels.find((l) => !isLevelLocked(l))?.id || "");
      patchPrefs(gameId, { mode: nextMode, level: keepLevel });
      repaint();
      return true;
    }
    if (action === "shell-order-toggle") {
      ordering.set(gameId, !ordering.get(gameId));
      repaint();
      return true;
    }
    if (action === "shell-pick-level") {
      const levelId = el.dataset.level;
      if (el.dataset.locked === "1") {
        const lv = levelsFor(gameId, getPrefs(gameId).mode).find((l) => l.id === levelId);
        const label = lv ? levelLabel(gameId, lv.id) : "";
        if (window.Visibility && Visibility.lockedModal) Visibility.lockedModal(label);
        else if (window.Visibility) Visibility.lockedToast();
        return true;
      }
      patchPrefs(gameId, { level: levelId });
      repaint();
      return true;
    }
    if (action === "shell-player-step") {
      setCount(gameId, getPrefs(gameId).players.length + (Number(el.dataset.delta) || 0));
      repaint();
      return true;
    }
    if (action === "shell-player-count") {
      setCount(gameId, Number(el.dataset.count) || 2);
      repaint();
      return true;
    }
    if (action === "shell-set-gender" || action === "shell-player-gender") {
      const idx = Number(el.dataset.index);
      const cur = getPrefs(gameId);
      const next = cur.players.map((p, i) => {
        if (i !== idx) return p;
        if (action === "shell-set-gender") return { ...p, gender: el.dataset.gender === "F" ? "F" : "M" };
        return { ...p, gender: p.gender === "F" ? "M" : "F" };
      });
      patchPrefs(gameId, { players: next });
      repaint();
      return true;
    }
    if (action === "shell-back") {
      if (window.App && App.leaveShellSetup) App.leaveShellSetup(gameId);
      return true;
    }
    if (action === "shell-play") {
      const prefs = getPrefs(gameId);
      const currentMode = (cfg.modes || []).find((m) => m.id === prefs.mode);
      const usesLevels = Boolean(cfg.hasLevels) && (!currentMode || currentMode.usesLevels !== false);
      if (usesLevels) {
        const levels = levelsFor(gameId, prefs.mode);
        const picked = levels.find((l) => l.id === prefs.level);
        if (!picked || isLevelLocked(picked)) {
          if (window.Visibility && Visibility.lockedModal) Visibility.lockedModal(picked ? levelLabel(gameId, picked.id) : "");
          else if (window.Visibility) Visibility.lockedToast();
          return true;
        }
      }
      const named = prefs.players
        .map((p) => ({ name: String(p.name || "").trim(), gender: p.gender === "F" ? "F" : "M" }))
        .filter((p) => p.name);
      if (named.length < 2) {
        if (window.KG && KG.openModal) {
          KG.openModal('<div class="modal-back"><div class="modal-card pm-need-players" role="dialog" aria-modal="true" data-testid="shell-need-players">'
            + '<h2>請至少輸入 2 位玩家的名字</h2>'
            + '<button type="button" class="btn btn-primary" data-modal-close="1" data-testid="shell-need-players-close">關閉</button>'
            + '</div></div>');
        } else if (window.KG) KG.toast("請至少輸入 2 位玩家的名字");
        return true;
      }
      const h = handlers.get(gameId);
      if (h && typeof h.play === "function") {
        h.play({ gameId, mode: prefs.mode, level: prefs.level, players: named });
      }
      return true;
    }
    return true;
  }

  document.addEventListener("input", (event) => {
    const el = event.target;
    if (!el || !el.dataset || el.dataset.shellName === undefined) return;
    const gameId = el.dataset.game;
    const idx = Number(el.dataset.shellName);
    if (!gameId || Number.isNaN(idx)) return;
    const cur = getPrefs(gameId);
    const next = cur.players.map((p, i) => i === idx ? { ...p, name: el.value.slice(0, 12) } : p);
    patchPrefs(gameId, { players: next });
    const avatar = el.parentElement && el.parentElement.querySelector(".pm-avatar");
    if (avatar) avatar.textContent = [...el.value.trim()][0] || String(idx + 1);
  });

  document.addEventListener("change", (event) => {
    const el = event.target;
    if (!el || !el.dataset || el.dataset.shellGender === undefined) return;
    const gameId = el.dataset.game;
    const idx = Number(el.dataset.shellGender);
    if (!gameId || Number.isNaN(idx)) return;
    const cur = getPrefs(gameId);
    patchPrefs(gameId, { players: cur.players.map((p, i) => i === idx ? { ...p, gender: el.value === "F" ? "F" : "M" } : p) });
    repaint();
  });

  document.addEventListener("change", (event) => {
    const el = event.target;
    if (!el || !el.dataset) return;
    if (el.dataset.courtDice) { setCourtDice(el.dataset.game, el.dataset.courtDice, el.checked); repaint(); }
    else if (el.dataset.pairingRule) { setPairingRule(el.dataset.pairingRule, el.checked); repaint(); }
  });

  window.GameShell = {
    customVersions,
    attach, menuHtml, setupHtml, openSetup, openRules, rulesHtml, handle, getPrefs, patchPrefs,
    levelsFor, levelLabel, isLevelLocked, pairingRules, courtDice, iconFor,
    activeGame: () => activeGame,
    setActiveGame: (id) => { activeGame = id; },
  };
})();
