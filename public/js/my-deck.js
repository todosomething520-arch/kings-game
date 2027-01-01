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

  function fields(game) {
    const cfg = cfgFor(game);
    if (cfg && cfg.contentShape === "truth-dare" || game === "truth") {
      return [{ key: "truths", label: "真心話" }, { key: "dares", label: "大冒險" }];
    }
    if (cfg && cfg.contentShape === "board-50" || game === "flychess") {
      return [{ key: "cards", label: "棋盤格子任務（共 50 格）" }];
    }
    return [{ key: "cards", label: "懲罰內容" }];
  }

  function levelTabs(game) {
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
      const official = window.OfficialContent && OfficialContent.fly(id);
      if (official && Array.isArray(official.board) && official.board.length) {
        return { cards: official.board.map((c) => typeof c === "string" ? c : String(c?.text || "")) };
      }
      if (window.FlyRules) {
        return { cards: FlyRules.defaultBoard(id).map((c) => String(c.text || "")) };
      }
      return { cards: [] };
    }
    if (game === "balddice") {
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

  function draftText(game, id, key) {
    const d = editor.drafts[game + ":" + id];
    if (d && key in d) return d[key];
    return (currentLists(game, id)[key] || []).join("\n");
  }

  function savedText(game, id, key) {
    return (currentLists(game, id)[key] || []).join("\n");
  }

  function dirty(game, id) {
    return fields(game).some((f) => lines(draftText(game, id, f.key)).join("\n") !== lines(savedText(game, id, f.key)).join("\n"));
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
    if (!tab.custom) return "確定要把「" + tabLabel(tab) + "」還原成官方題庫嗎？你在這個等級儲存的專屬題目會被移除。";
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
        ? '<div class="bulk-confirm" data-testid="mydeck-switch-confirm"><p>這個等級有尚未儲存的修改。要先儲存再切換嗎？</p><div class="bulk-actions"><button type="button" data-action="mydeck-switch-save" data-testid="mydeck-switch-save">儲存並切換</button><button type="button" data-action="mydeck-switch-discard">不儲存，切換</button><button type="button" data-action="mydeck-cancel">留在這裡</button></div></div>'
        : editor.confirm === "leave"
          ? '<div class="bulk-confirm" data-testid="mydeck-leave-confirm"><p>這個等級有尚未儲存的修改，確定要離開嗎？</p><div class="bulk-actions"><button type="button" data-action="mydeck-cancel">留在這裡</button><button type="button" class="bulk-primary" data-action="mydeck-leave-yes">離開</button></div></div>'
          : "";
    return '<section class="screen mydeck" data-testid="mydeck-' + esc(game) + '">'
      + '<p class="eyebrow">' + esc(gameName) + '</p>'
      + '<h1>專屬題庫</h1>'
      + '<p class="lede">編輯你自己的題庫，只套用在你的帳號，不會改到官方題庫，也不會影響其他玩家。儲存在帳號裡，換手機登入也看得到。</p>'
      + offer
      + '<div class="mydeck-tabs" role="tablist" aria-label="選擇等級" data-testid="mydeck-tabs">'
      + tabs.map((t) => '<button type="button" role="tab" class="mydeck-tab' + (t.id === id ? " is-on" : "") + (tabLocked(t) ? " is-locked" : "") + '" aria-selected="' + (t.id === id) + '" data-action="mydeck-tab" data-level="' + esc(t.id) + '" data-testid="mydeck-tab-' + esc(t.id) + '">' + (tabLocked(t) ? "🔒 " : "") + esc(tabLabel(t)) + (override(game, t.id) ? '<i class="mydeck-dot" aria-label="已自訂">●</i>' : "") + "</button>").join("")
      + "</div>"
      + (locked ? '<p class="mydeck-lock-banner" data-testid="mydeck-locked">🔒 這個等級目前上鎖，即將開放解鎖，暫時無法儲存專屬題庫。</p>' : "")
      + '<p class="mydeck-source" data-testid="mydeck-source">' + esc(tabLabel(tab)) + "・" + source + (dirty(game, id) ? "・尚未儲存" : "") + "</p>"
      + fields(game).map((f, i) => '<div class="bulk-field mydeck-field">'
        + '<div class="bulk-toolbar"><label for="mydeck-text-' + i + '">' + esc(f.label) + '（一行一題，空行自動忽略）</label>'
        + '<button type="button" data-action="mydeck-copy" data-index="' + i + '" data-testid="mydeck-copy' + (i ? "-" + i : "") + '">全部複製</button>'
        + '<button type="button" data-action="mydeck-clear" data-index="' + i + '" data-testid="mydeck-clear' + (i ? "-" + i : "") + '"' + (locked ? " disabled" : "") + '>清空</button></div>'
        + '<textarea id="mydeck-text-' + i + '" class="mydeck-text" rows="' + (fields(game).length > 1 ? 7 : 12) + '" data-mydeck="' + f.key + '" data-testid="mydeck-text' + (i ? "-" + i : "") + '" spellcheck="false"' + (locked ? " readonly" : "") + '>' + esc(draftText(game, id, f.key)) + "</textarea>"
        + '<div data-mydeck-status="' + i + '">' + statusHtml(game, id, f, i) + "</div></div>").join("")
      + '<p class="bulk-message' + (editor.error ? " is-error" : "") + '" role="status" aria-live="polite" data-testid="mydeck-message">' + esc(editor.message) + "</p>"
      + confirm
      + '<div class="mydeck-buttons">'
      + '<button type="button" class="btn btn-primary" data-action="mydeck-save" data-testid="mydeck-save"' + (editor.busy || locked ? " disabled" : "") + '>儲存目前等級</button>'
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
    for (const f of fields(game)) lists[f.key] = lines(draftText(game, id, f.key));
    return lists;
  }

  function validate(game, lists) {
    let total = 0;
    for (const f of fields(game)) {
      const items = lists[f.key];
      total += items.length;
      if (items.length > MAX_LINES) return f.label + "最多 " + MAX_LINES + " 行。";
      if (items.some((x) => [...x].length > MAX_LEN)) return f.label + "每行最多 " + MAX_LEN + " 個字。";
      if (items.some((x) => /[<>]/.test(x))) return "題目不能包含 < 或 >。";
    }
    if (!total) return "請至少輸入一行題目，或按「還原預設」。";
    return "";
  }

  async function save(game, id) {
    const tab = levelTabs(game).find((t) => t.id === id);
    if (tabLocked(tab)) {
      editor.message = "這個等級目前上鎖，即將開放解鎖。";
      editor.error = true;
      repaint();
      return false;
    }
    const lists = collect(game, id);
    const problem = validate(game, lists);
    if (problem) { editor.message = problem; editor.error = true; repaint(); return false; }
    editor.busy = true;
    try {
      const res = await api("/api/my-decks/" + encodeURIComponent(game) + "/" + encodeURIComponent(id), {
        method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ lists }),
      });
      const s = stateFor(game);
      const prev = s.levels[id] || {};
      s.levels[id] = { ...prev, lists: res.lists };
      delete editor.drafts[game + ":" + id];
      const count = Object.values(res.lists).reduce((n, l) => n + l.length, 0);
      editor.message = "已儲存 " + count + " 行到你的帳號，只套用在你自己的遊戲。";
      editor.error = false;
      if (game === "kings" && window.Deck && Deck.invalidate) Deck.invalidate(id);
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
    if (action === "mydeck-save") { editor.confirm = null; await save(game, id); repaint(); return true; }
    if (action === "mydeck-clear") {
      const f = fields(game)[Number(el.dataset.index || 0)];
      setDraft(f.key, "");
      editor.message = "已清空輸入框，按「儲存目前等級」才會生效。";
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
          method: "POST", headers: { "content-type": "application/json" }, body: "{}",
        });
        await load(game, true);
        delete editor.drafts[game + ":" + id];
        if (game === "kings" && window.Deck && Deck.invalidate) Deck.invalidate(id);
        editor.message = res.restored === "official" ? "已還原成官方題庫。"
          : res.restored === "builtin" ? "已還原成遊戲內建的預設內容（存在你的帳號）。"
            : res.restored === "origin" ? "已還原成建立時的內容。" : "沒有建立時的內容紀錄，已清空這個版本。";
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
