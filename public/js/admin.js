(() => {
  const main = document.getElementById("adm-main");
  const R = window.FlyRules;
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const FLY_GROUPS = [
    { title: "情趣", ids: [["multi-simple", "單純"], ["multi-warm", "熱情"], ["multi-hot", "火辣"], ["multi-mix", "熱門"], ["multi-custom", "情趣自訂"]] },
    { title: "特殊", ids: [["special-ktv", "KTV版"], ["special-private", "私密派對版"], ["special-sub", "女M版"], ["special-sm", "SM版"], ["special-double", "雙飛"], ["special-trio", "3P版"], ["special-mix", "熱門"], ["special-custom", "特殊自訂"]] },
  ];
  const BALD = [["fly:couple-simple", "單純"], ["fly:couple-warm", "熱情"], ["fly:couple-hot", "火辣版"], ["fly:ktv", "KTV版"], ["fly:private", "私密派對版"], ["fly:sub", "女M版"], ["fly:sm", "SM版"], ["fly:double", "雙飛"], ["fly:trio", "3P版"], ["fly:couple-mix", "熱門"], ["custom", "自訂"]];
  const LEVELS = ["lv1", "lv2", "lv3", "lv4", "lv5", "lv6", "lv7"];

  let data = null; // { content, defaults }
  const drafts = {}; // section -> id -> draft
  const resetArmed = {};
  const status = {};
  const importInfo = {};
  let importAllArmed = false;
  let importAllStatus = "";

  function localStorageRef() {
    try { return window.localStorage; } catch { return null; }
  }

  function importHtml(section, id) {
    const info = importInfo[section + ":" + id];
    return '<div class="adm-import"><button type="button" data-act="import" data-section="' + section + '" data-id="' + esc(id) + '" data-testid="admin-import-' + section + "-" + esc(id) + '">帶入這支手機的設定</button>'
      + (info ? '<p class="adm-note' + (info.imported ? " adm-import-ok" : "") + '" role="status" data-testid="admin-import-status-' + section + "-" + esc(id) + '">' + esc(info.message) + "</p>" : "")
      + "</div>";
  }

  function importBadge(section, id) {
    const info = importInfo[section + ":" + id];
    return info && info.imported ? '<span class="adm-badge">已帶入・未儲存</span>' : "";
  }

  function importTopHtml() {
    return '<div class="adm-import adm-import-top">'
      + (importAllArmed
        ? '<p class="adm-note">要把這支手機儲存的設定帶入所有版本嗎？會覆蓋目前編輯中的對應內容，但還不會發布。手機上的資料不會被修改。</p><div class="adm-row"><button type="button" class="primary" data-act="import-all-yes" data-testid="admin-import-all-yes">確定全部帶入</button><button type="button" data-act="import-all-no">取消</button></div>'
        : '<button type="button" class="primary" data-act="import-all" data-testid="admin-import-all">全部帶入這支手機的設定</button>')
      + '<p class="adm-note" role="status" data-testid="admin-import-all-status">' + esc(importAllStatus || "只讀取這個瀏覽器裡儲存的設定。帶入後，仍要按各區的儲存按鈕才會發布。") + "</p></div>";
  }

  function autoSizeTextarea(el) {
    if (!el || el.tagName !== "TEXTAREA") return;
    const doc = document.scrollingElement;
    const top = doc ? doc.scrollTop : 0;
    const left = doc ? doc.scrollLeft : 0;
    el.style.height = "auto";
    el.style.height = Math.max(44, el.scrollHeight + 2) + "px";
    if (doc) { doc.scrollTop = top; doc.scrollLeft = left; }
  }
  function sizeAll() { main.querySelectorAll("textarea").forEach(autoSizeTextarea); }

  async function api(url, options) {
    const res = await fetch(url, { credentials: "same-origin", ...options });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || "操作失敗");
    return body;
  }

  function clone(v) { return JSON.parse(JSON.stringify(v)); }

  function flyDraft(id) {
    const def = data.defaults.fly[id];
    const off = (data.content.fly || {})[id] || {};
    const board = Array.isArray(off.board) ? R.normalizeBoard(id, off.board) : null;
    const cells = def.board.map((cell, i) => {
      if (!board) return { kind: cell.kind, steps: cell.steps || 1, text: cell.text, label: cell.label || "" };
      const effect = R.cellEffect(id, i, board[i]);
      return { kind: effect.kind, steps: effect.steps || 1, text: board[i].text || "", label: board[i].label || "" };
    });
    return {
      name: off.name || def.name,
      cells,
      specials: clone(Array.isArray(off.specials) ? off.specials : def.specials),
      dice: typeof off.dice === "boolean" ? off.dice : def.dice,
      pools: clone(Array.isArray(off.pools) ? off.pools : def.pools),
      suggestions: clone(Array.isArray(off.suggestions) ? off.suggestions : def.suggestions),
      bulkOpen: false,
      bulkText: "",
    };
  }

  function linesOf(text) {
    return String(text || "").split(/\n/).map((l) => l.replace(/^\s*\d+\s*[\.\)、．]\s*/, "").trim()).filter(Boolean);
  }

  function listDraft(section, id) {
    const def = data.defaults[section][id];
    const off = (data.content[section] || {})[id] || {};
    if (section === "bald") return { name: off.name || def.name, text: (off.cards || []).join("\n"), officialCards: Array.isArray(off.cards) };
    if (section === "kings") return { name: off.name || def.name, text: (off.cards || def.cards).join("\n") };
    return { name: off.name || def.name, truths: (off.truths || def.truths).join("\n"), dares: (off.dares || def.dares).join("\n") };
  }

  function resetDrafts(section) {
    drafts[section] = {};
    const ids = section === "fly" ? FLY_GROUPS.flatMap((g) => g.ids.map((x) => x[0])) : section === "bald" ? BALD.map((x) => x[0]) : LEVELS;
    for (const id of ids) drafts[section][id] = section === "fly" ? flyDraft(id) : listDraft(section, id);
  }

  function hasOverride(section, id) {
    return Boolean((data.content[section] || {})[id]);
  }

  function ta(id, value, attrs = "") {
    return '<textarea id="' + id + '" ' + attrs + '>' + esc(value) + "</textarea>";
  }

  function flyItemHtml(id, factoryName) {
    const d = drafts.fly[id];
    const rows = d.cells.map((cell, i) => {
      const moving = cell.kind !== "task";
      const options = [["task", "處罰"], ["forward", "前進"], ["back", "後退"], ["reroll", "重搖一次"]].map(([v, n]) => '<option value="' + v + '"' + (cell.kind === v ? " selected" : "") + ">" + n + "</option>").join("");
      const nums = [1, 2, 3, 4, 5, 6].map((n) => '<option value="' + n + '"' + ((cell.steps || 1) === n ? " selected" : "") + ">" + n + " 格</option>").join("");
      return '<div class="adm-cell"><div class="adm-cell-head"><label for="fly-' + id + "-cell-" + i + '">第 ' + (i + 1) + " 格</label>"
        + '<select data-fly="' + id + '" data-cell-kind="' + i + '" aria-label="第 ' + (i + 1) + ' 格類型">' + options + "</select>"
        + '<select data-fly="' + id + '" data-cell-steps="' + i + '" aria-label="第 ' + (i + 1) + ' 格格數"' + (cell.kind === "forward" || cell.kind === "back" ? "" : " hidden") + ">" + nums + "</select>"
        + '<span class="de-inline-moves"><button type="button" data-act="fly-up" data-id="' + id + '" data-index="' + i + '" aria-label="上移第 ' + (i + 1) + ' 格"' + (i === 0 ? " disabled" : "") + '>↑</button>'
        + '<button type="button" data-act="fly-down" data-id="' + id + '" data-index="' + i + '" aria-label="下移第 ' + (i + 1) + ' 格"' + (i === d.cells.length - 1 ? " disabled" : "") + '>↓</button></span></div>'
        + '<textarea id="fly-' + id + "-cell-" + i + '" data-fly="' + id + '" data-cell-text="' + i + '"' + (moving ? " hidden" : "") + ">" + esc(cell.text) + "</textarea>"
        + (moving ? '<div class="adm-effect">' + esc(R.effectLabel(cell.kind, cell.steps || 1)) + "</div>" : "")
        + "</div>";
    }).join("");
    const specials = d.specials.map((sp, i) => {
      const opts = Array.from({ length: 49 }, (_, k) => '<option value="' + (k + 1) + '"' + (sp.after === k + 1 ? " selected" : "") + ">" + (k + 1) + "</option>").join("");
      return '<div class="adm-special">' + ta("fly-" + id + "-sp-" + i, sp.text, 'data-fly="' + id + '" data-sp-text="' + i + '" maxlength="80"')
        + '<div class="adm-row"><label>插在第 <select data-fly="' + id + '" data-sp-after="' + i + '">' + opts + '</select> 格後</label>'
        + '<button type="button" class="danger" data-act="sp-del" data-id="' + id + '" data-index="' + i + '">刪除</button></div></div>';
    }).join("");
    const tierFields = (key, label) => [0, 1, 2].map((t) => {
      const tier = R.HOT_TIERS[t];
      const pools = d[key][t];
      const f = (k, name) => '<label class="adm-field"><span class="adm-label">' + name + '</span>' + ta("fly-" + id + "-" + key + "-" + t + "-" + k, pools[k].join("\n"), 'data-fly="' + id + '" data-pool="' + key + '" data-tier="' + t + '" data-pkey="' + k + '"') + "</label>";
      return '<div class="adm-tier"><b>' + esc(tier.name + "（" + tier.range + "）") + "</b>" + f("actions", "動作") + f("parts", "部位") + f("durations", "時數／次數") + "</div>";
    }).join("");
    return '<details class="adm-item" data-testid="admin-fly-' + id + '"><summary>🔒 ' + esc(d.name) + ' <small>（原名 ' + esc(factoryName) + "）</small>" + (hasOverride("fly", id) ? '<span class="adm-badge">已修改</span>' : "") + importBadge("fly", id) + "</summary>"
      + '<div class="adm-item-body">' + importHtml("fly", id)
      + '<label class="adm-field"><span class="adm-label">顯示名稱（內部代碼 ' + esc(id) + ' 不變）</span><input data-fly="' + id + '" data-name maxlength="12" value="' + esc(d.name) + '" data-testid="admin-fly-name-' + id + '" /></label>'
      + '<div class="adm-row"><button type="button" data-act="bulk-toggle" data-id="' + id + '" data-testid="admin-fly-bulk-' + id + '">批次貼上／批次修改 50 格</button></div>'
      + '<div class="de-anchor" data-de-admin="fly" data-id="' + id + '"></div>'
      + (d.bulkOpen ? '<div class="adm-special"><p class="adm-note">一行一格，共 50 格。可保留 1. 這樣的編號。可寫「前進2格」「後退3格」「重搖一次」，其他內容會變成處罰。</p>' + ta("fly-" + id + "-bulk", d.bulkText, 'data-fly="' + id + '" data-bulk rows="12"') + '<button type="button" data-act="bulk-apply" data-id="' + id + '">套用到下面 50 格</button></div>' : "")
      + '<div>' + rows + "</div>"
      + '<h3 class="adm-h">⭐ 特別處罰（' + d.specials.length + "）</h3>" + '<div data-de-specials="' + id + '"></div>'  + (specials || '<p class="adm-note">目前沒有特別處罰。</p>')
      + (d.specials.length < 12 ? '<button type="button" data-act="sp-add" data-id="' + id + '">＋新增特別處罰</button>' : "")
      + '<label class="adm-check"><input type="checkbox" data-fly="' + id + '" data-dice' + (d.dice ? " checked" : "") + ' data-testid="admin-fly-dice-' + id + '" /> 四骰預設開啟</label>'
      + '<h3 class="adm-h">四骰各段預設內容</h3>' + tierFields("pools", "")
      + '<h3 class="adm-h">四骰各段建議設定</h3>' + tierFields("suggestions", "")
      + resetHtml("fly", id)
      + "</div></details>";
  }

  function resetHtml(section, id) {
    const key = section + ":" + id;
    if (resetArmed[key]) {
      return '<div class="adm-row"><span>確定還原成官方出廠預設？</span><button type="button" class="danger" data-act="reset-yes" data-section="' + section + '" data-id="' + id + '" data-testid="admin-reset-yes-' + id + '">確定還原</button><button type="button" data-act="reset-no" data-section="' + section + '" data-id="' + id + '">取消</button></div>';
    }
    return '<div class="adm-row"><button type="button" data-act="reset" data-section="' + section + '" data-id="' + id + '" data-testid="admin-reset-' + section + "-" + id + '">還原官方出廠預設</button></div>';
  }

  const splitLines = (text) => String(text || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  function perItemHtml(section, id, field, text, max) {
    const list = splitLines(text);
    const rows = list.map((line, i) => '<div class="adm-special dv-admin-item"><textarea id="adm-' + section + "-" + id + "-" + field + "-" + i + '" data-peritem="' + section + '" data-id="' + id + '" data-field="' + field + '" data-index="' + i + '" maxlength="' + max + '" rows="1">' + esc(line) + "</textarea>"
      + '<button type="button" class="danger" data-act="peritem-del" data-section="' + section + '" data-id="' + id + '" data-field="' + field + '" data-index="' + i + '">刪除</button></div>').join("");
    return '<div class="adm-peritem" data-de-admin="' + section + '" data-id="' + id + '" data-field="' + field + '" data-testid="admin-peritem-' + section + "-" + id + "-" + field + '">' + (rows || '<p class="adm-note">目前沒有內容。</p>')
      + '<button type="button" data-act="peritem-add" data-section="' + section + '" data-id="' + id + '" data-field="' + field + '">＋新增一條</button></div>';
  }
  function listModeHtml(section, id, d) {
    const each = Boolean(d.perItem);
    const toggle = '<div class="adm-row"><button type="button" data-act="peritem-toggle" data-section="' + section + '" data-id="' + id + '" data-testid="admin-peritem-toggle-' + section + "-" + id + '">' + (each ? "改用批次貼上／批次修改" : "逐條編輯") + "</button>"
      + '<span class="adm-note">' + (each ? "逐條編輯中" : "批次：一行一條") + "</span></div>";
    return { each, toggle };
  }

  function listItemHtml(section, id, factoryName) {
    const d = drafts[section][id];
    let body = '<label class="adm-field"><span class="adm-label">顯示名稱（內部代碼 ' + esc(id) + ' 不變）</span><input data-list="' + section + '" data-id="' + id + '" data-name maxlength="' + (section === "bald" ? 12 : 8) + '" value="' + esc(d.name) + '" /></label>';
    if (section === "bald") {
      body += '<label class="adm-field"><span class="adm-label">處罰卡片（一行一張，可保留編號）' + (d.officialCards ? "" : "・目前跟隨飛行棋同版本") + "</span>" + ta(section + "-" + id, d.text, 'data-list="' + section + '" data-id="' + id + '" data-cards rows="8" placeholder="留空＝跟隨飛行棋同版本內容"') + "</label>";
    } else if (section === "kings") {
      const m = listModeHtml(section, id, d);
      body += m.toggle + (m.each
        ? '<p class="adm-label">懲罰內容（可用 {a}號 {b}號）</p>' + perItemHtml(section, id, "text", d.text, 80)
        : '<label class="adm-field"><span class="adm-label">懲罰內容（批次貼上／批次修改：一行一條，可用 {a}號 {b}號）</span>' + ta(section + "-" + id, d.text, 'data-list="' + section + '" data-id="' + id + '" data-cards rows="8"') + "</label>");
    } else {
      const m = listModeHtml(section, id, d);
      body += m.toggle;
      body += m.each
        ? '<p class="adm-label">真心話</p>' + perItemHtml(section, id, "truths", d.truths, 120) + '<p class="adm-label">大冒險</p>' + perItemHtml(section, id, "dares", d.dares, 120)
        : '<label class="adm-field"><span class="adm-label">真心話（批次貼上／批次修改：一行一條）</span>' + ta(section + "-" + id + "-t", d.truths, 'data-list="' + section + '" data-id="' + id + '" data-truths rows="6"') + "</label>"
          + '<label class="adm-field"><span class="adm-label">大冒險（批次貼上／批次修改：一行一條）</span>' + ta(section + "-" + id + "-d", d.dares, 'data-list="' + section + '" data-id="' + id + '" data-dares rows="6"') + "</label>";
    }
    return '<details class="adm-item" data-testid="admin-' + section + "-" + id.replace(":", "-") + '"><summary>🔒 ' + esc(d.name) + ' <small>（原名 ' + esc(factoryName) + "）</small>" + (hasOverride(section, id) ? '<span class="adm-badge">已修改</span>' : "") + importBadge(section, id) + '</summary><div class="adm-item-body">' + importHtml(section, id) + body + resetHtml(section, id) + "</div></details>";
  }

  function adminBulkHtml(section) {
    return '<div class="admin-bulk-list" data-testid="admin-bulk-list-' + section + '">'
      + LEVELS.slice(0, 5).map((id) => {
        const off = (data.content[section] || {})[id] || {};
        const def = data.defaults[section][id];
        const count = section === "kings" ? (off.cards || def.cards).length
          : (off.truths || def.truths).length + (off.dares || def.dares).length;
        return '<div class="admin-bulk-row"><span><b>Lv' + id.slice(2) + " " + esc(off.name || def.name) + '</b><small>' + count + ' 條・官方題庫</small></span>'
          + '<button type="button" class="bulk-level-edit" data-act="bulk-open" data-section="' + section + '" data-id="' + id + '" data-testid="admin-bulk-' + section + "-" + id + '">批量編輯</button></div>';
      }).join("")
      + '<p class="adm-note">Lv6、Lv7 可在下方編輯預設內容；玩家自己修改過的內容仍優先。</p></div>';
  }

  function sectionHtml(section, title, inner, note) {
    const st = status[section];
    return '<details class="adm-section" open data-testid="admin-section-' + section + '"><summary>' + title + '</summary><div class="adm-section-body">'
      + (note ? '<p class="adm-note">' + note + "</p>" : "") + ((section === "kings" || section === "truth") ? adminBulkHtml(section) : "") + inner
      + '<div class="adm-savebar"><button type="button" class="primary" data-act="save" data-section="' + section + '" data-testid="admin-save-' + section + '">儲存' + title + '</button>'
      + (st ? '<span class="adm-status' + (st.error ? " is-error" : "") + '" data-testid="admin-status-' + section + '">' + esc(st.text) + "</span>" : "") + "</div></div></details>";
  }

  function render() {
    const open = [...main.querySelectorAll("details[open]")].map((el) => el.dataset.testid);
    const doc = document.scrollingElement;
    const top = doc ? doc.scrollTop : 0;
    let html = '<p class="adm-note">這裡修改的是官方原始版本，儲存後所有玩家都會看到。玩家自己在手機上改過的內容仍以玩家自己的為準。名稱修改後，內部代碼不變，玩家已儲存的內容仍對應原本版本。</p>';
    if (data.source === "default" || data.source === "stale") html += '<p class="adm-note">注意：目前讀不到官方儲存空間，顯示的是' + (data.source === "stale" ? "上次讀到的內容" : "出廠預設") + "。</p>";
    html += importTopHtml();
    if (!data.storeReady) html += '<p class="adm-note">官方儲存空間尚未設定，暫時無法儲存。</p>';
    const flyInner = FLY_GROUPS.map((g) => '<h3 class="adm-h">' + g.title + "</h3>" + g.ids.map(([id, name]) => flyItemHtml(id, name)).join("")).join("");
    html += sectionHtml("fly", "飛行棋原始版本", flyInner, "情趣與特殊版本，包含「自訂」的預設內容；玩家自己的修改仍優先。名稱、50 格、特別處罰、四骰預設與各段內容。");
    html += sectionHtml("bald", "光頭骰子情趣模式原始版本", BALD.map(([id, name]) => listItemHtml("bald", id, name)).join(""), "處罰卡片留空時，會跟隨飛行棋同版本的目前內容。填入卡片後，就改用這裡的官方內容。");
    html += sectionHtml("kings", "國王遊戲關卡", LEVELS.map((id) => listItemHtml("kings", id, data.defaults.kings[id].name)).join(""));
    html += sectionHtml("truth", "真心話大冒險關卡", LEVELS.map((id) => listItemHtml("truth", id, data.defaults.truth[id].name)).join(""));
    main.innerHTML = html;
    if (open.length) {
      main.querySelectorAll("details").forEach((el) => { el.open = open.includes(el.dataset.testid); });
    } else {
      main.querySelectorAll("details.adm-item").forEach((el) => { el.open = false; });
    }
    sizeAll();
    if (doc) doc.scrollTop = top;
  }

  function syncFly(id) {
    const d = drafts.fly[id];
    main.querySelectorAll('[data-fly="' + id + '"]').forEach((el) => {
      if (el.hasOwnProperty("data-name") || el.hasAttribute("data-name")) d.name = el.value;
      else if (el.hasAttribute("data-cell-text")) d.cells[Number(el.dataset.cellText)].text = el.value;
      else if (el.hasAttribute("data-sp-text")) d.specials[Number(el.dataset.spText)].text = el.value;
      else if (el.hasAttribute("data-bulk")) d.bulkText = el.value;
      else if (el.hasAttribute("data-pool")) d[el.dataset.pool][Number(el.dataset.tier)][el.dataset.pkey] = linesOf(el.value);
    });
  }

  function flyPayload(id) {
    const d = drafts.fly[id];
    const def = data.defaults.fly[id];
    const board = d.cells.map((cell) => {
      if (cell.kind === "task") return { text: cell.text, label: cell.label || "", back: 0, forward: 0, reroll: false };
      return R.makeCellEffect(cell.kind, cell.steps || 1, "");
    });
    const out = {};
    const name = d.name.trim();
    if (name && name !== def.name) out.name = name;
    const sameBoard = board.every((cell, i) => {
      const base = def.board[i];
      const eff = R.cellEffect(id, i, cell);
      return eff.kind === base.kind && (eff.kind === "task" ? cell.text.trim() === base.text : (eff.kind === "reroll" || eff.steps === base.steps));
    });
    if (!sameBoard) out.board = board;
    if (JSON.stringify(d.specials) !== JSON.stringify(def.specials)) out.specials = d.specials;
    if (d.dice !== def.dice) out.dice = d.dice;
    if (JSON.stringify(d.pools) !== JSON.stringify(def.pools)) out.pools = d.pools;
    if (JSON.stringify(d.suggestions) !== JSON.stringify(def.suggestions)) out.suggestions = d.suggestions;
    return Object.keys(out).length ? out : null;
  }

  function listPayload(section, id) {
    const d = drafts[section][id];
    const def = data.defaults[section][id];
    const out = {};
    const name = d.name.trim();
    if (name && name !== def.name) out.name = name;
    if (section === "bald") {
      const cards = linesOf(d.text);
      if (cards.length) out.cards = cards;
    } else if (section === "kings") {
      const cards = linesOf(d.text);
      if (cards.length && JSON.stringify(cards) !== JSON.stringify(def.cards)) out.cards = cards;
    } else {
      const truths = linesOf(d.truths);
      const dares = linesOf(d.dares);
      if (truths.length && JSON.stringify(truths) !== JSON.stringify(def.truths)) out.truths = truths;
      if (dares.length && JSON.stringify(dares) !== JSON.stringify(def.dares)) out.dares = dares;
    }
    return Object.keys(out).length ? out : null;
  }

  function idsOf(section) {
    return section === "fly" ? FLY_GROUPS.flatMap((g) => g.ids.map((x) => x[0])) : section === "bald" ? BALD.map((x) => x[0]) : LEVELS;
  }

  async function saveSection(section, onlyResetId) {
    const ids = idsOf(section);
    if (!onlyResetId) {
      for (const id of ids) if (section === "fly") syncFly(id);
    }
    const items = {};
    for (const id of ids) {
      if (onlyResetId) {
        if (id === onlyResetId) items[id] = null;
        continue;
      }
      items[id] = section === "fly" ? flyPayload(id) : listPayload(section, id);
    }
    status[section] = { text: "儲存中…" };
    render();
    try {
      const res = await api("/api/admin/content", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ section, items }) });
      data.content = res.content;
      for (const id of ids) {
        if (!onlyResetId || id === onlyResetId) delete importInfo[section + ":" + id];
      }
      if (onlyResetId) drafts[section][onlyResetId] = section === "fly" ? flyDraft(onlyResetId) : listDraft(section, onlyResetId);
      status[section] = { text: onlyResetId ? "已還原官方出廠預設" : "已儲存，所有玩家重新整理後生效" };
    } catch (err) {
      status[section] = { text: err.message || "沒能儲存", error: true };
    }
    render();
  }

  main.addEventListener("input", (e) => {
    const el = e.target;
    if (el.tagName === "TEXTAREA") autoSizeTextarea(el);
    if (el.dataset.peritem) {
      const d = drafts[el.dataset.peritem][el.dataset.id];
      const field = el.dataset.field;
      const list = splitLines(d[field]);
      list[Number(el.dataset.index)] = el.value.replace(/\s+/g, " ");
      d[field] = list.join("\n");
      return;
    }
    if (el.dataset.list) {
      const d = drafts[el.dataset.list][el.dataset.id];
      if (el.hasAttribute("data-name")) d.name = el.value;
      if (el.hasAttribute("data-cards")) d.text = el.value;
      if (el.hasAttribute("data-truths")) d.truths = el.value;
      if (el.hasAttribute("data-dares")) d.dares = el.value;
    }
  });

  main.addEventListener("change", (e) => {
    const el = e.target;
    const id = el.dataset.fly;
    if (!id) return;
    const d = drafts.fly[id];
    if (el.hasAttribute("data-cell-kind")) { syncFly(id); d.cells[Number(el.dataset.cellKind)].kind = el.value; render(); }
    else if (el.hasAttribute("data-cell-steps")) { d.cells[Number(el.dataset.cellSteps)].steps = Number(el.value) || 1; render(); }
    else if (el.hasAttribute("data-sp-after")) { d.specials[Number(el.dataset.spAfter)].after = Number(el.value) || 17; }
    else if (el.hasAttribute("data-dice")) { d.dice = el.checked; }
  });

  main.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-act]");
    if (!btn) return;
    if (btn.dataset.act === "peritem-toggle" || btn.dataset.act === "peritem-del" || btn.dataset.act === "peritem-add") {
      const d = drafts[btn.dataset.section][btn.dataset.id];
      if (btn.dataset.act === "peritem-toggle") d.perItem = !d.perItem;
      else {
        const field = btn.dataset.field;
        const list = splitLines(d[field]);
        if (btn.dataset.act === "peritem-del") list.splice(Number(btn.dataset.index), 1);
        else list.push("新的一條");
        d[field] = list.join("\n");
      }
      render();
      return;
    }
    const act = btn.dataset.act;
    const id = btn.dataset.id;
    const section = btn.dataset.section;
    if (act === "fly-up" || act === "fly-down") {
      syncFly(id);
      const from = Number(btn.dataset.index);
      const to = from + (act === "fly-up" ? -1 : 1);
      const cells = drafts.fly[id].cells;
      if (to >= 0 && to < cells.length) {
        [cells[from], cells[to]] = [cells[to], cells[from]];
        status.fly = { text: "已調整格子順序，記得按儲存", error: false };
        render();
        const group = [...main.querySelectorAll('[data-testid]')].find((el) => el.dataset.testid === "admin-fly-" + id);
        const buttons = group ? group.querySelectorAll('button[data-act="' + act + '"][data-index="' + to + '"]') : [];
        const focus = buttons[0] && !buttons[0].disabled ? buttons[0] : group && group.querySelector('.de-inline-moves button[data-index="' + to + '"]:not(:disabled)');
        if (focus) { focus.focus({ preventScroll: true }); focus.scrollIntoView({ block: "nearest" }); }
      }
      return;
    }
    if (act === "import" || act === "import-all" || act === "import-all-yes" || act === "import-all-no") {
      for (const flyId of idsOf("fly")) syncFly(flyId);
      const read = (sec, itemId) => {
        importInfo[sec + ":" + itemId] = window.AdminLocal.applyLocal(localStorageRef(), R, sec, itemId, drafts[sec][itemId], data.content);
        return importInfo[sec + ":" + itemId].imported;
      };
      if (act === "import") read(section, id);
      else if (act === "import-all") importAllArmed = true;
      else if (act === "import-all-no") importAllArmed = false;
      else {
        importAllArmed = false;
        let total = 0;
        for (const sec of ["fly", "bald", "kings", "truth"]) {
          let count = 0;
          for (const itemId of idsOf(sec)) if (read(sec, itemId)) count += 1;
          total += count;
          if (count) status[sec] = { text: "已帶入 " + count + " 個版本，尚未發布，按這裡的儲存才會生效" };
        }
        importAllStatus = total
          ? "已從這支手機帶入 " + total + " 個版本。尚未發布，請到各區下方按儲存。"
          : "這支手機沒有改過任何版本。";
      }
      render();
      return;
    }
    if (act === "bulk-open" && (section === "kings" || section === "truth")) {
      const originalName = listDraft(section, id).name;
      return BulkEditor.openOfficial(section, id, {
        notice(fields) {
          const d = drafts[section][id];
          const changed = fields.some((f) => {
            const text = section === "kings" ? d.text : d[f.key];
            return JSON.stringify(BulkEditor.parse(text).items) !== JSON.stringify(f.items);
          });
          return changed ? "這個等級有尚未發布的修改。這裡顯示目前已發布的題庫；儲存新內容會取代這些未發布的題目。" : "";
        },
        onSave(res) {
          data.content[section] = data.content[section] || {};
          data.content[section][id] = clone(res.content[section][id]);
          const old = drafts[section][id];
          const fresh = listDraft(section, id);
          // Keep an unpublished rename, but replace the edited question lists.

          if (old.name !== originalName) fresh.name = old.name;
          fresh.perItem = old.perItem;
          drafts[section][id] = fresh;
          delete importInfo[section + ":" + id];
        },
        onSaved(text) {
          status[section] = { text };
          render();
        },
        onError(text) {
          status[section] = { text, error: true };
          render();
        },
      });
    }
    if (act === "save") return saveSection(section);
    if (act === "reset") { resetArmed[section + ":" + id] = true; render(); return; }
    if (act === "reset-no") { delete resetArmed[section + ":" + id]; render(); return; }
    if (act === "reset-yes") { delete resetArmed[section + ":" + id]; return saveSection(section, id); }
    if (section === undefined && id) syncFly(id);
    const d = id ? drafts.fly[id] : null;
    if (act === "bulk-toggle") {
      d.bulkOpen = !d.bulkOpen;
      if (d.bulkOpen) d.bulkText = d.cells.map((c, i) => (i + 1) + ". " + (c.kind === "task" ? c.text : R.effectLabel(c.kind, c.steps || 1))).join("\n");
      render();
    } else if (act === "bulk-apply") {
      const lines = linesOf(d.bulkText);
      lines.slice(0, 50).forEach((line, i) => {
        const parsed = R.parseCellLine(line);
        const effect = R.cellEffect(id, i, parsed);
        d.cells[i] = { kind: effect.kind, steps: effect.steps || 1, text: effect.kind === "task" ? parsed.text : "", label: "" };
      });
      d.bulkOpen = false;
      status.fly = { text: lines.length === 50 ? "已套用 50 格，記得按儲存" : "收到 " + lines.length + " 行，已套用前 " + Math.min(lines.length, 50) + " 格，記得按儲存", error: lines.length !== 50 };
      render();
    } else if (act === "sp-add") {
      d.specials.push({ text: "特別處罰：由大家指定一個任務。對方說停就停。", after: 17 });
      render();
    } else if (act === "sp-del") {
      d.specials.splice(Number(btn.dataset.index), 1);
      render();
    }
  });

  // ===== 分享區管理 =====
  const shareAdmin = { posts: [], open: {}, comments: {}, armed: "", status: "" };
  async function shareApi(url, options) {
    const res = await fetch(url, { credentials: "same-origin", ...options });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !body.ok) throw new Error(body.error || "操作失敗");
    return body;
  }
  async function loadShareAdmin() {
    try {
      const data = await shareApi("/api/share/posts?limit=50");
      shareAdmin.posts = data.posts || [];
    } catch (err) { shareAdmin.status = err.message; }
    renderShareAdmin();
  }
  function renderShareAdmin() {
    let host = document.getElementById("adm-share");
    if (!host) {
      host = document.createElement("section");
      host.id = "adm-share";
      host.className = "adm-section";
      host.style.padding = "12px";
      main.parentElement.appendChild(host);
    }
    const rows = shareAdmin.posts.map((p) => {
      const armed = shareAdmin.armed === "p" + p.id;
      const comments = shareAdmin.open[p.id] ? (shareAdmin.comments[p.id] || []).map((c) => {
        const ca = shareAdmin.armed === "c" + c.id;
        return '<div class="adm-special"><span class="adm-label">' + esc(c.author_name) + '</span><div>' + esc(c.body) + '</div>'
          + (ca ? '<div class="adm-row"><button type="button" class="danger" data-sh="cdel-yes" data-id="' + c.id + '">確定刪除留言</button><button type="button" data-sh="no">取消</button></div>'
            : '<button type="button" class="danger" data-sh="cdel" data-id="' + c.id + '">刪除留言</button>') + '</div>';
      }).join("") || '<p class="adm-note">沒有留言。</p>' : "";
      return '<div class="adm-item" style="padding:8px" data-testid="admin-share-' + p.id + '"><b>' + esc(p.title) + '</b> <span class="adm-label">' + esc(p.author_name) + "・" + esc(p.game) + "・留言 " + (p.comment_count || 0) + '</span>'
        + '<div class="adm-row" style="margin-top:6px"><button type="button" data-sh="open" data-id="' + p.id + '">' + (shareAdmin.open[p.id] ? "收合留言" : "查看留言") + '</button>'
        + (armed ? '<button type="button" class="danger" data-sh="pdel-yes" data-id="' + p.id + '" data-testid="admin-share-delete-yes">確定刪除分享</button><button type="button" data-sh="no">取消</button>'
          : '<button type="button" class="danger" data-sh="pdel" data-id="' + p.id + '" data-testid="admin-share-delete-' + p.id + '">刪除分享</button>') + '</div>' + comments + '</div>';
    }).join("");
    host.innerHTML = '<h2 style="font-size:1.05rem;margin:0 0 6px">遊戲分享區管理</h2><p class="adm-note">刪除違規的分享或留言。刪除分享時，底下留言也會一起移除。</p>'
      + (shareAdmin.status ? '<p class="adm-note">' + esc(shareAdmin.status) + '</p>' : "")
      + (rows || '<p class="adm-note">目前沒有分享。</p>');
  }
  document.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-sh]");
    if (!btn) return;
    const act = btn.dataset.sh;
    const id = btn.dataset.id;
    try {
      if (act === "no") shareAdmin.armed = "";
      else if (act === "pdel") shareAdmin.armed = "p" + id;
      else if (act === "cdel") shareAdmin.armed = "c" + id;
      else if (act === "open") {
        shareAdmin.open[id] = !shareAdmin.open[id];
        if (shareAdmin.open[id]) shareAdmin.comments[id] = (await shareApi("/api/share/posts/" + id)).comments || [];
      } else if (act === "pdel-yes") {
        await shareApi("/api/share/posts/" + id + "/delete", { method: "POST" });
        shareAdmin.armed = "";
        shareAdmin.status = "已刪除分享";
        await loadShareAdmin();
        return;
      } else if (act === "cdel-yes") {
        await shareApi("/api/share/comments/" + id + "/delete", { method: "POST" });
        shareAdmin.armed = "";
        for (const pid of Object.keys(shareAdmin.open)) if (shareAdmin.open[pid]) shareAdmin.comments[pid] = (await shareApi("/api/share/posts/" + pid)).comments || [];
        shareAdmin.status = "已刪除留言";
      }
    } catch (err) { shareAdmin.status = err.message; }
    renderShareAdmin();
  });

  function adminChanged(section) {
    status[section] = { text: "已更新編輯內容，記得按「儲存」才會發布", error: false };
    render();
  }
  function adminFlyItem(cell) {
    if (cell.kind !== "task") {
      const label = R.effectLabel(cell.kind, cell.steps || 1);
      return { text: label, meta: { kind: cell.kind, description: "移動格", cell: clone(cell) } };
    }
    return { text: cell.text || "", meta: { kind: "task", description: "", cell: clone(cell) } };
  }

  if (window.DeckEditor) {
    DeckEditor.bind("textarea[data-list][data-cards], textarea[data-list][data-truths], textarea[data-list][data-dares], .adm-peritem[data-de-admin]", (el) => {
      const per = el.classList.contains("adm-peritem");
      const section = per ? el.dataset.deAdmin : el.dataset.list;
      const id = el.dataset.id;
      const field = per ? el.dataset.field : el.hasAttribute("data-truths") ? "truths" : el.hasAttribute("data-dares") ? "dares" : "text";
      if (!drafts[section] || !drafts[section][id]) return null;
      const limits = section === "kings" ? [120, 80] : section === "truth" ? [120, 120] : [200, 120];
      const label = field === "truths" ? "真心話" : field === "dares" ? "大冒險" : "懲罰內容";
      return {
        title: (drafts[section][id].name || id) + "・" + label,
        scope: "admin", before: true,
        maxCount: limits[0], maxLength: limits[1],
        required: section !== "bald" && !(section === "truth"),
        read() {
          const d = drafts[section][id];
          const list = linesOf(d[field]);
          if (section === "bald" && !list.length) return adminBaldFallback(id);
          return list;
        },
        write(items) {
          drafts[section][id][field] = items.map((x) => x.text).join("\n");
          if (section === "bald") drafts[section][id].officialCards = items.length > 0;
          adminChanged(section);
        },
      };
    });

    DeckEditor.bind('[data-de-admin="fly"]', (el) => {
      const id = el.dataset.id;
      if (!drafts.fly || !drafts.fly[id]) return null;
      return {
        title: "飛行棋・" + (drafts.fly[id].name || id),
        scope: "admin", fixed: 50, maxCount: 50, maxLength: 80, required: true,
        read() {
          syncFly(id);
          return drafts.fly[id].cells.map(adminFlyItem);
        },
        write(items) {
          syncFly(id);
          drafts.fly[id].cells = items.map((x) => {
            if (x.meta && x.meta.cell && (x.original === undefined || x.text === DeckEditor.parse(x.original).join(" "))) return clone(x.meta.cell);
            const parsed = R.parseCellLine(x.text);
            const effect = R.parseCellEffect(x.text);
            return { kind: effect.kind, steps: effect.steps || 1, text: effect.kind === "task" ? x.text : parsed.text, label: "" };
          });
          if (drafts.fly[id].bulkOpen) {
            drafts.fly[id].bulkText = drafts.fly[id].cells.map((c, i) => (i + 1) + ". " + adminFlyItem(c).text).join("\n");
          }
          adminChanged("fly");
        },
      };
    });

    DeckEditor.bind("textarea[data-fly][data-pool]", (el) => {
      const id = el.dataset.fly, key = el.dataset.pool, tier = Number(el.dataset.tier), pkey = el.dataset.pkey;
      const labels = { actions: "動作", parts: "部位", durations: "時數／次數" };
      return {
        title: "飛行棋・" + (drafts.fly[id].name || id) + "・四骰" + (key === "suggestions" ? "建議" : "") + "・" + (R.HOT_TIERS[tier]?.name || "") + "・" + (labels[pkey] || pkey),
        scope: "admin", before: true, maxCount: 40, maxLength: 24, required: true,
        read() { syncFly(id); return drafts.fly[id][key][tier][pkey].slice(); },
        write(items) {
          syncFly(id);
          drafts.fly[id][key][tier][pkey] = items.map((x) => x.text);
          adminChanged("fly");
        },
      };
    });

    DeckEditor.bind("[data-de-specials]", (el) => {
      const id = el.dataset.deSpecials;
      return {
        title: "飛行棋・" + (drafts.fly[id].name || id) + "・特別處罰",
        scope: "admin", maxCount: 12, maxLength: 80,
        read() {
          syncFly(id);
          return drafts.fly[id].specials.map((sp) => ({ text: sp.text, meta: { kind: "special", description: "插在第 " + sp.after + " 格後", cell: clone(sp) } }));
        },
        write(items) {
          syncFly(id);
          drafts.fly[id].specials = items.map((x) => ({ text: x.text, after: x.meta && x.meta.cell ? x.meta.cell.after : 17 }));
          adminChanged("fly");
        },
      };
    });
  }

  function adminBaldFallback(id) {
    const mapping = {
      "fly:couple-simple": "multi-simple", "fly:couple-warm": "multi-warm", "fly:couple-hot": "multi-hot",
      "fly:couple-mix": "multi-mix", "fly:ktv": "special-ktv", "fly:private": "special-private",
      "fly:sub": "special-sub", "fly:sm": "special-sm", "fly:double": "special-double", "fly:trio": "special-trio",
      custom: "multi-custom",
    };
    const fid = mapping[id];
    const d = drafts.fly && drafts.fly[fid];
    if (!d) return [];
    syncFly(fid);
    return d.cells.filter((c) => c.kind === "task").map((c) => c.text).filter(Boolean);
  }

  api("/api/admin/content").then((res) => {
    data = res;
    for (const s of ["fly", "bald", "kings", "truth"]) resetDrafts(s);
    render();
    loadShareAdmin();
  }).catch((err) => {
    main.innerHTML = '<p class="adm-note">' + esc(err.message) + '</p><p><a href="/">回首頁</a></p>';
  });
})();
