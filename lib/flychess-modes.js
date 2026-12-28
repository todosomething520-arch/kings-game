
// ===== 4 categories x 5 levels (雙人/三人/多人/特殊 × 單純/熱情/火辣/熱門/自訂) =====
export const FLY_CATEGORIES = [
  {
    "id": "couple",
    "name": "雙人",
    "icon": "💑",
    "min": 2,
    "max": 2,
    "defaults": [
      "玩家A",
      "玩家B"
    ],
    "hint": "兩個人的聯誼局",
    "legacy": [
      "love",
      "plus",
      "pro",
      "sub",
      "sm"
    ]
  },
  {
    "id": "trio",
    "name": "三人",
    "icon": "💞",
    "min": 3,
    "max": 3,
    "defaults": [
      "彥祖",
      "美女",
      "于晏"
    ],
    "hint": "三個人，附互動對象骰",
    "legacy": [
      "trio",
      "double"
    ]
  },
  {
    "id": "multi",
    "name": "多人",
    "icon": "🎉",
    "min": 2,
    "max": 10,
    "defaults": [
      "玩家1",
      "玩家2",
      "玩家3",
      "玩家4"
    ],
    "hint": "四個人輪流互動",
    "legacy": [
      "private"
    ]
  },
  {
    "id": "special",
    "name": "特殊",
    "icon": "🌙",
    "min": 2,
    "max": 10,
    "defaults": [
      "玩家1",
      "玩家2",
      "玩家3",
      "玩家4"
    ],
    "hint": "KTV、私密派對、角色互動",
    "legacy": [
      "ktv",
      "private",
      "sub",
      "sm"
    ]
  }
];
export const FLY_LEVELS = [
  {
    "id": "simple",
    "name": "單純",
    "icon": "😊",
    "hint": "輕鬆好玩的破冰小任務"
  },
  {
    "id": "warm",
    "name": "熱情",
    "icon": "💗",
    "hint": "曖昧、靠近的甜蜜互動"
  },
  {
    "id": "hot",
    "name": "火辣",
    "icon": "🔥",
    "hint": "更大膽，但對方說停就停"
  },
  {
    "id": "mix",
    "name": "熱門",
    "icon": "🎲",
    "hint": "動作＋對象＋部位＋時數四骰抽處罰，48格分三段升溫"
  },
  {
    "id": "custom",
    "name": "自訂",
    "icon": "✏️",
    "hint": "自己寫 48 格，可批次編輯"
  }
];
export const FLY_LEVEL_MODES = [
  {
    "id": "couple-simple",
    "name": "雙人・單純",
    "icon": "😊",
    "tag": "雙人",
    "category": "couple",
    "level": "simple",
    "min": 2,
    "max": 2,
    "defaults": [
      "玩家A",
      "玩家B"
    ],
    "hint": "輕鬆好玩的破冰小任務",
    "tasks": true,
    "banner": "雙人單純任務",
    "legacy": [
      "love",
      "plus",
      "pro",
      "sub",
      "sm"
    ],
    "lobby": true
  },
  {
    "id": "couple-warm",
    "name": "雙人・熱情",
    "icon": "💗",
    "tag": "雙人",
    "category": "couple",
    "level": "warm",
    "min": 2,
    "max": 2,
    "defaults": [
      "玩家A",
      "玩家B"
    ],
    "hint": "曖昧、靠近的甜蜜互動",
    "tasks": true,
    "banner": "雙人熱情任務",
    "legacy": [
      "love",
      "plus",
      "pro",
      "sub",
      "sm"
    ],
    "lobby": true
  },
  {
    "id": "couple-hot",
    "name": "雙人・火辣",
    "icon": "🔥",
    "tag": "雙人",
    "category": "couple",
    "level": "hot",
    "min": 2,
    "max": 2,
    "defaults": [
      "玩家A",
      "玩家B"
    ],
    "hint": "更大膽，但對方說停就停",
    "tasks": true,
    "banner": "雙人火辣任務",
    "legacy": [
      "love",
      "plus",
      "pro",
      "sub",
      "sm"
    ],
    "lobby": true
  },
  {
    "id": "couple-mix",
    "name": "雙人・熱門",
    "icon": "🎲",
    "tag": "雙人",
    "category": "couple",
    "level": "mix",
    "min": 2,
    "max": 2,
    "defaults": [
      "玩家A",
      "玩家B"
    ],
    "hint": "動作＋對象＋部位＋時數四骰抽處罰，48格分三段升溫",
    "tasks": true,
    "banner": "雙人熱門四骰",
    "legacy": [
      "love",
      "plus",
      "pro",
      "sub",
      "sm"
    ],
    "lobby": true,
    "hotDice": true
  },
  {
    "id": "couple-custom",
    "name": "雙人・自訂",
    "icon": "✏️",
    "tag": "雙人",
    "category": "couple",
    "level": "custom",
    "min": 2,
    "max": 2,
    "defaults": [
      "玩家A",
      "玩家B"
    ],
    "hint": "自己寫 48 格，可批次編輯",
    "tasks": true,
    "banner": "雙人自訂任務",
    "legacy": [
      "love",
      "plus",
      "pro",
      "sub",
      "sm"
    ],
    "lobby": true
  },
  {
    "id": "trio-simple",
    "name": "三人・單純",
    "icon": "😊",
    "tag": "三人",
    "category": "trio",
    "level": "simple",
    "min": 3,
    "max": 3,
    "defaults": [
      "彥祖",
      "美女",
      "于晏"
    ],
    "hint": "輕鬆好玩的破冰小任務",
    "tasks": true,
    "banner": "三人單純任務",
    "legacy": [
      "trio",
      "double"
    ],
    "lobby": true
  },
  {
    "id": "trio-warm",
    "name": "三人・熱情",
    "icon": "💗",
    "tag": "三人",
    "category": "trio",
    "level": "warm",
    "min": 3,
    "max": 3,
    "defaults": [
      "彥祖",
      "美女",
      "于晏"
    ],
    "hint": "曖昧、靠近的甜蜜互動",
    "tasks": true,
    "banner": "三人熱情任務",
    "legacy": [
      "trio",
      "double"
    ],
    "lobby": true
  },
  {
    "id": "trio-hot",
    "name": "三人・火辣",
    "icon": "🔥",
    "tag": "三人",
    "category": "trio",
    "level": "hot",
    "min": 3,
    "max": 3,
    "defaults": [
      "彥祖",
      "美女",
      "于晏"
    ],
    "hint": "更大膽，但對方說停就停",
    "tasks": true,
    "banner": "三人火辣任務",
    "legacy": [
      "trio",
      "double"
    ],
    "lobby": true
  },
  {
    "id": "trio-mix",
    "name": "三人・熱門",
    "icon": "🎲",
    "tag": "三人",
    "category": "trio",
    "level": "mix",
    "min": 3,
    "max": 3,
    "defaults": [
      "彥祖",
      "美女",
      "于晏"
    ],
    "hint": "動作＋對象＋部位＋時數四骰抽處罰，48格分三段升溫",
    "tasks": true,
    "banner": "三人熱門四骰",
    "legacy": [
      "trio",
      "double"
    ],
    "lobby": true,
    "hotDice": true
  },
  {
    "id": "trio-custom",
    "name": "三人・自訂",
    "icon": "✏️",
    "tag": "三人",
    "category": "trio",
    "level": "custom",
    "min": 3,
    "max": 3,
    "defaults": [
      "彥祖",
      "美女",
      "于晏"
    ],
    "hint": "自己寫 48 格，可批次編輯",
    "tasks": true,
    "banner": "三人自訂任務",
    "legacy": [
      "trio",
      "double"
    ],
    "lobby": true
  },
  {
    "id": "multi-simple",
    "name": "多人・單純",
    "icon": "😊",
    "tag": "多人",
    "category": "multi",
    "level": "simple",
    "min": 2,
    "max": 10,
    "defaults": [
      "玩家1",
      "玩家2",
      "玩家3",
      "玩家4"
    ],
    "hint": "輕鬆好玩的破冰小任務",
    "tasks": true,
    "banner": "多人單純任務",
    "legacy": [
      "private"
    ],
    "lobby": true
  },
  {
    "id": "multi-warm",
    "name": "多人・熱情",
    "icon": "💗",
    "tag": "多人",
    "category": "multi",
    "level": "warm",
    "min": 2,
    "max": 10,
    "defaults": [
      "玩家1",
      "玩家2",
      "玩家3",
      "玩家4"
    ],
    "hint": "曖昧、靠近的甜蜜互動",
    "tasks": true,
    "banner": "多人熱情任務",
    "legacy": [
      "private"
    ],
    "lobby": true
  },
  {
    "id": "multi-hot",
    "name": "多人・火辣",
    "icon": "🔥",
    "tag": "多人",
    "category": "multi",
    "level": "hot",
    "min": 2,
    "max": 10,
    "defaults": [
      "玩家1",
      "玩家2",
      "玩家3",
      "玩家4"
    ],
    "hint": "更大膽，但對方說停就停",
    "tasks": true,
    "banner": "多人火辣任務",
    "legacy": [
      "private"
    ],
    "lobby": true
  },
  {
    "id": "multi-mix",
    "name": "多人・熱門",
    "icon": "🎲",
    "tag": "多人",
    "category": "multi",
    "level": "mix",
    "min": 2,
    "max": 10,
    "defaults": [
      "玩家1",
      "玩家2",
      "玩家3",
      "玩家4"
    ],
    "hint": "動作＋對象＋部位＋時數四骰抽處罰，48格分三段升溫",
    "tasks": true,
    "banner": "多人熱門四骰",
    "legacy": [
      "private"
    ],
    "lobby": true,
    "hotDice": true
  },
  {
    "id": "multi-custom",
    "name": "多人・自訂",
    "icon": "✏️",
    "tag": "多人",
    "category": "multi",
    "level": "custom",
    "min": 2,
    "max": 10,
    "defaults": [
      "玩家1",
      "玩家2",
      "玩家3",
      "玩家4"
    ],
    "hint": "自己寫 48 格，可批次編輯",
    "tasks": true,
    "banner": "多人自訂任務",
    "legacy": [
      "private"
    ],
    "lobby": true
  },
  {
    "id": "special-simple",
    "name": "特殊・單純",
    "icon": "😊",
    "tag": "特殊",
    "category": "special",
    "level": "simple",
    "min": 2,
    "max": 10,
    "defaults": [
      "玩家1",
      "玩家2",
      "玩家3",
      "玩家4"
    ],
    "hint": "輕鬆好玩的破冰小任務",
    "tasks": true,
    "banner": "特殊單純任務",
    "legacy": [
      "ktv",
      "private",
      "sub",
      "sm"
    ],
    "lobby": true
  },
  {
    "id": "special-warm",
    "name": "特殊・熱情",
    "icon": "💗",
    "tag": "特殊",
    "category": "special",
    "level": "warm",
    "min": 2,
    "max": 10,
    "defaults": [
      "玩家1",
      "玩家2",
      "玩家3",
      "玩家4"
    ],
    "hint": "曖昧、靠近的甜蜜互動",
    "tasks": true,
    "banner": "特殊熱情任務",
    "legacy": [
      "ktv",
      "private",
      "sub",
      "sm"
    ],
    "lobby": true
  },
  {
    "id": "special-hot",
    "name": "特殊・火辣",
    "icon": "🔥",
    "tag": "特殊",
    "category": "special",
    "level": "hot",
    "min": 2,
    "max": 10,
    "defaults": [
      "玩家1",
      "玩家2",
      "玩家3",
      "玩家4"
    ],
    "hint": "更大膽，但對方說停就停",
    "tasks": true,
    "banner": "特殊火辣任務",
    "legacy": [
      "ktv",
      "private",
      "sub",
      "sm"
    ],
    "lobby": true
  },
  {
    "id": "special-mix",
    "name": "特殊・熱門",
    "icon": "🎲",
    "tag": "特殊",
    "category": "special",
    "level": "mix",
    "min": 2,
    "max": 10,
    "defaults": [
      "玩家1",
      "玩家2",
      "玩家3",
      "玩家4"
    ],
    "hint": "動作＋對象＋部位＋時數四骰抽處罰，48格分三段升溫",
    "tasks": true,
    "banner": "特殊熱門四骰",
    "legacy": [
      "ktv",
      "private",
      "sub",
      "sm"
    ],
    "lobby": true,
    "hotDice": true
  },
  {
    "id": "special-custom",
    "name": "特殊・自訂",
    "icon": "✏️",
    "tag": "特殊",
    "category": "special",
    "level": "custom",
    "min": 2,
    "max": 10,
    "defaults": [
      "玩家1",
      "玩家2",
      "玩家3",
      "玩家4"
    ],
    "hint": "自己寫 48 格，可批次編輯",
    "tasks": true,
    "banner": "特殊自訂任務",
    "legacy": [
      "ktv",
      "private",
      "sub",
      "sm"
    ],
    "lobby": true
  }
];
export const FLY_LEVEL_BOARDS = {"couple-simple":[{"r":0,"c":0,"text":"和大家擊掌，說一句「今晚玩得開心」。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":1,"text":"說出你最近最開心的一件小事。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":2,"text":"模仿一種動物的叫聲，大家猜。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":3,"text":"對右手邊的人說一句真心的稱讚。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":4,"text":"和對面的人猜拳，輸的人做鬼臉。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":5,"text":"用三種表情說「你好」。","label":"暫停","back":2,"forward":0,"reroll":false},{"r":0,"c":6,"text":"分享你最喜歡的一首歌名。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":7,"text":"和左邊的人一起比一個愛心手勢。","label":"","back":0,"forward":0,"reroll":false},{"r":1,"c":7,"text":"說一個你的小習慣，大家猜是不是真的。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":7,"text":"用播報腔介紹自己十秒。","label":"前進2格","back":0,"forward":2,"reroll":false},{"r":3,"c":7,"text":"對在場每個人揮手打招呼。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":7,"text":"說出你今天穿搭最喜歡的一個地方。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":7,"text":"和大家一起倒數三二一，喊「乾杯」。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":7,"text":"學一個可愛的姿勢，停三秒。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":7,"text":"說一件你一直想學的事。","label":"牽手1分","back":2,"forward":0,"reroll":false},{"r":8,"c":7,"text":"和右手邊的人一起擺一個搞怪合照姿勢。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":7,"text":"講一個冷笑話，沒人笑就再講一個。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":6,"text":"說出你最喜歡的一道菜。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":5,"text":"和對面的人同時說一個數字，一樣就擊掌。","label":"摸耳朵","back":3,"forward":0,"reroll":false},{"r":9,"c":4,"text":"用慢動作比一個勝利手勢。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":3,"text":"說一個你小時候的夢想。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":2,"text":"對左邊的人說「謝謝你今晚來」。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":1,"text":"唱一句你最熟的歌。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":0,"text":"和大家一起拍手八下。","label":"拍影片","back":2,"forward":0,"reroll":false},{"r":8,"c":0,"text":"說出你最想去旅行的地方。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":0,"text":"模仿一位朋友的招牌動作。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":0,"text":"說一個你覺得自己很棒的地方。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":0,"text":"和右手邊的人互相擊掌兩次。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":0,"text":"用三種語氣說「太棒了」。","label":"前進1格","back":0,"forward":1,"reroll":false},{"r":3,"c":0,"text":"說一件今天讓你微笑的小事。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":0,"text":"和大家一起喊出這個模式的名字。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":1,"text":"比一個你最喜歡的表情符號。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":2,"text":"說出你最喜歡的週末活動。","label":"對視","back":2,"forward":0,"reroll":false},{"r":2,"c":3,"text":"對對面的人比一個讚。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":4,"text":"說一個你最近學會的新東西。","label":"重搖一次","back":0,"forward":0,"reroll":true},{"r":2,"c":5,"text":"和左邊的人一起數到五，同時拍手。","label":"","back":0,"forward":0,"reroll":false},{"r":3,"c":5,"text":"說出你最喜歡的季節和原因。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":5,"text":"用誇張的方式說「我準備好了」。","label":"背後抱","back":3,"forward":0,"reroll":false},{"r":5,"c":5,"text":"分享一個你覺得很療癒的小東西。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":5,"text":"和大家一起比出今晚的代表動作。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":5,"text":"說一句你想送給大家的祝福。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":4,"text":"對右手邊的人說一個優點。","label":"擁抱","back":2,"forward":0,"reroll":false},{"r":7,"c":3,"text":"學貓咪伸懶腰，大家跟著做。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":2,"text":"說出你最喜歡的一部電影。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":2,"text":"和對面的人一起喊「再來一局」。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":2,"text":"說一件你想和大家一起完成的事。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":2,"text":"對大家說「謝謝陪我玩」。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":3,"text":"抵達終點！對大家說一句勝利宣言。","label":"","back":0,"forward":0,"reroll":false}],"couple-warm":[{"r":0,"c":0,"text":"和你選的人對看五秒，先笑的人說一句稱讚。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":1,"text":"牽起你選的人的手，停五秒。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":2,"text":"坐到你選的人旁邊，肩膀輕輕靠一下。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":3,"text":"在你選的人耳邊說一句只准對方聽見的話。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":4,"text":"對你選的人說一句今晚最想說的稱讚。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":5,"text":"和你選的人十指交扣，一起數到五。","label":"暫停","back":2,"forward":0,"reroll":false},{"r":0,"c":6,"text":"幫你選的人把頭髮撥到耳後。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":7,"text":"和你選的人額頭相貼，停三秒。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":1,"c":7,"text":"輕輕抱你選的人五秒。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":7,"text":"對你選的人眨眼，然後說「換你了」。","label":"前進2格","back":0,"forward":2,"reroll":false},{"r":3,"c":7,"text":"和你選的人碰杯，眼睛不要移開。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":7,"text":"在你選的人手心寫一個字，讓對方猜。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":7,"text":"對你選的人說「你今晚有點可愛」。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":7,"text":"和你選的人一起比一個只屬於你們的手勢。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":7,"text":"幫你選的人整理衣領，動作放慢。對方說停就停。","label":"牽手1分","back":2,"forward":0,"reroll":false},{"r":8,"c":7,"text":"讓你選的人靠在你肩上，停五秒。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":7,"text":"和你選的人面對面，一起深呼吸三次。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":6,"text":"親一下你選的人的手背。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":5,"text":"對你選的人說一件你第一次注意到對方的事。","label":"摸耳朵","back":3,"forward":0,"reroll":false},{"r":9,"c":4,"text":"和你選的人從背後輕輕抱一下。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":3,"text":"用氣音對你選的人說「再靠近一點」。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":2,"text":"和你選的人牽手轉一圈，再回到座位。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":1,"text":"對你選的人說一句溫柔的悄悄話。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":0,"text":"和你選的人一起哼四句兩人都會的歌。","label":"拍影片","back":2,"forward":0,"reroll":false},{"r":8,"c":0,"text":"把臉靠近你選的人，停兩秒再退開。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":0,"text":"和你選的人擊掌後再抱一下。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":0,"text":"對你選的人說「今晚很高興認識你」。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":0,"text":"和你選的人肩並肩，一起搖八拍。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":0,"text":"餵你選的人喝一小口，喝不喝由對方決定。","label":"前進1格","back":0,"forward":1,"reroll":false},{"r":3,"c":0,"text":"對你選的人說出你覺得對方最迷人的地方。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":0,"text":"和你選的人一起拍一張搞怪又親密的合照。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":1,"text":"輕輕捏一下你選的人的臉頰。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":2,"text":"和你選的人對看，一起數到八。","label":"對視","back":2,"forward":0,"reroll":false},{"r":2,"c":3,"text":"在你選的人耳邊輕聲叫一次對方的名字。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":4,"text":"和你選的人擁抱八秒。對方說停就停。","label":"重搖一次","back":0,"forward":0,"reroll":true},{"r":2,"c":5,"text":"對你選的人說一句你想約對方一起做的事。","label":"","back":0,"forward":0,"reroll":false},{"r":3,"c":5,"text":"和你選的人手牽手，一起對大家比勝利。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":5,"text":"親一下你選的人的額頭。對方說停就停。","label":"背後抱","back":3,"forward":0,"reroll":false},{"r":5,"c":5,"text":"對你選的人說「下一格換你選我」。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":5,"text":"和你選的人一起完成一個默契擊掌。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":5,"text":"讓你選的人閉上眼睛，你在旁邊說一句稱讚。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":4,"text":"和你選的人背對背，一起唱一句歌。","label":"擁抱","back":2,"forward":0,"reroll":false},{"r":7,"c":3,"text":"對你選的人說一句只有今晚才說的真心話。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":2,"text":"和你選的人一起慢慢靠近，再笑著退開。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":2,"text":"牽著你選的人的手，說一句謝謝。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":2,"text":"對你選的人說「今晚的氣氛很好」。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":2,"text":"和你選的人再抱一次，當作這一局的約定。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":3,"text":"抵達終點！和你選的人一起慶祝，抱一下。對方說停就停。","label":"","back":0,"forward":0,"reroll":false}],"couple-hot":[{"r":0,"c":0,"text":"和你選的人接吻三秒。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":1,"text":"親一下你選的人的臉頰，再靠近耳邊說一句話。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":2,"text":"坐上你選的人的腿，雙手環住脖子，十秒後下來。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":3,"text":"隔著衣服，從你選的人的肩膀慢慢撫到腰。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":4,"text":"和你選的人貼身慢舞二十秒，手停在後腰。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":5,"text":"親一下你選的人的脖子。對方說停就立刻停。","label":"暫停","back":2,"forward":0,"reroll":false},{"r":0,"c":6,"text":"把手伸進你選的人衣服裡，只按摩背和肩膀。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":7,"text":"和你選的人額頭相貼，再親一下嘴角。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":1,"c":7,"text":"跨坐貼身慢搖十秒，手不伸進衣服。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":7,"text":"隔著衣服環抱你選的人，手停在後腰二十秒。對方說停就停。","label":"前進2格","back":0,"forward":2,"reroll":false},{"r":3,"c":7,"text":"和你選的人接吻五秒。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":7,"text":"從你選的人耳後親到頸側，只做一次。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":7,"text":"隔著衣服，手停在你選的人大腿外側，不要往內。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":7,"text":"坐在你選的人腿上，隔著衣服環抱。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":7,"text":"和你選的人長吻，直到其中一人需要換氣。對方說停就停。","label":"牽手1分","back":2,"forward":0,"reroll":false},{"r":8,"c":7,"text":"把手放進你選的人衣服裡，只停在腰。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":7,"text":"蒙上你選的人的眼，隔著衣服慢撫背、腰或手臂，讓對方猜。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":6,"text":"親一下你選的人的鎖骨外側，不解開衣服。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":5,"text":"和你選的人進門邊抱一分鐘，可以親也可以只抱。對方說停就停。","label":"摸耳朵","back":3,"forward":0,"reroll":false},{"r":9,"c":4,"text":"隔著衣服按摩你選的人的後腰二十秒。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":3,"text":"讓你選的人選唇吻或頸吻，選完就做五秒。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":2,"text":"雙手伸進你選的人衣服，只沿脊椎按摩。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":1,"text":"和你選的人接吻，手只放在臉側或後頸。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":0,"text":"脫掉最外面一件外套，內衣必須留著。可以拒絕。","label":"拍影片","back":2,"forward":0,"reroll":false},{"r":8,"c":0,"text":"在你選的人耳邊說一句大膽的話，說完親一下臉頰。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":0,"text":"隔著衣服從你選的人的背撫到腰，再抱緊。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":0,"text":"和你選的人貼身慢舞三十秒。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":0,"text":"親一下你選的人的耳垂。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":0,"text":"坐上你選的人的腿，額頭相貼十秒。對方說停就停。","label":"前進1格","back":0,"forward":1,"reroll":false},{"r":3,"c":0,"text":"隔著衣服慢撫你選的人的手臂，再停在肩上。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":0,"text":"和你選的人接吻三秒，再抱緊五秒。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":1,"text":"讓你選的人靠著牆，你靠近到只剩一點距離，再問要不要親。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":2,"text":"把手伸進你選的人衣服裡按摩腰側。對方說停就停。","label":"對視","back":2,"forward":0,"reroll":false},{"r":2,"c":3,"text":"和你選的人一起慢舞，臉頰輕輕相貼。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":4,"text":"親一下你選的人的脖子，手只扶在後腰。對方說停就停。","label":"重搖一次","back":0,"forward":0,"reroll":true},{"r":2,"c":5,"text":"隔著衣服環抱你選的人，在耳邊把呼吸放慢。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":3,"c":5,"text":"和你選的人接吻五秒，對方側過臉就改親嘴角。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":5,"text":"坐在你選的人腿上，親一下對方的臉頰。對方說停就停。","label":"背後抱","back":3,"forward":0,"reroll":false},{"r":5,"c":5,"text":"隔著衣服，從你選的人的肩膀慢慢按摩到腰。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":5,"text":"和你選的人抱緊，親一下額頭。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":5,"text":"讓你選的人閉眼，你親一下對方的手心。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":4,"text":"和你選的人貼身慢舞，最後抱緊五秒。對方說停就停。","label":"擁抱","back":2,"forward":0,"reroll":false},{"r":7,"c":3,"text":"親一下你選的人的臉頰，再說一句只給對方聽的話。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":2,"text":"隔著衣服慢撫你選的人的背、腰和手臂。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":2,"text":"和你選的人長吻，手只放在後頸和腰外側。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":2,"text":"對你選的人說「最後一段，換你決定怎麼靠近」。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":2,"text":"和你選的人接吻，再一起抱緊。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":3,"text":"抵達終點！和你選的人用一個吻慶祝。對方說停就停。","label":"","back":0,"forward":0,"reroll":false}],"couple-mix":[{"r":0,"c":0,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":0,"c":1,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":0,"c":2,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":0,"c":3,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":0,"c":4,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":0,"c":5,"text":"後退 2 格","label":"後退2格","back":2,"forward":0,"reroll":false},{"r":0,"c":6,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":0,"c":7,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":1,"c":7,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":2,"c":7,"text":"前進 2 格","label":"前進2格","back":0,"forward":2,"reroll":false},{"r":3,"c":7,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":4,"c":7,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":5,"c":7,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":6,"c":7,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":7,"c":7,"text":"後退 2 格","label":"後退2格","back":2,"forward":0,"reroll":false},{"r":8,"c":7,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":9,"c":7,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":9,"c":6,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":9,"c":5,"text":"後退 3 格","label":"後退3格","back":3,"forward":0,"reroll":false},{"r":9,"c":4,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":9,"c":3,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":9,"c":2,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":9,"c":1,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":9,"c":0,"text":"後退 2 格","label":"後退2格","back":2,"forward":0,"reroll":false},{"r":8,"c":0,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":7,"c":0,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":6,"c":0,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":5,"c":0,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":4,"c":0,"text":"前進 1 格","label":"前進1格","back":0,"forward":1,"reroll":false},{"r":3,"c":0,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":2,"c":0,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":2,"c":1,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":2,"c":2,"text":"後退 2 格","label":"後退2格","back":2,"forward":0,"reroll":false},{"r":2,"c":3,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":2,"c":4,"text":"重搖一次骰子","label":"重搖一次","back":0,"forward":0,"reroll":true},{"r":2,"c":5,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":3,"c":5,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":4,"c":5,"text":"後退 3 格","label":"後退3格","back":3,"forward":0,"reroll":false},{"r":5,"c":5,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":6,"c":5,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":7,"c":5,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":7,"c":4,"text":"後退 2 格","label":"後退2格","back":2,"forward":0,"reroll":false},{"r":7,"c":3,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":7,"c":2,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":6,"c":2,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":5,"c":2,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":4,"c":2,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":4,"c":3,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false}],"couple-custom":[{"r":0,"c":0,"text":"自訂第 1 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":1,"text":"自訂第 2 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":2,"text":"自訂第 3 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":3,"text":"自訂第 4 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":4,"text":"自訂第 5 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":5,"text":"自訂第 6 格，點一下就能修改。","label":"暫停","back":2,"forward":0,"reroll":false},{"r":0,"c":6,"text":"自訂第 7 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":7,"text":"自訂第 8 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":1,"c":7,"text":"自訂第 9 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":7,"text":"自訂第 10 格，點一下就能修改。","label":"前進2格","back":0,"forward":2,"reroll":false},{"r":3,"c":7,"text":"自訂第 11 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":7,"text":"自訂第 12 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":7,"text":"自訂第 13 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":7,"text":"自訂第 14 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":7,"text":"自訂第 15 格，點一下就能修改。","label":"牽手1分","back":2,"forward":0,"reroll":false},{"r":8,"c":7,"text":"自訂第 16 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":7,"text":"自訂第 17 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":6,"text":"自訂第 18 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":5,"text":"自訂第 19 格，點一下就能修改。","label":"摸耳朵","back":3,"forward":0,"reroll":false},{"r":9,"c":4,"text":"自訂第 20 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":3,"text":"自訂第 21 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":2,"text":"自訂第 22 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":1,"text":"自訂第 23 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":0,"text":"自訂第 24 格，點一下就能修改。","label":"拍影片","back":2,"forward":0,"reroll":false},{"r":8,"c":0,"text":"自訂第 25 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":0,"text":"自訂第 26 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":0,"text":"自訂第 27 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":0,"text":"自訂第 28 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":0,"text":"自訂第 29 格，點一下就能修改。","label":"前進1格","back":0,"forward":1,"reroll":false},{"r":3,"c":0,"text":"自訂第 30 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":0,"text":"自訂第 31 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":1,"text":"自訂第 32 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":2,"text":"自訂第 33 格，點一下就能修改。","label":"對視","back":2,"forward":0,"reroll":false},{"r":2,"c":3,"text":"自訂第 34 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":4,"text":"自訂第 35 格，點一下就能修改。","label":"重搖一次","back":0,"forward":0,"reroll":true},{"r":2,"c":5,"text":"自訂第 36 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":3,"c":5,"text":"自訂第 37 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":5,"text":"自訂第 38 格，點一下就能修改。","label":"背後抱","back":3,"forward":0,"reroll":false},{"r":5,"c":5,"text":"自訂第 39 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":5,"text":"自訂第 40 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":5,"text":"自訂第 41 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":4,"text":"自訂第 42 格，點一下就能修改。","label":"擁抱","back":2,"forward":0,"reroll":false},{"r":7,"c":3,"text":"自訂第 43 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":2,"text":"自訂第 44 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":2,"text":"自訂第 45 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":2,"text":"自訂第 46 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":2,"text":"自訂第 47 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":3,"text":"自訂第 48 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false}],"trio-simple":[{"r":0,"c":0,"text":"和大家擊掌，說一句「今晚玩得開心」。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":1,"text":"說出你最近最開心的一件小事。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":2,"text":"模仿一種動物的叫聲，大家猜。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":3,"text":"對右手邊的人說一句真心的稱讚。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":4,"text":"和對面的人猜拳，輸的人做鬼臉。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":5,"text":"用三種表情說「你好」。","label":"暫停","back":2,"forward":0,"reroll":false},{"r":0,"c":6,"text":"分享你最喜歡的一首歌名。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":7,"text":"和左邊的人一起比一個愛心手勢。","label":"","back":0,"forward":0,"reroll":false},{"r":1,"c":7,"text":"說一個你的小習慣，大家猜是不是真的。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":7,"text":"用播報腔介紹自己十秒。","label":"前進2格","back":0,"forward":2,"reroll":false},{"r":3,"c":7,"text":"對在場每個人揮手打招呼。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":7,"text":"說出你今天穿搭最喜歡的一個地方。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":7,"text":"和大家一起倒數三二一，喊「乾杯」。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":7,"text":"學一個可愛的姿勢，停三秒。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":7,"text":"說一件你一直想學的事。","label":"牽手1分","back":2,"forward":0,"reroll":false},{"r":8,"c":7,"text":"和右手邊的人一起擺一個搞怪合照姿勢。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":7,"text":"講一個冷笑話，沒人笑就再講一個。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":6,"text":"說出你最喜歡的一道菜。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":5,"text":"和對面的人同時說一個數字，一樣就擊掌。","label":"摸耳朵","back":3,"forward":0,"reroll":false},{"r":9,"c":4,"text":"用慢動作比一個勝利手勢。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":3,"text":"說一個你小時候的夢想。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":2,"text":"對左邊的人說「謝謝你今晚來」。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":1,"text":"唱一句你最熟的歌。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":0,"text":"和大家一起拍手八下。","label":"拍影片","back":2,"forward":0,"reroll":false},{"r":8,"c":0,"text":"說出你最想去旅行的地方。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":0,"text":"模仿一位朋友的招牌動作。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":0,"text":"說一個你覺得自己很棒的地方。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":0,"text":"和右手邊的人互相擊掌兩次。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":0,"text":"用三種語氣說「太棒了」。","label":"前進1格","back":0,"forward":1,"reroll":false},{"r":3,"c":0,"text":"說一件今天讓你微笑的小事。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":0,"text":"和大家一起喊出這個模式的名字。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":1,"text":"比一個你最喜歡的表情符號。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":2,"text":"說出你最喜歡的週末活動。","label":"對視","back":2,"forward":0,"reroll":false},{"r":2,"c":3,"text":"對對面的人比一個讚。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":4,"text":"說一個你最近學會的新東西。","label":"重搖一次","back":0,"forward":0,"reroll":true},{"r":2,"c":5,"text":"和左邊的人一起數到五，同時拍手。","label":"","back":0,"forward":0,"reroll":false},{"r":3,"c":5,"text":"說出你最喜歡的季節和原因。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":5,"text":"用誇張的方式說「我準備好了」。","label":"背後抱","back":3,"forward":0,"reroll":false},{"r":5,"c":5,"text":"分享一個你覺得很療癒的小東西。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":5,"text":"和大家一起比出今晚的代表動作。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":5,"text":"說一句你想送給大家的祝福。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":4,"text":"對右手邊的人說一個優點。","label":"擁抱","back":2,"forward":0,"reroll":false},{"r":7,"c":3,"text":"學貓咪伸懶腰，大家跟著做。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":2,"text":"說出你最喜歡的一部電影。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":2,"text":"和對面的人一起喊「再來一局」。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":2,"text":"說一件你想和大家一起完成的事。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":2,"text":"對大家說「謝謝陪我玩」。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":3,"text":"抵達終點！對大家說一句勝利宣言。","label":"","back":0,"forward":0,"reroll":false}],"trio-warm":[{"r":0,"c":0,"text":"和你選的人對看五秒，先笑的人說一句稱讚。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":1,"text":"牽起你選的人的手，停五秒。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":2,"text":"坐到你選的人旁邊，肩膀輕輕靠一下。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":3,"text":"在你選的人耳邊說一句只准對方聽見的話。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":4,"text":"對你選的人說一句今晚最想說的稱讚。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":5,"text":"和你選的人十指交扣，一起數到五。","label":"暫停","back":2,"forward":0,"reroll":false},{"r":0,"c":6,"text":"幫你選的人把頭髮撥到耳後。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":7,"text":"和你選的人額頭相貼，停三秒。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":1,"c":7,"text":"輕輕抱你選的人五秒。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":7,"text":"對你選的人眨眼，然後說「換你了」。","label":"前進2格","back":0,"forward":2,"reroll":false},{"r":3,"c":7,"text":"和你選的人碰杯，眼睛不要移開。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":7,"text":"在你選的人手心寫一個字，讓對方猜。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":7,"text":"對你選的人說「你今晚有點可愛」。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":7,"text":"和你選的人一起比一個只屬於你們的手勢。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":7,"text":"幫你選的人整理衣領，動作放慢。對方說停就停。","label":"牽手1分","back":2,"forward":0,"reroll":false},{"r":8,"c":7,"text":"讓你選的人靠在你肩上，停五秒。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":7,"text":"和你選的人面對面，一起深呼吸三次。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":6,"text":"親一下你選的人的手背。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":5,"text":"對你選的人說一件你第一次注意到對方的事。","label":"摸耳朵","back":3,"forward":0,"reroll":false},{"r":9,"c":4,"text":"和你選的人從背後輕輕抱一下。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":3,"text":"用氣音對你選的人說「再靠近一點」。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":2,"text":"和你選的人牽手轉一圈，再回到座位。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":1,"text":"對你選的人說一句溫柔的悄悄話。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":0,"text":"和你選的人一起哼四句兩人都會的歌。","label":"拍影片","back":2,"forward":0,"reroll":false},{"r":8,"c":0,"text":"把臉靠近你選的人，停兩秒再退開。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":0,"text":"和你選的人擊掌後再抱一下。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":0,"text":"對你選的人說「今晚很高興認識你」。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":0,"text":"和你選的人肩並肩，一起搖八拍。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":0,"text":"餵你選的人喝一小口，喝不喝由對方決定。","label":"前進1格","back":0,"forward":1,"reroll":false},{"r":3,"c":0,"text":"對你選的人說出你覺得對方最迷人的地方。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":0,"text":"和你選的人一起拍一張搞怪又親密的合照。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":1,"text":"輕輕捏一下你選的人的臉頰。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":2,"text":"和你選的人對看，一起數到八。","label":"對視","back":2,"forward":0,"reroll":false},{"r":2,"c":3,"text":"在你選的人耳邊輕聲叫一次對方的名字。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":4,"text":"和你選的人擁抱八秒。對方說停就停。","label":"重搖一次","back":0,"forward":0,"reroll":true},{"r":2,"c":5,"text":"對你選的人說一句你想約對方一起做的事。","label":"","back":0,"forward":0,"reroll":false},{"r":3,"c":5,"text":"和你選的人手牽手，一起對大家比勝利。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":5,"text":"親一下你選的人的額頭。對方說停就停。","label":"背後抱","back":3,"forward":0,"reroll":false},{"r":5,"c":5,"text":"對你選的人說「下一格換你選我」。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":5,"text":"和你選的人一起完成一個默契擊掌。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":5,"text":"讓你選的人閉上眼睛，你在旁邊說一句稱讚。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":4,"text":"和你選的人背對背，一起唱一句歌。","label":"擁抱","back":2,"forward":0,"reroll":false},{"r":7,"c":3,"text":"對你選的人說一句只有今晚才說的真心話。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":2,"text":"和你選的人一起慢慢靠近，再笑著退開。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":2,"text":"牽著你選的人的手，說一句謝謝。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":2,"text":"對你選的人說「今晚的氣氛很好」。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":2,"text":"和你選的人再抱一次，當作這一局的約定。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":3,"text":"抵達終點！和你選的人一起慶祝，抱一下。對方說停就停。","label":"","back":0,"forward":0,"reroll":false}],"trio-hot":[{"r":0,"c":0,"text":"和你選的人接吻三秒。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":1,"text":"親一下你選的人的臉頰，再靠近耳邊說一句話。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":2,"text":"坐上你選的人的腿，雙手環住脖子，十秒後下來。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":3,"text":"隔著衣服，從你選的人的肩膀慢慢撫到腰。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":4,"text":"和你選的人貼身慢舞二十秒，手停在後腰。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":5,"text":"親一下你選的人的脖子。對方說停就立刻停。","label":"暫停","back":2,"forward":0,"reroll":false},{"r":0,"c":6,"text":"把手伸進你選的人衣服裡，只按摩背和肩膀。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":7,"text":"和你選的人額頭相貼，再親一下嘴角。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":1,"c":7,"text":"跨坐貼身慢搖十秒，手不伸進衣服。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":7,"text":"隔著衣服環抱你選的人，手停在後腰二十秒。對方說停就停。","label":"前進2格","back":0,"forward":2,"reroll":false},{"r":3,"c":7,"text":"和你選的人接吻五秒。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":7,"text":"從你選的人耳後親到頸側，只做一次。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":7,"text":"隔著衣服，手停在你選的人大腿外側，不要往內。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":7,"text":"坐在你選的人腿上，隔著衣服環抱。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":7,"text":"和你選的人長吻，直到其中一人需要換氣。對方說停就停。","label":"牽手1分","back":2,"forward":0,"reroll":false},{"r":8,"c":7,"text":"把手放進你選的人衣服裡，只停在腰。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":7,"text":"蒙上你選的人的眼，隔著衣服慢撫背、腰或手臂，讓對方猜。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":6,"text":"親一下你選的人的鎖骨外側，不解開衣服。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":5,"text":"和你選的人進門邊抱一分鐘，可以親也可以只抱。對方說停就停。","label":"摸耳朵","back":3,"forward":0,"reroll":false},{"r":9,"c":4,"text":"隔著衣服按摩你選的人的後腰二十秒。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":3,"text":"讓你選的人選唇吻或頸吻，選完就做五秒。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":2,"text":"雙手伸進你選的人衣服，只沿脊椎按摩。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":1,"text":"和你選的人接吻，手只放在臉側或後頸。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":0,"text":"脫掉最外面一件外套，內衣必須留著。可以拒絕。","label":"拍影片","back":2,"forward":0,"reroll":false},{"r":8,"c":0,"text":"在你選的人耳邊說一句大膽的話，說完親一下臉頰。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":0,"text":"隔著衣服從你選的人的背撫到腰，再抱緊。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":0,"text":"和你選的人貼身慢舞三十秒。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":0,"text":"親一下你選的人的耳垂。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":0,"text":"坐上你選的人的腿，額頭相貼十秒。對方說停就停。","label":"前進1格","back":0,"forward":1,"reroll":false},{"r":3,"c":0,"text":"隔著衣服慢撫你選的人的手臂，再停在肩上。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":0,"text":"和你選的人接吻三秒，再抱緊五秒。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":1,"text":"讓你選的人靠著牆，你靠近到只剩一點距離，再問要不要親。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":2,"text":"把手伸進你選的人衣服裡按摩腰側。對方說停就停。","label":"對視","back":2,"forward":0,"reroll":false},{"r":2,"c":3,"text":"和你選的人一起慢舞，臉頰輕輕相貼。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":4,"text":"親一下你選的人的脖子，手只扶在後腰。對方說停就停。","label":"重搖一次","back":0,"forward":0,"reroll":true},{"r":2,"c":5,"text":"隔著衣服環抱你選的人，在耳邊把呼吸放慢。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":3,"c":5,"text":"和你選的人接吻五秒，對方側過臉就改親嘴角。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":5,"text":"坐在你選的人腿上，親一下對方的臉頰。對方說停就停。","label":"背後抱","back":3,"forward":0,"reroll":false},{"r":5,"c":5,"text":"隔著衣服，從你選的人的肩膀慢慢按摩到腰。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":5,"text":"和你選的人抱緊，親一下額頭。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":5,"text":"讓你選的人閉眼，你親一下對方的手心。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":4,"text":"和你選的人貼身慢舞，最後抱緊五秒。對方說停就停。","label":"擁抱","back":2,"forward":0,"reroll":false},{"r":7,"c":3,"text":"親一下你選的人的臉頰，再說一句只給對方聽的話。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":2,"text":"隔著衣服慢撫你選的人的背、腰和手臂。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":2,"text":"和你選的人長吻，手只放在後頸和腰外側。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":2,"text":"對你選的人說「最後一段，換你決定怎麼靠近」。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":2,"text":"和你選的人接吻，再一起抱緊。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":3,"text":"抵達終點！和你選的人用一個吻慶祝。對方說停就停。","label":"","back":0,"forward":0,"reroll":false}],"trio-mix":[{"r":0,"c":0,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":0,"c":1,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":0,"c":2,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":0,"c":3,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":0,"c":4,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":0,"c":5,"text":"後退 2 格","label":"後退2格","back":2,"forward":0,"reroll":false},{"r":0,"c":6,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":0,"c":7,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":1,"c":7,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":2,"c":7,"text":"前進 2 格","label":"前進2格","back":0,"forward":2,"reroll":false},{"r":3,"c":7,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":4,"c":7,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":5,"c":7,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":6,"c":7,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":7,"c":7,"text":"後退 2 格","label":"後退2格","back":2,"forward":0,"reroll":false},{"r":8,"c":7,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":9,"c":7,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":9,"c":6,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":9,"c":5,"text":"後退 3 格","label":"後退3格","back":3,"forward":0,"reroll":false},{"r":9,"c":4,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":9,"c":3,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":9,"c":2,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":9,"c":1,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":9,"c":0,"text":"後退 2 格","label":"後退2格","back":2,"forward":0,"reroll":false},{"r":8,"c":0,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":7,"c":0,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":6,"c":0,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":5,"c":0,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":4,"c":0,"text":"前進 1 格","label":"前進1格","back":0,"forward":1,"reroll":false},{"r":3,"c":0,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":2,"c":0,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":2,"c":1,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":2,"c":2,"text":"後退 2 格","label":"後退2格","back":2,"forward":0,"reroll":false},{"r":2,"c":3,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":2,"c":4,"text":"重搖一次骰子","label":"重搖一次","back":0,"forward":0,"reroll":true},{"r":2,"c":5,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":3,"c":5,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":4,"c":5,"text":"後退 3 格","label":"後退3格","back":3,"forward":0,"reroll":false},{"r":5,"c":5,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":6,"c":5,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":7,"c":5,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":7,"c":4,"text":"後退 2 格","label":"後退2格","back":2,"forward":0,"reroll":false},{"r":7,"c":3,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":7,"c":2,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":6,"c":2,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":5,"c":2,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":4,"c":2,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":4,"c":3,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false}],"trio-custom":[{"r":0,"c":0,"text":"自訂第 1 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":1,"text":"自訂第 2 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":2,"text":"自訂第 3 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":3,"text":"自訂第 4 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":4,"text":"自訂第 5 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":5,"text":"自訂第 6 格，點一下就能修改。","label":"暫停","back":2,"forward":0,"reroll":false},{"r":0,"c":6,"text":"自訂第 7 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":7,"text":"自訂第 8 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":1,"c":7,"text":"自訂第 9 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":7,"text":"自訂第 10 格，點一下就能修改。","label":"前進2格","back":0,"forward":2,"reroll":false},{"r":3,"c":7,"text":"自訂第 11 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":7,"text":"自訂第 12 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":7,"text":"自訂第 13 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":7,"text":"自訂第 14 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":7,"text":"自訂第 15 格，點一下就能修改。","label":"牽手1分","back":2,"forward":0,"reroll":false},{"r":8,"c":7,"text":"自訂第 16 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":7,"text":"自訂第 17 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":6,"text":"自訂第 18 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":5,"text":"自訂第 19 格，點一下就能修改。","label":"摸耳朵","back":3,"forward":0,"reroll":false},{"r":9,"c":4,"text":"自訂第 20 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":3,"text":"自訂第 21 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":2,"text":"自訂第 22 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":1,"text":"自訂第 23 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":0,"text":"自訂第 24 格，點一下就能修改。","label":"拍影片","back":2,"forward":0,"reroll":false},{"r":8,"c":0,"text":"自訂第 25 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":0,"text":"自訂第 26 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":0,"text":"自訂第 27 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":0,"text":"自訂第 28 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":0,"text":"自訂第 29 格，點一下就能修改。","label":"前進1格","back":0,"forward":1,"reroll":false},{"r":3,"c":0,"text":"自訂第 30 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":0,"text":"自訂第 31 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":1,"text":"自訂第 32 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":2,"text":"自訂第 33 格，點一下就能修改。","label":"對視","back":2,"forward":0,"reroll":false},{"r":2,"c":3,"text":"自訂第 34 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":4,"text":"自訂第 35 格，點一下就能修改。","label":"重搖一次","back":0,"forward":0,"reroll":true},{"r":2,"c":5,"text":"自訂第 36 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":3,"c":5,"text":"自訂第 37 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":5,"text":"自訂第 38 格，點一下就能修改。","label":"背後抱","back":3,"forward":0,"reroll":false},{"r":5,"c":5,"text":"自訂第 39 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":5,"text":"自訂第 40 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":5,"text":"自訂第 41 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":4,"text":"自訂第 42 格，點一下就能修改。","label":"擁抱","back":2,"forward":0,"reroll":false},{"r":7,"c":3,"text":"自訂第 43 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":2,"text":"自訂第 44 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":2,"text":"自訂第 45 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":2,"text":"自訂第 46 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":2,"text":"自訂第 47 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":3,"text":"自訂第 48 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false}],"multi-simple":[{"r":0,"c":0,"text":"和大家擊掌，說一句「今晚玩得開心」。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":1,"text":"說出你最近最開心的一件小事。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":2,"text":"模仿一種動物的叫聲，大家猜。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":3,"text":"對右手邊的人說一句真心的稱讚。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":4,"text":"和對面的人猜拳，輸的人做鬼臉。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":5,"text":"用三種表情說「你好」。","label":"暫停","back":2,"forward":0,"reroll":false},{"r":0,"c":6,"text":"分享你最喜歡的一首歌名。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":7,"text":"和左邊的人一起比一個愛心手勢。","label":"","back":0,"forward":0,"reroll":false},{"r":1,"c":7,"text":"說一個你的小習慣，大家猜是不是真的。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":7,"text":"用播報腔介紹自己十秒。","label":"前進2格","back":0,"forward":2,"reroll":false},{"r":3,"c":7,"text":"對在場每個人揮手打招呼。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":7,"text":"說出你今天穿搭最喜歡的一個地方。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":7,"text":"和大家一起倒數三二一，喊「乾杯」。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":7,"text":"學一個可愛的姿勢，停三秒。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":7,"text":"說一件你一直想學的事。","label":"牽手1分","back":2,"forward":0,"reroll":false},{"r":8,"c":7,"text":"和右手邊的人一起擺一個搞怪合照姿勢。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":7,"text":"講一個冷笑話，沒人笑就再講一個。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":6,"text":"說出你最喜歡的一道菜。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":5,"text":"和對面的人同時說一個數字，一樣就擊掌。","label":"摸耳朵","back":3,"forward":0,"reroll":false},{"r":9,"c":4,"text":"用慢動作比一個勝利手勢。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":3,"text":"說一個你小時候的夢想。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":2,"text":"對左邊的人說「謝謝你今晚來」。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":1,"text":"唱一句你最熟的歌。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":0,"text":"和大家一起拍手八下。","label":"拍影片","back":2,"forward":0,"reroll":false},{"r":8,"c":0,"text":"說出你最想去旅行的地方。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":0,"text":"模仿一位朋友的招牌動作。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":0,"text":"說一個你覺得自己很棒的地方。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":0,"text":"和右手邊的人互相擊掌兩次。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":0,"text":"用三種語氣說「太棒了」。","label":"前進1格","back":0,"forward":1,"reroll":false},{"r":3,"c":0,"text":"說一件今天讓你微笑的小事。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":0,"text":"和大家一起喊出這個模式的名字。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":1,"text":"比一個你最喜歡的表情符號。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":2,"text":"說出你最喜歡的週末活動。","label":"對視","back":2,"forward":0,"reroll":false},{"r":2,"c":3,"text":"對對面的人比一個讚。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":4,"text":"說一個你最近學會的新東西。","label":"重搖一次","back":0,"forward":0,"reroll":true},{"r":2,"c":5,"text":"和左邊的人一起數到五，同時拍手。","label":"","back":0,"forward":0,"reroll":false},{"r":3,"c":5,"text":"說出你最喜歡的季節和原因。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":5,"text":"用誇張的方式說「我準備好了」。","label":"背後抱","back":3,"forward":0,"reroll":false},{"r":5,"c":5,"text":"分享一個你覺得很療癒的小東西。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":5,"text":"和大家一起比出今晚的代表動作。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":5,"text":"說一句你想送給大家的祝福。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":4,"text":"對右手邊的人說一個優點。","label":"擁抱","back":2,"forward":0,"reroll":false},{"r":7,"c":3,"text":"學貓咪伸懶腰，大家跟著做。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":2,"text":"說出你最喜歡的一部電影。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":2,"text":"和對面的人一起喊「再來一局」。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":2,"text":"說一件你想和大家一起完成的事。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":2,"text":"對大家說「謝謝陪我玩」。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":3,"text":"抵達終點！對大家說一句勝利宣言。","label":"","back":0,"forward":0,"reroll":false}],"multi-warm":[{"r":0,"c":0,"text":"和你選的人對看五秒，先笑的人說一句稱讚。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":1,"text":"牽起你選的人的手，停五秒。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":2,"text":"坐到你選的人旁邊，肩膀輕輕靠一下。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":3,"text":"在你選的人耳邊說一句只准對方聽見的話。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":4,"text":"對你選的人說一句今晚最想說的稱讚。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":5,"text":"和你選的人十指交扣，一起數到五。","label":"暫停","back":2,"forward":0,"reroll":false},{"r":0,"c":6,"text":"幫你選的人把頭髮撥到耳後。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":7,"text":"和你選的人額頭相貼，停三秒。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":1,"c":7,"text":"輕輕抱你選的人五秒。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":7,"text":"對你選的人眨眼，然後說「換你了」。","label":"前進2格","back":0,"forward":2,"reroll":false},{"r":3,"c":7,"text":"和你選的人碰杯，眼睛不要移開。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":7,"text":"在你選的人手心寫一個字，讓對方猜。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":7,"text":"對你選的人說「你今晚有點可愛」。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":7,"text":"和你選的人一起比一個只屬於你們的手勢。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":7,"text":"幫你選的人整理衣領，動作放慢。對方說停就停。","label":"牽手1分","back":2,"forward":0,"reroll":false},{"r":8,"c":7,"text":"讓你選的人靠在你肩上，停五秒。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":7,"text":"和你選的人面對面，一起深呼吸三次。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":6,"text":"親一下你選的人的手背。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":5,"text":"對你選的人說一件你第一次注意到對方的事。","label":"摸耳朵","back":3,"forward":0,"reroll":false},{"r":9,"c":4,"text":"和你選的人從背後輕輕抱一下。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":3,"text":"用氣音對你選的人說「再靠近一點」。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":2,"text":"和你選的人牽手轉一圈，再回到座位。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":1,"text":"對你選的人說一句溫柔的悄悄話。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":0,"text":"和你選的人一起哼四句兩人都會的歌。","label":"拍影片","back":2,"forward":0,"reroll":false},{"r":8,"c":0,"text":"把臉靠近你選的人，停兩秒再退開。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":0,"text":"和你選的人擊掌後再抱一下。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":0,"text":"對你選的人說「今晚很高興認識你」。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":0,"text":"和你選的人肩並肩，一起搖八拍。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":0,"text":"餵你選的人喝一小口，喝不喝由對方決定。","label":"前進1格","back":0,"forward":1,"reroll":false},{"r":3,"c":0,"text":"對你選的人說出你覺得對方最迷人的地方。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":0,"text":"和你選的人一起拍一張搞怪又親密的合照。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":1,"text":"輕輕捏一下你選的人的臉頰。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":2,"text":"和你選的人對看，一起數到八。","label":"對視","back":2,"forward":0,"reroll":false},{"r":2,"c":3,"text":"在你選的人耳邊輕聲叫一次對方的名字。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":4,"text":"和你選的人擁抱八秒。對方說停就停。","label":"重搖一次","back":0,"forward":0,"reroll":true},{"r":2,"c":5,"text":"對你選的人說一句你想約對方一起做的事。","label":"","back":0,"forward":0,"reroll":false},{"r":3,"c":5,"text":"和你選的人手牽手，一起對大家比勝利。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":5,"text":"親一下你選的人的額頭。對方說停就停。","label":"背後抱","back":3,"forward":0,"reroll":false},{"r":5,"c":5,"text":"對你選的人說「下一格換你選我」。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":5,"text":"和你選的人一起完成一個默契擊掌。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":5,"text":"讓你選的人閉上眼睛，你在旁邊說一句稱讚。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":4,"text":"和你選的人背對背，一起唱一句歌。","label":"擁抱","back":2,"forward":0,"reroll":false},{"r":7,"c":3,"text":"對你選的人說一句只有今晚才說的真心話。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":2,"text":"和你選的人一起慢慢靠近，再笑著退開。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":2,"text":"牽著你選的人的手，說一句謝謝。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":2,"text":"對你選的人說「今晚的氣氛很好」。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":2,"text":"和你選的人再抱一次，當作這一局的約定。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":3,"text":"抵達終點！和你選的人一起慶祝，抱一下。對方說停就停。","label":"","back":0,"forward":0,"reroll":false}],"multi-hot":[{"r":0,"c":0,"text":"和你選的人接吻三秒。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":1,"text":"親一下你選的人的臉頰，再靠近耳邊說一句話。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":2,"text":"坐上你選的人的腿，雙手環住脖子，十秒後下來。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":3,"text":"隔著衣服，從你選的人的肩膀慢慢撫到腰。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":4,"text":"和你選的人貼身慢舞二十秒，手停在後腰。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":5,"text":"親一下你選的人的脖子。對方說停就立刻停。","label":"暫停","back":2,"forward":0,"reroll":false},{"r":0,"c":6,"text":"把手伸進你選的人衣服裡，只按摩背和肩膀。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":7,"text":"和你選的人額頭相貼，再親一下嘴角。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":1,"c":7,"text":"跨坐貼身慢搖十秒，手不伸進衣服。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":7,"text":"隔著衣服環抱你選的人，手停在後腰二十秒。對方說停就停。","label":"前進2格","back":0,"forward":2,"reroll":false},{"r":3,"c":7,"text":"和你選的人接吻五秒。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":7,"text":"從你選的人耳後親到頸側，只做一次。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":7,"text":"隔著衣服，手停在你選的人大腿外側，不要往內。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":7,"text":"坐在你選的人腿上，隔著衣服環抱。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":7,"text":"和你選的人長吻，直到其中一人需要換氣。對方說停就停。","label":"牽手1分","back":2,"forward":0,"reroll":false},{"r":8,"c":7,"text":"把手放進你選的人衣服裡，只停在腰。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":7,"text":"蒙上你選的人的眼，隔著衣服慢撫背、腰或手臂，讓對方猜。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":6,"text":"親一下你選的人的鎖骨外側，不解開衣服。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":5,"text":"和你選的人進門邊抱一分鐘，可以親也可以只抱。對方說停就停。","label":"摸耳朵","back":3,"forward":0,"reroll":false},{"r":9,"c":4,"text":"隔著衣服按摩你選的人的後腰二十秒。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":3,"text":"讓你選的人選唇吻或頸吻，選完就做五秒。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":2,"text":"雙手伸進你選的人衣服，只沿脊椎按摩。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":1,"text":"和你選的人接吻，手只放在臉側或後頸。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":0,"text":"脫掉最外面一件外套，內衣必須留著。可以拒絕。","label":"拍影片","back":2,"forward":0,"reroll":false},{"r":8,"c":0,"text":"在你選的人耳邊說一句大膽的話，說完親一下臉頰。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":0,"text":"隔著衣服從你選的人的背撫到腰，再抱緊。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":0,"text":"和你選的人貼身慢舞三十秒。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":0,"text":"親一下你選的人的耳垂。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":0,"text":"坐上你選的人的腿，額頭相貼十秒。對方說停就停。","label":"前進1格","back":0,"forward":1,"reroll":false},{"r":3,"c":0,"text":"隔著衣服慢撫你選的人的手臂，再停在肩上。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":0,"text":"和你選的人接吻三秒，再抱緊五秒。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":1,"text":"讓你選的人靠著牆，你靠近到只剩一點距離，再問要不要親。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":2,"text":"把手伸進你選的人衣服裡按摩腰側。對方說停就停。","label":"對視","back":2,"forward":0,"reroll":false},{"r":2,"c":3,"text":"和你選的人一起慢舞，臉頰輕輕相貼。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":4,"text":"親一下你選的人的脖子，手只扶在後腰。對方說停就停。","label":"重搖一次","back":0,"forward":0,"reroll":true},{"r":2,"c":5,"text":"隔著衣服環抱你選的人，在耳邊把呼吸放慢。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":3,"c":5,"text":"和你選的人接吻五秒，對方側過臉就改親嘴角。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":5,"text":"坐在你選的人腿上，親一下對方的臉頰。對方說停就停。","label":"背後抱","back":3,"forward":0,"reroll":false},{"r":5,"c":5,"text":"隔著衣服，從你選的人的肩膀慢慢按摩到腰。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":5,"text":"和你選的人抱緊，親一下額頭。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":5,"text":"讓你選的人閉眼，你親一下對方的手心。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":4,"text":"和你選的人貼身慢舞，最後抱緊五秒。對方說停就停。","label":"擁抱","back":2,"forward":0,"reroll":false},{"r":7,"c":3,"text":"親一下你選的人的臉頰，再說一句只給對方聽的話。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":2,"text":"隔著衣服慢撫你選的人的背、腰和手臂。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":2,"text":"和你選的人長吻，手只放在後頸和腰外側。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":2,"text":"對你選的人說「最後一段，換你決定怎麼靠近」。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":2,"text":"和你選的人接吻，再一起抱緊。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":3,"text":"抵達終點！和你選的人用一個吻慶祝。對方說停就停。","label":"","back":0,"forward":0,"reroll":false}],"multi-mix":[{"r":0,"c":0,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":0,"c":1,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":0,"c":2,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":0,"c":3,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":0,"c":4,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":0,"c":5,"text":"後退 2 格","label":"後退2格","back":2,"forward":0,"reroll":false},{"r":0,"c":6,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":0,"c":7,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":1,"c":7,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":2,"c":7,"text":"前進 2 格","label":"前進2格","back":0,"forward":2,"reroll":false},{"r":3,"c":7,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":4,"c":7,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":5,"c":7,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":6,"c":7,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":7,"c":7,"text":"後退 2 格","label":"後退2格","back":2,"forward":0,"reroll":false},{"r":8,"c":7,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":9,"c":7,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":9,"c":6,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":9,"c":5,"text":"後退 3 格","label":"後退3格","back":3,"forward":0,"reroll":false},{"r":9,"c":4,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":9,"c":3,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":9,"c":2,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":9,"c":1,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":9,"c":0,"text":"後退 2 格","label":"後退2格","back":2,"forward":0,"reroll":false},{"r":8,"c":0,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":7,"c":0,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":6,"c":0,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":5,"c":0,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":4,"c":0,"text":"前進 1 格","label":"前進1格","back":0,"forward":1,"reroll":false},{"r":3,"c":0,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":2,"c":0,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":2,"c":1,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":2,"c":2,"text":"後退 2 格","label":"後退2格","back":2,"forward":0,"reroll":false},{"r":2,"c":3,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":2,"c":4,"text":"重搖一次骰子","label":"重搖一次","back":0,"forward":0,"reroll":true},{"r":2,"c":5,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":3,"c":5,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":4,"c":5,"text":"後退 3 格","label":"後退3格","back":3,"forward":0,"reroll":false},{"r":5,"c":5,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":6,"c":5,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":7,"c":5,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":7,"c":4,"text":"後退 2 格","label":"後退2格","back":2,"forward":0,"reroll":false},{"r":7,"c":3,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":7,"c":2,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":6,"c":2,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":5,"c":2,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":4,"c":2,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":4,"c":3,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false}],"multi-custom":[{"r":0,"c":0,"text":"自訂第 1 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":1,"text":"自訂第 2 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":2,"text":"自訂第 3 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":3,"text":"自訂第 4 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":4,"text":"自訂第 5 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":5,"text":"自訂第 6 格，點一下就能修改。","label":"暫停","back":2,"forward":0,"reroll":false},{"r":0,"c":6,"text":"自訂第 7 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":7,"text":"自訂第 8 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":1,"c":7,"text":"自訂第 9 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":7,"text":"自訂第 10 格，點一下就能修改。","label":"前進2格","back":0,"forward":2,"reroll":false},{"r":3,"c":7,"text":"自訂第 11 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":7,"text":"自訂第 12 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":7,"text":"自訂第 13 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":7,"text":"自訂第 14 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":7,"text":"自訂第 15 格，點一下就能修改。","label":"牽手1分","back":2,"forward":0,"reroll":false},{"r":8,"c":7,"text":"自訂第 16 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":7,"text":"自訂第 17 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":6,"text":"自訂第 18 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":5,"text":"自訂第 19 格，點一下就能修改。","label":"摸耳朵","back":3,"forward":0,"reroll":false},{"r":9,"c":4,"text":"自訂第 20 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":3,"text":"自訂第 21 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":2,"text":"自訂第 22 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":1,"text":"自訂第 23 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":0,"text":"自訂第 24 格，點一下就能修改。","label":"拍影片","back":2,"forward":0,"reroll":false},{"r":8,"c":0,"text":"自訂第 25 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":0,"text":"自訂第 26 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":0,"text":"自訂第 27 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":0,"text":"自訂第 28 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":0,"text":"自訂第 29 格，點一下就能修改。","label":"前進1格","back":0,"forward":1,"reroll":false},{"r":3,"c":0,"text":"自訂第 30 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":0,"text":"自訂第 31 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":1,"text":"自訂第 32 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":2,"text":"自訂第 33 格，點一下就能修改。","label":"對視","back":2,"forward":0,"reroll":false},{"r":2,"c":3,"text":"自訂第 34 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":4,"text":"自訂第 35 格，點一下就能修改。","label":"重搖一次","back":0,"forward":0,"reroll":true},{"r":2,"c":5,"text":"自訂第 36 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":3,"c":5,"text":"自訂第 37 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":5,"text":"自訂第 38 格，點一下就能修改。","label":"背後抱","back":3,"forward":0,"reroll":false},{"r":5,"c":5,"text":"自訂第 39 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":5,"text":"自訂第 40 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":5,"text":"自訂第 41 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":4,"text":"自訂第 42 格，點一下就能修改。","label":"擁抱","back":2,"forward":0,"reroll":false},{"r":7,"c":3,"text":"自訂第 43 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":2,"text":"自訂第 44 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":2,"text":"自訂第 45 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":2,"text":"自訂第 46 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":2,"text":"自訂第 47 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":3,"text":"自訂第 48 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false}],"special-simple":[{"r":0,"c":0,"text":"和大家擊掌，說一句「今晚玩得開心」。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":1,"text":"說出你最近最開心的一件小事。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":2,"text":"模仿一種動物的叫聲，大家猜。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":3,"text":"對右手邊的人說一句真心的稱讚。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":4,"text":"和對面的人猜拳，輸的人做鬼臉。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":5,"text":"用三種表情說「你好」。","label":"暫停","back":2,"forward":0,"reroll":false},{"r":0,"c":6,"text":"分享你最喜歡的一首歌名。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":7,"text":"和左邊的人一起比一個愛心手勢。","label":"","back":0,"forward":0,"reroll":false},{"r":1,"c":7,"text":"說一個你的小習慣，大家猜是不是真的。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":7,"text":"用播報腔介紹自己十秒。","label":"前進2格","back":0,"forward":2,"reroll":false},{"r":3,"c":7,"text":"對在場每個人揮手打招呼。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":7,"text":"說出你今天穿搭最喜歡的一個地方。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":7,"text":"和大家一起倒數三二一，喊「乾杯」。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":7,"text":"學一個可愛的姿勢，停三秒。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":7,"text":"說一件你一直想學的事。","label":"牽手1分","back":2,"forward":0,"reroll":false},{"r":8,"c":7,"text":"和右手邊的人一起擺一個搞怪合照姿勢。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":7,"text":"講一個冷笑話，沒人笑就再講一個。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":6,"text":"說出你最喜歡的一道菜。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":5,"text":"和對面的人同時說一個數字，一樣就擊掌。","label":"摸耳朵","back":3,"forward":0,"reroll":false},{"r":9,"c":4,"text":"用慢動作比一個勝利手勢。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":3,"text":"說一個你小時候的夢想。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":2,"text":"對左邊的人說「謝謝你今晚來」。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":1,"text":"唱一句你最熟的歌。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":0,"text":"和大家一起拍手八下。","label":"拍影片","back":2,"forward":0,"reroll":false},{"r":8,"c":0,"text":"說出你最想去旅行的地方。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":0,"text":"模仿一位朋友的招牌動作。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":0,"text":"說一個你覺得自己很棒的地方。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":0,"text":"和右手邊的人互相擊掌兩次。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":0,"text":"用三種語氣說「太棒了」。","label":"前進1格","back":0,"forward":1,"reroll":false},{"r":3,"c":0,"text":"說一件今天讓你微笑的小事。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":0,"text":"和大家一起喊出這個模式的名字。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":1,"text":"比一個你最喜歡的表情符號。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":2,"text":"說出你最喜歡的週末活動。","label":"對視","back":2,"forward":0,"reroll":false},{"r":2,"c":3,"text":"對對面的人比一個讚。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":4,"text":"說一個你最近學會的新東西。","label":"重搖一次","back":0,"forward":0,"reroll":true},{"r":2,"c":5,"text":"和左邊的人一起數到五，同時拍手。","label":"","back":0,"forward":0,"reroll":false},{"r":3,"c":5,"text":"說出你最喜歡的季節和原因。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":5,"text":"用誇張的方式說「我準備好了」。","label":"背後抱","back":3,"forward":0,"reroll":false},{"r":5,"c":5,"text":"分享一個你覺得很療癒的小東西。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":5,"text":"和大家一起比出今晚的代表動作。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":5,"text":"說一句你想送給大家的祝福。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":4,"text":"對右手邊的人說一個優點。","label":"擁抱","back":2,"forward":0,"reroll":false},{"r":7,"c":3,"text":"學貓咪伸懶腰，大家跟著做。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":2,"text":"說出你最喜歡的一部電影。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":2,"text":"和對面的人一起喊「再來一局」。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":2,"text":"說一件你想和大家一起完成的事。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":2,"text":"對大家說「謝謝陪我玩」。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":3,"text":"抵達終點！對大家說一句勝利宣言。","label":"","back":0,"forward":0,"reroll":false}],"special-warm":[{"r":0,"c":0,"text":"和你選的人對看五秒，先笑的人說一句稱讚。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":1,"text":"牽起你選的人的手，停五秒。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":2,"text":"坐到你選的人旁邊，肩膀輕輕靠一下。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":3,"text":"在你選的人耳邊說一句只准對方聽見的話。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":4,"text":"對你選的人說一句今晚最想說的稱讚。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":5,"text":"和你選的人十指交扣，一起數到五。","label":"暫停","back":2,"forward":0,"reroll":false},{"r":0,"c":6,"text":"幫你選的人把頭髮撥到耳後。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":7,"text":"和你選的人額頭相貼，停三秒。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":1,"c":7,"text":"輕輕抱你選的人五秒。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":7,"text":"對你選的人眨眼，然後說「換你了」。","label":"前進2格","back":0,"forward":2,"reroll":false},{"r":3,"c":7,"text":"和你選的人碰杯，眼睛不要移開。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":7,"text":"在你選的人手心寫一個字，讓對方猜。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":7,"text":"對你選的人說「你今晚有點可愛」。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":7,"text":"和你選的人一起比一個只屬於你們的手勢。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":7,"text":"幫你選的人整理衣領，動作放慢。對方說停就停。","label":"牽手1分","back":2,"forward":0,"reroll":false},{"r":8,"c":7,"text":"讓你選的人靠在你肩上，停五秒。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":7,"text":"和你選的人面對面，一起深呼吸三次。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":6,"text":"親一下你選的人的手背。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":5,"text":"對你選的人說一件你第一次注意到對方的事。","label":"摸耳朵","back":3,"forward":0,"reroll":false},{"r":9,"c":4,"text":"和你選的人從背後輕輕抱一下。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":3,"text":"用氣音對你選的人說「再靠近一點」。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":2,"text":"和你選的人牽手轉一圈，再回到座位。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":1,"text":"對你選的人說一句溫柔的悄悄話。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":0,"text":"和你選的人一起哼四句兩人都會的歌。","label":"拍影片","back":2,"forward":0,"reroll":false},{"r":8,"c":0,"text":"把臉靠近你選的人，停兩秒再退開。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":0,"text":"和你選的人擊掌後再抱一下。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":0,"text":"對你選的人說「今晚很高興認識你」。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":0,"text":"和你選的人肩並肩，一起搖八拍。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":0,"text":"餵你選的人喝一小口，喝不喝由對方決定。","label":"前進1格","back":0,"forward":1,"reroll":false},{"r":3,"c":0,"text":"對你選的人說出你覺得對方最迷人的地方。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":0,"text":"和你選的人一起拍一張搞怪又親密的合照。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":1,"text":"輕輕捏一下你選的人的臉頰。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":2,"text":"和你選的人對看，一起數到八。","label":"對視","back":2,"forward":0,"reroll":false},{"r":2,"c":3,"text":"在你選的人耳邊輕聲叫一次對方的名字。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":4,"text":"和你選的人擁抱八秒。對方說停就停。","label":"重搖一次","back":0,"forward":0,"reroll":true},{"r":2,"c":5,"text":"對你選的人說一句你想約對方一起做的事。","label":"","back":0,"forward":0,"reroll":false},{"r":3,"c":5,"text":"和你選的人手牽手，一起對大家比勝利。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":5,"text":"親一下你選的人的額頭。對方說停就停。","label":"背後抱","back":3,"forward":0,"reroll":false},{"r":5,"c":5,"text":"對你選的人說「下一格換你選我」。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":5,"text":"和你選的人一起完成一個默契擊掌。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":5,"text":"讓你選的人閉上眼睛，你在旁邊說一句稱讚。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":4,"text":"和你選的人背對背，一起唱一句歌。","label":"擁抱","back":2,"forward":0,"reroll":false},{"r":7,"c":3,"text":"對你選的人說一句只有今晚才說的真心話。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":2,"text":"和你選的人一起慢慢靠近，再笑著退開。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":2,"text":"牽著你選的人的手，說一句謝謝。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":2,"text":"對你選的人說「今晚的氣氛很好」。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":2,"text":"和你選的人再抱一次，當作這一局的約定。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":3,"text":"抵達終點！和你選的人一起慶祝，抱一下。對方說停就停。","label":"","back":0,"forward":0,"reroll":false}],"special-hot":[{"r":0,"c":0,"text":"和你選的人接吻三秒。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":1,"text":"親一下你選的人的臉頰，再靠近耳邊說一句話。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":2,"text":"坐上你選的人的腿，雙手環住脖子，十秒後下來。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":3,"text":"隔著衣服，從你選的人的肩膀慢慢撫到腰。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":4,"text":"和你選的人貼身慢舞二十秒，手停在後腰。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":5,"text":"親一下你選的人的脖子。對方說停就立刻停。","label":"暫停","back":2,"forward":0,"reroll":false},{"r":0,"c":6,"text":"把手伸進你選的人衣服裡，只按摩背和肩膀。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":7,"text":"和你選的人額頭相貼，再親一下嘴角。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":1,"c":7,"text":"跨坐貼身慢搖十秒，手不伸進衣服。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":7,"text":"隔著衣服環抱你選的人，手停在後腰二十秒。對方說停就停。","label":"前進2格","back":0,"forward":2,"reroll":false},{"r":3,"c":7,"text":"和你選的人接吻五秒。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":7,"text":"從你選的人耳後親到頸側，只做一次。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":7,"text":"隔著衣服，手停在你選的人大腿外側，不要往內。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":7,"text":"坐在你選的人腿上，隔著衣服環抱。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":7,"text":"和你選的人長吻，直到其中一人需要換氣。對方說停就停。","label":"牽手1分","back":2,"forward":0,"reroll":false},{"r":8,"c":7,"text":"把手放進你選的人衣服裡，只停在腰。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":7,"text":"蒙上你選的人的眼，隔著衣服慢撫背、腰或手臂，讓對方猜。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":6,"text":"親一下你選的人的鎖骨外側，不解開衣服。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":5,"text":"和你選的人進門邊抱一分鐘，可以親也可以只抱。對方說停就停。","label":"摸耳朵","back":3,"forward":0,"reroll":false},{"r":9,"c":4,"text":"隔著衣服按摩你選的人的後腰二十秒。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":3,"text":"讓你選的人選唇吻或頸吻，選完就做五秒。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":2,"text":"雙手伸進你選的人衣服，只沿脊椎按摩。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":1,"text":"和你選的人接吻，手只放在臉側或後頸。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":0,"text":"脫掉最外面一件外套，內衣必須留著。可以拒絕。","label":"拍影片","back":2,"forward":0,"reroll":false},{"r":8,"c":0,"text":"在你選的人耳邊說一句大膽的話，說完親一下臉頰。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":0,"text":"隔著衣服從你選的人的背撫到腰，再抱緊。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":0,"text":"和你選的人貼身慢舞三十秒。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":0,"text":"親一下你選的人的耳垂。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":0,"text":"坐上你選的人的腿，額頭相貼十秒。對方說停就停。","label":"前進1格","back":0,"forward":1,"reroll":false},{"r":3,"c":0,"text":"隔著衣服慢撫你選的人的手臂，再停在肩上。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":0,"text":"和你選的人接吻三秒，再抱緊五秒。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":1,"text":"讓你選的人靠著牆，你靠近到只剩一點距離，再問要不要親。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":2,"text":"把手伸進你選的人衣服裡按摩腰側。對方說停就停。","label":"對視","back":2,"forward":0,"reroll":false},{"r":2,"c":3,"text":"和你選的人一起慢舞，臉頰輕輕相貼。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":4,"text":"親一下你選的人的脖子，手只扶在後腰。對方說停就停。","label":"重搖一次","back":0,"forward":0,"reroll":true},{"r":2,"c":5,"text":"隔著衣服環抱你選的人，在耳邊把呼吸放慢。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":3,"c":5,"text":"和你選的人接吻五秒，對方側過臉就改親嘴角。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":5,"text":"坐在你選的人腿上，親一下對方的臉頰。對方說停就停。","label":"背後抱","back":3,"forward":0,"reroll":false},{"r":5,"c":5,"text":"隔著衣服，從你選的人的肩膀慢慢按摩到腰。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":5,"text":"和你選的人抱緊，親一下額頭。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":5,"text":"讓你選的人閉眼，你親一下對方的手心。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":4,"text":"和你選的人貼身慢舞，最後抱緊五秒。對方說停就停。","label":"擁抱","back":2,"forward":0,"reroll":false},{"r":7,"c":3,"text":"親一下你選的人的臉頰，再說一句只給對方聽的話。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":2,"text":"隔著衣服慢撫你選的人的背、腰和手臂。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":2,"text":"和你選的人長吻，手只放在後頸和腰外側。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":2,"text":"對你選的人說「最後一段，換你決定怎麼靠近」。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":2,"text":"和你選的人接吻，再一起抱緊。對方說停就停。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":3,"text":"抵達終點！和你選的人用一個吻慶祝。對方說停就停。","label":"","back":0,"forward":0,"reroll":false}],"special-mix":[{"r":0,"c":0,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":0,"c":1,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":0,"c":2,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":0,"c":3,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":0,"c":4,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":0,"c":5,"text":"後退 2 格","label":"後退2格","back":2,"forward":0,"reroll":false},{"r":0,"c":6,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":0,"c":7,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":1,"c":7,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":2,"c":7,"text":"前進 2 格","label":"前進2格","back":0,"forward":2,"reroll":false},{"r":3,"c":7,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":4,"c":7,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":5,"c":7,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":6,"c":7,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":7,"c":7,"text":"後退 2 格","label":"後退2格","back":2,"forward":0,"reroll":false},{"r":8,"c":7,"text":"第 1 段（微醺暖身）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"一段抽獎","back":0,"forward":0,"reroll":false},{"r":9,"c":7,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":9,"c":6,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":9,"c":5,"text":"後退 3 格","label":"後退3格","back":3,"forward":0,"reroll":false},{"r":9,"c":4,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":9,"c":3,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":9,"c":2,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":9,"c":1,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":9,"c":0,"text":"後退 2 格","label":"後退2格","back":2,"forward":0,"reroll":false},{"r":8,"c":0,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":7,"c":0,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":6,"c":0,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":5,"c":0,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":4,"c":0,"text":"前進 1 格","label":"前進1格","back":0,"forward":1,"reroll":false},{"r":3,"c":0,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":2,"c":0,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":2,"c":1,"text":"第 2 段（熱情升溫）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"二段抽獎","back":0,"forward":0,"reroll":false},{"r":2,"c":2,"text":"後退 2 格","label":"後退2格","back":2,"forward":0,"reroll":false},{"r":2,"c":3,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":2,"c":4,"text":"重搖一次骰子","label":"重搖一次","back":0,"forward":0,"reroll":true},{"r":2,"c":5,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":3,"c":5,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":4,"c":5,"text":"後退 3 格","label":"後退3格","back":3,"forward":0,"reroll":false},{"r":5,"c":5,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":6,"c":5,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":7,"c":5,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":7,"c":4,"text":"後退 2 格","label":"後退2格","back":2,"forward":0,"reroll":false},{"r":7,"c":3,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":7,"c":2,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":6,"c":2,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":5,"c":2,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":4,"c":2,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false},{"r":4,"c":3,"text":"第 3 段（火辣高潮）：擲動作＋對象＋部位＋時數四骰抽處罰","label":"三段抽獎","back":0,"forward":0,"reroll":false}],"special-custom":[{"r":0,"c":0,"text":"自訂第 1 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":1,"text":"自訂第 2 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":2,"text":"自訂第 3 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":3,"text":"自訂第 4 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":4,"text":"自訂第 5 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":5,"text":"自訂第 6 格，點一下就能修改。","label":"暫停","back":2,"forward":0,"reroll":false},{"r":0,"c":6,"text":"自訂第 7 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":0,"c":7,"text":"自訂第 8 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":1,"c":7,"text":"自訂第 9 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":7,"text":"自訂第 10 格，點一下就能修改。","label":"前進2格","back":0,"forward":2,"reroll":false},{"r":3,"c":7,"text":"自訂第 11 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":7,"text":"自訂第 12 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":7,"text":"自訂第 13 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":7,"text":"自訂第 14 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":7,"text":"自訂第 15 格，點一下就能修改。","label":"牽手1分","back":2,"forward":0,"reroll":false},{"r":8,"c":7,"text":"自訂第 16 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":7,"text":"自訂第 17 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":6,"text":"自訂第 18 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":5,"text":"自訂第 19 格，點一下就能修改。","label":"摸耳朵","back":3,"forward":0,"reroll":false},{"r":9,"c":4,"text":"自訂第 20 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":3,"text":"自訂第 21 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":2,"text":"自訂第 22 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":1,"text":"自訂第 23 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":9,"c":0,"text":"自訂第 24 格，點一下就能修改。","label":"拍影片","back":2,"forward":0,"reroll":false},{"r":8,"c":0,"text":"自訂第 25 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":0,"text":"自訂第 26 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":0,"text":"自訂第 27 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":0,"text":"自訂第 28 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":0,"text":"自訂第 29 格，點一下就能修改。","label":"前進1格","back":0,"forward":1,"reroll":false},{"r":3,"c":0,"text":"自訂第 30 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":0,"text":"自訂第 31 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":1,"text":"自訂第 32 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":2,"text":"自訂第 33 格，點一下就能修改。","label":"對視","back":2,"forward":0,"reroll":false},{"r":2,"c":3,"text":"自訂第 34 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":2,"c":4,"text":"自訂第 35 格，點一下就能修改。","label":"重搖一次","back":0,"forward":0,"reroll":true},{"r":2,"c":5,"text":"自訂第 36 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":3,"c":5,"text":"自訂第 37 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":5,"text":"自訂第 38 格，點一下就能修改。","label":"背後抱","back":3,"forward":0,"reroll":false},{"r":5,"c":5,"text":"自訂第 39 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":5,"text":"自訂第 40 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":5,"text":"自訂第 41 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":4,"text":"自訂第 42 格，點一下就能修改。","label":"擁抱","back":2,"forward":0,"reroll":false},{"r":7,"c":3,"text":"自訂第 43 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":7,"c":2,"text":"自訂第 44 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":6,"c":2,"text":"自訂第 45 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":5,"c":2,"text":"自訂第 46 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":2,"text":"自訂第 47 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false},{"r":4,"c":3,"text":"自訂第 48 格，點一下就能修改。","label":"","back":0,"forward":0,"reroll":false}]};
