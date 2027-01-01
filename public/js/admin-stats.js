// /admin 數據 dashboard. Refreshes every 30 seconds while visible.
(() => {
  const main = document.getElementById("adm-main");
  if (!main) return;
  const host = document.createElement("div");
  host.className = "adm-stats-host";
  const first = document.querySelector(".adm-visibility-host");
  main.parentElement.insertBefore(host, first || main);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (v) => (Number(v) || 0).toLocaleString("zh-TW");
  let data = null, error = "", busy = false, open = true, range = 14, timer = null;

  host.innerHTML = '<details class="adm-section" open data-testid="admin-stats"><summary>數據</summary><div class="adm-section-body" id="adm-stats-body"><p class="adm-note">載入中…</p></div></details>';
  const details = host.querySelector("details");
  const body = host.querySelector("#adm-stats-body");
  details.addEventListener("toggle", () => {
    const was = open;
    open = details.open;
    if (open && !was) load();
  });

  const card = (label, value, key) => '<div class="stats-card"><span>' + label + '</span><strong data-testid="stats-' + key + '">' + num(value) + "</strong></div>";
  const slash = (d) => String(d || "").replace(/-/g, "/");

  function draw() {
    if (!data) {
      body.innerHTML = '<p class="adm-note">' + esc(error || "載入中…") + "</p>";
      return;
    }
    const d = data, m = d.members || {}, v = d.visitors || {};
    const days = (d.daily || []).slice(0, range);
    const max = Math.max(1, ...days.map((x) => Number(x.visitors) || 0));
    const time = new Date(d.updatedAt).toLocaleTimeString("zh-TW", { timeZone: "Asia/Taipei", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
    const games = [["kings", "國王遊戲"], ["truth", "真心話大冒險"], ["flychess", "飛行棋"], ["balddice", "光頭骰子"]];
    body.innerHTML =
      '<p class="stats-note">從 ' + esc(slash(d.started)) + " 開始統計（台灣時間）。每 30 秒自動更新，最後更新 " + esc(time) + "</p>"
      + (error ? '<p class="adm-status is-error">' + esc(error) + "</p>" : "")
      + '<div class="stats-grid stats-grid-2">' + card("現在線上人數", d.online, "online") + card("會員總數", m.total, "members") + "</div>"
      + '<p class="stats-note">線上：最近 3 分鐘內有開啟網站頁面的訪客。</p>'
      + '<h3 class="stats-h">訪客數</h3>'
      + '<div class="stats-grid">' + card("今日", v.today, "visitors-today") + card("近 7 天", v.week, "visitors-week") + card("近 30 天", v.month, "visitors-month") + "</div>"
      + '<div class="stats-rowhead"><h3 class="stats-h">每日訪客</h3><div class="stats-range">'
      + [14, 30].map((n) => '<button type="button" data-stats-range="' + n + '" aria-pressed="' + (range === n) + '">' + n + " 天</button>").join("")
      + "</div></div>"
      + '<div class="stats-bars" data-testid="stats-daily">' + days.map((x) => '<div class="stats-bar-row"><span>' + esc(String(x.day).slice(5).replace("-", "/")) + '</span><span class="stats-track"><span class="stats-bar" style="width:' + ((Number(x.visitors) || 0) / max * 100).toFixed(1) + '%"></span></span><span class="stats-val">' + num(x.visitors) + "</span></div>").join("") + "</div>"
      + '<h3 class="stats-h">會員</h3>'
      + '<div class="stats-grid stats-grid-2">' + card("今日新註冊", m.newToday, "new-today") + card("今日登入過的會員數", m.loggedToday, "logged-today") + card("近 7 天活躍會員", m.activeWeek, "active-week") + "</div>"
      + '<p class="stats-note">今日登入過的會員包含保持登入狀態並回到網站的會員，其中 ' + num(m.loginEventsToday) + " 人今天執行了登入或註冊。會員總數：" + num(m.external) + " 人使用第三方帳號，" + num(m.password) + " 人使用帳號密碼。</p>"
      + '<h3 class="stats-h">遊玩次數</h3>'
      + '<table class="stats-table"><thead><tr><th>遊戲</th><th>今日</th><th>近 7 天</th></tr></thead><tbody>'
      + games.map(([k, name]) => { const g = (d.games || {})[k] || {}; return '<tr data-testid="stats-game-' + k + '"><td>' + name + "</td><td>" + num(g.today) + "</td><td>" + num(g.week) + "</td></tr>"; }).join("")
      + '<tr><td>線上開房</td><td>' + num((d.rooms || {}).today) + "</td><td>" + num((d.rooms || {}).week) + "</td></tr>"
      + "</tbody></table>"
      + '<p class="stats-note">遊戲實際開始時計算一次（含單機與線上）。會員總數與今日新註冊依目前的會員資料計算。</p>';
  }

  async function load() {
    if (busy) return;
    busy = true;
    try {
      const res = await fetch("/api/admin/stats", { credentials: "same-origin", cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) throw new Error(json.error || "數據暫時無法讀取");
      data = json;
      error = "";
    } catch (err) {
      error = err.message || "數據暫時無法讀取";
    } finally {
      busy = false;
      draw();
    }
  }
  host.addEventListener("click", (e) => {
    const b = e.target.closest("[data-stats-range]");
    if (!b) return;
    range = Number(b.dataset.statsRange) === 30 ? 30 : 14;
    draw();
  });
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (open && !document.hidden) load();
      schedule();
    }, 30000);
  }
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && open) { load(); schedule(); }
  });
  load();
  schedule();
})();
