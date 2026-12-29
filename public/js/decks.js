// Reusable deck-manager UI + storage access for party games.
// Usage: PartyDeckStore.load(builtinCards) -> store; PartyDeckUI.managerHtml(store, state, { game, prefix })
(() => {
  const P = window.PartyDecks;
  const KEY = P.PARTY_DECKS_KEY;

  function gameBuiltins() {
    const out = [];
    const D = window.DeckCore;
    if (D) {
      for (const lv of D.LEVELS.filter((l) => !l.custom)) {
        out.push({ id: "builtin-kings-" + lv.id, name: "國王・" + lv.name, cards: D.BUILTIN.filter((row) => row[0] === lv.id).map((row) => row[2]) });
      }
    }
    const T = window.TodDeck;
    if (T) {
      for (const lv of T.TOD_LEVELS.filter((l) => !l.custom)) {
        out.push({ id: "builtin-truth-" + lv.id, name: "真心話・" + lv.name, cards: T.TRUTH[lv.id] || [] });
        out.push({ id: "builtin-dare-" + lv.id, name: "大冒險・" + lv.name, cards: T.DARE[lv.id] || [] });
      }
    }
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

  const esc = (s) => window.KG.esc(s);

  const UI = {
    // state: { editId, draft, bulkText, note, deckDeleteConfirm, cardDeleteConfirm, resetConfirm }
    openState(store, game) {
      const id = P.activeDeckId(store, game);
      return this.stateFor(store, id);
    },
    stateFor(store, id) {
      const cards = P.deckCards(store, id);
      return { editId: id, draft: cards.slice(), bulkText: P.formatDeckBulk(cards), note: "", deckDeleteConfirm: null, cardDeleteConfirm: null, resetConfirm: false };
    },
    readDraft(state, prefix) {
      const deck = state.editId;
      if (deck === P.BUILTIN_DECK_ID || !state.draft) return;
      state.draft = state.draft.map((text, i) => document.getElementById(prefix + "-card-" + i)?.value ?? text);
      const bulk = document.getElementById(prefix + "-bulk");
      if (bulk) state.bulkText = bulk.value;
    },
    commitNames(store, prefix) {
      let next = store;
      for (const d of store.decks) {
        if (d.builtin) continue;
        const input = document.getElementById(prefix + "-deckname-" + d.id);
        if (input && input.value.trim() && input.value.trim() !== d.name) next = P.renameDeck(next, d.id, input.value);
      }
      return next;
    },
    listHtml(store, state, opts) {
      const { game, prefix } = opts;
      const active = P.activeDeckId(store, game);
      const row = (d) => {
        const editing = state.editId === d.id;
        let html = '<div class="bald-q-deckrow ' + (editing ? "is-editing" : "") + '" data-testid="' + prefix + '-deckrow-' + d.id + '">';
        html += '<button type="button" class="bald-q-use ' + (active === d.id ? "is-on" : "") + '" data-action="pdeck-use" data-id="' + d.id + '" data-testid="' + prefix + '-deck-use-' + d.id + '" aria-label="使用這個卡組">' + (active === d.id ? "● 使用中" : "○ 使用") + '</button>';
        if (d.builtin) html += '<span class="bald-q-deckname">' + esc(d.name) + '</span><span class="bald-q-lock">🔒 原始</span>';
        else html += '<input id="' + prefix + '-deckname-' + d.id + '" class="bald-q-deckname-input" maxlength="12" value="' + esc(d.name) + '" aria-label="卡組名稱" data-testid="' + prefix + '-deckname-' + d.id + '" />';
        html += '<small>' + d.cards.length + ' 張</small>';
        html += '<button type="button" class="fly-version-mini" data-action="pdeck-edit" data-id="' + d.id + '" data-testid="' + prefix + '-deck-edit-' + d.id + '">' + (d.builtin ? "查看" : "編輯") + '</button>';
        if (!d.builtin) {
          html += state.deckDeleteConfirm === d.id
            ? '<button type="button" class="fly-version-mini is-danger" data-action="pdeck-delete" data-id="' + d.id + '" data-testid="' + prefix + '-deck-delete-yes-' + d.id + '">確定刪除？</button>'
            : '<button type="button" class="fly-version-mini" data-action="pdeck-delete" data-id="' + d.id + '" data-testid="' + prefix + '-deck-delete-' + d.id + '">刪除</button>';
        }
        return html + '</div>';
      };
      return '<div class="bald-q-decks" data-testid="' + prefix + '-decks"><b>卡組</b>'
        + store.decks.map(row).join("")
        + '<div class="btn-row"><button type="button" class="btn btn-ghost" data-action="pdeck-add" data-testid="' + prefix + '-deck-add">＋新增卡組（空白）</button>'
        + '<button type="button" class="btn btn-ghost" data-action="pdeck-copy" data-testid="' + prefix + '-deck-copy">＋新增卡組（複製目前）</button></div></div>';
    },
    managerHtml(store, state, opts) {
      const { prefix } = opts;
      const deck = P.findDeck(store, state.editId) || store.decks[0];
      const fixed = deck.builtin;
      const draft = state.draft || [];
      const rows = draft.map((text, k) => '<div class="bald-q-card-row ' + (fixed ? "is-fixed" : "") + '"><span>' + (k + 1) + '</span>'
        + (fixed
          ? '<p class="bald-q-card-fixed">' + esc(text) + '</p>'
          : '<textarea id="' + prefix + '-card-' + k + '" rows="1" maxlength="80" data-testid="' + prefix + '-card-' + k + '">' + esc(text) + '</textarea>'
            + (state.cardDeleteConfirm === k
              ? '<button type="button" class="fly-version-mini is-danger" data-action="pdeck-card-delete" data-index="' + k + '" data-testid="' + prefix + '-card-delete-yes-' + k + '">確定？</button>'
              : '<button type="button" class="fly-version-mini" data-action="pdeck-card-delete" data-index="' + k + '" data-testid="' + prefix + '-card-delete-' + k + '">刪除</button>'))
        + '</div>').join("");
      const note = state.note ? '<p class="fine" data-testid="' + prefix + '-bulk-note">' + esc(state.note) + '</p>' : "";
      let body;
      if (fixed) {
        body = note + '<p class="fine" data-testid="' + prefix + '-deck-fixed-note">「' + esc(deck.name) + '」是原始卡組，不能修改。要自訂請按「＋新增卡組（複製目前）」。</p>'
          + '<div class="bald-q-cards">' + rows + '</div>';
      } else {
        const bulkHtml = '<div class="bald-q-bulk"><label class="field-label" for="' + prefix + '-bulk">批次匯入／批次修改（一張一行，開頭編號會自動去掉，1–200 張）</label>'
          + '<textarea id="' + prefix + '-bulk" rows="5" data-testid="' + prefix + '-bulk">' + esc(state.bulkText) + '</textarea>'
          + '<button type="button" class="btn btn-ghost" data-action="pdeck-bulk" data-testid="' + prefix + '-bulk-apply">套用批次內容</button></div>';
        const cardsHtml =  '<div class="bald-q-cards">' + (rows || '<p class="fine">這個卡組還沒有卡片。</p>') + '</div>'
          + '<button type="button" class="btn btn-ghost" data-action="pdeck-card-add" data-testid="' + prefix + '-card-add">＋新增卡片</button>';
        body = (opts.editorFirst ? note + cardsHtml + bulkHtml : bulkHtml + note + cardsHtml)
          + '<div class="btn-row"><button type="button" class="btn btn-primary" data-action="pdeck-save" data-testid="' + prefix + '-deck-save">儲存</button>'
          + (state.resetConfirm
            ? '<button type="button" class="btn btn-ghost" data-action="pdeck-reset" data-testid="' + prefix + '-deck-reset-yes">確定還原預設？</button>'
            : '<button type="button" class="btn btn-ghost" data-action="pdeck-reset" data-testid="' + prefix + '-deck-reset">還原預設</button>')
          + '</div>';
      }
      if (opts.editorFirst) {
        return '<p class="fine" data-testid="' + prefix + '-deck-editing">正在' + (fixed ? "查看" : "編輯") + '：「' + esc(deck.name) + '」・' + draft.length + ' 張</p>'
          + body
          + '<details class="bald-all-decks" data-testid="' + prefix + '-all-decks"><summary>其他卡組與卡組管理</summary>'
          + (opts.game === "balddice" ? '<p class="fine">勾選「使用中」只會影響「自訂」版本。</p>' : '')
          + this.listHtml(store, state, opts) + '</details>';
      }
      return this.listHtml(store, state, opts)
        + '<p class="fine" data-testid="' + prefix + '-deck-editing">正在' + (fixed ? "查看" : "編輯") + '：「' + esc(deck.name) + '」・' + draft.length + ' 張</p>'
        + body;
    },
    selectHtml(store, game, prefix) {
      const active = P.activeDeckId(store, game);
      return '<select id="' + prefix + '-active-deck" data-testid="' + prefix + '-active-deck">' + store.decks.map((d) => '<option value="' + d.id + '" ' + (active === d.id ? "selected" : "") + '>' + esc(d.name) + (d.builtin ? "（🔒 原始・" + d.cards.length + " 張）" : "（" + d.cards.length + " 張）") + '</option>').join("") + '</select>';
    },
  };

  window.PartyDeckStore = Store;
  window.PartyDeckUI = UI;
})();
