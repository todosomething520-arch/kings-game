// 專屬題庫: per-account copies of all registered games' levels, stored on the server.
(() => {
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const MAX_LINES = 500;
  const MAX_LEN = 200;
  const OFFER_KEY = "party-mydeck-upload-offer-v1";
  const state = {};
  const editor = { game: "kings", level: null, drafts: {}, saved: {}, confirm: null, pendingTab: null, message: "", error: false, offer: null, busy: false };

  function stateFor(game) {
    if (!state[game]) state[game] = { loaded: false, loading: null, levels: {} };
    return state[game];
  }
  function cfgFor(game) {
    return window.GameRegistry ? window.GameRegistry.byId(game) : null;
  }

  function toast(msg) { if (window.KG && KG.toast) KG.toast(msg); }
  function repaint() { if (window.App && App.repaint) App.repaint(); }
  function loggedIn() { return Boolean(window.App && App.user && App.user()); }

  async function api(url, options) {
    const res = await fetch(url, { credentials: "same-origin", cache: "no-store", ...options });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) { const err = new Error(body.error || "操作失敗"); err.status = res.status; throw err; }
    return body;
  }

  function load(game, force = false) {
    const s = stateFor(game);
    if (!loggedIn()) { s.levels = {}; s.loaded = true; return Promise.resolve(s.levels); }
    if (s.loading) return s.loading;
    if (s.loaded && !force) return Promise.resolve(s.levels);
    s.loading = api("/api/my-decks/" + encodeURIComponent(game)).then((data) => {
      s.levels = data.levels || {};
      s.loaded = true;
      return s.levels;
    }).catch(() => s.levels).finally(() => { s.loading = null; });
    return s.loading;
  }

  function override(game, level) {
    const row = stateFor(game).levels[level];
    return row && row.lists ? row.lists : null;
  }

  function lines(text) {
    return String(text ?? "").split(/\r?\n/).map((l) => l.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim()).filter(Boolean);
  }

  function baseFields(game) {
    const cfg = cfgFor(game);
    if (cfg && cfg.contentShape === "truth-dare" || game === "truth") {
      return [{ key: "truths", label: "真心話" }, { key: "dares", label: "大冒險" }];
    }
    if (cfg && cfg.contentShape === "board-50" || game === "flychess") {
      return [{ key: "cards", label: "棋盤格子任務（共 50 格）" }];
    }
    return [{ key: "cards", label: "懲罰內容" }];
  }

  function fields(game, id = editor.level) {
    const base = baseFields(game);
    if (id !== "obhot" || !window.OBHotCore) return base;
    const out = [];
    for (let tier = 0; tier < 4; tier++) {
      for (const f of base) out.push({
        key: "obhot_" + f.key + "_" + (tier + 1),
        base: f.key, tier,
        label: "OB熱門精選 恥度 Lv" + (tier + 1) + "・" + (f.key === "cards" ? "題目內容" : f.label),
      });
    }
    return out;
  }

  function baseLevelTabs(game) {
    if ((game === "kings" || game === "truth") && window.DeckVersions) {
      return DeckVersions.allLevels(game).map((l) => ({
        id: String(l.id),
        name: l.name,
        custom: Boolean(l.custom),
        legacy: l.id === "lv6" || l.id === "lv7",
        heat: l.heat,
        tag: l.pinned ? "置頂" : "",
        visId: !l.custom ? (game + ":level:" + l.id) : null,
      }));
    }
    const cfg = cfgFor(game);
    const base = cfg && Array.isArray(cfg.levels) ? cfg.levels : [];
    return base
      .filter((l) => !l.visId || !window.Visibility || !Visibility.blocked(l.visId))
      .map((l) => ({
        id: String(l.id),
        tag: l.tag || "",
        name: l.name,
        custom: !l.official,
        legacy: Boolean(l.legacy),
        heat: l.heat || 1,
        visId: l.visId || null,
      }));
  }

  function flyCustomVersions() {
    try {
      const cfg = window.FlyStore && FlyStore.loadSpecialVersions ? FlyStore.loadSpecialVersions() : null;
      return cfg ? [...(cfg.multi?.custom || []), ...(cfg.custom || [])] : [];
    } catch { return []; }
  }
  function levelTabs(game) {
    const tabs = baseLevelTabs(game);
    const extras = game === "flychess" ? flyCustomVersions() : game === "balddice" && window.GameShell && GameShell.customVersions ? GameShell.customVersions("balddice") : [];
    for (const v of extras) {
      if (!tabs.some((t) => t.id === v.id)) tabs.push({ id: String(v.id), name: v.name || "自訂版本", custom: true, legacy: false, heat: 6, tag: "", visId: null });
    }
    if (!window.VersionOrder) return tabs;
    const groups = new Map();
    const keyOf = (t) => game === "flychess" ? "flychess-" + (t.id.startsWith("special-") ? "special" : "multi") : game === "balddice" ? "balddice-qingqu" : game;
    for (const t of tabs) {
      if (t.id === "obhot") continue;
      const key = keyOf(t);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(t);
    }
    const counts = new Map();
    for (const [key, group] of groups) { groups.set(key, VersionOrder.order(key, group)); counts.set(key, 0); }
    const pinned = tabs.filter((t) => t.id === "obhot");
    return [...pinned, ...tabs.filter((t) => t.id !== "obhot").map((t) => {
      const key = keyOf(t), n = counts.get(key);
      counts.set(key, n + 1);
      return groups.get(key)[n];
    })];
  }

  function tabLabel(t) {
    if (t.tag) return t.tag + " " + t.name;
    if (!t.custom) return "Lv" + t.heat + " " + t.name;
    if (t.legacy) return "Lv" + t.id.slice(2) + " " + t.name;
    return "自訂 " + t.name;
  }

  function tabLocked(tab) {
    return Boolean(tab && tab.visId && window.Visibility && Visibility.lockBlocked(tab.visId));
  }

  // Content shown when this account has no saved copy.
  function baseLists(game, id) {
    if (id === "obhot" && window.OBHotCore) {
      const official = window.OfficialContent?.content?.obhot?.[game]?.tiers;
      const flat = (OBHotCore.obhotValidTiers(official) ? official : OBHotCore.obhotTiers()).flat();
      if (game === "truth" || cfgFor(game)?.contentShape === "truth-dare") return { truths: flat.slice(), dares: flat.slice() };
      return { cards: flat };
    }
    if (game === "kings") {
      if (/^lv[1-5]$/.test(id)) {
        return { cards: DeckCore.BUILTIN.filter((row) => row[0] === id).map((row) => row[2]) };
      }
      const v = window.DeckVersions && DeckVersions.find("kings", id);
      return { cards: v ? (v.entries || []).map((e) => e.template) : [] };
    }
    if (game === "truth") {
      if (/^lv[1-5]$/.test(id)) {
        return { truths: [...(TodDeck.TRUTH[id] || [])], dares: [...(TodDeck.DARE[id] || [])] };
      }
      const v = window.DeckVersions && DeckVersions.find("truth", id);
      return {
        truths: v ? (v.truths || []).map((e) => e.text) : [],
        dares: v ? (v.dares || []).map((e) => e.text) : [],
      };
    }
    if (game === "flychess") {
      const custom = flyCustomVersions().find((v) => v.id === id);
      const official = window.OfficialContent && OfficialContent.fly(id);
      if (custom && Array.isArray(custom.board) && custom.board.length) return { cards: custom.board.map((c) => typeof c === "string" ? c : String(c?.text || "")) };
      if (official && Array.isArray(official.board) && official.board.length) {
        return { cards: official.board.map((c) => typeof c === "string" ? c : String(c?.text || "")) };
      }
      if (window.FlyRules) {
        return { cards: FlyRules.defaultBoard(id).map((c) => String(c.text || "")) };
      }
      return { cards: [] };
    }
    if (game === "balddice") {
      const custom = window.GameShell && GameShell.customVersions ? GameShell.customVersions("balddice").find((v) => v.id === id) : null;
      if (custom && window.Bald && typeof Bald.versionCards === "function" && !override("balddice", id)) return { cards: [...Bald.versionCards(id)] };
      if (custom && Array.isArray(custom.cards)) return { cards: [...custom.cards] };
      const official = window.OfficialContent && OfficialContent.bald(id);
      if (official && Array.isArray(official.cards) && official.cards.length) {
        return { cards: [...official.cards] };
      }
      if (window.Bald && typeof Bald.defaultBuiltinCards === "function") {
        return { cards: [...Bald.defaultBuiltinCards(id)] };
      }
      if (window.BaldRules) return { cards: [...BaldRules.DEFAULT_QINGQU_CARDS] };
      return { cards: [] };
    }
    // Generic fallback for any future game registered in GameRegistry
    const cfg = cfgFor(game);
    const lv = cfg && (cfg.levels || []).find((l) => l.id === id);
    if (cfg && cfg.contentShape === "truth-dare") {
      return { truths: [...(lv?.defaultTruths || [])], dares: [...(lv?.defaultDares || [])] };
    }
    return { cards: [...(lv?.defaultCards || [])] };
  }

  function currentLists(game, id) {
    return override(game, id) || baseLists(game, id);
  }

  function pendingDraft(game, id) {
    const row = stateFor(game).levels[id];
    return row && row.draft ? row.draft : null;
  }
  function appliedInfo(game, id) {
    const own = override(game, id);
    return own ? { lists: own, personal: true } : { lists: baseLists(game, id), personal: false };
  }
  function editorInfo(game, id) {
    const d = pendingDraft(game, id);
    if (!d) return appliedInfo(game, id);
    return d.lists ? { lists: d.lists, personal: true } : { lists: baseLists(game, id), personal: false };
  }
  function explicitCell(id, i, cell) {
    const R = FlyRules;
    const e = R.cellEffect(id, i, cell);
    if (e.kind !== "task") {
      const label = R.effectLabel(e.kind, e.steps || 1);
      return { text: label, label, back: e.kind === "back" ? (e.steps || 1) : 0, forward: e.kind === "forward" ? (e.steps || 1) : 0, reroll: e.kind === "reroll" };
    }
    return { text: String(cell?.text || ""), label: String(cell?.label || ""), back: 0, forward: 0, reroll: false };
  }
  function legacyFly(id, lists) {
    const base = FlyRules.defaultBoard(id);
    return base.map((cell, i) => lists.cards && lists.cards[i] !== undefined ? { ...cell, text: lists.cards[i] } : cell);
  }
  function flyCells(id, info) {
    const R = FlyRules;
    let board;
    if (Array.isArray(info.lists.cells)) {
      board = info.lists.cells;
    } else if (info.personal) {
      board = R.normalizeBoard(id, legacyFly(id, info.lists));
    } else {
      let local = null;
      if (flyCustomVersions().some((v) => v.id === id)) {
        try { local = (JSON.parse(localStorage.getItem("flychess-boards-v2") || "{}") || {})[id] || null; } catch { local = null; }
      }
      const official = window.OfficialContent && OfficialContent.fly(id);
      board = R.normalizeBoard(id, local || (official && Array.isArray(official.board) && official.board.length ? official.board : R.defaultBoard(id)));
    }
    return board.map((c, i) => explicitCell(id, i, c));
  }
  function isFlyBoard(game, id) {
    return game === "flychess" && id !== "obhot" && Boolean(window.FlyRules);
  }

  function fieldText(game, id, info, f) {
    const lists = info.lists;
    if (f.tier !== undefined) {
      const C = window.OBHotCore;
      const stored = lists.tiers && lists.tiers[f.base];
      if (Array.isArray(stored) && stored.length === 4) return (stored[f.tier] || []).join("\n");
      let list = lists[f.base] || [];
      if (!info.personal) {
        const official = window.OfficialContent?.content?.obhot?.[game]?.tiers;
        return (C.obhotValidTiers(official) ? official : C.obhotTiers())[f.tier].join("\n");
      }
      if (!list.length) {
        const other = f.base === "truths" ? "dares" : f.base === "dares" ? "truths" : null;
        if (other && Array.isArray(lists[other]) && lists[other].length) {
          const ot = lists.tiers && lists.tiers[other];
          if (C.obhotValidTiers(ot)) return ot[f.tier].join("\n");
          list = lists[other];
        } else return "";
      }
      let split;
      if (list.length < 4) split = C.obhotTiers(list).map((t, i) => t.length ? t : [list[Math.min(i, list.length - 1)]]);
      else split = C.obhotTiers(list).map((t) => t.length ? t : [list[0]]);
      return split[f.tier].join("\n");
    }
    if (isFlyBoard(game, id)) return flyCells(id, info).map((c) => c.text).filter(Boolean).join("\n");
    return (lists[f.key] || []).join("\n");
  }

  function draftText(game, id, key) {
    const d = editor.drafts[game + ":" + id];
    if (d && key in d) return d[key];
    return savedText(game, id, key);
  }

  function savedText(game, id, key) {
    const f = fields(game, id).find((x) => x.key === key);
    const info = editorInfo(game, id);
    return f ? fieldText(game, id, info, f) : (info.lists[key] || []).join("\n");
  }

  function same(a, b) { return lines(a).join("\n") === lines(b).join("\n"); }

  function dirty(game, id) {
    return fields(game, id).some((f) => !same(draftText(game, id, f.key), savedText(game, id, f.key)));
  }

  function pending(game, id, includeLocal = false) {
    const d = pendingDraft(game, id);
    const applied = appliedInfo(game, id);
    return fields(game, id).some((f) => {
      const text = includeLocal ? draftText(game, id, f.key) : savedText(game, id, f.key);
      return !same(text, fieldText(game, id, applied, f));
    }) || Boolean(d && d.action === "remove" && override(game, id) && !(includeLocal && dirty(game, id)));
  }

  function draftStateHtml(game, id) {
    const unsaved = dirty(game, id);
    const stored = pending(game, id);
    const differs = pending(game, id, true);
    if (differs || stored) {
      if (stored) return '<div class="mydeck-draft is-pending" data-testid="mydeck-draft-state" role="status"><span class="mydeck-draft-dot" aria-hidden="true"></span><div><b>有未送出的草稿</b><small>草稿已儲存在帳號。遊戲仍使用目前套用的內容，按「送出更新」才會生效。' + (unsaved ? "另有尚未儲存的變更。" : "") + '</small></div></div>';
      return '<div class="mydeck-draft is-pending" data-testid="mydeck-draft-state" role="status"><span class="mydeck-draft-dot" aria-hidden="true"></span><div><b>有尚未儲存的變更</b><small>按「儲存修改」可存成帳號草稿，或按「送出更新」立即套用。</small></div></div>';
    }
    return '<div class="mydeck-draft" data-testid="mydeck-draft-state" role="status"><div><b>與遊戲使用中的版本一致</b><small>' + (unsaved ? "有尚未儲存的變更。" : "「儲存修改」只存草稿；「送出更新」會立即套用到你的遊戲。") + '</small></div></div>';
  }

  function builtinLegacy(game, id) {
    if (game === "kings") {
      const l = DeckCore.defaultCustomDeck().levels.find((x) => x.id === id);
      return { cards: (l?.entries || []).map((e) => e.template) };
    }
    const l = TodDeck.defaultTodDeck().levels.find((x) => x.id === id);
    return { truths: (l?.truths || []).map((e) => e.text), dares: (l?.dares || []).map((e) => e.text) };
  }

  function localContent(game) {
    const out = [];
    if ((game !== "kings" && game !== "truth") || !window.DeckVersions) return out;
    const legacyDefaults = {};
    for (const id of ["lv6", "lv7"]) legacyDefaults[id] = builtinLegacy(game, id);
    for (const v of DeckVersions.localCustoms(game)) {
      const lists = game === "kings"
        ? { cards: (v.entries || []).map((e) => e.template) }
        : { truths: (v.truths || []).map((e) => e.text), dares: (v.dares || []).map((e) => e.text) };
      const isLegacy = v.id === "lv6" || v.id === "lv7";
      if (isLegacy && JSON.stringify(lists) === JSON.stringify(legacyDefaults[v.id])) continue;
      if (!Object.values(lists).some((list) => list.length)) continue;
      out.push({ id: v.id, name: v.name, lists, legacy: isLegacy });
    }
    return out;
  }

  function offerDismissed(game) {
    try { return (JSON.parse(localStorage.getItem(OFFER_KEY) || "{}") || {})[game] === true; } catch { return false; }
  }
  function dismissOffer(game) {
    let all = {};
    try { all = JSON.parse(localStorage.getItem(OFFER_KEY) || "{}") || {}; } catch { all = {}; }
    all[game] = true;
    try { localStorage.setItem(OFFER_KEY, JSON.stringify(all)); } catch { /* ignore */ }
  }

  function computeOffer(game) {
    const rows = stateFor(game).levels || {};
    const candidates = localContent(game).filter((c) => !(rows[c.id] && rows[c.id].lists));
    return candidates.length ? candidates : null;
  }

  async function open(game, level) {
    const cfg = cfgFor(game);
    game = cfg ? cfg.id : (game === "truth" ? "truth" : "kings");
    if (!loggedIn()) { toast("請先登入"); return; }
    editor.game = game;
    editor.message = "";
    editor.confirm = null;
    editor.pendingTab = null;
    if (window.App && App.showMyDeck) App.showMyDeck(game);
    await load(game, true);
    const tabs = levelTabs(game);
    editor.level = level && tabs.some((t) => t.id === level) ? level : (tabs[0] && tabs[0].id);
    editor.offer = offerDismissed(game) ? null : computeOffer(game);
    repaint();
    window.scrollTo(0, 0);
  }

  function statusHtml(game, id, f, i) {
    const items = lines(draftText(game, id, f.key));
    const seen = new Set();
    const dups = new Set();
    for (const item of items) { if (seen.has(item)) dups.add(item); else seen.add(item); }
    const problems = [];
    if (items.length > MAX_LINES) problems.push("最多 " + MAX_LINES + " 行");
    const long = items.findIndex((x) => [...x].length > MAX_LEN);
    if (long >= 0) problems.push("第 " + (long + 1) + " 行超過 " + MAX_LEN + " 個字");
    if (items.some((x) => /[<>]/.test(x))) problems.push("不能包含 < 或 >");
    return '<div class="bulk-status"><span data-testid="mydeck-count' + (i ? "-" + i : "") + '">共 ' + items.length + ' 行</span><span class="bulk-limit">最多 ' + MAX_LINES + ' 行・每行 ' + MAX_LEN + ' 字</span></div>'
      + (dups.size ? '<div class="bulk-warning" data-testid="mydeck-dup' + (i ? "-" + i : "") + '">注意：有 ' + (items.length - seen.size) + ' 行重複：' + esc([...dups].slice(0, 3).join("、")) + (dups.size > 3 ? " 等" : "") + "</div>" : "")
      + (problems.length ? '<p class="bulk-error">' + esc(problems.join("；")) + "</p>" : "");
  }

  function restoreText(game, tab) {
    if (!tab.custom) return "確定要把「" + tabLabel(tab) + "」的官方題庫載入草稿嗎？按「送出更新」後，遊戲才會使用預設內容。";
    if (tab.legacy) return "確定要把「" + tabLabel(tab) + "」還原成遊戲內建的預設內容嗎？你的專屬題目會被取代。";
    const row = stateFor(game).levels[tab.id];
    return row && row.hasOrigin
      ? "確定要把「" + tab.name + "」還原成建立時的內容嗎？你的專屬題目會被取代。"
      : "「" + tab.name + "」沒有建立時的內容紀錄，還原後會清空這個版本的專屬題目。確定嗎？";
  }

  function html() {
    const game = editor.game;
    const cfg = cfgFor(game);
    const gameName = cfg ? cfg.name : (game === "truth" ? "真心話大冒險" : "國王遊戲");
    const tabs = levelTabs(game);
    if (!editor.level || !tabs.some((t) => t.id === editor.level)) editor.level = tabs[0] && tabs[0].id;
    const id = editor.level;
    const tab = tabs.find((t) => t.id === id) || { id, name: "", custom: false };
    const locked = tabLocked(tab);
    const mine = Boolean(override(game, id));
    const source = mine ? "目前使用：我的專屬題庫" : (tab.custom ? "目前使用：本機預設內容" : "目前使用：官方題庫");
    const offer = editor.offer && editor.offer.length
      ? '<div class="bulk-confirm" data-testid="mydeck-offer"><p>發現這支手機上有 ' + editor.offer.length + ' 個舊的自訂題庫，要上傳到你的帳號嗎？（不會刪除原本的手機資料）</p><div class="bulk-actions"><button type="button" class="bulk-primary" data-action="mydeck-upload" data-testid="mydeck-upload">上傳到帳號</button><button type="button" data-action="mydeck-upload-no">先不用</button></div></div>'
      : "";
    const confirm = editor.confirm === "restore"
      ? '<div class="bulk-confirm" data-testid="mydeck-restore-confirm"><p>' + esc(restoreText(game, tab)) + '</p><div class="bulk-actions"><button type="button" class="bulk-primary" data-action="mydeck-restore-yes" data-testid="mydeck-restore-yes">確定還原</button><button type="button" data-action="mydeck-cancel">取消</button></div></div>'
      : editor.confirm === "switch"
        ? '<div class="bulk-confirm" data-testid="mydeck-switch-confirm"><p>這個等級有尚未儲存的修改。要先儲存成草稿再切換嗎？</p><div class="bulk-actions"><button type="button" data-action="mydeck-switch-save" data-testid="mydeck-switch-save">儲存草稿並切換</button><button type="button" data-action="mydeck-switch-discard">不儲存，切換</button><button type="button" data-action="mydeck-cancel">留在這裡</button></div></div>'
        : editor.confirm === "leave"
          ? '<div class="bulk-confirm" data-testid="mydeck-leave-confirm"><p>這個等級有尚未儲存的修改，確定要離開嗎？</p><div class="bulk-actions"><button type="button" data-action="mydeck-cancel">留在這裡</button><button type="button" class="bulk-primary" data-action="mydeck-leave-yes">離開</button></div></div>'
          : "";
    return '<section class="screen mydeck" data-testid="mydeck-' + esc(game) + '">'
      + '<p class="eyebrow">' + esc(gameName) + '</p>'
      + '<h1>專屬題庫</h1>'
      + '<p class="lede">編輯你自己的題庫，只套用在你的帳號，不會改到官方題庫，也不會影響其他玩家。儲存在帳號裡，換手機登入也看得到。</p>'
      + offer
      + '<div class="mydeck-tabs" style="--tab-cols:' + (tabs.length <= 4 ? Math.max(1, tabs.length) : tabs.length <= 8 ? Math.ceil(tabs.length / 2) : 4) + '" role="tablist" aria-label="選擇等級" data-testid="mydeck-tabs">'
      + tabs.map((t) => {
        const tag = t.tag || (!t.custom ? "Lv" + t.heat : t.legacy ? "Lv" + t.id.slice(2) : "自訂");
        const dot = pending(game, t.id) ? '<i class="mydeck-dot is-draft" aria-label="有未送出的草稿" title="有未送出的草稿">●</i>' : override(game, t.id) ? '<i class="mydeck-dot" aria-label="已自訂">●</i>' : "";
        return '<button type="button" role="tab" class="mydeck-tab' + (t.id === id ? " is-on" : "") + (tabLocked(t) ? " is-locked" : "") + '" aria-selected="' + (t.id === id) + '" title="' + esc(tabLabel(t)) + '" data-action="mydeck-tab" data-level="' + esc(t.id) + '" data-testid="mydeck-tab-' + esc(t.id) + '"><span class="mydeck-tab-tag">' + (tabLocked(t) ? "🔒 " : "") + esc(tag) + '</span> <span class="mydeck-tab-name">' + esc(t.name) + '</span>' + dot + "</button>";
      }).join("")
      + "</div>"
      + (locked ? '<p class="mydeck-lock-banner" data-testid="mydeck-locked">🔒 這個等級目前上鎖，即將開放解鎖，暫時無法儲存專屬題庫。</p>' : "")
      + '<p class="mydeck-source" data-testid="mydeck-source">' + esc(tabLabel(tab)) + "・" + source + (dirty(game, id) ? "・尚未儲存" : "") + "</p>"
      + '<div data-mydeck-draft-wrap>' + draftStateHtml(game, id) + '</div>'
      + (id === "obhot" ? '<div class="mydeck-tabs mydeck-tier-tabs" role="tablist" aria-label="選擇恥度等級">' + [0, 1, 2, 3].map((t) => '<button type="button" role="tab" class="mydeck-tab' + ((editor.tier || 0) === t ? " is-on" : "") + '" aria-selected="' + ((editor.tier || 0) === t) + '" data-action="mydeck-tier" data-tier="' + t + '" data-testid="mydeck-tier-' + (t + 1) + '">恥度 Lv' + (t + 1) + '</button>').join("") + '</div>' : "")
      + fields(game).map((f, i) => {
        if (f.tier !== undefined && f.tier !== (editor.tier || 0)) return "";
        return '<div class="bulk-field mydeck-field">'
        + '<div class="bulk-toolbar"><label for="mydeck-text-' + i + '">' + esc(f.label) + '（一行一題，空行自動忽略）</label>'
        + '<button type="button" data-action="mydeck-copy" data-index="' + i + '" data-testid="mydeck-copy' + (i ? "-" + i : "") + '">全部複製</button>'
        + '<button type="button" data-action="mydeck-clear" data-index="' + i + '" data-testid="mydeck-clear' + (i ? "-" + i : "") + '"' + (locked ? " disabled" : "") + '>清空</button></div>'
        + '<textarea id="mydeck-text-' + i + '" class="mydeck-text" rows="' + (baseFields(game).length > 1 || id === "obhot" ? 7 : 8) + '" data-mydeck="' + f.key + '" data-de-game="' + esc(game) + '" data-de-level="' + esc(id) + '" data-testid="mydeck-text' + (i ? "-" + i : "") + '" spellcheck="false"' + (locked ? " readonly" : "") + '>' + esc(draftText(game, id, f.key)) + "</textarea>"
        + '<div data-mydeck-status="' + i + '">' + statusHtml(game, id, f, i) + "</div></div>"; }).join("")
      + '<p class="bulk-message' + (editor.error ? " is-error" : "") + '" role="status" aria-live="polite" data-testid="mydeck-message">' + esc(editor.message) + "</p>"
      + confirm
      + '<div class="mydeck-buttons">'
      + '<div class="mydeck-save-actions">'
      + '<button type="button" class="btn btn-ghost mydeck-draft-save" data-action="mydeck-save" data-testid="mydeck-save"' + (editor.busy || locked ? " disabled" : "") + '>儲存修改</button>'
      + '<button type="button" class="btn btn-primary" data-action="mydeck-publish" data-testid="mydeck-publish"' + (editor.busy || locked ? " disabled" : "") + '>送出更新</button>'
      + '</div>'
      + '<p class="fine mydeck-save-help">「儲存修改」：儲存為帳號草稿，換手機也看得到，遊戲暫時不會使用。<br>「送出更新」：立即套用，之後開始的遊戲會使用新內容。</p>'
      + (pendingDraft(game, id) ? '<button type="button" class="text-btn" data-action="mydeck-discard-draft" data-testid="mydeck-discard-draft"' + (editor.busy || locked ? " disabled" : "") + '>捨棄草稿，回到目前套用的版本</button>' : "")
      + '<button type="button" class="btn btn-ghost mydeck-restore" data-action="mydeck-restore" data-testid="mydeck-restore"' + (locked ? " disabled" : "") + '>還原預設</button>'
      + '<button type="button" class="btn btn-ghost" data-action="mydeck-back" data-testid="mydeck-back">返回</button>'
      + "</div>"
      + '<p class="fine">「還原預設」：官方等級回到官方題庫；自訂版本回到預設或建立時的內容。</p>'
      + "</section>";
  }

  function refreshStatus() {
    const game = editor.game;
    fields(game).forEach((f, i) => {
      const box = document.querySelector('[data-mydeck-status="' + i + '"]');
      if (box) box.innerHTML = statusHtml(game, editor.level, f, i);
    });
  }

  function setDraft(key, value) {
    const k = editor.game + ":" + editor.level;
    editor.drafts[k] = editor.drafts[k] || {};
    editor.drafts[k][key] = value;
  }

  function collect(game, id) {
    const lists = {};
    if (id === "obhot" && window.OBHotCore) {
      lists.tiers = {};
      for (const f of baseFields(game)) { lists[f.key] = []; lists.tiers[f.key] = []; }
      for (const f of fields(game, id)) {
        const items = lines(draftText(game, id, f.key));
        lists.tiers[f.base].push(items);
        lists[f.base].push(...items);
      }
      return lists;
    }
    for (const f of fields(game, id)) lists[f.key] = lines(draftText(game, id, f.key));
    if (isFlyBoard(game, id)) {
      const R = FlyRules;
      const pool = flyCells(id, editorInfo(game, id)).map((c) => ({ c, used: false }));
      lists.cells = lists.cards.map((text, i) => {
        let at = pool[i] && !pool[i].used && pool[i].c.text === text ? i : pool.findIndex((p) => !p.used && p.c.text === text);
        if (at >= 0) { pool[at].used = true; return { ...pool[at].c }; }
        const e = R.parseCellEffect(text);
        return { text, label: e.kind === "task" ? "" : R.effectLabel(e.kind, e.steps || 1), back: e.kind === "back" ? e.steps : 0, forward: e.kind === "forward" ? e.steps : 0, reroll: e.kind === "reroll" };
      });
    }
    return lists;
  }

  function validate(game, lists, asDraft = false) {
    let total = 0;
    for (const f of fields(game)) {
      const items = f.tier !== undefined ? lists.tiers[f.base][f.tier] : lists[f.key];
      if (!asDraft && f.tier !== undefined && !items.length && lists[f.base].length) return f.label + "至少要有一題。";
      total += items.length;
      if (items.length > MAX_LINES) return f.label + "最多 " + MAX_LINES + " 行。";
      if (items.some((x) => [...x].length > MAX_LEN)) return f.label + "每行最多 " + MAX_LEN + " 個字。";
      if (items.some((x) => /[<>]/.test(x))) return "題目不能包含 < 或 >。";
    }
    if (!asDraft && lists.cells && lists.cells.length !== 50) return "飛行棋需要剛好 50 格，目前有 " + lists.cells.length + " 格。";
    if (!asDraft && !total) return "請至少輸入一行題目，或按「還原預設」。";
    return "";
  }

  async function save(game, id, publish = false) {
    if (editor.busy) return false;
    const tab = levelTabs(game).find((t) => t.id === id);
    if (tabLocked(tab)) {
      editor.message = "這個等級目前上鎖，即將開放解鎖。";
      editor.error = true;
      repaint();
      return false;
    }
    const stored = pendingDraft(game, id);
    const useDraft = Boolean(stored && stored.restore && !dirty(game, id));
    const lists = collect(game, id);
    const problem = useDraft ? "" : validate(game, lists, !publish);
    if (problem) { editor.message = problem; editor.error = true; repaint(); return false; }
    editor.busy = true;
    try {
      const url = "/api/my-decks/" + encodeURIComponent(game) + "/" + encodeURIComponent(id);
      const res = await api(url + (publish ? "/publish" : "/draft"), {
        method: publish ? "POST" : "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(useDraft ? { useDraft: true } : { lists }),
      });
      const s = stateFor(game);
      const prev = s.levels[id] || { lists: null, hasOrigin: false };
      if (publish) {
        const next = { ...prev, lists: res.lists };
        delete next.draft; delete next.draftUpdatedAt;
        s.levels[id] = next;
      } else {
        s.levels[id] = { ...prev, draft: res.draft };
      }
      delete editor.drafts[game + ":" + id];
      const result = publish ? res.lists : (res.draft && res.draft.lists);
      const count = result ? baseFields(game).reduce((n, f) => n + (result[f.key] || []).length, 0) : 0;
      editor.message = publish
        ? "已送出更新，之後的遊戲會使用新內容，只套用在你自己的帳號。"
        : "已將 " + count + " 行儲存為帳號草稿。遊戲尚未使用，按「送出更新」才會生效。";
      editor.error = false;
      if (publish && game === "kings" && window.Deck && Deck.invalidate) Deck.invalidate(id);
      return true;
    } catch (err) {
      editor.message = err.message || "沒能儲存";
      editor.error = true;
      return false;
    } finally {
      editor.busy = false;
    }
  }

  function leave(game) {
    if (window.App && App.leaveMyDeck) App.leaveMyDeck(game);
  }

  async function handle(action, el) {
    if (!action || !action.startsWith("mydeck-")) return false;
    const game = editor.game;
    const id = editor.level;
    if (action === "mydeck-open") { open(el.dataset.game, el.dataset.level); return true; }
    if (action === "mydeck-tab") {
      const next = el.dataset.level;
      if (next === id) return true;
      if (dirty(game, id)) { editor.confirm = "switch"; editor.pendingTab = next; repaint(); return true; }
      editor.level = next; editor.confirm = null; editor.message = ""; repaint();
      return true;
    }
    if (action === "mydeck-switch-save") {
      const ok = await save(game, id);
      if (ok) { editor.level = editor.pendingTab; editor.confirm = null; }
      repaint(); return true;
    }
    if (action === "mydeck-switch-discard") {
      delete editor.drafts[game + ":" + id];
      editor.level = editor.pendingTab; editor.confirm = null; editor.message = ""; repaint(); return true;
    }
    if (action === "mydeck-cancel") { editor.confirm = null; repaint(); return true; }
    if (action === "mydeck-tier") { editor.tier = Number(el.dataset.tier || 0); repaint(); return true; }
    if (action === "mydeck-save") { editor.confirm = null; await save(game, id, false); repaint(); return true; }
    if (action === "mydeck-publish") { editor.confirm = null; await save(game, id, true); repaint(); return true; }
    if (action === "mydeck-discard-draft") {
      if (editor.busy) return true;
      if (!window.confirm("確定要捨棄這個等級的草稿，回到目前遊戲使用的版本嗎？")) return true;
      editor.busy = true;
      try {
        await api("/api/my-decks/" + encodeURIComponent(game) + "/" + encodeURIComponent(id) + "/draft", { method: "DELETE" });
        const row = stateFor(game).levels[id];
        if (row) { delete row.draft; delete row.draftUpdatedAt; }
        delete editor.drafts[game + ":" + id];
        editor.message = "已捨棄草稿。"; editor.error = false;
      } catch (err) { editor.message = err.message || "沒能捨棄草稿"; editor.error = true; }
      finally { editor.busy = false; }
      repaint(); return true;
    }
    if (action === "mydeck-clear") {
      const f = fields(game)[Number(el.dataset.index || 0)];
      setDraft(f.key, "");
      editor.message = "已清空輸入框，按「送出更新」才會套用到遊戲。";
      editor.error = false;
      repaint(); return true;
    }
    if (action === "mydeck-copy") {
      const f = fields(game)[Number(el.dataset.index || 0)];
      const value = draftText(game, id, f.key);
      let copied = false;
      try { if (navigator.clipboard) { await navigator.clipboard.writeText(value); copied = true; } } catch { copied = false; }
      if (!copied) {
        const ta = document.getElementById("mydeck-text-" + Number(el.dataset.index || 0));
        if (ta) { ta.focus(); ta.select(); try { copied = document.execCommand("copy"); } catch { copied = false; } }
      }
      editor.message = copied ? "已複製全部內容。" : "無法自動複製，請手動複製。";
      editor.error = false;
      repaint(); return true;
    }
    if (action === "mydeck-restore") { editor.confirm = "restore"; repaint(); return true; }
    if (action === "mydeck-restore-yes") {
      editor.confirm = null;
      try {
        const res = await api("/api/my-decks/" + encodeURIComponent(game) + "/" + encodeURIComponent(id) + "/restore", {
          method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ draft: true }),
        });
        const s = stateFor(game);
        s.levels[id] = { ...(s.levels[id] || { lists: null, hasOrigin: false }), draft: res.draft };
        delete editor.drafts[game + ":" + id];
        editor.message = (res.restored === "official" ? "已將官方題庫載入草稿。"
          : res.restored === "builtin" ? "已將遊戲內建的預設內容載入草稿。"
            : res.restored === "origin" ? "已將建立時的內容載入草稿。" : "沒有建立時的內容紀錄，草稿已清空。")
          + "遊戲仍使用原本的內容，還需要按「送出更新」才會套用。";
        editor.error = false;
      } catch (err) {
        editor.message = err.message || "沒能還原";
        editor.error = true;
      }
      repaint(); return true;
    }
    if (action === "mydeck-upload") {
      const list = editor.offer || [];
      let done = 0;
      try {
        for (const c of list) {
          await api("/api/my-decks/" + encodeURIComponent(game) + "/" + encodeURIComponent(c.id), {
            method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ lists: c.lists }),
          });
          done += 1;
        }
        editor.message = "已上傳 " + done + " 個等級到你的帳號。";
        editor.error = false;
      } catch (err) {
        editor.message = "已上傳 " + done + " 個，其餘失敗：" + (err.message || "");
        editor.error = true;
      }
      await load(game, true);
      editor.offer = null;
      dismissOffer(game);
      repaint(); return true;
    }
    if (action === "mydeck-upload-no") { editor.offer = null; dismissOffer(game); repaint(); return true; }
    if (action === "mydeck-back") {
      if (dirty(game, id)) { editor.confirm = "leave"; repaint(); return true; }
      leave(game); return true;
    }
    if (action === "mydeck-leave-yes") { delete editor.drafts[game + ":" + id]; editor.confirm = null; leave(game); return true; }
    return true;
  }

  document.addEventListener("input", (event) => {
    const el = event.target;
    if (!el.dataset || !el.dataset.mydeck) return;
    setDraft(el.dataset.mydeck, el.value);
    editor.message = "";
    refreshStatus();
    const wrap = document.querySelector("[data-mydeck-draft-wrap]");
    if (wrap) wrap.innerHTML = draftStateHtml(editor.game, editor.level);
    const src = document.querySelector('[data-testid="mydeck-source"]');
    if (src) {
      const base = src.textContent.replace("・尚未儲存", "");
      src.textContent = base + (dirty(editor.game, editor.level) ? "・尚未儲存" : "");
    }
  });

  function recordOrigin(game, id) {
    if (!loggedIn() || !/^([kt]v-|bv-|(multi|special)-v-)/.test(String(id))) return;
    const lists = baseLists(game, id);
    api("/api/my-decks/" + encodeURIComponent(game) + "/" + encodeURIComponent(id) + "/origin", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ lists }),
    }).then(() => load(game, true)).catch(() => {});
  }

  if (window.DeckEditor) {
    DeckEditor.bind("textarea[data-mydeck]", (el) => {
      const game = el.dataset.deGame;
      const id = el.dataset.deLevel;
      const f = fields(game, id).find((x) => x.key === el.dataset.mydeck);
      if (!f) return null;
      const tab = levelTabs(game).find((t) => t.id === id);
      return {
        title: (f.tier !== undefined ? "" : (tab ? tabLabel(tab) + "・" : "")) + f.label,
        scope: "member", before: true, silent: true,
        maxCount: MAX_LINES, maxLength: MAX_LEN,
        fixed: isFlyBoard(game, id) ? 50 : 0,
        required: f.tier !== undefined && baseFields(game).length === 1,
        locked: tabLocked(tab),
        read() { return lines(draftText(game, id, f.key)); },
        write(items) {
          const k = game + ":" + id;
          editor.drafts[k] = editor.drafts[k] || {};
          editor.drafts[k][f.key] = items.map((x) => x.text).join("\n");
          editor.message = "已更新編輯內容。按「儲存修改」存成草稿，或按「送出更新」立即套用。";
          editor.error = false;
          repaint();
        },
      };
    });
  }

  window.MyDeck = {
    load, override, open, html, handle, recordOrigin,
    kingsPool(level) {
      const own = override("kings", level);
      if (!own || !Array.isArray(own.cards)) return null;
      return own.cards.map((template, i) => ({ id: "mine-" + level + "-" + i, level, template, slots: DeckCore.slotsOf(template) }));
    },
    truthPool(level, kind) {
      const own = override("truth", level);
      const list = own && own[kind === "truth" ? "truths" : "dares"];
      if (!Array.isArray(list)) return null;
      return list.map((text, i) => ({ id: "mine-" + level + "-" + kind + "-" + i, text }));
    },
    flyBoard(mode) {
      const own = override("flychess", mode);
      if (own && Array.isArray(own.cells) && own.cells.length === 50 && window.FlyRules) {
        return own.cells.map((c) => ({ ...c }));
      }
      if (!own || !Array.isArray(own.cards) || !own.cards.length || !window.FlyRules) return null;
      const base = FlyRules.defaultBoard(mode);
      const merged = base.map((cell, i) => {
        const text = own.cards[i];
        return text !== undefined ? { ...cell, text } : cell;
      });
      return FlyRules.normalizeBoard(mode, merged);
    },
    baldCards(versionId) {
      const own = override("balddice", versionId);
      if (!own || !Array.isArray(own.cards) || !own.cards.length) return null;
      return own.cards.slice();
    },
    reset() {
      for (const k of Object.keys(state)) { state[k].loaded = false; state[k].levels = {}; }
      editor.drafts = {};
    },
  };
})();
