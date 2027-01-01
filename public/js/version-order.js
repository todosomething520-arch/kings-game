(() => {
  const KEY = "party-version-order-v1";
  const lists = new Map();
  const levelEdit = new Map();
  let fallback = null;
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function load() {
    if (fallback) return fallback;
    try {
      const v = JSON.parse(window.localStorage.getItem(KEY) || "{}");
      return v && typeof v === "object" && !Array.isArray(v) ? v : {};
    } catch { return {}; }
  }
  function save(key, ids) {
    const all = load();
    const previous = Array.isArray(all[key]) ? all[key].filter((id) => typeof id === "string") : [];
    // Keep previously known ids that are temporarily absent (for example in another room).
    const next = ids.slice();
    const present = new Set(next);
    previous.forEach((id, index) => {
      if (present.has(id)) return;
      // Insert after the nearest preceding known id to retain its former position.
      let at = 0;
      for (let j = index - 1; j >= 0; j--) {
        const p = next.indexOf(previous[j]);
        if (p !== -1) { at = p + 1; break; }
      }
      next.splice(at, 0, id);
      present.add(id);
    });
    all[key] = next;
    try {
      window.localStorage.setItem(KEY, JSON.stringify(all));
      fallback = null;
      return true;
    } catch {
      fallback = all;
      return false;
    }
  }

  function sort(key, entries, remember = true) {
    const pinned = entries.filter((e) => e.id === "obhot" || e.pinned);
    if (pinned.length) {
      const rest = entries.filter((e) => !(e.id === "obhot" || e.pinned));
      return [...pinned, ...sort(key, rest, remember)];
    }
    const all = load();
    const stored = Array.isArray(all[key]) ? all[key] : null;
    if (!stored) {
      if (remember) save(key, entries.map((e) => String(e.id)));
      return entries.slice();
    }
    const byId = new Map(entries.map((e) => [String(e.id), e]));
    const out = [];
    const seen = new Set();
    for (const id of stored) {
      if (byId.has(id) && !seen.has(id)) { out.push(byId.get(id)); seen.add(id); }
    }
    let added = false;
    for (const e of entries) {
      const id = String(e.id);
      if (!seen.has(id)) { out.push(e); seen.add(id); added = true; }
    }
    // Original versions always retain their original relative order.
    const originals = entries.filter((e) => !e.custom);
    let n = 0;
    const result = out.map((e) => e.custom ? e : originals[n++]);
    if (remember && added) save(key, result.map((e) => String(e.id)));
    return result;
  }

  function buttons(key, e, i, length) {
    const id = String(e.id);
    const name = esc(e.name || "自訂版本");
    const button = (dir, delta, symbol, label, disabled) =>
      '<button type="button" class="version-move" data-action="version-move" data-order-list="' + esc(key) + '" data-order-id="' + esc(id) + '" data-order-dir="' + delta + '" data-testid="version-' + dir + '-' + esc(key + "-" + id) + '" aria-label="' + label + " " + name + '"' + (disabled ? " disabled" : "") + '>' + symbol + '</button>';
    return '<span class="version-moves">' + button("up", -1, "▲", "上移", i === 0) + button("down", 1, "▼", "下移", i === length - 1) + '</span>';
  }

  function rows(key, entries, editing) {
    const normalized = entries.map((e) => ({ ...e, id: String(e.id) }));
    const ordered = sort(key, normalized);
    lists.set(key, normalized.map(({ html, ...rest }) => rest));
    const visible = ordered.filter((e) => !e.visibilityHidden);
    return visible.map((e, i) => {
      if (!editing || !e.custom) return withBulk(key, e, e.html);
      const html = e.html.replace('<div class="fly-version-edit"', '<div class="fly-version-edit has-move"');
      const end = html.lastIndexOf("</div>");
      return withBulk(key, e, html.slice(0, end) + buttons(key, e, i, visible.length) + html.slice(end));
    }).join("");
  }

  function withBulk(key, e, html) {
    if (!e.bulk || !html) return html;
    return '<div class="bulk-level-card" data-testid="bulk-row-' + esc(key + "-" + e.id) + '">' + html
      + '<div class="bulk-level-tools">' + e.bulk + "</div></div>";
  }

  function bulkControls(key, item) {
    if ((key !== "kings" && key !== "truth") || !window.BulkEditor) return "";
    const id = String(item.id);
    const attrs = ' data-game="' + key + '" data-id="' + esc(id) + '" data-testid="bulk-open-' + esc(key + "-" + id) + '" aria-label="批量編輯 ' + esc(item.name) + '">批量編輯</button>';
    if (item.custom) {
      if (window.DeckVersions && window.DeckVersions.canEdit && !DeckVersions.canEdit(key)) return "";
      return '<button type="button" class="bulk-level-edit" data-bulk-open="custom"' + attrs;
    }
    if (!/^lv[1-5]$/.test(id)) return "";
    const admin = Boolean(window.Visibility && Visibility.isAdmin && Visibility.isAdmin());
    return '<span class="bulk-official-note">官方題庫（由管理員維護）</span>'
      + (admin ? '<button type="button" class="bulk-level-edit" data-bulk-open="official"' + attrs : "");
  }

  function order(key, entries) {
    return sort(key, entries.map((e) => ({ ...e, id: String(e.id) })), false);
  }

  function levels(key, items, renderItem) {
    const editing = Boolean(levelEdit.get(key));
    const entries = items.map((item) => {
      const custom = Boolean(item.custom);
      const html = editing
        ? '<div class="fly-version-edit' + (custom ? "" : " is-fixed") + '"><span class="fly-version-fixed-name">' + (item.custom ? "自訂 " : item.pinned ? "置頂 " : "Lv" + esc(item.heat) + " ") + esc(item.name) + '</span>' + (custom ? "" : '<span class="fly-version-lock">🔒 原始</span>') + '</div>'
        : renderItem(item);
      return { id: item.id, name: item.name, custom, html, bulk: bulkControls(key, item) };
    });
    if (window.Visibility) {
      for (const e of entries) {
        if (e.custom) continue;
        const vk = key + ":level:" + e.id;
        e.html = Visibility.item(vk, e.html);
        e.visibilityHidden = Visibility.blocked(vk);
      }
    }
    levelData.set(key, { items, renderItem });
    const content = rows(key, entries, editing);
    const testid = key === "kings" ? "level-picker" : "tod-level-picker";
    return '<div class="version-level-wrap" data-version-level-wrap="' + key + '">'
      + '<div class="fly-levels-head"><span>選擇等級</span><button type="button" class="fly-version-mini" data-action="version-order-edit" data-order-list="' + key + '" data-testid="version-order-edit-' + key + '">' + (editing ? "完成" : "編輯版本") + '</button></div>'
      + '<div class="' + (editing ? "fly-levels is-editing" : "level-picker") + (window.BulkEditor && (key === "kings" || key === "truth") ? " bulk-levels" : "") + '" data-testid="' + testid + '" role="group" aria-label="選擇等級">' + content + '</div></div>';
  }
  const levelData = new Map();

  function refreshLevels(key, focusEl) {
    const wrap = document.querySelector('[data-version-level-wrap="' + key + '"]');
    const data = levelData.get(key);
    if (!wrap || !data) return;
    const y = window.scrollY;
    const fields = [...document.querySelectorAll("#view input, #view textarea, #view select")];
    const values = fields.map((f) => [f, f.value]);
    wrap.outerHTML = levels(key, data.items, data.renderItem);
    for (const [f, v] of values) if (f.isConnected && (f.type !== "checkbox" && f.type !== "radio")) f.value = v;
    window.scrollTo(0, y);
    if (focusEl) focusControl(focusEl);
  }

  function focusControl(info) {
    const find = (dir) => [...document.querySelectorAll('[data-action="version-move"]')].find((b) =>
      b.dataset.orderList === info.key && b.dataset.orderId === info.id && b.dataset.orderDir === String(dir));
    const target = find(info.dir);
    const next = target && !target.disabled ? target : find(-info.dir);
    if (next && !next.disabled) next.focus({ preventScroll: true });
  }

  function move(key, id, dir) {
    const entries = lists.get(key);
    if (!entries || (dir !== -1 && dir !== 1)) return false;
    const ordered = sort(key, entries, false);
    const i = ordered.findIndex((e) => e.id === id);
    let j = i + dir;
    while (j >= 0 && j < ordered.length && ordered[j].visibilityHidden) j += dir;
    if (i < 0 || j < 0 || j >= ordered.length || !ordered[i].custom) return false;
    const target = ordered[j];
    if (target.id === "obhot" || target.pinned) return false;
    const [moved] = ordered.splice(i, 1);
    // Swap with the adjacent visible item; preserve the position of hidden items.
    const targetIndex = ordered.indexOf(target);
    ordered.splice(dir < 0 ? targetIndex : targetIndex + 1, 0, moved);
    return save(key, ordered.map((e) => e.id)) || Boolean(fallback);
  }

  function register(key, entries) {
    lists.set(key, entries.map((e) => ({ id: String(e.id), name: e.name, custom: Boolean(e.custom), pinned: Boolean(e.pinned), visibilityHidden: Boolean(e.visibilityHidden) })));
  }

  function handle(el) {
    const key = el.dataset.orderList;
    if (el.dataset.shellOrder) {
      const id = el.dataset.orderId;
      const dir = Number(el.dataset.orderDir);
      if (!move(key, id, dir)) return;
      const y = window.scrollY;
      window.App.repaint();
      window.scrollTo(0, y);
      focusControl({ key, id, dir });
      if (fallback && window.KG?.toast) window.KG.toast("排序儲存失敗，請確認瀏覽器儲存空間");
      return;
    }
    if (el.dataset.action === "version-order-edit") {
      levelEdit.set(key, !levelEdit.get(key));
      refreshLevels(key);
      const toggle = [...document.querySelectorAll('[data-action="version-order-edit"]')].find((b) => b.dataset.orderList === key);
      toggle?.focus({ preventScroll: true });
      return;
    }
    const id = el.dataset.orderId;
    const dir = Number(el.dataset.orderDir);
    const y = window.scrollY;
    if (!move(key, id, dir)) return;
    const info = { key, id, dir };
    if (key === "kings" || key === "truth") refreshLevels(key, info);
    else {
      window.App.repaint();
      window.scrollTo(0, y);
      focusControl(info);
    }
    if (fallback && window.KG?.toast) window.KG.toast("排序儲存失敗，請確認瀏覽器儲存空間");
  }

  // Keep a focused rename field from repainting the list between press and click.
  if (typeof document !== "undefined") {
    document.addEventListener("mousedown", (event) => {
      if (event.target?.closest?.('[data-action="version-move"]')) event.preventDefault();
    });
  }

  function refreshAllLevels() {
    if (typeof document === "undefined") return;
    for (const key of ["kings", "truth"]) refreshLevels(key);
  }

  window.VersionOrder = { key: KEY, register, rows, order, levels, move, handle, refreshAllLevels };
})();
