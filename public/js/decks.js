// Balddice punishment-card storage access.
// Usage: PartyDeckStore.load(builtinCards) -> store
(() => {
  const P = window.PartyDecks;
  const KEY = P.PARTY_DECKS_KEY;

  function gameBuiltins() {
    const out = [];
    const F = window.FlyRules;
    if (F && F.FLY_BOARDS) {
      const fly = [
        ["couple-simple", "單純"], ["couple-warm", "熱情"], ["couple-hot", "火辣"], ["couple-mix", "熱門"],
        ["love", "戀愛版"], ["plus", "進階版"], ["pro", "高級版"],
        ["ktv", "KTV版"], ["private", "私密派對版"], ["sub", "女M版"], ["sm", "SM版"], ["double", "雙飛"], ["trio", "3P版"],
      ];
      for (const [modeId, name] of fly) {
        const board = F.FLY_BOARDS[modeId];
        if (!Array.isArray(board) || board.length !== 50) continue;
        out.push({ id: "fly:" + modeId, name, cards: board.map((c) => c.text) });
      }
    }
    return out;
  }

  const Store = {
    load(builtinCards, builtinName, extraBuiltins) {
      let raw = null;
      try { raw = JSON.parse(localStorage.getItem(KEY) || "null"); } catch { raw = null; }
      if (!raw || typeof raw !== "object") {
        let legacy = null;
        try { legacy = JSON.parse(localStorage.getItem("balddice-qingqu-v1") || "null"); } catch { legacy = null; }
        raw = P.migrateBaldQingqu(legacy, builtinCards);
        const store = P.normalizePartyDecks(raw, builtinCards, builtinName, [...gameBuiltins(), ...(extraBuiltins || [])]);
        try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* ignore */ }
        return store;
      }
      return P.normalizePartyDecks(raw, builtinCards, builtinName, [...gameBuiltins(), ...(extraBuiltins || [])]);
    },
    save(store) {
      localStorage.setItem(KEY, JSON.stringify(store));
    },
  };

  window.PartyDeckStore = Store;
})();
