// Custom versions for 國王遊戲 and 真心話大冒險.
// Lv6 / Lv7 keep living in kings-game-custom-deck / tod-custom-deck (same format as before).
// Extra versions live in kings-game-versions-v1 / tod-versions-v1. Deleting Lv6/Lv7 only records
// the id in the new key's "removed" list, so the original data is never deleted.
(() => {
  const C = window.DeckVersionsCore;
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const OLD_KEY = { kings: "kings-game-custom-deck", truth: "tod-custom-deck" };
  const NEW_KEY = { kings: C.KINGS_VERSIONS_KEY, truth: C.TOD_VERSIONS_KEY };
  const LEGACY = ["lv6", "lv7"];
  const ui = {
    kings: { editId: null, bulk: false, bulkDraft: {}, confirmDelete: null, share: null, importOpen: false, importText: "", addOpen: false },
    truth: { editId: null, bulk: false, bulkDraft: {}, confirmDelete: null, share: null, importOpen: false, importText: "", addOpen: false },
  };
  const room = { kings: null, truth: null }; // online room overlay { versions, legacy, isHost }

  function toast(msg) { if (window.KG && KG.toast) KG.toast(msg); }
  function repaint() { if (window.App && App.repaint) App.repaint(); }

  function readJson(key) {
    try { return JSON.parse(localStorage.getItem(key) || "null"); } catch { return null; }
  }

  function localLegacy(game) {
    const raw = readJson(OLD_KEY[game]);
    return game === "kings" ? DeckCore.normalizeCustomDeck(raw) : TodDeck.normalizeTodDeck(raw);
  }

  function localStore(game) {
    const raw = readJson(NEW_KEY[game]);
    const removed = raw && Array.isArray(raw.removed) ? raw.removed.filter((id) => LEGACY.includes(id)) : [];
    return { v: 1, removed, versions: C.normalizeVersions(game, raw) };
  }

  function saveStore(game, store) {
    localStorage.setItem(NEW_KEY[game], JSON.stringify({ v: 1, removed: store.removed, versions: store.versions }));
  }

  function legacyDeck(game) {
    const r = room[game];
    if (r && r.legacy) return game === "kings" ? DeckCore.normalizeCustomDeck(r.legacy) : TodDeck.normalizeTodDeck(r.legacy);
    return localLegacy(game);
  }

  function legacyVersions(game) {
    const deck = legacyDeck(game);
    const removed = room[game] && !room[game].isHost ? (room[game].removed || []) : localStore(game).removed;
    return LEGACY.filter((id) => !removed.includes(id)).map((id, i) => {
      const level = deck.levels.find((l) => l.id === id) || { id, name: id === "lv6" ? "自訂一" : "自訂二" };
      const base = { id, name: level.name || (id === "lv6" ? "自訂一" : "自訂二"), legacy: true, custom: true };
      if (game === "kings") base.entries = (level.entries || []).map((e) => ({ ...e }));
      else { base.truths = (level.truths || []).map((e) => ({ ...e })); base.dares = (level.dares || []).map((e) => ({ ...e })); }
      return base;
    });
  }

  function extraVersions(game) {
    const r = room[game];
    const list = r && !r.isHost ? C.normalizeVersions(game, r.versions) : localStore(game).versions;
    return list.map((v) => ({ ...v, legacy: false, custom: true }));
  }

  function officialLegacy(game, id, v) {
    if (!v || !LEGACY.includes(id) || !window.OfficialContent) return v;
    const off = window.OfficialContent.content?.[game]?.[id];
    if (!off) return v;
    const factory = (game === "kings" ? DeckCore.defaultCustomDeck() : TodDeck.defaultTodDeck()).levels.find((l) => l.id === id);
    const out = { ...v };
    if (off.name && v.name === factory.name) out.name = off.name;
    const fields = game === "kings" ? [["entries", "template", "cards"]] : [["truths", "text", "truths"], ["dares", "text", "dares"]];
    for (const [field, prop, key] of fields) {
      if (!Array.isArray(off[key]) || !off[key].length) continue;
      const current = (v[field] || []).map((e) => e[prop]);
      if (JSON.stringify(current) === JSON.stringify(factory[field].map((e) => e[prop]))) {
        out[field] = off[key].map((text, i) => ({ id: "official-" + id + "-" + key + "-" + i, [prop]: text }));
      }
    }
    return out;
  }

  function customs(game) {
    return [...legacyVersions(game).map((v) => officialLegacy(game, v.id, v)), ...extraVersions(game)];
  }

  function find(game, id) {
    return customs(game).find((v) => v.id === id) || null;
  }

  function isCustomId(id) {
    return LEGACY.includes(id) || C.VERSION_ID_RE.test(String(id || ""));
  }

  function officialLevels(game) {
    const levels = game === "kings" ? DeckCore.LEVELS : TodDeck.TOD_LEVELS;
    const list = levels.filter((l) => !l.custom).map((l) => ({ id: l.id, name: l.name, hint: l.hint, heat: l.heat, custom: false }));
    if (window.OBHotCore && (game === "kings" || game === "truth")) {
      list.unshift({ id: "obhot", name: "OB熱門精選", hint: "從恥度 Lv1 開始，每 15 題可選擇升級", heat: 1, custom: false, pinned: true });
    }
    return list;
  }

  function allLevels(game) {
    const official = officialLevels(game);
    const custom = customs(game).map((v, i) => ({ id: v.id, name: v.name, hint: "自訂版本", heat: v.legacy ? Number(v.id.slice(2)) : 6, custom: true }));
    const merged = [...official, ...custom];
    return window.VersionOrder ? VersionOrder.order(game, merged) : merged;
  }

  function label(game, id) {
    if (id === "obhot") return "OB熱門精選";
    const v = find(game, id);
    if (v) return v.name;
    if (LEGACY.includes(id)) return id === "lv6" ? "自訂一" : "自訂二";
    if (C.VERSION_ID_RE.test(String(id || ""))) return "自訂版本";
    return null;
  }

  // ---- content access for gameplay ----
  function kingsCommands(id) {
    const v = find("kings", id);
    if (!v) return [];
    return (v.entries || []).map((e) => ({ id: e.id, level: id, template: e.template, slots: DeckCore.slotsOf(e.template) }));
  }

  function truthPrompts(id, kind) {
    const v = find("truth", id);
    if (!v) return [];
    const list = kind === "dare" ? v.dares : v.truths;
    return (list || []).map((e) => ({ id: e.id, text: e.text, kind, level: id }));
  }

  // ---- writes (local) ----
  function canEdit(game) {
    const r = room[game];
    return !r || r.isHost;
  }

  function saveLegacyLevel(game, id, mutate) {
    const deck = localLegacy(game);
    const level = deck.levels.find((l) => l.id === id);
    if (!level) return;
    mutate(level);
    const clean = game === "kings" ? DeckCore.normalizeCustomDeck(deck) : TodDeck.normalizeTodDeck(deck);
    localStorage.setItem(OLD_KEY[game], JSON.stringify(clean));
    syncRoom(game);
  }

  function updateVersion(game, id, mutate) {
    if (LEGACY.includes(id)) {
      if (mutate.kind === "rename") {
        saveLegacyLevel(game, id, (level) => { level.name = mutate.name; });
      } else {
        saveLegacyLevel(game, id, (level) => mutate.apply(level));
      }
      return;
    }
    const store = localStore(game);
    const v = store.versions.find((x) => x.id === id);
    if (!v) return;
    if (mutate.kind === "rename") v.name = mutate.name;
    else mutate.apply(v);
    store.versions = C.normalizeVersions(game, store.versions);
    saveStore(game, store);
    syncRoom(game);
  }

  function syncRoom(game) {
    const r = room[game];
    if (!r || !r.isHost) return;
    const payload = syncPayload(game);
    if (game === "kings" && window.Online) {
      Online.emit("deck:update", localLegacy("kings")).catch(() => {});
      Online.emit("deck:versions", payload).catch(() => {});
    } else if (game === "truth" && window.Tod) {
      Tod.emit("tod:deck", localLegacy("truth")).catch(() => {});
      Tod.emit("tod:versions", payload).catch(() => {});
    }
  }

  function syncPayload(game) {
    const store = localStore(game);
    return { versions: store.versions, removed: store.removed };
  }

  function addVersion(game, name, content) {
    const store = localStore(game);
    if (store.versions.length + legacyVersions(game).length >= C.MAX_VERSIONS) throw new Error("自訂版本最多 " + C.MAX_VERSIONS + " 個");
    const names = allNames(game);
    const finalName = C.uniqueVersionName(name || "自訂版本", names);
    const id = C.newVersionId(game);
    const v = game === "kings"
      ? { id, name: finalName, entries: content?.entries || [] }
      : { id, name: finalName, truths: content?.truths || [], dares: content?.dares || [] };
    store.versions.push(v);
    store.versions = C.normalizeVersions(game, store.versions);
    saveStore(game, store);
    syncRoom(game);
    return { id, name: finalName };
  }

  function allNames(game) {
    return [...officialLevels(game).map((l) => l.name), ...customs(game).map((v) => v.name)];
  }

  function deleteVersion(game, id) {
    const store = localStore(game);
    if (LEGACY.includes(id)) {
      if (!store.removed.includes(id)) store.removed.push(id);
    } else {
      store.versions = store.versions.filter((v) => v.id !== id);
    }
    saveStore(game, store);
    syncRoom(game);
  }

  function lines(text) {
    return String(text || "").split(/\r?\n/).map((line) => line.replace(/^\s*\d+\s*[.、)．:：]\s*/, "").trim()).filter(Boolean);
  }

  function itemText(game, item, kind) {
    return game === "kings" ? item.template : item.text;
  }

  function listOf(v, game, kind) {
    if (game === "kings") return v.entries || [];
    return kind === "dares" ? v.dares || [] : v.truths || [];
  }

  function setList(game, id, kind, texts) {
    updateVersion(game, id, { apply(level) {
      const items = texts.map((t, i) => game === "kings" ? { id: "e" + Date.now().toString(36) + i, template: t } : { id: "t" + Date.now().toString(36) + i, text: t });
      if (game === "kings") level.entries = items;
      else level[kind] = items;
    } });
  }

  function openBulk(game, id) {
    if (!canEdit(game)) { toast("只有房主可以編輯題庫"); return; }
    const v = find(game, id);
    if (!v) { toast("找不到這個自訂版本"); return; }
    const fields = BulkEditor.fieldsFor(game).map((f) => {
      const kind = game === "kings" ? "entries" : f.key;
      return { ...f, items: listOf(v, game, kind).map((x) => itemText(game, x)), maxCount: v.legacy ? 30 : C.MAX_ITEMS, maxLength: game === "kings" ? 80 : 120 };
    });
    BulkEditor.open({
      official: false, game, name: v.name, title: "批量編輯・" + (v.legacy ? "Lv" + id.slice(2) + " " : "") + v.name,
      fields,
      onSave(lists) {
        if (!canEdit(game) || !find(game, id)) throw new Error("目前無法編輯這個版本");
        updateVersion(game, id, { apply(level) {
          for (const f of fields) {
            const kind = game === "kings" ? "entries" : f.key;
            const prefix = game === "kings" ? "e" : "t";
            level[kind] = lists[f.key].map((t, i) => {
              const entryId = prefix + Date.now().toString(36) + i;
              return game === "kings" ? { id: entryId, template: t } : { id: entryId + (kind === "dares" ? "d" : "t"), text: t };
            });
          }
        } });
        const saved = find(game, id);
        for (const f of fields) {
          const actual = listOf(saved, game, game === "kings" ? "entries" : f.key).map((x) => itemText(game, x));
          if (JSON.stringify(actual) !== JSON.stringify(lists[f.key])) throw new Error("部分題目沒能儲存，請檢查內容");
        }
        if (game === "kings" && window.Deck && Deck.invalidate) Deck.invalidate(id);
        const u = ui[game];
        u.bulk = false;
        u.bulkDraft = {};
      },
      onSaved(text) {
        const y = window.scrollY;
        repaint();
        window.scrollTo(0, y);
        toast(text);
      },
    });
  }

  // ---- UI ----
  function itemsHtml(game, v, kind, labelText) {
    const list = listOf(v, game, kind);
    const max = game === "kings" ? 80 : 120;
    const rows = list.map((item, i) => '<div class="dv-item" data-testid="dv-item-' + game + "-" + esc(v.id) + "-" + i + '">'
      + '<span class="dv-num">' + (i + 1) + '</span>'
      + '<textarea class="dv-text" rows="1" maxlength="' + max + '" data-dv="item" data-game="' + game + '" data-id="' + esc(v.id) + '" data-kind="' + kind + '" data-item="' + esc(item.id) + '" aria-label="第 ' + (i + 1) + ' 條">' + esc(itemText(game, item)) + '</textarea>'
      + '<button type="button" class="text-btn danger" data-action="dv-item-del" data-game="' + game + '" data-id="' + esc(v.id) + '" data-kind="' + kind + '" data-item="' + esc(item.id) + '">刪除</button></div>').join("");
    const u = ui[game];
    const bulkKey = kind;
    return '<div class="dv-list-block">'
      + (labelText ? '<p class="field-label">' + labelText + "（" + list.length + "）</p>" : '<p class="field-label">懲罰內容（' + list.length + " 條）</p>")
      + '<div class="dv-row"><button type="button" class="btn btn-ghost" data-action="dv-bulk" data-game="' + game + '" data-kind="' + kind + '" data-testid="dv-bulk-' + game + "-" + kind + '">' + (u.bulk === kind ? "返回逐條編輯" : "批次貼上／批次修改") + "</button></div>"
      + (u.bulk === kind
        ? '<div class="dv-bulk"><p class="fine">一行一條，可保留 1. 這樣的編號。套用後會取代上面整份清單。</p>'
          + '<textarea class="dv-bulk-text" rows="8" data-dv="bulk" data-game="' + game + '" data-kind="' + kind + '" data-testid="dv-bulk-text-' + game + "-" + kind + '" aria-label="批次修改">' + esc(u.bulkDraft[kind] ?? list.map((x) => itemText(game, x)).join("\n")) + "</textarea>"
          + '<button type="button" class="btn btn-primary" data-action="dv-bulk-apply" data-game="' + game + '" data-id="' + esc(v.id) + '" data-kind="' + kind + '" data-testid="dv-bulk-apply-' + game + "-" + kind + '">套用批次內容</button></div>'
        : '<div class="dv-items">' + (rows || '<p class="fine">還沒有內容，下面加一條或用批次貼上。</p>') + "</div>"
          + '<div class="dv-add"><textarea class="dv-text" rows="1" maxlength="' + max + '" id="dv-new-' + game + "-" + kind + '" data-testid="dv-new-' + game + "-" + kind + '" placeholder="' + (game === "kings" ? "{a}號 對 {b}號 …" : "寫一題") + '"></textarea>'
          + '<button type="button" class="btn btn-ghost" data-action="dv-item-add" data-game="' + game + '" data-id="' + esc(v.id) + '" data-kind="' + kind + '" data-testid="dv-item-add-' + game + "-" + kind + '">加入這一條</button></div>')
      + "</div>";
  }

  function editorHtml(game) {
    const u = ui[game];
    const v = find(game, u.editId);
    if (!v) { u.editId = null; return null; }
    const share = u.share && u.share.id === v.id ? '<div class="dv-share" data-testid="dv-share-panel"><p class="fine">把連結傳給朋友，對方打開就能匯入成自己的自訂版本。</p><textarea class="dv-share-link" rows="2" readonly data-testid="dv-share-link">' + esc(u.share.link) + "</textarea></div>" : "";
    return '<section class="screen dv-editor" data-testid="dv-editor-' + game + '">'
      + '<p class="eyebrow">' + (game === "kings" ? "國王遊戲" : "真心話大冒險") + "・自訂版本</p>"
      + "<h1>" + esc(v.name) + "</h1>"
      + '<label class="field"><span class="field-label">版本名稱</span><input data-dv="rename" data-game="' + game + '" data-id="' + esc(v.id) + '" maxlength="' + (v.legacy ? 8 : 12) + '" value="' + esc(v.name) + '" data-testid="dv-rename-' + game + '" /></label>'
      + (game === "kings"
        ? itemsHtml(game, v, "entries", "")
        : itemsHtml(game, v, "truths", "真心話") + itemsHtml(game, v, "dares", "大冒險"))
      + '<p class="partner-alt-note" data-testid="partner-alt-note">⚠️ 若無法配合內容，可改與伴侶執行</p>'
      + share
      + '<div class="stack"><button type="button" class="btn btn-ghost" data-action="dv-share" data-game="' + game + '" data-id="' + esc(v.id) + '" data-testid="dv-share-' + game + '">產生分享連結</button>'
      + '<button type="button" class="btn btn-primary" data-action="dv-back" data-game="' + game + '" data-testid="dv-back-' + game + '">完成，返回</button></div>'
      + '<p class="fine">修改會自動存在這台手機。</p></section>';
  }

  function manageHtml(game) {
    const u = ui[game];
    if (!canEdit(game)) return "";
    const list = customs(game);
    const rows = list.map((v) => {
      const confirming = u.confirmDelete === v.id;
      return '<div class="dv-manage-row" data-testid="dv-manage-' + game + "-" + esc(v.id) + '"><span class="dv-manage-name">' + esc(v.name) + "</span>"
        + '<button type="button" class="fly-version-mini" data-action="dv-edit" data-game="' + game + '" data-id="' + esc(v.id) + '" data-testid="dv-edit-' + game + "-" + esc(v.id) + '">編輯題目</button>'
        + (confirming
          ? '<button type="button" class="fly-version-mini danger" data-action="dv-delete-yes" data-game="' + game + '" data-id="' + esc(v.id) + '" data-testid="dv-delete-yes-' + game + "-" + esc(v.id) + '">確定刪除</button><button type="button" class="fly-version-mini" data-action="dv-delete-no" data-game="' + game + '">取消</button>'
          : '<button type="button" class="fly-version-mini" data-action="dv-delete" data-game="' + game + '" data-id="' + esc(v.id) + '" data-testid="dv-delete-' + game + "-" + esc(v.id) + '">刪除</button>')
        + "</div>";
    }).join("");
    return '<div class="dv-manage" data-testid="dv-manage-' + game + '">'
      + '<div class="dv-manage-list">' + (rows || '<p class="fine">目前沒有自訂版本。</p>') + "</div>"
      + '<div class="dv-row"><button type="button" class="btn btn-ghost" data-action="dv-add" data-game="' + game + '" data-testid="dv-add-' + game + '">＋ 新增版本</button>'
      + '<button type="button" class="btn btn-ghost" data-action="dv-import-toggle" data-game="' + game + '" data-testid="dv-import-toggle-' + game + '">匯入分享連結</button></div>'
      + (u.importOpen ? '<div class="dv-import"><textarea class="dv-import-text" rows="2" data-dv="import" data-game="' + game + '" placeholder="貼上分享連結" data-testid="dv-import-text-' + game + '">' + esc(u.importText) + "</textarea>"
        + '<button type="button" class="btn btn-primary" data-action="dv-import" data-game="' + game + '" data-testid="dv-import-' + game + '">匯入成自訂版本</button></div>' : "")
      + "</div>";
  }

  function importShare(game, text) {
    const data = C.decodeDeckShare(text);
    if (data.game !== game) throw new Error("這個連結是" + (data.game === "kings" ? "國王遊戲" : "真心話大冒險") + "的版本");
    const content = game === "kings"
      ? { entries: data.entries.map((t) => ({ template: t })) }
      : { truths: data.truths.map((t) => ({ text: t })), dares: data.dares.map((t) => ({ text: t })) };
    return addVersion(game, data.name, content);
  }

  async function shareLink(game, id) {
    const v = find(game, id);
    if (!v) throw new Error("找不到這個版本");
    const payload = game === "kings"
      ? { v: 1, game, name: v.name, entries: v.entries.map((e) => e.template) }
      : { v: 1, game, name: v.name, truths: v.truths.map((e) => e.text), dares: v.dares.map((e) => e.text) };
    C.validateDeckShare(payload);
    return location.origin + (game === "kings" ? "/kings" : "/truth") + "#deckshare=" + C.encodeDeckShare(payload);
  }

  function handle(action, el) {
    if (!action || !action.startsWith("dv-")) return false;
    const game = el.dataset.game === "truth" ? "truth" : "kings";
    const u = ui[game];
    const id = el.dataset.id;
    const y = window.scrollY;
    try {
      if (action === "dv-edit") {
        u.editId = id; u.bulk = false; u.bulkDraft = {}; u.share = null;
        repaint(); window.scrollTo(0, 0); return true;
      }
      if (action === "dv-back") { u.editId = null; u.bulk = false; repaint(); window.scrollTo(0, y); return true; }
      if (action === "dv-add") {
        const n = customs(game).length + 1;
        const added = addVersion(game, "自訂" + n);
        if (window.MyDeck) MyDeck.recordOrigin(game, added.id);
        u.editId = added.id; u.bulk = false; u.bulkDraft = {};
        repaint(); window.scrollTo(0, 0); return true;
      }
      if (action === "dv-delete") { u.confirmDelete = id; repaint(); window.scrollTo(0, y); return true; }
      if (action === "dv-delete-no") { u.confirmDelete = null; repaint(); window.scrollTo(0, y); return true; }
      if (action === "dv-delete-yes") { deleteVersion(game, id); u.confirmDelete = null; toast("已刪除版本"); repaint(); window.scrollTo(0, y); return true; }
      if (action === "dv-bulk") {
        const kind = el.dataset.kind;
        u.bulk = u.bulk === kind ? false : kind;
        repaint(); window.scrollTo(0, y); sizeAll(); return true;
      }
      if (action === "dv-bulk-apply") {
        const kind = el.dataset.kind;
        const ta = document.querySelector('.dv-bulk-text[data-game="' + game + '"][data-kind="' + kind + '"]');
        const texts = lines(ta ? ta.value : "");
        if (!texts.length) { toast("批次內容是空的"); return true; }
        setList(game, id, kind, texts);
        u.bulk = false; delete u.bulkDraft[kind];
        toast("已套用 " + texts.length + " 條");
        repaint(); window.scrollTo(0, y); sizeAll(); return true;
      }
      if (action === "dv-item-add") {
        const kind = el.dataset.kind;
        const input = document.getElementById("dv-new-" + game + "-" + kind);
        const text = String(input?.value || "").trim();
        if (!text) { toast("先寫一條"); return true; }
        const v = find(game, id);
        const current = listOf(v, game, kind).map((x) => itemText(game, x));
        setList(game, id, kind, [...current, text]);
        repaint(); window.scrollTo(0, y); sizeAll(); return true;
      }
      if (action === "dv-item-del") {
        const kind = el.dataset.kind;
        const v = find(game, id);
        const rest = listOf(v, game, kind).filter((x) => x.id !== el.dataset.item);
        updateVersion(game, id, { apply(level) {
          if (game === "kings") level.entries = rest;
          else level[kind] = rest;
        } });
        repaint(); window.scrollTo(0, y); sizeAll(); return true;
      }
      if (action === "dv-share") {
        shareLink(game, id).then((link) => { u.share = { id, link }; repaint(); window.scrollTo(0, y); }).catch((err) => toast(err.message || "無法產生連結"));
        return true;
      }
      if (action === "dv-import-toggle") { u.importOpen = !u.importOpen; repaint(); window.scrollTo(0, y); return true; }
      if (action === "dv-import") {
        const ta = document.querySelector('.dv-import-text[data-game="' + game + '"]');
        const added = importShare(game, ta ? ta.value : u.importText);
        if (window.MyDeck) MyDeck.recordOrigin(game, added.id);
        u.importOpen = false; u.importText = "";
        toast("已匯入「" + added.name + "」");
        repaint(); window.scrollTo(0, y); return true;
      }
    } catch (err) {
      toast(err.message || "沒成功");
    }
    return true;
  }

  function sizeAll() {
    if (!window.App || !App.autoSizeTextarea) return;
    document.querySelectorAll(".dv-editor textarea, .dv-manage textarea").forEach((t) => App.autoSizeTextarea(t));
  }

  document.addEventListener("input", (event) => {
    const el = event.target;
    if (!el.dataset || !el.dataset.dv) return;
    const game = el.dataset.game === "truth" ? "truth" : "kings";
    if (el.tagName === "TEXTAREA" && window.App?.autoSizeTextarea) App.autoSizeTextarea(el);
    const u = ui[game];
    if (el.dataset.dv === "bulk") { u.bulkDraft[el.dataset.kind] = el.value; return; }
    if (el.dataset.dv === "import") { u.importText = el.value; return; }
    if (el.dataset.dv === "rename") {
      const v = find(game, el.dataset.id);
      const max = v && v.legacy ? 8 : 12;
      const name = [...el.value.replace(/[<>]/g, "").trim()].slice(0, max).join("");
      if (!name) return;
      updateVersion(game, el.dataset.id, { kind: "rename", name });
      const h = document.querySelector(".dv-editor h1");
      if (h) h.textContent = name;
      return;
    }
    if (el.dataset.dv === "item") {
      const kind = el.dataset.kind;
      const text = el.value;
      updateVersion(game, el.dataset.id, { apply(level) {
        const list = game === "kings" ? level.entries : level[kind];
        const item = (list || []).find((x) => x.id === el.dataset.item);
        if (!item) return;
        if (game === "kings") item.template = text;
        else item.text = text;
      } });
    }
  });

  // Empty item text is kept while typing; normalize on blur would drop it, so restore previous on blur if empty.
  document.addEventListener("focusout", (event) => {
    const el = event.target;
    if (el?.dataset?.dv === "item" && !el.value.trim()) {
      const game = el.dataset.game === "truth" ? "truth" : "kings";
      const v = find(game, el.dataset.id);
      const item = v && listOf(v, game, el.dataset.kind).find((x) => x.id === el.dataset.item);
      if (item) el.value = itemText(game, item);
    }
  });

  function checkHashImport() {
    if (!location.hash.startsWith("#deckshare=")) return;
    const game = location.pathname.startsWith("/truth") ? "truth" : location.pathname.startsWith("/kings") ? "kings" : null;
    if (!game) return;
    const code = location.hash;
    history.replaceState(null, "", location.pathname + location.search);
    try {
      const added = importShare(game, code);
      if (window.MyDeck) MyDeck.recordOrigin(game, added.id);
      toast("已匯入「" + added.name + "」，可在自訂版本中修改");
    } catch (err) {
      toast(err.message || "匯入失敗");
    }
  }

  window.DeckVersions = { openBulk, canEdit,
    customs, find, allLevels, label, isCustomId, kingsCommands, truthPrompts, manageHtml, editorHtml,
    editing: (game) => Boolean(ui[game].editId && find(game, ui[game].editId)),
    handle, addVersion, importShare, syncPayload, checkHashImport, sizeAll,
    localCustoms(game) { return [...legacyVersionsLocal(game)]; },
    setRoom(game, info) { room[game] = info; },
    roomOf(game) { return room[game]; },
  };

  function legacyVersionsLocal(game) {
    const saved = room[game];
    room[game] = null;
    const out = customs(game);
    room[game] = saved;
    return out;
  }
})();
