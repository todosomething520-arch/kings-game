import crypto from "node:crypto";

// Minimal Web Push (RFC 8291 aes128gcm + RFC 8292 VAPID), no dependencies.

const b64u = (buf) => Buffer.from(buf).toString("base64url");
const fromB64u = (s) => Buffer.from(String(s), "base64url");

export function generateVapidKeys() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const pub = publicKey.export({ format: "jwk" });
  const priv = privateKey.export({ format: "jwk" });
  const raw = Buffer.concat([Buffer.from([4]), fromB64u(pub.x), fromB64u(pub.y)]);
  return { publicKey: b64u(raw), privateKey: priv.d };
}

function vapidPrivateKey(publicKey, privateKey) {
  const raw = fromB64u(publicKey);
  if (raw.length !== 65 || raw[0] !== 4) throw new Error("VAPID public key 格式不對");
  return crypto.createPrivateKey({
    key: { kty: "EC", crv: "P-256", x: b64u(raw.subarray(1, 33)), y: b64u(raw.subarray(33, 65)), d: String(privateKey) },
    format: "jwk",
  });
}

function vapidHeader(endpoint, publicKey, privateKey, subject) {
  const aud = new URL(endpoint).origin;
  const header = b64u(JSON.stringify({ typ: "JWT", alg: "ES256" }));
  const payload = b64u(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject }));
  const input = header + "." + payload;
  const sig = crypto.sign("sha256", Buffer.from(input), { key: vapidPrivateKey(publicKey, privateKey), dsaEncoding: "ieee-p1363" });
  return "vapid t=" + input + "." + b64u(sig) + ", k=" + publicKey;
}

const hmac = (key, data) => crypto.createHmac("sha256", key).update(data).digest();

export function encryptPayload(subscription, payload, { salt = crypto.randomBytes(16), serverKeys } = {}) {
  const uaPublic = fromB64u(subscription.p256dh);
  const authSecret = fromB64u(subscription.auth);
  const ecdh = crypto.createECDH("prime256v1");
  if (serverKeys) ecdh.setPrivateKey(serverKeys.privateKey);
  else ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey();
  const shared = ecdh.computeSecret(uaPublic);
  const prkKey = hmac(authSecret, shared);
  const ikm = hmac(prkKey, Buffer.concat([Buffer.from("WebPush: info\0"), uaPublic, asPublic, Buffer.from([1])]));
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.concat([Buffer.from("Content-Encoding: aes128gcm\0"), Buffer.from([1])])).subarray(0, 16);
  const nonce = hmac(prk, Buffer.concat([Buffer.from("Content-Encoding: nonce\0"), Buffer.from([1])])).subarray(0, 12);
  const cipher = crypto.createCipheriv("aes-128-gcm", cek, nonce);
  const encrypted = Buffer.concat([cipher.update(Buffer.concat([Buffer.from(payload), Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
  const rs = Buffer.alloc(4);
  rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([asPublic.length]), asPublic, encrypted]);
}

export async function sendWebPush(subscription, payload, { publicKey, privateKey, subject = "mailto:support@ob-taiwan.com", ttl = 3600, fetchImpl = fetch } = {}) {
  const body = encryptPayload(subscription, typeof payload === "string" ? payload : JSON.stringify(payload));
  const res = await fetchImpl(subscription.endpoint, {
    method: "POST",
    headers: {
      authorization: vapidHeader(subscription.endpoint, publicKey, privateKey, subject),
      "content-encoding": "aes128gcm",
      "content-type": "application/octet-stream",
      ttl: String(ttl),
      urgency: "high",
    },
    body,
    signal: AbortSignal.timeout(8000),
  });
  return { status: res.status, gone: res.status === 404 || res.status === 410 };
}
