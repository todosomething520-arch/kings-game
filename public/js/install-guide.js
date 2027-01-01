(() => {
  const KEY = "a2hs-dismissed-v1";
  const WEEK = 7 * 24 * 60 * 60 * 1000;
  const ua = navigator.userAgent || "";
  const ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  const android = /Android/i.test(ua);
  const inApp = /Line\/|FBAN|FBAV|FB_IAB|FBIOS|Instagram|MicroMessenger|TikTok|musical_ly|Twitter|Telegram/i.test(ua);
  const display = window.matchMedia ? window.matchMedia("(display-mode: standalone)") : null;
  let deferred = null;
  let installed = false;
  let dismissedUntil = 0;
  let ready = false;
  let sheetOpen = false;
  let root, banner, sheet, icon;

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e;
  });
  window.addEventListener("appinstalled", () => {
    installed = true;
    deferred = null;
    sheetOpen = false;
    update();
  });

  function isInstalled() {
    return installed || Boolean(display && display.matches) || navigator.standalone === true;
  }
  function dismissed() {
    let saved = 0;
    try { saved = Number(localStorage.getItem(KEY)) || 0; } catch {}
    return Math.max(saved, dismissedUntil) > Date.now();
  }
  function dismiss() {
    dismissedUntil = Date.now() + WEEK;
    try { localStorage.setItem(KEY, String(dismissedUntil)); } catch {}
    sheetOpen = false;
    update();
  }

  const shareIcon = '<svg class="a2hs-share" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="分享"><path d="M12 15V3m0 0L8 7m4-4 4 4"/><path d="M8 10H6a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1h-2"/></svg>';

  function iconSource() {
    const apple = document.querySelector('link[rel~="apple-touch-icon"]');
    return (apple && apple.getAttribute("href")) || "/favicon-32.png?v=3";
  }

  function steps(items) {
    return '<ol class="a2hs-steps">' + items.map((item, i) =>
      '<li><span class="a2hs-num" aria-hidden="true">' + (i + 1) + '</span><span>' + item + '</span></li>'
    ).join("") + '</ol>';
  }

  function sheetContent() {
    if (inApp) {
      const instruction = ios
        ? (/Line\//i.test(ua)
          ? '點右下角或右上角的 ⋯ 選單或分享選單，選擇「用 Safari 開啟」。'
          : '點選單或分享按鈕，選擇「用 Safari 開啟」或「在外部瀏覽器開啟」。')
        : '點右上角的 ⋯ 或 ⋮ 選單，選擇「用 Chrome 開啟」或「在外部瀏覽器開啟」。';
      return '<p class="a2hs-note">這裡無法直接加到主畫面，請先用 ' + (ios ? "Safari" : android ? "Chrome" : "Safari 或 Chrome") + ' 開啟這個網頁。</p>'
        + steps([instruction, '也可以點下方「複製網址」，貼到 ' + (ios ? "Safari" : "Chrome") + ' 開啟。'])
        + '<button type="button" class="a2hs-copy" data-a2hs-copy>複製網址</button>'
        + '<div class="a2hs-status" role="status" aria-live="polite"></div>';
    }
    if (ios) {
      return steps(['點擊底部的 分享按鈕 ' + shareIcon, '選擇「加入主畫面」', '點擊「新增」即完成！'])
        + '<div class="a2hs-arrow" aria-label="分享按鈕在 Safari 底部工具列"><span aria-hidden="true">↓</span></div>';
    }
    if (android) {
      return steps(['點擊瀏覽器右上角的 ⋮ 選單', '選擇「加到主畫面」或「安裝應用程式」', '點擊「安裝」或「新增」即完成！']);
    }
    return steps([
      '在 iPhone 上用 Safari 開啟，點擊分享按鈕，選擇「加入主畫面」。',
      '在 Android 手機上用 Chrome 開啟，點擊 ⋮ 選單，選擇「安裝應用程式」或「加到主畫面」。'
    ]) + '<button type="button" class="a2hs-copy" data-a2hs-copy>複製網址</button><div class="a2hs-status" role="status" aria-live="polite"></div>';
  }

  async function copyUrl() {
    const url = location.href;
    let copied = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(url);
        copied = true;
      }
    } catch {}
    if (!copied) {
      const area = document.createElement("textarea");
      area.value = url;
      area.setAttribute("readonly", "");
      area.className = "a2hs-copy-area";
      sheet.querySelector(".a2hs-sheet").appendChild(area);
      area.select();
      try { copied = document.execCommand("copy"); } catch {}
      area.remove();
    }
    const status = sheet.querySelector(".a2hs-status");
    if (copied) status.textContent = "已複製網址";
    else {
      status.textContent = "請長按下方網址複製：";
      const input = document.createElement("input");
      input.className = "a2hs-url";
      input.readOnly = true;
      input.value = url;
      input.setAttribute("aria-label", "網址");
      status.appendChild(input);
      input.focus();
      input.select();
    }
  }

  function openSheet() {
    sheet.querySelector(".a2hs-content").innerHTML = sheetContent();
    const arrow = sheet.querySelector(".a2hs-arrow");
    sheet.querySelectorAll(".a2hs-sheet > .a2hs-arrow").forEach((el) => el.remove());
    if (arrow) sheet.querySelector("[data-a2hs-done]").after(arrow);
    sheetOpen = true;
    update();
    sheet.querySelector("[data-a2hs-done]").focus({ preventScroll: true });
  }

  async function install() {
    if (!inApp && android && deferred) {
      const event = deferred;
      deferred = null;
      try {
        await event.prompt();
        const choice = await event.userChoice;
        if (choice && choice.outcome === "accepted") {
          installed = true;
          update();
        } else {
          dismiss();
        }
      } catch {
        openSheet();
      }
      return;
    }
    openSheet();
  }

  function update() {
    if (!ready) return;
    const home = location.pathname === "/" && Boolean(document.querySelector('#view [data-testid="party-lobby"]'));
    const modal = document.getElementById("modal-root");
    const cs = document.getElementById("cs-panel");
    const otherOpen = (modal && !modal.hidden) || (cs && !cs.hidden);
    const eligible = home && !isInstalled() && !dismissed();
    if (!eligible || otherOpen) sheetOpen = false;
    const visible = eligible && !otherOpen;

    root.hidden = !visible;
    banner.hidden = !visible || sheetOpen;
    sheet.hidden = !visible || !sheetOpen;
    document.body.classList.toggle("a2hs-active", visible);
    if (!visible) return;

    const src = iconSource();
    if (icon.getAttribute("src") !== src) icon.setAttribute("src", src);

    // Keep clear of any sticky bottom action bar on the home page.
    let offset = 0;
    for (const dock of document.querySelectorAll("#view .dock")) {
      const rect = dock.getBoundingClientRect();
      if (rect.height && rect.bottom > window.innerHeight - rect.height - 8 && rect.top < window.innerHeight) {
        offset = Math.max(offset, window.innerHeight - rect.top);
      }
    }
    banner.style.bottom = offset ? Math.ceil(offset + 8) + "px" : "";
    if (!sheetOpen) {
      const pad = Math.ceil(banner.offsetHeight + offset + 24) + "px";
      if (document.documentElement.style.getPropertyValue("--a2hs-space") !== pad)
        document.documentElement.style.setProperty("--a2hs-space", pad);
    }
  }

  function init() {
    root = document.createElement("div");
    root.id = "a2hs-root";
    root.hidden = true;
    root.innerHTML =
      '<aside class="a2hs-banner" aria-label="加到主畫面" data-testid="a2hs-banner" hidden>'
      + '<img class="a2hs-icon" data-testid="a2hs-icon" width="44" height="44" alt="" />'
      + '<div class="a2hs-text"><strong>加到主畫面</strong><span>像 App 一樣快速開啟 <span class="a2hs-brand">OB-PARTY GAME</span></span></div>'
      + '<button type="button" class="a2hs-install" data-testid="a2hs-install">安裝</button>'
      + '<button type="button" class="a2hs-close" data-testid="a2hs-close" aria-label="關閉加到主畫面提示">✕</button>'
      + '</aside>'
      + '<div class="a2hs-sheet-wrap" hidden><section class="a2hs-sheet" role="dialog" aria-modal="false" aria-labelledby="a2hs-title" data-testid="a2hs-sheet">'
      + '<div class="a2hs-handle" aria-hidden="true"></div>'
      + '<h2 id="a2hs-title">將 OB-PARTY GAME 加到主畫面</h2>'
      + '<div class="a2hs-content"></div>'
      + '<button type="button" class="a2hs-done" data-a2hs-done data-testid="a2hs-done">我知道了</button>'
      + '</section></div>';
    document.body.appendChild(root);
    banner = root.querySelector(".a2hs-banner");
    sheet = root.querySelector(".a2hs-sheet-wrap");
    icon = root.querySelector(".a2hs-icon");
    icon.onerror = () => { icon.onerror = null; icon.src = "/favicon-32.png?v=3"; };


    root.addEventListener("click", (e) => {
      if (e.target.closest(".a2hs-install")) install();
      else if (e.target.closest(".a2hs-close, [data-a2hs-done]")) dismiss();
      else if (e.target.closest("[data-a2hs-copy]")) copyUrl();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && sheetOpen) dismiss();
    });
    ready = true;
    let queued = false;
    const observer = new MutationObserver(() => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; update(); });
    });
    const view = document.getElementById("view");
    if (view) observer.observe(view, { childList: true });
    const modal = document.getElementById("modal-root");
    if (modal) observer.observe(modal, { attributes: true, attributeFilter: ["hidden"] });
    observeSupport();
    window.addEventListener("popstate", update);
    window.addEventListener("pageshow", update);
    window.addEventListener("storage", (e) => { if (e.key === KEY) update(); });
    if (display && display.addEventListener) display.addEventListener("change", update);
    update();
  }

  function observeSupport() {
    let observed = null;
    const obs = new MutationObserver(() => {
      const cs = document.getElementById("cs-panel");
      if (cs && cs !== observed) {
        observed = cs;
        obs.observe(cs, { attributes: true, attributeFilter: ["hidden"] });
      }
      update();
    });
    obs.observe(document.body, { childList: true });
    const cs = document.getElementById("cs-panel");
    if (cs) {
      observed = cs;
      obs.observe(cs, { attributes: true, attributeFilter: ["hidden"] });
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
