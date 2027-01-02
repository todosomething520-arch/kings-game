export const ORIGIN = "https://partygame.ob-taiwan.com";

export const SEO_PAGES = [
  {
    path: "/", id: "", name: "OB-PARTY GAME",
    title: "OB-PARTY GAME｜線上免費派對遊戲：國王遊戲、真心話大冒險、飛行棋、光頭骰子",
    description: "OB-PARTY GAME 是線上免費派對遊戲，用手機開網頁就能玩國王遊戲、真心話大冒險、飛行棋和光頭骰子。同一支手機輪流玩，或開房間和朋友一起玩。僅限 18 歲以上。",
    intro: "不用下載 App，用手機開啟網頁就能和朋友玩派對遊戲。可以輪流使用同一支手機，也可以線上開房間。",
    steps: ["選擇想玩的遊戲。", "加入玩家，或開房間邀請朋友。", "依照遊戲畫面輪流開始，不想配合時隨時可以跳過。"],
  },
  {
    path: "/kings", id: "kings", name: "國王遊戲",
    title: "國王遊戲｜線上免費派對遊戲・手機開局｜OB-PARTY GAME",
    description: "線上免費玩國王遊戲，手機開網頁就能和朋友一起玩這款經典派對遊戲。每人秘密抽牌，由國王指定號碼接受挑戰，支援單機輪流與線上開房。僅限 18 歲以上。",
    intro: "每人秘密抽一張牌，抽到王冠的人是國王，其他玩家拿到號碼。國王指定一個號碼接受挑戰，在揭曉之前，沒有人知道會是誰。",
    steps: ["準備 3 到 12 位玩家，可以共用一支手機或線上開房。", "每個人秘密抽牌，抽到王冠的玩家成為國王。", "國王選擇一個號碼並下達挑戰，最後揭曉被點到的玩家。"],
  },
  {
    path: "/truth", id: "truth", name: "真心話大冒險",
    title: "真心話大冒險｜線上免費抽題・聚會派對遊戲｜OB-PARTY GAME",
    description: "線上免費用手機玩真心話大冒險，系統隨機抽人或依序輪流，玩家可選真心話或大冒險。適合聚會、聚餐與派對遊戲，支援單機輪流與線上開房。僅限 18 歲以上。",
    intro: "系統隨機抽人或依序輪流點名。輪到的玩家可以選擇回答問題的真心話，或接受挑戰的大冒險，也可以交給系統決定。",
    steps: ["輸入參加遊戲的玩家名稱。", "選擇隨機抽人或依序輪流，再開始遊戲。", "輪到的人選真心話或大冒險；不想回答或執行時可以跳過。"],
  },
  {
    path: "/flychess", id: "flychess", name: "飛行棋",
    title: "飛行棋｜線上免費派對遊戲・擲骰前進｜OB-PARTY GAME",
    description: "線上免費玩飛行棋派對遊戲，用手機擲骰子，沿著 50 格棋盤前進並完成格子上的挑戰。可選擇不同主題，支援同一支手機輪流玩與線上開房。僅限 18 歲以上。",
    intro: "玩家輪流擲骰子，在 50 格棋盤上前進。停在任務格時就完成該格挑戰，也可以前進、後退或重骰，先抵達終點的人獲勝。",
    steps: ["選擇棋盤主題並加入玩家。", "輪流擲骰子，依照點數在棋盤上移動。", "完成落點格子的挑戰，或沿前進、後退格移動，搶先抵達終點。"],
  },
  {
    path: "/balddice", id: "balddice", name: "光頭骰子",
    title: "光頭骰子｜線上免費搖骰派對遊戲・盲公骰｜OB-PARTY GAME",
    description: "線上免費玩光頭骰子（盲公骰），6 顆骰子每顆只有一面有點數，其餘五面是光頭。手機開網頁就能和朋友玩這款派對遊戲，支援彩池積分與自由搖骰。僅限 18 歲以上。",
    intro: "六顆骰子中，每一顆只有一面有點數，其餘五面是光頭、算零點。玩家輪流搖骰子比點數，也可以玩彩池積分或自由搖骰碗。純派對遊戲，不涉及金錢。",
    steps: ["選擇玩法：處罰卡、彩池積分或自由搖骰碗。", "輪流點擊骰碗或按鈕來搖骰子。", "依照所選玩法計算點數，不想接受挑戰時可以跳過。"],
  },
];

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const jsonForHtml = (v) => JSON.stringify(v).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

export function normalizePath(pathname) {
  const p = String(pathname || "/").toLowerCase().replace(/\/+$/, "") || "/";
  return p === "/index.html" ? "/" : p;
}

export function publicPages(hidden = []) {
  return SEO_PAGES.filter((p) => !p.id || !hidden.includes("game:" + p.id));
}

export function pageFor(pathname) {
  const p = normalizePath(pathname);
  return SEO_PAGES.find((x) => x.path === p) || null;
}

function isPrivateQuery(query = {}) {
  return Boolean(query && (query.room !== undefined || query.code !== undefined));
}

export function landingHtml(page, hidden = [], anonymousIntro = false) {
  const pages = publicPages(hidden);
  const games = pages.filter((p) => p.id);
  if (!page.id) {
    return '<section class="screen seo-landing" data-testid="seo-landing">'
      + '<p class="eyebrow">OB Taiwan · 線上免費派對遊戲</p><h1>OB-PARTY GAME 線上派對遊戲</h1>'
      + '<p class="lede">' + esc(page.intro) + '</p><div class="seo-games">'
      + games.map((g) => '<article class="seo-game"><h2><a href="' + g.path + '">' + esc(g.name) + '</a></h2><p>' + esc(g.intro) + '</p></article>').join("")
      + '</div><p class="fine">僅限 18 歲以上、彼此同意的成人遊玩。任何人都可以跳過不願意參與的內容。</p></section>';
  }
  return '<section class="screen seo-landing" data-testid="seo-landing">'
    + '<p class="eyebrow"><a href="/">OB-PARTY GAME</a> · 線上免費派對遊戲</p>'
    + '<h1>' + esc(page.name) + '｜線上免費派對遊戲</h1>'
    + '<p class="lede">' + esc(page.intro) + '</p>'
    + (anonymousIntro ? '<p><a class="btn btn-primary" data-testid="seo-login" href="/login?next=' + encodeURIComponent(page.path) + '">登入並開始玩' + esc(page.name) + '</a></p>' : '')
    + '<h2>玩法</h2><ol>' + page.steps.map((s) => '<li>' + esc(s) + '</li>').join("") + '</ol>'
    + '<p class="fine">僅限 18 歲以上、彼此同意的成人遊玩。任何人都可以跳過。</p>'
    + '<div class="rv-entry"><button type="button" class="rv-entry-btn" data-review-open="' + esc(page.id) + '" data-testid="review-open">分享心得</button><a class="rv-entry-btn" href="/reviews?game=' + encodeURIComponent(page.id) + '" data-testid="reviews-link">玩家心得</a></div>'
    + '<nav class="seo-links" aria-label="其他派對遊戲">' + games.filter((g) => g.id !== page.id).map((g) => '<a href="' + g.path + '">' + esc(g.name) + '</a>').join(" · ") + '</nav></section>';
}

export function structuredData(page) {
  const url = ORIGIN + page.path;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": ORIGIN + "/#organization",
        name: "OB-PARTY GAME",
        alternateName: ["OB Taiwan", "OB臺灣"],
        url: ORIGIN + "/",
        logo: {
          "@type": "ImageObject",
          "@id": ORIGIN + "/#logo",
          url: ORIGIN + "/icon-512.png?v=3",
          contentUrl: ORIGIN + "/icon-512.png?v=3",
          width: 512,
          height: 512,
          caption: "OB-PARTY GAME",
        },
        image: ORIGIN + "/og-image.png?v=1",
      },
      {
        "@type": "WebSite",
        "@id": ORIGIN + "/#website",
        name: "OB-PARTY GAME",
        alternateName: ["OB Taiwan 派對遊戲", "OB-PARTY GAME 派對遊戲"],
        url: ORIGIN + "/",
        inLanguage: "zh-Hant-TW",
        publisher: { "@id": ORIGIN + "/#organization" },
      },
      {
        "@type": "WebPage",
        "@id": url + "#webpage",
        url,
        name: page.title,
        description: page.description,
        inLanguage: "zh-Hant-TW",
        isPartOf: { "@id": ORIGIN + "/#website" },
      },
    ],
  };
}

// Accepts a plain token, a copied meta tag, the HTML verification filename, or its contents.
export function verificationTokens(value) {
  const out = [];
  for (let raw of String(value || "").split(/[\n,]+/)) {
    raw = raw.trim();
    if (!raw) continue;
    const meta = /content\s*=\s*["']([^"']+)["']/i.exec(raw);
    if (meta) raw = meta[1].trim();
    raw = raw.replace(/^google-site-verification\s*[:=]\s*/i, "").trim();
    const file = /^\/?google([A-Za-z0-9_-]+)\.html$/.exec(raw);
    if (file) raw = file[1];
    if (/^[A-Za-z0-9_-]{1,200}$/.test(raw) && !out.includes(raw)) out.push(raw);
  }
  return out;
}

export function applySeo(html, req, { hidden = [], verification = "" } = {}) {
  const path = normalizePath(req.path);
  const found = pageFor(path);
  const indexable = Boolean(found && !isPrivateQuery(req.query) && !(found.id && hidden.includes("game:" + found.id)));
  const tags = [];
  tags.push('<meta name="robots" content="' + (indexable ? "index, follow, max-image-preview:large" : "noindex, follow") + '" />');
  for (const token of verificationTokens(verification)) {
    tags.push('<meta name="google-site-verification" content="' + esc(token) + '" />');
  }
  if (found) {
    html = html.replace(/<title>[\s\S]*?<\/title>/, () => "<title>" + esc(found.title) + "</title>");
    tags.push('<link rel="canonical" href="' + esc(ORIGIN + found.path) + '" />');
  }
  if (indexable) {
    tags.push('<script type="application/ld+json">' + jsonForHtml(structuredData(found)) + '<\/script>');
  }
  const data = {};
  for (const p of publicPages(hidden)) {
    data[p.path] = { id: p.id, name: p.name, title: p.title, description: p.description, url: ORIGIN + p.path, intro: landingHtml(p, hidden, Boolean(p.id)) };
  }
  tags.push('<script type="application/json" id="seo-data">' + jsonForHtml(data) + '<\/script>');
  html = html.replace("</head>", () => tags.map((t) => "    " + t).join("\n") + "\n</head>");
  if (indexable) {
    html = html.replace(/<main id="view">[\s\S]*?<\/main>/, () => '<main id="view">\n        ' + landingHtml(found, hidden, Boolean(found.id)) + "\n      </main>");
  }
  return { html, indexable };
}

export function robotsTxt() {
  return [
    "User-agent: *",
    "Allow: /",
    "Disallow: /admin",
    "Disallow: /api/",
    "Disallow: /auth/",
    "Disallow: /login",
    "Disallow: /rooms/",
    "Disallow: /account",
    "Disallow: /migrate-import",
    "Disallow: /migrate-export",
    "Disallow: /socket.io/",
    "Disallow: /*?room=",
    "Disallow: /*&room=",
    "",
    "Sitemap: " + ORIGIN + "/sitemap.xml",
    "",
  ].join("\n");
}

export function sitemapXml(hidden, lastmod) {
  const urls = publicPages(hidden).map((p) =>
    "  <url><loc>" + esc(ORIGIN + p.path) + "</loc><lastmod>" + esc(lastmod) + "</lastmod></url>"
  );
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + urls.join("\n") + "\n</urlset>\n";
}

export const ICON_LINKS = [
  '<link rel="icon" href="/favicon.ico?v=4" sizes="16x16 32x32 48x48" />',
  '<link rel="icon" type="image/png" sizes="48x48" href="/favicon-48.png?v=4" />',
  '<link rel="icon" type="image/png" sizes="96x96" href="/favicon-96.png?v=4" />',
  '<link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png?v=3" />',
  '<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png?v=3" />',
].join("\n    ");
