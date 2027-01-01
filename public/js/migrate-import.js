// Imports localStorage data carried over from the old site origin (#migrate=... or POST /migrate-import).
// Runs synchronously before app scripts. Existing keys on this origin are never overwritten.
(() => {
  const PREFIX_D = "1d.";
  const PREFIX_P = "1p.";

// Minimal synchronous raw-DEFLATE (RFC 1951) decoder, so migrated data is written
// before any app script reads localStorage. Returns null on malformed input.
function inflateRawSync(input) {
  let pos = 0, bitBuf = 0, bitCnt = 0;
  const out = [];
  const bits = (n) => {
    while (bitCnt < n) {
      if (pos >= input.length) throw new Error("eof");
      bitBuf |= input[pos++] << bitCnt;
      bitCnt += 8;
    }
    const v = bitBuf & ((1 << n) - 1);
    bitBuf >>>= n;
    bitCnt -= n;
    return v;
  };
  const build = (lengths) => {
    const count = new Array(16).fill(0);
    for (const l of lengths) if (l) count[l]++;
    const next = new Array(16).fill(0);
    let code = 0;
    for (let b = 1; b <= 15; b++) { code = (code + count[b - 1]) << 1; next[b] = code; }
    const map = new Map();
    for (let s = 0; s < lengths.length; s++) {
      const l = lengths[s];
      if (l) map.set((l << 16) | next[l]++, s);
    }
    return map;
  };
  const decode = (map) => {
    let code = 0;
    for (let len = 1; len <= 15; len++) {
      code = (code << 1) | bits(1);
      const hit = map.get((len << 16) | code);
      if (hit !== undefined) return hit;
    }
    throw new Error("bad code");
  };
  const LEN_BASE = [3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258];
  const LEN_EXTRA = [0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0];
  const DIST_BASE = [1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577];
  const DIST_EXTRA = [0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13];
  const CL_ORDER = [16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15];
  try {
    for (;;) {
      const last = bits(1);
      const type = bits(2);
      if (type === 0) {
        bitBuf = 0; bitCnt = 0;
        if (pos + 4 > input.length) return null;
        const len = input[pos] | (input[pos + 1] << 8);
        pos += 4;
        if (pos + len > input.length) return null;
        for (let i = 0; i < len; i++) out.push(input[pos++]);
      } else if (type === 1 || type === 2) {
        let lit, dist;
        if (type === 1) {
          const ll = new Array(288);
          for (let i = 0; i < 288; i++) ll[i] = i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8;
          lit = build(ll);
          dist = build(new Array(30).fill(5));
        } else {
          const hlit = bits(5) + 257, hdist = bits(5) + 1, hclen = bits(4) + 4;
          const cl = new Array(19).fill(0);
          for (let i = 0; i < hclen; i++) cl[CL_ORDER[i]] = bits(3);
          const clMap = build(cl);
          const lengths = [];
          while (lengths.length < hlit + hdist) {
            const s = decode(clMap);
            if (s < 16) lengths.push(s);
            else if (s === 16) { const prev = lengths[lengths.length - 1] || 0; let n = bits(2) + 3; while (n--) lengths.push(prev); }
            else if (s === 17) { let n = bits(3) + 3; while (n--) lengths.push(0); }
            else { let n = bits(7) + 11; while (n--) lengths.push(0); }
          }
          lit = build(lengths.slice(0, hlit));
          dist = build(lengths.slice(hlit));
        }
        for (;;) {
          const s = decode(lit);
          if (s < 256) { out.push(s); continue; }
          if (s === 256) break;
          const li = s - 257;
          if (li >= 29) return null;
          const len = LEN_BASE[li] + bits(LEN_EXTRA[li]);
          const ds = decode(dist);
          const d = DIST_BASE[ds] + bits(DIST_EXTRA[ds]);
          if (d > out.length) return null;
          for (let i = 0; i < len; i++) out.push(out[out.length - d]);
          if (out.length > 8000000) return null;
        }
      } else return null;
      if (last) break;
    }
    return Uint8Array.from(out);
  } catch { return null; }
}

  function fromB64u(text) {
    const b64 = String(text).replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(b64 + "===".slice((b64.length + 3) % 4));
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  }
  function decodePayload(code) {
    let json = null;
    if (code.startsWith(PREFIX_D)) {
      const bytes = inflateRawSync(fromB64u(code.slice(PREFIX_D.length)));
      if (!bytes) return null;
      json = new TextDecoder().decode(bytes);
    } else if (code.startsWith(PREFIX_P)) {
      json = new TextDecoder().decode(fromB64u(code.slice(PREFIX_P.length)));
    } else return null;
    const data = JSON.parse(json);
    if (!data || data.v !== 1 || !data.items || typeof data.items !== "object" || Array.isArray(data.items)) return null;
    return data.items;
  }
  function importItems(items) {
    let added = 0;
    for (const key of Object.keys(items)) {
      const value = items[key];
      if (typeof value !== "string" || key.length > 200) continue;
      try {
        if (localStorage.getItem(key) === null) { localStorage.setItem(key, value); added++; }
      } catch { /* quota or blocked storage */ }
    }
    return added;
  }
  window.OBMigrateImport = { decodePayload, importItems };

  // Hash form: #migrate=CODE or #share=...&migrate=CODE (existing hash kept first).
  const hash = location.hash || "";
  const m = /(?:^#migrate=|&migrate=)([A-Za-z0-9._-]+)/.exec(hash);
  if (!m) return;
  try {
    const items = decodePayload(m[1]);
    if (items) importItems(items);
  } catch { /* ignore bad data */ }
  let rest = hash.replace(/(?:^#migrate=|&migrate=)[A-Za-z0-9._-]+/, "");
  if (rest === "#" || rest === "&") rest = "";
  if (rest.startsWith("&")) rest = "#" + rest.slice(1);
  try { history.replaceState(history.state, "", location.pathname + location.search + rest); } catch { /* ignore */ }
})();
