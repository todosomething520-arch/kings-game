// Reusable, config-driven Game Shell.
// Owns: menu, 操作方式, level select (with locks & entitlements), player setup (remembered defaults),
// step indicator, first-use 1-line hints, and 玩法說明.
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

  function defaultPlayers(cfg) {
    const count = cfg.players?.defaultCount || cfg.players?.min || 2;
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
    const modeId = modes.some((m) => m.id === cur.mode) ? cur.mode : (modes[0] && modes[0].id) || "solo";
    const levels = levelsFor(gameId, modeId);
    let levelId = cur.level;
    const picked = levels.find((l) => l.id === levelId);
    if (!picked || isLevelLocked(picked)) {
      // Keep the previous default level for first-time players; the pinned collection is opt-in.
      const firstOpen = levels.find((l) => !l.pinned && !isLevelLocked(l)) || levels.find((l) => !isLevelLocked(l));
      levelId = firstOpen ? firstOpen.id : (levels[0] ? levels[0].id : "");
    }
    const min = cfg.players?.min || 2;
    const max = cfg.players?.max || 10;
    const defaults = cfg.players?.defaults || [];
    const players = Array.isArray(cur.players) && cur.players.length >= min
      ? cur.players.slice(0, max).map((p, i) => ({
          name: String(p?.name || defaults[i] || ("玩家 " + (i + 1))).slice(0, 12),
          gender: p?.gender === "F" ? "F" : p?.gender === "M" ? "M" : "any",
        }))
      : defaultPlayers(cfg);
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

  function menuHtml(gameId) {
    const cfg = cfgFor(gameId);
    if (!cfg) return "";
    const h = handlers.get(gameId) || {};
    const createMode = (cfg.modes || []).find((m) => m.id === "create");
    const joinMode = (cfg.modes || []).find((m) => m.id === "join");
    const onlineBtns = [];
    if (createMode) {
      const btn = '<button type="button" class="btn btn-ghost" data-action="' + esc(h.createAction || "shell-online-create") + '" data-game="' + esc(gameId) + '" data-testid="shell-create-' + esc(gameId) + '">線上開房</button>';
      onlineBtns.push(window.Visibility && createMode.visKey ? Visibility.item(createMode.visKey, btn) : btn);
    }
    if (joinMode) {
      const btn = '<button type="button" class="btn btn-ghost" data-action="' + esc(h.joinAction || "shell-online-join") + '" data-game="' + esc(gameId) + '" data-testid="shell-join-' + esc(gameId) + '">加入房間</button>';
      onlineBtns.push(window.Visibility && joinMode.visKey ? Visibility.item(joinMode.visKey, btn) : btn);
    }
    const onlineRow = onlineBtns.filter(Boolean).length
      ? '<div class="shell-menu-row">' + onlineBtns.filter(Boolean).join("") + '</div>'
      : "";
    const extra = typeof h.extraMenuHtml === "function" ? h.extraMenuHtml() : "";
    return '<section class="screen shell-screen" data-testid="shell-menu-' + esc(gameId) + '">'
      + '<div class="shell-head">'
      + '<p class="eyebrow">' + esc(cfg.eyebrow || cfg.name) + '</p>'
      + '<h1>' + esc(cfg.title || cfg.name) + '</h1>'
      + '<p class="shell-tagline">' + esc(cfg.lede || "") + '</p>'
      + (cfg.fine ? '<p class="fine">' + esc(cfg.fine) + '</p>' : "")
      + '</div>'
      + (window.Visibility ? Visibility.notice("game:" + gameId) : "")
      + '<div class="shell-menu-actions">'
      + '<button type="button" class="btn btn-primary" data-action="shell-open-setup" data-game="' + esc(gameId) + '" data-testid="shell-start-' + esc(gameId) + '">開始遊戲</button>'
      + onlineRow
      + '<div class="shell-menu-row">'
      + '<button type="button" class="btn btn-ghost mydeck-entry" data-action="mydeck-open" data-game="' + esc(gameId) + '" data-testid="mydeck-entry-' + esc(gameId) + '">專屬題庫</button>'
      + '<button type="button" class="btn btn-ghost" data-action="shell-rules" data-game="' + esc(gameId) + '" data-testid="shell-rules-' + esc(gameId) + '">玩法說明</button>'
      + '</div>'
      + extra
      + '<button type="button" class="text-btn" data-action="go-lobby">回派對大廳</button>'
      + '</div>'
      + '</section>';
  }

  function setupHtml(gameId) {
    const cfg = cfgFor(gameId);
    if (!cfg) return "";
    const prefs = getPrefs(gameId);
    const modes = visibleModes(cfg);
    const currentMode = modes.find((m) => m.id === prefs.mode) || modes[0];
    const isOnlineMode = currentMode && (currentMode.id === "create" || currentMode.id === "join");
    const usesLevels = Boolean(cfg.hasLevels) && !isOnlineMode && (!currentMode || currentMode.usesLevels !== false);
    const levels = usesLevels ? levelsFor(gameId, prefs.mode, true) : [];
    const showPlayers = !isOnlineMode && (!currentMode || (currentMode.usesPlayers !== false && currentMode.id !== "free"));
    const min = cfg.players?.min || 2;
    const max = cfg.players?.max || 10;
    const showGender = Boolean(cfg.players?.genders);
    const counts = Array.isArray(cfg.players?.countPills) && cfg.players.countPills.length
      ? cfg.players.countPills
      : Array.from({ length: max - min + 1 }, (_, i) => min + i);

    const hintHtml = !prefs.hintDismissed && cfg.hint
      ? '<div class="shell-hint" data-testid="shell-hint-' + esc(gameId) + '">'
        + '<span>💡 ' + esc(cfg.hint) + '</span>'
        + '<button type="button" class="shell-hint-close" data-action="shell-dismiss-hint" data-game="' + esc(gameId) + '" aria-label="關閉提示">✕</button>'
        + '</div>'
      : "";

    wrapOrder = orderWrapper(gameId, levels);
    const levelSection = usesLevels
      ? '<div class="shell-card" data-testid="shell-levels">'
        + '<div class="shell-card-head">'
        + '<h2 class="shell-card-title">2. 選擇等級</h2>'
        + '<button type="button" class="shell-mini-btn" data-action="mydeck-open" data-game="' + esc(gameId) + '" data-level="' + esc(prefs.level) + '" data-testid="shell-edit-deck">專屬題庫</button>'
        + '</div>'
        + (window.VersionOrder && levels.some(isCustomLevel) ? '<button type="button" class="shell-mini-btn shell-order-toggle" data-action="shell-order-toggle" data-game="' + esc(gameId) + '" aria-pressed="' + Boolean(ordering.get(gameId)) + '" data-testid="shell-order-toggle">' + (ordering.get(gameId) ? "完成排序" : "調整自訂版本順序") + '</button>' : "")
        + '<div class="shell-levels">'
        + levels.map((l) => {
            const locked = isLevelLocked(l);
            const adminLocked = !locked && l.visId && window.Visibility && Visibility.isAdmin() && Visibility.isLocked(l.visId);
            const on = !locked && prefs.level === l.id;
            const lockText = locked ? "🔒 上鎖" : adminLocked ? "🔒 管理員測試" : "";
            return '<button type="button" class="shell-level-btn' + (l.pinned ? " is-pinned" : "") + (on ? " is-on" : "") + (locked ? " is-locked" : "") + '"'
              + ' data-action="shell-pick-level" data-game="' + esc(gameId) + '" data-level="' + esc(l.id) + '" data-locked="' + (locked ? "1" : "0") + '"'
              + ' data-testid="shell-level-' + esc(l.id) + '">'
              + '<span class="shell-level-top"><span class="shell-level-tag">' + esc(l.tag || "") + '</span>'
              + (lockText ? '<span class="shell-lock-pill" data-testid="shell-lock-' + esc(l.id) + '">' + lockText + '</span>' : "")
              + '</span>'
              + '<span class="shell-level-name">' + esc(l.name) + '</span>'
              + (l.pinned ? '<span class="shell-pinned-hint">從恥度 Lv1 開始 · 共 4 級 · 隨時可升級 🔥</span>' : "")
              + '</button>';
          }).map((html) => html).map(wrapOrder).join("")
        + '</div>'
        + (levels.some((l) => isLevelLocked(l)) ? '<p class="fine" data-testid="shell-lock-note">🔒 標示上鎖的等級即將開放解鎖，可先選其他等級開始。</p>' : "")
        + '</div>'
      : "";

    const playerSection = showPlayers
      ? '<div class="shell-card" data-testid="shell-players">'
        + '<div class="shell-card-head"><h2 class="shell-card-title">' + (usesLevels ? "3" : "2") + '. 玩家設定（自動記住上次名單）</h2></div>'
        + '<div class="shell-count-row" role="group" aria-label="玩家人數">'
        + counts.map((n) => '<button type="button" class="shell-count-btn' + (prefs.players.length === n ? " is-on" : "") + '" data-action="shell-player-count" data-game="' + esc(gameId) + '" data-count="' + n + '" data-testid="shell-count-' + n + '">' + n + '人</button>').join("")
        + '</div>'
        + '<div class="shell-player-list">'
        + prefs.players.map((p, i) => '<div class="shell-player-row">'
            + '<span class="shell-player-num">' + (i + 1) + '</span>'
            + '<input type="text" class="shell-player-input" maxlength="12" value="' + esc(p.name) + '" placeholder="玩家 ' + (i + 1) + '" data-shell-name="' + i + '" data-game="' + esc(gameId) + '" data-testid="shell-player-' + i + '" />'
            + (showGender ? '<button type="button" class="shell-gender-btn ' + (p.gender === "F" ? "is-f" : p.gender === "M" ? "is-m" : "") + '" data-action="shell-player-gender" data-game="' + esc(gameId) + '" data-index="' + i + '" data-testid="shell-gender-' + i + '">' + (p.gender === "F" ? "♀ 女" : p.gender === "M" ? "♂ 男" : "不限") + '</button>' : "")
            + '</div>').join("")
        + '</div>'
        + '</div>'
      : "";

    const playLabel = isOnlineMode ? (currentMode.id === "create" ? "前往線上開房" : "前往加入房間") : "開始";
    return '<section class="screen shell-screen" data-testid="shell-setup-' + esc(gameId) + '">'
      + '<div class="shell-head">'
      + '<p class="eyebrow">' + esc(cfg.name) + '</p>'
      + '<h1>快速開局</h1>'
      + '</div>'
      + '<div class="shell-steps" data-testid="shell-steps">'
      + '<span class="shell-step is-on"><b>1</b>玩法</span><span class="shell-step-arrow">→</span>'
      + '<span class="shell-step' + (usesLevels ? " is-on" : " is-skip") + '"><b>2</b>等級</span><span class="shell-step-arrow">→</span>'
      + '<span class="shell-step' + (showPlayers ? " is-on" : " is-skip") + '"><b>3</b>玩家</span><span class="shell-step-arrow">→</span>'
      + '<span class="shell-step is-on">開始</span>'
      + '</div>'
      + hintHtml
      + (modes.length > 1
          ? '<div class="shell-card" data-testid="shell-modes">'
            + '<div class="shell-card-head"><h2 class="shell-card-title">1. 操作方式</h2></div>'
            + '<div class="shell-modes">'
            + modes.map((m) => '<button type="button" class="shell-mode-btn' + (prefs.mode === m.id ? " is-on" : "") + '" data-action="shell-pick-mode" data-game="' + esc(gameId) + '" data-mode="' + esc(m.id) + '" data-testid="shell-mode-' + esc(m.id) + '">'
                + '<strong>' + esc(m.label) + '</strong>'
                + (m.desc ? '<small>' + esc(m.desc) + '</small>' : "")
                + '</button>').join("")
            + '</div></div>'
          : "")
      + levelSection
      + playerSection
      + '<div class="shell-actions">'
      + '<button type="button" class="btn btn-primary" data-action="shell-play" data-game="' + esc(gameId) + '" data-testid="shell-play-' + esc(gameId) + '">' + playLabel + '</button>'
      + '<button type="button" class="btn btn-ghost" data-action="shell-back" data-game="' + esc(gameId) + '" data-testid="shell-back-' + esc(gameId) + '">返回</button>'
      + '</div>'
      + '</section>';
  }

  function openRules(gameId) {
    const cfg = cfgFor(gameId);
    if (!cfg || !window.KG || !KG.openModal) return;
    const bullets = (cfg.rules || []).map((r) => "<li>" + esc(r) + "</li>").join("");
    KG.openModal(
      '<div class="modal-back"><div class="modal-card" role="dialog" aria-modal="true" data-testid="shell-rules-modal">'
      + '<h2>' + esc(cfg.name) + ' · 玩法說明</h2>'
      + '<ul class="rules-list">' + bullets + '</ul>'
      + '<button type="button" class="btn btn-primary" data-modal-close="1">我知道了</button>'
      + '</div></div>'
    );
  }

  function openSetup(gameId) {
    activeGame = gameId;
    if (window.App && App.showShellSetup) App.showShellSetup(gameId);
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
        const label = lv ? ((lv.tag ? lv.tag + " " : "") + lv.name) : "";
        if (window.Visibility && Visibility.lockedModal) Visibility.lockedModal(label);
        else if (window.Visibility) Visibility.lockedToast();
        return true;
      }
      patchPrefs(gameId, { level: levelId });
      repaint();
      return true;
    }
    if (action === "shell-player-count") {
      const count = Math.max(cfg.players?.min || 2, Math.min(cfg.players?.max || 10, Number(el.dataset.count) || 2));
      const cur = getPrefs(gameId);
      const defaults = cfg.players?.defaults || [];
      const next = cur.players.slice(0, count);
      while (next.length < count) {
        next.push({ name: defaults[next.length] || ("玩家 " + (next.length + 1)), gender: next.length % 2 === 0 ? "M" : "F" });
      }
      patchPrefs(gameId, { players: next });
      repaint();
      return true;
    }
    if (action === "shell-player-gender") {
      const idx = Number(el.dataset.index);
      const cur = getPrefs(gameId);
      const order = ["M", "F", "any"];
      const next = cur.players.map((p, i) => i === idx ? { ...p, gender: order[(order.indexOf(p.gender) + 1) % order.length] } : p);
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
      const isOnlineMode = currentMode && (currentMode.id === "create" || currentMode.id === "join");
      const usesLevels = Boolean(cfg.hasLevels) && !isOnlineMode && (!currentMode || currentMode.usesLevels !== false);
      if (usesLevels) {
        const levels = levelsFor(gameId, prefs.mode);
        const picked = levels.find((l) => l.id === prefs.level);
        if (!picked || isLevelLocked(picked)) {
          if (window.Visibility) Visibility.lockedToast();
          return true;
        }
      }
      const h = handlers.get(gameId);
      if (h && typeof h.play === "function") {
        h.play({
          gameId,
          mode: prefs.mode,
          level: prefs.level,
          players: prefs.players.map((p, i) => ({
            name: (p.name || "").trim() || ("玩家 " + (i + 1)),
            gender: p.gender || "any",
          })),
        });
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
  });

  window.GameShell = {
    customVersions,
    attach, menuHtml, setupHtml, openSetup, openRules, handle, getPrefs, patchPrefs,
    activeGame: () => activeGame,
    setActiveGame: (id) => { activeGame = id; },
  };
})();
