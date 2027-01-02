# 如何快速新增一款派對遊戲（ADD-A-GAME）

本專案已將「選單、操作方式、等級與上鎖狀態、玩家設定（自動記住上次名單）、專屬題庫、玩法說明、步驟導引與初次提示、後台開關／上鎖／帳號解鎖」全部收斂成共用模組：

- **遊戲註冊表（前後端共用單一來源）**：`lib/game-registry.js`（瀏覽器自動從 `/js/game-registry.js` 載入為 `window.GameRegistry`）
- **統一遊戲外殼（Menu + Setup + Rules）**：`public/js/game-shell.js`（`window.GameShell`）
- **統一專屬題庫編輯器**：`public/js/my-deck.js`（`window.MyDeck`）
- **後台 3 態開關（公開 / 🔒上鎖 / 隱藏）與帳號解鎖**：`lib/visibility.js` + `public/js/admin-visibility.js`（會自動讀取 `GameRegistry`，新遊戲不需另外寫後台表單）

---

## 5 步驟新增一款遊戲

### 步驟 1：在 `lib/game-registry.js` 註冊遊戲設定
在 `GAME_REGISTRY` 陣列新增一筆物件，定義 `id`、名稱、支援玩法、等級列表、題庫格式（`contentShape`）與玩家人數上限。

> **做完這一步就會自動獲得**：
> - `/api/my-decks/<id>/<level>` 專屬題庫 API 驗證與儲存
> - 後台「遊戲開關與上鎖狀態」的遊戲開關 + 各等級 3 態（公開 / 🔒上鎖 / 隱藏）
> - 後台「帳號解鎖管理（`user_unlocks`）」的遊戲與等級下拉選單
> - 瀏覽器端的「選單」、「一頁式快速開局（1 玩法 → 2 等級 → 3 玩家 → 開始）」、「專屬題庫」、「玩法說明」

### 步驟 2：撰寫遊戲本體邏輯（只專注在「開始後怎麼玩」）
新增 `public/js/<your-game>.js`，提供一個進入遊戲畫面的方法，接收 `GameShell` 傳進來的 `{ mode, level, players }`，並在需要題庫時先讀 `window.MyDeck.override("<id>", level)`，沒有再退回預設題庫。

### 步驟 3：在 `public/js/app.js` 掛載 `GameShell.attach`
把新遊戲的 `play({ mode, level, players })` 接上你的遊戲引擎，並在派對大廳 `lobbyHtml()` 加一張入口卡片（用 `Visibility.item("game:<id>", ...)` 包住）。

### 步驟 4：在 `public/index.html` 引入腳本
在 `<script src="/js/app.js"></script>` 之前引入 `<script src="/js/<your-game>.js"></script>`。

### 步驟 5：跑測試確認
執行 `npm test`，確認現有測試與新遊戲流程都通過。

---

## 最小範例設定

### 1. `lib/game-registry.js`（加到 `GAME_REGISTRY`）

```js
{
  id: "wheel",
  name: "幸運輪盤",
  eyebrow: "幸運輪盤",
  title: "微醺大輪盤",
  lede: "轉動輪盤決定下一杯與互動懲罰，單手就能玩。",
  fine: "僅限 18 歲以上。不想做可略過或罰喝一杯。",
  contentShape: "lines", // "lines"（單一清單）| "truth-dare"（真心話+大冒險）| "board-50"（50格棋盤）
  hasLevels: true,
  modes: [
    { id: "solo", label: "單機輪流轉", desc: "大家共用一支手機輪流轉輪盤" },
    // 若無等級的純工具模式可加 usesLevels: false，免填玩家可加 usesPlayers: false
  ],
  players: {
    min: 2,
    max: 10,
    countPills: [2, 3, 4, 5, 6],
    defaultCount: 4,
    genders: true, // true 顯示性別切換按鈕
    defaults: ["玩家1", "玩家2", "玩家3", "玩家4"],
  },
  levels: [
    {
      id: "lv1", tag: "Lv1", name: "微醺破冰",
      visId: "wheel:level:lv1", section: "wheel", official: true, heat: 1,
      defaultCards: ["喝一口", "跟左邊的人乾杯", "說一個最近發生的趣事"],
    },
    {
      id: "lv2", tag: "Lv2", name: "火辣派對",
      visId: "wheel:level:lv2", section: "wheel", official: true, heat: 4,
      defaultCards: ["深情對視 10 秒", "讓右邊的人選一道挑戰"],
    },
  ],
  customIdRe: /^wv-[a-z0-9]{1,20}$/,
  rules: [
    "輪流點擊「開始轉動」，指針停到哪格就照做。",
    "可在「專屬題庫」編輯每個等級的輪盤格內容，只套用在你的帳號。",
  ],
  hint: "選好等級與玩家就能馬上開轉，下次會自動記住你的設定。",
}
```

### 2. `public/js/app.js`（接上 `GameShell`）

```js
GameShell.attach("wheel", {
  play({ mode, level, players }) {
    const custom = window.MyDeck && MyDeck.override("wheel", level);
    const cards = custom && custom.cards?.length
      ? custom.cards
      : (GameRegistry.levelById("wheel", level)?.defaultCards || []);
    WheelGame.start({ mode, level, players, cards });
    app.mode = "wheel-play";
    paint({ resetScroll: true });
  },
});
```

---

## 開發檢核清單

- [ ] 新遊戲已加入 `lib/game-registry.js` 的 `GAME_REGISTRY`
- [ ] 等級的 `visId` 唯一且標記 `official: true`（才能在後台設為「公開 / 🔒上鎖 / 隱藏」與授予帳號解鎖）
- [ ] 遊戲開始前優先讀 `MyDeck.override(gameId, level)`，確保專屬題庫生效
- [ ] 新遊戲沒有改動或刪除既有 `localStorage` key（流程偏好由 `GameShell` 統一存在 `party-flow-prefs-v1`）
- [ ] `npm test` 全部通過

---

## 所有遊戲共用的置頂題庫：OB熱門精選

只要新遊戲有等級（hasLevels: true），在 lib/game-registry.js 的 GAME_REGISTRY 註冊，或呼叫 registerGame()，就會自動在該遊戲等級列表的**第一個位置**加入「OB熱門精選」，等級 id 為 obhot。即使該遊戲提供自訂的 GameShell.attach(..., { getLevels })，GameShell 也會確保它排在第一個。未來遊戲不需要另外加入這個等級。

- 共用資料與抽題邏輯：lib/obhot.js。所有遊戲預設使用同一份 50 題，依序分四個恥度：Lv1 第 1–12 題、Lv2 第 13–25 題、Lv3 第 26–37 題、Lv4 第 38–50 題。
- 遊戲中共用介面：public/js/obhot-ui.js（window.OBHotUI）。顯示目前「恥度 LvN」與隨時可用的「升級恥度 🔥」按鈕；同一恥度每抽 15 題會詢問「要升級恥度嗎？」。Lv4 會隱藏升級按鈕，也不再詢問。
- 後台 public/js/admin-obhot.js 會依註冊表自動列出遊戲，管理員可分別編輯四個恥度的內容，並設定公開／上鎖／隱藏。新遊戲的開關 id 為 <game-id>:level:obhot。
- 專屬題庫也會自動支援這個等級。

新遊戲本體接上抽題與介面（開始一局時建立一次狀態，不要每回合重建）：

~~~js
const state = OBHotUI.create(); // { tier, count, total, used, last, pending }

function drawNext() {
  if (state.pending) return null; // 等玩家先選擇是否升級
  const item = OBHotUI.draw("your-game", state);
  return item ? item.text : null; // OBHotCore.obhotMove(item.text) 可讀取前進／後退格數
}

OBHotUI.register("your-game", () => {
  if (!isPlayingYourGame || currentLevel !== "obhot") return null;
  return {
    state,
    canAct: true,
    ready: !isShowingCurrentItem, // true 時，滿 15 題會顯示升級詢問
    unit: "題",
  };
});
~~~

線上房間若由伺服器抽題，請在伺服器使用 lib/obhot.js 的 obhotCreate、obhotDraw、obhotChoose 與 obhotUpgrade，並在上面的 adapter 提供 remote(action)，把 stay、upgrade、manual 傳給伺服器。

沒有棋盤的遊戲直接顯示原文。沒有等級的玩法（例如光頭骰子的彩池積分、自由搖骰碗）不會顯示等級列表。只有完全不應使用此題庫的遊戲，才在設定中加 obhot: false。

## playmingle 式流程（選單 → 派對玩家設定 → 遊戲）

新遊戲只要在 `lib/game-registry.js` 註冊，就會自動得到：

- **遊戲選單頁**：`GameShell.menuHtml(id)`，外框卡片、圖示、大標題、三行標語（`menuLines`，沒有就用 `lede`），按鈕依序為「開始派對」「專屬題庫」「遊戲說明」，有線上模式時再加「線上開房」「加入房間」，最後是「← 返回首頁」。
- **派對玩家設定頁**：`GameShell.setupHtml(id)`，人數 −/＋（範圍用 `players.min`／`players.max`）、等級格狀按鈕（OB熱門精選固定第一，上鎖等級會跳出「即將開放解鎖」）、每位玩家一列名字＋男／女，最後是「開始遊戲」。名字、性別、等級記在 `party-flow-prefs-v1`。
- **遊戲中的極簡頁首與齒輪選單**：由 `public/js/play-flow.js` 負責。在該檔的 `ctx()` 加上新遊戲「正在單機遊玩」的判斷，回傳 `{ game, round, level, levels }`，就會出現「← 返回 · 第 N 回合 · 等級 · ⚙」，並隱藏網站導覽。齒輪選單固定有「調整等級」「遊戲說明」「離開遊戲」（會先問「確定要中斷遊戲？」）。等級名稱一律用 `GameShell.levelLabel(game, level)`，設定頁和遊戲中才會一致。
- 遊戲畫面裡不要再放等級清單、編輯或批量編輯按鈕，也不要在頁首下方再放一個「返回」。

## 會員遊戲時間

新遊戲使用 app.mode = "<id>-play"，或在遊戲畫面的外層加上 data-playtime-game="<id>"，public/js/playtime.js 就會自動計算遊戲時間，後台「會員遊戲時間」也會依 GameRegistry 自動增加欄位。若同一畫面重新開始一局，呼叫 window.OBStats?.play("<id>") 會再計算一次遊玩次數。
