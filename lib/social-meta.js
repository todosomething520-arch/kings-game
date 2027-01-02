import { pageFor } from "./seo.js";

const ORIGIN = "https://partygame.ob-taiwan.com";
export const SOCIAL_IMAGE = ORIGIN + "/og-image.png?v=1";
export const SOCIAL_DESCRIPTION = "國王遊戲・真心話・飛行棋・光頭骰子｜手機開網頁就能玩";

const PAGES = {
  "/share": "遊戲分享區",
  "/kings": "國王遊戲",
  "/truth": "真心話大冒險",
  "/flychess": "飛行棋",
  "/balddice": "光頭骰子",
  "/login": "登入",
};

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

export function socialMeta(pathname = "/") {
  let pagePath = String(pathname || "/").replace(/\/+$/, "") || "/";
  const lower = pagePath.toLowerCase();
  let urlPath = "/";
  let title = "OB-PARTY GAME";
  if (Object.hasOwn(PAGES, lower)) {
    urlPath = lower;
    title = PAGES[lower] + "｜OB-PARTY GAME";
  } else if (lower.startsWith("/share/")) {
    urlPath = "/share/" + pagePath.split("/").slice(2).map(encodeURIComponent).join("/");
    title = "遊戲分享區｜OB-PARTY GAME";
  }
  const url = ORIGIN + urlPath;
  const description = pageFor(pagePath)?.description || SOCIAL_DESCRIPTION;
  const alt = "OB-PARTY GAME 霓虹撲克牌與夜店燈光";
  const tags = [
    ["name", "description", description],
    ["property", "og:type", "website"],
    ["property", "og:site_name", "OB-PARTY GAME"],
    ["property", "og:title", title],
    ["property", "og:description", description],
    ["property", "og:url", url],
    ["property", "og:image", SOCIAL_IMAGE],
    ["property", "og:image:type", "image/png"],
    ["property", "og:image:width", "1200"],
    ["property", "og:image:height", "630"],
    ["property", "og:image:alt", alt],
    ["name", "twitter:card", "summary_large_image"],
    ["name", "twitter:title", title],
    ["name", "twitter:description", description],
    ["name", "twitter:image", SOCIAL_IMAGE],
  ];
  return tags.map(([attr, key, value]) => '    <meta ' + attr + '="' + key + '" content="' + escapeHtml(value) + '" />').join("\n");
}

export function addSocialMeta(html, pathname) {
  const start = "<!-- social-meta:start -->";
  const end = "<!-- social-meta:end -->";
  const a = html.indexOf(start);
  const b = html.indexOf(end);
  if (a < 0 || b < a) throw new Error("Social metadata markers missing from index.html");
  return html.slice(0, a + start.length) + "\n" + socialMeta(pathname) + "\n    " + html.slice(b);
}
