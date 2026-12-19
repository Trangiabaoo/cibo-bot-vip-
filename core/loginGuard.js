"use strict";

// Fail-closed account safety guard. This detects security restrictions and
// stops bot activity; it never attempts to bypass a checkpoint or refresh APPSTATE.
const PATTERNS = [
  ["CHECKPOINT", /checkpoint|security.?checkpoint/i],
  ["ACCOUNT_RESTRICTED", /suspension|suspended|temporarily.?blocked|account.?disabled|tạm.?khóa|đình.?chỉ/i],
  ["VERIFICATION_REQUIRED", /identity.?confirmation|confirm.?your.?identity|login.?approval|approve.?this.?login|two.?factor|2fa|security.?review|xác.?minh.?danh.?tính|phê.?duyệt.?đăng.?nhập|mã.?xác.?thực/i],
  ["SECURITY_CHALLENGE", /unusual.?activity|suspicious.?login|verify.?it.?is.?you|hoạt.?động.?bất.?thường/i]
];

function collectText(value, depth = 0, seen = new Set()) {
  if (depth > 4 || value == null) return "";
  if (typeof value === "string" || typeof value === "number") return String(value).slice(0, 3000);
  if (typeof value !== "object" || seen.has(value)) return "";
  seen.add(value);
  const parts = [];
  for (const key of ["message", "error", "errorDescription", "description", "code", "status", "reason", "title", "body", "data", "response"]) {
    try {
      if (value[key] != null) parts.push(collectText(value[key], depth + 1, seen));
    } catch (_) {}
  }
  return parts.join(" ").slice(0, 6000);
}

function classify(error) {
  const message = collectText(error);
  if (!message) return null;
  for (const [category, pattern] of PATTERNS) {
    if (pattern.test(message)) return category;
  }
  return null;
}

function handle(error, source) {
  const category = classify(error);
  if (!category) return false;

  const status = global.BOT_STATUS || (global.BOT_STATUS = {});
  if (status.authRestricted) return true;

  status.authRestricted = true;
  status.online = false;
  status.authState = category;
  status.api = null;

  // Do not send any further Messenger requests while Facebook is challenging
  // or restricting the account. Keep logs category-only; never log raw errors.
  console.error(`[LOGIN-GUARD] ${category} detected at ${String(source || "unknown")}. Bot activity halted; manual review in official Facebook app required.`);
  try {
    const { addLog } = require("./database");
    addLog("LOGIN_GUARD", `${category} detected at ${String(source || "unknown")}; bot halted; error details redacted`);
  } catch (_) {}

  return true;
}

module.exports = { classify, handle };
