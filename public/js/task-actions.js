// In-play task replacement and level changes for local games.
(() => {
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const random = (list) => list[Math.floor(Math.random() * list.length)];
  const unique = (list) => [...new Set(list.filter((x) => typeof x === "string" && x.trim()))];

  function context(game) {
    if (game === "kings") return window.Solo?.active && Solo.model?.court ? Solo.model : null;
    if (game === "truth") return window.Tod?.solo || null;
    if (game === "flychess") return window.Fly?.solo?.game || null;
    if (game === "balddice") return window.Bald?.mode === "qingqu" ? Bald.qgame : null;
    return null;
  }

  function level(game) {
    const s = context(game);
    if (!s) return "";
    if (game === "kings") return s.draft?.intensity || "lv1";
    if (game === "truth") return s.level;
    if (game === "flychess") return s.contentLevel || Fly.solo.mode;
    if (game === "balddice") return s.versionId || "custom";
    return "";
  }

  function busy(game) {
    const s = context(game);
    if (!s) return false;
    if (game === "kings") return s.phase === "fate";
    if (game === "truth") return Boolean(Tod.spinning);
    if (game === "flychess") return Boolean(Fly.spinning || Fly.hotSpin || Fly.partnerSpin);
    if (game === "balddice") return Boolean(Bald.qBusy());
    return false;
  }

  function ready(game) {
    const s = context(game);
    if (!s || busy(game)) return false;
    if (game === "kings") return s.phase === "decree" && Boolean(s.courtTask && s.courtPair);
    if (game === "truth") return s.status === "card" && Boolean(s.card);
    if (game === "flychess") {
      if (Fly.mode !== "solo" || s.status !== "task" || !s.task) return false;
      const t = s.task;
      if (!FlyRules.diceActive(s)) return Boolean(t.text);
      if (Number.isInteger(t.special) && t.special >= 0) return Boolean(t.text);
      if (t.punishMode === "destiny") return Boolean(t.text);
      if (t.punishMode === "chance") return Boolean(t.hotResult);
      return false;
    }
    if (game === "balddice") {
      const c = s.current;
      if (!c || c.done) return false;
      if (c.punishMode === "chance") return Boolean(c.sentence);
      return Boolean(c.card);
    }
    return false;
  }

  function controls(game, enabled) {
    const disabled = enabled ? "" : " disabled";
    return '<div class="task-actions" data-keep="task-actions">'
      + '<button type="button" class="task-action task-swap" data-action="task-swap" data-game="' + game + '" data-testid="task-swap"' + disabled + '>換一題 🔄</button>'
      + '<button type="button" class="task-action task-level" data-action="task-level" data-game="' + game + '" data-testid="task-level" aria-haspopup="dialog"' + disabled + '>換等級 ⇅</button>'
      + '</div>';
  }

  function hotState(game, create = true) {
    const s = context(game);
    if (!s) return null;
    if (!s.obhot && create && window.OBHotCore) s.obhot = s.savedObhot || OBHotCore.obhotCreate();
    if (s.obhot && s.savedObhot) delete s.savedObhot;
    return s.obhot || null;
  }

  function flySource(id) {
    const mode = FlyRules.modeById(id);
    const board = FlyStore.boardFor(mode.id);
    const normalized = FlyRules.normalizeBoard(mode.id, board);
    return {
      mode: mode.id,
      board: normalized,
      pools: FlyStore.loadHotPools(mode.category, FlyStore.poolScope(mode.id), mode.id),
      specials: FlyStore.loadSpecialsFor(mode.id),
    };
  }

  function flyTexts(source, special) {
    if (special >= 0 && source.specials?.length) {
      const texts = unique(source.specials.map((x) => x.text));
      if (texts.length > 1) return texts;
    }
    const texts = unique(source.board.map((cell, i) => {
      const effect = FlyRules.cellEffect(source.mode, i, cell);
      return effect.kind === "task" ? cell.text : "";
    }));
    return texts;
  }

  function currentText(game) {
    const s = context(game);
    if (!s) return "";
    if (game === "kings") return s.courtTask || "";
    if (game === "truth") return s.card?.text || "";
    if (game === "flychess") {
      const t = s.task;
      if (!t) return "";
      return FlyRules.diceActive(s) && t.punishMode === "chance" && t.hotResult ? t.hotResult.sentence : (t.text || "");
    }
    if (game === "balddice") {
      const c = s.current;
      if (!c) return "";
      return c.punishMode === "chance" ? (c.sentence || "") : (c.card || "");
    }
    return "";
  }

  function combo(actions, parts, build, old) {
    const candidates = [];
    for (const action of unique(actions || [])) {
      for (const part of unique(parts || [])) {
        const sentence = build(action, part);
        if (sentence !== old) candidates.push({ action, part, sentence });
      }
    }
    return candidates.length ? random(candidates) : null;
  }

  function record(game, before, changedLevel) {
    const s = context(game);
    if (!s) return;
    if (!Array.isArray(s.swapHistory)) s.swapHistory = [];
    const round = game === "truth" ? s.round : (s.round || 0);
    let who = "";
    if (game === "truth") who = s.current || "";
    if (game === "flychess") who = s.task?.playerName || "";
    if (game === "balddice") who = s.players?.[s.current?.playerIndex]?.name || "";
    s.swapHistory.push({
      round, who, before, after: currentText(game),
      label: changedLevel ? "換等級・換題" : "換題",
      level: level(game),
    });
  }

  function ensureHot(game) {
    const s = context(game);
    const st = hotState(game, true);
    if (game === "flychess" && s) s.obhotTiers = OBHotUI.tiers("flychess");
    if (game === "balddice" && s) s.obhotTiers = OBHotUI.tiers("balddice");
    return st;
  }

  function applyLevel(game, id, tier) {
    const s = context(game);
    if (!s) return;
    const previous = level(game);
    if (game === "kings") {
      s.draft.intensity = id;
      s.draft.command = null;
      s.draft.numbers = [];
      s.draft.mode = "deck";
      s.draft.initialized = true;
    } else if (game === "truth") {
      s.level = id;
      if (previous !== id) s.used = {};
    } else if (game === "flychess") {
      const source = flySource(id);
      s.contentLevel = id;
      s.contentBoard = source.board;
      s.contentSpecials = source.specials;
      s.hotPools = FlyRules.normalizeHotPools(source.pools);
      Fly.solo.mode = id;
    } else if (game === "balddice") {
      if (previous !== id) {
        BaldRules.setQingquDeck(s, Bald.versionCards(id));
        s.pools = Bald.poolsForVersion(id);
      }
      s.versionId = id;
      if (Bald.qsetup) Bald.qsetup.activeVersion = id;
    }

    if (id === "obhot") {
      const st = ensureHot(game);
      if (Number.isInteger(tier) && tier >= 1 && tier <= 4 && st.tier !== tier) {
        st.tier = tier;
        st.count = 0;
        st.used = [];
        st.last = null;
        st.pending = false;
      } else if (Number.isInteger(tier) && st.pending) {
        st.count = 0;
        st.pending = false;
      }
    } else if ((game === "flychess" || game === "balddice") && s.obhot) {
      s.savedObhot = s.obhot;
      delete s.obhot;
      if (game === "balddice" && s.current) s.current.obhotWaiting = false;
    }
    GameShell.patchPrefs(game, { level: id });
  }

  function redraw(game, changedLevel) {
    if (!ready(game)) return false;
    const s = context(game);
    const id = level(game);
    const before = currentText(game);
    const fail = () => {
      if (!changedLevel) KG.toast("這個等級沒有其他可更換的題目");
      return false;
    };
    if (game === "kings") return Boolean(Solo.courtRedraw(changedLevel ? "level" : ""));
    if (game === "truth") {
      if (!Tod.redrawSolo(Boolean(changedLevel))) return false;
      record(game, before, changedLevel);
      return true;
    }
    const hot = id === "obhot";
    if (game === "flychess") {
      const t = s.task;
      const res = t.hotResult;
      const chance = FlyRules.diceActive(s) && t.punishMode === "chance" && !(Number.isInteger(t.special) && t.special >= 0);
      if (chance && !hot && res && res.targetName) {
        const tier = FlyRules.diceTierForCell(s, t.cell);
        const pool = s.hotPools?.[tier] || {};
        const chosen = combo(pool.actions, pool.parts,
          (action, part) => res.moverName + " 對 " + res.targetName + " 的 " + part + " 執行「" + action + "」× " + res.duration,
          res.sentence);
        if (!chosen) return fail();
        const actions = pool.actions || [];
        const parts = pool.parts || [];
        Object.assign(res, chosen, {
          actionFace: (Math.max(0, actions.indexOf(chosen.action)) % 6) + 1,
          partFace: (Math.max(0, parts.indexOf(chosen.part)) % 6) + 1,
        });
        t.text = chosen.action;
        delete t.cardOverride;
      } else {
        let next = "";
        if (hot) {
          const st = ensureHot(game);
          const current = chance && res ? (t.cardOverride ? res.sentence.replace(/^.*?「/, "").replace(/」×.*$/, "") : "") : t.text;
          const drawn = OBHotUI.redraw("flychess", st, undefined, current);
          if (drawn) {
            next = drawn.text;
            t.obhotTier = drawn.tier;
          }
        } else {
          let pool;
          if (s.contentLevel) {
            pool = flyTexts({ mode: id, board: s.contentBoard || [], specials: s.contentSpecials || [] }, Number.isInteger(t.special) ? t.special : -1);
          } else {
            pool = flyTexts({ mode: s.mode, board: s.board || [], specials: s.specials || [] }, Number.isInteger(t.special) ? t.special : -1);
          }
          pool = pool.filter((x) => x !== t.text);
          if (pool.length) next = random(pool);
        }
        if (!next) return fail();
        t.text = next;
        t.swappedTask = true;
        if (res) {
          if (!res.targetName) {
            // Keep the existing no-target result.
          } else if (chance) {
            t.cardOverride = true;
            res.sentence = res.moverName + " 對 " + res.targetName + " 執行「" + next + "」× " + res.duration;
          } else if (Number.isInteger(t.special) && t.special >= 0) {
            res.sentence = res.moverName + " 對 " + res.targetName + "：⭐ " + next + " × " + res.duration;
          } else {
            res.sentence = res.moverName + " 對 " + res.targetName + " 執行「" + next + "」× " + res.duration;
          }
        }
      }
      record(game, before, changedLevel);
      return true;
    }
    if (game === "balddice") {
      const c = s.current;
      const chance = c.punishMode === "chance";
      const who = s.players[c.playerIndex]?.name || "";
      if (chance && !hot) {
        const pool = Bald.tierPool(s);
        if (c.target?.empty) return fail();
        const chosen = combo(pool.actions, pool.parts,
          (action, part) => who + " 對 " + (c.target?.label || "") + " 的 " + part + " 執行「" + action + "」× " + c.duration,
          c.sentence);
        if (!chosen) return fail();
        c.action = chosen.action;
        c.part = chosen.part;
        c.sentence = chosen.sentence;
        delete c.cardOverride;
      } else {
        let next = "";
        const previousCard = chance ? (c.cardOverride || "") : c.card;
        if (hot) {
          const drawn = OBHotUI.redraw("balddice", ensureHot(game), undefined, previousCard || "");
          next = drawn ? drawn.text : "";
        } else {
          let candidates = (s.pile || []).map((text, index) => ({ text, index })).filter((x) => x.text && x.text !== previousCard);
          if (!candidates.length) {
            candidates = (s.deck || []).map((text) => ({ text, index: -1 })).filter((x) => x.text && x.text !== previousCard);
          }
          if (candidates.length) {
            const chosen = chance ? random(candidates) : candidates[candidates.length - 1];
            next = chosen.text;
            if (chosen.index >= 0) s.pile.splice(chosen.index, 1);
          }
        }
        if (!next) return fail();
        if (chance) {
          c.cardOverride = next;
          c.sentence = c.target?.empty ? "沒有符合的對象，罰喝一杯"
            : who + " 對 " + (c.target?.label || "") + " 執行「" + next + "」× " + c.duration;
        } else c.card = next;
      }
      record(game, before, changedLevel);
      return true;
    }
    return false;
  }

  function fade() {
    const el = document.querySelector(".stable-task .stable-task-scroll");
    if (!el) return;
    el.scrollTop = 0;
    if (el.animate && !(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) {
      el.animate([{ opacity: .45 }, { opacity: 1 }], { duration: 140, easing: "ease-out" });
    }
  }

  function swap(game) {
    const ok = redraw(game, false);
    App.repaint();
    if (ok) fade();
    return ok;
  }

  function showHistory(game) {
    if (game === "kings") {
      const button = document.querySelector('[data-action="court-history"]');
      if (button) button.click();
      return;
    }
    const s = context(game);
    const list = s?.swapHistory || [];
    KG.openModal('<div class="modal-back"><div class="modal-card pm-history" role="dialog" aria-modal="true" data-testid="task-history-dialog">'
      + '<h2>典籍回顧</h2>'
      + (list.length ? '<ol class="pm-history-list">' + list.map((h) =>
        '<li data-testid="history-swap"><span class="pm-history-round">' + (h.round ? "第 " + h.round + (game === "truth" ? " 題" : " 回合") + " · " : "") + esc(h.label) + '</span>'
        + (h.who ? '<span class="pm-history-pair">' + esc(h.who) + '</span>' : "")
        + '<span class="pm-history-task">「' + esc(h.before) + '」</span>'
        + '<span class="pm-history-skip">換題：' + esc(h.after) + '</span></li>').join("") + '</ol>'
        : '<p class="fine">還沒有換題紀錄。</p>')
      + '<button type="button" class="btn btn-primary" data-modal-close="1">關閉</button></div></div>');
  }

  document.addEventListener("click", (event) => {
    const el = event.target.closest && event.target.closest('[data-action="task-swap"], [data-action="task-level"], [data-action="task-history"]');
    if (!el) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (el.disabled) return;
    const action = el.dataset.action;
    const c = window.PlayFlow && PlayFlow.ctx();
    const game = el.dataset.game || c?.game;
    if (!game) return;
    if (action === "task-swap") {
      const s = context(game);
      // A replacement does not consume another turn of the OB熱門精選 counter.
      if (s) swap(game);
    } else if (action === "task-level") {
      if (ready(game)) PlayFlow.openLevels(true);
    } else if (action === "task-history") {
      PlayFlow.closeGear();
      showHistory(game);
    }
  }, true);

  window.TaskActions = { controls, ready, busy, level, context, applyLevel, redraw, swap, fade, hotState, showHistory, flySource, flyTexts };
})();
