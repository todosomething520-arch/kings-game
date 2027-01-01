// Shared per-item editor, ordering controls and append dialog for official and personal decks.
(function (root) {
  "use strict";
  const NL = String.fromCharCode(10);
  const clean = (v) => String(v ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim();
  function parse(text) {
    const raw = String(text ?? "").split(/\r?\n/);
    const items = raw.map(clean).filter(Boolean);
    return items;
  }
  function blankCount(text) {
    if (!String(text ?? "").length) return 0;
    return String(text).split(/\r?\n/).filter((x) => !clean(x)).length;
  }
  function analyze(existing, text, skip) {
    const items = parse(text);
    const seen = new Set(existing.map(clean));
    const duplicates = [];
    const added = [];
    for (const item of items) {
      const dup = seen.has(item);
      if (dup) duplicates.push(item);
      seen.add(item);
      if (!dup || !skip) added.push(item);
    }
    return { items, duplicates, added, blank: blankCount(text) };
  }
  function move(list, from, to) {
    if (from < 0 || to < 0 || from >= list.length || to >= list.length || from === to) return false;
    const [item] = list.splice(from, 1);
    list.splice(to, 0, item);
    return true;
  }
  const api = { parse, analyze, move };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (!root || !root.document) return;
  const doc = root.document;
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const bindings = [];

  function normalizeItems(items) {
    return items.map((x) => typeof x === "string" ? { text: x } : { ...x });
  }
  function errorsFor(items, a) {
    const errors = [];
    const total = items.length;
    if (a.fixed) {
      if (total !== a.fixed) errors.push("飛行棋需要剛好 " + a.fixed + " 格，目前有 " + total + " 格。");
    } else if (total > a.maxCount) errors.push("最多 " + a.maxCount + " 條，目前有 " + total + " 條。");
    if (items.some((x) => !clean(x.text))) errors.push("有空白題目，請輸入內容或刪除該題。");
    const long = items.findIndex((x) => [...clean(x.text)].length > a.maxLength && clean(x.text) !== clean(x.original ?? x.text));
    const anyLong = items.findIndex((x) => [...clean(x.text)].length > a.maxLength);
    const idx = a.fixed ? long : anyLong;
    if (idx >= 0) errors.push("第 " + (idx + 1) + " 條超過 " + a.maxLength + " 個字。");
    if (items.some((x) => /[<>]/.test(x.text))) errors.push("題目不能包含 < 或 >。");
    if (!total && a.required) errors.push("請至少保留一條題目。");
    return errors;
  }

  function makeDialog(kind, title, adapter) {
    const d = doc.createElement("dialog");
    d.className = "de-dialog";
    d.dataset.testid = "de-" + kind + "-dialog";
    d.dataset.scope = adapter.scope || "";
    d.setAttribute("aria-label", title);
    doc.body.appendChild(d);
    return d;
  }
  function closeDialog(d, previous) {
    if (d.open && d.close) d.close();
    d.remove();
    if (previous && previous.isConnected) previous.focus({ preventScroll: true });
  }

  function openItems(a, startMode = "items") {
    const previous = doc.activeElement;
    let items = normalizeItems(a.read()).map((x) => ({ ...x, original: x.text }));
    const d = makeDialog("items", a.title, a);
    const unit = a.fixed ? "第 % 格" : "%";
    let mode = startMode;
    let msg = "";
    let drag = null;

    d.innerHTML = '<div class="de-head"><div><small>' + (a.scope === "admin" ? "官方題庫" : "我的專屬題庫") + '</small><h2>' + esc(a.title) + '</h2></div>'
      + '<button type="button" data-de="cancel" aria-label="關閉">✕</button></div>'
      + '<div class="de-toolbar"><button type="button" data-de="mode-items" data-testid="de-mode-items">逐條編輯與排序</button>'
      + '<button type="button" class="de-accent" data-de="bulk-add" data-testid="de-dialog-bulk-add">批量新增</button>'
      + '<button type="button" data-de="mode-bulk" data-testid="de-mode-bulk">批量編輯</button></div>'
      + '<div class="de-body" data-de-body></div>'
      + '<p class="de-message" data-de-message role="status" aria-live="polite"></p>'
      + '<div class="de-foot"><button type="button" data-de="cancel">取消</button><button type="button" class="de-primary" data-de="apply" data-testid="de-apply">' + esc(a.applyLabel || "完成") + '</button></div>';
    const body = d.querySelector("[data-de-body]");
    const message = d.querySelector("[data-de-message]");

    function show(text, error = false) {
      msg = text || "";
      message.textContent = msg;
      message.classList.toggle("is-error", Boolean(error));
    }
    function syncBulk() {
      const area = body.querySelector("[data-de-bulk]");
      if (!area) return;
      const next = parse(area.value);
      // Preserve fly-cell metadata by position for unchanged lines, otherwise match unchanged text.
      const pool = items.map((x) => ({ ...x }));
      items = next.map((text, i) => {
        let at = pool.findIndex((x, j) => j === i && clean(x.text) === text);
        if (at < 0) at = pool.findIndex((x) => clean(x.text) === text);
        if (at >= 0) { const [found] = pool.splice(at, 1); return found; }
        return { text };
      });
    }
    function row(x, i) {
      const n = String(i + 1);
      const label = unit.replace("%", n);
      const effect = x.meta && x.meta.kind && x.meta.kind !== "task" && clean(x.text) === clean(x.original) ? x.meta.description : "";
      return '<div class="de-row" data-de-row="' + i + '" data-testid="de-row-' + i + '">'
        + '<div class="de-row-top"><span class="de-num">' + label + '</span>'
        + '<span class="de-effect">' + esc(effect || "") + '</span>'
        + '<span class="de-drag" data-de-drag="' + i + '" aria-hidden="true" title="拖曳排序">⠿</span>'
        + '<button type="button" data-de="up" data-i="' + i + '" data-testid="de-up-' + i + '" aria-label="上移第 ' + n + ' 條"' + (i === 0 ? " disabled" : "") + '>↑</button>'
        + '<button type="button" data-de="down" data-i="' + i + '" data-testid="de-down-' + i + '" aria-label="下移第 ' + n + ' 條"' + (i === items.length - 1 ? " disabled" : "") + '>↓</button>'
        + '<button type="button" class="de-delete" data-de="delete" data-i="' + i + '" data-testid="de-delete-' + i + '" aria-label="刪除第 ' + n + ' 條">刪除</button></div>'
        + '<textarea rows="2" data-de-item="' + i + '" data-testid="de-item-' + i + '" aria-label="第 ' + n + ' 條內容">' + esc(x.text) + '</textarea></div>';
    }
    function render() {
      const top = body.scrollTop;
      d.querySelector('[data-de="mode-items"]').setAttribute("aria-pressed", String(mode === "items"));
      d.querySelector('[data-de="mode-bulk"]').setAttribute("aria-pressed", String(mode === "bulk"));
      const note = (a.fixed ? "飛行棋：順序就是格子順序，固定 50 格。" : "調整順序後，完成編輯並儲存即可生效。")
        + (a.fixed ? " 可輸入「前進2格」「後退3格」「重搖一次」。" : "");
      if (mode === "bulk") {
        body.innerHTML = '<p class="de-note">批量編輯會以輸入的內容取代整個清單。一行一條，行的順序就是題目順序。' + esc(note) + '</p>'
          + '<label class="de-label">全部內容（' + items.length + ' 條）<textarea class="de-big" rows="14" data-de-bulk data-testid="de-bulk-edit">' + esc(items.map((x) => x.text).join(NL)) + '</textarea></label>';
      } else {
        body.innerHTML = '<p class="de-note">' + esc(note) + ' 共 <span data-de-total>' + items.length + '</span> 條。</p>'
          + '<div class="de-list">' + (items.length ? items.map(row).join("") : '<p class="de-note">目前沒有內容。</p>') + '</div>'
          + '<div class="de-single"><label class="de-label">新增單條<textarea rows="2" data-de-single data-testid="de-single" placeholder="輸入一條新題目"></textarea></label>'
          + '<button type="button" data-de="add" data-testid="de-add">＋新增一條</button></div>';
      }
      body.scrollTop = top;
    }
    function singleValue() {
      const el = body.querySelector("[data-de-single]");
      return el ? clean(el.value) : "";
    }
    function addSingle() {
      const value = singleValue();
      if (!value) { show("請輸入要新增的題目。", true); return false; }
      if (/[<>]/.test(value)) { show("題目不能包含 < 或 >。", true); return false; }
      if ([...value].length > a.maxLength) { show("每條最多 " + a.maxLength + " 個字。", true); return false; }
      if (!a.fixed && items.length >= a.maxCount) { show("最多 " + a.maxCount + " 條。", true); return false; }
      if (a.fixed && items.length >= a.fixed) { show("棋盤已有 50 格，請先刪除不需要的格子，或直接修改現有格子。", true); return false; }
      items.push({ text: value, isNew: true });
      render();
      body.scrollTop = body.scrollHeight;
      show("已新增 1 條。");
      return true;
    }

    d.addEventListener("input", (e) => {
      e.stopPropagation();
      if (e.target.matches("[data-de-item]")) {
        const i = Number(e.target.dataset.deItem);
        items[i].text = e.target.value;
        const eff = body.querySelector('[data-de-row="' + i + '"] .de-effect');
        if (eff && items[i].meta) eff.textContent = clean(e.target.value) === clean(items[i].original) ? (items[i].meta.kind !== "task" ? items[i].meta.description || "" : "") : "";
      }
    });
    d.addEventListener("change", (e) => e.stopPropagation());
    d.addEventListener("click", (e) => {
      e.stopPropagation();
      const b = e.target.closest("[data-de]");
      if (!b || b.disabled) return;
      e.preventDefault();
      const act = b.dataset.de;
      const i = Number(b.dataset.i);
      if (act === "cancel") { closeDialog(d, previous); return; }
      if (act === "mode-items" || act === "mode-bulk") {
        const next = act === "mode-bulk" ? "bulk" : "items";
        if (next === mode) return;
        if (singleValue() && !addSingle()) return;
        if (mode === "bulk") syncBulk();
        mode = next; render(); show(""); return;
      }
      if (act === "up" || act === "down") {
        const to = i + (act === "up" ? -1 : 1);
        const pending = body.querySelector("[data-de-single]")?.value || "";
        if (move(items, i, to)) {
          render();
          const s = body.querySelector("[data-de-single]"); if (s) s.value = pending;
          const r = body.querySelector('[data-de-row="' + to + '"]');
          if (r) {
            r.scrollIntoView({ block: "nearest" });
            const focus = r.querySelector('[data-de="' + act + '"]:not(:disabled)') || r.querySelector('[data-de="up"]:not(:disabled), [data-de="down"]:not(:disabled)');
            if (focus) focus.focus({ preventScroll: true });
          }
        }
        return;
      }
      if (act === "delete") {
        const pending = body.querySelector("[data-de-single]")?.value || "";
        items.splice(i, 1); render();
        const s = body.querySelector("[data-de-single]"); if (s) s.value = pending;
        show("已刪除。"); return;
      }
      if (act === "add") { addSingle(); return; }
      if (act === "bulk-add") {
        if (singleValue() && !addSingle()) return;
        if (mode === "bulk") syncBulk();
        openBulkAdd(a, {
          read: () => items,
          write: (next) => { items = next; render(); },
        });
        return;
      }
      if (act === "apply") {
        if (singleValue() && !addSingle()) return;
        if (mode === "bulk") syncBulk();
        const errors = errorsFor(items, a);
        if (errors.length) { show(errors.join(" "), true); return; }
        try {
          a.write(items.map((x) => ({ ...x, text: clean(x.text) })));
          closeDialog(d, previous);
        } catch (err) { show(err.message || "無法套用", true); }
      }
    });

    // Pointer dragging works with both touch and mouse.
    let scrollTimer = 0;
    function dragTarget() {
      if (!drag) return null;
      const el = doc.elementFromPoint(drag.x, drag.y);
      const r = el && el.closest("[data-de-row]");
      const target = r && d.contains(r) ? r : null;
      d.querySelectorAll(".de-row.is-target").forEach((x) => { if (x !== target) x.classList.remove("is-target"); });
      if (target) target.classList.add("is-target");
      return target;
    }
    function endDrag(commit) {
      if (!drag) return;
      const target = commit ? dragTarget() : null;
      const from = drag.from;
      drag = null;
      clearInterval(scrollTimer);
      if (target && move(items, from, Number(target.dataset.deRow))) {
        const pending = body.querySelector("[data-de-single]")?.value || "";
        render();
        const s = body.querySelector("[data-de-single]"); if (s) s.value = pending;
      } else {
        d.querySelectorAll(".is-dragging,.is-target").forEach((x) => x.classList.remove("is-dragging", "is-target"));
      }
    }
    d.addEventListener("pointerdown", (e) => {
      const h = e.target.closest("[data-de-drag]");
      if (!h) return;
      e.preventDefault();
      drag = { from: Number(h.dataset.deDrag), x: e.clientX, y: e.clientY };
      const r = h.closest("[data-de-row]"); if (r) r.classList.add("is-dragging");
      try { d.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      scrollTimer = setInterval(() => {
        if (!drag) return;
        const rect = body.getBoundingClientRect();
        if (drag.y < rect.top + 45) body.scrollTop -= 14;
        else if (drag.y > rect.bottom - 45) body.scrollTop += 14;
        dragTarget();
      }, 50);
    });
    d.addEventListener("pointermove", (e) => {
      if (!drag) return;
      drag.x = e.clientX; drag.y = e.clientY; dragTarget();
    });
    d.addEventListener("pointerup", () => endDrag(true));
    d.addEventListener("pointercancel", () => endDrag(false));
    d.addEventListener("cancel", (e) => { e.preventDefault(); endDrag(false); closeDialog(d, previous); });
    render();
    d.showModal();
  }

  function openBulkAdd(a, nested) {
    const previous = doc.activeElement;
    const current = normalizeItems(nested ? nested.read() : a.read());
    const d = makeDialog("add", "批量新增", a);
    d.innerHTML = '<div class="de-head"><div><small>' + (a.scope === "admin" ? "官方題庫" : "我的專屬題庫") + '</small><h2>批量新增・' + esc(a.title) + '</h2></div>'
      + '<button type="button" data-add="cancel" aria-label="關閉">✕</button></div>'
      + '<div class="de-body"><p class="de-note">一行一條，貼上後會加到目前等級的最後。自動移除前後空白並忽略空行，原有題目會保留。</p>'
      + '<label class="de-label">要新增的題目<textarea class="de-big" rows="8" data-add-text data-testid="de-add-text" placeholder="第一條新題目&#10;第二條新題目&#10;第三條新題目"></textarea></label>'
      + '<p class="de-count" data-add-count data-testid="de-add-count" role="status"></p>'
      + '<div class="de-warning" data-add-warning data-testid="de-add-warning" hidden></div>'
      + '<label class="de-check"><input type="checkbox" data-add-skip data-testid="de-add-skip" checked> 略過重複題目（包含與現有題目或本次輸入重複）</label>'
      + '<label class="de-check" data-add-overflow hidden><input type="checkbox" data-add-replace data-testid="de-add-replace"> <span data-add-overflow-text></span></label>'
      + '</div><p class="de-message" data-add-message role="status" aria-live="polite"></p>'
      + '<div class="de-foot"><button type="button" data-add="cancel">取消</button><button type="button" class="de-primary" data-add="confirm" data-testid="de-add-confirm">新增到最後</button></div>';
    const area = d.querySelector("[data-add-text]");
    const skip = d.querySelector("[data-add-skip]");
    const replace = d.querySelector("[data-add-replace]");
    const message = d.querySelector("[data-add-message]");

    function update() {
      const r = analyze(current.map((x) => x.text), area.value, skip.checked);
      const total = current.length + r.added.length;
      const limit = a.fixed || a.maxCount;
      const overflow = Math.max(0, total - limit);
      d.querySelector("[data-add-count]").textContent = "讀取 " + r.items.length + " 條・將新增 " + r.added.length + " 條"
        + (r.blank ? "・忽略 " + r.blank + " 個空行" : "")
        + "・目前 " + current.length + " 條，新增後 " + (a.fixed && overflow && replace.checked ? a.fixed : total) + " 條（" + (a.fixed ? "固定 " : "最多 ") + limit + " 條）";
      const w = d.querySelector("[data-add-warning]");
      w.hidden = !r.duplicates.length;
      w.textContent = r.duplicates.length ? "注意：有 " + r.duplicates.length + " 條重複題目：" + [...new Set(r.duplicates)].slice(0, 3).join("、") + (new Set(r.duplicates).size > 3 ? " 等" : "") + (skip.checked ? "。這些重複題目會被略過。" : "。重複題目仍會加入。") : "";
      const errors = [];
      if (r.added.some((x) => [...x].length > a.maxLength)) errors.push("有題目超過 " + a.maxLength + " 個字。");
      if (r.added.some((x) => /[<>]/.test(x))) errors.push("題目不能包含 < 或 >。");
      const box = d.querySelector("[data-add-overflow]");
      box.hidden = !(a.fixed && overflow);
      if (a.fixed && overflow) {
        const removed = current.slice(Math.max(0, current.length - overflow)).concat(r.added.slice(0, 0).map((text) => ({ text })));
        d.querySelector("[data-add-overflow-text]").textContent = "飛行棋固定 50 格。勾選此項會移除目前最後 " + Math.min(overflow, current.length) + " 格，讓新題目接在後面"
          + (removed.length ? "（第 " + (Math.max(0, current.length - overflow) + 1) + "–" + current.length + " 格）" : "") + "。";
      }
      if (overflow) {
        if (!a.fixed) errors.push("超過上限：最多 " + limit + " 條，新增後會有 " + total + " 條。");
        else if (r.added.length > a.fixed) errors.push("一次最多新增 50 格。");
        else if (!replace.checked) errors.push("飛行棋固定 50 格，超出 " + overflow + " 格。請先刪除不需要的格子，或勾選上方選項移除最後幾格。");
      }
      message.textContent = errors.join(" ");
      message.classList.toggle("is-error", Boolean(errors.length));
      d.querySelector('[data-add="confirm"]').disabled = !r.added.length || Boolean(errors.length);
      return { r, overflow };
    }
    d.addEventListener("input", (e) => { e.stopPropagation(); update(); });
    d.addEventListener("change", (e) => { e.stopPropagation(); update(); });
    d.addEventListener("click", (e) => {
      e.stopPropagation();
      const b = e.target.closest("[data-add]");
      if (!b) return;
      e.preventDefault();
      if (b.dataset.add === "cancel") { closeDialog(d, previous); return; }
      if (b.dataset.add === "confirm") {
        const { r, overflow } = update();
        if (b.disabled || !r.added.length) return;
        const kept = a.fixed && overflow ? current.slice(0, Math.max(0, current.length - overflow)) : current.slice();
        const next = kept.concat(r.added.map((text) => ({ text, isNew: true })));
        try {
          if (nested) nested.write(next);
          else a.write(next);
          closeDialog(d, previous);
          if (!nested && !a.silent) {
            const text = "已新增 " + r.added.length + " 條，尚未儲存。請按儲存使其生效。";
            if (root.KG && KG.toast) KG.toast(text);
            else notify(text);
          }
        } catch (err) { message.textContent = err.message || "無法新增"; message.classList.add("is-error"); }
      }
    });
    d.addEventListener("cancel", (e) => { e.preventDefault(); closeDialog(d, previous); });
    update();
    d.showModal();
    area.focus();
  }

  function notify(text) {
    doc.querySelectorAll(".de-toast").forEach((x) => x.remove());
    const t = doc.createElement("div");
    t.className = "de-toast";
    t.setAttribute("role", "status");
    t.textContent = text;
    doc.body.appendChild(t);
    setTimeout(() => t.remove(), 3500);
  }

  function textareaAdapter(get, o = {}) {
    return {
      ...o,
      read() {
        const t = get();
        const value = o.readText ? o.readText() : t.value;
        if (o.fallback && !parse(value).length) return parse(o.fallback().join(NL));
        return parse(value);
      },
      write(items) {
        const text = items.map((x) => x.text).join(NL);
        if (o.writeText) { o.writeText(text); return; }
        const t = get();
        t.value = text;
        t.dispatchEvent(new Event("input", { bubbles: true }));
      },
    };
  }

  function attach(el, adapter) {
    if (el.dataset.deAttached) return;
    el.dataset.deAttached = "1";
    const bar = doc.createElement("div");
    bar.className = "de-toolbar de-inline";
    bar.dataset.testid = "de-toolbar";
    bar.innerHTML = '<button type="button" data-de-open="items" data-testid="de-open-items">逐條編輯與排序</button>'
      + '<button type="button" class="de-accent" data-de-open="add" data-testid="de-open-add">批量新增</button>'
      + (adapter.hideBulk ? "" : '<button type="button" data-de-open="bulk" data-testid="de-open-bulk">批量編輯</button>');
    if (adapter.locked) bar.querySelectorAll("button").forEach((b) => { b.disabled = true; });
    bar.addEventListener("click", (e) => {
      const b = e.target.closest("[data-de-open]");
      if (!b || b.disabled) return;
      e.preventDefault(); e.stopPropagation();
      const fresh = typeof adapter.resolve === "function" ? adapter.resolve() : adapter;
      if (!fresh || fresh.locked) return;
      try {
        if (b.dataset.deOpen === "add") openBulkAdd(fresh);
        else if (b.dataset.deOpen === "bulk" && fresh.openBulk) fresh.openBulk();
        else openItems(fresh, b.dataset.deOpen === "bulk" ? "bulk" : "items");
      } catch (err) { notify(err.message || "無法開啟編輯器"); }
    });
    const host = el.closest("label") || el;
    if (adapter.before) host.insertAdjacentElement("beforebegin", bar);
    else host.insertAdjacentElement("afterend", bar);
    return bar;
  }

  let scheduled = false;
  function scan() {
    scheduled = false;
    for (const b of bindings) {
      doc.querySelectorAll(b.selector).forEach((el) => {
        if (el.dataset.deAttached) return;
        const a = b.make(el);
        if (a) attach(el, { ...a, resolve: () => b.make(el) });
      });
    }
  }
  function bind(selector, make) {
    bindings.push({ selector, make });
    schedule();
  }
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    Promise.resolve().then(scan);
  }
  function start() {
    new MutationObserver(schedule).observe(doc.body, { childList: true, subtree: true });
    schedule();
  }
  if (doc.body) start(); else doc.addEventListener("DOMContentLoaded", start);

  Object.assign(api, { bind, openItems, openBulkAdd, textareaAdapter, scan });
  root.DeckEditor = api;
})(typeof window !== "undefined" ? window : null);
