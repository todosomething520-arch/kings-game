// Anonymous usage statistics. Stores only a random visitor id; no personal data.
(() => {
  const KEY = "ob-party-visitor-id";
  const re = /^[a-f0-9]{32}$/;
  let visitor = "";
  try { visitor = localStorage.getItem(KEY) || ""; } catch {}
  if (!re.test(visitor)) {
    const bytes = new Uint8Array(16);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(bytes);
    else for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
    visitor = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    try { localStorage.setItem(KEY, visitor); } catch {}
  }
  function post(url, extra) {
    try {
      fetch(url, {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ visitor, ...extra }),
        keepalive: true,
      }).catch(() => {});
    } catch {}
  }
  let lastBeat = 0;
  let timer = null;
  function beat() {
    clearTimeout(timer);
    timer = null;
    if (document.visibilityState !== "visible") return;
    lastBeat = Date.now();
    post("/api/stats/heartbeat", {});
    timer = setTimeout(beat, 60000);
  }
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") {
      clearTimeout(timer);
      timer = null;
      return;
    }
    if (timer) return;
    const wait = 60000 - (Date.now() - lastBeat);
    if (wait <= 0) beat();
    else timer = setTimeout(beat, wait);
  });
  window.addEventListener("pageshow", (e) => {
    if (e.persisted && !timer && document.visibilityState === "visible") beat();
  });
  window.OBStats = {
    visitor() { return visitor; },
    play(game, options) {
      post("/api/stats/play", { game });
      try { if (!(options && options.existingSession)) window.OBPlaytime?.started(game); } catch {}
    },
    // Send a heartbeat right away after login so the member is counted as active.
    refresh() {
      if (document.visibilityState === "visible") beat();
    },
  };
  beat();
})();
