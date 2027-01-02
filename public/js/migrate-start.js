// The old host now answers with an HTTP 301. Fetch any saved old-origin data before starting the app.
(() => {
  const origin = document.querySelector('meta[name="ob-migration-origin"]')?.getAttribute("content");
  const qIndex = location.search.indexOf("?");
  if (!origin || qIndex < 0) return;
  const parts = location.search.slice(1).split("&");
  if (!parts.includes("ob_from_old=1")) return;
  const rest = parts.filter((part) => part !== "ob_from_old=1");
  const cleanSearch = rest.length ? "?" + rest.join("&") : "";
  const clean = location.pathname + cleanSearch + location.hash;
  try { history.replaceState(history.state, "", clean); } catch {}
  window.__OB_MIGRATING__ = true;
  location.replace(origin + "/migrate-export?return=" + encodeURIComponent(location.pathname + cleanSearch) + location.hash);
})();
