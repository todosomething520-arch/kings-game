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
      return { game: "flychess", round: 0, level: Fly.solo.game?.contentLevel || Fly.solo.mode, levels: true };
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

  let pickerOpen = false;
  let immediate = false;
  let pickerPage = 0;

  function hotState(c) {
    const s = window.TaskActions && TaskActions.context(c.game);
    return s ? (s.obhot || s.savedObhot || null) : null;
  }

  function chipText(c) {
    let label = c.label || (window.GameShell ? GameShell.levelLabel(c.game, c.level) : "");
    if (c.level === "obhot") {
      const st = hotState(c);
      label += " · 恥度 Lv" + (st?.tier || 1);
    }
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
      + '<span class="pm-chip" data-testid="pm-chip" data-action="pm-level-picker" role="button" tabindex="0" aria-haspopup="dialog" aria-label="更換等級"></span>'
      + '<button type="button" class="pm-gear" data-action="pm-gear" data-testid="pm-gear" aria-label="遊戲選單">⚙</button>';
    top.appendChild(bar);
    return bar;
  }

  function closeGear() {
    gearOpen = false;
    levelsOpen = false;
    pickerOpen = false;
    immediate = false;
    const p = document.getElementById("pm-level-picker");
    if (p) p.remove();
    const g = document.getElementById("pm-gear-menu");
    if (g) g.remove();
  }

  function visibleLevels(c) {
    const list = GameShell.levelsFor(c.game, "solo");
    return [...list.filter((l) => l.id === "obhot"), ...list.filter((l) => l.id !== "obhot")];
  }

  function levelListHtml(c, inGear) {
    const levels = visibleLevels(c);
    const pages = levelPages(levels);
    if (pickerPage >= pages.length) pickerPage = pages.length - 1;
    const shown = pages[pickerPage];
    const suffix = inGear ? "" : "";
    const st = hotState(c);
    const ob = levels.find((l) => l.id === "obhot");
    const obLocked = ob ? GameShell.isLevelLocked(ob) : false;
    let html = '<div class="pm-gear-levels inplay-level-grid" data-testid="' + (inGear ? "pm-gear-levels" : "inplay-level-grid") + '">'
      + shown.map((l) => {
        const locked = GameShell.isLevelLocked(l);
        const on = String(l.id) === String(c.level);
        const label = GameShell.levelLabel(c.game, l.id);
        return '<button type="button" class="pm-gear-level' + (on ? " is-on" : "") + (locked ? " is-locked" : "") + '" title="' + esc(label) + '" aria-pressed="' + (on ? "true" : "false") + '" data-action="pm-level" data-level="' + esc(l.id) + '" data-locked="' + (locked ? "1" : "0") + '" data-testid="pm-level-' + esc(l.id) + suffix + '">'
          + esc(label) + (locked ? " 🔒" : "") + (on ? " ✓" : "") + "</button>";
      }).join("")
      + "</div>";
    if (pages.length > 1) {
      html += '<div class="inplay-level-pages">'
        + '<button type="button" data-action="pm-level-page" data-step="-1"' + (pickerPage === 0 ? " disabled" : "") + '>上一頁</button>'
        + '<span>' + (pickerPage + 1) + " / " + pages.length + '</span>'
        + '<button type="button" data-action="pm-level-page" data-step="1" data-testid="pm-level-next-page"' + (pickerPage >= pages.length - 1 ? " disabled" : "") + '>下一頁</button>'
        + '</div>';
    }
    const currentOb = c.level === "obhot";
    if (ob) {
      html += '<div class="inplay-hot-tiers" data-testid="inplay-hot-tiers"><p class="inplay-picker-note">OB熱門精選・選擇恥度' + (currentOb ? '，或從上方選擇一般等級離開' : '') + '</p><div class="inplay-tier-grid">'
        + [1, 2, 3, 4].map((tier) => {
          const on = currentOb && (st?.tier || 1) === tier;
          return '<button type="button" class="pm-gear-level' + (on ? " is-on" : "") + (obLocked ? " is-locked" : "") + '" data-action="pm-hot-tier" data-tier="' + tier + '" data-testid="pm-hot-tier-' + tier + '" aria-pressed="' + (on ? "true" : "false") + '">恥度 Lv' + tier + (obLocked ? " 🔒" : on ? " ✓" : "") + '</button>';
        }).join("") + '</div></div>';
    }
    return html;
  }

  function levelPages(levels) {
    if (levels.length <= 8) return [levels];
    const ob = levels.find((l) => l.id === "obhot");
    const rest = ob ? levels.filter((l) => l !== ob) : levels;
    const size = ob ? 7 : 8;
    const pages = [];
    for (let i = 0; i < rest.length; i += size) {
      pages.push([...(ob ? [ob] : []), ...rest.slice(i, i + size)]);
    }
    return pages;
  }

  function initialPage(c) {
    const index = levelPages(visibleLevels(c)).findIndex((page) => page.some((l) => String(l.id) === String(c.level)));
    // Keep the initial page on the current level; OB熱門精選 is repeated on every page.
    pickerPage = c.level === "obhot" || index < 0 ? 0 : index;
  }

  function pickerNote(c) {
    if (immediate && TaskActions.ready(c.game)) return "選擇等級後立即換題，保留這次的骰子結果。";
    return "新等級從下一題開始使用；也可以直接按「更換處罰」。";
  }

  function openLevels(redrawNow) {
    const c = ctx();
    if (!c || !c.levels) return;
    closeGear();
    pickerOpen = true;
    immediate = Boolean(redrawNow);
    initialPage(c);
    sync();
    const sheet = document.querySelector("#pm-level-picker .inplay-level-sheet");
    if (sheet) sheet.focus({ preventScroll: true });
  }

  function renderPicker(c) {
    let p = document.getElementById("pm-level-picker");
    if (!pickerOpen) { if (p) p.remove(); return; }
    if (!p) {
      p = document.createElement("div");
      p.id = "pm-level-picker";
      document.body.appendChild(p);
    }
    p.innerHTML = '<div class="pm-gear-back" data-action="pm-gear-close"></div>'
      + '<div class="inplay-level-sheet" role="dialog" aria-modal="true" aria-label="更換等級" tabindex="-1" data-testid="inplay-level-picker">'
      + '<div class="inplay-picker-head"><h2>更換等級</h2><button type="button" data-action="pm-gear-close" data-testid="inplay-level-close" aria-label="關閉">✕</button></div>'
      + '<p class="inplay-picker-note">' + esc(pickerNote(c)) + '</p>'
      + levelListHtml(c, false)
      + '</div>';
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
      + (c.levels && levelsOpen ? '<p class="inplay-picker-note">' + esc(pickerNote(c)) + '</p>' + levelListHtml(c, true) : "")
      + (c.game !== "kings" && c.levels ? '<button type="button" class="pm-gear-item" data-action="task-history" data-testid="pm-task-history">典籍回顧</button>' : "")
      + (kingsRedraw ? '<button type="button" class="pm-gear-item" data-action="pm-redraw" data-testid="pm-redraw">換一題</button>' : "")
      + '<button type="button" class="pm-gear-item" data-review-open="' + esc(c.game) + '" data-testid="pm-review">分享心得</button>'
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
      if (c) {
        const chip = bar.querySelector(".pm-chip");
        chip.textContent = chipText(c) + (c.levels ? " ▾" : "");
        chip.classList.toggle("is-tappable", Boolean(c.levels));
        chip.setAttribute("aria-label", chipText(c) + (c.levels ? "，更換等級" : ""));
        if (c.levels) {
          chip.setAttribute("role", "button");
          chip.setAttribute("tabindex", "0");
          chip.setAttribute("data-action", "pm-level-picker");
        } else {
          chip.removeAttribute("role");
          chip.removeAttribute("tabindex");
          chip.removeAttribute("data-action");
        }
      }
    }
    if (!c) closeGear();
    else { renderGear(c); renderPicker(c); }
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

  function setLevel(c, id, tier) {
    if (TaskActions.busy(c.game)) {
      KG.toast("骰子還在轉動，請稍後再更換等級");
      return;
    }
    const sameTier = !Number.isInteger(tier) || (hotState(c)?.tier || 1) === tier;
    const same = String(c.level) === String(id) && sameTier;
    const redrawNow = immediate && TaskActions.ready(c.game);


    if (same && !redrawNow) {
      closeGear();
      App.repaint();
      return;
    }

    const s = TaskActions.context(c.game);
    const snapshot = s ? { ...s } : null;
    const draft = c.game === "kings" && s?.draft ? { ...s.draft } : null;
    const hot = s ? (s.obhot || s.savedObhot) : null;
    const hotSnapshot = hot ? JSON.parse(JSON.stringify(hot)) : null;
    const flyMode = c.game === "flychess" ? Fly.solo.mode : null;
    const baldVersion = c.game === "balddice" && Bald.qsetup ? Bald.qsetup.activeVersion : null;

    TaskActions.applyLevel(c.game, id, tier);
    let changed = false;
    if (redrawNow) {
      changed = TaskActions.redraw(c.game, true);
      if (!changed) {
        for (const key of Object.keys(s)) delete s[key];
        Object.assign(s, snapshot);
        if (draft) Object.assign(s.draft, draft);
        if (hot && hotSnapshot) {
          for (const key of Object.keys(hot)) delete hot[key];
          Object.assign(hot, hotSnapshot);
        }
        if (c.game === "flychess") Fly.solo.mode = flyMode;
        if (c.game === "balddice" && Bald.qsetup) Bald.qsetup.activeVersion = baldVersion;
        GameShell.patchPrefs(c.game, { level: c.level });
        KG.toast("這個等級沒有其他可更換的題目");
      }
    }
    closeGear();
    App.repaint();
    if (changed) TaskActions.fade();
  }

  async function handle(action) {
    const c = ctx();
    if (action === "pm-gear") { gearOpen = !gearOpen; levelsOpen = false; sync(); return; }
    if (action === "pm-gear-close") { closeGear(); return; }
    if (!c) return;
    if (action === "pm-level-picker") { openLevels(false); return; }
    if (action === "pm-bar-level") { openLevels(true); return; }
    if (action === "pm-level-page") { return; }
    if (action === "pm-levels") {
      levelsOpen = !levelsOpen;
      immediate = false;
      if (levelsOpen) initialPage(c);
      renderGear(c);
      return;
    }
    if (action === "pm-rules") { closeGear(); GameShell.openRules(c.game); return; }
    if (action === "pm-redraw") { closeGear(); if (c.game === "kings") TaskActions.swap("kings"); else App.repaint(); return; }
    if (action === "pm-level") {
      return;
    }
    if (action === "pm-back" || action === "pm-leave") {
      closeGear();
      if (await confirmLeave()) backToSetup(c.game);
    }
  }

  document.addEventListener("click", (event) => {
    const el = event.target.closest && event.target.closest('[data-action="pm-level"], [data-action="pm-hot-tier"], [data-action="pm-level-page"]');
    if (!el) return;
    event.stopPropagation();
    const c = ctx();
    if (!c || el.disabled) return;
    if (el.dataset.action === "pm-level-page") {
      const pages = levelPages(visibleLevels(c)).length;
      pickerPage = Math.max(0, Math.min(pages - 1, pickerPage + Number(el.dataset.step || 0)));
      sync();
      return;
    }
    const id = el.dataset.action === "pm-hot-tier" ? "obhot" : el.dataset.level;
    const l = visibleLevels(c).find((item) => String(item.id) === String(id));
    if (!l) return;
    if (GameShell.isLevelLocked(l)) {
      if (window.Visibility && Visibility.lockedModal) Visibility.lockedModal(GameShell.levelLabel(c.game, id));
      return;
    }
    const tier = el.dataset.action === "pm-hot-tier" ? Number(el.dataset.tier) : undefined;
    setLevel(c, id, tier);
  });

  document.addEventListener("keydown", (event) => {
    const chip = event.target.closest && event.target.closest('[data-testid="pm-chip"][role="button"]');
    if (chip && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      openLevels(false);
      return;
    }
    if (event.key === "Escape" && (pickerOpen || gearOpen)) {
      const locked = document.querySelector('[data-testid="locked-modal"]');
      if (!locked) closeGear();
    }
  });

  window.PlayFlow = { sync, handle, ctx, closeGear, openLevels };
})();
