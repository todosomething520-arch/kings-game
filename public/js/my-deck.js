// 專屬題庫: per-account copies of 國王遊戲 / 真心話大冒險 levels, stored on the server.
(() => {
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const MAX_LINES = 500;
  const MAX_LEN = 200;
  const OFFER_KEY = "party-mydeck-upload-offer-v1";
  const state = {
    kings: { loaded: false, loading: null, levels: {} },
    truth: { loaded: false, loading: null, levels: {} },
  };
  const editor = { game: "kings", level: null, drafts: {}, saved: {}, confirm: null, pendingTab: null, message: "", error: false, offer: null, busy: false };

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
    const s = state[game];
    if (!loggedIn()) { s.levels = {}; s.loaded = true; return Promise.resolve(s.levels); }
    if (s.loading) return s.loading;
    if (s.loaded && !force) return Promise.resolve(s.levels);
    s.loading = api("/api/my-decks/" + game).then((data) => {
      s.levels = data.levels || {};
      s.loaded = true;
      return s.levels;
    }).catch(() => s.levels).finally(() => { s.loading = null; });
    return s.loading;
  }

  function override(game, level) {
    const row = state[game] && state[game].levels[level];
    return row && row.lists ? row.lists : null;
  }

  function lines(text) {
    return String(text ?? "").split(/\r?\n/).map((l) => l.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim()).filter(Boolean);
  }

  function fields(game) {
    return game === "kings" ? [{ key: "cards", label: "懲罰內容" }] : [{ key: "truths", label: "真心話" }, { key: "dares", label: "大冒險" }];
  }

  function textOf(game, item) { return game === "kings" ? item.template : item.text; }

  function levelTabs(game) {
    const all = window.DeckVersions ? DeckVersions.allLevels(game) : [];
    return all.map((l) => ({ id: String(l.id), name: l.name, custom: Boolean(l.custom), legacy: l.id === "lv6" || l.id === "lv7", heat: l.heat }));
  }

  function tabLabel(t) {
    if (!t.custom) return "Lv" + t.heat + " " + t.name;
    if (t.legacy) return "Lv" + t.id.slice(2) + " " + t.name;
    return "自訂 " + t.name;
  }

  // Content shown when this account has no saved copy.
  function baseLists(game, id) {
    if (/^lv[1-5]$/.test(id)) {
      if (game === "kings") {
        return { cards: DeckCore.BUILTIN.filter((row) => row[0] === id).map((row) => row[2]) };
      }
      return { truths: [...(TodDeck.TRUTH[id] || [])], dares: [...(TodDeck.DARE[id] || [])] };
    }
    const v = window.DeckVersions && DeckVersions.find(game, id);
    if (!v) return game === "kings" ? { cards: [] } : { truths: [], dares: [] };
    if (game === "kings") return { cards: (v.entries || []).map((e) => e.template) };
    return { truths: (v.truths || []).map((e) => e.text), dares: (v.dares || []).map((e) => e.text) };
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
    if (!window.DeckVersions) return out;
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
    const rows = state[game].levels || {};
    const candidates = localContent(game).filter((c) => !(rows[c.id] && rows[c.id].lists));
    return candidates.length ? candidates : null;
  }

  async function open(game, level) {
    game = game === "truth" ? "truth" : "kings";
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

  function html() {
    const game = editor.game;
    const tabs = levelTabs(game);
    if (!editor.level || !tabs.some((t) => t.id === editor.level)) editor.level = tabs[0] && tabs[0].id;
    const id = editor.level;
    const tab = tabs.find((t) => t.id === id) || { id, name: "", custom: false };
    const mine = Boolean(override(game, id));
    const source = mine ? "目前使用：你的專屬題庫" : (/^lv[1-5]$/.test(id) ? "目前使用：官方題庫" : "目前使用：這台裝置的自訂內容");
    const offer = editor.offer ? '<div class="mydeck-offer" data-testid="mydeck-offer"><p>這台裝置有 ' + editor.offer.length + ' 個自訂等級的題目（' + esc(editor.offer.map((c) => c.name).join("、")) + '），要上傳到你的帳號嗎？上傳後換手機也看得到，這台裝置原本的資料不會被刪除。</p>'
      + '<div class="bulk-actions"><button type="button" class="bulk-primary" data-action="mydeck-upload" data-testid="mydeck-upload">上傳到我的帳號</button><button type="button" data-action="mydeck-upload-no">不用了</button></div></div>' : "";
    const confirm = editor.confirm === "restore"
      ? '<div class="bulk-confirm" data-testid="mydeck-restore-confirm"><p>' + esc(restoreText(game, tab)) + '</p><div class="bulk-actions"><button type="button" data-action="mydeck-cancel">取消</button><button type="button" class="bulk-primary" data-action="mydeck-restore-yes" data-testid="mydeck-restore-yes">確定還原</button></div></div>'
      : editor.confirm === "switch"
        ? '<div class="bulk-confirm" data-testid="mydeck-switch-confirm"><p>這個等級有尚未儲存的修改。要先儲存再切換嗎？</p><div class="bulk-actions"><button type="button" data-action="mydeck-switch-save" data-testid="mydeck-switch-save">儲存並切換</button><button type="button" data-action="mydeck-switch-discard">不儲存，切換</button><button type="button" data-action="mydeck-cancel">留在這裡</button></div></div>'
        : editor.confirm === "leave"
          ? '<div class="bulk-confirm" data-testid="mydeck-leave-confirm"><p>這個等級有尚未儲存的修改，確定要離開嗎？</p><div class="bulk-actions"><button type="button" data-action="mydeck-cancel">留在這裡</button><button type="button" class="bulk-primary" data-action="mydeck-leave-yes">離開</button></div></div>'
          : "";
    return '<section class="screen mydeck" data-testid="mydeck-' + game + '">'
      + '<p class="eyebrow">' + (game === "kings" ? "國王遊戲" : "真心話大冒險") + '</p>'
      + '<h1>專屬題庫</h1>'
      + '<p class="lede">編輯你自己的題庫，只套用在你的帳號，不會改到官方題庫，也不會影響其他玩家。儲存在帳號裡，換手機登入也看得到。</p>'
      + offer
      + '<div class="mydeck-tabs" role="tablist" aria-label="選擇等級" data-testid="mydeck-tabs">'
      + tabs.map((t) => '<button type="button" role="tab" class="mydeck-tab' + (t.id === id ? " is-on" : "") + '" aria-selected="' + (t.id === id) + '" data-action="mydeck-tab" data-level="' + esc(t.id) + '" data-testid="mydeck-tab-' + esc(t.id) + '">' + esc(tabLabel(t)) + (override(game, t.id) ? '<i class="mydeck-dot" aria-label="已自訂">●</i>' : "") + "</button>").join("")
      + "</div>"
      + '<p class="mydeck-source" data-testid="mydeck-source">' + esc(tabLabel(tab)) + "・" + source + (dirty(game, id) ? "・尚未儲存" : "") + "</p>"
      + fields(game).map((f, i) => '<div class="bulk-field mydeck-field">'
        + '<div class="bulk-toolbar"><label for="mydeck-text-' + i + '">' + esc(f.label) + '（一行一題，空行自動忽略）</label>'
        + '<button type="button" data-action="mydeck-copy" data-index="' + i + '" data-testid="mydeck-copy' + (i ? "-" + i : "") + '">全部複製</button>'
        + '<button type="button" data-action="mydeck-clear" data-index="' + i + '" data-testid="mydeck-clear' + (i ? "-" + i : "") + '">清空</button></div>'
        + '<textarea id="mydeck-text-' + i + '" class="mydeck-text" rows="' + (game === "kings" ? 12 : 7) + '" data-mydeck="' + f.key + '" data-testid="mydeck-text' + (i ? "-" + i : "") + '" spellcheck="false">' + esc(draftText(game, id, f.key)) + "</textarea>"
        + '<div data-mydeck-status="' + i + '">' + statusHtml(game, id, f, i) + "</div></div>").join("")
      + '<p class="bulk-message' + (editor.error ? " is-error" : "") + '" role="status" aria-live="polite" data-testid="mydeck-message">' + esc(editor.message) + "</p>"
      + confirm
      + '<div class="mydeck-buttons">'
      + '<button type="button" class="btn btn-primary" data-action="mydeck-save" data-testid="mydeck-save"' + (editor.busy ? " disabled" : "") + '>儲存目前等級</button>'
      + '<button type="button" class="btn btn-ghost mydeck-restore" data-action="mydeck-restore" data-testid="mydeck-restore">還原預設</button>'
      + '<button type="button" class="btn btn-ghost" data-action="mydeck-back" data-testid="mydeck-back">返回</button>'
      + "</div>"
      + '<p class="fine">「還原預設」：Lv1–5 回到官方題庫；Lv6、Lv7 回到遊戲內建的預設內容；自訂版本回到建立時的內容，沒有紀錄就清空。</p>'
      + "</section>";
  }

  function restoreText(game, tab) {
    if (!tab.custom) return "確定要把「" + tabLabel(tab) + "」還原成官方題庫嗎？你在這個等級儲存的專屬題目會被移除。";
    if (tab.legacy) return "確定要把「" + tabLabel(tab) + "」還原成遊戲內建的預設內容嗎？你的專屬題目會被取代。";
    const row = state[game].levels[tab.id];
    return row && row.hasOrigin
      ? "確定要把「" + tab.name + "」還原成建立時的內容嗎？你的專屬題目會被取代。"
      : "「" + tab.name + "」沒有建立時的內容紀錄，還原後會清空這個版本的專屬題目。確定嗎？";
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
    const lists = collect(game, id);
    const problem = validate(game, lists);
    if (problem) { editor.message = problem; editor.error = true; repaint(); return false; }
    editor.busy = true;
    try {
      const res = await api("/api/my-decks/" + game + "/" + id, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ lists }) });
      const prev = state[game].levels[id] || {};
      state[game].levels[id] = { ...prev, lists: res.lists };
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
        const res = await api("/api/my-decks/" + game + "/" + id + "/restore", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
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
          await api("/api/my-decks/" + game + "/" + c.id, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ lists: c.lists }) });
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

  // Record creation content of new custom versions so 「還原預設」 can bring it back.
  function recordOrigin(game, id) {
    if (!loggedIn() || !/^[kt]v-/.test(String(id))) return;
    const lists = baseLists(game, id);
    api("/api/my-decks/" + game + "/" + id + "/origin", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ lists }) })
      .then(() => load(game, true)).catch(() => {});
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
      if (!own) return null;
      const list = kind === "dare" ? own.dares : own.truths;
      if (!Array.isArray(list)) return null;
      return list.map((text, i) => ({ id: "mine-" + level + "-" + kind + "-" + i, text, kind, level }));
    },
    active(game) { return Boolean(editor.level) && editor.game === game; },
  };
})();
