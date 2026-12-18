"use strict";

// Safety guard only: detects account-security challenges and stops noisy retry behavior.
// It does NOT bypass Facebook checkpoints, alter APPSTATE, or create new sessions.
const RESTRICTION_PATTERNS = [
  /checkpoint/i,
  /suspension|suspended|temporarily blocked|tạm khóa|đình chỉ/i,
  /identity confirmation|confirm your identity|xác minh danh tính/i,
  /login approval|approve this login|phê duyệt đăng nhập/i,
  /two.factor|two factor|2fa|mã xác thực/i,
  /security review|đang được xem xét|appeal.*review/i
];

function classify(error) {
  let message = "";
  try {
    if (typeof error === "string") message = error;
    else if (error && typeof error === "object") {
      message = [error.message, error.error, error.errorDescription, error.code]
        .filter(Boolean).join(" ");
    }
  } catch (_) {}
  if (!message) return null;
  if (/checkpoint/i.test(message)) return "CHECKPOINT";
  if (/suspension|suspended|temporarily blocked|tạm khóa|đình chỉ|đang được xem xét/i.test(message)) return "ACCOUNT_RESTRICTED";
  if (/identity confirmation|confirm your identity|xác minh danh tính|login approval|approve this login|phê duyệt đăng nhập|two.factor|two factor|2fa|mã xác thực|security review/i.test(message)) return "VERIFICATION_REQUIRED";
  return RESTRICTION_PATTERNS.some(p => p.test(message)) ? "SECURITY_CHALLENGE" : null;
}

function handle(error, source, api) {
  const category = classify(error);
  if (!category) return false;

  const status = global.BOT_STATUS || (global.BOT_STATUS = {});
  if (status.authRestricted) return true;
  status.authRestricted = true;
  status.online = false;
  status.authState = category;

  const safeMessage = `Facebook yêu cầu kiểm tra bảo mật hoặc đang hạn chế tài khoản (${category}). CIBO BOT đã dừng xử lý đăng nhập/lỗi xác thực lặp lại. Hãy mở Facebook chính thức để hoàn tất bước xác minh; không thay APPSTATE liên tục.`;
  console.error(`[LOGIN-GUARD] ${category} detected at ${source}. Automatic retries are disabled; manual account review is required.`);

  try {
    const { addLog } = require("./database");
    addLog("LOGIN_GUARD", `${category} detected at ${source}; sensitive error details omitted`);
  } catch (_) {}

  // Notify configured owners once when an authenticated API is available.
  try {
    if (api && typeof api.sendMessage === "function") {
      const { getDB } = require("./database");
      const db = getDB();
      const raw = db?.config?.owners;
      const ids = Array.isArray(raw)
        ? raw.map(x => String(x?.id || x?.userID || x || ""))
        : raw && typeof raw === "object" ? Object.keys(raw) : [];
      for (const id of [...new Set(ids)].filter(x => /^\\d+$/.test(x))) {
        try { api.sendMessage(safeMessage, id, () => {}); } catch (_) {}
      }
    }
  } catch (_) {}
  return true;
}

module.exports = { classify, handle };
