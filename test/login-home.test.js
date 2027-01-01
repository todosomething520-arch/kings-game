import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const source = fs.readFileSync(new URL("../public/js/app.js", import.meta.url), "utf8");

function extract(start, end) {
  const a = source.indexOf(start);
  assert.notEqual(a, -1, start);
  const b = source.indexOf(end, a + start.length);
  assert.notEqual(b, -1, end);
  return source.slice(a, b);
}

test("successful password login, registration and Google login always show the home page", async () => {
  for (const next of ["/flychess", "/kings", "/truth", "/balddice", "/share", ""]) {
    let ok = true;
    const calls = [];
    let googleCallback;
    const ctx = {
      app: { busy: false, nextPath: next, providers: { google: { clientId: "test" } } },
      location: { pathname: "/login", search: next ? "?next=" + encodeURIComponent(next) : "" },
      document: { getElementById: () => ({}) },
      window: { google: { accounts: { id: { initialize: (o) => { googleCallback = o.callback; }, renderButton() {} } } } },
      URLSearchParams,
      FormData: class { entries() { return []; } },
      fetch: async (url) => ({ json: async () => ({ ok, user: { id: "u" }, error: ok ? undefined : "失敗" }) }),
      refreshMe: async () => {},
      KG: { toast() {} },
      showLobby: () => calls.push("/"),
      enterKings: () => calls.push("/kings"),
      enterTruth: () => calls.push("/truth"),
      enterFly: () => calls.push("/flychess"),
      enterBald: () => calls.push("/balddice"),
    };
    vm.createContext(ctx);
    vm.runInContext(extract("  async function submitAuth(", "  async function boot()"), ctx);
    vm.runInContext(extract("  function mountGoogle()", "  function showHome("), ctx);
    await ctx.submitAuth({}, "register");
    await ctx.submitAuth({}, "login");
    ctx.mountGoogle();
    await googleCallback({ credential: "test" });
    assert.deepEqual(calls, ["/", "/", "/"]);

    ok = false;
    calls.length = 0;
    ctx.app.user = null;
    await ctx.submitAuth({}, "login");
    await googleCallback({ credential: "bad" });
    assert.deepEqual(calls, []);
  }
});
