// Per-account game time. Only visible game screens count; time after five idle minutes is excluded.
(() => {
  const IDLE = 5 * 60000, DAY = 86400000;
  const dayOf = (t) => new Date(t + 8 * 3600000).toISOString().slice(0, 10);
  let provider = null, session = "", counting = false, account = "";
  let previous = Date.now(), interaction = previous, timer = null, inflight = null, exited = false;
  let pending = new Map();
  const batches = [];

  const visible = () => !exited && document.visibilityState === "visible";
  function randomId() {
    const a = new Uint8Array(16);
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(a);
    else for (let i = 0; i < 16; i++) a[i] = Math.floor(Math.random() * 256);
    return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
  }
  function add(game, t, ms, sessions = 0, day = dayOf(t)) {
    if (!ms && !sessions) return;
    const key = account + "|" + day + "|" + game;
    const e = pending.get(key) || { account, game, day, ms: 0, sessions: 0, last: t };
    e.ms += ms;
    e.sessions += sessions;
    e.last = Math.max(e.last, t);
    pending.set(key, e);
  }
  function accumulate() {
    const t = Date.now();
    if (t < previous) {
      previous = t;
      interaction = Math.min(interaction, t);
      return t;
    }
    if (session && counting && visible()) {
      let a = previous;
      const end = Math.min(t, interaction + IDLE);
      while (a < end) {
        const midnight = Date.parse(dayOf(a) + "T00:00:00+08:00") + DAY;
        const b = Math.min(end, midnight);
        add(session, b, b - a, 0, dayOf(a));
        a = b;
      }
    }
    previous = t;
    return t;
  }
  function sync() {
    if (!provider) return;
    try {
      const now = accumulate();
      const screen = provider() || {};
      const nextAccount = String(screen.account || "");
      let next = screen.game || "";
      let active = Boolean(next);
      if (screen.pause && session) {
        next = session;
        active = false;
      }
      if (nextAccount !== account) {
        const oldHadData = pending.size > 0;
        account = nextAccount;
        session = "";
        counting = false;
        if (oldHadData) seal();
      }
      if (next !== session) {
        const left = Boolean(session);
        session = next;
        counting = active;
        if (next) {
          interaction = now;
          add(next, now, 0, 1);
        }
        if (left) {
          // Send completed sessions, unless a request was just made.
          if (Date.now() - lastSent >= 5000) void flush();
        }
      } else {
        if (active && !counting && now - interaction > IDLE) interaction = now;
        counting = active;
      }
      previous = Date.now();
      schedule();
    } catch { /* Statistics must never interrupt a game. */ }
  }
  function started(game) {
    if (!provider) return;
    try {
      const t = accumulate();
      if (session && session === game && counting) {
        add(game, t, 0, 1);
        interaction = t;
      }
      // A new screen is counted by the following paint.
    } catch {}
  }
  function onInteraction() {
    if (!session) return;
    const t = accumulate();
    if (visible()) interaction = t;
  }

  function seal() {
    if (!pending.size) return;
    const grouped = new Map();
    for (const e of pending.values()) {
      if (!grouped.has(e.account)) grouped.set(e.account, []);
      grouped.get(e.account).push(e);
    }
    pending = new Map();
    for (const [who, list] of grouped) {
      for (let i = 0; i < list.length; i += 20) {
        batches.push({
          id: randomId(), account: who, created: Date.now(),
          entries: list.slice(i, i + 20).map((e) => ({ game: e.game, day: e.day, ms: e.ms, sessions: e.sessions, last: e.last })),
        });
      }
    }
    while (batches.length > 60) batches.shift();
  }
  function body(batch) {
    return JSON.stringify({
      visitor: window.OBStats ? OBStats.visitor() : "",
      id: batch.id, account: batch.account, entries: batch.entries, sentAt: Date.now(),
    });
  }
  let lastSent = 0;
  function remove(batch) {
    const i = batches.indexOf(batch);
    if (i >= 0) batches.splice(i, 1);
  }
  function flush(unloading = false) {
    try {
      accumulate();
      seal();
      while (batches.length && Date.now() - batches[0].created > 7 * DAY) batches.shift();
      if (!batches.length) { schedule(); return Promise.resolve(); }
      lastSent = Date.now();
      if (unloading) {
        for (const batch of batches) {
          let sent = false;
          try {
            sent = Boolean(navigator.sendBeacon && navigator.sendBeacon("/api/stats/playtime", new Blob([body(batch)], { type: "application/json" })));
          } catch {}
          if (!sent) {
            try {
              fetch("/api/stats/playtime", {
                method: "POST", credentials: "same-origin", keepalive: true,
                headers: { "content-type": "application/json" }, body: body(batch),
              }).then((r) => { if (r.ok) remove(batch); }).catch(() => {});
            } catch {}
          }
          // Keep the immutable batch in case this page returns from the back/forward cache.
          // The server ignores a batch id it has already stored.
        }
        return Promise.resolve();
      }
      if (inflight) return inflight;
      inflight = (async () => {
        while (batches.length) {
          const batch = batches[0];
          try {
            const r = await fetch("/api/stats/playtime", {
              method: "POST", credentials: "same-origin", keepalive: true,
              headers: { "content-type": "application/json" }, body: body(batch),
            });
            if (r.ok || (r.status >= 400 && r.status < 500 && r.status !== 408 && r.status !== 429)) remove(batch);
            else break;
          } catch { break; }
        }
      })().finally(() => {
        inflight = null;
        schedule();
      });
      schedule();
      return inflight;
    } catch { return Promise.resolve(); }
  }
  function schedule() {
    const needed = document.visibilityState === "visible" && !exited && (Boolean(session) || pending.size > 0 || batches.length > 0);
    if (needed && !timer) {
      timer = setInterval(() => { sync(); void flush(); }, 60000);
    } else if (!needed && timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  for (const type of ["pointerdown", "pointermove", "keydown", "touchstart", "wheel", "input"]) {
    document.addEventListener(type, onInteraction, { passive: true, capture: true });
  }
  document.addEventListener("scroll", onInteraction, { passive: true, capture: true });

  document.addEventListener("visibilitychange", () => {
    const t = Date.now();
    if (document.visibilityState !== "visible") {
      // The new state is already hidden, so restore counting for the interval before the change.
      const was = counting;
      if (session && was) {
        counting = false;
        accountHiddenInterval(t);
      }
      previous = t;
      void flush(true);
    } else {
      previous = t;
      interaction = t;
      sync();
    }
    schedule();
  });
  function accountHiddenInterval(t) {
    // Calculate the final visible interval directly.
    let a = previous;
    const end = Math.min(t, interaction + IDLE);
    while (a < end) {
      const midnight = Date.parse(dayOf(a) + "T00:00:00+08:00") + DAY;
      const b = Math.min(end, midnight);
      add(session, b, b - a, 0, dayOf(a));
      a = b;
    }
    previous = Math.max(previous, t);
    counting = true;
  }
  window.addEventListener("pagehide", () => {
    const t = Date.now();
    if (!exited) {
      if (session && counting && document.visibilityState === "visible") accumulate();
      else if (session && counting) {
        // The visibility handler has already recorded the interval if the page was hidden earlier.
        previous = t;
      }
    }
    previous = t;
    void flush(true);
    exited = true;
    schedule();
  });
  window.addEventListener("pageshow", (e) => {
    if (!e.persisted) return;
    exited = false;
    previous = Date.now();
    interaction = previous;
    sync();
    schedule();
  });

  window.OBPlaytime = {
    attach(fn) { provider = fn; sync(); },
    sync, started, flush,
    async beforeLogout() {
      if (!provider) return;
      accumulate();
      session = "";
      counting = false;
      const send = async () => {
        if (inflight) await inflight;
        await flush();
      };
      await Promise.race([send(), new Promise((r) => setTimeout(r, 1500))]);
    },
  };
  if (window.App && window.App.playtimeScreen) window.OBPlaytime.attach(window.App.playtimeScreen);
})();
