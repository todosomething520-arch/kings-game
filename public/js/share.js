// 遊戲分享區：首頁直接顯示最新／熱門分享，/share 完整列表，/share/:id 內容與留言。
(() => {
  const GAMES = [["", "全部"], ["flychess", "飛行棋"], ["bald", "光頭骰子"], ["kings", "國王遊戲"], ["truth", "真心話"], ["play", "玩法分享"]];
  const GAME_NAME = Object.fromEntries(GAMES);
  const S = {
    game: "", sort: "latest", posts: [], more: false, loaded: false, error: "",
    loggedIn: false, admin: false,
    composeOpen: false, draft: { kind: "text", game: "flychess", title: "", description: "", attach: "" }, composeError: "",
    detail: null, detailId: "", detailError: "", commentDraft: "", commentError: "", deleteConfirm: "",
    busy: false,
  };
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const nl = (v) => esc(v).replace(/\n/g, "<br>");

  function autoSize(el) {
    if (!el || el.tagName !== "TEXTAREA") return;
    const doc = document.scrollingElement;
    const top = doc ? doc.scrollTop : 0;
    el.style.height = "auto";
    el.style.height = Math.max(44, el.scrollHeight + 2) + "px";
    if (doc) doc.scrollTop = top;
  }

  async function api(url, options = {}) {
    const res = await fetch(url, { credentials: "same-origin", ...options, headers: { ...(options.body ? { "content-type": "application/json" } : {}) } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      const err = new Error(data.error || "分享區暫時無法使用");
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function when(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleString("zh-TW", { timeZone: "Asia/Taipei", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
  }

  function kindLabel(p) {
    if (p.kind === "fly") return "飛行棋版本";
    if (p.kind === "bald") return "光頭骰子版本";
    if (p.kind === "kings") return "國王遊戲版本";
    if (p.kind === "truth") return "真心話版本";
    return "文字分享";
  }

  async function loadList(limit) {
    try {
      const q = new URLSearchParams({ game: S.game, sort: S.sort, limit: String(limit || 20) });
      const data = await api("/api/share/posts?" + q);
      S.posts = data.posts || [];
      S.more = Boolean(data.more);
      S.loggedIn = Boolean(data.loggedIn);
      S.admin = Boolean(data.admin);
      S.error = "";
    } catch (err) {
      S.error = err.message;
    }
    S.loaded = true;
  }

  async function loadDetail(id) {
    S.detailId = id;
    try {
      const data = await api("/api/share/posts/" + encodeURIComponent(id));
      S.detail = data;
      S.loggedIn = Boolean(data.loggedIn);
      S.admin = Boolean(data.admin);
      S.detailError = "";
    } catch (err) {
      S.detail = null;
      S.detailError = err.message;
    }
  }

  function chipsHtml() {
    return '<div class="share-chips" data-testid="share-chips">' + GAMES.filter(([id]) => !window.Visibility || !id || id === "play" || !Visibility.blocked("game:" + (id === "bald" ? "balddice" : id))).map(([id, name]) => '<button type="button" class="share-chip' + (S.game === id ? " is-on" : "") + '" data-share="game" data-game="' + id + '" data-testid="share-chip-' + (id || "all") + '">' + name + "</button>").join("") + "</div>"
      + '<div class="share-sort"><button type="button" class="share-chip' + (S.sort === "latest" ? " is-on" : "") + '" data-share="sort" data-sort="latest" data-testid="share-sort-latest">最新</button>'
      + '<button type="button" class="share-chip' + (S.sort === "popular" ? " is-on" : "") + '" data-share="sort" data-sort="popular" data-testid="share-sort-popular">熱門</button></div>';
  }

  function postCard(p) {
    const canDelete = p.mine || S.admin;
    const confirm = S.deleteConfirm === "post:" + p.id;
    return '<article class="share-card" data-testid="share-post-' + p.id + '">'
      + '<div class="share-meta"><span class="share-tag">' + esc(GAME_NAME[p.game] || p.game) + '</span><span class="share-tag is-kind">' + kindLabel(p) + '</span><span class="share-time">' + esc(p.author_name) + "・" + esc(when(p.created_at)) + "</span></div>"
      + '<a class="share-title" href="/share/' + esc(p.id) + '" data-share="open" data-id="' + esc(p.id) + '" data-testid="share-open-' + p.id + '">' + esc(p.title) + "</a>"
      + (p.description ? '<p class="share-desc">' + nl([...p.description].slice(0, 80).join("")) + ([...p.description].length > 80 ? "…" : "") + "</p>" : "")
      + '<div class="share-actions"><span class="share-count">♥ ' + (p.like_count || 0) + "</span>"
      + (p.kind !== "text" ? '<span class="share-count">套用 ' + (p.apply_count || 0) + "</span>" : "")
      + '<span class="share-count">留言 ' + (p.comment_count || 0) + "</span>"
      + (p.kind !== "text" ? '<button type="button" class="share-btn is-primary" data-share="apply" data-id="' + esc(p.id) + '" data-testid="share-apply-' + p.id + '">套用</button>' : "")
      + '<a class="share-btn" href="/share/' + esc(p.id) + '" data-share="open" data-id="' + esc(p.id) + '">查看</a>'
      + (canDelete ? (confirm
        ? '<button type="button" class="share-btn is-danger" data-share="delete-post-yes" data-id="' + esc(p.id) + '" data-testid="share-delete-yes-' + p.id + '">確定刪除</button><button type="button" class="share-btn" data-share="delete-no">取消</button>'
        : '<button type="button" class="share-btn is-danger" data-share="delete-post" data-id="' + esc(p.id) + '" data-testid="share-delete-' + p.id + '">刪除</button>') : "")
      + "</div></article>";
  }

  function myFlyVersions() {
    try {
      const cfg = FlyRules.normalizeSpecialVersions(JSON.parse(localStorage.getItem("flychess-special-versions-v1") || "{}"));
      return [...FlyRules.multiVersionList(cfg).map((v) => ({ id: v.id, name: v.name, cat: "multi" })), ...FlyRules.specialVersionList(cfg).filter((v) => !v.builtin).map((v) => ({ id: v.id, name: v.name, cat: "special" }))];
    } catch { return []; }
  }

  function baldSetup() {
    try { return BaldRules.normalizeQingqu(JSON.parse(localStorage.getItem("balddice-qingqu-v1") || "null")); } catch { return null; }
  }

  function myBaldVersions() {
    const s = baldSetup();
    return s && Array.isArray(s.versions) ? s.versions.map((v) => ({ id: v.id, name: v.name })) : [];
  }

  function composeHtml() {
    if (!S.loggedIn) return '<p class="share-note">登入後就能發布分享與留言。<a href="/login?next=/">前往登入</a></p>';
    if (!S.composeOpen) return '<button type="button" class="share-btn is-primary share-compose-open" data-share="compose-open" data-testid="share-compose-open">＋ 發布分享</button>';
    const d = S.draft;
    const kinds = [["text", "文字分享（處罰樣本／玩法）"], ["fly", "飛行棋自訂版本"], ["bald", "光頭骰子自訂版本"], ["kings", "國王遊戲自訂版本"], ["truth", "真心話大冒險自訂版本"]];
    let attach = "";
    if (d.kind === "fly") {
      const list = myFlyVersions();
      attach = list.length
        ? '<label class="share-field"><span>選擇要分享的飛行棋自訂版本</span><select id="share-attach" data-testid="share-attach">' + list.map((v) => '<option value="' + esc(v.id) + '"' + (d.attach === v.id ? " selected" : "") + ">" + (v.cat === "multi" ? "情趣・" : "特殊・") + esc(v.name) + "</option>").join("") + "</select></label>"
        : '<p class="share-note">你還沒有飛行棋自訂版本。先到飛行棋新增版本，或改用文字分享。</p>';
    } else if (d.kind === "kings" || d.kind === "truth") {
      const list = window.DeckVersions ? DeckVersions.localCustoms(d.kind) : [];
      const label = d.kind === "kings" ? "國王遊戲" : "真心話大冒險";
      attach = list.length
        ? '<label class="share-field"><span>選擇要分享的' + label + '自訂版本</span><select id="share-attach" data-testid="share-attach">' + list.map((v) => '<option value="' + esc(v.id) + '"' + (d.attach === v.id ? " selected" : "") + ">" + esc(v.name) + "</option>").join("") + "</select></label>"
        : '<p class="share-note">你還沒有' + label + '自訂版本。先到' + label + '新增版本，或改用文字分享。</p>';
    } else if (d.kind === "bald") {
      const list = myBaldVersions();
      attach = list.length
        ? '<label class="share-field"><span>選擇要分享的光頭骰子自訂版本</span><select id="share-attach" data-testid="share-attach">' + list.map((v) => '<option value="' + esc(v.id) + '"' + (d.attach === v.id ? " selected" : "") + ">" + esc(v.name) + "</option>").join("") + "</select></label>"
        : '<p class="share-note">你還沒有光頭骰子自訂版本。先到光頭骰子情趣模式新增版本，或改用文字分享。</p>';
    }
    return '<div class="share-compose" data-testid="share-compose">'
      + '<label class="share-field"><span>分享類型</span><select id="share-kind" data-testid="share-kind">' + kinds.map(([v, n]) => '<option value="' + v + '"' + (d.kind === v ? " selected" : "") + ">" + n + "</option>").join("") + "</select></label>"
      + '<label class="share-field"><span>分類</span><select id="share-game" data-testid="share-game">' + GAMES.filter(([id]) => id).map(([id, n]) => '<option value="' + id + '"' + (d.game === id ? " selected" : "") + ">" + n + "</option>").join("") + "</select></label>"
      + attach
      + '<label class="share-field"><span>標題（最多 40 字）</span><input id="share-title" maxlength="40" value="' + esc(d.title) + '" data-testid="share-title" /></label>'
      + '<label class="share-field"><span>說明（最多 1000 字）</span><textarea id="share-desc" maxlength="1000" rows="3" data-testid="share-desc">' + esc(d.description) + "</textarea></label>"
      + (S.composeError ? '<p class="share-error" data-testid="share-compose-error">' + esc(S.composeError) + "</p>" : "")
      + '<div class="share-actions"><button type="button" class="share-btn is-primary" data-share="compose-send" data-testid="share-compose-send">發布</button><button type="button" class="share-btn" data-share="compose-close">取消</button></div>'
      + '<p class="share-note">僅限 18 歲以上。請勿張貼違法、攻擊或未經同意的內容。</p></div>';
  }

  function listHtml(compact) {
    const posts = compact ? S.posts.slice(0, 5) : S.posts;
    let body;
    if (!S.loaded) body = '<p class="share-note">載入分享中…</p>';
    else if (S.error) body = '<p class="share-error">' + esc(S.error) + "</p>";
    else if (!posts.length) body = '<p class="share-note" data-testid="share-empty">還沒有分享，登入後可以發布第一篇。</p>';
    else body = posts.map(postCard).join("");
    return '<section class="share-area" data-testid="share-area"><div class="share-head"><h2>遊戲分享區' + (window.Visibility && Visibility.isHidden("game:share") ? Visibility.badge() : '') + '</h2>'
      + (compact ? '<a class="share-btn" href="/share" data-share="more" data-testid="share-more">看更多</a>' : '<a class="share-btn" href="/" data-share="home">回首頁</a>') + "</div>"
      + '<p class="share-note">玩家分享的自訂版本、處罰樣本與玩法。按「套用」就能存成自己的自訂版本再修改。</p>'
      + chipsHtml() + composeHtml() + '<div class="share-list" data-testid="share-list">' + body + "</div>"
      + (compact && S.posts.length ? '<a class="share-btn share-more-bottom" href="/share" data-share="more">看更多分享</a>' : "")
      + (!compact && S.more ? '<button type="button" class="share-btn" data-share="load-more" data-testid="share-load-more">載入更多</button>' : "")
      + '<p class="share-note">僅限 18 歲以上。可以跳過，也可以喝酒代替。</p></section>';
  }

  function detailHtml() {
    if (!S.detail) return '<section class="share-area" data-testid="share-detail"><a class="share-btn" href="/share" data-share="more">← 回分享區</a><p class="share-note">' + esc(S.detailError || "載入中…") + "</p></section>";
    const p = S.detail.post;
    const canDelete = p.mine || S.admin;
    const confirm = S.deleteConfirm === "post:" + p.id;
    const payloadInfo = p.kind === "fly" && p.payload ? "飛行棋・" + (p.payload.cat === "multi" ? "情趣" : "特殊") + "・" + (p.payload.board || []).length + " 格・四骰" + (p.payload.dice ? "開" : "關")
      : p.kind === "bald" && p.payload ? "光頭骰子・" + ((p.payload.cards || []).length) + " 張處罰卡片"
      : p.kind === "kings" && p.payload ? "國王遊戲・" + esc(p.payload.name || "") + "・" + ((p.payload.entries || []).length) + " 條懲罰"
      : p.kind === "truth" && p.payload ? "真心話大冒險・" + esc(p.payload.name || "") + "・真心話 " + ((p.payload.truths || []).length) + " 題・大冒險 " + ((p.payload.dares || []).length) + " 題" : "";
    const comments = (S.detail.comments || []).map((c) => {
      const del = c.mine || S.admin;
      const cc = S.deleteConfirm === "comment:" + c.id;
      return '<div class="share-comment" data-testid="share-comment-' + c.id + '"><div class="share-meta"><b>' + esc(c.author_name) + '</b><span class="share-time">' + esc(when(c.created_at)) + "</span>"
        + (del ? (cc ? '<button type="button" class="share-btn is-danger" data-share="delete-comment-yes" data-id="' + esc(c.id) + '">確定刪除</button><button type="button" class="share-btn" data-share="delete-no">取消</button>'
          : '<button type="button" class="share-btn is-danger" data-share="delete-comment" data-id="' + esc(c.id) + '" data-testid="share-comment-delete-' + c.id + '">刪除</button>') : "")
        + '</div><p>' + nl(c.body) + "</p></div>";
    }).join("");
    return '<section class="share-area" data-testid="share-detail"><div class="share-head"><a class="share-btn" href="/share" data-share="more">← 回分享區</a></div>'
      + '<article class="share-card"><div class="share-meta"><span class="share-tag">' + esc(GAME_NAME[p.game] || p.game) + '</span><span class="share-tag is-kind">' + kindLabel(p) + '</span><span class="share-time">' + esc(p.author_name) + "・" + esc(when(p.created_at)) + "</span></div>"
      + '<h2 class="share-title" data-testid="share-detail-title">' + esc(p.title) + "</h2>"
      + (p.description ? '<p class="share-desc">' + nl(p.description) + "</p>" : "")
      + (payloadInfo ? '<p class="share-attach" data-testid="share-attach-info">附帶版本：' + esc(payloadInfo) + "</p>" : "")
      + (p.kind === "bald" && p.payload ? '<ol class="share-cards">' + (p.payload.cards || []).map((c) => "<li>" + esc(c) + "</li>").join("") + "</ol>" : "")
      + (p.kind === "kings" && p.payload ? '<ol class="share-cards">' + (p.payload.entries || []).map((c) => "<li>" + esc(c) + "</li>").join("") + "</ol>" : "")
      + (p.kind === "truth" && p.payload ? '<p class="field-label">真心話</p><ol class="share-cards">' + (p.payload.truths || []).map((c) => "<li>" + esc(c) + "</li>").join("") + '</ol><p class="field-label">大冒險</p><ol class="share-cards">' + (p.payload.dares || []).map((c) => "<li>" + esc(c) + "</li>").join("") + "</ol>" : "")
      + '<div class="share-actions"><button type="button" class="share-btn' + (S.detail.liked ? " is-on" : "") + '" data-share="like" data-id="' + esc(p.id) + '" data-testid="share-like">♥ ' + (p.like_count || 0) + "</button>"
      + (p.kind !== "text" ? '<span class="share-count">套用 ' + (p.apply_count || 0) + "</span>" : "")
      + (p.kind !== "text" ? '<button type="button" class="share-btn is-primary" data-share="apply" data-id="' + esc(p.id) + '" data-testid="share-apply">套用成我的版本</button>' : "")
      + (canDelete ? (confirm ? '<button type="button" class="share-btn is-danger" data-share="delete-post-yes" data-id="' + esc(p.id) + '">確定刪除</button><button type="button" class="share-btn" data-share="delete-no">取消</button>'
        : '<button type="button" class="share-btn is-danger" data-share="delete-post" data-id="' + esc(p.id) + '" data-testid="share-delete">刪除</button>') : "")
      + "</div></article>"
      + '<h3 class="share-comments-title">留言（' + (S.detail.comments || []).length + "）</h3>"
      + '<div class="share-comments" data-testid="share-comments">' + (comments || '<p class="share-note">還沒有留言。</p>') + "</div>"
      + (S.loggedIn
        ? '<div class="share-compose"><textarea id="share-comment-input" maxlength="300" rows="2" placeholder="寫下留言（最多 300 字）" data-testid="share-comment-input">' + esc(S.commentDraft) + "</textarea>"
          + (S.commentError ? '<p class="share-error">' + esc(S.commentError) + "</p>" : "")
          + '<button type="button" class="share-btn is-primary" data-share="comment-send" data-testid="share-comment-send">送出留言</button></div>'
        : '<p class="share-note">登入後就能留言。<a href="/login?next=' + encodeURIComponent(location.pathname) + '">前往登入</a></p>')
      + '<p class="share-note">僅限 18 歲以上。可以跳過，也可以喝酒代替。</p></section>';
  }

  function currentView() {
    const path = location.pathname;
    if (path === "/share") return "list";
    const m = path.match(/^\/share\/([^/]+)$/);
    if (m) return "detail";
    if (path === "/" && document.querySelector("[data-testid=party-lobby]")) return "home";
    return "";
  }

  function paintShare() {
    const view = currentView();
    const host = document.getElementById("share-host");
    if (!host) return;
    const active = document.activeElement;
    const focusId = active && host.contains(active) ? active.id : "";
    const sel = focusId && active.selectionStart != null ? [active.selectionStart, active.selectionEnd] : null;
    host.innerHTML = view === "detail" ? detailHtml() : listHtml(view === "home");
    host.querySelectorAll("textarea").forEach(autoSize);
    if (focusId) {
      const el = document.getElementById(focusId);
      if (el) { el.focus({ preventScroll: true }); if (sel && el.setSelectionRange) el.setSelectionRange(sel[0], sel[1]); }
    }
  }

  let listLimit = 20;
  async function mount() {
    if (window.Visibility && Visibility.blocked("game:share")) {
      const old = document.getElementById("share-host");
      if (old) old.remove();
      return;
    }
    const viewEl = document.getElementById("view") || document.querySelector("main");
    const path = location.pathname;
    const isSharePage = path === "/share" || /^\/share\/[^/]+$/.test(path);
    const lobby = document.querySelector("[data-testid=party-lobby]");
    if (!isSharePage && !lobby) { const old = document.getElementById("share-host"); if (old) old.remove(); return; }
    let host = document.getElementById("share-host");
    if (!host) {
      host = document.createElement("div");
      host.id = "share-host";
    }
    if (lobby) lobby.appendChild(host);
    else if (viewEl && host.parentElement !== viewEl) viewEl.appendChild(host);
    paintShare();
    if (isSharePage && path !== "/share") {
      const id = path.split("/")[2];
      if (!S.detail || S.detailId !== id) { await loadDetail(id); paintShare(); }
    } else if (!S.loaded) {
      await loadList(path === "/share" ? listLimit : 6);
      paintShare();
    }
  }

  function go(path) {
    history.pushState({}, "", path);
    if (path === "/" && window.ShareArea.onHome) window.ShareArea.onHome();
    else if (window.ShareArea.onSharePage) window.ShareArea.onSharePage();
    S.detail = null;
    window.App && window.App.repaint();
    if (path === "/share") { S.loaded = false; }
    mount();
    window.scrollTo(0, 0);
  }

  function toast(msg) { if (window.KG && KG.toast) KG.toast(msg); }

  function uniqueName(name, existing) {
    const taken = new Set(existing);
    if (!taken.has(name)) return name;
    for (let n = 2; n < 1000; n += 1) {
      const suffix = "(" + n + ")";
      const candidate = [...name].slice(0, 12 - suffix.length).join("") + suffix;
      if (!taken.has(candidate)) return candidate;
    }
    return name + "(2)";
  }

  async function flyPayloadFor(id) {
    const category = id.startsWith("multi-") ? "multi" : "special";
    const store = FlyStore.loadSpecialVersions();
    const found = [...FlyRules.specialVersionList(store, true), ...FlyRules.multiVersionList(store)].find((v) => v.id === id);
    const pools = FlyStore.loadVersionPools(id) || FlyStore.loadHotPools(category, id, id);
    return FlyRules.encodeShare({
      v: 2, cat: category, specials: FlyStore.loadSpecialsFor(id), name: (found && found.name) || "自訂版本",
      board: FlyStore.boardFor(id), dice: FlyStore.diceToggleFor(id), pools,
    });
  }

  function baldCardsFor(id) {
    const s = baldSetup();
    const v = s && (s.versions || []).find((x) => x.id === id);
    if (!v) return null;
    let cards = v.cards || [];
    try {
      if (v.deckId && window.PartyDeckStore) {
        const deck = PartyDecks.findDeck(PartyDeckStore.load(), v.deckId);
        if (deck) cards = deck.cards;
      }
    } catch { /* use version cards */ }
    return { name: v.name, cards };
  }

  function applyFly(data) {
    const store = FlyStore.loadSpecialVersions();
    const existing = data.cat === "multi"
      ? [...FlyRules.FLY_LEVELS.map((l) => l.name), ...FlyRules.multiVersionList(store).map((v) => v.name)]
      : [...FlyRules.specialVersionList(store).map((v) => v.name), "熱門", "自訂"];
    const name = FlyRules.uniqueShareName(data.name, existing);
    const id = (data.cat === "multi" ? "multi-v-" : "special-v-") + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    FlyStore.saveSpecialVersions(FlyRules.addSpecialVersion(store, name, id, data.cat === "multi" ? "multi-custom" : "special-custom"));
    const boards = FlyStore.loadBoards();
    boards[id] = data.board;
    FlyStore.saveBoards(boards);
    FlyStore.saveDiceToggle(id, data.dice);
    if (data.pools) FlyStore.saveVersionPools(id, data.pools);
    if (Array.isArray(data.specials)) FlyStore.saveSpecialsFor(id, data.specials);
    return name;
  }

  function applyBald(payload) {
    const s = baldSetup() || BaldRules.defaultQingqu();
    if ((s.versions || []).length >= 30) throw new Error("最多 30 個自訂版本");
    const names = BaldRules.baldVersionList(s).map((v) => v.name);
    const name = uniqueName(payload.name || "分享版本", names);
    let n = Date.now().toString(36);
    while ((s.versions || []).some((v) => v.id === "bv-" + n)) n += "a";
    const id = "bv-" + n;
    const next = BaldRules.normalizeQingqu({ ...s, versions: [...(s.versions || []), { id, name, cards: payload.cards || [], base: "blank" }], activeVersion: id });
    const linked = BaldRules.linkBaldVersionDecks(next, PartyDeckStore.load(), PartyDecks, null);
    PartyDeckStore.save(linked.store);
    localStorage.setItem("balddice-qingqu-v1", JSON.stringify(BaldRules.normalizeQingqu(linked.setup)));
    return name;
  }

  async function applyPost(id) {
    const data = S.detail && S.detail.post && S.detail.post.id === id ? S.detail : await api("/api/share/posts/" + encodeURIComponent(id));
    const p = data.post;
    if (!p || p.kind === "text" || !p.payload) { toast("這篇沒有可套用的版本"); return; }
    try {
      let name;
      if (p.kind === "fly") {
        const norm = await FlyRules.decodeShare(await FlyRules.encodeShare(p.payload));
        name = applyFly(norm);
      } else if (p.kind === "kings" || p.kind === "truth") {
        const v = p.payload || {};
        const content = p.kind === "kings"
          ? { entries: (v.entries || []).map((t) => ({ template: t })) }
          : { truths: (v.truths || []).map((t) => ({ text: t })), dares: (v.dares || []).map((t) => ({ text: t })) };
        name = DeckVersions.addVersion(p.kind, v.name || p.title, content).name;
      } else {
        name = applyBald(p.payload);
      }
      api("/api/share/posts/" + encodeURIComponent(id) + "/apply", { method: "POST" }).catch(() => {});
      toast("已套用「" + name + "」，可在" + ({ fly: "飛行棋", bald: "光頭骰子", kings: "國王遊戲", truth: "真心話大冒險" }[p.kind] || "") + "的自訂版本中修改");
      if (S.detail && S.detail.post.id === id) { await loadDetail(id); paintShare(); }
      else { S.loaded = false; await loadList(currentView() === "home" ? 6 : listLimit); paintShare(); }
    } catch (err) {
      toast(err.message || "套用失敗");
    }
  }

  async function sendPost() {
    const d = S.draft;
    const body = { kind: d.kind, game: d.game, title: d.title, description: d.description };
    try {
      if (d.kind === "fly") {
        const sel = document.getElementById("share-attach");
        if (!sel) throw new Error("請先建立飛行棋自訂版本");
        body.payload = await flyPayloadFor(sel.value);
        body.game = "flychess";
      } else if (d.kind === "kings" || d.kind === "truth") {
        const sel = document.getElementById("share-attach");
        const v = sel && window.DeckVersions && DeckVersions.localCustoms(d.kind).find((x) => x.id === sel.value);
        if (!v) throw new Error("請先建立自訂版本");
        body.payload = d.kind === "kings"
          ? { v: 1, game: "kings", name: v.name, entries: v.entries.map((e) => e.template) }
          : { v: 1, game: "truth", name: v.name, truths: v.truths.map((e) => e.text), dares: v.dares.map((e) => e.text) };
        body.game = d.kind;
      } else if (d.kind === "bald") {
        const sel = document.getElementById("share-attach");
        const data = sel && baldCardsFor(sel.value);
        if (!data) throw new Error("請先建立光頭骰子自訂版本");
        body.payload = data;
        body.game = "bald";
      }
      await api("/api/share/posts", { method: "POST", body: JSON.stringify(body) });
      S.composeOpen = false;
      S.composeError = "";
      S.draft = { kind: "text", game: "flychess", title: "", description: "", attach: "" };
      S.sort = "latest";
      await loadList(currentView() === "home" ? 6 : listLimit);
      toast("已發布分享");
    } catch (err) {
      S.composeError = err.status === 401 ? "請先登入" : err.message;
    }
    paintShare();
  }

  document.addEventListener("input", (e) => {
    const el = e.target;
    if (!el.closest || !el.closest("#share-host")) return;
    if (el.tagName === "TEXTAREA") autoSize(el);
    if (el.id === "share-title") S.draft.title = el.value;
    if (el.id === "share-desc") S.draft.description = el.value;
    if (el.id === "share-comment-input") S.commentDraft = el.value;
    if (el.id === "share-attach") S.draft.attach = el.value;
  });

  document.addEventListener("change", (e) => {
    const el = e.target;
    if (el.id === "share-kind") {
      S.draft.kind = el.value;
      if (el.value === "fly") S.draft.game = "flychess";
      if (el.value === "bald") S.draft.game = "bald";
      if (el.value === "kings" || el.value === "truth") S.draft.game = el.value;
      S.draft.attach = "";
      paintShare();
    } else if (el.id === "share-game") S.draft.game = el.value;
    else if (el.id === "share-attach") S.draft.attach = el.value;
  });

  document.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-share]");
    if (!btn) return;
    const act = btn.dataset.share;
    if (act === "open" || act === "more" || act === "home") {
      e.preventDefault();
      go(btn.getAttribute("href"));
      return;
    }
    if (act === "game" || act === "sort") {
      if (act === "game") S.game = btn.dataset.game;
      else S.sort = btn.dataset.sort;
      await loadList(currentView() === "home" ? 6 : listLimit);
      paintShare();
      return;
    }
    if (act === "load-more") { listLimit += 20; await loadList(listLimit); paintShare(); return; }
    if (act === "compose-open") { S.composeOpen = true; paintShare(); return; }
    if (act === "compose-close") { S.composeOpen = false; S.composeError = ""; paintShare(); return; }
    if (act === "compose-send") { await sendPost(); return; }
    if (act === "apply") { await applyPost(btn.dataset.id); return; }
    if (act === "delete-post") { S.deleteConfirm = "post:" + btn.dataset.id; paintShare(); return; }
    if (act === "delete-comment") { S.deleteConfirm = "comment:" + btn.dataset.id; paintShare(); return; }
    if (act === "delete-no") { S.deleteConfirm = ""; paintShare(); return; }
    if (act === "delete-post-yes") {
      try {
        await api("/api/share/posts/" + encodeURIComponent(btn.dataset.id) + "/delete", { method: "POST" });
        toast("已刪除分享");
        S.deleteConfirm = "";
        if (currentView() === "detail") { go("/share"); return; }
        await loadList(currentView() === "home" ? 6 : listLimit);
      } catch (err) { toast(err.message); }
      paintShare();
      return;
    }
    if (act === "delete-comment-yes") {
      try {
        await api("/api/share/comments/" + encodeURIComponent(btn.dataset.id) + "/delete", { method: "POST" });
        S.deleteConfirm = "";
        await loadDetail(S.detailId);
      } catch (err) { toast(err.message); }
      paintShare();
      return;
    }
    if (act === "like") {
      try {
        await api("/api/share/posts/" + encodeURIComponent(btn.dataset.id) + "/like", { method: "POST" });
        await loadDetail(S.detailId);
      } catch (err) { toast(err.status === 401 ? "請先登入才能按讚" : err.message); }
      paintShare();
      return;
    }
    if (act === "comment-send") {
      const body = S.commentDraft.trim();
      if (!body) { S.commentError = "請輸入留言"; paintShare(); return; }
      try {
        await api("/api/share/posts/" + encodeURIComponent(S.detailId) + "/comments", { method: "POST", body: JSON.stringify({ body }) });
        S.commentDraft = "";
        S.commentError = "";
        await loadDetail(S.detailId);
      } catch (err) { S.commentError = err.message; }
      paintShare();
    }
  });

  window.addEventListener("popstate", () => {
    S.detail = null;
    const path = location.pathname;
    if (path === "/share" || path.startsWith("/share/")) { if (window.ShareArea.onSharePage) window.ShareArea.onSharePage(); }
    else if (path === "/" && window.ShareArea.onHome) window.ShareArea.onHome();
    setTimeout(() => { if (window.App) window.App.repaint(); mount(); }, 0);
  });
  window.ShareArea = { mount, state: S };
})();
