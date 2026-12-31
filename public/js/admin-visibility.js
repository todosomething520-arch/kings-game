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
  function row(item) {
    const hidden = data.hidden.includes(item.id);
    const disabled = busy || !data.available || !data.storeReady;
    return '<div class="vis-row"><span>' + esc(item.name) + (hidden ? '<span class="adm-badge">隱藏中</span>' : "") + '</span>'
      + '<button type="button" role="switch" aria-checked="' + (!hidden) + '" aria-label="' + esc(item.name) + ' 公開"'
      + ' class="vis-switch' + (hidden ? " is-hidden" : "") + '" data-vis="' + esc(item.id) + '" data-testid="vis-' + esc(item.id) + '"'
      + (disabled ? " disabled" : "") + '>' + (hidden ? "隱藏" : "公開") + '</button></div>';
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
    host.innerHTML = '<details class="adm-section" data-vis-root data-testid="admin-visibility"' + (rootOpen ? " open" : "") + '><summary>遊戲開關</summary><div class="adm-section-body">'
      + '<p class="adm-note">切換後立即儲存。隱藏的內容只有管理員看得到，可以先測試，完成後再改為公開。</p>'
      + (!data.available ? '<p class="adm-status is-error">目前讀不到官方儲存空間，暫時全部公開，恢復後才能變更。</p>' : "")
      + data.groups.map((g) => g.key === "games"
        ? '<div>' + g.items.map(row).join("") + '</div>'
        : '<details class="adm-item" data-vis-group="' + esc(g.key) + '" data-testid="vis-group-' + esc(g.key) + '"' + (opened.has(g.key) ? " open" : "") + '><summary>' + esc(g.title) + '：細項設定</summary><div class="vis-group">' + g.items.map(row).join("") + '</div></details>').join("")
      + '<p class="adm-status' + (error ? " is-error" : "") + '" role="status" data-testid="vis-status">' + esc(status) + '</p></div></details>';
    window.scrollTo(0, y);
    if (focus) [...host.querySelectorAll("[data-vis]")].find((b) => b.dataset.vis === focus)?.focus({ preventScroll: true });
  }
  host.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-vis]");
    if (!btn || busy || !data) return;
    const id = btn.dataset.vis;
    const hidden = !data.hidden.includes(id);
    busy = true; status = "儲存中…"; error = false;
    draw();
    try {
      const res = await api("PUT", { id, hidden });
      data.hidden = res.hidden;
      status = hidden ? "已儲存：隱藏" : "已儲存：公開";
    } catch (err) {
      error = true;
      status = err.message || "儲存失敗";
    } finally {
      busy = false;
      draw(id);
    }
  });
  draw();
  api().then((res) => { data = res; draw(); }).catch((err) => { status = err.message; draw(); });
})();
