// 客服: lightweight chat panel (站內聊天 + LINE / Telegram links). Loaded on every game page.
(() => {
  const EMAIL = "support@ob-taiwan.com";
  const state = { open: false, config: null, loggedIn: false, messages: [], ids: new Set(), last: "", timer: null, unread: 0, sending: false, pollFails: 0 };
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $ = (id) => document.getElementById(id);

  async function api(url, opts = {}) {
    const res = await fetch(url, { credentials: "same-origin", ...opts, headers: { ...(opts.body ? { "content-type": "application/json" } : {}) } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { const err = new Error(data.error || "發生錯誤"); err.status = res.status; err.login = data.login; throw err; }
    return data;
  }

  function buttons() { return [...document.querySelectorAll("[data-cs-open]")]; }
  function setBadge(n) {
    state.unread = n;
    for (const b of buttons()) {
      let badge = b.querySelector(".cs-badge");
      if (n > 0) {
        if (!badge) { badge = document.createElement("span"); badge.className = "cs-badge"; b.appendChild(badge); }
        badge.textContent = n > 99 ? "99+" : String(n);
        b.setAttribute("aria-label", "客服，有 " + n + " 則新回覆");
      } else {
        if (badge) badge.remove();
        b.setAttribute("aria-label", "客服");
      }
    }
  }

  function ensureHomeEntry() {
    const lobby = document.querySelector('[data-testid="party-lobby"]');
    if (!lobby || lobby.querySelector("[data-cs-home]")) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "cs-home-entry";
    btn.dataset.csOpen = "1";
    btn.dataset.csHome = "1";
    btn.dataset.testid = "cs-home";
    btn.innerHTML = '<span aria-hidden="true">💬</span> 客服 <small>有問題？站內聊天、LINE、Telegram 都可以找我們</small>';
    lobby.appendChild(btn);
    setBadge(state.unread);
  }

  function panel() { return $("cs-panel"); }

  function buildPanel() {
    if (panel()) return;
    const root = document.createElement("div");
    root.id = "cs-panel";
    root.className = "cs-panel";
    root.hidden = true;
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-label", "客服");
    root.innerHTML = '<div class="cs-head"><strong>客服</strong><div class="cs-tabs" role="tablist">'
      + '<button type="button" class="cs-tab is-active" data-cs-tab="chat" data-testid="cs-tab-chat">站內聊天</button>'
      + '<a class="cs-tab cs-ext" data-cs-tab="line" data-testid="cs-line" target="_blank" rel="noopener" hidden>LINE 客服</a>'
      + '<a class="cs-tab cs-ext" data-cs-tab="telegram" data-testid="cs-telegram" target="_blank" rel="noopener" hidden>Telegram 客服</a>'
      + '</div><button type="button" class="cs-close" data-cs-close aria-label="關閉客服">✕</button></div>'
      + '<div class="cs-body" id="cs-body" data-testid="cs-body"></div>'
      + '<form class="cs-form" id="cs-form"><textarea id="cs-input" maxlength="500" rows="1" placeholder="輸入訊息…" aria-label="訊息" data-testid="cs-input"></textarea>'
      + '<button type="submit" class="cs-send" data-testid="cs-send">送出</button></form>'
      + '<p class="cs-mail">也可以寄信：<a href="mailto:' + EMAIL + '">' + EMAIL + '</a></p>'
      + '<p class="cs-status" id="cs-status" role="status"></p>';
    document.body.appendChild(root);
    root.querySelector("[data-cs-close]").addEventListener("click", close);
    root.querySelector("#cs-form").addEventListener("submit", send);
    const input = root.querySelector("#cs-input");
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(e); }
    });
  }

  function status(text, error) {
    const el = $("cs-status");
    if (!el) return;
    el.textContent = text || "";
    el.classList.toggle("is-error", Boolean(error));
  }

  function timeLabel(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleString("zh-TW", { timeZone: "Asia/Taipei", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
  }

  function renderBody() {
    const body = $("cs-body");
    if (!body) return;
    const form = $("cs-form");
    if (!state.loggedIn) {
      form.hidden = true;
      body.innerHTML = '<div class="cs-login"><p>登入後就能在這裡直接和客服聊天，客服回覆後「客服」按鈕會顯示提醒。</p><a class="cs-login-btn" href="/login" data-testid="cs-login">前往登入</a></div>';
      return;
    }
    form.hidden = false;
    const nearBottom = body.scrollHeight - body.scrollTop - body.clientHeight < 60;
    const html = state.messages.length
      ? state.messages.map((m) => '<div class="cs-msg ' + (m.sender === "admin" ? "from-admin" : "from-me") + '"><div class="cs-bubble">' + esc(m.body).replace(/\n/g, "<br>") + '</div><small>' + (m.sender === "admin" ? "客服 · " : "") + esc(timeLabel(m.createdAt)) + "</small></div>").join("")
      : '<p class="cs-empty">嗨！有任何問題都可以直接留言，客服看到後會回覆你。</p>';
    if (body.dataset.sig !== html) {
      body.innerHTML = html;
      body.dataset.sig = html;
      if (nearBottom || !body.dataset.seen) body.scrollTop = body.scrollHeight;
      body.dataset.seen = "1";
    }
  }

  function applyConfig(cfg) {
    state.config = cfg;
    state.loggedIn = Boolean(cfg.loggedIn);
    const p = panel();
    if (!p) return;
    const line = p.querySelector('[data-cs-tab="line"]');
    const tg = p.querySelector('[data-cs-tab="telegram"]');
    line.hidden = !cfg.lineUrl;
    if (cfg.lineUrl) line.href = cfg.lineUrl;
    tg.hidden = !cfg.telegramUrl;
    if (cfg.telegramUrl) tg.href = cfg.telegramUrl;
  }

  async function loadConfig() {
    try { applyConfig(await api("/api/support/config")); } catch {}
  }

  function merge(list) {
    let added = false;
    for (const m of list || []) {
      const key = m.id || (m.createdAt + "|" + m.sender + "|" + m.body);
      if (state.ids.has(key)) continue;
      state.ids.add(key);
      state.messages.push(m);
      added = true;
    }
    if (added) {
      state.messages.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
      const lastMsg = state.messages[state.messages.length - 1];
      if (lastMsg) state.last = lastMsg.createdAt;
    }
    return added;
  }

  async function poll(full) {
    if (!state.open || !state.loggedIn) return;
    try {
      const q = !full && state.last ? "?since=" + encodeURIComponent(state.last) : "";
      const data = await api("/api/support/thread" + q);
      if (full) { state.messages = []; state.ids = new Set(); state.last = ""; }
      merge(data.messages);
      state.pollFails = 0;
      renderBody();
      setBadge(0);
    } catch (err) {
      state.pollFails++;
      if (err.status === 401) { state.loggedIn = false; renderBody(); }
      else if (state.pollFails > 2) status(err.message, true);
    }
  }

  function schedule() {
    clearTimeout(state.timer);
    if (!state.open) return;
    const delay = document.hidden ? 20000 : 4000;
    state.timer = setTimeout(async () => { await poll(false); schedule(); }, delay);
  }

  async function open() {
    buildPanel();
    state.open = true;
    panel().hidden = false;
    document.body.classList.add("cs-open");
    status("");
    await loadConfig();
    renderBody();
    await poll(true);
    schedule();
  }

  function close() {
    state.open = false;
    clearTimeout(state.timer);
    if (panel()) panel().hidden = true;
    document.body.classList.remove("cs-open");
    refreshUnread();
  }

  async function send(e) {
    e.preventDefault();
    if (state.sending) return;
    const input = $("cs-input");
    const body = input.value.trim();
    if (!body) return;
    if ([...body].length > 500) { status("訊息最多 500 字", true); return; }
    state.sending = true;
    status("傳送中…");
    try {
      await api("/api/support/messages", { method: "POST", body: JSON.stringify({ body }) });
      input.value = "";
      status("");
      await poll(false);
      const b = $("cs-body");
      if (b) b.scrollTop = b.scrollHeight;
    } catch (err) {
      status(err.message, true);
      if (err.status === 401) { state.loggedIn = false; renderBody(); }
    } finally {
      state.sending = false;
    }
  }

  async function refreshUnread() {
    if (state.open && !document.hidden) return;
    try {
      const data = await api("/api/support/unread");
      setBadge(data.unread || 0);
    } catch {}
  }

  document.addEventListener("click", (e) => {
    const opener = e.target.closest("[data-cs-open]");
    if (opener) { e.preventDefault(); open(); }
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && state.open) close(); });
  document.addEventListener("visibilitychange", () => {
    if (state.open) { if (!document.hidden) poll(false); schedule(); }
    else if (!document.hidden) refreshUnread();
  });

  const view = document.getElementById("view");
  if (view) new MutationObserver(ensureHomeEntry).observe(view, { childList: true, subtree: true });
  ensureHomeEntry();
  loadConfig();
  refreshUnread();
  setInterval(() => { if (!document.hidden) refreshUnread(); }, 30000);
})();
