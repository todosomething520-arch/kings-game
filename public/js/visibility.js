(() => {
  let hidden = new Set();
  let locked = new Set();
  let unlocks = new Set();
  let admin = false;
  function set(data) {
    hidden = new Set(data && Array.isArray(data.hidden) ? data.hidden : []);
    locked = new Set(data && Array.isArray(data.locked) ? data.locked : []);
    unlocks = new Set(data && Array.isArray(data.unlocks) ? data.unlocks : []);
    admin = Boolean(data && data.admin);
  }
  set(window.__VISIBILITY__);
  const signature = () => JSON.stringify([[...hidden].sort(), [...locked].sort(), [...unlocks].sort(), admin]);
  const badge = () => '<span class="visibility-badge" data-testid="visibility-badge">隱藏中</span>';
  const lockBadge = (unlocked) => unlocked
    ? '<span class="visibility-badge is-unlocked" data-testid="unlock-badge">已解鎖</span>'
    : '<span class="visibility-badge is-locked" data-testid="lock-badge">🔒 上鎖</span>';

  function blocked(...keys) {
    return !admin && keys.flat().some((k) => hidden.has(k));
  }
  function isHidden(...keys) {
    return keys.flat().some((k) => hidden.has(k));
  }
  function isLocked(...keys) {
    return keys.flat().some((k) => locked.has(k));
  }
  function hasUnlock(...keys) {
    const list = keys.flat().filter((k) => locked.has(k));
    return list.length > 0 && list.every((k) => unlocks.has(k));
  }
  function lockBlocked(...keys) {
    if (admin) return false;
    return keys.flat().some((k) => locked.has(k) && !unlocks.has(k));
  }
  function item(keys, html) {
    const list = [].concat(keys || []);
    if (list.some((k) => hidden.has(k))) {
      if (!admin) return "";
      const end = html.lastIndexOf("</");
      return end < 0 ? html + badge() : html.slice(0, end) + badge() + html.slice(end);
    }
    if (list.some((k) => locked.has(k))) {
      const unlocked = !lockBlocked(list);
      const b = admin ? '<span class="visibility-badge is-locked" data-testid="lock-badge">🔒 上鎖中</span>' : lockBadge(unlocked);
      const end = html.lastIndexOf("</");
      return end < 0 ? html + b : html.slice(0, end) + b + html.slice(end);
    }
    return html;
  }
  function flyKeys(id) {
    id = String(id || "");
    if (["classic", "love", "plus", "pro"].includes(id)) return ["fly:legacy:" + id];
    const keys = [];
    if (id.startsWith("multi-") || id === "obhot") keys.push("fly:cat:multi");
    else if (id.startsWith("special-")) keys.push("fly:cat:special");
    keys.push("fly:ver:" + id);
    return keys;
  }
  function preparing(action = "go-lobby", label = "回派對大廳") {
    return '<section class="screen" data-testid="hidden-game" style="text-align:center;padding:48px 12px"><h1>準備中，敬請期待</h1><p class="lede">這個內容還在準備，開放後就能遊玩。</p><button type="button" class="btn btn-ghost" data-action="' + action + '">' + label + '</button></section>';
  }
  function notice(keys) {
    if (admin && isHidden(keys)) {
      return '<p class="visibility-notice" data-testid="visibility-notice"><span class="visibility-badge">隱藏中</span> 目前只有管理員看得到，可以先測試。</p>';
    }
    if (admin && isLocked(keys)) {
      return '<p class="visibility-notice" data-testid="visibility-notice"><span class="visibility-badge is-locked">🔒 上鎖中</span> 一般會員會看到上鎖狀態，管理員可直接測試。</p>';
    }
    return "";
  }
  function toast() {
    if (window.KG && KG.toast) KG.toast("準備中，敬請期待");
  }
  function lockedToast() {
    if (window.KG && KG.toast) KG.toast("即將開放解鎖");
  }
  function lockedModal(label) {
    const title = label ? "「" + String(label).replace(/[&<>"']/g, "") + "」尚未開放" : "此等級尚未開放";
    if (window.KG && KG.openModal) {
      KG.openModal(
        '<div class="modal-back"><div class="modal-card" role="dialog" aria-modal="true" data-testid="locked-modal">'
        + '<h2>🔒 即將開放解鎖</h2>'
        + '<p class="lede">' + title + '，這個等級目前為上鎖狀態，即將開放解鎖。</p>'
        + '<p class="fine">你可以先選擇其他已開放等級遊玩；已獲授權的會員帳號登入後會自動解鎖。</p>'
        + '<button type="button" class="btn btn-primary" data-modal-close="1" data-testid="locked-modal-close">我知道了</button>'
        + '</div></div>'
      );
      return;
    }
    lockedToast();
  }
  async function refresh() {
    const before = signature();
    try {
      const res = await fetch("/api/visibility", { credentials: "same-origin", cache: "no-store" });
      if (!res.ok) throw new Error("visibility");
      set(await res.json());
    } catch {
      set({ hidden: [], locked: [], unlocks: [], admin: false });
    }
    return before !== signature();
  }
  function setAdmin(value) {
    const changed = admin !== Boolean(value);
    admin = Boolean(value);
    if (changed && window.VersionOrder && window.VersionOrder.refreshAllLevels) window.VersionOrder.refreshAllLevels();
  }
  window.Visibility = {
    isAdmin: () => admin,
    blocked, isHidden, isLocked, hasUnlock, lockBlocked,
    item, flyKeys, preparing, notice, toast, lockedToast, lockedModal, refresh, setAdmin, badge, lockBadge,
  };
})();
