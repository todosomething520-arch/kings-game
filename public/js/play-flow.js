// Shared in-game chrome for the playmingle-style flow: minimal header (← 返回 · round/level chip · gear)
// and the gear menu (調整等級 / 遊戲說明 / 離開遊戲 with 確定要中斷遊戲？).
(() => {
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let gearOpen = false;
  let levelsOpen = false;

  function app() { return window.App; }

  function ctx() {
    const mode = document.body.dataset.mode;
    if (mode === "solo" && window.Solo?.active && Solo.model?.court) {
      const m = Solo.model;
      return { game: "kings", round: m.round || 1, level: m.draft?.intensity || "lv1", levels: true };
    }
    if (mode === "tod-solo" && window.Tod?.solo) {
      const s = Tod.solo;
      return { game: "truth", round: s.round || 1, level: s.level, levels: true };
    }
    if (mode === "fly-solo" && window.Fly?.solo) {
      return { game: "flychess", round: 0, level: Fly.solo.mode, levels: true };
    }
    if (String(mode).startsWith("bald") && window.Bald && Bald.screen === "play") {
      if (Bald.mode === "qingqu" && Bald.qgame) {
        const id = Bald.qgame.versionId || "custom";
        return { game: "balddice", round: Bald.qgame.round || 0, level: id, levels: true };
      }
      return { game: "balddice", round: 0, level: "", levels: false, label: Bald.mode === "pool" ? "經典彩池積分" : "自由搖骰碗" };
    }
    return null;
  }

  function chipText(c) {
    const label = c.label || (window.GameShell ? GameShell.levelLabel(c.game, c.level) : "");
    const round = c.round > 0 ? "第 " + c.round + (c.game === "truth" ? " 題" : " 回合") : "";
    return [round, label].filter(Boolean).join(" · ");
  }

  function ensureChrome() {
    let bar = document.getElementById("pm-play-chrome");
    if (bar) return bar;
    const top = document.querySelector(".topbar");
    if (!top) return null;
    bar = document.createElement("div");
    bar.id = "pm-play-chrome";
    bar.className = "pm-play-chrome";
    bar.hidden = true;
    bar.innerHTML = '<button type="button" class="pm-back-pill" data-action="pm-back" data-testid="pm-back">← 返回</button>'
      + '<span class="pm-chip" data-testid="pm-chip"></span>'
      + '<button type="button" class="pm-gear" data-action="pm-gear" data-testid="pm-gear" aria-label="遊戲選單">⚙</button>';
    top.appendChild(bar);
    return bar;
  }

  function closeGear() {
    gearOpen = false;
    levelsOpen = false;
    const g = document.getElementById("pm-gear-menu");
    if (g) g.remove();
  }

  function levelListHtml(c) {
    const levels = GameShell.levelsFor(c.game, "solo");
    return '<div class="pm-gear-levels" data-testid="pm-gear-levels">'
      + levels.map((l) => {
        const locked = GameShell.isLevelLocked(l);
        const on = String(l.id) === String(c.level);
        return '<button type="button" class="pm-gear-level' + (on ? " is-on" : "") + (locked ? " is-locked" : "") + '" data-action="pm-level" data-level="' + esc(l.id) + '" data-locked="' + (locked ? "1" : "0") + '" data-testid="pm-level-' + esc(l.id) + '">'
          + esc(GameShell.levelLabel(c.game, l.id)) + (locked ? " 🔒" : "") + (on ? " ✓" : "") + "</button>";
      }).join("")
      + "</div>";
  }

  function renderGear(c) {
    let g = document.getElementById("pm-gear-menu");
    if (!gearOpen) { if (g) g.remove(); return; }
    if (!g) {
      g = document.createElement("div");
      g.id = "pm-gear-menu";
      document.body.appendChild(g);
    }
    const kingsRedraw = c.game === "kings" && Solo.model?.phase === "decree";
    g.innerHTML = '<div class="pm-gear-back" data-action="pm-gear-close"></div>'
      + '<div class="pm-gear-sheet" role="dialog" aria-modal="true" aria-label="遊戲選單" data-testid="pm-gear-menu">'
      + '<p class="pm-gear-title">' + esc(GameRegistry.byId(c.game).name) + " · " + esc(chipText(c)) + "</p>"
      + (c.levels ? '<button type="button" class="pm-gear-item" data-action="pm-levels" data-testid="pm-adjust-level" aria-expanded="' + levelsOpen + '">調整等級</button>' : "")
      + (c.levels && levelsOpen ? levelListHtml(c) : "")
      + (kingsRedraw ? '<button type="button" class="pm-gear-item" data-action="pm-redraw" data-testid="pm-redraw">換一題</button>' : "")
      + '<button type="button" class="pm-gear-item" data-action="pm-rules" data-testid="pm-rules">遊戲說明</button>'
      + '<button type="button" class="pm-gear-item is-danger" data-action="pm-leave" data-testid="pm-leave">離開遊戲</button>'
      + '<button type="button" class="pm-gear-item" data-action="pm-gear-close">關閉</button>'
      + "</div>";
  }

  function sync() {
    const c = ctx();
    const bar = ensureChrome();
    document.body.classList.toggle("pm-playing", Boolean(c));
    if (bar) {
      bar.hidden = !c;
      if (c) bar.querySelector(".pm-chip").textContent = chipText(c);
    }
    if (!c) closeGear();
    else renderGear(c);
  }

  function backToSetup(game) {
    closeGear();
    if (game === "kings" && window.Solo) Solo.stop();
    if (game === "truth" && window.Tod) { Tod.solo = null; Tod.mode = ""; }
    GameShell.setActiveGame(game);
    App.showShellSetup(game);
  }

  async function confirmLeave() {
    return KG.confirm({
      title: "確定要中斷遊戲？",
      body: "離開後會回到派對玩家設定，這一局的進度不會保留。",
      confirmText: "中斷遊戲",
      cancelText: "繼續玩",
      danger: true,
    });
  }

  function setLevel(c, id) {
    if (c.game === "kings") {
      const m = Solo.model;
      m.draft.intensity = id;
      m.draft.command = null;
      m.draft.initialized = false;
      if (id === "obhot" && !m.obhot && window.OBHotCore) m.obhot = OBHotCore.obhotCreate();
      if (m.phase === "decree") { m.courtPair = null; m.courtTask = null; m.phase = "court"; }
      GameShell.patchPrefs("kings", { level: id });
    } else if (c.game === "truth") {
      const s = Tod.solo;
      s.level = id;
      s.used = {};
      if (id === "obhot" && window.OBHotCore && !s.obhot) s.obhot = OBHotCore.obhotCreate();
      if (s.status === "card") { s.card = null; s.status = "choose"; }
      void id;
      GameShell.patchPrefs("truth", { level: id });
    } else if (c.game === "flychess") {
      const players = Fly.solo.game.players.map((p) => ({ name: p.nickname, gender: p.gender }));
      GameShell.patchPrefs("flychess", { level: id });
      Fly.startLocal(id, { players, skipWizard: true });
    } else if (c.game === "balddice") {
      GameShell.patchPrefs("balddice", { level: id });
      Bald.startFromShell({ mode: "qingqu", level: id, players: (Bald.qsetup?.players || []).map((p) => ({ name: p.name || p.nickname, gender: p.gender })) });
    }
  }

  async function handle(action) {
    const c = ctx();
    if (action === "pm-gear") { gearOpen = !gearOpen; levelsOpen = false; sync(); return; }
    if (action === "pm-gear-close") { closeGear(); return; }
    if (!c) return;
    if (action === "pm-levels") { levelsOpen = !levelsOpen; renderGear(c); return; }
    if (action === "pm-rules") { closeGear(); GameShell.openRules(c.game); return; }
    if (action === "pm-redraw") { closeGear(); if (c.game === "kings") Solo.courtRedraw(); App.repaint(); return; }
    if (action === "pm-level") {
      return;
    }
    if (action === "pm-back" || action === "pm-leave") {
      closeGear();
      if (await confirmLeave()) backToSetup(c.game);
    }
  }

  document.addEventListener("click", (event) => {
    const el = event.target.closest && event.target.closest('[data-action="pm-level"]');
    if (!el) return;
    const c = ctx();
    if (!c) return;
    const id = el.dataset.level;
    if (el.dataset.locked === "1") {
      if (window.Visibility && Visibility.lockedModal) Visibility.lockedModal(GameShell.levelLabel(c.game, id));
      return;
    }
    setLevel(c, id);
    closeGear();
    App.repaint();
  });

  window.PlayFlow = { sync, handle, ctx, closeGear };
})();
