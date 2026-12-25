(() => {
  const TASK_KEY = "flychess-custom-tasks";
  const SESSION_KEY = "flychess-session";
  const COLORS = ["#ff4d8d", "#3ee0ff", "#ffc14d", "#3dffb0"];

  function loadTasks() {
    try {
      return FlyRules.normalizeTasks(JSON.parse(localStorage.getItem(TASK_KEY) || "null"));
    } catch {
      return FlyRules.defaultCustomTasks();
    }
  }

  function saveTasks(tasks) {
    const clean = FlyRules.normalizeTasks(tasks);
    localStorage.setItem(TASK_KEY, JSON.stringify(clean));
    return clean;
  }

  function tileOrder() {
    const cells = [];
    for (let row = 0; row < 6; row += 1) {
      const cols = [0, 1, 2, 3, 4, 5];
      if (row % 2 === 1) cols.reverse();
      for (const col of cols) cells.push({ row, col, index: cells.length + 1 });
    }
    return cells;
  }

  const Fly = {
    socket: null,
    mode: null,
    solo: null,
    state: null,
    active: false,
    spinning: false,
    shownDice: 1,
    animPos: {},

    init(socket) {
      this.socket = socket;
      socket.on("fly:session", (session) => {
        localStorage.setItem(SESSION_KEY, JSON.stringify(session));
        this.active = true;
      });
      socket.on("fly:state", (state) => this.onState(state));
    },

    readSession() {
      try { return JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); } catch { return null; }
    },

    emit(event, payload = {}) {
      return new Promise((resolve) => {
        this.socket.emit(event, payload, (res) => resolve(res || { ok: false, error: "沒有回應" }));
      });
    },

    onState(state) {
      if (!this.active) return;
      const prevDice = this.state?.game?.dice;
      const prevMove = this.state?.game?.lastMove;
      this.state = state;
      this.mode = "online";
      window.App.showFlyOnline();
      if (state.game?.lastMove && state.game.lastMove !== prevMove && state.game.dice && state.game.dice !== prevDice) {
        this.animateRoll(state.game);
      }
    },

    animateRoll(game) {
      this.spinning = true;
      let ticks = 0;
      const timer = setInterval(() => {
        this.shownDice = (ticks % 6) + 1;
        ticks += 1;
        window.App.repaint();
        if (ticks > 8) {
          clearInterval(timer);
          this.shownDice = game.dice;
          this.spinning = false;
          this.walk(game);
        }
      }, 70);
    },

    walk(game) {
      const move = game.lastMove;
      if (!move || move.to === move.from) {
        window.App.repaint();
        return;
      }
      let pos = move.from;
      const step = () => {
        if (pos < move.to) pos += 1;
        this.animPos[move.playerId] = pos;
        window.App.repaint();
        if (pos < move.to) setTimeout(step, 160);
        else {
          delete this.animPos[move.playerId];
          window.App.repaint();
        }
      };
      step();
    },

    startSolo(names, modeId) {
      const clean = names.map((name) => name.trim()).filter(Boolean).slice(0, 4);
      const mode = FlyRules.modeById(modeId);
      if (clean.length < mode.min || clean.length > mode.max) {
        throw new Error(`${mode.name}需要 ${mode.min === mode.max ? mode.min : `${mode.min} 到 ${mode.max}`} 人`);
      }
      const players = clean.map((nickname, index) => ({ id: `p${index}`, nickname }));
      this.solo = {
        mode: mode.id,
        players,
        customTasks: loadTasks(),
        game: FlyRules.createFlyGame(players, mode.id, loadTasks()),
        status: "play",
      };
      this.mode = "solo";
    },

    view() {
      if (this.mode === "solo" && this.solo) {
        const game = this.solo.game;
        return {
          status: this.solo.status,
          mode: this.solo.mode,
          game: FlyRules.publicFlyGame(game),
          currentId: game.players[game.turn].id,
          you: { id: game.players[game.turn].id, isHost: true },
          players: this.solo.players.map((player) => ({ ...player, connected: true })),
          customTasks: this.solo.customTasks,
        };
      }
      return this.state;
    },

    menuHtml() {
      return `<section class="screen" data-testid="fly-menu">
        <p class="eyebrow">飛行棋</p>
        <h1>擲骰、走棋、踩任務</h1>
        <p class="lede">經典對戰，或情侶、KTV、深夜派對。先到終點的人贏。</p>
        <p class="fine">僅限 18 歲以上。對方說停就停。不想做可以略過或罰喝一杯。</p>
        <div class="stack">
          <button type="button" class="btn btn-primary" data-action="fly-create">開一間房</button>
          <button type="button" class="btn btn-ghost" data-action="fly-join">我有房間代碼</button>
          <button type="button" class="btn btn-ghost" data-action="fly-solo" data-testid="fly-solo">單機同玩</button>
        </div>
        <button type="button" class="btn btn-ghost" data-action="fly-editor" data-testid="fly-open-editor">編輯自訂任務</button>
        <button type="button" class="text-btn" data-action="go-lobby">回派對大廳</button>
      </section>`;
    },

    modeButtons(selected) {
      return `<div class="fly-modes">${FlyRules.FLY_MODES.map((mode) => `
        <button type="button" class="fly-mode ${selected === mode.id ? "is-on" : ""}" data-action="fly-mode" data-mode="${mode.id}" data-testid="fly-mode-${mode.id}">
          <b>${mode.icon} ${KG.esc(mode.name)}</b><span>${KG.esc(mode.hint)}</span>
        </button>`).join("")}</div>`;
    },

    setupHtml(kind) {
      const nick = window.App.nickname() || "玩家一";
      if (kind === "solo") {
        const mode = window.App.flyMode();
        const extras = mode === "couple" || mode === "spicy" ? ["玩家二"] : mode === "night" ? ["玩家二", "玩家三"] : ["玩家二", "玩家三"];
        return `<section class="screen" data-testid="fly-solo-setup">
          <p class="eyebrow">單機同玩</p>
          <h1>一支手機輪流擲</h1>
          ${this.modeButtons(mode)}
          <label class="field"><span class="field-label">玩家，一行一個</span>
            <textarea id="fly-names" rows="4">${[nick, ...extras].map((name) => KG.esc(name)).join("\n")}</textarea></label>
          <button type="button" class="btn btn-primary" data-action="fly-solo-start" data-testid="fly-solo-start">開始</button>
          <button type="button" class="btn btn-ghost" data-action="fly-menu">返回</button>
        </section>`;
      }
      return `<section class="screen">
        <p class="eyebrow">${kind === "create" ? "開房間" : "加入房間"}</p>
        <h1>飛行棋開局</h1>
        <form data-action="${kind === "create" ? "fly-create-room" : "fly-join-room"}" class="stack">
          ${kind === "join" ? `<label class="field"><span class="field-label">房間代碼</span>
            <input id="fly-code" class="code-input" name="code" maxlength="6" required value="${KG.esc(window.App.joinCode())}" /></label>` : ""}
          <label class="field"><span class="field-label">暱稱</span>
            <input id="nick-input" name="nickname" maxlength="12" required value="${KG.esc(window.App.nickname() || "")}" /></label>
          <button type="submit" class="btn btn-primary" data-testid="${kind === "create" ? "fly-create-room" : "fly-join-room"}">${kind === "create" ? "建立房間" : "加入房間"}</button>
        </form>
        <button type="button" class="btn btn-ghost" data-action="fly-menu">返回</button>
      </section>`;
    },

    lobbyHtml() {
      const state = this.state;
      const chars = [...state.code];
      return `<section class="screen" data-testid="fly-lobby">
        <p class="eyebrow">飛行棋房間</p>
        <div class="code-row">${chars.map((ch) => `<span>${KG.esc(ch)}</span>`).join("")}</div>
        <div class="glass qr-wrap">
          <img alt="加入房間的 QR code" width="168" height="168" src="/rooms/${KG.esc(state.code)}/qr.svg?game=flychess" />
        </div>
        ${state.you?.isHost ? this.modeButtons(state.mode) : `<p class="fine">主持人選好模式後就會開始。目前是 ${KG.esc(state.modeName)}。</p>`}
        ${KG.roster(state.players, { hostControls: false })}
        <p class="fine">現在 ${state.players.length} 人 · ${KG.esc(state.modeName)} 需要 ${state.minPlayers === state.maxPlayers ? state.minPlayers : `${state.minPlayers}–${state.maxPlayers}`} 人</p>
        ${state.you?.isHost ? `<button type="button" class="btn btn-primary" data-action="fly-start" data-testid="fly-start">開始</button>
          <button type="button" class="btn btn-ghost" data-action="fly-editor">編輯自訂任務</button>` : ""}
        <button type="button" class="text-btn" data-action="fly-leave">離開房間</button>
      </section>`;
    },

    boardHtml(game) {
      const cells = tileOrder().map((cell) => {
        const kind = game.tiles[cell.index - 1].kind;
        const tokens = game.players.map((player, index) => {
          const pos = this.animPos[player.id] ?? player.pos;
          if (pos !== cell.index) return "";
          return `<i class="fly-token" style="background:${COLORS[index % COLORS.length]}" title="${KG.esc(player.nickname)}"></i>`;
        }).join("");
        return `<div class="fly-cell kind-${kind}" style="grid-row:${cell.row + 1};grid-column:${cell.col + 1}" data-tile="${cell.index}">
          <span>${cell.index}</span>${tokens}
        </div>`;
      }).join("");
      const waiting = game.players.filter((player) => (this.animPos[player.id] ?? player.pos) === 0)
        .map((player) => `<i class="fly-token" style="background:${COLORS[player.color % COLORS.length]}"></i><em>${KG.esc(player.nickname)}</em>`).join("");
      return `<div class="fly-board" data-testid="fly-board">${cells}</div>
        <div class="fly-hangar"><span>起飛區</span>${waiting || "<em>都已起飛</em>"}</div>`;
    },

    playHtml() {
      const state = this.view();
      const game = state.game;
      if (!game) return "";
      const current = game.players[game.turn];
      const mine = state.you?.id === state.currentId || state.you?.isHost || this.mode === "solo";
      const winner = game.players.find((player) => player.id === game.winnerId);
      const dice = this.spinning ? this.shownDice : (game.dice || "•");
      let action = "";
      if (game.status === "won") {
        action = `<section class="glass fly-win" data-testid="fly-win"><p class="eyebrow">抵達終點</p><h2>${KG.esc(winner?.nickname || "")} 贏了</h2></section>`;
      } else if (game.status === "task" && game.task) {
        action = `<section class="glass fly-task" data-testid="fly-task">
          <p class="eyebrow">任務格 ${game.task.tile}</p>
          <p class="command-text">${KG.esc(game.task.text)}</p>
          <p class="fine">對方說停就停。不想做可以略過或罰喝一杯。</p>
          <button type="button" class="btn btn-primary" data-action="fly-done" data-testid="fly-done">完成任務</button>
          <button type="button" class="btn btn-ghost" data-action="fly-skip" data-testid="fly-skip">略過／罰喝一杯</button>
        </section>`;
      } else {
        action = `<button type="button" class="btn btn-primary fly-dice" data-action="fly-roll" data-testid="fly-roll" ${mine && !this.spinning ? "" : "disabled"}>擲骰 ${dice}</button>`;
      }
      return `<section class="screen fly-play" data-testid="fly-play">
        <p class="eyebrow">${KG.esc(FlyRules.modeById(game.mode).name)}</p>
        <h1>${game.status === "won" ? "這一局結束" : `輪到 ${KG.esc(current.nickname)}`}</h1>
        <p class="fine" data-testid="fly-log">${KG.esc(game.log || "")}</p>
        ${this.boardHtml(game)}
        ${action}
        <button type="button" class="text-btn" data-action="${this.mode === "solo" ? "fly-menu" : "fly-leave"}">${this.mode === "solo" ? "結束單機" : "離開房間"}</button>
      </section>`;
    },

    editorHtml(tasks) {
      return `<section class="screen" data-testid="fly-editor">
        <p class="eyebrow">自訂任務版</p>
        <h1>每一格要做什麼</h1>
        <p class="lede">一行一則。存在這台手機，開房時同步給這一房。</p>
        <textarea id="fly-task-text" rows="12">${KG.esc(tasks.join("\n"))}</textarea>
        <button type="button" class="btn btn-primary" data-action="fly-save-tasks" data-testid="fly-save-tasks">儲存並同步</button>
        <button type="button" class="btn btn-ghost" data-action="fly-editor-back">返回</button>
      </section>`;
    },

    html() {
      if (this.mode === "solo" && this.solo) return this.playHtml();
      if (this.mode === "online" && this.state?.status === "lobby") return this.lobbyHtml();
      if (this.mode === "online" && this.state?.game) return this.playHtml();
      return this.menuHtml();
    },
  };

  window.Fly = Fly;
  window.FlyStore = { loadTasks, saveTasks };
})();
