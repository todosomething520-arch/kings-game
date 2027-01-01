// Lightweight notice when the server is running a newer build.
(() => {
  const meta = document.querySelector('meta[name="app-build"]');
  const current = meta ? meta.content : "";
  if (!current) return;
  const DISMISS_KEY = "party-update-dismissed-v1";
  const PENDING_KEY = "party-update-pending-v1";
  const FALLBACK = "若還是舊畫面：把 App 從多工畫面滑掉再重開";
  let latest = "";
  let dismissed = "";
  let checking = false;
  let updating = false;
  let failed = false;
  let banner = null;
  let lastCheck = 0;

  try {
    dismissed = sessionStorage.getItem(DISMISS_KEY) || "";
    const pending = JSON.parse(sessionStorage.getItem(PENDING_KEY) || "null");
    sessionStorage.removeItem(PENDING_KEY);
    if (pending && pending.target && pending.target !== current && Date.now() - pending.at < 120000) {
      latest = pending.target;
      failed = true;
      dismissed = "";
    }
  } catch { /* storage unavailable */ }

  function onMenu() {
    return Boolean(document.querySelector('#view [data-testid="party-lobby"], #view [data-testid^="shell-menu-"], #view [data-testid="tod-lobby"], #view [data-testid="fly-lobby"], #view [data-testid="bald-lobby"], #view [data-testid="lobby"]'));
  }
  function inGame() {
    const mode = document.body.dataset.mode || "";
    if (document.body.classList.contains("pm-playing")) return true;
    return ["solo", "online", "tod-solo", "tod-online", "fly-solo", "fly-online"].includes(mode)
      || (mode.startsWith("bald") && window.Bald && Bald.screen !== "lobby");
  }

  function render() {
    if (!document.body) return;
    const available = Boolean(latest && latest !== current && latest !== dismissed);
    let dot = document.getElementById("site-update-dot");
    const showBanner = available && (onMenu() || (failed && !inGame()));
    const showDot = available && !showBanner;

    if (showDot) {
      const header = document.querySelector(".topbar");
      const parent = document.body.classList.contains("pm-playing")
        ? (document.getElementById("pm-play-chrome") || header)
        : header;
      if (parent) {
        if (!dot) {
          dot = document.createElement("span");
          dot.id = "site-update-dot";
          dot.setAttribute("role", "img");
          dot.setAttribute("aria-label", "有新版本上線了");
          dot.setAttribute("data-testid", "site-update-dot");
          dot.title = "有新版本上線了，回到選單或大廳即可更新";
        }
        if (dot.parentElement !== parent) parent.appendChild(dot);
      }
    } else if (dot) dot.remove();

    if (!showBanner) {
      if (banner) { banner.remove(); banner = null; }
      return;
    }
    const key = latest + ":" + failed + ":" + updating;
    if (banner && banner.dataset.key === key && banner.isConnected) return;
    if (!banner) {
      banner = document.createElement("aside");
      banner.id = "site-update-banner";
      banner.setAttribute("role", "status");
      banner.setAttribute("aria-live", "polite");
      banner.setAttribute("data-testid", "site-update-banner");
      banner.innerHTML = '<strong>🔔 有新版本上線了</strong>'
        + '<p class="site-update-how">點『立即更新』就會重新載入，遊戲進度不會影響你的設定</p>'
        + '<p class="site-update-fallback" data-testid="site-update-fallback" hidden></p>'
        + '<div class="site-update-actions"><button type="button" class="site-update-now" data-testid="site-update-now">立即更新</button>'
        + '<button type="button" class="site-update-later" data-testid="site-update-later">稍後</button></div>';
      banner.querySelector(".site-update-now").addEventListener("click", applyUpdate);
      banner.querySelector(".site-update-later").addEventListener("click", () => {
        dismissed = latest;
        failed = false;
        try { sessionStorage.setItem(DISMISS_KEY, dismissed); } catch { /* ignore */ }
        render();
      });
      document.body.appendChild(banner);
    }
    banner.dataset.key = key;
    const fallback = banner.querySelector(".site-update-fallback");
    fallback.hidden = !failed;
    fallback.textContent = failed ? FALLBACK : "";
    banner.querySelector(".site-update-now").disabled = updating;
  }

  async function check(force = false) {
    if (checking || document.hidden) return;
    if (!force && Date.now() - lastCheck < 1000) return;
    checking = true;
    lastCheck = Date.now();
    try {
      const res = await fetch("/version.json?t=" + Date.now(), { cache: "no-store", credentials: "same-origin" });
      if (!res.ok) return;
      const data = await res.json();
      if (data && typeof data.build === "string" && data.build) {
        latest = data.build;
        render();
      }
    } catch { /* offline: try again later */ }
    finally { checking = false; }
  }

  const timeout = (promise, ms) => Promise.race([
    Promise.resolve(promise).catch(() => null),
    new Promise((resolve) => setTimeout(() => resolve(null), ms)),
  ]);

  function showFallback() {
    updating = false;
    failed = true;
    dismissed = "";
    render();
  }

  async function applyUpdate() {
    if (updating) return;
    updating = true;
    render();
    const target = latest;
    try {
      if ("serviceWorker" in navigator) {
        const regs = await timeout(navigator.serviceWorker.getRegistrations(), 2000) || [];
        await Promise.all(regs.map(async (reg) => {
          await timeout(reg.update(), 2500);
          const waiting = reg.waiting || (reg.installing && reg.installing.state === "installed" ? reg.installing : null);
          if (waiting) waiting.postMessage({ type: "SKIP_WAITING" });
          if (reg.active) reg.active.postMessage({ type: "SKIP_WAITING" });
        }));
        if (regs.length) await new Promise((r) => setTimeout(r, 200));
      }

      const next = new URL(window.location.href);
      next.searchParams.set("_v", target + "-" + Date.now());
      // Refresh cached same-origin scripts and styles before loading the new page.
      const assets = [...document.querySelectorAll("script[src], link[rel='stylesheet'][href]")]
        .map((el) => new URL(el.src || el.href, window.location.href).href)
        .filter((href, i, all) => new URL(href).origin === window.location.origin && all.indexOf(href) === i);
      await timeout(Promise.all([next.href, ...assets].map((href) => fetch(href, { cache: "reload", credentials: "same-origin" }))), 5000);
      try { sessionStorage.setItem(PENDING_KEY, JSON.stringify({ target, at: Date.now() })); } catch { /* ignore */ }
      window.location.replace(next.href);
      setTimeout(showFallback, 6000);
    } catch {
      showFallback();
    }
  }

  function init() {
    // Remove the cache-busting parameter from the visible URL after a successful update.
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has("_v")) {
        url.searchParams.delete("_v");
        window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
      }
    } catch { /* ignore */ }
    render();
    check(true);
    const observer = new MutationObserver(render);
    observer.observe(document.body, { attributes: true, attributeFilter: ["data-mode", "class"] });
    const view = document.getElementById("view");
    if (view) observer.observe(view, { childList: true, subtree: true });

    setInterval(() => { if (!document.hidden) check(true); }, 5 * 60 * 1000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) check(); });
    window.addEventListener("pageshow", () => check());
    window.addEventListener("online", () => check());
  }

  window.SiteUpdate = { check };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
