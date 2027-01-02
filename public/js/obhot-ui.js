// Shared OB熱門精選 play controls. Future games register an adapter with OBHotUI.register().
(() => {
  const C = window.OBHotCore;
  if (!C) return;
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const adapters = new Map();
  let mode = "";
  let busy = false;
  const NL = String.fromCharCode(10);

  function officialTiers(game) {
    const t = window.OfficialContent?.content?.obhot?.[game]?.tiers;
    return (C.obhotValidTiers(t) ? t : C.obhotTiers()).map((x) => x.slice());
  }

  function tiers(game, kind) {
    const own = window.MyDeck && MyDeck.override ? MyDeck.override(game, C.OBHOT_ID) : null;
    if (own) {
      const cfg = window.GameRegistry && GameRegistry.byId(game);
      const truth = game === "truth" || cfg?.contentShape === "truth-dare";
      let list;
      if (truth) {
        const first = kind === "dare" ? own.dares : own.truths;
        const second = kind === "dare" ? own.truths : own.dares;
        list = Array.isArray(first) && first.length ? first : second;
      } else list = own.cards;
      if (own.tiers) {
        let key = "cards";
        if (truth) {
          key = kind === "dare" ? "dares" : "truths";
          if (!(Array.isArray(own[key]) && own[key].length)) key = key === "dares" ? "truths" : "dares";
        }
        if (C.obhotValidTiers(own.tiers[key])) return own.tiers[key].map((t) => t.slice());
      }
      if (Array.isArray(list) && list.length) {
        // Keep very short personal lists usable by repeating the available items across empty sub-levels.
        const split = C.obhotTiers(list).map((t) => t.length ? t : [list[Math.min(list.length - 1, 0)]]);
        if (list.length < 4) return C.obhotTiers(list).map((t, i) => t.length ? t : [list[Math.min(i, list.length - 1)]]);
        return split;
      }
    }
    return officialTiers(game);
  }

  function toast(msg) { if (window.KG && KG.toast) KG.toast(msg); }
  function repaint() { if (window.App && App.repaint) App.repaint(); }

  adapters.set("kings", () => {
    if (mode === "solo" && window.Solo?.active && Solo.model) {
      const m = Solo.model;
      if (!m.obhot) return null;
      const selected = m.draft?.intensity === "obhot" || (m.command?.intensity === "obhot");
      if (!selected) return null;
      if (m.court && m.draft?.intensity !== "obhot") return null;
      return {
        state: m.obhot, canAct: true, unit: "題",
        ready: m.phase === "reveal" || Boolean(m.draft?.obhotWaiting),
      };
    }
    if (mode === "online" && window.Online?.state) {
      const s = Online.state;
      const king = s.you?.card?.role === "king";
      const active = s.status === "command" && king && Online.draft
        ? Online.draft.intensity === "obhot" || (s.obhotActive && !Online.draft.initialized)
        : s.obhotActive;
      if (!active || !s.obhot || s.status === "lobby") return null;
      return {
        state: s.obhot, canAct: Boolean(s.you?.isHost || king), unit: "題",
        ready: s.status === "reveal" || Boolean(king && Online.draft?.obhotWaiting),
        remote: (action) => Online.emit("game:obhot", { action },),
      };
    }
    return null;
  });

  adapters.set("truth", () => {
    if (!window.Tod) return null;
    if (mode === "tod-solo" && Tod.mode === "solo" && Tod.solo?.level === "obhot" && Tod.solo.obhot) {
      return { state: Tod.solo.obhot, canAct: true, ready: Tod.solo.status === "choose", unit: "題" };
    }
    if (mode === "tod-online" && Tod.mode === "online" && Tod.state?.level === "obhot" && Tod.state.obhot && Tod.state.status !== "lobby") {
      const s = Tod.state;
      return {
        state: s.obhot, canAct: Boolean(s.you?.isHost || s.you?.isCurrent),
        ready: s.status === "choose" || Boolean(s.obhot.pending && !s.card), unit: "題",
        remote: (action) => Tod.emit("tod:obhot", { action }),
      };
    }
    if (mode === "tod-online" && Tod.mode === "online" && Tod.state?.level === "obhot" && Tod.state.obhotActive) return null;
    return null;
  });

  adapters.set("flychess", () => {
    if ((mode !== "fly-solo" && mode !== "fly-online") || !window.Fly) return null;
    const g = Fly.game();
    if (!g || (g.contentLevel || g.mode) !== "obhot" || !g.obhot) return null;
    if (g.status === "won" || g.status === "celebrate") return null;
    const online = Fly.mode !== "solo";
    const current = online ? g.players[g.turn]?.id : null;
    return {
      state: g.obhot, unit: "格",
      canAct: !online || Boolean(Fly.state?.you?.isHost || Fly.state?.you?.id === current),
      ready: g.status === "roll" && !Fly.spinning,
      remote: online ? (action) => Fly.emit("fly:obhot", { action }) : null,
    };
  });

  adapters.set("balddice", () => {
    if (!String(mode).startsWith("bald") || !window.Bald) return null;
    const g = Bald.qgame;
    if (Bald.mode !== "qingqu" || Bald.screen === "lobby" || !g?.obhot) return null;
    return {
      state: g.obhot, canAct: true, unit: "張",
      ready: (!g.current || !g.current.card || Boolean(g.current.obhotWaiting)) && !(Bald.qBusy && Bald.qBusy()),
    };
  });

  function current() {
    for (const [game, fn] of adapters) {
      try {
        const v = fn(mode);
        if (v && v.state) return { ...v, game };
      } catch (err) { console.error(err); }
    }
    return null;
  }

  function removeDialog() {
    const d = document.getElementById("obhot-dialog");
    if (d) d.remove();
  }

  function sync(nextMode) {
    if (nextMode !== undefined) mode = nextMode;
    const view = document.getElementById("view") || document.querySelector("main");
    const ctx = current();
    if (!ctx) {
      removeDialog();
      // Reserve the same top row in local games so changing to OB熱門精選 never moves the stage.
      if (view) {
        const screen = view.querySelector(":scope > [data-stable-game], :scope > .fly-play");
        const fly = Boolean(screen?.classList.contains("fly-play"));
        const game = fly ? "flychess" : screen?.dataset.stableGame;
        const flyGame = fly && window.Fly ? Fly.game() : null;
        const local = game === "kings" || game === "truth" || game === "balddice-qingqu"
          || (fly && mode === "fly-solo" && flyGame?.kind === "spiral" && flyGame.status !== "won" && flyGame.status !== "celebrate");
        if (screen && local) {
          const old = view.querySelector(".obhot-bar");
          if (old) old.remove();
          const id = window.TaskActions ? TaskActions.level(game === "balddice-qingqu" ? "balddice" : game) : "";
          const label = window.GameShell ? GameShell.levelLabel(game === "balddice-qingqu" ? "balddice" : game, id) : "";
          const barHtml = '<div class="obhot-bar stable-level-bar" data-testid="stable-level-bar">'
            + '<div class="obhot-bar-info"><span class="obhot-kicker">題庫</span><strong>' + esc(label) + '</strong></div>'
            + '<button type="button" class="obhot-upgrade" data-action="pm-bar-level" data-testid="stable-bar-level" aria-haspopup="dialog">更換等級 ⇅</button></div>';
          screen.insertAdjacentHTML("afterbegin", barHtml);
        } else {
          const old = view.querySelector(".stable-level-bar");
          if (old) old.remove();
        }
      }
      return;
    }
    const s = ctx.state;
    const top = s.tier >= 4;
    const disabled = ctx.canAct ? "" : " disabled";
    const oldReserved = view && view.querySelector(".stable-level-bar");
    if (oldReserved) oldReserved.remove();
    const bar = '<div class="obhot-bar" data-testid="obhot-bar">'
      + '<div class="obhot-bar-info"><span class="obhot-kicker">OB熱門精選</span>'
      + '<strong data-testid="obhot-tier">恥度 Lv' + s.tier + '</strong>'
      + '<span class="obhot-count">' + (top ? "最高等級" : s.count + " / " + C.OBHOT_EVERY + " " + esc(ctx.unit || "題")) + '</span></div>'
      + (!ctx.remote
        ? '<button type="button" class="obhot-upgrade" data-action="pm-bar-level" data-testid="stable-bar-level" aria-haspopup="dialog">更換等級 ⇅</button>'
        : (top ? "" : '<button type="button" class="obhot-upgrade" data-obhot="manual"' + disabled + ' data-testid="obhot-manual">升級恥度 🔥</button>'))
      + '</div>';
    if (view) {
      const old = view.querySelector(".obhot-bar");
      if (old) old.remove();
      const screen = view.querySelector(":scope > section, :scope > div") ;
      if (screen) screen.insertAdjacentHTML("afterbegin", bar);
      else view.insertAdjacentHTML("afterbegin", bar);
    }
    if (s.pending && s.tier < 4 && (ctx.ready || forcedTotal === s.total + ":" + ctx.game)) {
      let d = document.getElementById("obhot-dialog");
      const html = '<div class="obhot-dialog" role="dialog" aria-modal="true" aria-labelledby="obhot-dialog-title" data-testid="obhot-dialog">'
        + '<p class="eyebrow">OB熱門精選 · 恥度 Lv' + s.tier + '</p>'
        + '<h2 id="obhot-dialog-title">要升級恥度嗎？</h2>'
        + '<p class="fine">已經玩了 ' + C.OBHOT_EVERY + " " + esc(ctx.unit || "題") + '。升級後進入恥度 Lv' + (s.tier + 1) + '，會更火辣一些。</p>'
        + '<p class="fine">對方說停就停，任何人都可以跳過。</p>'
        + (ctx.canAct
          ? '<div class="obhot-dialog-actions"><button type="button" class="btn btn-ghost" data-obhot="stay" data-testid="obhot-stay">繼續維持</button>'
            + '<button type="button" class="btn btn-primary" data-obhot="upgrade" data-testid="obhot-upgrade">升級 🔥</button></div>'
          : '<p class="fine">等待主持人或目前的玩家選擇…</p>')
        + '</div>';
      if (!d) {
        d = document.createElement("div");
        d.id = "obhot-dialog";
        d.className = "obhot-overlay";
        document.body.appendChild(d);
      }
      if (d.innerHTML !== html) d.innerHTML = html;
    } else {
      if (!s.pending) forcedTotal = null;
      removeDialog();
    }
  }

  let forcedTotal = null;

  async function act(action) {
    const ctx = current();
    if (!ctx || busy) return;
    if (!ctx.canAct) { toast("只有主持人或目前的玩家可以調整恥度"); return; }
    const before = ctx.state.tier;
    if (ctx.remote) {
      busy = true;
      try {
        const res = await ctx.remote(action);
        if (!res?.ok) toast(res?.error || "現在還不能調整");
        else if (action === "manual" || action === "upgrade") toast("已升級，下一題開始使用新的恥度等級");
      } finally {
        busy = false;
        repaint();
      }
      return;
    }
    const ok = action === "manual" ? C.obhotUpgrade(ctx.state) : C.obhotChoose(ctx.state, action === "upgrade");
    if (ok && action !== "stay" && ctx.state.tier !== before) toast("已升級到恥度 Lv" + ctx.state.tier + "，下一題開始使用新等級");
    repaint();
  }

  document.addEventListener("click", (event) => {
    const el = event.target.closest && event.target.closest('[data-action="tod-redraw"], [data-action="shuffle-cmd"]');
    if (!el) return;
    const ctx = current();
    if (ctx?.state.pending) {
      event.preventDefault();
      event.stopImmediatePropagation();
      forcedTotal = ctx.state.total + ":" + ctx.game;
      sync();
    }
  }, true);

  document.addEventListener("click", (event) => {
    const el = event.target.closest && event.target.closest("[data-obhot]");
    if (!el) return;
    event.preventDefault();
    event.stopPropagation();
    if (!el.disabled) act(el.dataset.obhot);
  });

  window.OBHotUI = {
    core: C, tiers, officialTiers, sync, act,
    register(gameId, provider) { adapters.set(gameId, provider); },
    create: () => C.obhotCreate(),
    redraw(gameId, state, kind, currentText, renderText) {
      if (!state) return null;
      const all = tiers(gameId, kind);
      const pool = all[state.tier - 1] || [];
      const renderFn = typeof renderText === "function" ? renderText : (t) => t;
      let candidates = pool.map((t, i) => i).filter((i) => {
        if (renderFn(pool[i]) === currentText) return false;
        if (gameId === "flychess" && C.obhotMove(pool[i]).kind !== "task") return false;
        return true;
      });
      if (!candidates.length) return null;
      const used = state.used || [];
      const fresh = candidates.filter((i) => !used.includes(i));
      if (fresh.length) candidates = fresh;
      const index = candidates[Math.floor(Math.random() * candidates.length)];
      state.used = [...used, index];
      state.last = pool[index];
      return { text: pool[index], index, tier: state.tier, move: C.obhotMove(pool[index]) };
    },
    draw(gameId, state, kind) {
      const d = C.obhotDraw(state, tiers(gameId, kind));
      if (!d && state?.pending) toast("請先選擇是否升級恥度");
      return d;
    },
    lines: (text) => String(text || "").split(NL),
  };
})();