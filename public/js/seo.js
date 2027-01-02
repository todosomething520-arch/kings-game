(() => {
  let data = {};
  try { data = JSON.parse(document.getElementById("seo-data")?.textContent || "{}"); } catch {}
  function currentPath() {
    const p = location.pathname.toLowerCase().replace(/\/+$/, "") || "/";
    return p === "/index.html" ? "/" : p;
  }
  function current(path = currentPath()) {
    const p = String(path).toLowerCase().replace(/\/+$/, "") || "/";
    const key = p === "/index.html" ? "/" : p;
    return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
  }
  function privateNow() {
    const q = new URLSearchParams(location.search);
    return q.has("room") || q.has("code");
  }
  function setMeta(attr, key, value) {
    let el = document.head.querySelector("meta[" + attr + '="' + key + '"]');
    if (!el) {
      el = document.createElement("meta");
      el.setAttribute(attr, key);
      document.head.appendChild(el);
    }
    if (el.getAttribute("content") !== value) el.setAttribute("content", value);
  }
  function sync(mode) {
    const p = current();
    const activePrivate = /(?:online|solo)$/.test(String(mode || "")) || ["solo","tod-editor","mydeck"].includes(mode);
    const indexable = Boolean(p && !privateNow() && !activePrivate);
    setMeta("name", "robots", indexable ? "index, follow, max-image-preview:large" : "noindex, follow");
    let canonical = document.head.querySelector('link[rel="canonical"]');
    if (p) {
      if (document.title !== p.title) document.title = p.title;
      setMeta("name", "description", p.description);
      setMeta("property", "og:url", p.url);
      if (!canonical) {
        canonical = document.createElement("link");
        canonical.rel = "canonical";
        document.head.appendChild(canonical);
      }
      if (canonical.getAttribute("href") !== p.url) canonical.setAttribute("href", p.url);
    } else if (canonical) {
      canonical.remove();
    }
  }
  function intro() {
    const p = current();
    if (!p || privateNow()) return "";
    const inner = p.intro
      .replace(/^<section[^>]*>/, "")
      .replace(/<\/section>$/, "")
      .replace(/<h1>([\s\S]*?)<\/h1>/, "<h2>$1</h2>");
    return '<div class="seo-intro" data-testid="seo-landing">' + inner + "</div>";
  }
  function links() {
    return '<nav class="seo-links" aria-label="派對遊戲玩法介紹">' +
      Object.keys(data).filter((k) => data[k].id).map((k) => '<a href="' + k + '">' + data[k].name + '玩法</a>').join(" · ") +
      "</nav>";
  }
  window.OBSeo = { current, currentPath, privateNow, sync, intro, links };
})();
