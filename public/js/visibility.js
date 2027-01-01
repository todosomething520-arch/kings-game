(() => {
  let hidden = new Set();
  let admin = false;
  function set(data) {
    hidden = new Set(data && Array.isArray(data.hidden) ? data.hidden : []);
    admin = Boolean(data && data.admin);
  }
  set(window.__VISIBILITY__);
  const signature = () => JSON.stringify([[...hidden].sort(), admin]);
  const badge = () => '<span class="visibility-badge" data-testid="visibility-badge">隱藏中</span>';

  function blocked(...keys) {
    return !admin && keys.flat().some((k) => hidden.has(k));
  }
  function isHidden(...keys) {
    return keys.flat().some((k) => hidden.has(k));
  }
  function item(keys, html) {
    const list = [].concat(keys || []);
    if (!list.some((k) => hidden.has(k))) return html;
    if (!admin) return "";
    // Add the badge inside the final closing tag, preserving the original element.
    const end = html.lastIndexOf("</");
    return end < 0 ? html + badge() : html.slice(0, end) + badge() + html.slice(end);
  }
  function flyKeys(id) {
    id = String(id || "");
    if (["classic", "love", "plus", "pro"].includes(id)) return ["fly:legacy:" + id];
    const keys = [];
    if (id.startsWith("multi-")) keys.push("fly:cat:multi");
    else if (id.startsWith("special-")) keys.push("fly:cat:special");
    keys.push("fly:ver:" + id);
    return keys;
  }
  function preparing(action = "go-lobby", label = "回派對大廳") {
    return '<section class="screen" data-testid="hidden-game" style="text-align:center;padding:48px 12px"><h1>準備中，敬請期待</h1><p class="lede">這個內容還在準備，開放後就能遊玩。</p><button type="button" class="btn btn-ghost" data-action="' + action + '">' + label + '</button></section>';
  }
  function notice(keys) {
    return admin && isHidden(keys) ? '<p class="visibility-notice" data-testid="visibility-notice"><span class="visibility-badge">隱藏中</span> 目前只有管理員看得到，可以先測試。</p>' : "";
  }
  function toast() {
    if (window.KG && KG.toast) KG.toast("準備中，敬請期待");
  }
  async function refresh() {
    const before = signature();
    try {
      const res = await fetch("/api/visibility", { credentials: "same-origin", cache: "no-store" });
      if (!res.ok) throw new Error("visibility");
      set(await res.json());
    } catch {
      set({ hidden: [], admin: false });
    }
    return before !== signature();
  }
  function setAdmin(value) {
    const changed = admin !== Boolean(value);
    admin = Boolean(value);
    if (changed && window.VersionOrder && window.VersionOrder.refreshAllLevels) window.VersionOrder.refreshAllLevels();
  }
  window.Visibility = { isAdmin: () => admin, blocked, isHidden, item, flyKeys, preparing, notice, toast, refresh, setAdmin, badge };
})();
