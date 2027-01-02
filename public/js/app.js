(() => {
  const app = {
    mode: "boot",
    joinCode: "",
    booted: false,
    soundOn: localStorage.getItem("kg-sound") !== "off",
    busy: false,
  };

  let socket = null;

  function ensureSocket() {
    if (socket) return socket;
    socket = io({ transports: ["websocket", "polling"] });
    Online.init(socket);
    Tod.init(socket);
    Fly.init(socket);
    socket.on("connect", onSocketConnect);
    socket.on("disconnect", onSocketDisconnect);
    return socket;
  }

  function $(id) { return document.getElementById(id); }

  function roomLink(code) {
    const url = new URL(location.origin + location.pathname);
    url.searchParams.set("room", code);
    return url.toString();
  }

  function urlRoom() {
    return new URLSearchParams(location.search).get("room")?.toUpperCase().replace(/[^A-Z0-9]/g, "") || "";
  }

  function setRoomUrl(code) {
    const url = new URL(location.href);
    if (url.searchParams.get("room") === code) return;
    url.searchParams.set("room", code);
    history.replaceState({ room: code }, "", url);
  }

  function clearRoomUrl() {
    const url = new URL(location.href);
    if (!url.searchParams.has("room")) return;
    url.searchParams.delete("room");
    history.replaceState({}, "", url.pathname);
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch { /* fall through */ }
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-9999px";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }

  let audioCtx = null;
  function blip(freq = 660, dur = 0.08) {
    if (!app.soundOn) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audioCtx = audioCtx || new Ctx();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.value = 0.035;
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
    osc.stop(audioCtx.currentTime + dur);
  }

  function updateChrome() {
    const pill = $("round-pill");
    const leave = $("leave-btn");
    const sound = $("sound-btn");
    const userBtn = $("user-btn");
    const loginBtn = $("login-btn");
    userBtn.hidden = !app.user;
    loginBtn.hidden = Boolean(app.user);
    userBtn.textContent = app.user ? app.user.nickname : "";
    const adminLink = $("admin-link");
    if (adminLink) adminLink.hidden = !(app.user && app.isAdmin);
    const logoutBtn = $("logout-btn");
    if (logoutBtn) logoutBtn.hidden = !app.user;
    let round = 0;
    let showLeave = false;
    if (app.mode === "online" && Online.state?.round) round = Online.state.round;
    if (app.mode === "solo" && Solo.model?.round) round = Solo.model.round;
    if (app.mode === "editor" && app.editorFrom === "online" && Online.state?.round) round = Online.state.round;
    if (app.mode === "editor" && app.editorFrom === "solo" && Solo.model?.round) round = Solo.model.round;
    if (app.mode === "online" || app.mode === "solo") showLeave = true;
    pill.hidden = !(round > 0);
    pill.textContent = round > 0 ? `第 ${round} 回合` : "";
    leave.hidden = !showLeave;
    leave.textContent = app.mode === "solo" ? "結束" : "離開";
    sound.innerHTML = KG.speaker(app.soundOn);
    sound.setAttribute("aria-pressed", app.soundOn ? "true" : "false");
    sound.setAttribute("aria-label", app.soundOn ? "關閉音效" : "開啟音效");
    document.body.dataset.mode = app.mode;
    $("net-banner").hidden = !(app.mode === "online" && Online.reconnecting);
  }

  function adultOk() {
    return localStorage.getItem("kings-game-adult-ok") === "yes";
  }

  function ageGateHtml() {
    return `<section class="screen age-gate" data-testid="age-gate">
      <p class="eyebrow">18+</p>
      <h1>OB-PARTY GAME</h1>
      <p class="lede">這是給滿 18 歲、彼此同意的派對。懲罰裡有曖昧、肢體靠近、親暱，以及可以選擇的喝酒。</p>
      <p class="fine">任何人都可以跳過，也可以喝酒代替。不願意被碰或被親，直接說就好。</p>
      <div class="stack">
        <button type="button" class="btn btn-primary" data-action="age-yes" data-testid="age-yes">我已滿 18 歲</button>
        <button type="button" class="btn btn-ghost" data-action="age-no">未滿 18 歲</button>
      </div>
    </section>`;
  }

  function underageHtml() {
    return `<section class="screen age-gate">
      <p class="eyebrow">18+</p>
      <h1>這款只給成人</h1>
      <p class="lede">未滿 18 歲請不要玩。等你成年，再回來當國王。</p>
    </section>`;
  }

  function editorHtml() {
    const blocks = (app.editDeck?.levels || []).map((level, index) => `
      <section class="glass editor-level">
        <label class="field"><span class="field-label">Lv${index + 6} 名稱</span>
          <input data-field="level-name" data-level="${level.id}" maxlength="8" value="${KG.esc(level.name)}" />
        </label>
        <div class="editor-list">${level.entries.map((entry) => `
          <div class="entry-row">
            <input data-field="entry-text" data-level="${level.id}" data-id="${KG.esc(entry.id)}" maxlength="80" value="${KG.esc(entry.template)}" />
            <button type="button" class="text-btn danger" data-action="delete-entry" data-level="${level.id}" data-id="${KG.esc(entry.id)}">刪除</button>
          </div>`).join("")}
        </div>
        <label class="field"><span class="field-label">加一條，用 {a} 和 {b} 當號碼</span>
          <input id="new-${level.id}" maxlength="80" placeholder="{a}號 對 {b}號 …" />
        </label>
        <button type="button" class="btn btn-ghost" data-action="add-entry" data-level="${level.id}">加入這一條</button>
      </section>`).join("");
    return `<section class="screen" data-testid="deck-editor">
      <p class="eyebrow">自訂 Lv6 / Lv7</p>
      <h1>自訂懲罰</h1>
      <p class="lede">存在這台手機。開房時會同步給這一房的每個人，重新整理也不會消失。</p>
      ${blocks}
      <div class="stack">
        <button type="button" class="btn btn-primary" data-action="save-deck" data-testid="save-deck">儲存並同步</button>
        <button type="button" class="btn btn-ghost" data-action="reset-deck">恢復範例</button>
        <button type="button" class="btn btn-ghost" data-action="close-editor">返回</button>
      </div>
    </section>`;
  }

  function currentGame() {
    const m = String(app.mode || "");
    if (m === "mydeck") return app.myDeckFrom === "truth" ? "truth" : "kings";
    if (["editor", "online", "solo", "create", "join", "kings"].includes(m)) return "kings";
    if (m.startsWith("tod-")) return "truth";
    if (m.startsWith("fly")) return "flychess";
    if (m.startsWith("bald")) return "balddice";
    if (m === "share") return "share";
    return "";
  }
  function render() {
    if (!window.Visibility) return renderContent();
    const game = currentGame();
    if (!game) return renderContent();
    const required = ["game:" + game];
    if (app.mode === "create") required.push("kings:create");
    if (app.mode === "join") required.push("kings:join");
    if (app.mode === "tod-setup" && ["create", "join"].includes(app.todSetup)) required.push("truth:" + app.todSetup);
    if (app.mode === "fly-setup" && ["create", "join"].includes(app.flySetup)) required.push("flychess:" + app.flySetup);
    if (app.mode === "fly-solo" && window.Fly && Fly.game()) required.push(...Visibility.flyKeys(Fly.game().mode));
    if (app.mode === "fly-online" && window.Fly && Fly.game()) required.push(...Visibility.flyKeys(Fly.game().mode));
    if (Visibility.blocked(required)) return Visibility.preparing();
    const html = renderContent();
    const active = required.slice();
    if (game === "balddice" && window.Bald) {
      active.push("bald:mode:" + Bald.mode);
      if (Bald.mode === "qingqu" && Bald.screen !== "lobby") active.push("bald:ver:" + Bald.qVersionId());
    }
    const shown = Visibility.notice(active);
    if (!shown) return html;
    // Insert the administrator notice at the beginning of the outer screen.
    const match = /^\s*<section\b[^>]*>/.exec(html);
    return match ? match[0] + shown + html.slice(match[0].length) : shown + html;
  }
  function renderContent() {
    if (!adultOk()) {
      if (app.mode === "underage") return underageHtml();
      const gate = ageGateHtml();
      const intro = window.OBSeo && !app.user && ["public-intro", "lobby", "boot"].includes(app.mode) ? window.OBSeo.intro() : "";
      const end = gate.lastIndexOf("</section>");
      return intro && end >= 0 ? gate.slice(0, end) + intro + gate.slice(end) : gate;
    }
    if (app.mode === "public-intro") {
      const page = window.OBSeo && window.OBSeo.current(app.publicIntroPath);
      if (page) return page.intro;
      return lobbyHtml();
    }
    if (window.DeckVersions) {
      const kingsModes = ["solo", "online", "kings", "create", "join"];
      if (kingsModes.includes(app.mode) && DeckVersions.editing("kings")) return DeckVersions.editorHtml("kings");
      if (String(app.mode).startsWith("tod-") && app.mode !== "tod-editor" && DeckVersions.editing("truth")) return DeckVersions.editorHtml("truth");
    }
    if (app.mode === "visibility-blocked") {
      if (window.Visibility && Visibility.blocked(app.visibilityBlocked)) return Visibility.preparing();
      return '<section class="screen"><h1>現在可以遊玩了</h1><button type="button" class="btn btn-primary" data-action="go-lobby">回派對大廳</button></section>';
    }
    if (app.mode === "shell-setup" && window.GameShell) return GameShell.setupHtml(GameShell.activeGame());
    if (app.mode === "mydeck" && window.MyDeck) return MyDeck.html();
    if (app.mode === "editor") return editorHtml();
    if (app.mode === "online") return Online.html();
    if (app.mode === "solo") return Solo.html();
    if (app.mode === "create") return createHtml();
    if (app.mode === "join") return joinHtml();
    if (app.mode === "login") return loginHtml();

    if (app.mode === "tod-menu" || app.mode === "tod-solo" || app.mode === "tod-online" || app.mode === "tod-setup" || app.mode === "tod-editor") return todHtml();
    if (String(app.mode).startsWith("fly")) return flyHtml();
    if (String(app.mode).startsWith("bald")) {
      if (Bald.screen === "lobby" && !Bald.rulesOpen && window.GameShell) return GameShell.menuHtml("balddice");
      return Bald.html();
    }
    if (app.mode === "kings") return homeHtml();
    if (app.mode === "share") return `<section class="screen share-screen" data-testid="share-page"></section>`;
    if (app.mode === "boot") {
      const page = window.OBSeo && !app.user && !window.OBSeo.privateNow() ? window.OBSeo.current() : null;
      if (page) return page.intro;
      return `<section class="screen boot"><p class="eyebrow">OB-PARTY GAME</p><h1>正在進來…</h1></section>`;
    }
    return lobbyHtml();
  }

  function lobbyHtml() {
    return `<section class="screen" data-testid="party-lobby">
      <p class="eyebrow">今晚玩什麼</p>
      <h1>OB-PARTY GAME</h1>
      <p class="lede">四個遊戲都在這裡。進遊戲前要先登入，暱稱會自動帶進去。</p>
      <p class="fine">僅限 18 歲以上。可以跳過，也可以喝酒代替。</p>
      ${Visibility.item('game:kings', `<button type="button" class="game-card glass" data-action="go-kings" data-testid="game-kings">
        <span class="eyebrow">國王遊戲</span>
        <strong>秘密抽牌，國王對號碼下令</strong>
        <span class="fine">開房、QR、單機，Lv1 到 Lv7 都在。</span>
      </button>`)}
      ${Visibility.item('game:truth', `<button type="button" class="game-card glass" data-action="go-truth" data-testid="game-truth">
        <span class="eyebrow">真心話大冒險</span>
        <strong>抽人、選題、換一題或罰喝</strong>
        <span class="fine">單機和開房都可以，題庫也分七層。</span>
      </button>`)}
      ${Visibility.item('game:flychess', `<button type="button" class="game-card glass" data-action="go-fly" data-testid="game-fly">
        <span class="eyebrow">飛行棋</span>
        <strong>擲骰走棋，踩到任務就挑戰</strong>
        <span class="fine">經典、情侶、KTV、深夜和自訂，單機或開房。</span>
      </button>`)}
      ${Visibility.item('game:balddice', `<button type="button" class="game-card glass" data-action="go-bald" data-testid="game-bald">
        <span class="eyebrow">光頭骰子</span>
        <strong>6 顆單面骰・彩池搶分 / 自由搖骰碗</strong>
        <span class="fine">盲公骰，每顆只有一面有點數，光頭就是 0 點。</span>
      </button>`)}
      ${window.OBReviews ? window.OBReviews.entry("site") : ""}
      ${!app.user && window.OBSeo ? window.OBSeo.links() : ""}
    </section>`;
  }

  function loginHtml() {
    const register = app.authTab === "register";
    const providers = app.providers || {};
    const next = encodeURIComponent("/");
    const quick = [];
    if (providers.ob?.enabled) {
      quick.push(`<a class="btn btn-ob" data-testid="ob-login" href="/auth/ob/start?next=${next}">OB 帳號快速登入</a>`);
    }
    if (providers.line?.enabled) {
      quick.push(`<a class="btn btn-line" data-testid="line-login" href="/auth/line/start?next=${next}">使用 LINE 登入</a>`);
    }
    if (providers.google?.enabled) {
      quick.push(`<div id="google-btn" class="google-btn" data-testid="google-login"></div>`);
    }
    return `<section class="screen" data-testid="login-view">
      <p class="eyebrow">OB-PARTY GAME</p>
      <h1>${register ? "註冊" : "登入"}</h1>
      ${app.loginError ? `<p class="login-error" data-testid="login-error">${KG.esc(app.loginError)}</p>` : ""}
      ${quick.length ? `<div class="stack quick-login">${quick.join("")}</div><p class="login-divider">或使用帳密登入</p>` : ""}
      <div class="btn-row">
        <button type="button" class="btn ${register ? "btn-ghost" : "btn-primary"}" data-action="auth-login-tab">登入</button>
        <button type="button" class="btn ${register ? "btn-primary" : "btn-ghost"}" data-action="auth-register-tab" data-testid="auth-register-tab">註冊</button>
      </div>
      <form data-action="${register ? "register" : "login"}" class="stack">
        <label class="field"><span class="field-label">帳號或 Email</span>
          <input id="auth-user" name="username" required autocomplete="username" /></label>
        <label class="field"><span class="field-label">密碼</span>
          <input id="auth-pass" name="password" type="password" required minlength="8" autocomplete="${register ? "new-password" : "current-password"}" /></label>
        ${register ? `<label class="field"><span class="field-label">暱稱</span>
          <input id="auth-nick" name="nickname" maxlength="12" required /></label>` : ""}
        <button type="submit" class="btn btn-primary" data-testid="${register ? "register-submit" : "login-submit"}">${register ? "建立帳號" : "登入"}</button>
      </form>
      <button type="button" class="text-btn" data-action="go-lobby">先回大廳看看</button>
    </section>`;
  }

  function flyHtml() {
    if (app.mode === "fly-editor") return Fly.editorHtml(app.flyEdit || FlyStore.loadTasks());
    if (app.mode === "fly-setup") return Fly.setupHtml(app.flySetup);
    if (app.mode === "fly-solo" || app.mode === "fly-online") return Fly.html();
    if (window.GameShell) return GameShell.menuHtml("flychess");
    return Fly.menuHtml();
  }

  function todHtml() {
    if (app.mode === "tod-editor") return Tod.editorHtml(app.todEdit || TodStore.loadDeck());
    if (app.mode === "tod-setup") return Tod.setupHtml(app.todSetup);
    if (app.mode === "tod-solo" || app.mode === "tod-online") return Tod.html();
    if (window.GameShell) return GameShell.menuHtml("truth");
    return Tod.menuHtml();
  }

  function homeHtml() {
    if (window.GameShell) return GameShell.menuHtml("kings");
    return `<section class="screen" data-testid="home">
      <p class="eyebrow">手機開局 · 不用下載</p>
      <h1>誰是國王</h1>
      <p class="lede">每人秘密抽一張牌。國王對號碼下成人懲罰，揭曉之前，沒人知道中招的是誰。</p>
      <p class="fine">僅限 18 歲以上。可以跳過，也可以喝酒代替。</p>
      <div class="stack">
        ${window.Visibility ? Visibility.item('kings:create', `<button type="button" class="btn btn-primary" data-action="go-create">開一間房</button>`) : `<button type="button" class="btn btn-primary" data-action="go-create">開一間房</button>`}
        ${window.Visibility ? Visibility.item('kings:join', `<button type="button" class="btn btn-ghost" data-action="go-join">我有房間代碼</button>`) : `<button type="button" class="btn btn-ghost" data-action="go-join">我有房間代碼</button>`}
        <button type="button" class="btn btn-ghost" data-action="go-solo">單機傳手機</button>
        <button type="button" class="btn btn-ghost mydeck-entry" data-action="mydeck-open" data-game="kings" data-testid="mydeck-entry-kings">專屬題庫</button>
      </div>
      <ol class="steps">
        <li><b>1</b><span>開一間房，把代碼或 QR 傳給朋友。</span></li>
        <li><b>2</b><span>各自在自己的手機上抽牌，只有自己看得到。</span></li>
        <li><b>3</b><span>國王下令，主持人再揭曉被點到的號碼是誰。</span></li>
      </ol>
      <button type="button" class="text-btn" data-action="rules">怎麼玩、什麼不能做</button>
    </section>`;
  }

  function createHtml() {
    return `<section class="screen">
      <p class="eyebrow">開房間</p>
      <h1>先取一個暱稱</h1>
      <p class="lede">朋友會看到這個名字。牌發下來之後，只有你看得到自己的那張。</p>
      <form data-action="create-room" class="stack">
        <label class="field"><span class="field-label">暱稱</span>
          <input id="nick-input" name="nickname" maxlength="12" required placeholder="例如 小雨" autocomplete="nickname" enterkeyhint="done" value="${KG.esc(app.user?.nickname || "")}" />
        </label>
        <button type="submit" class="btn btn-primary" data-testid="create-room">建立房間</button>
      </form>
      <button type="button" class="btn btn-ghost" data-action="go-home">返回</button>
    </section>`;
  }

  function joinHtml() {
    const invited = Boolean(app.joinCode);
    return `<section class="screen">
      <p class="eyebrow">${invited ? "你被邀請了" : "加入房間"}</p>
      <h1>${invited ? "進這一局" : "輸入代碼"}</h1>
      <p class="lede">${invited ? "取個暱稱就能坐下。人到齊，主持人就會發牌。" : "跟主持人要 4 碼房間代碼。"}</p>
      <form data-action="join-room" class="stack">
        <label class="field"><span class="field-label">房間代碼</span>
          <input id="code-input" class="code-input" name="code" maxlength="6" required value="${KG.esc(app.joinCode)}" placeholder="K7MQ" autocapitalize="characters" autocomplete="off" enterkeyhint="next" />
        </label>
        <label class="field"><span class="field-label">暱稱</span>
          <input id="nick-input" name="nickname" maxlength="12" required placeholder="例如 豆子" autocomplete="nickname" enterkeyhint="done" value="${KG.esc(app.user?.nickname || "")}" />
        </label>
        <button type="submit" class="btn btn-primary" data-testid="join-room">加入房間</button>
      </form>
      <button type="button" class="btn btn-ghost" data-action="go-home">返回</button>
    </section>`;
  }


  function measureFlyTextarea(el, withCaret) {
    const cs = getComputedStyle(el);
    let mirror = document.getElementById("fly-textarea-mirror");
    if (!mirror) {
      mirror = document.createElement("div");
      mirror.id = "fly-textarea-mirror";
      mirror.setAttribute("aria-hidden", "true");
      document.body.appendChild(mirror);
    }
    mirror.style.cssText = "position:fixed;top:0;left:-10000px;visibility:hidden;pointer-events:none;height:auto;min-height:0;max-height:none;margin:0;overflow:hidden;box-sizing:border-box;white-space:pre-wrap;contain:strict;contain:layout style;";
    const width = el.getBoundingClientRect().width || parseFloat(cs.width) || 0;
    mirror.style.width = width + "px";
    for (const prop of ["fontFamily", "fontSize", "fontWeight", "fontStyle", "lineHeight", "letterSpacing", "wordSpacing", "textTransform", "textIndent", "textAlign", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft", "borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth", "borderStyle", "tabSize"]) {
      mirror.style[prop] = cs[prop];
    }
    mirror.style.borderStyle = "solid";
    mirror.style.overflowWrap = cs.overflowWrap === "normal" ? "break-word" : cs.overflowWrap;
    mirror.style.wordBreak = cs.wordBreak;
    const value = el.value || "";
    mirror.textContent = "";
    const caret = Math.max(0, Math.min(value.length, el.selectionEnd ?? value.length));
    let marker = null;
    if (withCaret) {
      mirror.appendChild(document.createTextNode(value.slice(0, caret)));
      marker = document.createElement("span");
      marker.textContent = "\u200b";
      mirror.appendChild(marker);
      mirror.appendChild(document.createTextNode(value.slice(caret)));
    } else {
      mirror.appendChild(document.createTextNode(value));
    }
    mirror.appendChild(document.createTextNode("\u200b"));
    const height = mirror.getBoundingClientRect().height;
    let caretTop = 0;
    let caretBottom = 0;
    if (marker) {
      const m = marker.getBoundingClientRect();
      const base = mirror.getBoundingClientRect();
      caretTop = m.top - base.top;
      caretBottom = m.bottom - base.top;
    }
    mirror.textContent = "";
    return { height, caretTop, caretBottom };
  }

  function autoSizeTextarea(el, trackCaret = false) {
    if (!el || el.hidden || el.tagName !== "TEXTAREA") return;
    const saved = [];
    const seen = new Set();
    for (let node = el.parentElement; node; node = node.parentElement) {
      saved.push({ node, top: node.scrollTop, left: node.scrollLeft });
      seen.add(node);
    }
    const doc = document.scrollingElement;
    if (doc && !seen.has(doc)) saved.push({ node: doc, top: doc.scrollTop, left: doc.scrollLeft });

    const measured = measureFlyTextarea(el, trackCaret);
    const min = el.closest && el.closest(".fly-cell-row") ? 64 : 120;
    const height = Math.max(min, Math.ceil(measured.height) + 2);
    const next = height + "px";
    if (el.style.height !== next) el.style.height = next;
    for (const item of saved) {
      if (item.node.scrollTop !== item.top) item.node.scrollTop = item.top;
      if (item.node.scrollLeft !== item.left) item.node.scrollLeft = item.left;
    }
    if (el.scrollTop) el.scrollTop = 0;
    if (!trackCaret || document.activeElement !== el) return;

    let scroller = null;
    for (let node = el.parentElement; node; node = node.parentElement) {
      const oy = getComputedStyle(node).overflowY;
      if ((oy === "auto" || oy === "scroll") && node.scrollHeight > node.clientHeight + 1) { scroller = node; break; }
    }
    scroller = scroller || doc;
    if (!scroller) return;
    const vv = window.visualViewport;
    let visibleTop = vv ? vv.offsetTop : 0;
    let visibleBottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
    if (scroller !== doc && scroller !== document.documentElement && scroller !== document.body) {
      const r = scroller.getBoundingClientRect();
      visibleTop = Math.max(visibleTop, r.top + scroller.clientTop);
      visibleBottom = Math.min(visibleBottom, r.top + scroller.clientTop + scroller.clientHeight);
    }
    const top = el.getBoundingClientRect().top;
    const caretTop = top + measured.caretTop;
    const caretBottom = top + measured.caretBottom;
    if (caretBottom > visibleBottom - 4) scroller.scrollTop += Math.ceil(caretBottom - visibleBottom + 8);
    else if (caretTop < visibleTop + 2) scroller.scrollTop -= Math.ceil(visibleTop + 8 - caretTop);
  }

  function preserveClosed() {
    return Boolean(Fly.skipCellsRestore);
  }

  function autoSizeHotTextareas() {
    document.querySelectorAll(".hot-editor-card textarea").forEach(autoSizeTextarea);
  }

  function playtimeScreen() {
    const m = String(app.mode || "");
    const account = app.user?.id ? String(app.user.id) : "";
    const result = (game) => ({ game: game || "", account });
    const pause = () => ({ pause: true, account });
    if (!adultOk()) return result("");
    const view = $("view");
    if (view?.querySelector(':scope > [data-testid="hidden-game"]')) return result("");
    const editor = m === "editor" || m === "tod-editor" || m === "fly-editor" || m === "mydeck"
      || (window.DeckVersions && (
        (["solo", "online"].includes(m) && DeckVersions.editing("kings"))
        || (["tod-solo", "tod-online"].includes(m) && DeckVersions.editing("truth"))));
    if (editor) return pause();

    if (m === "solo" && window.Solo?.model && Solo.model.phase !== "setup" && Solo.active) return result("kings");
    const onlineActive = (s) => Boolean(s && s.status && !["lobby", "closed", "ended"].includes(s.status));
    if (m === "online" && window.Online && onlineActive(Online.state)) return result("kings");
    if (m === "tod-solo" && window.Tod && Tod.mode === "solo" && Tod.solo) return result("truth");
    if (m === "tod-online" && window.Tod && Tod.mode === "online" && onlineActive(Tod.state)) return result("truth");
    if ((m === "fly-solo" || m === "fly-online") && window.Fly) {
      if (m === "fly-online" && !onlineActive(Fly.state)) return result("");
      const g = Fly.game();
      if (!g || (m === "fly-solo" && Fly.mode !== "solo") || (m === "fly-online" && Fly.mode !== "online")) return result("");
      if (Fly.wizardStep) return pause();
      if (["won", "celebrate"].includes(g.status)) return result("");
      return result("flychess");
    }
    if (m.startsWith("bald") && window.Bald && Bald.screen === "play") {
      if (Bald.mode === "pool" && Bald.game && Bald.game.status === "over") return result("");
      return result("balddice");
    }
    const marked = view?.querySelector("[data-playtime-game]");
    const registered = window.GameRegistry ? GameRegistry.list() : [];
    for (const g of registered) {
      if (m === g.id + "-play" || (g.playModes && g.playModes.includes(m))) return result(g.id);
      if (marked && marked.getAttribute("data-playtime-game") === g.id) return result(g.id);
    }
    return result("");
  }

  function paint({ resetScroll = false } = {}) {
    const hotBody = document.querySelector(".hot-editor-body");
    const hotScroll = hotBody ? hotBody.scrollTop : 0;
    const hotCard = document.querySelector(".hot-editor-card");
    const hotCardScroll = hotCard ? hotCard.scrollTop : 0;
    const cellsCard = document.querySelector(".fly-cells-card");
    const cellsState = cellsCard && !cellsCard.hasAttribute("data-bald-cards") ? {
      scroll: cellsCard.scrollTop,
      values: [...cellsCard.querySelectorAll("textarea")].map((el) => [el.id, el.value, el.dataset.initial]),
      types: [...cellsCard.querySelectorAll("[data-cell-row]")].map((row) => {
        const index = row.dataset.cellRow;
        return { index, kind: document.getElementById("fly-board-type-" + index).value, steps: document.getElementById("fly-board-steps-" + index).value, changed: row.dataset.changed, punishment: row.dataset.punishment };
      }),
      bulkOpen: !document.getElementById("fly-cells-bulk-panel")?.hidden,
      status: document.getElementById("fly-cells-status")?.textContent || "",
      statusHidden: document.getElementById("fly-cells-status")?.hidden ?? true,
    } : null;
    const view = $("view");
    const active = document.activeElement;
    const focusId = active?.id;
    const selStart = active?.selectionStart;
    const selEnd = active?.selectionEnd;
    const scrollY = window.scrollY;
    const nextHtml = render();
    if (window.StablePlay) StablePlay.render(view, nextHtml);
    else view.innerHTML = nextHtml;
    if (window.OBHotUI) OBHotUI.sync(app.mode);
    updateChrome();
    if (window.PlayFlow) PlayFlow.sync();
    if (window.StablePlay) StablePlay.fit();
    if (window.TaskActions) TaskActions.fitText();
    if (focusId) {
      const next = document.getElementById(focusId);
      if (next) {
        next.focus({ preventScroll: true });
        if (typeof selStart === "number" && next.setSelectionRange) {
          try { next.setSelectionRange(selStart, selEnd); } catch { /* ignore */ }
        }
      }
    }
    if (resetScroll) window.scrollTo(0, 0);
    else window.scrollTo(0, scrollY);
    const nextBody = document.querySelector(".hot-editor-body");
    if (nextBody) nextBody.scrollTop = hotScroll;
    const nextCard = document.querySelector(".hot-editor-card");
    if (nextCard) nextCard.scrollTop = hotCardScroll;
    autoSizeHotTextareas();
    const nextCells = document.querySelector(".fly-cells-card");
    if (cellsState && nextCells && !preserveClosed(nextCells)) {
      for (const [id, value, initial] of cellsState.values) {
        const el = document.getElementById(id);
        if (el) { el.value = value; if (initial !== undefined) el.dataset.initial = initial; }
      }
      for (const state of cellsState.types) {
        const row = nextCells.querySelector('[data-cell-row="' + state.index + '"]');
        if (!row) continue;
        row.dataset.changed = state.changed;
        if (state.punishment !== undefined) row.dataset.punishment = state.punishment;
        showCellEditorType(state.index, state.kind, Number(state.steps));
      }
      const panel = document.getElementById("fly-cells-bulk-panel");
      if (cellsState.bulkOpen && panel) {
        panel.hidden = false;
        nextCells.querySelector(".fly-cell-list").hidden = true;
        nextCells.querySelector('[data-action="fly-cells-bulk"]').textContent = "返回逐格編輯";
        autoSizeTextarea(document.getElementById("fly-cells-bulk-text"));
      }
      const status = document.getElementById("fly-cells-status");
      if (status) { status.textContent = cellsState.status; status.hidden = cellsState.statusHidden; }
      nextCells.scrollTop = cellsState.scroll;
    }
    const sizedCells = document.querySelector(".fly-cells-card");
    if (sizedCells) {
      const savedTop = cellsState ? cellsState.scroll : sizedCells.scrollTop;
      sizedCells.querySelectorAll(".fly-cell-row textarea").forEach((area) => autoSizeTextarea(area));
      sizedCells.scrollTop = savedTop;
    }
    const baldBulkPanel = document.getElementById("bald-q-bulk-panel");
    if (baldBulkPanel && !baldBulkPanel.hidden) autoSizeTextarea(document.getElementById("bald-q-bulk"));
    if (app.mode === "login") mountGoogle();
    if (window.ShareArea) ShareArea.mount();
    try { window.OBPlaytime?.sync(); } catch {}
    if (window.OBSeo) window.OBSeo.sync(app.mode);
  }

  async function loadProviders() {
    try {
      const res = await fetch("/api/auth/providers", { credentials: "same-origin" });
      const data = await res.json();
      app.providers = data.providers || {};
    } catch {
      app.providers = {};
    }
  }

  function mountGoogle() {
    const host = document.getElementById("google-btn");
    const clientId = app.providers?.google?.clientId;
    if (!host || !clientId) return;
    const render = () => {
      if (!window.google?.accounts?.id || !document.getElementById("google-btn")) return;
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: async (response) => {
          const res = await fetch("/api/auth/google", {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ credential: response.credential }),
          });
          const data = await res.json();
          if (!data.ok) {
            KG.toast(data.error || "Google 登入沒完成");
            return;
          }
          app.user = data.user;
          showLobby();
        },
      });
      window.google.accounts.id.renderButton(host, {
        theme: "filled_black",
        size: "large",
        width: 320,
        text: "signin_with",
        locale: "zh_TW",
      });
    };
    if (window.google?.accounts?.id) {
      render();
      return;
    }
    if (document.getElementById("google-gsi")) return;
    const script = document.createElement("script");
    script.id = "google-gsi";
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.onload = render;
    document.head.appendChild(script);
  }

  function showHome({ resetScroll = true, clearUrl = false } = {}) {
    if (app.mode === "solo") Solo.stop();
    app.mode = "kings";
    if (clearUrl) clearRoomUrl();
    paint({ resetScroll });
  }

  function showCreate() {
    app.mode = "create";
    paint({ resetScroll: true });
    $("nick-input")?.focus();
  }

  function showJoin(code = "") {
    app.mode = "join";
    app.joinCode = code || "";
    paint({ resetScroll: true });
    const field = code ? $("nick-input") : $("code-input");
    field?.focus();
  }

  function showSolo() {
    Online.active = false;
    if (window.GameShell) { GameShell.openSetup("kings"); return; }
    Solo.start();
    app.mode = "solo";
    paint({ resetScroll: true });
  }

  function enterOnline(resetScroll) {
    app.mode = "online";
    Online.reconnecting = false;
    if (Online.state?.code) setRoomUrl(Online.state.code);
    paint({ resetScroll });
  }

  function draftContext() {
    if (app.mode === "online" && Online.state?.status === "command" && Online.state.you?.card?.role === "king") {
      return { draft: Online.draft, numberMax: Online.state.numberMax };
    }
    if (app.mode === "solo" && Solo.model?.phase === "command") {
      return { draft: Solo.model.draft, numberMax: Solo.model.seats.length - 1 };
    }
    return null;
  }

  async function publish() {
    const ctx = draftContext();
    if (!ctx) return;
    const payload = Deck.payload(ctx.draft);
    if (!payload.text) {
      KG.toast("先寫一條命令");
      return;
    }
    if ([...payload.text].length > 80) {
      KG.toast("命令太長了，80 字以內就好");
      return;
    }
    if (app.mode === "solo") {
      Solo.publish(payload);
      paint({ resetScroll: true });
      blip(520, 0.12);
      return;
    }
    const res = await Online.emit("game:command", payload);
    if (!res.ok) KG.toast(res.error || "命令沒送出去");
  }

  let courtFateTimer = null;

  async function route(action, el) {
    if (String(action).startsWith("shell-") && window.GameShell) { GameShell.handle(action, el); return; }
    if (String(action).startsWith("mydeck-") && window.MyDeck) { MyDeck.handle(action, el); return; }
    if (String(action).startsWith("dv-") && window.DeckVersions) { DeckVersions.handle(action, el); return; }
    if (action === "version-move" || action === "version-order-edit") {
      if (action === "version-move") {
        const active = document.activeElement;
        document.querySelectorAll('.fly-version-name[id^="bald-ver-name-"]').forEach((input) => {
          const id = input.id.slice("bald-ver-name-".length);
          const current = Bald.versionInfo(id);
          if (current && input.value.trim() && input.value.trim() !== current.name) Bald.renameVersion(id, input.value);
        });
        commitVersionNames();
        if (active?.classList?.contains("fly-version-name")) active.blur();
        if (!document.body.contains(el)) {
          const key = el.dataset.orderList, id = el.dataset.orderId, dir = el.dataset.orderDir;
          el = [...document.querySelectorAll('[data-action="version-move"]')].find((b) => b.dataset.orderList === key && b.dataset.orderId === id && b.dataset.orderDir === dir) || el;
        }
      }
      VersionOrder.handle(el);
      return;
    }
    if (action.startsWith("bq-")) return Bald.qAction(action, el);
    if (action === "confirm-yes") return KG.closeModal(true);
    if (action === "confirm-no" || action === "close-modal") return KG.closeModal(false);
    if (action === "go-home") return showHome({ clearUrl: false });
    if (action === "go-lobby") return showLobby();
    if (action === "go-login") {
      app.mode = "login";
      app.loginError = "";
      await loadProviders();
      paint({ resetScroll: true });
      return;
    }
    if (["go-kings", "go-truth", "go-fly", "go-bald"].includes(action) && window.Visibility) {
      await Visibility.refresh();
    }
    if (action === "go-kings") return enterKings();
    if (action === "go-truth") return enterTruth();
    if (action === "go-fly") return enterFly();
    if (action === "go-bald") return enterBald();
    if (action === "bald-mode") return Bald.switchMode(el.dataset.mode);
    if (action === "bald-start") { Bald.startPool(); paint({ resetScroll: true }); return; }
    if (action === "bald-start-free") { Bald.startFree(); paint({ resetScroll: true }); return; }
    if (action === "bald-roll") return Bald.roll();
    if (action === "bald-again") { Bald.game = BaldRules.createPoolGame(Bald.setup); window.OBStats?.play("balddice"); Bald.game.round = (Bald.roundSeen || 1) + 1; Bald.roundSeen = Bald.game.round; paint(); return; }
    if (action === "bald-lobby") { if (Bald.mode === "qingqu") Bald.leaveQingqu(); if (Bald.screen === "lobby" && Bald.mode === "pool") Bald.readSetupForm(); Bald.screen = "lobby"; Bald.rulesOpen = false; paint({ resetScroll: true }); return; }
    if (action === "bald-rules") { if (Bald.screen === "lobby" && Bald.mode === "pool") Bald.readSetupForm(); Bald.rulesOpen = true; paint(); return; }
    if (action === "bald-rules-close") { Bald.rulesOpen = false; paint(); return; }
    if (action === "bald-q-draw") return Bald.drawCard();
    if (action === "bald-q-mode") { if (Bald.qgame?.current) BaldRules.chooseQingquMode(Bald.qgame, el.dataset.mode); paint(); return; }
    if (action === "bald-q-chance-roll") {
      const cur = Bald.qgame?.current;
      if (!cur || cur.sentence || Bald.chanceRolling) return;
      BaldRules.rollQingquChance(Bald.qgame, Bald.qgame.pools);
      Bald.chanceRolling = true;
      Bald.sound();
      Dice3D.bounceTicks(Bald.diceSound(), 60, 3);
      paint();
      setTimeout(() => { Bald.chanceRolling = false; paint(); }, Dice3D.rollDuration(110));
      return;
    }
    if (action === "bald-ver-use") return baldVersionAction(action, el);
    if (action.startsWith("bald-ver-")) return baldVersionAction(action, el);
    if (action === "bald-q-target") return Bald.rollTarget();
    if (action === "bald-q-done") return Bald.finishPunish("done");
    if (action === "bald-q-skip") return Bald.finishPunish("skip");
    if (action === "bald-q-next") return Bald.nextRound();
    if (action === "fly-menu") { app.mode = "fly-menu"; paint({ resetScroll: true }); return; }
    if (action === "fly-create") { app.mode = "fly-setup"; app.flySetup = "create"; paint({ resetScroll: true }); return; }
    if (action === "fly-join") { app.mode = "fly-setup"; app.flySetup = "join"; paint({ resetScroll: true }); return; }
    if (action === "fly-solo") { app.mode = "fly-setup"; app.flySetup = "solo"; paint({ resetScroll: true }); return; }
    if (action === "fly-solo-start") return startFlySolo();
    if (action === "fly-mode") {
      if (window.Visibility && Visibility.blocked(Visibility.flyKeys(el.dataset.mode))) { Visibility.toast(); return; }
      return setFlyMode(el.dataset.mode);
    }
    if (action === "fly-start") {
      if (Fly.state?.you?.isHost) {
        await flyEmit("fly:special-versions", { versions: FlyStore.loadSpecialVersions() });
        const toggles = FlyStore.loadDiceToggles();
        for (const [mode, on] of Object.entries(toggles)) await flyEmit("fly:dice-toggle", { mode, on });
        const startMode = Fly.state?.mode;
        if (startMode) await flyEmit("fly:hot-pools", { mode: startMode, pools: FlyStore.loadHotPools(FlyRules.modeById(startMode).category || "couple", FlyStore.poolScope(startMode), startMode), specials: FlyStore.loadSpecialsFor(startMode) });
      }
      return flyEmit("fly:start");
    }
    if (action === "fly-roll") return flyRoll();
    if (action === "fly-done") return flyResolve(action);
    if (action === "fly-skip") return flySkip();
    if (action === "fly-leave") return leaveFly();
    if (action === "fly-editor") return openFlyEditor();
    if (action === "fly-editor-back") { app.mode = Fly.mode === "online" ? "fly-online" : "fly-menu"; paint(); return; }
    if (action === "fly-save-tasks") return saveFlyTasks();
    if (action === "fly-share") return openFlyShare(el.dataset.mode);
    if (action === "fly-share-send") return sendFlyShare();
    if (action === "fly-share-copy") return copyShareText(Fly.sharePanel?.code || "", "已複製分享碼");
    if (action === "fly-share-close") { Fly.sharePanel = null; paint(); return; }
    if (action === "fly-share-import") {
      commitVersionNames();
      const input = document.getElementById("fly-share-import-input");
      const text = (input?.value || "").trim();
      if (!text) { KG.toast("先貼上分享連結或分享碼"); return; }
      return prepareShareImport(text);
    }
    if (action === "fly-share-import-yes") return confirmShareImport();
    if (action === "fly-share-import-cancel") { Fly.shareImport = null; clearShareHash(); paint(); return; }
    if (action === "fly-dice-toggle") return toggleFlyDice();
    if (action === "fly-version-edit-toggle") {
      commitVersionNames();
      Fly.specialEdit = !Fly.specialEdit;
      Fly.specialDeleteConfirm = null;
      paint();
      void syncSpecialVersionsOnline();
      return;
    }
    if (action === "fly-version-delete") { commitVersionNames(); Fly.specialDeleteConfirm = el.dataset.id; paint(); return; }
    if (action === "fly-version-delete-no") { Fly.specialDeleteConfirm = null; paint(); return; }
    if (action === "fly-version-delete-yes") {
      commitVersionNames();
      FlyStore.saveSpecialVersions(FlyRules.removeSpecialVersion(FlyStore.loadSpecialVersions(), Fly.specialDeleteConfirm));
      Fly.specialDeleteConfirm = null;
      paint();
      void syncSpecialVersionsOnline();
      return;
    }
    if (action === "fly-version-add") {
      commitVersionNames();
      const input = document.getElementById("fly-version-new-name");
      const name = (input?.value || "").trim();
      if (!name) { KG.toast("先輸入新版本名稱"); input?.focus({ preventScroll: true }); return; }
      const id = (Fly.category === "special" ? "special-v-" : "multi-v-") + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      FlyStore.saveSpecialVersions(FlyRules.addSpecialVersion(FlyStore.loadSpecialVersions(), name, id, Fly.category === "special" ? "special-custom" : "multi-custom"));
      Fly.specialNewName = "";
      KG.toast("已新增版本");
      paint();
      void syncSpecialVersionsOnline();
      return;
    }
    if (action === "fly-cat") {
      commitVersionNames();
      Fly.specialEdit = false;
      Fly.specialDeleteConfirm = null;
      Fly.category = el.dataset.cat;
      paint();
      return;
    }
    if (action === "fly-play") return startFlyMode(el.dataset.mode);
    if (action === "fly-back") return leaveFly();
    if (action === "fly-restart") return restartFly();
    if (action === "fly-restart-yes") return confirmRestartFly();
    if (action === "fly-restart-no") { Fly.restartConfirm = false; paint(); return; }
    if (action === "fly-menu-toggle") { Fly.settingsMenuOpen = !Fly.settingsMenuOpen; paint(); return; }
    if (action === "fly-cells-editor") { if (Fly.game()?.kind !== "spiral") { Fly.settingsMenuOpen = false; paint(); return; } Fly.settingsMenuOpen = false; Fly.cellsEditorOpen = true; Fly.specialsDraft = null; Fly.specialDeleteConfirm = null; paint(); return; }
    if (action === "fly-special-add" || action === "fly-special-del") return flySpecialAction(action, el);
    if (action === "fly-cells-save") return saveCellsEditor(false);
    if (action === "fly-cells-bulk") return toggleCellsBulk();
    if (action === "fly-cells-close") { Fly.cellsEditorOpen = false; paint(); return; }
    if (action === "fly-wizard-next") return moveWizard(1);
    if (action === "fly-wizard-prev") return moveWizard(-1);
    if (action === "fly-wizard-start") return finishWizard();
    if (action === "fly-wizard-back") { await saveWizardStep(); Fly.wizardStep = 0; app.mode = "fly-menu"; paint({ resetScroll: true }); return; }
    if (action === "fly-settings") return flySettings();
    if (action === "fly-names") { Fly.settingsMenuOpen = false; Fly.namesOpen = true; paint(); return; }
    if (action === "fly-names-close") { Fly.namesOpen = false; paint(); return; }
    if (action === "fly-names-save") return saveFlyNames(false);
    if (action === "fly-names-reset") return saveFlyNames(true);
    if (action === "fly-gender") return setFlyGender(Number(el.dataset.index), el.dataset.gender);
    if (action === "fly-add-player") return addFlyPlayerUi();
    if (action === "fly-remove-player") return removeFlyPlayerUi(Number(el.dataset.index));
    if (action === "fly-partner") return rollFlyPartner();
    if (action === "fly-hot-roll") return rollFlyHot(el.dataset.which || "all");
    if (action === "fly-punish-mode") return setFlyPunishMode(el.dataset.mode);
    if (action === "fly-hot-editor") { Fly.settingsMenuOpen = false; return openFlyHotEditor(); }
    if (action === "fly-hot-tab") return switchFlyHotTab(Number(el.dataset.tier));
    if (action === "fly-hot-save") return saveFlyHotPools(false);
    if (action === "fly-hot-reset") return askFlyHotReset();
    if (action === "fly-hot-reset-yes") return confirmFlyHotReset();
    if (action === "fly-hot-reset-no") { Fly.hotResetConfirm = false; paint(); return; }
    if (action === "fly-hot-chip") return addFlyHotChip(el.dataset.key, el.dataset.item);
    if (action === "fly-hot-apply-suggest") return applyFlyHotSuggest(el.dataset.key);
    if (action === "fly-hot-close") { Fly.hotEditorOpen = false; Fly.hotResetConfirm = false; paint(); return; }
    if (action === "fly-edit-toggle") { Fly.editing = !Fly.editing; Fly.editCell = null; Fly.bulkOpen = false; paint(); return; }
    if (action === "fly-bulk") { Fly.bulkOpen = true; paint(); return; }
    if (action === "fly-bulk-close") { Fly.bulkOpen = false; paint(); return; }
    if (action === "fly-bulk-apply") return applyFlyBulk(false);
    if (action === "fly-bulk-reset") return applyFlyBulk(true);
    if (action === "fly-bulk-copy") return copyFlyBulk();
    if (action === "fly-cell") return tapFlyCell(Number(el.dataset.cell));
    if (action === "fly-cell-save") return saveFlyCell(false);
    if (action === "fly-cell-reset") return saveFlyCell(true);
    if (action === "fly-cell-cancel") { Fly.editCell = null; paint(); return; }
    if (action === "fly-plane") return moveFlyPlane(Number(el.dataset.plane));
    if (action === "fly-skip-task") return flyResolve("fly-done");
    if (action === "fly-zoom-in") { Fly.zoom = Math.min(1.4, Fly.zoom + 0.1); paint(); return; }
    if (action === "fly-zoom-out") { Fly.zoom = Math.max(0.7, Fly.zoom - 0.1); paint(); return; }
    if (action === "auth-login-tab") { app.authTab = "login"; paint(); return; }
    if (action === "auth-register-tab") { app.authTab = "register"; paint(); return; }
    if (action === "member") return openMember();
    if (action === "save-nick") return saveNick(el);
    if (action === "logout") return logout();
    if (action === "tod-menu") { app.mode = "tod-menu"; paint({ resetScroll: true }); return; }
    if (action === "tod-create") { app.mode = "tod-setup"; app.todSetup = "create"; paint({ resetScroll: true }); return; }
    if (action === "tod-join") { app.mode = "tod-setup"; app.todSetup = "join"; paint({ resetScroll: true }); return; }
    if (action === "tod-solo") { app.mode = "tod-setup"; app.todSetup = "solo"; paint({ resetScroll: true }); return; }
    if (action === "tod-solo-start") return startTodSolo();
    if (action === "tod-level") return setTodLevel(el.dataset.level);
    if (action === "tod-mode") return setTodMode(el.dataset.mode);
    if (action === "tod-start") { return todEmit("tod:start"); }
    if (action === "tod-truth") return todChoose("truth");
    if (action === "tod-dare") return todChoose("dare");
    if (action === "tod-random") return todChoose("random");
    if (action === "tod-back-setup") {
      Tod.solo = null;
      Tod.mode = "";
      GameShell.openSetup("truth");
      return;
    }
    if (action === "tod-redraw") return todAct("redraw");
    if (action === "tod-done") return todAct("done");
    if (action === "tod-skip") return todAct("skip");
    if (action === "tod-leave") return leaveTod();
    if (action === "tod-editor") return openTodEditor();
    if (action === "tod-editor-back") { app.mode = Tod.mode === "online" ? "tod-online" : "tod-menu"; paint(); return; }
    if (action === "tod-save-deck") return saveTodDeck();
    if (action === "tod-add") return addTodEntry(el.dataset.level, el.dataset.kind);
    if (action === "tod-delete") return deleteTodEntry(el.dataset.level, el.dataset.kind, el.dataset.id);
    if (action === "go-create") return showCreate();
    if (action === "go-join") return showJoin(urlRoom());
    if (action === "go-solo") return showSolo();
    if (action === "age-yes") {
      localStorage.setItem("kings-game-adult-ok", "yes");
      if (app.mode === "underage") app.mode = "lobby";
      paint({ resetScroll: true });
      return;
    }
    if (action === "age-no") {
      app.mode = "underage";
      paint({ resetScroll: true });
      return;
    }
    if (action === "open-editor") return openEditor();
    if (action === "close-editor") return closeEditor();
    if (action === "save-deck") return saveDeck();
    if (action === "reset-deck") {
      app.editDeck = DeckCore.defaultCustomDeck();
      paint();
      return;
    }
    if (action === "add-entry") return addDeckEntry(el.dataset.level);
    if (action === "delete-entry") {
      app.editDeck = DeckCore.deleteEntry(app.editDeck, el.dataset.level, el.dataset.id);
      paint();
      return;
    }
    if (action === "rules") return KG.rules();
    if (action === "toggle-sound") {
      app.soundOn = !app.soundOn;
      localStorage.setItem("kg-sound", app.soundOn ? "on" : "off");
      if (app.soundOn) blip(660, 0.07);
      updateChrome();
      return;
    }
    if (action === "leave") return onLeave();
    if (action === "create-room") return submitCreate(el);
    if (action === "join-room") return submitJoin(el);
    if (action === "login" || action === "register") return submitAuth(el, action);
    if (action === "tod-create-room") return submitTodRoom(el, "create");
    if (action === "tod-join-room") return submitTodRoom(el, "join");
    if (action === "fly-create-room") return submitFlyRoom(el, "create");
    if (action === "fly-join-room") return submitFlyRoom(el, "join");
    if (action === "copy-code") {
      const ok = await copyText(Online.state?.code || "");
      KG.toast(ok ? "代碼已複製" : "複製失敗，請手動選取");
      return;
    }
    if (action === "share") return shareRoom();
    if (action === "kick") return kick(el.dataset.id, el.dataset.name);
    if (action === "start") return act("game:start");
    if (action === "reveal") return act("game:reveal");
    if (action === "next") return act("game:next");
    if (action === "redeal") return act("game:redeal");
    if (action === "publish") return publish();
    if (action === "set-intensity") {
      if (window.Visibility && Visibility.blocked("kings:level:" + el.dataset.intensity)) { Visibility.toast(); return; }
      return mutateDraft((draft, numberMax) => Deck.setIntensity(draft, el.dataset.intensity, numberMax));
    }
    if (action === "shuffle-cmd") return mutateDraft((draft, numberMax) => Deck.pick(draft, numberMax));
    if (action === "reroll") {
      return mutateDraft((draft, numberMax) => {
        if (!draft.command?.slots) return;
        const before = draft.numbers.join();
        draft.numbers = Deck.roll(draft.command.slots, numberMax);
        if (draft.numbers.join() === before && numberMax <= draft.command.slots) KG.toast("這一輪就這幾個號碼");
      });
    }
    if (action === "cycle-slot") {
      return mutateDraft((draft, numberMax) => {
        const changed = Deck.cycle(draft, Number(el.dataset.slot), numberMax);
        if (!changed) KG.toast("沒有別的號碼可以換了");
      });
    }
    if (action === "tweak") return mutateDraft((draft) => Deck.tweak(draft));
    if (action === "back-deck") return mutateDraft((draft) => { draft.mode = "deck"; });
    if (action === "toggle-target") {
      return mutateDraft((draft) => {
        const ok = Deck.toggleTarget(draft, Number(el.dataset.n));
        if (!ok) KG.toast("一次最多點 4 個號碼");
      });
    }
    if (String(action).startsWith("court-") && Solo.model) {
      if (action === "court-order") {
        if (!Solo.courtOrder()) KG.toast("這一層還沒有題目，請從齒輪選單調整等級");
        paint({ resetScroll: true });
        blip(760, 0.08);
        if (Solo.model.phase === "fate") {
          const token = Solo.model;
          clearTimeout(courtFateTimer);
          if (window.Dice3D) Dice3D.bounceTicks({ on: () => localStorage.getItem("kg-sound") !== "off", blip: (f, d) => blip(f, d) }, 0, 3);
          courtFateTimer = setTimeout(() => {
            if (Solo.model !== token || token.phase !== "fate") return;
            Solo.courtReveal();
            paint({ resetScroll: true });
            blip(880, 0.1);
          }, window.Dice3D ? Dice3D.rollDuration() : 1500);
        }
        return;
      }
      if (action === "court-history") {
        const list = Solo.model.courtHistory || [];
        KG.openModal('<div class="modal-back"><div class="modal-card pm-history" role="dialog" aria-modal="true" data-testid="kings-history-dialog">'
          + '<h2>典籍回顧</h2>'
          + (list.length ? '<ol class="pm-history-list">' + list.map((h) => '<li' + (h.swapped ? ' data-testid="history-swap"' : '') + '><span class="pm-history-round">第 ' + h.round + ' 回合' + (h.swapped ? ' · ' + KG.esc(h.swapLabel || "換題") : '') + '</span>'
            + '<span class="pm-history-pair">' + KG.esc(h.a) + ' → ' + KG.esc(h.target || h.b) + '</span>'
            + '<span class="pm-history-task">「' + KG.esc(h.task) + '」</span>'
            + (h.duration ? '<span class="pm-history-skip">時數：' + KG.esc(h.duration) + '</span>' : '')
            + (h.swapped ? '<span class="pm-history-skip">' + KG.esc(h.swapLabel || "換題") + '：' + KG.esc(h.replacement || "") + '</span>' : '')
            + (h.skipped ? '<span class="pm-history-skip">略過／罰喝一杯</span>' : '') + '</li>').join('') + '</ol>' : '<p class="fine">還沒有完成的回合。</p>')
          + '<button type="button" class="btn btn-primary" data-modal-close="1">關閉</button>'
          + '</div></div>');
        return;
      }
      if (action === "court-done" || action === "court-skip") {
        if (action === "court-skip") KG.toast("已略過，罰喝一杯");
        Solo.model.courtSkipped = action === "court-skip";
        Solo.courtNext();
        paint({ resetScroll: true });
        return;
      }
      if (action === "court-setup") {
        Solo.stop();
        GameShell.openSetup("kings");
        return;
      }
    }
    if (String(action).startsWith("pm-") && window.PlayFlow) { PlayFlow.handle(action, el); return; }
    if (action === "solo-add") {
      if (Solo.model.names.length >= 12) return;
      Solo.model.names.push(`玩家${Solo.model.names.length + 1}`);
      paint();
      return;
    }
    if (action === "solo-remove") {
      Solo.model.names.splice(Number(el.dataset.index), 1);
      paint();
      return;
    }
    if (action === "solo-start" || action === "solo-again") {
      const filled = Solo.model.names.map((name) => name.trim()).filter(Boolean);
      if (filled.length < 3 && action === "solo-start") {
        KG.toast("至少要 3 個人");
        return;
      }
      Solo.deal();
      window.OBStats?.play("kings");
      paint({ resetScroll: true });
      return;
    }
    if (action === "solo-peek") {
      Solo.model.phase = "peek";
      paint({ resetScroll: true });
      blip(720, 0.08);
      return;
    }
    if (action === "solo-hide") {
      Solo.model.cursor += 1;
      Solo.model.phase = Solo.model.cursor >= Solo.model.seats.length ? "kingCover" : "cover";
      paint({ resetScroll: true });
      return;
    }
    if (action === "solo-king") {
      Solo.model.phase = "command";
      paint({ resetScroll: true });
      return;
    }
    if (action === "solo-reveal") {
      Solo.model.phase = "reveal";
      paint({ resetScroll: true });
      blip(880, 0.1);
      return;
    }
    if (action === "solo-setup") {
      Solo.model.phase = "setup";
      paint({ resetScroll: true });
    }
  }

  function mutateDraft(fn) {
    const ctx = draftContext();
    if (!ctx?.draft) return;
    fn(ctx.draft, ctx.numberMax);
    paint();
  }

  async function act(event) {
    const res = await Online.emit(event, {});
    if (!res.ok) KG.toast(res.error || "現在還不能做這個");
  }

  async function submitCreate(form) {
    if (app.busy) return;
    const nickname = new FormData(form).get("nickname");
    app.busy = true;
    const button = form.querySelector("button[type=submit]");
    if (button) button.disabled = true;
    const res = await Online.emit("room:create", { nickname });
    app.busy = false;
    if (!res.ok) {
      if (button) button.disabled = false;
      KG.toast(res.error || "沒能建立房間");
    }
  }

  async function submitJoin(form) {
    if (app.busy) return;
    const data = new FormData(form);
    const nickname = data.get("nickname");
    const code = String(data.get("code") || "");
    app.busy = true;
    const button = form.querySelector("button[type=submit]");
    if (button) button.disabled = true;
    const res = await Online.emit("room:join", { nickname, code });
    app.busy = false;
    if (!res.ok) {
      if (button) button.disabled = false;
      KG.toast(res.error || "沒能加入房間");
      return;
    }
    if (res.session?.nickname && res.session.nickname !== String(nickname).trim()) {
      KG.toast(`暱稱跟別人撞了，你現在是 ${res.session.nickname}`);
    }
  }

  async function shareRoom() {
    const code = Online.state?.code;
    if (!code) return;
    const url = roomLink(code);
    const text = `來玩國王遊戲！房間代碼 ${code}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: "國王遊戲", text, url });
        return;
      } catch (err) {
        if (err?.name === "AbortError") return;
      }
    }
    const ok = await copyText(`${text}\n${url}`);
    KG.toast(ok ? "連結已複製" : "沒辦法分享，請複製代碼");
  }

  async function kick(id, name) {
    if (!id) return;
    const midCommand = Online.state?.status === "command";
    const ok = await KG.confirm({
      title: `移出 ${name}？`,
      body: midCommand
        ? "這個人會離開房間。這一輪還沒公布命令，所以會重新發牌。"
        : "這個人會離開房間。進行中的這一輪，揭曉時仍會看到他的牌。",
      confirmText: "移出",
      cancelText: "取消",
      danger: true,
    });
    if (!ok) return;
    const res = await Online.emit("room:kick", { playerId: id });
    if (!res.ok) KG.toast(res.error || "沒能移出");
  }

  async function onLeave() {
    if (app.mode === "solo") {
      if (Solo.model?.phase && Solo.model.phase !== "setup") {
        const ok = await KG.confirm({
          title: "結束單機？",
          body: "這一輪的牌會清掉，名單也會回到一開始。",
          confirmText: "結束",
          cancelText: "再玩一下",
          danger: true,
        });
        if (!ok) return;
      }
      Solo.stop();
      showHome({ resetScroll: true });
      return;
    }
    if (app.mode !== "online") return showHome({ resetScroll: true });
    const mid = Online.state && Online.state.status !== "lobby";
    if (mid) {
      const ok = await KG.confirm({
        title: "要離開這一局嗎？",
        body: "離開後不會再收到這一房的更新。如果這一輪已經發牌，你的牌會留到揭曉，大家會看到你已離開。",
        confirmText: "確定離開",
        cancelText: "留下",
        danger: true,
      });
      if (!ok) return;
    }
    Online.leave();
  }

  document.addEventListener("click", (event) => {
    if (window.Bald && Bald.qMenuOpen && !event.target.closest(".fly-menu-wrap")) {
      Bald.qMenuOpen = false;
      if (!event.target.closest("[data-action]")) { paint(); return; }
    }
    if (Fly.settingsMenuOpen && !event.target.closest(".fly-menu-wrap")) {
      Fly.settingsMenuOpen = false;
      if (!event.target.closest("[data-action]")) { paint(); return; }
    }
    const el = event.target.closest("[data-action]");
    if (!el || el.disabled) return;
    if (el.tagName === "FORM" || event.target.closest("button[type='submit']")) return;
    void route(el.dataset.action, el);
  });

  document.addEventListener("change", (event) => {
    if (event.target?.id?.startsWith("bald-ver-name-")) {
      Bald.renameVersion(event.target.id.slice("bald-ver-name-".length), event.target.value);
      paint();
      return;
    }
    if (event.target?.classList?.contains("fly-version-name")) {
      if (commitVersionNames()) { paint(); void syncSpecialVersionsOnline(); }
      return;
    }
    const cellTarget = event.target;
    if (cellTarget?.dataset && (cellTarget.dataset.cellType !== undefined || cellTarget.dataset.cellSteps !== undefined)) {
      const row = cellTarget.closest("[data-cell-row]");
      if (!row) return;
      const index = row.dataset.cellRow;
      const restore = rememberCellScroll(cellTarget);
      const type = document.getElementById("fly-board-type-" + index);
      const num = document.getElementById("fly-board-steps-" + index);
      const area = document.getElementById("fly-board-" + index);
      if (cellTarget.dataset.cellType !== undefined) {
        if (!area.hidden) row.dataset.punishment = area.value;
        if (type.value === "task") {
          if (!cellTarget.matches(":focus") || area.hidden) area.value = row.dataset.punishment ?? "";
        }
      }
      row.dataset.changed = "1";
      showCellEditorType(index, type.value, Number(num.value));
      restore();
      return;
    }
    if (event.target?.id?.startsWith("bald-ver-name-")) {
      Bald.renameVersion(event.target.id.slice("bald-ver-name-".length), event.target.value);
      paint();
      return;
    }
    if (event.target?.id !== "bald-count") return;
    Bald.readSetupForm();
    paint();
  });
  document.addEventListener("submit", (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || !form.dataset.action) return;
    event.preventDefault();
    void route(form.dataset.action, form);
  });

  document.addEventListener("input", (event) => {
    const target = event.target;
    if (target?.id === "fly-version-new-name") Fly.specialNewName = target.value;
    if (target?.tagName === "TEXTAREA" && (target?.id === "fly-cells-bulk-text" || target?.id?.startsWith("fly-board-") || target?.id === "bald-q-bulk" || target?.id?.startsWith("bald-q-card-"))) autoSizeTextarea(target, true);
    if (target && target.closest && target.closest(".hot-editor-card") && target.tagName === "TEXTAREA") autoSizeTextarea(target, true);
    if (target?.id === "custom-text") {
      const ctx = draftContext();
      if (!ctx) return;
      ctx.draft.customText = target.value;
      const count = document.getElementById("custom-count");
      if (count) count.textContent = `${[...target.value.trim()].length}/80`;
      return;
    }
    if (target?.dataset.field === "solo-name") {
      Solo.setName(Number(target.dataset.index), target.value);
      return;
    }
    if (target?.dataset.field === "tod-level-name" && app.todEdit) {
      const level = app.todEdit.levels.find((item) => item.id === target.dataset.level);
      if (level) level.name = target.value;
      return;
    }
    if (target?.dataset.field === "tod-entry" && app.todEdit) {
      const level = app.todEdit.levels.find((item) => item.id === target.dataset.level);
      const entry = level?.[target.dataset.kind]?.find((item) => item.id === target.dataset.id);
      if (entry) entry.text = target.value;
      return;
    }
    if (!app.editDeck) return;
    if (target?.dataset.field === "level-name") {
      const level = app.editDeck.levels.find((item) => item.id === target.dataset.level);
      if (level) level.name = target.value;
      return;
    }
    if (target?.dataset.field === "entry-text") {
      const level = app.editDeck.levels.find((item) => item.id === target.dataset.level);
      const entry = level?.entries.find((item) => item.id === target.dataset.id);
      if (entry) entry.template = target.value;
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && ! $("modal-root").hidden) KG.closeModal(false);
  });

  $("modal-root").addEventListener("click", (event) => {
    if (event.target.classList.contains("modal-back")) KG.closeModal(false);
    else if (event.target.closest && event.target.closest("[data-modal-close]")) KG.closeModal(false);
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && app.mode === "solo" && Solo.model?.phase === "peek") {
      Solo.model.phase = "cover";
      paint({ resetScroll: true });
    }
  });

  function onSocketConnect() {
    Online.reconnecting = false;
    if (app.game !== "kings") {
      const flySession = Fly.readSession();
      if (app.game === "flychess" && flySession) {
        socket.emit("fly:reconnect", flySession, (res) => {
          if (res?.ok) return;
          localStorage.removeItem("flychess-session");
          Fly.active = false;
        });
      }
      const todSession = Tod.readSession();
      if (app.game === "truth" && todSession) {
        socket.emit("tod:reconnect", todSession, (res) => {
          if (res?.ok) return;
          localStorage.removeItem("tod-session");
          Tod.active = false;
          if (urlRoom()) {
            app.mode = "tod-setup";
            app.todSetup = "join";
            paint({ resetScroll: true });
          }
        });
      }
      return;
    }
    if (app.mode === "solo") return;
    const session = Online.readSession();
    const invited = urlRoom();
    if (session && (!invited || invited === session.code)) {
      socket.emit("room:reconnect", session, (res) => {
        if (res?.ok) return;
        Online.clearSession();
        Online.active = false;
        KG.toast(res?.error || "上一場已經結束，請重新加入");
        if (invited) showJoin(invited);
        else if (app.mode === "boot" || app.mode === "online") showHome();
      });
      return;
    }
    if (session && invited && invited !== session.code) {
      Online.active = false;
      socket.emit("room:leave", {}, () => {
        Online.clearSession();
        showJoin(invited);
      });
      return;
    }
    if (app.mode === "boot" || app.mode === "kings") {
      if (invited) showJoin(invited);
      else if (app.mode !== "online") showHome();
    } else if (app.mode === "online") {
      paint();
    }
  }

  function onSocketDisconnect(reason) {
    if (reason === "io server disconnect") {
      if (app.mode === "online" && Online.active) {
        Online.active = false;
        Online.state = null;
        KG.toast("連線已改由另一個分頁接手");
        showHome();
      }
      return;
    }
    if (app.mode === "online") {
      Online.reconnecting = true;
      updateChrome();
    }
  }

  function showLobby() {
    app.mode = "lobby";
    app.game = null;
    history.replaceState({}, "", "/");
    paint({ resetScroll: true });
  }

  function requireLogin(next) {
    if (app.user) return true;
    app.nextPath = next;
    app.mode = "login";
    app.loginError = "";
    history.replaceState({}, "", `/login?next=${encodeURIComponent(next)}`);
    loadProviders().then(() => paint({ resetScroll: true }));
    return false;
  }

  function enterKings() {
    if (window.Visibility && Visibility.blocked("game:kings")) {
      app.visibilityBlocked = "game:kings";
      app.mode = "visibility-blocked";
      history.replaceState({}, "", "/kings");
      paint({ resetScroll: true });
      return;
    }
    if (!requireLogin("/kings")) return;
    app.game = "kings";
    history.replaceState({}, "", "/kings");
    ensureSocket();
    if (!socket.connected) {
      app.mode = "boot";
      paint();
      return;
    }
    onSocketConnect();
    if (app.mode !== "online" && app.mode !== "join") showHome();
  }

  function enterBald() {
    if (window.Visibility && Visibility.blocked("game:balddice")) {
      app.visibilityBlocked = "game:balddice";
      app.mode = "visibility-blocked";
      history.replaceState({}, "", "/balddice");
      paint({ resetScroll: true });
      return;
    }
    if (!requireLogin("/balddice")) return;
    app.game = "balddice";
    history.replaceState({}, "", "/balddice");
    app.mode = "bald";
    Bald.open();
    paint({ resetScroll: true });
  }

  function enterFly() {
    if (window.Visibility && Visibility.blocked("game:flychess")) {
      app.visibilityBlocked = "game:flychess";
      app.mode = "visibility-blocked";
      history.replaceState({}, "", "/flychess");
      paint({ resetScroll: true });
      return;
    }
    if (!requireLogin("/flychess")) return;
    app.game = "flychess";
    const shareHash = location.hash.startsWith("#share=") ? location.hash : "";
    history.replaceState({}, "", "/flychess" + shareHash);
    ensureSocket();
    const invited = urlRoom();
    if (invited) {
      app.mode = "fly-setup";
      app.flySetup = "join";
      app.joinCode = invited;
    } else {
      app.mode = "fly-menu";
    }
    if (shareHash && checkShareHash()) return;
    paint({ resetScroll: true });
  }

  window.addEventListener("hashchange", () => {
    if (app.game === "flychess" && app.mode === "fly-menu") checkShareHash();
  });

  function enterTruth() {
    if (window.Visibility && Visibility.blocked("game:truth")) {
      app.visibilityBlocked = "game:truth";
      app.mode = "visibility-blocked";
      history.replaceState({}, "", "/truth");
      paint({ resetScroll: true });
      return;
    }
    if (!requireLogin("/truth")) return;
    app.game = "truth";
    history.replaceState({}, "", "/truth");
    ensureSocket();
    const invited = urlRoom();
    if (invited) {
      app.mode = "tod-setup";
      app.todSetup = "join";
      app.joinCode = invited;
    } else {
      app.mode = "tod-menu";
    }
    paint({ resetScroll: true });
  }

  async function refreshMe() {
    const res = await fetch("/api/me", { credentials: "same-origin" });
    const data = await res.json();
    if (res.status === 503 && data.error) KG.toast(data.error);
    app.user = data.user || null;
    app.isAdmin = false;
    if (app.user) {
      try {
        const status = await fetch("/api/admin/status", { credentials: "same-origin" });
        const info = await status.json();
        app.isAdmin = Boolean(info && info.admin);
      } catch { app.isAdmin = false; }
    }
    if (window.Visibility) Visibility.setAdmin(app.isAdmin);
    if (window.MyDeck && app.user) { (window.GameRegistry ? GameRegistry.list().map((g) => g.id) : ["kings", "truth", "flychess", "balddice"]).forEach((id) => MyDeck.load(id, true).then(() => repaint())); }
  }

  async function submitAuth(form, kind) {
    if (app.busy) return;
    app.busy = true;
    try {
      const body = Object.fromEntries(new FormData(form).entries());
      const res = await fetch(kind === "register" ? "/api/register" : "/api/login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!data.ok) {
        KG.toast(data.error || "沒成功");
        return;
      }
      app.user = data.user;
    } catch {
      KG.toast("連線不穩，再試一次");
      return;
    } finally {
      app.busy = false;
    }
    await refreshMe().catch(() => {});
    if (window.Visibility) await Visibility.refresh();
    showLobby();
  }

  async function boot() {
    if (window.__OB_MIGRATING__) return;
    if (window.DeckVersions) DeckVersions.checkHashImport();
    await refreshMe();
    if (window.MyDeck && app.user) { (window.GameRegistry ? GameRegistry.list().map((g) => g.id) : ["kings", "truth", "flychess", "balddice"]).forEach((id) => MyDeck.load(id).then(() => repaint())); }
    const path = location.pathname;
    const publicPage = window.OBSeo && window.OBSeo.current(path);
    if (!app.user && publicPage && publicPage.id && !window.OBSeo.privateNow() && !location.hash.startsWith("#share=")) {
      app.mode = "public-intro";
      app.game = null;
      app.publicIntroPath = window.OBSeo.currentPath();
      history.replaceState({}, "", app.publicIntroPath + location.search + location.hash);
      paint({ resetScroll: true });
      return;
    }
    if (path.startsWith("/login")) {
      app.mode = "login";
      app.nextPath = new URLSearchParams(location.search).get("next") || "/";
      app.loginError = new URLSearchParams(location.search).get("error") || "";
      await loadProviders();
      paint({ resetScroll: true });
      return;
    }
    if (path.startsWith("/kings")) {
      enterKings();
      return;
    }
    if (path.startsWith("/truth")) {
      enterTruth();
      return;
    }
    if (path.startsWith("/flychess")) {
      enterFly();
      return;
    }
    if (path.startsWith("/balddice")) {
      enterBald();
      return;
    }
    if (path === "/share" || path.startsWith("/share/")) {
      app.mode = "share";
      paint({ resetScroll: true });
      return;
    }
    showLobby();
  }

  function activeCustomDeck() {
    if (app.mode === "online" || (app.mode === "editor" && app.editorFrom === "online")) {
      return Online.state?.customDeck || DeckStore.load();
    }
    return DeckStore.load();
  }

  function openEditor() {
    const hostOnline = app.mode === "online" && Online.state?.you?.isHost;
    if (app.mode !== "solo" && !hostOnline) return;
    app.editorFrom = app.mode;
    app.editDeck = DeckCore.normalizeCustomDeck(DeckStore.load());
    app.mode = "editor";
    paint({ resetScroll: true });
  }

  function closeEditor() {
    const from = app.editorFrom;
    app.editDeck = null;
    if (from === "online") {
      app.mode = "online";
      paint({ resetScroll: true });
      return;
    }
    if (from === "solo") {
      app.mode = "solo";
      paint({ resetScroll: true });
      return;
    }
    showHome({ resetScroll: true });
  }

  function addDeckEntry(levelId) {
    const input = document.getElementById(`new-${levelId}`);
    try {
      app.editDeck = DeckCore.addEntry(app.editDeck, levelId, input?.value || "");
      paint();
    } catch (err) {
      KG.toast(err.message || "沒加上去");
    }
  }

  async function saveDeck() {
    let clean;
    try {
      clean = DeckCore.normalizeCustomDeck(app.editDeck);
    } catch (err) {
      KG.toast(err.message || "這組懲罰存不了");
      return;
    }
    DeckStore.save(clean);
    app.editDeck = clean;
    if (app.editorFrom === "online" && Online.state?.you?.isHost) {
      const res = await Online.emit("deck:update", clean);
      KG.toast(res?.ok ? "已同步給這一房" : (res?.error || "沒同步成功"));
      if (res?.ok) Online.deckSyncKey = DeckCore.canonicalDeck(clean);
      return;
    }
    KG.toast("已存在這台手機");
  }

  function nickname() {
    return app.user?.nickname || "";
  }

  function joinCode() {
    return app.joinCode || "";
  }

  function repaint() {
    paint();
  }

  function showTodOnline() {
    app.mode = "tod-online";
    paint();
  }

  function showFlyOnline() {
    app.mode = "fly-online";
    paint();
  }

  async function flyEmit(event, payload) {
    const res = await Fly.emit(event, payload || {});
    if (!res.ok) KG.toast(res.error || "沒成功");
    return res;
  }

  function commitVersionNames() {
    let cfg = FlyStore.loadSpecialVersions();
    let changed = false;
    let personalChanged = false;
    document.querySelectorAll(".fly-version-name").forEach((input) => {
      const id = input.dataset.versionId;
      if (id === "multi-custom" || id === "special-custom") {
        const clean = FlyRules.cleanVersionName(input.value, "");
        if (clean && window.OfficialContent && clean !== (OfficialContent.flyName(id) || "自訂")) {
          if (OfficialContent.renamePersonal("flychess", id, clean)) personalChanged = true;
        }
        return;
      }
      const current = [...FlyRules.specialVersionList(cfg, true), ...FlyRules.multiVersionList(cfg)].find((v) => v.id === id);
      const name = FlyRules.cleanVersionName(input.value, "");
      if (!current || !name || name === current.name) return;
      cfg = FlyRules.renameSpecialVersion(cfg, id, name);
      changed = true;
    });
    if (changed) FlyStore.saveSpecialVersions(cfg);
    return changed || personalChanged;
  }

  async function syncSpecialVersionsOnline() {
    if (app.mode === "fly-online" && Fly.state?.you?.isHost) {
      await flyEmit("fly:special-versions", { versions: FlyStore.loadSpecialVersions() });
    }
  }

  async function toggleFlyDice() {
    const game = Fly.game();
    if (!game || game.kind !== "spiral") return;
    if (Fly.mode === "online" && !Fly.state?.you?.isHost) { KG.toast("只有主持人可以開關四骰"); return; }
    if (Fly.wizardStep === 2 && FlyRules.diceActive(game)) syncFlyHotDraft();
    const on = !FlyRules.diceActive(game);
    game.diceOn = on;
    FlyStore.saveDiceToggle(game.mode, on);
    Fly.settingsMenuOpen = false;
    if (Fly.mode === "online") await flyEmit("fly:dice-toggle", { mode: game.mode, on });
    if (Fly.wizardStep === 2 && on) {
      const mode = FlyRules.modeById(game.mode);
      Fly.hotDraft = FlyRules.normalizeHotPools(game.hotPools || FlyStore.loadHotPools(mode.category, FlyStore.poolScope(mode.id), mode.id));
      Fly.hotSpecialDraft = FlyRules.normalizeSpecialPunishments(game.specialPunishments || FlyStore.loadSpecials(mode.category));
      Fly.hotTierTab = 0;
    }
    KG.toast(on ? "四骰已開啟" : "四骰已關閉");
    paint();
  }

  function shareCategoryOf(modeId) {
    const mode = FlyRules.modeById(modeId);
    return mode.category === "multi" ? "multi" : "special";
  }

  function shareNameOf(modeId) {
    const store = FlyStore.loadSpecialVersions();
    const found = [...FlyRules.specialVersionList(store, true), ...FlyRules.multiVersionList(store)].find((v) => v.id === modeId);
    if (found) return found.name;
    const mode = FlyRules.modeById(modeId);
    if (mode.level === "custom") return (window.OfficialContent && OfficialContent.flyName(modeId)) || "自訂";
    return mode.name;
  }

  async function openFlyShare(modeId) {
    commitVersionNames();
    const category = shareCategoryOf(modeId);
    const pools = FlyStore.loadVersionPools(modeId) || FlyStore.loadHotPools(FlyRules.modeById(modeId).category || category, null, modeId);
    const payload = {
      v: 2,
      cat: category,
      specials: FlyStore.loadSpecialsFor(modeId),
      name: shareNameOf(modeId),
      board: FlyStore.boardFor(modeId),
      dice: FlyStore.diceToggleFor(modeId),
      pools,
    };
    const code = await FlyRules.encodeShare(payload);
    Fly.settingsMenuOpen = false;
    Fly.sharePanel = { code, link: location.origin + "/flychess#share=" + code, name: payload.name, category, cells: payload.board.length, dice: payload.dice };
    paint();
  }

  async function copyShareText(text, message) {
    try {
      await navigator.clipboard.writeText(text);
      KG.toast(message);
    } catch {
      const ta = document.getElementById("fly-share-link");
      if (ta) { ta.focus({ preventScroll: true }); ta.select(); }
      KG.toast("請長按連結手動複製");
    }
  }

  async function sendFlyShare() {
    const share = Fly.sharePanel;
    if (!share) return;
    if (navigator.share) {
      try {
        await navigator.share({ title: "飛行棋分享：" + share.name, url: share.link });
        return;
      } catch (err) {
        if (err && err.name === "AbortError") return;
      }
    }
    await copyShareText(share.link, "已複製分享連結");
  }

  function clearShareHash() {
    if (location.hash.startsWith("#share=")) history.replaceState(null, "", location.pathname + location.search);
  }

  async function prepareShareImport(text) {
    try {
      const data = await FlyRules.decodeShare(text);
      Fly.shareImport = { data };
    } catch (err) {
      Fly.shareImport = { error: (err && err.message) || "分享碼無法讀取" };
    }
    paint();
  }

  function confirmShareImport() {
    const imp = Fly.shareImport;
    if (!imp?.data) return;
    const data = imp.data;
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
    Fly.shareImport = null;
    clearShareHash();
    Fly.category = data.cat;
    Fly.specialEdit = false;
    startFlyMode(id);
    KG.toast("已匯入「" + name + "」");
  }

  function checkShareHash() {
    if (!location.hash.startsWith("#share=")) return false;
    const code = location.hash.slice(7);
    app.mode = "fly-menu";
    void prepareShareImport(code);
    return true;
  }

  function startFlyMode(mode) {
    if (window.Visibility && Visibility.blocked(Visibility.flyKeys(mode))) { Visibility.toast(); return; }
    Fly.startLocal(mode);
    app.mode = "fly-solo";
    Fly.wizardStep = 1;
    Fly.settingsMenuOpen = false;
    paint({ resetScroll: true });
  }

  function restartFly() {
    if (!Fly.game()) return;
    Fly.settingsMenuOpen = false;
    Fly.restartConfirm = true;
    paint();
  }

  function confirmRestartFly() {
    Fly.restartConfirm = false;
    if (app.mode === "fly-solo" && Fly.solo) {
      Fly.startLocal(Fly.solo.mode);
      Fly.wizardStep = 0;
      window.OBStats?.play("flychess");
    }
    paint({ resetScroll: true });
  }

  async function saveWizardStep() {
    const game = Fly.game();
    if (!game) return;
    const step = Fly.wizardStep;
    if (step === 1) {
      syncFlyPlayerInputs(game);
      if (Fly.mode === "solo") persistFlyPlayers(game);
      else await syncFlyPlayersOnline(game);
    } else if (step === 2 && FlyRules.diceActive(game)) {
      syncFlyHotDraft();
      const cat = FlyRules.modeById(game.mode).category || "couple";
      const pools = FlyRules.normalizeHotPools(Fly.hotDraft || game.hotPools);
      game.hotPools = pools;
      if (Fly.mode === "solo") {
        (FlyStore.poolScope(game.mode) ? FlyStore.saveVersionPools(game.mode, pools) : FlyStore.saveHotPools(cat, pools));
      } else {
        await flyEmit("fly:hot-pools", { mode: game.mode, category: cat, pools });
      }
    } else if (step === 3 && game.kind === "spiral" && Array.isArray(game.board)) {
      await saveCellsEditor(true);
    }
  }

  async function moveWizard(delta) {
    await saveWizardStep();
    const steps = FlyRules.flyWizardSteps(Fly.game());
    Fly.wizardStep = Math.min(steps[steps.length - 1][0], Math.max(1, (Fly.wizardStep || 1) + delta));
    if (Fly.wizardStep === 2 && FlyRules.diceActive(Fly.game().mode ? Fly.game() : null)) {
      const game = Fly.game();
      const mode = FlyRules.modeById(game.mode);
      Fly.hotDraft = FlyRules.normalizeHotPools(game.hotPools || FlyStore.loadHotPools(mode.category, FlyStore.poolScope(mode.id), mode.id));
      Fly.hotSpecialDraft = FlyRules.normalizeSpecialPunishments(game.specialPunishments || FlyStore.loadSpecials(mode.category));
      Fly.hotTierTab = 0;
      Fly.hotResetConfirm = false;
    }
    paint({ resetScroll: true });
  }

  async function finishWizard() {
    await saveWizardStep();
    const startingLocal = app.mode === "fly-solo" && Fly.wizardStep > 0;
    Fly.wizardStep = 0;
    if (startingLocal) window.OBStats?.play("flychess");
    paint({ resetScroll: true });
  }

  function showCellEditorType(index, kind, steps) {
    const type = document.getElementById("fly-board-type-" + index);
    if (!type) return;
    const num = document.getElementById("fly-board-steps-" + index);
    const area = document.getElementById("fly-board-" + index);
    const output = document.getElementById("fly-board-effect-" + index);
    type.value = kind;
    if (steps) num.value = String(steps);
    num.hidden = kind !== "forward" && kind !== "back";
    area.hidden = kind !== "task";
    output.hidden = kind === "task";
    output.textContent = kind === "task" ? "" : FlyRules.effectLabel(kind, Number(num.value));
    if (kind === "task") autoSizeTextarea(area);
  }

  function rememberCellScroll(el) {
    const saved = [];
    for (let node = el?.parentElement; node; node = node.parentElement) saved.push([node, node.scrollTop, node.scrollLeft]);
    const x = window.scrollX, y = window.scrollY;
    return () => {
      for (const [node, top, left] of saved) {
        if (node.scrollTop !== top) node.scrollTop = top;
        if (node.scrollLeft !== left) node.scrollLeft = left;
      }
      if (window.scrollX !== x || window.scrollY !== y) window.scrollTo(x, y);
    };
  }

  function collectCellEditor(game) {
    const hot = FlyRules.isHotDiceMode(game.mode);
    return game.board.map((cell, index) => {
      const el = document.getElementById("fly-board-" + index);
      const text = el ? el.value : cell.text;
      const type = document.getElementById("fly-board-type-" + index);
      const row = type?.closest("[data-cell-row]");
      if (!type || !row || (hot && FlyRules.hotSpecialIndex(index) >= 0)) return { ...cell, text };
      const kind = type.value;
      const steps = Number(document.getElementById("fly-board-steps-" + index).value) || 1;
      const old = FlyRules.cellEffect(game.mode, index, cell);
      if (kind !== "task") {
        if (row.dataset.changed !== "1") return { ...cell };
        return FlyRules.makeCellEffect(kind, steps, text);
      }
      if (row.dataset.changed === "1" || old.kind !== "task") {
        return FlyRules.makeCellEffect("task", 0, text, old.kind === "task" ? cell.label : "");
      }
      return { ...cell, text };
    });
  }

  function setBulkCellEditor(game, index, text) {
    const el = document.getElementById("fly-board-" + index);
    if (!el) return;
    const type = document.getElementById("fly-board-type-" + index);
    const milestone = FlyRules.isHotDiceMode(game.mode) && FlyRules.hotSpecialIndex(index) >= 0;
    el.value = text;
    if (!type || milestone) { autoSizeTextarea(el); return; }
    const effect = FlyRules.parseCellEffect(text);
    const current = FlyRules.cellEffect(game.mode, index, collectCellEditor(game)[index]);
    const row = type.closest("[data-cell-row]");
    const same = current.kind === effect.kind && (effect.kind === "task" || effect.kind === "reroll" || current.steps === effect.steps);
    // Explicitly store a punishment parsed from bulk text, overriding legacy movement.
    if (!same || (effect.kind === "task" && FlyRules.cellEffect(game.mode, index, game.board[index]).kind !== "task")) {
      row.dataset.changed = "1";
    }
    if (effect.kind === "task") row.dataset.punishment = text;
    showCellEditorType(index, effect.kind, effect.steps);
  }

  function toggleCellsBulk() {
    const game = Fly.game();
    const panel = document.getElementById("fly-cells-bulk-panel");
    if (!game || !panel) return;
    const card = panel.closest(".fly-cells-card");
    const list = card.querySelector(".fly-cell-list");
    const open = panel.hidden;
    if (open) {
      const current = collectCellEditor(game);
      const ta = document.getElementById("fly-cells-bulk-text");
      ta.value = FlyRules.formatBulkTasks(current, game.mode);
      ta.dataset.initial = ta.value;
    } else if (document.getElementById("fly-cells-bulk-text").value !== document.getElementById("fly-cells-bulk-text").dataset.initial) {
      applyCellsBulk(false);
      return;
    }
    panel.hidden = !open;
    list.hidden = open;
    card.querySelector('[data-action="fly-cells-bulk"]').textContent = open ? "返回逐格編輯" : "批次貼上／批次修改";
    const status = document.getElementById("fly-cells-status");
    if (open && status) { status.hidden = true; status.textContent = ""; }
    if (open) autoSizeTextarea(document.getElementById("fly-cells-bulk-text"));
    card.scrollTop = 0;
  }

  function applyCellsBulk(keepOpen) {
    const game = Fly.game();
    const ta = document.getElementById("fly-cells-bulk-text");
    if (!game || !ta) return;
    const panel = document.getElementById("fly-cells-bulk-panel");
    const card = panel.closest(".fly-cells-card");
    const scroll = card.scrollTop;
    const result = FlyRules.parseBulkDraft(ta.value, game.board.length);
    const status = document.getElementById("fly-cells-status");
    if (!result.texts.length) {
      status.textContent = "沒有可套用的內容，請一行輸入一格處罰。";
      status.hidden = false;
      return;
    }
    result.texts.forEach((text, index) => {
      setBulkCellEditor(game, index, text);
    });
    let message = `已套用 ${result.texts.length} 格`;
    if (result.mismatch) {
      message += `。行數不符：輸入 ${result.given} 行，棋盤共 ${game.board.length} 格，已依序套用` + (result.given < game.board.length ? "，其餘格子維持原內容。" : "，多出的行數未套用。");
    }
    status.textContent = message;
    status.hidden = false;
    ta.dataset.initial = ta.value;
    if (!keepOpen) {
      panel.hidden = true;
      card.querySelector(".fly-cell-list").hidden = false;
      card.querySelector('[data-action="fly-cells-bulk"]').textContent = "批次貼上／批次修改";
      card.scrollTop = 0;
    } else card.scrollTop = scroll;
  }


  function readSpecialsEditor(game) {
    const draft = Fly.specialsDraft || game.specials || [];
    return draft.map((sp, i) => {
      const text = document.getElementById("fly-special-text-" + i);
      const after = document.getElementById("fly-special-after-" + i);
      return { text: text ? text.value : sp.text, after: after ? Number(after.value) : sp.after };
    });
  }

  function syncSpecialsDraft(game) {
    Fly.specialsDraft = readSpecialsEditor(game).map((sp) => ({ text: sp.text, after: sp.after }));
  }


  async function flySpecialAction(action, el) {
    const game = Fly.game();
    if (!game) return;
    if (action === "fly-special-add") {
      syncSpecialsDraft(game);
      if (Fly.specialsDraft.length >= 12) { KG.toast("特別處罰最多 12 個"); return; }
      const last = Fly.specialsDraft[Fly.specialsDraft.length - 1];
      Fly.specialsDraft.push({ text: "⭐ 特別處罰：和大家一起喝一杯。", after: last ? Math.min(49, last.after + 1) : 25 });
      Fly.specialDeleteConfirm = null;
      paint();
      return;
    }
    if (action === "fly-special-del") {
      const i = Number(el.dataset.index);
      if (Fly.specialDeleteConfirm !== i) { syncSpecialsDraft(game); Fly.specialDeleteConfirm = i; paint(); return; }
      syncSpecialsDraft(game);
      Fly.specialsDraft.splice(i, 1);
      Fly.specialDeleteConfirm = null;
      paint();
      return;
    }
  }

  async function saveCellsEditor(silent) {
    const game = Fly.game();
    if (!game || game.kind !== "spiral" || !Array.isArray(game.board)) return;
    const bulkPanel = document.getElementById("fly-cells-bulk-panel");
    const bulkText = document.getElementById("fly-cells-bulk-text");
    if (bulkPanel && !bulkPanel.hidden && bulkText && bulkText.value !== bulkText.dataset.initial) applyCellsBulk(true);
    game.board = collectCellEditor(game);
    game.board = FlyRules.normalizeBoard(game.mode, game.board);
    if (game.kind === "spiral") {
      const next = readSpecialsEditor(game);
      FlyRules.applySpecialPunishments(game, next);
      if (Fly.mode === "solo") FlyStore.saveSpecialsFor(game.mode, next);
      else await flyEmit("fly:hot-pools", { mode: game.mode, pools: game.hotPools, specials: next });
    }
    Fly.specialsDraft = null;
    Fly.specialDeleteConfirm = null;
    const boards = FlyStore.loadBoards();
    boards[game.mode] = game.board;
    FlyStore.saveBoards(boards);
    if (Fly.mode === "online") await flyEmit("fly:board", { mode: game.mode, board: game.board });
    Fly.cellsEditorOpen = false;
    if (!silent) KG.toast("已儲存格子處罰");
    if (!silent) paint();
  }

  function flySettings() {
    Fly.soundOn = !Fly.soundOn;
    localStorage.setItem("flychess-sound", Fly.soundOn ? "on" : "off");
    KG.toast(Fly.soundOn ? "音效開" : "音效關");
  }

  async function applyFlyBulk(reset) {
    const game = Fly.game();
    if (!game) return;
    try {
      const texts = reset ? FlyRules.defaultBoard(game.mode).map((cell) => cell.text) : FlyRules.parseBulkTasks(document.getElementById("fly-bulk-text")?.value || "");
      const fallback = FlyRules.defaultBoard(game.mode);
      game.board = reset ? fallback : texts.map((text, index) => {
        if (FlyRules.isHotDiceMode(game.mode) && FlyRules.hotSpecialIndex(index) >= 0) return { ...game.board[index], text };
        return FlyRules.parseCellLine(text);
      });
      const boards = FlyStore.loadBoards();
      boards[game.mode] = game.board;
      FlyStore.saveBoards(boards);
      if (Fly.mode === "online") await flyEmit("fly:board", { mode: game.mode, board: game.board });
      Fly.bulkOpen = false;
      KG.toast(reset ? "已還原預設" : "已套用整盤");
      paint();
    } catch (err) {
      KG.toast(err.message || "這 48 行套用不了");
    }
  }

  async function copyFlyBulk() {
    const text = document.getElementById("fly-bulk-text")?.value || "";
    try {
      await navigator.clipboard.writeText(text);
      KG.toast("已複製 48 格");
    } catch {
      KG.toast("複製失敗，請手動選取");
    }
  }

  function syncFlyPlayerInputs(game) {
    game.players.forEach((player, index) => {
      const input = document.getElementById(`fly-name-${index}`);
      if (input) player.nickname = FlyRules.cleanFlyName(input.value, player.nickname);
    });
    if (game.kind === "spiral") {
      const read = (key) => Boolean(document.getElementById(`fly-rule-${key}`)?.checked);
      if (document.getElementById("fly-rule-forbidMM")) FlyRules.setPairingRules(game, { forbidMM: read("forbidMM"), forbidMF: read("forbidMF"), forbidFF: read("forbidFF"), multi: read("multi") });
    }
    FlyRules.renamePlayers(game, game.players.map((player) => player.nickname));
  }

  function persistFlyPlayers(game) {
    if (Fly.mode !== "solo") return;
    FlyStore.saveNames(game.mode, game.players.map((player) => player.nickname));
    FlyStore.saveGenders(game.mode, game.players.map((player) => player.gender || "M"));
    if (game.kind === "spiral") FlyStore.savePairingRules(game.pairingRules);
  }

  async function syncFlyPlayersOnline(game) {
    if (Fly.mode !== "online") return true;
    const renamed = await flyEmit("fly:rename", { names: game.players.map((player) => player.nickname) });
    if (!renamed.ok) return false;
    if (game.kind !== "spiral") return true;
    const meta = await flyEmit("fly:players-meta", { mode: game.mode, genders: game.players.map((player) => player.gender || "M"), pairingRules: game.pairingRules });
    return meta.ok;
  }

  async function setFlyGender(index, gender) {
    const game = Fly.game();
    if (!game || !game.players[index]) return;
    syncFlyPlayerInputs(game);
    game.players[index].gender = gender === "F" ? "F" : "M";
    paint();
  }

  async function addFlyPlayerUi() {
    const game = Fly.game();
    if (!game) return;
    syncFlyPlayerInputs(game);
    if (Fly.mode === "solo") {
      try { FlyRules.addFlyPlayer(game); } catch (err) { KG.toast(err.message); return; }
      persistFlyPlayers(game);
    } else {
      const res = await flyEmit("fly:add-player", {});
      if (!res.ok) return;
    }
    paint();
  }

  async function removeFlyPlayerUi(index) {
    const game = Fly.game();
    if (!game) return;
    syncFlyPlayerInputs(game);
    if (Fly.mode === "solo") {
      try { FlyRules.removeFlyPlayer(game, index); } catch (err) { KG.toast(err.message); return; }
      persistFlyPlayers(game);
    } else {
      const res = await flyEmit("fly:remove-player", { index });
      if (!res.ok) return;
    }
    paint();
  }

  async function saveFlyNames(reset) {
    const game = Fly.game();
    if (!game) return;
    const mode = FlyRules.modeById(game.mode);
    if (reset) {
      game.players.forEach((player, index) => { player.gender = FlyRules.defaultGender(game.mode, index); });
      FlyRules.renamePlayers(game, game.players.map((player, index) => mode.defaults[index] || ("玩家" + (index + 1))));
    } else {
      syncFlyPlayerInputs(game);
    }
    if (Fly.mode === "solo") {
      if (reset) {
        FlyStore.clearNames(game.mode);
        FlyStore.saveGenders(game.mode, game.players.map((player) => player.gender));
        if (game.kind === "spiral") FlyStore.savePairingRules(game.pairingRules);
      } else persistFlyPlayers(game);
    } else if (!(await syncFlyPlayersOnline(game))) return;
    Fly.namesOpen = false;
    paint();
  }

  function syncFlyHotDraft() {
    if (!Fly.hotDraft) return;
    const actionsEl = document.getElementById("fly-hot-actions");
    const partsEl = document.getElementById("fly-hot-parts");
    const s0 = document.getElementById("fly-special-0");
    const s1 = document.getElementById("fly-special-1");
    if (s0 || s1) {
      const cur = FlyRules.normalizeSpecialPunishments(Fly.hotSpecialDraft);
      Fly.hotSpecialDraft = [s0 ? s0.value : cur[0], s1 ? s1.value : cur[1]];
    }
    if (!actionsEl || !partsEl) return;
    const durationsEl = document.getElementById("fly-hot-durations");
    const tab = Math.min(2, Math.max(0, Number(Fly.hotTierTab) || 0));
    Fly.hotDraft[tab] = {
      actions: FlyRules.parseHotItems(actionsEl.value),
      parts: FlyRules.parseHotItems(partsEl.value),
      durations: FlyRules.parseHotItems(durationsEl ? durationsEl.value : ""),
    };
  }

  function refreshHotField(key) {
    const tab = Math.min(2, Math.max(0, Number(Fly.hotTierTab) || 0));
    const list = Fly.hotDraft?.[tab]?.[key] || [];
    const ta = document.getElementById("fly-hot-" + key);
    if (ta) {
      ta.value = list.join("\n");
      autoSizeTextarea(ta);
    }
    document.querySelectorAll(`[data-testid="fly-hot-chip-${key}"]`).forEach((chip) => {
      chip.classList.toggle("is-on", list.includes(chip.dataset.item));
    });
  }

  function addFlyHotChip(key, item) {
    const game = Fly.game();
    if (!game || !Fly.hotDraft || !["actions", "parts", "durations"].includes(key)) return;
    syncFlyHotDraft();
    const tab = Math.min(2, Math.max(0, Number(Fly.hotTierTab) || 0));
    const list = Fly.hotDraft[tab][key] || [];
    if (!list.includes(item)) list.push(item);
    Fly.hotDraft[tab][key] = list;
    Fly.hotDraft = FlyRules.normalizeHotPools(Fly.hotDraft);
    refreshHotField(key);
  }

  function applyFlyHotSuggest(key) {
    if (!Fly.hotDraft || !["actions", "parts", "durations"].includes(key)) return;
    syncFlyHotDraft();
    const tab = Math.min(2, Math.max(0, Number(Fly.hotTierTab) || 0));
    const tier = FlyRules.HOT_TIERS[tab];
    const sug = FlyRules.hotSuggestionsForTier(tab);
    const base = sug[key] || tier[key];
    const list = Fly.hotDraft[tab][key] || [];
    for (const item of base) if (!list.includes(item)) list.push(item);
    Fly.hotDraft[tab][key] = list;
    Fly.hotDraft = FlyRules.normalizeHotPools(Fly.hotDraft);
    refreshHotField(key);
  }

  function openFlyHotEditor() {
    const game = Fly.game();
    if (!game || !FlyRules.diceActive(game)) return;
    const mode = FlyRules.modeById(game.mode);
    const base = game.hotPools || FlyStore.loadHotPools(mode.category, FlyStore.poolScope(mode.id), mode.id);
    Fly.hotDraft = FlyRules.normalizeHotPools(base);
    Fly.hotSpecialDraft = FlyRules.normalizeSpecialPunishments(game.specialPunishments || FlyStore.loadSpecials(mode.category));
    Fly.hotTierTab = game.task ? FlyRules.hotTierForCell(game.task.cell) : 0;
    Fly.hotResetConfirm = false;
    Fly.hotEditorOpen = true;
    paint();
  }

  function switchFlyHotTab(nextTab) {
    syncFlyHotDraft();
    Fly.hotTierTab = Math.min(3, Math.max(0, Number(nextTab) || 0));
    Fly.hotResetConfirm = false;
    paint();
  }

  function askFlyHotReset() {
    syncFlyHotDraft();
    Fly.hotResetConfirm = true;
    paint();
  }

  function confirmFlyHotReset() {
    const tab = Math.min(3, Math.max(0, Number(Fly.hotTierTab) || 0));
    const next = FlyRules.resetHotDraftTier(Fly.hotDraft, Fly.hotSpecialDraft, tab);
    Fly.hotDraft = next.pools;
    Fly.hotSpecialDraft = next.specials;
    Fly.hotResetConfirm = false;
    KG.toast(tab === 3 ? "已還原特別處罰草稿，按儲存三段設定才會保存" : "已還原本段草稿，按儲存三段設定才會保存");
    paint();
  }

  async function saveFlyHotPools(reset) {
    const game = Fly.game();
    if (!game || !FlyRules.diceActive(game)) return;
    const mode = FlyRules.modeById(game.mode);
    const cat = mode.category || "couple";
    let pools;
    if (reset) {
      FlyStore.clearHotPools(cat);
      pools = FlyRules.defaultHotPools();
      Fly.hotDraft = pools.map((t) => ({ actions: [...t.actions], parts: [...t.parts], durations: [...t.durations] }));
    } else {
      syncFlyHotDraft();
      pools = FlyRules.normalizeHotPools(Fly.hotDraft);
      (FlyStore.poolScope(game.mode) ? FlyStore.saveVersionPools(game.mode, pools) : FlyStore.saveHotPools(cat, pools));
    }
    game.hotPools = pools;
    if (Fly.mode === "online") {
      await flyEmit("fly:hot-pools", { mode: game.mode, category: cat, pools });
    }
    if (!reset) Fly.hotEditorOpen = false;
    KG.toast(reset ? "已還原三段預設" : "已儲存三段動作與部位");
    paint();
  }

  async function setFlyPunishMode(mode) {
    const game = Fly.game();
    if (!game?.task || !FlyRules.diceActive(game)) return;
    if (game.task.punishMode === "destiny" || game.task.punishMode === "chance") return;
    if (FlyRules.hotSpecialIndex(game.task.cell) >= 0) return;
    game.task.punishMode = mode === "chance" ? "chance" : "destiny";
    if (game.task.hotResult) game.task.hotResult = null;
    if (Fly.mode === "online") await flyEmit("fly:hot-roll", { which: "mode", punishMode: game.task.punishMode });
    paint();
  }

  async function rollFlyHot(which) {
    const game = Fly.game();
    if (!game || !FlyRules.diceActive(game) || game.status !== "task") return;
    if (Fly.hotSpin) return;
    Fly.hotSpin = which || "all";
    Fly.beep(580);
    Dice3D.bounceTicks(Fly.diceSound(), 60, 3);
    if (Fly.mode === "solo") {
      FlyRules.rollHotDice(game, which || "all", game.hotPools, { punishMode: game.task.punishMode || null });
      paint();
      await new Promise((resolve) => setTimeout(resolve, Dice3D.rollDuration(180)));
    } else {
      paint();
      await new Promise((resolve) => setTimeout(resolve, 240));
    }
    Fly.hotSpin = null;
    if (Fly.mode === "solo") {
      Fly.beep(720);
      paint();
      return;
    }
    await flyEmit("fly:hot-roll", { which: which || "all", punishMode: game.task.punishMode || null });
    paint();
  }

  async function rollFlyPartner() {
    const game = Fly.game();
    if (!game || !FlyRules.hasPartnerDice(game.mode)) return;
    if (Fly.mode === "solo") {
      Fly.partnerSpin = true;
      Fly.playRoll(1 + Math.floor(Math.random() * 6), () => {
        Fly.partnerSpin = false;
        FlyRules.rollPartner(game);
        paint();
      });
      return;
    }
    await flyEmit("fly:partner");
  }

  function tapFlyCell(cell) {
    if (!Fly.editing) return;
    Fly.editCell = cell;
    paint();
  }

  async function saveFlyCell(reset) {
    const game = Fly.game();
    if (!game || Fly.editCell == null) return;
    const fallback = FlyRules.defaultBoard(game.mode)[Fly.editCell];
    const text = reset ? fallback.text : (document.getElementById("fly-cell-text")?.value || fallback.text);
    const label = reset ? fallback.label : (document.getElementById("fly-cell-label")?.value || "");
    const milestone = FlyRules.isHotDiceMode(game.mode) ? FlyRules.hotSpecialIndex(Fly.editCell) : -1;
    if (milestone >= 0) {
      const specials = FlyRules.normalizeSpecialPunishments(game.specialPunishments);
      specials[milestone] = reset ? FlyRules.DEFAULT_SPECIAL_PUNISHMENTS[milestone] : text;
      const next = FlyRules.normalizeSpecialPunishments(specials);
      FlyRules.applySpecialPunishments(game, next);
      const cat = FlyRules.modeById(game.mode).category || "couple";
      FlyStore.saveSpecials(cat, next);
      if (Fly.mode === "online") await flyEmit("fly:hot-pools", { mode: game.mode, category: cat, pools: game.hotPools, specialPunishments: next });
      Fly.editCell = null;
      paint();
      return;
    }
    const oldCell = game.board[Fly.editCell];
    game.board[Fly.editCell] = reset ? { ...fallback } : { ...oldCell, text, label: [...label].slice(0, 8).join("") };
    game.board = FlyRules.normalizeBoard(game.mode, game.board);
    const boards = FlyStore.loadBoards();
    boards[game.mode] = game.board;
    FlyStore.saveBoards(boards);
    if (Fly.mode === "online") await flyEmit("fly:cell", { mode: game.mode, cell: Fly.editCell, text, label, ...(reset ? { reset: true } : {}) });
    Fly.editCell = null;
    paint();
  }

  async function moveFlyPlane(planeId) {
    if (app.mode === "fly-solo") {
      try { FlyRules.moveClassic(Fly.solo.game, planeId); paint(); } catch (err) { KG.toast(err.message); }
      return;
    }
    await flyEmit("fly:move", { planeId });
  }

  async function flySkip() {
    if (app.mode === "fly-solo") {
      try { FlyRules.skipClassic(Fly.solo.game); paint(); } catch (err) { KG.toast(err.message); }
      return;
    }
    await flyEmit("fly:skip");
  }

  async function setFlyMode(mode) {
    app.flyMode = mode;
    if (app.mode === "fly-online" && Fly.state?.you?.isHost) {
      await flyEmit("fly:mode", { mode });
      return;
    }
    paint();
  }

  async function flyRoll() {
    if (Fly.spinning) return;
    if (app.mode === "fly-solo") {
      try {
        const dice = 1 + Math.floor(Math.random() * 6);
        Fly.playRoll(dice, () => {
          if (Fly.solo.game.kind === "classic") FlyRules.rollClassic(Fly.solo.game, dice);
          else FlyRules.rollSpiral(Fly.solo.game, dice);
          paint();
        });
      } catch (err) {
        KG.toast(err.message || "現在不能擲");
      }
      return;
    }
    await flyEmit("fly:roll");
  }

  async function flyResolve(action) {
    if (app.mode === "fly-solo") {
      if (Fly.solo.game.status === "celebrate") FlyRules.finishCelebration(Fly.solo.game);
      else FlyRules.resolveSpiral(Fly.solo.game);
      paint();
      return;
    }
    await flyEmit(action === "fly-skip" ? "fly:skip" : "fly:done");
  }

  async function submitFlyRoom(form, kind) {
    ensureSocket();
    const data = Object.fromEntries(new FormData(form).entries());
    const res = await Fly.emit(kind === "create" ? "fly:create" : "fly:join", data);
    if (!res.ok) KG.toast(res.error || "沒能進房");
    else if (kind === "create") await flyEmit("fly:special-versions", { versions: FlyStore.loadSpecialVersions() });
  }

  async function leaveFly() {
    if (Fly.mode === "online") await Fly.emit("fly:leave");
    Fly.active = false;
    Fly.state = null;
    Fly.solo = null;
    Fly.mode = null;
    localStorage.removeItem("flychess-session");
    app.mode = "fly-menu";
    paint({ resetScroll: true });
  }

  function openFlyEditor() {
    app.flyEdit = FlyStore.loadTasks();
    app.mode = "fly-editor";
    paint({ resetScroll: true });
  }

  async function saveFlyTasks() {
    const text = document.getElementById("fly-task-text")?.value || "";
    const clean = FlyStore.saveTasks(text.split(/\n+/));
    app.flyEdit = clean;
    if (Fly.mode === "online" && Fly.state?.you?.isHost) {
      const res = await Fly.emit("fly:tasks", { tasks: clean });
      KG.toast(res.ok ? "已同步給這一房" : (res.error || "沒同步成功"));
      return;
    }
    KG.toast("已存在這台手機");
  }

  function openMember() {
    if (!app.user) return;
    KG.openModal(`<div class="modal-back"><div class="modal-card" role="dialog" aria-modal="true" data-testid="member-center">
      <h2>會員中心</h2>
      <p class="fine">帳號 ${KG.esc(app.user.username)}</p>
      <form data-action="save-nick" class="stack">
        <label class="field"><span class="field-label">暱稱</span>
          <input id="member-nick" name="nickname" maxlength="12" required value="${KG.esc(app.user.nickname)}" /></label>
        <button type="submit" class="btn btn-primary">儲存暱稱</button>
      </form>
      <button type="button" class="btn btn-ghost" data-action="close-modal">關閉</button>
    </div></div>`);
  }

  async function saveNick(form) {
    const nicknameValue = new FormData(form).get("nickname");
    const res = await fetch("/api/me", {
      method: "PATCH",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nickname: nicknameValue }),
    });
    const data = await res.json();
    if (!data.ok) {
      KG.toast(data.error || "沒能改暱稱");
      return;
    }
    app.user = data.user;
    KG.closeModal(false);
    KG.toast("暱稱改好了");
    paint();
  }

  async function logout() {
    try { await window.OBPlaytime?.beforeLogout(); } catch {}
    await fetch("/api/logout", { method: "POST", credentials: "same-origin" });
    app.user = null;
    app.isAdmin = false;
    if (window.Visibility) Visibility.setAdmin(false);
    if (socket) socket.disconnect();
    socket = null;
    showLobby();
  }

  function startTodSolo() {
    const names = String(document.getElementById("tod-names")?.value || "").split(/\n+/);
    try {
      let level = app.todLevel || "lv1";
    if (window.Visibility && Visibility.blocked("truth:level:" + level)) {
      level = TodDeck.TOD_LEVELS.find((l) => !Visibility.blocked("truth:level:" + l.id))?.id || "lv6";
    }
    Tod.startSolo(names, app.todPick || "random", level);
      window.OBStats?.play("truth");
      app.mode = "tod-solo";
      paint({ resetScroll: true });
    } catch (err) {
      KG.toast(err.message || "還沒辦法開始");
    }
  }

  async function setTodLevel(level) {
    if (window.Visibility && Visibility.blocked("truth:level:" + level)) { Visibility.toast(); return; }
    app.todLevel = level;
    if (app.mode === "tod-online" && Tod.state?.you?.isHost) {
      await Tod.emit("tod:settings", { level, pickMode: Tod.state.pickMode });
      return;
    }
    paint();
  }

  async function setTodMode(mode) {
    app.todPick = mode;
    if (app.mode === "tod-online" && Tod.state?.you?.isHost) {
      await Tod.emit("tod:settings", { level: Tod.state.level, pickMode: mode });
      return;
    }
    paint();
  }

  async function todEmit(event, payload) {
    const res = await Tod.emit(event, payload || {});
    if (!res.ok) KG.toast(res.error || "沒成功");
  }

  async function todChoose(kind) {
    if (app.mode === "tod-solo") {
      Tod.chooseSolo(kind);
      paint();
      return;
    }
    await todEmit("tod:choose", { kind });
  }

  async function todAct(kind) {
    if (app.mode === "tod-solo") {
      if (kind === "redraw") { if (Tod.solo?.card) TaskActions.swap("truth"); else Tod.chooseSolo("random"); }
      else Tod.finishSolo(kind === "skip");
      paint();
      return;
    }
    await todEmit(kind === "redraw" ? "tod:redraw" : kind === "skip" ? "tod:skip" : "tod:done");
  }

  async function submitTodRoom(form, kind) {
    ensureSocket();
    const data = Object.fromEntries(new FormData(form).entries());
    const res = await Tod.emit(kind === "create" ? "tod:create" : "tod:join", data);
    if (!res.ok) KG.toast(res.error || "沒能進房");
  }

  async function leaveTod() {
    if (Tod.mode === "online") await Tod.emit("tod:leave");
    Tod.active = false;
    Tod.state = null;
    Tod.solo = null;
    if (window.DeckVersions) DeckVersions.setRoom("truth", null);
    localStorage.removeItem("tod-session");
    app.mode = "tod-menu";
    paint({ resetScroll: true });
  }

  function openTodEditor() {
    app.todEdit = TodStore.loadDeck();
    app.mode = "tod-editor";
    paint({ resetScroll: true });
  }

  function addTodEntry(levelId, kind) {
    const input = document.getElementById(`tod-new-${levelId}-${kind}`);
    const text = String(input?.value || "").trim();
    if (!text) {
      KG.toast("先寫一題");
      return;
    }
    const level = app.todEdit.levels.find((item) => item.id === levelId);
    level[kind].push({ id: `n${Date.now()}`, text });
    paint();
  }

  function deleteTodEntry(levelId, kind, id) {
    const level = app.todEdit.levels.find((item) => item.id === levelId);
    level[kind] = level[kind].filter((entry) => entry.id !== id);
    paint();
  }

  async function saveTodDeck() {
    const clean = TodStore.saveDeck(app.todEdit);
    app.todEdit = clean;
    if (Tod.mode === "online" && Tod.state?.you?.isHost) {
      const res = await Tod.emit("tod:deck", clean);
      KG.toast(res.ok ? "已同步給這一房" : (res.error || "沒同步成功"));
      return;
    }
    KG.toast("已存在這台手機");
  }

  Deck.getCustom = activeCustomDeck;

  function baldVersionAction(action, el) {
    const s = Bald.q();
    if (action === "bald-ver-use") { Bald.openQWizard(el.dataset.id); paint({ resetScroll: true }); return; }
    if (action === "bald-ver-manage") { Bald.qVersionEdit = !Bald.qVersionEdit; Bald.versionDeleteConfirm = null; paint(); return; }
    if (action === "bald-ver-add") { Bald.versionAddOpen = true; paint(); return; }
    if (action === "bald-ver-add-yes") {
      const base = document.getElementById("bald-ver-base")?.value || "blank";
      const count = (Bald.qsetup.versions || []).length;
      Bald.createVersion(base);
      if ((Bald.qsetup.versions || []).length > count) {
        Bald.qVersionEdit = false;
        Bald.openQWizard(Bald.qsetup.activeVersion, 1);
        paint({ resetScroll: true });
      } else paint();
      return;
    }
    if (action === "bald-ver-delete") {
      Bald.versionDeleteConfirm = el.dataset.id;
      paint();
      return;
    }
    if (action === "bald-ver-delete-keep" || action === "bald-ver-delete-both") {
      Bald.deleteVersion(el.dataset.id, action === "bald-ver-delete-both");
      paint();
      return;
    }
    if (action === "bald-ver-delete-cancel") {
      Bald.versionDeleteConfirm = null;
      paint();
      return;
    }
  }

  if (window.ShareArea) {
    ShareArea.onSharePage = () => { app.mode = "share"; };
    ShareArea.onHome = () => { app.mode = "lobby"; };
  }

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || !window.Visibility) return;
    void Visibility.refresh().then((changed) => {
      const active = document.activeElement;
      if (changed && !(active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA"))) paint();
    });
  });

  window.App = {
    playtimeScreen,
    showHome, enterOnline, roomLink, blip, nickname, joinCode, repaint, showTodOnline,
    user: () => app.user,
    showShellSetup(game) {
      app.shellGame = game;
      app.mode = "shell-setup";
      paint({ resetScroll: true });
    },
    leaveShellSetup(game) {
      app.mode = game === "truth" ? "tod-menu" : game === "flychess" ? "fly-menu" : game === "balddice" ? "bald" : "kings";
      paint({ resetScroll: true });
    },
    showMyDeck(game) {
      app.myDeckFrom = game;
      app.mode = "mydeck";
      paint({ resetScroll: true });
    },
    leaveMyDeck(game) {
      app.mode = game === "truth" ? "tod-menu" : game === "flychess" ? "fly-menu" : game === "balddice" ? "bald" : "kings";
      paint({ resetScroll: true });
    },
    todPick: () => app.todPick || "random",
    todLevel: () => {
      const level = app.todLevel || "lv1";
      if (window.Visibility && Visibility.blocked("truth:level:" + level)) {
        return TodDeck.TOD_LEVELS.find((l) => !Visibility.blocked("truth:level:" + l.id))?.id || "lv6";
      }
      return level;
    },
    showFlyOnline,
    flyMode: () => app.flyMode || "classic",
  };
  if (window.GameShell) {
    function deckShellLevels(gameId) {
      const cfg = window.GameRegistry ? GameRegistry.byId(gameId) : null;
      const base = cfg ? [...cfg.levels] : [];
      if (!window.DeckVersions) return base;
      const extras = DeckVersions.localCustoms(gameId)
        .filter((v) => !v.legacy && !base.some((l) => l.id === v.id))
        .map((v) => ({ id: v.id, tag: "自訂", name: v.name || "自訂版本", official: false, heat: 6 }));
      const v = window.DeckVersions;
      const named = base.map((l) => {
        if (l.official) {
          const name = window.OfficialContent?.content?.[gameId]?.[l.id]?.name;
          return name ? { ...l, name } : l;
        }
        const custom = v.find(gameId, l.id);
        return custom && custom.name ? { ...l, name: custom.name } : l;
      });
      return [...named, ...extras];
    }
    GameShell.attach("kings", {
      createAction: "go-create",
      joinAction: "go-join",
      getLevels() { return deckShellLevels("kings"); },
      play({ mode, level, players }) {
        if (mode === "create") { app.mode = "create"; paint({ resetScroll: true }); return; }
        if (mode === "join") { app.mode = "join"; paint({ resetScroll: true }); return; }
        Solo.start();
        Solo.model.names = players.map((p) => p.name);
        Solo.model.draft = Deck.newDraft();
        if (level && Solo.model && Solo.model.draft) Solo.model.draft.intensity = level;
        if (level === "obhot" && window.OBHotCore) Solo.model.obhot = OBHotCore.obhotCreate();
        Solo.courtStart(players);
        window.OBStats?.play("kings");
        app.mode = "solo";
        paint({ resetScroll: true });
      },
    });
    GameShell.attach("truth", {
      createAction: "tod-create",
      joinAction: "tod-join",
      getLevels() { return deckShellLevels("truth"); },
      play({ mode, level, players }) {
        if (mode === "create") { app.mode = "tod-setup"; app.todSetup = "create"; paint({ resetScroll: true }); return; }
        if (mode === "join") { app.mode = "tod-setup"; app.todSetup = "join"; paint({ resetScroll: true }); return; }
        app.todLevel = level || "lv1";
        Tod.startSolo(players.map((p) => p.name), app.todPick || "random", app.todLevel);
        if (Tod.solo) Tod.solo.genders = players.map((p) => p.gender === "F" ? "F" : "M");
        app.mode = "tod-solo";
        paint({ resetScroll: true });
      },
    });
    GameShell.attach("flychess", {
      createAction: "fly-create",
      joinAction: "fly-join",
      getLevels() {
        const base = window.GameRegistry ? [...GameRegistry.byId("flychess").levels] : [];
        const cfg = window.FlyStore && FlyStore.loadSpecialVersions ? FlyStore.loadSpecialVersions() : null;
        const extras = cfg ? [...(cfg.multi?.custom || []), ...(cfg.custom || [])].map((v) => ({
          id: v.id, tag: "自訂", name: v.name || "自訂棋盤", official: false,
        })) : [];
        return [...base, ...extras];
      },
      extraMenuHtml() {
        const share = window.Fly && Fly.shareHtml ? Fly.shareHtml() : "";
        const cfg = window.FlyStore && FlyStore.loadSpecialVersions ? FlyStore.loadSpecialVersions() : null;
        const extras = cfg ? [...(cfg.multi?.custom || []), ...(cfg.custom || [])] : [];
        const customHtml = extras.length
          ? '<div class="shell-card" data-testid="fly-custom-list"><div class="shell-card-head"><h2 class="shell-card-title">我的 / 匯入的棋盤</h2></div><div class="shell-levels">'
            + extras.map((v) => '<button type="button" class="shell-level-btn" data-action="fly-play" data-mode="' + KG.esc(v.id) + '" data-testid="fly-version-' + KG.esc(v.id) + '"><span class="shell-level-tag">自訂</span><span class="shell-level-name">' + KG.esc(v.name) + '</span></button>').join("")
            + '</div></div>'
          : "";
        return share + customHtml;
      },
      play({ mode, level, players }) {
        if (mode === "create") { app.mode = "fly-setup"; app.flySetup = "create"; paint({ resetScroll: true }); return; }
        if (mode === "join") { app.mode = "fly-setup"; app.flySetup = "join"; paint({ resetScroll: true }); return; }
        const chosen = level || "multi-simple";
        app.flyMode = chosen;
        Fly.startLocal(chosen, { players, skipWizard: true });
        if (Fly.solo) {
          app.mode = "fly-solo";
          paint({ resetScroll: true });
        }
      },
    });
    GameShell.attach("balddice", {
      getLevels() {
        const base = window.GameRegistry ? [...GameRegistry.byId("balddice").levels] : [];
        const extras = window.GameShell.customVersions("balddice")
          .filter((v) => !base.some((l) => l.id === v.id))
          .map((v) => ({ id: v.id, tag: "自訂", name: v.name || "自訂版本", official: false }));
        return [...base, ...extras];
      },
      play({ mode, level, players }) {
        Bald.startFromShell({ mode, level, players });
        app.mode = "bald";
        paint({ resetScroll: true });
      },
    });
  }

  boot();
})();
