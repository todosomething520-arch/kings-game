// Official content set from /admin. Loaded once on page load; code defaults stay as fallback.
(() => {
  const state = { content: { fly: {}, bald: {}, kings: {}, truth: {} }, loaded: false };
  const listeners = [];
  let pendingRepaint = false;
  document.addEventListener("focusout", () => {
    if (!pendingRepaint) return;
    setTimeout(() => {
      const active = document.activeElement;
      if (active && (active.tagName === "TEXTAREA" || active.tagName === "INPUT")) return;
      pendingRepaint = false;
      try { if (window.App && typeof window.App.repaint === "function") window.App.repaint(); } catch { /* ignore */ }
    }, 0);
  });

  function section(name) {
    const s = state.content && state.content[name];
    return s && typeof s === "object" ? s : {};
  }

  // Personal names for the built-in 自訂 slots, stored separately from existing game data.
  const PERSONAL_NAMES_KEY = "party-custom-version-names-v1";
  function personalAllowed(game, id) {
    return (game === "flychess" && (id === "multi-custom" || id === "special-custom")) || (game === "balddice" && id === "custom");
  }
  function readPersonalNames() {
    try {
      const v = JSON.parse(localStorage.getItem(PERSONAL_NAMES_KEY) || "{}");
      return v && typeof v === "object" && !Array.isArray(v) ? v : {};
    } catch { return {}; }
  }
  function personalName(game, id) {
    if (!personalAllowed(game, id)) return "";
    const group = readPersonalNames()[game];
    const v = group && typeof group === "object" ? group[id] : "";
    return typeof v === "string" ? v : "";
  }

  const api = {
    personalName(game, id) { return personalName(game, id); },
    renamePersonal(game, id, value) {
      if (!personalAllowed(game, id)) return false;
      const name = [...String(value ?? "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim()].slice(0, 12).join("");
      if (!name || name === personalName(game, id)) return false;
      const all = readPersonalNames();
      if (!all[game] || typeof all[game] !== "object" || Array.isArray(all[game])) all[game] = {};
      all[game][id] = name;
      try { localStorage.setItem(PERSONAL_NAMES_KEY, JSON.stringify(all)); } catch { return false; }
      applyNames();
      return true;
    },
    get content() { return state.content; },
    get loaded() { return state.loaded; },
    fly(id) { return section("fly")[id] || null; },
    flyName(id) { const own = personalName("flychess", id); if (own) return own; const item = section("fly")[id]; return item && item.name ? item.name : ""; },
    bald(id) { return section("bald")[id] || null; },
    baldName(id) { const own = personalName("balddice", id); if (own) return own; const item = section("bald")[id]; return item && item.name ? item.name : ""; },
    onLoad(fn) { if (state.loaded) fn(); else listeners.push(fn); },
    apply(content) {
      if (content && typeof content === "object") state.content = content;
      state.loaded = true;
      applyDecks();
      applyNames();
      for (const fn of listeners.splice(0)) { try { fn(); } catch { /* ignore */ } }
      try {
        const active = document.activeElement;
        const typing = active && (active.tagName === "TEXTAREA" || active.tagName === "INPUT");
        if (!typing && window.App && typeof window.App.repaint === "function") window.App.repaint();
        else if (typing) pendingRepaint = true;
      } catch { /* ignore */ }
    },
  };

  // 國王遊戲 / 真心話大冒險: official level names and cards replace built-in lists in place.
  function applyDecks() {
    const kings = section("kings");
    const deck = window.DeckCore;
    if (deck && Array.isArray(deck.BUILTIN)) {
      for (const [id, item] of Object.entries(kings)) {
        if (!item) continue;
        if (item.name) {
          const level = deck.LEVELS.find((l) => l.id === id);
          if (level) level.name = item.name;
        }
        if (Array.isArray(item.cards) && item.cards.length) {
          const keep = deck.BUILTIN.filter((row) => row[0] !== id);
          const rows = item.cards.map((text, i) => [id, "official-" + id + "-" + i, text]);
          deck.BUILTIN.splice(0, deck.BUILTIN.length, ...keep, ...rows);
        }
      }
    }
    const truth = section("truth");
    const tod = window.TodDeck;
    if (tod) {
      for (const [id, item] of Object.entries(truth)) {
        if (!item) continue;
        if (item.name) {
          const level = tod.TOD_LEVELS.find((l) => l.id === id);
          if (level) level.name = item.name;
        }
        if (Array.isArray(item.truths) && item.truths.length && tod.TRUTH) tod.TRUTH[id] = item.truths.slice();
        if (Array.isArray(item.dares) && item.dares.length && tod.DARE) tod.DARE[id] = item.dares.slice();
      }
    }
  }

  const flyOriginalNames = new Map();
  const specialOriginalNames = new Map();
  const baldOriginalNames = new Map();
  function currentFlyModeId() {
    try {
      const fly = window.Fly;
      const game = fly && typeof fly.game === "function" ? fly.game() : null;
      return (game && game.mode) || "";
    } catch { return ""; }
  }
  function applyNames() {
    const rules = window.FlyRules;
    if (!rules) return;
    for (const mode of rules.FLY_MODES || []) {
      if (!flyOriginalNames.has(mode.id)) flyOriginalNames.set(mode.id, { name: mode.name, banner: mode.banner });
      const orig = flyOriginalNames.get(mode.id);
      const short = api.flyName(mode.id);
      if (!short) { mode.name = orig.name; if (orig.banner) mode.banner = orig.banner; continue; }
      const prefix = mode.category === "multi" ? "情趣・" : mode.category === "special" ? "特殊・" : "";
      mode.name = prefix + short;
      if (orig.banner) mode.banner = short + "任務";
    }
    for (const v of rules.SPECIAL_BUILTIN_VERSIONS || []) {
      if (!specialOriginalNames.has(v.id)) specialOriginalNames.set(v.id, v.name);
      v.name = api.flyName(v.id) || specialOriginalNames.get(v.id);
    }
    const bald = window.BaldRules;
    if (bald && Array.isArray(bald.BALD_BUILTIN_VERSIONS)) {
      for (const v of bald.BALD_BUILTIN_VERSIONS) {
        if (!baldOriginalNames.has(v.id)) baldOriginalNames.set(v.id, v.name);
        v.name = api.baldName(v.id) || baldOriginalNames.get(v.id);
      }
    }
    if (typeof rules.hotSuggestionsForTier === "function" && !rules.__officialSuggestionsWrapped) {
      const original = rules.hotSuggestionsForTier;
      rules.__officialSuggestionsWrapped = true;
      rules.hotSuggestionsForTier = (tierIndex) => {
        const idx = Math.min(2, Math.max(0, Number(tierIndex) || 0));
        const item = api.fly(currentFlyModeId());
        const sug = item && Array.isArray(item.suggestions) ? item.suggestions[idx] : null;
        if (sug) return { actions: [...sug.actions], parts: [...sug.parts], durations: [...sug.durations] };
        return original(tierIndex);
      };
    }
  }
  api.applyNames = applyNames;

  window.OfficialContent = api;

  try {
    const cached = sessionStorage.getItem("ob-official-content");
    if (cached) {
      const parsed = JSON.parse(cached);
      if (parsed && typeof parsed === "object") state.content = parsed;
    }
  } catch { /* ignore */ }

  applyNames();

  api.ready = fetch("/api/official-content", { credentials: "same-origin" })
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      if (data && data.ok && data.content) {
        try { sessionStorage.setItem("ob-official-content", JSON.stringify(data.content)); } catch { /* ignore */ }
        api.apply(data.content);
      } else {
        api.apply(state.content);
      }
    })
    .catch(() => { api.apply(state.content); });
})();
