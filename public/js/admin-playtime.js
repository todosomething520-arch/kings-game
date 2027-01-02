(() => {
  const main = document.getElementById("adm-main");
  if (!main) return;
  const host = document.createElement("div");
  host.className = "adm-stats-host adm-playtime-host";
  const stats = document.querySelector(".adm-stats-host");
  if (stats) stats.insertAdjacentElement("afterend", host);
  else main.parentElement.insertBefore(host, main);

  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ranges = [["today", "今天"], ["7", "7天"], ["30", "30天"], ["all", "全部"]];
  const providerNames = { ob: "OB 帳號", google: "Google", line: "LINE", telegram: "Telegram", bluesky: "Bluesky", facebook: "Facebook", apple: "Apple", password: "帳號密碼" };
  let range = "7", data = null, error = "", desc = true, showInactive = false, guestsOpen = false;
  let selected = "", detail = null, detailError = "", requestNo = 0, detailNo = 0;

  host.innerHTML = '<details class="adm-section" open data-testid="admin-playtime"><summary>會員遊戲時間</summary><div class="adm-section-body" id="adm-playtime-body"><p class="adm-note">載入中…</p></div></details>';
  const body = host.querySelector("#adm-playtime-body");

  function hm(ms) {
    const minutes = Math.floor(Math.max(0, Number(ms) || 0) / 60000);
    return Math.floor(minutes / 60) + ":" + String(minutes % 60).padStart(2, "0");
  }
  function exact(ms) {
    const s = Math.floor(Math.max(0, Number(ms) || 0) / 1000);
    if (s < 60) return s + " 秒";
    if (s < 3600) return Math.floor(s / 60) + " 分 " + (s % 60) + " 秒";
    return Math.floor(s / 3600) + " 小時 " + Math.floor((s % 3600) / 60) + " 分";
  }
  function when(t) {
    if (!t) return "—";
    return new Date(t).toLocaleString("zh-TW", {
      timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hour12: false,
    });
  }
  function empty(id, name, provider) {
    return { id, name, provider, ms: 0, sessions: 0, last: 0, games: {} };
  }
  function add(row, r) {
    const g = row.games[r.game] || (row.games[r.game] = { ms: 0, sessions: 0 });
    g.ms += Number(r.ms) || 0;
    g.sessions += Number(r.sessions) || 0;
    row.ms += Number(r.ms) || 0;
    row.sessions += Number(r.sessions) || 0;
    row.last = Math.max(row.last, Number(r.last) || 0);
  }
  function model() {
    const members = new Map();
    for (const u of data.users || []) {
      members.set("u:" + u.id, empty("u:" + u.id, u.name, (u.providers || []).map((p) => providerNames[p] || p).join("、")));
    }
    const guests = empty("guests", "訪客", "");
    const individuals = new Map();
    const total = empty("total", "各遊戲合計", "");
    for (const r of data.rows || []) {
      add(total, r);
      if (r.actor.startsWith("g:")) {
        add(guests, r);
        if (!individuals.has(r.actor)) individuals.set(r.actor, empty(r.actor, "訪客 " + r.actor.slice(-6), "未登入"));
        add(individuals.get(r.actor), r);
      } else {
        if (!members.has(r.actor)) members.set(r.actor, empty(r.actor, "已刪除或未知的會員", "—"));
        add(members.get(r.actor), r);
      }
    }
    guests.provider = individuals.size + " 位未登入訪客";
    const all = [...members.values()];
    if (individuals.size) all.push(guests);
    const sorter = (a, b) => (desc ? b.ms - a.ms : a.ms - b.ms) || b.last - a.last || a.name.localeCompare(b.name, "zh-TW");
    all.sort(sorter);
    const inactive = all.filter((r) => !r.last).length;
    return {
      rows: showInactive ? all : all.filter((r) => r.last),
      guests: [...individuals.values()].sort(sorter), total, inactive,
    };
  }

  function rowHtml(r, extra = "") {
    return '<tr class="' + extra + (selected === r.id ? " pt-selected" : "") + '" data-pt-actor="' + esc(r.id) + '">'
      + '<th scope="row"><button type="button" class="pt-member" data-pt-detail="' + esc(r.id) + '">' + esc(r.name) + "</button>"
      + '<small>' + esc(r.provider) + "</small>"
      + (r.id === "guests" ? '<button type="button" class="pt-expand" data-pt-guests aria-expanded="' + guestsOpen + '">' + (guestsOpen ? "收合個別訪客" : "展開個別訪客") + "</button>" : "")
      + "</th>"
      + '<td data-pt-total>' + hm(r.ms) + "<small>" + exact(r.ms) + "</small></td>"
      + data.games.map((g) => {
          const v = r.games[g.id] || { ms: 0, sessions: 0 };
          return '<td data-pt-game="' + esc(g.id) + '">' + hm(v.ms) + (v.sessions || v.ms ? "<small>" + v.sessions + " 次</small>" : "") + "</td>";
        }).join("")
      + "<td>" + r.sessions + " 次</td><td>" + esc(when(r.last)) + "</td></tr>";
  }

  function detailHtml(m) {
    if (!selected) return "";
    const r = [...m.rows, ...m.guests].find((x) => x.id === selected);
    const user = selected.startsWith("u:") && (data.users || []).find((u) => "u:" + u.id === selected);
    const name = r ? r.name : user ? user.name : selected === "guests" ? "訪客" : "會員";
    let content = "";
    if (detailError) content = '<p class="adm-status is-error">' + esc(detailError) + "</p>";
    else if (!detail) content = '<p class="stats-note">載入中…</p>';
    else {
      const days = new Map();
      for (const d of detail) {
        if (!days.has(d.day)) days.set(d.day, empty(d.day, d.day, ""));
        add(days.get(d.day), d);
      }
      const list = [...days.values()].sort((a, b) => b.id.localeCompare(a.id));
      if (!list.length) content = '<p class="stats-note">這段期間沒有遊戲紀錄。</p>';
      else content = '<div class="pt-scroll"><table class="pt-table"><thead><tr><th>日期</th><th>總時間</th>'
        + data.games.map((g) => "<th>" + esc(g.name) + "</th>").join("")
        + "<th>遊玩次數</th><th>最後遊玩</th></tr></thead><tbody>"
        + list.map((d) => '<tr data-pt-day="' + esc(d.id) + '"><th scope="row">' + esc(d.id.replace(/-/g, "/")) + "</th><td>" + hm(d.ms) + "<small>" + exact(d.ms) + "</small></td>"
          + data.games.map((g) => { const v = d.games[g.id] || { ms: 0, sessions: 0 }; return "<td>" + hm(v.ms) + (v.sessions || v.ms ? "<small>" + v.sessions + " 次</small>" : "") + "</td>"; }).join("")
          + "<td>" + d.sessions + " 次</td><td>" + esc(when(d.last)) + "</td></tr>").join("")
        + "</tbody></table></div>";
    }
    return '<div class="pt-detail" data-testid="playtime-detail"><div class="stats-rowhead"><h3 class="stats-h">' + esc(name) + '・每日明細</h3><button type="button" data-pt-close>關閉</button></div>' + content + "</div>";
  }

  function draw() {
    const controls = '<div class="pt-controls"><div class="stats-range">' 
      + ranges.map(([k, label]) => '<button type="button" data-pt-range="' + k + '" aria-pressed="' + (range === k) + '">' + label + "</button>").join("")
      + '</div><button type="button" data-pt-refresh>重新整理</button><button type="button" data-pt-csv' + (data ? "" : " disabled") + ">匯出 CSV</button></div>";
    let html = controls + (error ? '<p class="adm-status is-error">' + esc(error) + "</p>" : "");
    if (!data) {
      body.innerHTML = html + (error ? "" : '<p class="stats-note">載入中…</p>');
      return;
    }
    const m = model();
    html += '<p class="stats-note">從 ' + esc(when(data.started)) + "（台灣時間）開始統計，此時間之前沒有紀錄。時間格式為 時:分。"
      + "只計算遊戲畫面顯示中的時間；連續 5 分鐘沒有操作後暫停計算。線上遊戲依每位玩家各自的裝置計算。</p>"
      + '<label class="pt-check"><input type="checkbox" data-pt-inactive' + (showInactive ? " checked" : "") + "> 顯示這段期間沒有遊玩的會員（" + m.inactive + "）</label>"
      + '<p class="stats-note">點選會員名稱可查看每日明細；表格可左右滑動。</p>'
      + '<div class="pt-scroll"><table class="pt-table" data-testid="playtime-table"><thead><tr><th>會員／登入方式</th>'
      + '<th aria-sort="' + (desc ? "descending" : "ascending") + '"><button type="button" data-pt-sort>總時間 ' + (desc ? "↓" : "↑") + "</button></th>"
      + data.games.map((g) => "<th>" + esc(g.name) + "</th>").join("")
      + "<th>遊玩次數</th><th>最後遊玩<br>（台灣時間）</th></tr></thead><tbody>";
    for (const r of m.rows) {
      html += rowHtml(r);
      if (r.id === "guests" && guestsOpen) html += m.guests.map((g) => rowHtml(g, "pt-guest")).join("");
    }
    if (!m.rows.length) html += '<tr><td class="pt-empty" colspan="' + (data.games.length + 4) + '">這段期間還沒有遊戲紀錄。</td></tr>';
    html += "</tbody><tfoot>" + rowHtml(m.total).replace(/<button[\s\S]*?<\/button>/, "各遊戲合計") + "</tfoot></table></div>";
    body.innerHTML = html + detailHtml(m);
  }

  async function get(url) {
    const r = await fetch(url, { credentials: "same-origin", cache: "no-store" });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.ok) throw new Error(d.error || "會員遊戲時間暫時無法讀取");
    return d;
  }
  async function load() {
    const n = ++requestNo, wanted = range;
    try {
      const d = await get("/api/admin/playtime?range=" + encodeURIComponent(wanted));
      if (n !== requestNo) return;
      data = d; error = "";
    } catch (e) {
      if (n !== requestNo) return;
      error = e.message;
    }
    draw();
    if (selected && data) loadDetail(selected);
  }
  async function loadDetail(id) {
    const n = ++detailNo;
    selected = id; detail = null; detailError = "";
    draw();
    try {
      const d = await get("/api/admin/playtime?range=" + encodeURIComponent(range) + "&actor=" + encodeURIComponent(id));
      if (n !== detailNo) return;
      detail = d.detail || [];
    } catch (e) {
      if (n !== detailNo) return;
      detailError = e.message;
    }
    draw();
  }
  function csv() {
    if (!data) return;
    const m = model();
    const cell = (v) => {
      let s = String(v ?? "");
      if (/^[\s]*[=+\-@]/.test(s) || /^[\t\r\n]/.test(s)) s = "'" + s;
      return '"' + s.replace(/"/g, '""') + '"';
    };
    const head = ["會員", "登入方式", "總時間（時:分）", "總秒數"];
    for (const g of data.games) head.push(g.name + "（時:分）", g.name + "秒數", g.name + "次數");
    head.push("遊玩次數", "最後遊玩（台灣時間）");
    const line = (r) => {
      const out = [r.name, r.provider, hm(r.ms), Math.round(r.ms / 1000)];
      for (const g of data.games) {
        const v = r.games[g.id] || { ms: 0, sessions: 0 };
        out.push(hm(v.ms), Math.round(v.ms / 1000), v.sessions);
      }
      out.push(r.sessions, r.last ? when(r.last) : "");
      return out;
    };
    const text = "\uFEFF" + [head, ...m.rows.map(line), line(m.total)].map((r) => r.map(cell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "會員遊戲時間-" + data.today + "-" + range + ".csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  host.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || !host.contains(b)) return;
    if (b.hasAttribute("data-pt-range")) {
      range = b.dataset.ptRange;
      data = null; selected = ""; detail = null; detailNo++;
      draw(); void load();
    } else if (b.hasAttribute("data-pt-refresh")) void load();
    else if (b.hasAttribute("data-pt-csv")) csv();
    else if (b.hasAttribute("data-pt-sort")) { desc = !desc; draw(); }
    else if (b.hasAttribute("data-pt-guests")) { guestsOpen = !guestsOpen; draw(); }
    else if (b.hasAttribute("data-pt-detail")) {
      void loadDetail(b.dataset.ptDetail).then(() => {
        const el = body.querySelector(".pt-detail");
        if (el) el.scrollIntoView({ block: "nearest" });
      });
    } else if (b.hasAttribute("data-pt-close")) {
      selected = ""; detail = null; detailNo++; draw();
    }
  });
  host.addEventListener("change", (e) => {
    if (e.target.matches("[data-pt-inactive]")) { showInactive = !e.target.checked ? false : true; draw(); }
  });
  load();
})();
