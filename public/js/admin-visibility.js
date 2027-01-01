(() => {
  const main = document.getElementById("adm-main");
  const host = document.createElement("div");
  host.className = "adm-visibility-host";
  main.parentElement.insertBefore(host, main);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let data = null;
  let busy = false;
  let status = "";
  let error = false;
  const opened = new Set();

  // Entitlements (user_unlocks) panel state
  let unlockData = { users: [], unlocks: [] };
  let unlockQuery = "";
  let unlockSelectedUser = "";
  let unlockSelectedGame = "";
  let unlockSelectedLevel = "";
  let unlockNote = "";
  let unlockBusy = false;
  let unlockStatus = "";
  let unlockError = false;

  async function api(method = "GET", body) {
    const res = await fetch("/api/admin/visibility", {
      method, credentials: "same-origin",
      headers: body ? { "content-type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.ok) throw new Error(json.error || "操作失敗");
    return json;
  }

  async function unlockApi(method = "GET", body, q = "") {
    const url = method === "GET" && q ? "/api/admin/unlocks?q=" + encodeURIComponent(q) : "/api/admin/unlocks";
    const res = await fetch(url, {
      method, credentials: "same-origin",
      headers: body ? { "content-type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.ok) throw new Error(json.error || "操作失敗");
    return json;
  }

  function registryGames() {
    const list = window.GameRegistry ? window.GameRegistry.list() : [];
    return list.filter((g) => Array.isArray(g.levels) && g.levels.some((l) => l.official && l.visId));
  }

  function officialLevelsFor(gameId) {
    const g = registryGames().find((x) => x.id === gameId);
    return g ? g.levels.filter((l) => l.official && l.visId) : [];
  }

  function stateOf(id) {
    if (data.hidden && data.hidden.includes(id)) return "hidden";
    if (data.locked && data.locked.includes(id)) return "locked";
    return "public";
  }

  function row(item) {
    const st = stateOf(item.id);
    const disabled = busy || !data.available || !data.storeReady;
    const badge = st === "hidden"
      ? '<span class="adm-badge">隱藏中</span>'
      : st === "locked"
        ? '<span class="adm-badge is-locked">🔒 上鎖</span>'
        : "";
    if (!item.lockable) {
      const hidden = st === "hidden";
      return '<div class="vis-row"><span>' + esc(item.name) + badge + '</span>'
        + '<button type="button" role="switch" aria-checked="' + (!hidden) + '" aria-label="' + esc(item.name) + ' 公開"'
        + ' class="vis-switch' + (hidden ? " is-hidden" : "") + '" data-vis="' + esc(item.id) + '" data-testid="vis-' + esc(item.id) + '"'
        + (disabled ? " disabled" : "") + '>' + (hidden ? "隱藏" : "公開") + '</button></div>';
    }
    return '<div class="vis-row"><span>' + esc(item.name) + badge + '</span>'
      + '<div class="vis-seg" role="group" aria-label="' + esc(item.name) + ' 狀態" data-testid="vis-' + esc(item.id) + '">'
      + '<button type="button" class="vis-seg-btn' + (st === "public" ? " is-active is-public" : "") + '" data-vis="' + esc(item.id) + '" data-state="public" data-testid="vis-' + esc(item.id) + '-public"' + (disabled ? " disabled" : "") + '>公開</button>'
      + '<button type="button" class="vis-seg-btn' + (st === "locked" ? " is-active is-locked" : "") + '" data-vis="' + esc(item.id) + '" data-state="locked" data-testid="vis-' + esc(item.id) + '-locked"' + (disabled ? " disabled" : "") + '>🔒上鎖</button>'
      + '<button type="button" class="vis-seg-btn' + (st === "hidden" ? " is-active is-hidden" : "") + '" data-vis="' + esc(item.id) + '" data-state="hidden" data-testid="vis-' + esc(item.id) + '-hidden"' + (disabled ? " disabled" : "") + '>隱藏</button>'
      + '</div></div>';
  }

  function renderUnlocksPanel() {
    const games = registryGames();
    if (!unlockSelectedGame && games.length) unlockSelectedGame = games[0].id;
    const levels = officialLevelsFor(unlockSelectedGame);
    if (!levels.some((l) => l.id === unlockSelectedLevel) && levels.length) unlockSelectedLevel = levels[0].id;
    const userMap = new Map(unlockData.users.map((u) => [u.id, u]));
    const labelOfLevel = (gId, lId) => {
      const g = games.find((x) => x.id === gId);
      const l = g && g.levels.find((x) => x.id === lId);
      return (g ? g.name : gId) + " · " + (l ? ((l.tag ? l.tag + " " : "") + l.name) : lId);
    };
    const isOpen = opened.has("unlocks");
    return '<details class="adm-section" data-vis-group="unlocks" data-testid="admin-unlocks"' + (isOpen ? " open" : "") + '>'
      + '<summary>帳號解鎖管理（付費 / 測試資格）</summary>'
      + '<div class="adm-section-body">'
      + '<p class="adm-note">幫特定會員帳號開啟「🔒上鎖」等級，日後串接金流也能共用同一張解鎖表。</p>'
      + '<div class="unlock-search-row">'
      + '<input type="search" class="adm-input" data-unlock-search placeholder="搜尋帳號、暱稱或 ID…" value="' + esc(unlockQuery) + '" />'
      + '<button type="button" class="vis-seg-btn" data-unlock-search-btn' + (unlockBusy ? " disabled" : "") + '>搜尋</button>'
      + '</div>'
      + '<div class="unlock-form">'
      + '<label class="adm-field"><span>會員帳號</span><select class="adm-input" data-unlock-user data-testid="unlock-user">'
      + (unlockData.users.length
          ? unlockData.users.map((u) => '<option value="' + esc(u.id) + '"' + (u.id === unlockSelectedUser ? " selected" : "") + '>' + esc(u.username || u.id) + (u.nickname ? "（" + esc(u.nickname) + "）" : "") + '</option>').join("")
          : '<option value="">找不到會員</option>')
      + '</select></label>'
      + '<label class="adm-field"><span>遊戲</span><select class="adm-input" data-unlock-game data-testid="unlock-game">'
      + games.map((g) => '<option value="' + esc(g.id) + '"' + (g.id === unlockSelectedGame ? " selected" : "") + '>' + esc(g.name) + '</option>').join("")
      + '</select></label>'
      + '<label class="adm-field"><span>等級</span><select class="adm-input" data-unlock-level data-testid="unlock-level">'
      + levels.map((l) => '<option value="' + esc(l.id) + '"' + (l.id === unlockSelectedLevel ? " selected" : "") + '>' + esc((l.tag ? l.tag + " " : "") + l.name) + '</option>').join("")
      + '</select></label>'
      + '<label class="adm-field"><span>備註（選填）</span><input type="text" class="adm-input" data-unlock-note placeholder="例如：VIP、活動贈送" value="' + esc(unlockNote) + '" /></label>'
      + '<button type="button" class="adm-btn" data-unlock-grant data-testid="unlock-grant"' + (unlockBusy || !unlockData.users.length ? " disabled" : "") + '>授予解鎖</button>'
      + '</div>'
      + '<p class="adm-status' + (unlockError ? " is-error" : "") + '" role="status" data-testid="unlock-status">' + esc(unlockStatus) + '</p>'
      + '<div class="unlock-list" data-testid="unlock-list">'
      + (unlockData.unlocks.length
          ? unlockData.unlocks.map((row) => {
              const u = userMap.get(row.userId);
              const uLabel = u ? (u.username + (u.nickname ? "（" + u.nickname + "）" : "")) : row.userId;
              return '<div class="vis-row" data-testid="unlock-row-' + esc(row.userId) + '-' + esc(row.game) + '-' + esc(row.level) + '">'
                + '<span><strong>' + esc(uLabel) + '</strong> · ' + esc(labelOfLevel(row.game, row.level))
                + (row.note ? ' <small class="adm-note">(' + esc(row.note) + ')</small>' : "") + '</span>'
                + '<button type="button" class="vis-seg-btn is-hidden" data-unlock-revoke data-uid="' + esc(row.userId) + '" data-game="' + esc(row.game) + '" data-level="' + esc(row.level) + '"' + (unlockBusy ? " disabled" : "") + '>收回</button>'
                + '</div>';
            }).join("")
          : '<p class="adm-note">目前尚未授予任何帳號解鎖。</p>')
      + '</div>'
      + '</div></details>';
  }

  function draw(focus) {
    if (!data) {
      host.innerHTML = '<details class="adm-section" open><summary>遊戲開關</summary><div class="adm-section-body"><p class="adm-note">' + esc(status || "載入中…") + '</p></div></details>';
      return;
    }
    const section = host.querySelector("details[data-vis-root]");
    const rootOpen = section ? section.open : true;
    host.querySelectorAll("details[data-vis-group]").forEach((d) => {
      if (d.open) opened.add(d.dataset.visGroup); else opened.delete(d.dataset.visGroup);
    });
    const y = window.scrollY;
    host.innerHTML = '<details class="adm-section" data-vis-root data-testid="admin-visibility"' + (rootOpen ? " open" : "") + '><summary>遊戲開關與上鎖狀態</summary><div class="adm-section-body">'
      + '<p class="adm-note">切換後立即儲存。「🔒上鎖」會員看得到但不能進入（提示「即將開放解鎖」），管理員與已解鎖帳號可直接進入；「隱藏」則只有管理員看得到。</p>'
      + (!data.available ? '<p class="adm-status is-error">目前讀不到官方儲存空間，暫時全部公開，恢復後才能變更。</p>' : "")
      + data.groups.map((g) => g.key === "games"
        ? '<div>' + g.items.map(row).join("") + '</div>'
        : '<details class="adm-item" data-vis-group="' + esc(g.key) + '" data-testid="vis-group-' + esc(g.key) + '"' + (opened.has(g.key) ? " open" : "") + '><summary>' + esc(g.title) + '：細項設定</summary><div class="vis-group">' + g.items.map(row).join("") + '</div></details>').join("")
      + '<p class="adm-status' + (error ? " is-error" : "") + '" role="status" data-testid="vis-status">' + esc(status) + '</p></div></details>'
      + renderUnlocksPanel();
    window.scrollTo(0, y);
    if (focus) [...host.querySelectorAll("[data-vis]")].find((b) => b.dataset.vis === focus)?.focus({ preventScroll: true });
  }

  host.addEventListener("change", (e) => {
    const t = e.target;
    if (t.matches("[data-unlock-user]")) { unlockSelectedUser = t.value; }
    else if (t.matches("[data-unlock-game]")) { unlockSelectedGame = t.value; unlockSelectedLevel = ""; draw(); }
    else if (t.matches("[data-unlock-level]")) { unlockSelectedLevel = t.value; }
  });
  host.addEventListener("input", (e) => {
    const t = e.target;
    if (t.matches("[data-unlock-search]")) unlockQuery = t.value;
    if (t.matches("[data-unlock-note]")) unlockNote = t.value;
  });

  host.addEventListener("click", async (e) => {
    const searchBtn = e.target.closest("[data-unlock-search-btn]");
    if (searchBtn && !unlockBusy) {
      unlockBusy = true; unlockStatus = "搜尋中…"; unlockError = false; draw();
      try {
        unlockData = await unlockApi("GET", null, unlockQuery);
        if (unlockData.users.length && !unlockData.users.some((u) => u.id === unlockSelectedUser)) {
          unlockSelectedUser = unlockData.users[0].id;
        }
        unlockStatus = "找到 " + unlockData.users.length + " 位會員";
      } catch (err) {
        unlockError = true; unlockStatus = err.message || "搜尋失敗";
      } finally {
        unlockBusy = false; draw();
      }
      return;
    }

    const grantBtn = e.target.closest("[data-unlock-grant]");
    if (grantBtn && !unlockBusy) {
      const uid = unlockSelectedUser || (unlockData.users[0] && unlockData.users[0].id);
      if (!uid || !unlockSelectedGame || !unlockSelectedLevel) return;
      unlockBusy = true; unlockStatus = "授予中…"; unlockError = false; draw();
      try {
        const res = await unlockApi("POST", { userId: uid, game: unlockSelectedGame, level: unlockSelectedLevel, note: unlockNote });
        unlockData.unlocks = res.unlocks || [];
        unlockNote = "";
        unlockStatus = "已授予解鎖";
      } catch (err) {
        unlockError = true; unlockStatus = err.message || "授予失敗";
      } finally {
        unlockBusy = false; draw();
      }
      return;
    }

    const revokeBtn = e.target.closest("[data-unlock-revoke]");
    if (revokeBtn && !unlockBusy) {
      unlockBusy = true; unlockStatus = "收回中…"; unlockError = false; draw();
      try {
        const res = await unlockApi("DELETE", {
          userId: revokeBtn.dataset.uid,
          game: revokeBtn.dataset.game,
          level: revokeBtn.dataset.level,
        });
        unlockData.unlocks = res.unlocks || [];
        unlockStatus = "已收回解鎖";
      } catch (err) {
        unlockError = true; unlockStatus = err.message || "收回失敗";
      } finally {
        unlockBusy = false; draw();
      }
      return;
    }

    const btn = e.target.closest("[data-vis]");
    if (!btn || busy || !data) return;
    const id = btn.dataset.vis;
    const desired = btn.dataset.state || (data.hidden.includes(id) ? "public" : "hidden");
    busy = true; status = "儲存中…"; error = false;
    draw();
    try {
      const payload = btn.dataset.state ? { id, state: desired } : { id, hidden: desired === "hidden" };
      const res = await api("PUT", payload);
      data.hidden = res.hidden || [];
      data.locked = res.locked || [];
      document.dispatchEvent(new CustomEvent("admin-visibility-changed", { detail: { hidden: data.hidden, locked: data.locked } }));
      status = desired === "hidden" ? "已儲存：隱藏" : desired === "locked" ? "已儲存：🔒上鎖" : "已儲存：公開";
    } catch (err) {
      error = true;
      status = err.message || "儲存失敗";
    } finally {
      busy = false;
      draw(id);
    }
  });

  document.addEventListener("obhot-visibility", (e) => {
    if (!data) return;
    data.hidden = e.detail.hidden || [];
    data.locked = e.detail.locked || [];
    draw();
  });

  draw();
  Promise.all([
    api().then((res) => { data = res; }),
    unlockApi("GET").then((res) => {
      unlockData = res;
      if (res.users && res.users.length) unlockSelectedUser = res.users[0].id;
    }).catch(() => {}),
  ]).then(() => draw()).catch((err) => { status = err.message; draw(); });
})();
