// Shared bulk editor for 國王遊戲 and 真心話大冒險, used in game and in /admin.
(function (root) {
  "use strict";

  function parse(text, limits) {
    const items = String(text ?? "").split(/\r?\n/)
      .map((line) => line.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim())
      .filter(Boolean);
    const seen = new Set();
    const duplicates = new Set();
    for (const item of items) {
      if (seen.has(item)) duplicates.add(item);
      else seen.add(item);
    }
    const errors = [];
    if (limits) {
      if (items.length > limits.maxCount) errors.push("最多 " + limits.maxCount + " 條，目前有 " + items.length + " 條。");
      const long = items.findIndex((item) => [...item].length > limits.maxLength);
      if (long >= 0) errors.push("第 " + (long + 1) + " 條超過 " + limits.maxLength + " 個字。");
      if (items.some((item) => /[<>]/.test(item))) errors.push("題目不能包含 < 或 >。");
    }
    return { items, duplicates: [...duplicates], errors };
  }

  const api = { parse };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (!root || !root.document) return;
  const document = root.document;
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let active = null;

  function close() {
    if (!active || active.saving) return;
    const { dialog, previous } = active;
    active = null;
    if (dialog.open && dialog.close) dialog.close();
    dialog.remove();
    if (previous && previous.isConnected) previous.focus({ preventScroll: true });
  }

  function fieldsFor(game) {
    return game === "kings"
      ? [{ key: "cards", label: "懲罰內容" }]
      : [{ key: "truths", label: "真心話" }, { key: "dares", label: "大冒險" }];
  }

  function open(options) {
    if (active) {
      if (active.saving) return;
      close();
    }
    const dialog = document.createElement("dialog");
    dialog.className = "bulk-dialog";
    dialog.setAttribute("data-testid", options.official ? "admin-bulk-dialog" : "bulk-dialog");
    dialog.setAttribute("aria-labelledby", "bulk-dialog-title");
    const state = { dialog, options, saving: false, previous: document.activeElement };
    active = state;
    const fields = options.fields;
    dialog.innerHTML = '<div class="bulk-head"><h2 id="bulk-dialog-title">' + esc(options.title) + '</h2>'
      + '<button type="button" class="bulk-close" data-bulk="cancel" aria-label="關閉">✕</button></div>'
      + '<p class="bulk-note">' + (options.official ? "官方題庫：儲存後套用到所有玩家。" : "自訂題庫：儲存在這台裝置。") + " 一行一題，儲存時會移除前後空白與空行。"
      + (options.game === "kings" ? " 可用 {a}號、{b}號。" : "") + "</p>"
      + (options.notice ? '<p class="bulk-warning">' + esc(options.notice) + "</p>" : "")
      + fields.map((f, i) => '<div class="bulk-field" data-field="' + esc(f.key) + '">'
        + '<div class="bulk-toolbar"><label for="bulk-text-' + i + '">' + esc(f.label) + '</label>'
        + '<button type="button" data-bulk="copy" data-index="' + i + '" data-testid="bulk-copy' + (i ? "-" + i : "") + '">全部複製</button>'
        + '<button type="button" data-bulk="clear" data-index="' + i + '" data-testid="bulk-clear' + (i ? "-" + i : "") + '">清空</button></div>'
        + '<textarea id="bulk-text-' + i + '" rows="' + (fields.length > 1 ? 6 : 12) + '" data-index="' + i + '" data-testid="bulk-text' + (i ? "-" + i : "") + '" spellcheck="false">' + esc((f.items || []).join("\n")) + "</textarea>"
        + '<div class="bulk-status"><span data-bulk-count="' + i + '" data-testid="bulk-count' + (i ? "-" + i : "") + '"></span>'
        + '<span class="bulk-limit">最多 ' + f.maxCount + " 條・每條 " + f.maxLength + " 字</span></div>"
        + '<div class="bulk-warning" data-bulk-warning="' + i + '" hidden></div>'
        + '<p class="bulk-error" data-bulk-field-error="' + i + '" hidden></p></div>').join("")
      + '<p class="bulk-message" data-bulk-message role="status" aria-live="polite"></p>'
      + '<div class="bulk-confirm" data-bulk-confirm hidden><p data-bulk-confirm-text></p>'
      + '<div class="bulk-actions"><button type="button" data-bulk="back">返回修改</button>'
      + '<button type="button" class="bulk-primary" data-bulk="confirm" data-testid="bulk-confirm">確定覆蓋</button></div></div>'
      + '<div class="bulk-actions" data-bulk-actions><button type="button" data-bulk="cancel">取消</button>'
      + '<button type="button" class="bulk-primary" data-bulk="save" data-testid="bulk-save">儲存</button></div>';

    const area = (i) => dialog.querySelector('textarea[data-index="' + i + '"]');
    const message = dialog.querySelector("[data-bulk-message]");
    const confirmBox = dialog.querySelector("[data-bulk-confirm]");
    const actions = dialog.querySelector("[data-bulk-actions]");

    function validate() {
      const result = fields.map((f, i) => parse(area(i).value, f));
      if (options.official) {
        result.forEach((r, i) => { if (!r.items.length) r.errors.push(fields[i].label + "不能是空的。"); });
      } else if (!result.some((r) => r.items.length)) {
        result[0].errors.push("請至少輸入一條題目。");
      } else if (options.game === "kings" && !result[0].items.length) {
        result[0].errors.push("請至少輸入一條題目。");
      }
      return result;
    }

    function update() {
      const result = validate();
      result.forEach((r, i) => {
        dialog.querySelector('[data-bulk-count="' + i + '"]').textContent = "共 " + r.items.length + " 條";
        const w = dialog.querySelector('[data-bulk-warning="' + i + '"]');
        w.hidden = !r.duplicates.length;
        if (r.duplicates.length) {
          const extra = r.items.length - new Set(r.items).size;
          w.innerHTML = "注意：有 " + extra + " 條重複題目：" + esc(r.duplicates.slice(0, 3).join("、"))
            + (r.duplicates.length > 3 ? " 等" : "")
            + ' <button type="button" class="bulk-dedupe" data-bulk="dedupe" data-index="' + i + '">移除重複</button>';
        } else w.textContent = "";
        const e = dialog.querySelector('[data-bulk-field-error="' + i + '"]');
        // Empty content is reported when the user tries to save.
        const visible = r.errors.filter((x) => !x.includes("不能是空的") && !x.includes("請至少輸入"));
        e.hidden = !visible.length;
        e.textContent = visible.join(" ");
      });
      return result;
    }

    function showEdit() {
      confirmBox.hidden = true;
      actions.hidden = false;
    }

    dialog.addEventListener("input", () => {
      if (state.saving) return;
      message.textContent = "";
      showEdit();
      update();
    });

    dialog.addEventListener("cancel", (e) => {
      e.preventDefault();
      close();
    });

    dialog.addEventListener("click", async (e) => {
      const btn = e.target.closest("[data-bulk]");
      if (!btn || state.saving) return;
      e.preventDefault();
      e.stopPropagation();
      const act = btn.dataset.bulk;
      const i = Number(btn.dataset.index || 0);
      if (act === "cancel") { close(); return; }
      if (act === "back") { showEdit(); return; }
      if (act === "clear") {
        area(i).value = "";
        showEdit(); update();
        message.textContent = "已清空輸入框，尚未儲存。";
        area(i).focus();
        return;
      }
      if (act === "dedupe") {
        area(i).value = [...new Set(parse(area(i).value).items)].join("\n");
        showEdit(); update();
        return;
      }
      if (act === "copy") {
        const value = area(i).value;
        let copied = false;
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(value);
            copied = true;
          }
        } catch { /* use fallback */ }
        if (!copied) {
          const ta = area(i);
          ta.focus(); ta.select();
          try { copied = document.execCommand("copy"); } catch { copied = false; }
        }
        message.textContent = copied ? "已複製全部 " + parse(value).items.length + " 條。" : "無法自動複製，請手動複製已選取的內容。";
        return;
      }
      if (act === "save") {
        const result = update();
        const errors = result.flatMap((r, idx) => r.errors.map((err) => (fields.length > 1 ? fields[idx].label + "：" : "") + err));
        if (errors.length) {
          message.textContent = errors.join(" ");
          message.classList.add("is-error");
          return;
        }
        message.textContent = "";
        message.classList.remove("is-error");
        const count = result.reduce((n, r) => n + r.items.length, 0);
        const before = fields.reduce((n, f) => n + (f.items || []).length, 0);
        const hasDup = result.some((r) => r.duplicates.length);
        dialog.querySelector("[data-bulk-confirm-text]").textContent =
          "確定要用這 " + count + " 條題目覆蓋「" + options.name + "」目前的 " + before + " 條嗎？"
          + (options.official ? " 所有玩家都會套用新題庫。" : "")
          + (hasDup ? " 內容含有重複題目，重複題目也會一併儲存。" : "");
        state.pending = Object.fromEntries(fields.map((f, idx) => [f.key, result[idx].items]));
        confirmBox.hidden = false;
        actions.hidden = true;
        confirmBox.scrollIntoView({ block: "nearest" });
        return;
      }
      if (act === "confirm" && !confirmBox.hidden) {
        state.saving = true;
        dialog.querySelectorAll("button, textarea").forEach((el) => { el.disabled = true; });
        message.classList.remove("is-error");
        message.textContent = "儲存中…";
        try {
          await options.onSave(state.pending);
          state.saving = false;
          close();
          const count = Object.values(state.pending).reduce((n, list) => n + list.length, 0);
          const text = "已儲存 " + count + " 條" + (options.official ? "，所有玩家重新整理後生效。" : "。");
          if (options.onSaved) options.onSaved(text);
          else if (root.KG && KG.toast) KG.toast(text);
        } catch (err) {
          state.saving = false;
          dialog.querySelectorAll("button, textarea").forEach((el) => { el.disabled = false; });
          message.textContent = err.message || "沒能儲存，請再試一次。";
          message.classList.add("is-error");
          showEdit();
        }
      }
    });

    document.body.appendChild(dialog);
    update();
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
  }

  async function request(url, options) {
    const res = await fetch(url, { credentials: "same-origin", cache: "no-store", ...options });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || "操作失敗");
    return body;
  }

  let opening = false;
  async function openOfficial(game, id, callbacks = {}) {
    if (opening) return;
    opening = true;
    try {
      const data = await request("/api/admin/content");
      if (!["kings", "truth"].includes(game) || !data.defaults?.[game]?.[id]) throw new Error("找不到這個官方等級");
      const def = data.defaults[game][id];
      const off = (data.content?.[game] || {})[id] || {};
      const name = off.name || def.name;
      const fields = fieldsFor(game).map((f) => ({
        ...f,
        items: (Array.isArray(off[f.key]) && off[f.key].length ? off[f.key] : def[f.key]).slice(),
        maxCount: 120,
        maxLength: game === "kings" ? 80 : 120,
      }));
      const previous = Object.fromEntries(fields.map((f) => [f.key, f.items.slice()]));
      open({
        official: true, game, name,
        title: "官方批量編輯・Lv" + id.slice(2) + " " + name,
        fields,
        notice: callbacks.notice ? callbacks.notice(fields) : "",
        async onSave(lists) {
          const res = await request("/api/admin/content/bulk", {
            method: "PUT",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ section: game, id, lists, previous }),
          });
          if (game === "kings" && root.Deck && root.Deck.invalidate) root.Deck.invalidate(id);
          if (root.OfficialContent) {
            root.OfficialContent.apply(res.content);
            try { sessionStorage.setItem("ob-official-content", JSON.stringify(res.content)); } catch { /* ignore */ }
          }
          if (callbacks.onSave) callbacks.onSave(res, lists);
        },
        onSaved: callbacks.onSaved,
      });
    } catch (err) {
      if (callbacks.onError) callbacks.onError(err.message || "無法讀取官方題庫");
      else if (root.KG && KG.toast) KG.toast(err.message || "無法讀取官方題庫");
      else alert(err.message || "無法讀取官方題庫");
    } finally {
      opening = false;
    }
  }

  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-bulk-open]");
    if (!btn) return;
    e.preventDefault();
    const game = btn.dataset.game === "truth" ? "truth" : "kings";
    const id = btn.dataset.id;
    if (btn.dataset.bulkOpen === "official") {
      openOfficial(game, id);
      return;
    }
    if (root.MyDeck) { root.MyDeck.open(game, id); return; }
    if (root.DeckVersions && root.DeckVersions.openBulk) root.DeckVersions.openBulk(game, id);
  });

  Object.assign(api, { open, openOfficial, fieldsFor });
  root.BulkEditor = api;
})(typeof window !== "undefined" ? window : null);
