// Read-only import of this browser's saved settings into the admin editor drafts.
(function (root) {
  "use strict";
  const NONE = "這支手機沒有改過這個版本";
  const BALD_FLY = {
    "fly:couple-simple": "multi-simple", "fly:couple-warm": "multi-warm", "fly:couple-hot": "multi-hot",
    "fly:ktv": "special-ktv", "fly:private": "special-private", "fly:sub": "special-sub", "fly:sm": "special-sm",
    "fly:double": "special-double", "fly:trio": "special-trio", "fly:couple-mix": "multi-mix",
  };

  function obj(storage, key) {
    try {
      const value = JSON.parse(storage.getItem(key) || "null");
      return value && typeof value === "object" && !Array.isArray(value) ? value : {};
    } catch { return {}; }
  }
  function has(o, key) { return Boolean(o) && key != null && Object.prototype.hasOwnProperty.call(o, key); }
  function validBoard(v) { return Array.isArray(v) ? v.length > 0 : Boolean(v && typeof v === "object" && Array.isArray(v.cells) && v.cells.length); }
  function cleanCards(list, max = 120) {
    if (!Array.isArray(list)) return [];
    return list.map((c) => String(c == null ? "" : c).replace(/[<>]/g, "").replace(/\s+/g, " ").trim()).map((c) => [...c].slice(0, max).join("")).filter(Boolean).slice(0, 200);
  }
  const isMove = (text) => /^(前進|後退|重搖)/.test(String(text || "").trim());

  function readFly(storage, R, id) {
    const mode = R.modeById(id);
    const base = mode.baseMode || null;
    const boards = obj(storage, "flychess-boards-v2");
    const specials = obj(storage, "flychess-specials-v2");
    const hot = obj(storage, "flychess-hot-dice-v1");
    const toggles = obj(storage, "flychess-dice-toggle-v1");
    const out = { values: {}, fields: [] };

    const boardKeys = [id];
    if (base) boardKeys.push(base);
    if (mode.level === "custom" && mode.id === id && Array.isArray(mode.legacy)) boardKeys.push(...mode.legacy);
    const boardKey = boardKeys.find((k) => has(boards, k) && boards[k]);
    let board = null;
    let legacySpecials = null;
    if (boardKey && validBoard(boards[boardKey])) {
      board = R.normalizeBoard(id, boards[boardKey]);
      legacySpecials = R.migrateBoard(id, boards[boardKey]).specials;
      out.values.board = board;
      out.fields.push("50 格");
    }

    let sp = null;
    if (Array.isArray(specials[id])) sp = specials[id];
    else if (base && base !== id && Array.isArray(specials[base])) sp = specials[base];
    else if (R.defaultSpecials(id).length && Array.isArray(hot[(mode.category || "couple") + "__special"])) sp = hot[(mode.category || "couple") + "__special"];
    else if (Array.isArray(legacySpecials)) sp = legacySpecials;
    if (sp) {
      out.values.specials = R.normalizeSpecialList(sp, id).map((s) => ({ text: s.text, after: s.after }));
      out.fields.push("特別處罰");
    }

    if (has(toggles, id) && typeof toggles[id] === "boolean") {
      out.values.dice = toggles[id];
      out.fields.push("四骰開關");
    }

    const cat = mode.category || "couple";
    const validPools = (p) => Array.isArray(p) && p.some((t) => t && typeof t === "object");
    let pools = null;
    let shared = false;
    if (validPools(hot["version:" + id])) pools = hot["version:" + id];
    else if (base && validPools(hot["version:" + base])) pools = hot["version:" + base];
    else if (validPools(hot[cat])) { pools = hot[cat]; shared = true; }
    if (pools) {
      out.values.pools = R.normalizeHotPools(pools).map((t) => ({ actions: [...t.actions], parts: [...t.parts], durations: [...t.durations] }));
      out.fields.push(shared ? "四骰內容（同分類共用）" : "四骰內容");
    }
    return out;
  }

  function deriveCards(R, modeId, board, specials) {
    const cards = [];
    const add = (text) => { if (text && !isMove(text)) cards.push(text); };
    board.forEach((cell, i) => {
      if (R.cellEffect(modeId, i, cell).kind === "task") add(cell.text);
      (specials || []).forEach((sp) => { if (sp.after === i + 1) add(sp.text); });
    });
    (specials || []).forEach((sp) => { if (!(sp.after >= 1 && sp.after <= board.length)) add(sp.text); });
    return cards;
  }

  function customBald(storage) {
    const party = obj(storage, "party-decks-v1");
    const q = obj(storage, "balddice-qingqu-v1");
    const decks = Array.isArray(party.decks) ? party.decks : [];
    const find = (id) => decks.find((d) => d && d.id === id && !d.builtin);
    const active = party.active && party.active.balddice;
    if (active && find(active)) {
      const cards = cleanCards(find(active).cards).filter((c) => !isMove(c));
      if (cards.length) return cards;
    }
    if (typeof q.activeDeck === "string" && Array.isArray(q.decks)) {
      const d = q.decks.find((x) => x && x.id === q.activeDeck);
      const linked = find(q.activeDeck);
      const cards = cleanCards(linked ? linked.cards : d && d.cards).filter((c) => !isMove(c));
      if (cards.length) return cards;
    }
    if (Array.isArray(q.decks)) {
      for (const d of q.decks) {
        const cards = cleanCards(d && d.cards).filter((c) => !isMove(c));
        if (cards.length) return cards;
      }
    }
    const legacy = cleanCards(q.deck);
    if (Array.isArray(q.deck) && !Array.isArray(q.decks) && legacy.length) {
      const defaults = cleanCards((typeof root.BaldRules !== "undefined" && root.BaldRules.DEFAULT_QINGQU_CARDS) || [], 80);
      if (JSON.stringify(cleanCards(legacy, 80)) !== JSON.stringify(defaults)) return legacy;
    }
    return null;
  }

  function readBald(storage, R, id, official) {
    const out = { values: {}, fields: [] };
    const overrides = obj(storage, "balddice-builtin-cards-v1");
    if (has(overrides, id) && Array.isArray(overrides[id])) {
      const cards = cleanCards(overrides[id]);
      if (cards.length) {
        out.values.cards = cards;
        out.fields.push("處罰卡片");
        return out;
      }
    }
    if (id === "custom") {
      const cards = customBald(storage);
      if (cards) { out.values.cards = cards; out.fields.push("自訂處罰卡片"); }
      return out;
    }
    const exact = id.replace(/^fly:/, "");
    const candidates = [exact];
    if (BALD_FLY[id] && !candidates.includes(BALD_FLY[id])) candidates.push(BALD_FLY[id]);
    for (const modeId of candidates) {
      const fly = readFly(storage, R, modeId).values;
      if (!fly.board && !fly.specials) continue;
      const off = official || {};
      const flyOff = (off.fly && off.fly[modeId]) || {};
      const board = fly.board || (Array.isArray(flyOff.board) ? R.normalizeBoard(modeId, flyOff.board) : R.normalizeBoard(modeId, null));
      const specials = fly.specials || (Array.isArray(flyOff.specials) ? R.normalizeSpecialList(flyOff.specials, modeId) : R.defaultSpecials(modeId));
      const cards = cleanCards(deriveCards(R, modeId, board, specials));
      if (cards.length) {
        out.values.cards = cards;
        out.fields.push("同名飛行棋的本機處罰內容");
        return out;
      }
    }
    // Legacy balddice-qingqu-v1 custom versions may be linked to a built-in base; only use a version
    // that was saved directly under this built-in id.
    const q = obj(storage, "balddice-qingqu-v1");
    if (q.builtinCards && Array.isArray(q.builtinCards[id])) {
      const cards = cleanCards(q.builtinCards[id]);
      if (cards.length) { out.values.cards = cards; out.fields.push("處罰卡片"); }
    }
    return out;
  }

  function readDeck(storage, section, id) {
    const out = { values: {}, fields: [] };
    const deck = obj(storage, section === "kings" ? "kings-game-custom-deck" : "tod-custom-deck");
    const level = Array.isArray(deck.levels) ? deck.levels.find((l) => l && l.id === id) : null;
    if (!level) return out;
    const list = (arr, key) => cleanCards((Array.isArray(arr) ? arr : []).map((e) => (e && typeof e === "object" ? e[key] : e)), section === "kings" ? 80 : 120);
    if (typeof level.name === "string" && level.name.trim()) { out.values.name = [...level.name.trim()].slice(0, 8).join(""); out.fields.push("名稱"); }
    if (section === "kings") {
      const cards = list(level.entries, "template");
      if (cards.length) { out.values.cards = cards; out.fields.push("懲罰內容"); }
    } else {
      const truths = list(level.truths, "text");
      const dares = list(level.dares, "text");
      if (truths.length) { out.values.truths = truths; out.fields.push("真心話"); }
      if (dares.length) { out.values.dares = dares; out.fields.push("大冒險"); }
    }
    return out;
  }

  // Mutates only the given draft object. Returns a status for the UI.
  function applyLocal(storage, R, section, id, draft, official) {
    let result;
    let access = true;
    try {
      if (!storage) access = false;
      else {
        result = section === "fly" ? readFly(storage, R, id)
          : section === "bald" ? readBald(storage, R, id, official)
          : readDeck(storage, section, id);
      }
    } catch {
      return { imported: false, message: "讀取這支手機的設定失敗，編輯內容沒有變更。" };
    }
    if (!access || !result || !result.fields.length) return { imported: false, message: NONE };
    const v = result.values;
    if (section === "fly") {
      if (v.board) {
        draft.cells = v.board.map((cell, i) => {
          const e = R.cellEffect(id, i, cell);
          return { kind: e.kind, steps: e.steps || 1, text: cell.text || "", label: cell.label || "" };
        });
        draft.bulkOpen = false;
        draft.bulkText = "";
      }
      if (v.specials) draft.specials = v.specials.map((s) => ({ ...s }));
      if (typeof v.dice === "boolean") draft.dice = v.dice;
      if (v.pools) {
        const copy = () => v.pools.map((t) => ({ actions: [...t.actions], parts: [...t.parts], durations: [...t.durations] }));
        draft.pools = copy();
        // Phones do not store separate suggestion lists; use the saved tier content for suggestions too.
        draft.suggestions = copy();
        result.fields.push("四骰各段建議設定");
      }
    } else {
      if (v.name) draft.name = v.name;
      if (v.cards) {
        draft.text = v.cards.join("\n");
        if (section === "bald") draft.officialCards = true;
      }
      if (v.truths) draft.truths = v.truths.join("\n");
      if (v.dares) draft.dares = v.dares.join("\n");
    }
    return { imported: true, message: "已帶入：" + result.fields.join("、") + "。尚未發布，按本區下方的儲存才會生效。" };
  }

  const api = { NONE, applyLocal, readFly, readBald, readDeck };
  root.AdminLocal = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
