
(() => {
  const GAMES = { site: "全站", kings: "國王遊戲", truth: "真心話大冒險", flychess: "飛行棋", balddice: "光頭骰子" };
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const validGame = (g) => Object.prototype.hasOwnProperty.call(GAMES, g);
  const board = document.getElementById("reviews-board");
  let dialog = null, opener = null;
  let gameFilter = "";
  if (board) {
    const q = new URLSearchParams(location.search).get("game");
    if (validGame(q)) gameFilter = q;
  }

  async function api(url, options = {}) {
    const res = await fetch(url, { credentials: "same-origin", ...options });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      const err = new Error(data.error || (res.status === 413 ? "截圖太大，請重新選擇圖片" : "暫時無法完成，請稍後再試"));
      throw err;
    }
    return data;
  }
  function date(ms) {
    return new Date(ms).toLocaleString("zh-TW", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
  }
  function stars(n) {
    return '<span class="rv-stars" aria-label="' + n + ' 顆星">' + "★".repeat(n) + '<span class="rv-stars-off">' + "★".repeat(5 - n) + "</span></span>";
  }
  function entry(game, boardLink = true) {
    game = validGame(game) ? game : "site";
    const href = "/reviews" + (game !== "site" ? "?game=" + encodeURIComponent(game) : "");
    return '<div class="rv-entry"><button type="button" class="rv-entry-btn" data-review-open="' + game + '" data-testid="review-open">分享心得</button>'
      + (boardLink ? '<a class="rv-entry-btn" href="' + href + '" data-testid="reviews-link">玩家心得</a>' : "") + "</div>";
  }

  function loadImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("無法讀取這張圖片，請改用 JPG 或 PNG")); };
      img.src = url;
    });
  }
  function toBlob(canvas, type, quality) {
    return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
  }
  function dataUrl(blob) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = () => reject(new Error("無法讀取圖片"));
      r.readAsDataURL(blob);
    });
  }
  async function encode(img, maxSide, maxBytes) {
    let side = maxSide;
    for (let round = 0; round < 8; round++) {
      const w0 = img.naturalWidth || img.width, h0 = img.naturalHeight || img.height;
      const scale = Math.min(1, side / Math.max(w0, h0));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(w0 * scale));
      canvas.height = Math.max(1, Math.round(h0 * scale));
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.82, 0.68, 0.52, 0.38]) {
        let blob = await toBlob(canvas, "image/webp", quality);
        if (!blob || blob.type !== "image/webp") blob = await toBlob(canvas, "image/jpeg", quality);
        if (blob && blob.size <= maxBytes) return await dataUrl(blob);
      }
      side = Math.max(80, Math.round(side * 0.7));
    }
    throw new Error("圖片壓縮失敗，請改用其他圖片");
  }

  function close() {
    if (!dialog) return;
    const d = dialog;
    dialog = null;
    try { d.close(); } catch {}
    d.remove();
    document.body.classList.remove("rv-no-scroll");
    if (opener && opener.isConnected) opener.focus({ preventScroll: true });
    opener = null;
  }

  function open(game, trigger) {
    if (dialog) return;
    game = validGame(game) ? game : "site";
    const sourcePage = location.pathname;
    opener = trigger || document.activeElement;
    if (window.PlayFlow && window.PlayFlow.closeGear) window.PlayFlow.closeGear();
    const d = document.createElement("dialog");
    dialog = d;
    d.className = "rv-dialog";
    d.setAttribute("aria-labelledby", "rv-title");
    d.setAttribute("data-testid", "review-dialog");
    d.innerHTML = '<div class="rv-panel"><div class="rv-dialog-head"><h2 id="rv-title">分享心得</h2>'
      + '<button type="button" class="rv-close" data-rv-close aria-label="關閉">✕</button></div>'
      + '<form class="rv-form" data-testid="review-form">'
      + '<div class="rv-two"><label>遊戲<select name="game" data-testid="review-game">'
      + Object.keys(GAMES).map((g) => '<option value="' + g + '"' + (g === game ? " selected" : "") + ">" + GAMES[g] + "</option>").join("")
      + '</select></label><label>暱稱<input name="nickname" required maxlength="20" autocomplete="nickname" placeholder="你的暱稱" data-testid="review-nickname"></label></div>'
      + '<fieldset class="rv-rating"><legend>評分（必填）</legend><div class="rv-rating-options">'
      + [1, 2, 3, 4, 5].map((n) => '<label class="rv-star-option" title="' + n + ' 顆星"><input type="radio" name="stars" value="' + n + '" required aria-label="' + n + ' 顆星"><span aria-hidden="true">★</span></label>').join("")
      + '</div></fieldset>'
      + '<label>心得（必填，公開顯示）<textarea name="text" required maxlength="500" rows="4" placeholder="玩起來感覺如何？" data-testid="review-text"></textarea></label>'
      + '<div class="rv-count"><span data-rv-count>0</span>/500</div>'
      + '<label><span>哪裡需要改進 <span class="rv-muted">（選填，只有管理員看得到）</span></span><textarea name="improvement" maxlength="500" rows="3" placeholder="告訴我們可以怎麼做得更好" data-testid="review-improvement"></textarea></label>'
      + '<label><span>截圖 <span class="rv-muted">（選填，1 張，公開顯示）</span></span><input type="file" name="screenshot" accept="image/jpeg,image/png,image/webp,image/*" data-testid="review-file"></label>'
      + '<div class="rv-preview" hidden><img alt="截圖預覽"><button type="button" class="rv-btn" data-rv-remove>移除截圖</button></div>'
      + '<div class="rv-hp" aria-hidden="true"><label>網站<input name="website" tabindex="-1" autocomplete="off"></label></div>'
      + '<p class="rv-muted rv-note">心得與截圖會立即公開，請勿放入個人資料。HTML 與連結會自動移除；裝置、瀏覽器與頁面資訊只提供給管理員。</p>'
      + '<p class="rv-error" role="alert" data-testid="review-error"></p>'
      + '<div class="rv-actions"><button type="button" class="rv-btn" data-rv-close>取消</button><button type="submit" class="rv-btn rv-primary" data-testid="review-submit">送出心得</button></div>'
      + "</form></div>";
    document.body.appendChild(d);
    document.body.classList.add("rv-no-scroll");
    d.showModal();

    const form = d.querySelector("form");
    const error = d.querySelector(".rv-error");
    const preview = d.querySelector(".rv-preview");
    const submit = form.querySelector('[type="submit"]');
    let image = "", thumb = "", compressing = false, sending = false, fileNo = 0, nicknameTouched = false;
    const nick = form.elements.nickname;
    const setNick = (u) => {
      if (u && !nicknameTouched && !nick.value) nick.value = [...String(u.nickname || u.name || "")].slice(0, 20).join("");
    };
    setNick(window.App && window.App.user && window.App.user());
    if (!nick.value) api("/api/me").then((m) => setNick(m.user)).catch(() => {});
    nick.addEventListener("input", () => { nicknameTouched = true; });

    d.addEventListener("cancel", (e) => { e.preventDefault(); if (!sending) close(); });
    for (const type of ["keydown", "keyup", "keypress"]) {
      d.addEventListener(type, (e) => e.stopPropagation());
    }
    d.addEventListener("click", (e) => {
      if (sending) return;
      if (e.target.closest("[data-rv-close]") || e.target === d) close();
      else if (e.target.closest("[data-rv-board]")) {
        const selected = e.target.closest("[data-rv-board]").getAttribute("data-rv-board");
        close();
        if (board) { setFilter(selected === "site" ? "" : selected); }
        else location.href = "/reviews" + (selected !== "site" ? "?game=" + encodeURIComponent(selected) : "");
      } else if (e.target.closest("[data-rv-remove]")) {
        fileNo++; image = ""; thumb = ""; compressing = false;
        form.elements.screenshot.value = "";
        preview.hidden = true;
        submit.disabled = false;
      }
    });
    form.elements.text.addEventListener("input", () => { d.querySelector("[data-rv-count]").textContent = String([...form.elements.text.value].length); });
    form.addEventListener("change", (e) => {
      if (e.target.name !== "stars") return;
      const n = Number(e.target.value);
      d.querySelectorAll(".rv-star-option").forEach((el, i) => el.classList.toggle("is-on", i < n));
    });
    form.elements.screenshot.addEventListener("change", async (e) => {
      const file = e.target.files && e.target.files[0];
      const n = ++fileNo;
      image = ""; thumb = ""; preview.hidden = true; error.textContent = "";
      if (!file) { compressing = false; submit.disabled = false; return; }
      compressing = true; submit.disabled = true;
      try {
        if (!file.type.startsWith("image/")) throw new Error("請選擇圖片檔案");
        if (file.size > 20 * 1024 * 1024) throw new Error("原始圖片請小於 20 MB");
        const img = await loadImage(file);
        const full = await encode(img, 1440, 280000);
        const small = await encode(img, 360, 40000);
        if (n !== fileNo) return;
        image = full; thumb = small;
        preview.querySelector("img").src = small;
        preview.hidden = false;
      } catch (err) {
        if (n === fileNo) { error.textContent = err.message; e.target.value = ""; }
      } finally {
        if (n === fileNo) { compressing = false; submit.disabled = false; }
      }
    });
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (sending || compressing) return;
      error.textContent = "";
      const f = new FormData(form);
      const text = String(f.get("text") || "").trim();
      const nickname = String(f.get("nickname") || "").trim();
      if (!text || !nickname || !f.get("stars")) { error.textContent = "請填寫暱稱、評分和心得"; return; }
      const payload = {
        game: String(f.get("game")), stars: Number(f.get("stars")), nickname, text,
        improvement: String(f.get("improvement") || "").trim(), website: String(f.get("website") || ""),
        page: sourcePage, screen: window.innerWidth + "x" + window.innerHeight,
      };
      if (image) { payload.image = image; payload.thumb = thumb; }
      sending = true; submit.disabled = true; submit.textContent = "送出中…";
      try {
        await api("/api/reviews", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
        if (board) { close(); await loadBoard(true); return; }
        d.querySelector(".rv-panel").innerHTML = '<div class="rv-dialog-head"><h2 id="rv-title">謝謝你的分享</h2><button type="button" class="rv-close" data-rv-close aria-label="關閉">✕</button></div>'
          + '<p data-testid="review-success">你的心得已公開在「玩家心得」。</p>'
          + '<div class="rv-actions"><button type="button" class="rv-btn rv-primary" data-rv-close>繼續使用</button>'
          + (game === "site" && sourcePage !== "/" ? "" : '<button type="button" class="rv-btn" data-rv-board="' + esc(payload.game) + '">查看玩家心得</button>')
          + "</div>";
        const playing = document.body.classList.contains("pm-playing") || (window.App && window.App.playtimeScreen && window.App.playtimeScreen().game);
        if (playing) d.querySelector("[data-rv-board]")?.remove();
        sending = false;
      } catch (err) {
        error.textContent = err.message || "送出失敗，請稍後再試";
        sending = false; submit.disabled = false; submit.textContent = "送出心得";
      }
    });
  }

  let items = [], requestNo = 0, more = false;
  function card(r) {
    return '<article class="rv-card" data-testid="review-card" data-review-id="' + esc(r.id) + '">'
      + '<div class="rv-card-head"><strong>' + esc(r.nickname) + '</strong><span class="rv-tag">' + esc(GAMES[r.game] || "") + "</span></div>"
      + '<div class="rv-card-meta">' + stars(Number(r.stars)) + '<time datetime="' + esc(new Date(r.createdAt).toISOString()) + '">' + esc(date(r.createdAt)) + "</time></div>"
      + '<p class="rv-text">' + esc(r.text) + "</p>"
      + (r.hasImage ? '<a class="rv-shot" href="/api/reviews/' + esc(r.id) + '/image" target="_blank" rel="noopener noreferrer"><img loading="lazy" decoding="async" src="/api/reviews/' + esc(r.id) + '/image?size=thumb" alt="玩家分享的截圖"></a>' : "")
      + "</article>";
  }
  function draw(summary) {
    const sums = new Map((summary || []).map((s) => [s.game, s]));
    if (!board.querySelector(".rv-board-head")) {
      board.innerHTML = '<div class="rv-board-head"><div><h1>玩家心得</h1><p class="rv-muted">聽聽大家怎麼說，也歡迎分享你的使用體驗。</p></div>'
        + '<button type="button" class="rv-btn rv-primary" data-review-board-open data-testid="review-open">分享心得</button></div>'
        + '<div class="rv-summary" data-testid="review-summary"></div>'
        + '<div class="rv-filters" role="group" aria-label="依遊戲篩選">'
        + [["", "全部"]].concat(Object.entries(GAMES)).map(([g, name]) => '<button type="button" data-rv-filter="' + g + '">' + esc(name) + "</button>").join("")
        + '</div><div class="rv-list" data-testid="review-list" aria-live="polite"></div>'
        + '<button type="button" class="rv-btn rv-more" data-rv-more hidden>載入更多</button>';
      const all = board.querySelector(".rv-summary");
      all.addEventListener("click", (e) => {
        const b = e.target.closest("[data-rv-summary]");
        if (b) setFilter(b.getAttribute("data-rv-summary"));
      });
    }
    board.querySelector(".rv-summary").innerHTML = Object.keys(GAMES).map((g) => {
      const s = sums.get(g);
      return '<button type="button" class="rv-average" data-rv-summary="' + g + '"><span>' + GAMES[g] + "</span><strong>" + (s ? "★ " + Number(s.average).toFixed(1) : "—") + "</strong><small>" + (s ? s.count + " 則" : "尚無心得") + "</small></button>";
    }).join("");
    board.querySelectorAll("[data-rv-filter]").forEach((b) => {
      const on = b.getAttribute("data-rv-filter") === gameFilter;
      b.classList.toggle("is-on", on);
      b.setAttribute("aria-pressed", String(on));
    });
    board.querySelector(".rv-list").innerHTML = items.length ? items.map(card).join("") : '<p class="rv-empty">還沒有心得，歡迎成為第一位分享的人。</p>';
    board.querySelector("[data-rv-more]").hidden = !more;
  }
  let lastSummary = [];
  async function loadBoard(reset) {
    const n = ++requestNo;
    if (reset) items = [];
    try {
      const q = new URLSearchParams({ offset: String(items.length), limit: "20" });
      if (gameFilter) q.set("game", gameFilter);
      const d = await api("/api/reviews?" + q);
      if (n !== requestNo) return;
      items = reset ? d.reviews : items.concat(d.reviews);
      more = d.more;
      lastSummary = d.summary;
      draw(lastSummary);
    } catch (e) {
      if (n !== requestNo) return;
      draw(lastSummary);
      const p = document.createElement("p");
      p.className = "rv-error";
      p.textContent = e.message + " ";
      const retry = document.createElement("button");
      retry.type = "button"; retry.className = "rv-btn"; retry.textContent = "重試";
      retry.addEventListener("click", () => loadBoard(true));
      p.appendChild(retry);
      board.querySelector(".rv-list").appendChild(p);
    }
  }
  function setFilter(g) {
    gameFilter = validGame(g) ? g : "";
    const url = "/reviews" + (gameFilter ? "?game=" + encodeURIComponent(gameFilter) : "");
    history.replaceState({}, "", url);
    return loadBoard(true);
  }

  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-review-open]");
    if (b) { e.preventDefault(); open(b.getAttribute("data-review-open"), b); return; }
    if (!board) return;
    const bo = e.target.closest("[data-review-board-open]");
    if (bo) { open(gameFilter || "site", bo); return; }
    const f = e.target.closest("[data-rv-filter]");
    if (f) { setFilter(f.getAttribute("data-rv-filter")); return; }
    if (e.target.closest("[data-rv-more]")) loadBoard(false);
  });

  if (board) {
    let adult = false;
    try { adult = localStorage.getItem("kings-game-adult-ok") === "yes"; } catch {}
    if (adult) loadBoard(true);
    else {
      board.innerHTML = '<section class="rv-card"><h1>玩家心得</h1><p>OB-PARTY GAME 僅限 18 歲以上遊玩。</p><div class="rv-actions"><a class="rv-btn" href="/">返回首頁</a><button type="button" class="rv-btn rv-primary" id="rv-age">我已滿 18 歲</button></div></section>';
      document.getElementById("rv-age").addEventListener("click", () => {
        try { localStorage.setItem("kings-game-adult-ok", "yes"); } catch {}
        board.innerHTML = "";
        loadBoard(true);
      });
    }
  }
  window.OBReviews = { entry, open };
})();
