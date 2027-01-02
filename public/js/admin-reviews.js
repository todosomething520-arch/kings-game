
(() => {
  const main = document.getElementById("adm-main");
  if (!main) return;
  const GAMES = { site: "全站", kings: "國王遊戲", truth: "真心話大冒險", flychess: "飛行棋", balddice: "光頭骰子" };
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const host = document.createElement("div");
  host.className = "arv";
  const previous = document.querySelector(".adm-playtime-host");
  if (previous) previous.insertAdjacentElement("afterend", host);
  else main.parentElement.insertBefore(host, main);
  host.innerHTML = '<details class="adm-section" data-testid="admin-reviews"><summary>玩家心得</summary><div class="adm-section-body">'
    + '<div class="arv-filters">'
    + '<select data-f="game" aria-label="遊戲"><option value="">全部遊戲</option>' + Object.entries(GAMES).map(([k,v]) => '<option value="' + k + '">' + v + "</option>").join("") + "</select>"
    + '<select data-f="status" aria-label="狀態"><option value="">全部狀態</option><option value="visible">公開</option><option value="hidden">已隱藏</option></select>'
    + '<select data-f="stars" aria-label="星等"><option value="">全部星等</option>' + [1,2,3,4,5].map(n => '<option value="' + n + '">' + n + " 星</option>").join("") + "</select>"
    + '<label><input type="checkbox" data-f="suggestions"> 只看有改進建議</label>'
    + '<button type="button" data-arv="refresh">重新整理</button>'
    + '<a class="arv-link" data-arv-csv href="/api/admin/reviews.csv" download>匯出 CSV</a>'
    + '</div><p class="adm-note" data-arv-count></p><div data-arv-list></div>'
    + '<button type="button" data-arv="more" hidden>載入更多</button></div></details>';
  const details = host.querySelector("details");
  const list = host.querySelector("[data-arv-list]");
  const count = host.querySelector("[data-arv-count]");
  const more = host.querySelector('[data-arv="more"]');
  let rows = [], seq = 0;

  function query(offset = 0) {
    const q = new URLSearchParams();
    host.querySelectorAll("[data-f]").forEach((el) => {
      const v = el.type === "checkbox" ? (el.checked ? "1" : "") : el.value;
      if (v) q.set(el.dataset.f, v);
    });
    if (offset) q.set("offset", String(offset));
    return q;
  }
  async function api(url, post = false) {
    const r = await fetch(url, { method: post ? "POST" : "GET", credentials: "same-origin" });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.ok) throw new Error(d.error || "暫時無法讀取玩家心得");
    return d;
  }
  function date(t) {
    return new Date(t).toLocaleString("zh-TW", { timeZone: "Asia/Taipei", hour12: false });
  }
  function draw(total, hasMore) {
    count.textContent = "共 " + total + " 則心得（匯出內容依目前篩選條件）";
    list.innerHTML = rows.length ? rows.map((r) => '<article class="arv-item" data-id="' + esc(r.id) + '" data-testid="admin-review">'
      + '<div class="arv-head"><strong>' + esc(r.nickname) + " · " + esc(GAMES[r.game] || r.game) + '</strong><span>' + (r.hidden ? "已隱藏" : "公開") + "</span></div>"
      + '<div class="adm-note"><span class="arv-stars">' + "★".repeat(Number(r.stars)) + "</span> · " + esc(date(r.createdAt)) + "</div>"
      + '<p class="arv-text">' + esc(r.text) + "</p>"
      + (r.hasImage ? '<a href="/api/reviews/' + esc(r.id) + '/image?admin=1" target="_blank" rel="noopener noreferrer"><img loading="lazy" alt="玩家截圖" src="/api/reviews/' + esc(r.id) + '/image?admin=1&size=thumb"></a>' : "")
      + '<div class="arv-private"><p><strong>哪裡需要改進：</strong>' + esc(r.improvement || "未填寫") + "</p>"
      + "<p><strong>裝置與瀏覽器：</strong>" + esc(r.device || "—") + "</p>"
      + "<p><strong>頁面：</strong>" + esc(r.page || "—") + "</p></div>"
      + '<div class="arv-actions"><button type="button" data-arv="' + (r.hidden ? "show" : "hide") + '">' + (r.hidden ? "取消隱藏" : "隱藏") + '</button><button type="button" class="arv-danger" data-arv="delete">刪除</button></div>'
      + "</article>").join("") : '<p class="adm-note">沒有符合條件的心得。</p>';
    more.hidden = !hasMore;
  }
  async function load(reset = true) {
    const n = ++seq;
    host.querySelector("[data-arv-csv]").href = "/api/admin/reviews.csv?" + query().toString();
    try {
      const d = await api("/api/admin/reviews?" + query(reset ? 0 : rows.length).toString());
      if (n !== seq) return;
      rows = reset ? d.reviews : rows.concat(d.reviews);
      draw(d.total, d.more);
    } catch (e) {
      if (n === seq) count.textContent = e.message;
    }
  }
  details.addEventListener("toggle", () => { if (details.open) load(true); });
  host.addEventListener("change", (e) => { if (e.target.closest("[data-f]")) load(true); });
  host.addEventListener("click", async (e) => {
    const b = e.target.closest("button[data-arv]");
    if (!b) return;
    const action = b.dataset.arv;
    if (action === "refresh") { load(true); return; }
    if (action === "more") { load(false); return; }
    const item = b.closest("[data-id]");
    if (!item) return;
    if (action === "delete" && !window.confirm("確定要永久刪除這篇心得和截圖嗎？")) return;
    b.disabled = true;
    try {
      await api("/api/admin/reviews/" + encodeURIComponent(item.dataset.id) + "/" + action, true);
      await load(true);
    } catch (err) {
      b.disabled = false;
      count.textContent = err.message;
    }
  });
  if (location.hash === "#reviews") { details.open = true; host.scrollIntoView(); }
})();
