// User accounts stored in Cloudflare D1 through the existing authenticated Worker.
export const USER_STORE_MESSAGE = "會員資料暫時無法讀取，請稍後再試一次";

export class UserStoreError extends Error {
  constructor() {
    super(USER_STORE_MESSAGE);
    this.code = "USER_STORE_UNAVAILABLE";
    this.status = 503;
  }
}

export function createUserStore({ baseUrl, secret, fetchImpl = fetch }) {
  async function call(body) {
    try {
      if (!baseUrl || !secret) throw new Error("not configured");
      const res = await fetchImpl(baseUrl.replace(/\/$/, "") + "/users", {
        method: "POST",
        headers: { authorization: "Bearer " + secret, "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(8000),
      });
      const data = await res.json().catch(() => null);
      if (res.status === 409 && data && data.conflict) return data;
      if (res.status === 404 && data && body.op === "patch") return data;
      if (!res.ok || !data || !data.ok) throw new Error("store status " + res.status);
      return data;
    } catch (err) {
      console.error("[users] 會員資料儲存空間暫時無法使用：", err && err.name === "TimeoutError" ? "timeout" : String(err && err.message || "error").slice(0, 120));
      throw new UserStoreError();
    }
  }
  return { call };
}
