// /admin 客服聊天室: conversation list, thread, reply, resolve, LINE/Telegram settings, push notifications.
(() => {
  const main = document.getElementById("adm-main");
  if (!main) return;
  const st = { threads: [], unread: 0, openId: "", thread: null, messages: [], ids: new Set(), last: "", status: "", settings: null, settingsStatus: "", push: null, pushStatus: "", filter: "all" };
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const baseTitle = document.title;
  let audioCtx = null;
  let lastUnreadThreads = null;

  async function api(url, opts = {}) {
    const res = await fetch(url, { credentials: "same-origin", ...opts, headers: { ...(opts.body ? { "content-type": "application/json" } : {}) } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "發生錯誤");
    return data;
  }

  function host() {
    let el = document.getElementById("adm-cs");
    if (!el && main.querySelector(".adm-section, .adm-note")) {
      el = document.createElement("section");
      el.id = "adm-cs";
      el.className = "adm-section adm-cs";
      el.dataset.testid = "admin-cs";
      main.insertBefore(el, main.firstChild);
    }
    return el;
  }

  function timeLabel(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleString("zh-TW", { timeZone: "Asia/Taipei", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
  }

  function beep() {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.frequency.value = 880;
      gain.gain.value = 0.15;
      osc.connect(gain); gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.25);
    } catch {}
    try { if (navigator.vibrate) navigator.vibrate([120, 60, 120]); } catch {}
  }

  function titleBadge() {
    document.title = st.unread > 0 ? "(" + st.unread + ") 客服新訊息 · " + baseTitle : baseTitle;
    try { if (navigator.setAppBadge) { if (st.unread > 0) navigator.setAppBadge(st.unread).catch(() => {}); else if (navigator.clearAppBadge) navigator.clearAppBadge().catch(() => {}); } } catch {}
  }

  function listHtml() {
    const rows = st.threads.filter((t) => st.filter === "all" || (st.filter === "open" ? t.status !== "resolved" : t.status === "resolved"));
    if (!rows.length) return '<p class="adm-note">目前沒有對話。</p>';
    return '<ul class="cs-list">' + rows.map((t) => '<li><button type="button" class="cs-row' + (t.id === st.openId ? " is-open" : "") + (t.unread ? " has-unread" : "") + '" data-cs-admin="open" data-id="' + esc(t.id) + '" data-testid="admin-cs-row">'
      + '<span class="cs-row-top"><strong>' + esc(t.nickname) + "</strong>" + (t.unread ? '<span class="cs-count">' + t.unread + "</span>" : "")
      + '<span class="cs-state ' + (t.status === "resolved" ? "is-done" : "") + '">' + (t.status === "resolved" ? "已解決" : "處理中") + "</span>"
      + '<small>' + esc(timeLabel(t.lastMessageAt)) + "</small></span>"
      + '<span class="cs-preview">' + (t.lastSender === "admin" ? "客服：" : "") + esc(t.preview) + "</span></button></li>").join("") + "</ul>";
  }

  function threadHtml() {
    if (!st.openId || !st.thread) return "";
    const t = st.thread;
    const msgs = st.messages.map((m) => '<div class="cs-msg ' + (m.sender === "admin" ? "from-admin" : "from-me") + '"><div class="cs-bubble">' + esc(m.body).replace(/\n/g, "<br>") + '</div><small>' + (m.sender === "admin" ? "客服 · " : esc(t.nickname) + " · ") + esc(timeLabel(m.createdAt)) + "</small></div>").join("");
    return '<div class="cs-thread" data-testid="admin-cs-thread"><div class="cs-thread-head"><button type="button" data-cs-admin="back">← 列表</button><strong>' + esc(t.nickname) + "</strong>"
      + '<span class="cs-state ' + (t.status === "resolved" ? "is-done" : "") + '">' + (t.status === "resolved" ? "已解決" : "處理中") + "</span>"
      + (t.status === "resolved" ? '<button type="button" data-cs-admin="reopen" data-testid="admin-cs-reopen">重新開啟</button>' : '<button type="button" data-cs-admin="resolve" data-testid="admin-cs-resolve">標記已解決</button>')
      + '</div><div class="cs-thread-body" id="adm-cs-body">' + (msgs || '<p class="adm-note">沒有訊息。</p>') + "</div>"
      + '<form class="cs-reply" id="adm-cs-form"><textarea id="adm-cs-input" rows="2" maxlength="1000" placeholder="回覆會員…" data-testid="admin-cs-input"></textarea><button type="submit" class="primary" data-testid="admin-cs-send">回覆</button></form></div>';
  }

  function settingsHtml() {
    const s = st.settings || {};
    return '<details class="cs-settings"><summary>客服設定（LINE / Telegram）</summary>'
      + '<label class="adm-field"><span class="adm-label">LINE 官方帳號 ID（例如 @abc1234，留空就不顯示 LINE 按鈕）</span><input id="adm-cs-line" value="' + esc(s.line || "") + '" placeholder="@xxxx" data-testid="admin-cs-line" /></label>'
      + (s.lineUrl ? '<p class="adm-note">LINE 連結：<a href="' + esc(s.lineUrl) + '" target="_blank" rel="noopener">' + esc(s.lineUrl) + "</a></p>" : "")
      + '<label class="adm-field"><span class="adm-label">Telegram 使用者名稱（例如 ob_support，留空就不顯示 Telegram 按鈕）</span><input id="adm-cs-tg" value="' + esc(s.telegram || "") + '" placeholder="username" data-testid="admin-cs-tg" /></label>'
      + (s.telegramUrl ? '<p class="adm-note">Telegram 連結：<a href="' + esc(s.telegramUrl) + '" target="_blank" rel="noopener">' + esc(s.telegramUrl) + "</a></p>" : "")
      + '<div class="adm-savebar"><button type="button" class="primary" data-cs-admin="save-settings" data-testid="admin-cs-save-settings">儲存客服設定</button><span class="adm-status" data-testid="admin-cs-settings-status">' + esc(st.settingsStatus) + "</span></div></details>";
  }

  function pushHtml() {
    const standalone = window.navigator.standalone === true || (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches);
    const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
    const p = st.push || {};
    let state = "";
    if (!supported) state = "這個瀏覽器不支援網頁推播。";
    else if (p.enabled === false) state = "伺服器推播金鑰尚未設定。";
    else if (Notification.permission === "denied") state = "通知已被封鎖，請到 iPhone「設定 → 通知」允許。";
    else if (p.subscribed) state = "這台裝置已開啟通知。";
    return '<div class="cs-push" data-testid="admin-cs-push"><strong>iPhone 通知</strong>'
      + '<ol class="cs-steps"><li>用 Safari 打開這一頁，按分享 →「加入主畫面」</li><li>從主畫面的「OB管理」圖示打開</li><li>按「開啟通知」並允許通知</li></ol>'
      + '<p class="adm-note">需要 iOS 16.4 以上。' + (standalone ? "目前是從主畫面打開的。" : "目前不是從主畫面打開；iPhone 只有從主畫面打開才能收到通知。") + "</p>"
      + '<div class="adm-savebar"><button type="button" class="primary" data-cs-admin="push-on" data-testid="admin-cs-push-on">開啟通知</button>'
      + '<button type="button" data-cs-admin="push-test" data-testid="admin-cs-push-test">傳送測試通知</button>'
      + '<span class="adm-status" data-testid="admin-cs-push-status">' + esc(st.pushStatus || state) + "</span></div></div>";
  }

  function render() {
    const el = host();
    if (!el) return;
    const active = document.activeElement;
    const keep = active && el.contains(active) && active.id ? { id: active.id, value: active.value, start: active.selectionStart } : null;
    const body = document.getElementById("adm-cs-body");
    const stick = body ? body.scrollHeight - body.scrollTop - body.clientHeight < 60 : true;
    const draft = document.getElementById("adm-cs-input");
    const draftValue = draft ? draft.value : "";
    el.innerHTML = '<h2 class="cs-title">客服聊天室' + (st.unread ? ' <span class="cs-count">' + st.unread + "</span>" : "") + "</h2>"
      + pushHtml()
      + (st.openId ? threadHtml() : '<div class="cs-filter"><button type="button" data-cs-admin="filter" data-f="all" class="' + (st.filter === "all" ? "is-on" : "") + '">全部</button><button type="button" data-cs-admin="filter" data-f="open" class="' + (st.filter === "open" ? "is-on" : "") + '">處理中</button><button type="button" data-cs-admin="filter" data-f="resolved" class="' + (st.filter === "resolved" ? "is-on" : "") + '">已解決</button></div>' + listHtml())
      + (st.status ? '<p class="adm-note" data-testid="admin-cs-status">' + esc(st.status) + "</p>" : "")
      + settingsHtml();
    const input = document.getElementById("adm-cs-input");
    if (input && draftValue) input.value = draftValue;
    const nb = document.getElementById("adm-cs-body");
    if (nb && stick) nb.scrollTop = nb.scrollHeight;
    if (keep) {
      const again = document.getElementById(keep.id);
      if (again) { if (again.value !== keep.value && again.id !== "adm-cs-input") again.value = keep.value; again.focus(); try { again.setSelectionRange(keep.start, keep.start); } catch {} }
    }
    titleBadge();
  }

  async function loadList() {
    const data = await api("/api/admin/support/threads");
    st.threads = data.threads || [];
    const unreadThreads = data.unreadThreads || 0;
    if (lastUnreadThreads !== null && unreadThreads > lastUnreadThreads) beep();
    else if (lastUnreadThreads !== null && (data.unread || 0) > st.unread) beep();
    lastUnreadThreads = unreadThreads;
    st.unread = data.unread || 0;
  }

  async function loadThread(full) {
    if (!st.openId) return;
    const q = !full && st.last ? "?since=" + encodeURIComponent(st.last) : "";
    const data = await api("/api/admin/support/threads/" + encodeURIComponent(st.openId) + q);
    if (full) { st.messages = []; st.ids = new Set(); st.last = ""; }
    st.thread = data.thread;
    let addedMember = false;
    for (const m of data.messages || []) {
      if (st.ids.has(m.id)) continue;
      st.ids.add(m.id);
      st.messages.push(m);
      if (m.sender === "member" && !full) addedMember = true;
    }
    st.messages.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
    const lastMsg = st.messages[st.messages.length - 1];
    st.last = lastMsg ? lastMsg.createdAt : "";
    if (addedMember) beep();
  }

  let timer = null;
  async function tick() {
    try {
      await loadList();
      if (st.openId) await loadThread(false);
      render();
    } catch (err) {
      st.status = err.message;
    }
    clearTimeout(timer);
    timer = setTimeout(tick, document.hidden ? 20000 : 4000);
  }

  main.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-cs-admin]");
    if (!btn) return;
    const act = btn.dataset.csAdmin;
    try {
      if (act === "open") {
        st.openId = btn.dataset.id;
        st.status = "";
        await loadThread(true);
        history.replaceState(null, "", "#cs=" + st.openId);
      } else if (act === "back") {
        st.openId = "";
        st.thread = null;
        history.replaceState(null, "", location.pathname);
        await loadList();
      } else if (act === "resolve" || act === "reopen") {
        await api("/api/admin/support/threads/" + encodeURIComponent(st.openId) + "/status", { method: "POST", body: JSON.stringify({ status: act === "resolve" ? "resolved" : "open" }) });
        st.status = act === "resolve" ? "已標記為已解決" : "已重新開啟";
        await loadThread(true);
        await loadList();
      } else if (act === "filter") {
        st.filter = btn.dataset.f;
      } else if (act === "save-settings") {
        const line = document.getElementById("adm-cs-line").value;
        const telegram = document.getElementById("adm-cs-tg").value;
        try {
          st.settings = await api("/api/admin/support/settings", { method: "PUT", body: JSON.stringify({ line, telegram }) });
          st.settingsStatus = "已儲存";
        } catch (err) { st.settingsStatus = err.message; }
      } else if (act === "push-on") {
        await enablePush();
      } else if (act === "push-test") {
        const r = await api("/api/admin/support/push/test", { method: "POST", body: "{}" });
        st.pushStatus = r.sent ? "已送出測試通知（" + r.sent + " 台裝置）" : "沒有已開啟通知的裝置，請先按「開啟通知」";
      }
    } catch (err) { st.status = err.message; }
    render();
  });

  main.addEventListener("submit", async (e) => {
    if (e.target.id !== "adm-cs-form") return;
    e.preventDefault();
    const input = document.getElementById("adm-cs-input");
    const body = input.value.trim();
    if (!body) return;
    try {
      await api("/api/admin/support/threads/" + encodeURIComponent(st.openId) + "/messages", { method: "POST", body: JSON.stringify({ body }) });
      input.value = "";
      st.status = "";
      await loadThread(false);
      await loadList();
    } catch (err) { st.status = err.message; }
    render();
    const nb = document.getElementById("adm-cs-body");
    if (nb) nb.scrollTop = nb.scrollHeight;
  });

  function b64ToBytes(b64) {
    const pad = "=".repeat((4 - (b64.length % 4)) % 4);
    const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(raw, (c) => c.charCodeAt(0));
  }

  async function enablePush() {
    const standalone = window.navigator.standalone === true || (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches);
    const isiOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      st.pushStatus = isiOS && !standalone ? "請先加入主畫面，再從主畫面圖示打開這一頁，才能開啟通知。" : "這個瀏覽器不支援網頁推播。";
      return;
    }
    try {
      const info = await api("/api/admin/support/push");
      if (!info.enabled) { st.pushStatus = "伺服器推播金鑰尚未設定。"; return; }
      const reg = await navigator.serviceWorker.register("/admin/sw.js", { scope: "/admin" });
      await navigator.serviceWorker.ready;
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { st.pushStatus = "沒有允許通知。"; return; }
      let sub = await reg.pushManager.getSubscription();
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(info.publicKey) });
      await api("/api/admin/support/push", { method: "POST", body: JSON.stringify({ subscription: sub.toJSON() }) });
      st.push = { enabled: true, subscribed: true };
      st.pushStatus = "已開啟通知。";
    } catch (err) {
      st.pushStatus = "開啟通知失敗：" + (err && err.message ? err.message : err);
    }
  }

  async function initPushState() {
    try {
      const info = await api("/api/admin/support/push");
      let subscribed = false;
      if ("serviceWorker" in navigator) {
        const reg = await navigator.serviceWorker.getRegistration("/admin");
        const sub = reg && (await reg.pushManager.getSubscription());
        subscribed = Boolean(sub);
      }
      st.push = { enabled: info.enabled, subscribed };
    } catch {}
  }

  const observer = new MutationObserver(() => { if (!document.getElementById("adm-cs") && host()) render(); });
  observer.observe(main, { childList: true });

  (async () => {
    const hash = /^#cs(?:=([a-f0-9]+))?/.exec(location.hash);
    try {
      st.settings = await api("/api/admin/support/settings");
      await initPushState();
      await loadList();
      if (hash && hash[1] && st.threads.some((t) => t.id === hash[1])) { st.openId = hash[1]; await loadThread(true); }
    } catch (err) { st.status = err.message; }
    render();
    timer = setTimeout(tick, 4000);
  })();
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { clearTimeout(timer); tick(); } });
})();
