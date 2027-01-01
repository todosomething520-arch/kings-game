# OB-PARTY GAME

手機開局的派對大廳。登入之後可以玩三個遊戲：**國王遊戲**、**真心話大冒險**和**飛行棋**。朋友各自用瀏覽器加入同一間房，不用下載 App。

大廳本身不用登入就能看。點進任一遊戲，或直接打開 `/kings`、`/truth`、`/flychess`，要先登入。登入後右上角會顯示暱稱，可以在會員中心改，也可以登出。開房、加入和單機都會自動帶入這個暱稱。

## 本機執行

需要 Node.js 20 以上。

```bash
npm install
npm start
```

瀏覽器打開 [http://localhost:4721](http://localhost:4721)。服務會聽 `0.0.0.0` 和 `PORT`（沒設定時是 4721）。

正式環境設定 OFFICIAL_STORE_URL 與 OFFICIAL_STORE_SECRET 後，帳號會透過 Worker（worker/worker.js）存在 Cloudflare D1 的 ob-party-official。未設定時，帳號存在 `data/users.json`。若設定了 `DATA_DIR`，就改存在那個資料夾。沒設 `SESSION_SECRET` 時，這次啟動會用暫時密鑰，重開後要重新登入，帳號本身還在。

登入頁本來就能用帳號密碼。快速登入要另外設定，沒設定的按鈕不會出現：

- `OB_SSO_SECRET`：開啟 OB 帳號快速登入。`OB_SSO_BASE_URL` 預設 `https://ob-taiwan.com`
- `GOOGLE_CLIENT_ID`：開啟 Google 登入
- `LINE_CHANNEL_ID` 和 `LINE_CHANNEL_SECRET`：開啟 LINE 登入
- `APP_URL`：對外網址，例如 `https://your-app.onrender.com`。沒設時用這次請求的網址

Render 上請設 `APP_URL`，並把 OB、Google、LINE 後台的回呼網址設成 `${APP_URL}/auth/ob/callback` 與 `${APP_URL}/auth/line/callback`。

改檔時可以用：

```bash
npm run dev
```

檢查規則與連線：

```bash
npm test
```

## 國王遊戲

1. 主持人按「開一間房」，把 4 碼房間代碼、QR 或連結傳給朋友。
2. 朋友輸入暱稱加入。至少 3 人、最多 12 人，主持人就能開始。
3. 每支手機只看得到自己的牌。國王先選懲罰等級，再隨機抽一條，或自己寫，然後公布。
4. 主持人按「揭曉是誰」。被點到的號碼會標出來，國王也會亮相。
5. 不想做就直接說。可以跳過，也可以喝酒代替。主持人再開始下一回合。

也有單機模式，把同一支手機傳下去就能玩。

懲罰分成七層，由弱到強：

| 等級 | 名稱 | 內容 |
| --- | --- | --- |
| Lv1 | 微醺破冰 | 曖昧的摸、臉紅的誇獎 |
| Lv2 | 曖昧 | 擁抱、坐腿、只說給一個人聽 |
| Lv3 | 親密 | 臉頰、脖子、手的吻，貼身慢舞和餵酒 |
| Lv4 | 火辣 | 唇吻、隔衣慢撫、衣服裡只按摩背和腰 |
| Lv5 | 極限 | 長吻、衣服裡按摩、腹上酒、獨處一分鐘 |
| Lv6 | 自訂一 | 主持人自己寫，名稱可改 |
| Lv7 | 自訂二 | 第二層自訂 |

## 真心話大冒險

可以單機傳手機，也可以開房。主持人選隨機抽人或依序輪流，以及 Lv1 到 Lv7。被抽中的人選真心話、大冒險，或讓系統幫選。題目不重複，抽完會重新洗牌。可以換一題、完成後換下一位，或不想做就略過或罰喝一杯。

每一層內建真心話和大冒險各至少 15 題。Lv6、Lv7 可以改名稱，真心話和大冒險分開編輯，存在這台手機，開房時同步給這一房。

第一次打開會先確認滿 18 歲。這是給彼此同意的成人局。不想做隨時可以略過或罰喝一杯。

## 部署到 Render

倉庫裡有 `render.yaml`，可以當 Blueprint 建立一個 Node 網站服務。它會：

- `npm install` 之後執行 `npm start`
- 聽 Render 提供的 `PORT`
- 用 `/health` 做健康檢查
- 維持 1 個實例

房間狀態放在記憶體裡，所以不要開多個實例，重新部署或重開機後房間會清空。帳號寫在磁碟上的 JSON。Render 的檔案系統在重新部署後會清空；若要帳號留下來，把 `DATA_DIR` 指到持久磁碟，並設定 `SESSION_SECRET`，登入狀態才不會在重開後失效。免費方案閒置約 15 分鐘會休眠，下一個人進來會冷啟動。

Render 的網站服務支援 WebSocket，房間的即時同步走 Socket.IO。

## 專案結構

- `server.js`：Express + Socket.IO、登入與房間事件
- `lib/auth.js`：註冊、登入、工作階段
- `lib/game.js`：國王遊戲的發牌、命令、揭曉、離開與重連
- `lib/deck.js`：國王遊戲七層懲罰與自訂牌組
- `lib/tod.js`：真心話大冒險的房間
- `lib/tod-deck.js`：真心話與大冒險題庫
- `public/`：手機優先的介面
- `test/`：登入、發牌隱私、真心話房間與多客戶端回合
