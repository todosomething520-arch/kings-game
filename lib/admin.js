// Admin access for the official backend.
// Identity is the stable login identity (provider + subject) or a verified login email.
// Nicknames can be changed by anyone, and internal user ids change when the free Render
// disk is wiped, so neither is used unless explicitly listed in ADMIN_USER_IDS.
//
// Default: Elbert's OB Taiwan account "tainanntr" (display name 總裁小秘書),
// which arrives through OB 帳號快速登入 as provider "ob".
const DEFAULT_ADMIN_IDENTITIES = ["ob:c5435d14-c104-4de1-bb44-92a6a3203a53"];

function list(value) {
  return String(value || "").split(/[,\s]+/).map((item) => item.trim()).filter(Boolean);
}

export function adminConfig(env = process.env) {
  const identities = new Set(DEFAULT_ADMIN_IDENTITIES.map((item) => item.toLowerCase()));
  for (const item of list(env.ADMIN_IDENTITIES)) identities.add(item.toLowerCase());
  const emails = new Set(list(env.ADMIN_EMAILS).map((item) => item.toLowerCase()));
  const userIds = new Set(list(env.ADMIN_USER_IDS));
  return { identities, emails, userIds };
}

export function isAdminAccount(account, config = adminConfig()) {
  if (!account) return false;
  if (config.userIds.has(account.id)) return true;
  for (const identity of account.identities || []) {
    const key = (String(identity.provider) + ":" + String(identity.subject)).toLowerCase();
    if (config.identities.has(key)) return true;
  }
  const email = String(account.email || "").trim().toLowerCase();
  if (email && config.emails.has(email)) return true;
  const username = String(account.username || "").trim().toLowerCase();
  if (username && config.emails.has(username)) return true;
  return false;
}
