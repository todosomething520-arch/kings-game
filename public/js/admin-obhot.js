(() => {
  const main = document.getElementById("adm-main");
  const host = document.createElement("div");
  host.className = "adm-visibility-host obhot-admin-host";
  main.parentElement.insertBefore(host, main.parentElement.querySelector(".adm-visibility-host") || main);
  host.hidden = true;
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const C = window.OBHotCore;
  const games = (window.GameRegistry ? GameRegistry.list() : []).filter((g) => GameRegistry.levelById(g.id, "obhot")?.pinned);
  const NL = String.fromCharCode(10);
  let content = null;
  let vis = { hidden: [], locked: [] };
  let game = games[0]?.id || "kings";
  const drafts = {};
  let message = "";
  let error = false;
  let busy = false;
  let open = true;

  async function api(url, method = "GET", body) {
    const res = await fetch(url, {
      method, credentials: "same-origin",
      headers: body ? { "content-type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.ok) throw new Error(json.error || "操作失敗");
    return json;
  }
  function saved(id) {
    const t = content?.obhot?.[id]?.tiers;
    return C.obhotValidTiers(t) ? t : C.obhotTiers();
  }
  function draft(id) {
    if (!drafts[id]) drafts[id] = saved(id).map((t) => t.join(NL));
    return drafts[id];
  }
  function dirty(id) {
    return Boolean(drafts[id]) && drafts[id].join(NL + NL + "#") !== saved(id).map((t) => t.join(NL)).join(NL + NL + "#");
  }
  function stateOf(key) {
    return vis.hidden.includes(key) ? "hidden" : vis.locked.includes(key) ? "locked" : "public";
  }
  function draw() {
    if (!content) return;
    const details = host.querySelector("details");
    if (details) open = details.open;
    const current = games.find((g) => g.id === game) || games[0];
    const d = draft(game);
    const dis = busy ? " disabled" : "";
    host.hidden = false;
    host.innerHTML = '<details class="adm-section" data-testid="admin-obhot"' + (open ? " open" : "") + '><summary>🔥 OB熱門精選（各遊戲置頂）</summary><div class="adm-section-body">'
      + '<p class="adm-note">每個遊戲第一個選項都是 OB熱門精選，所有遊戲預設共用同一份題庫。可分別設定各遊戲的內容與公開、上鎖或隱藏。</p>'
      + '<div class="obhot-admin-locks">' + games.map((g) => {
        const key = GameRegistry.levelById(g.id, "obhot").visId;
        const st = stateOf(key);
        return '<div class="obhot-admin-lock" data-testid="admin-obhot-lock-' + esc(g.id) + '"><b>' + esc(g.name) + '</b><span>'
          + [["public", "公開"], ["locked", "🔒 上鎖"], ["hidden", "隱藏"]].map(([v, label]) =>
            '<button type="button" class="' + (st === v ? "primary" : "") + '" data-hot-lock="' + esc(key) + '" data-state="' + v + '" aria-pressed="' + (st === v) + '"' + dis + '>' + label + '</button>').join("")
          + '</span></div>';
      }).join("") + '</div>'
      + '<div class="obhot-admin-tabs" role="group" aria-label="選擇要編輯的遊戲">' + games.map((g) =>
        '<button type="button" class="' + (g.id === game ? "primary" : "") + '" data-hot-game="' + esc(g.id) + '" aria-pressed="' + (g.id === game) + '" data-testid="admin-obhot-game-' + esc(g.id) + '">' + esc(g.name) + (dirty(g.id) ? " *" : "") + '</button>').join("") + '</div>'
      + d.map((text, i) => {
        const count = text.split(NL).filter((x) => x.trim()).length;
        return '<div class="obhot-admin-tier' + (i === 0 ? "" : "") + '"><label for="admin-obhot-' + i + '">恥度 Lv' + (i + 1) + '（' + (i === 0 ? "最溫和" : i === 3 ? "最火辣" : "逐漸升級") + '）· ' + count + ' 題</label>'
          + '<textarea id="admin-obhot-' + i + '" data-hot-tier="' + i + '" rows="' + (i === 0 ? 6 : 5) + '" data-testid="admin-obhot-tier-' + (i + 1) + '">' + esc(text) + '</textarea></div>';
      }).join("")
      + '<p class="adm-note">每行一題，每題最多 200 字。儲存後，新開始的遊戲會使用新內容。</p>'
      + '<div class="obhot-admin-actions"><button type="button" class="primary" data-hot-save="one" data-testid="admin-obhot-save"' + dis + '>儲存到' + esc(current?.name || "") + '</button>'
      + '<button type="button" data-hot-save="all" data-testid="admin-obhot-save-all"' + dis + '>套用到所有遊戲</button>'
      + '<button type="button" data-hot-save="restore" data-testid="admin-obhot-restore"' + dis + '>還原預設</button></div>'
      + '<p class="adm-status' + (error ? " is-error" : "") + '" role="status" data-testid="admin-obhot-status">' + esc(message) + '</p>'
      + '</div></details>';
  }

  host.addEventListener("input", (e) => {
    const t = e.target;
    if (t.matches("[data-hot-tier]")) drafts[game][Number(t.dataset.hotTier)] = t.value;
  });
  host.addEventListener("click", async (e) => {
    const g = e.target.closest("[data-hot-game]");
    if (g) { game = g.dataset.hotGame; message = ""; error = false; draw(); return; }
    if (busy) return;
    const lock = e.target.closest("[data-hot-lock]");
    const save = e.target.closest("[data-hot-save]");
    if (!lock && !save) return;
    busy = true; message = "儲存中…"; error = false;
    try {
      if (lock) {
        const key = lock.dataset.hotLock;
        const res = await api("/api/admin/visibility", "PUT", { id: key, state: lock.dataset.state });
        vis = { hidden: res.hidden || [], locked: res.locked || [] };
        document.dispatchEvent(new CustomEvent("obhot-visibility", { detail: vis }));
        message = "已更新開放狀態";
      } else {
        const kind = save.dataset.hotSave;
        if (kind === "restore" && !window.confirm("確定要把這個遊戲的 OB熱門精選還原成預設內容嗎？")) {
          message = "";
          return;
        }
        const tiers = draft(game).map((text) => text.split(NL).map((x) => x.trim()).filter(Boolean));
        const res = await api("/api/admin/obhot", "PUT", { game, all: kind === "all", restore: kind === "restore", tiers });
        content = res.content;
        if (kind === "all") { for (const k of Object.keys(drafts)) delete drafts[k]; }
        else delete drafts[game];
        vis = { hidden: content.hidden || [], locked: content.locked || [] };
        message = kind === "restore" ? "已還原預設內容" : kind === "all" ? "已儲存到所有遊戲" : "已儲存";
      }
    } catch (err) {
      error = true;
      message = err.message || "沒能儲存";
    } finally {
      busy = false;
      draw();
    }
  });

  if (window.DeckEditor) {
    DeckEditor.bind("textarea[data-hot-tier]", (el) => {
      const g = game;
      const i = Number(el.dataset.hotTier);
      const current = games.find((x) => x.id === g);
      return {
        title: (current ? current.name + "・" : "") + "OB熱門精選 恥度 Lv" + (i + 1),
        scope: "admin", before: true, maxCount: 200, maxLength: 200, required: true, locked: busy,
        read() { return draft(g)[i].split(NL).map((x) => x.trim()).filter(Boolean); },
        write(items) {
          draft(g)[i] = items.map((x) => x.text).join(NL);
          message = "已更新編輯內容，記得按儲存才會發布";
          error = false;
          draw();
        },
      };
    });
  }

  document.addEventListener("admin-visibility-changed", (e) => {
    vis = { hidden: e.detail.hidden || [], locked: e.detail.locked || [] };
    if (content) draw();
  });

  Promise.all([api("/api/admin/content"), api("/api/admin/visibility")]).then(([a, b]) => {
    content = a.content;
    vis = { hidden: b.hidden || [], locked: b.locked || [] };
    draw();
  }).catch(() => { host.hidden = true; });
})();
