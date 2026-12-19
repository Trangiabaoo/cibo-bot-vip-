const { saveDB } = require("../core/database");

function ensureWarnings(group) {
  if (!group.warns || typeof group.warns !== "object" || Array.isArray(group.warns)) group.warns = {};
  return group.warns;
}

function targetUid(event, args) {
  const mentions = Object.keys(event.mentions || {});
  if (mentions.length) return String(mentions[0]);
  if (event.messageReply?.senderID) return String(event.messageReply.senderID);
  const raw = String(args?.[0] || "").replace(/^@/, "");
  return /^\\d{6,}$/.test(raw) ? raw : "";
}

function formatTime(value) {
  return new Date(Number(value) || Date.now()).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
}

async function handleWarning(ctx) {
  const { api, event, args = [], isStaff, group, prefix = "!" } = ctx;
  const { threadID, messageID, senderID } = event;
  const command = String(event.body || "").trim().slice(prefix.length).split(/\\s+/)[0].toLowerCase();
  const warns = ensureWarnings(group);

  if (!isStaff) return api.sendSafe("⛔ Chỉ QTV Box hoặc Owner mới được xem và quản lý sổ cảnh cáo.", threadID, messageID);

  if (command === "warn" && ["list", "danh-sach"].includes(String(args[0] || "").toLowerCase())) {
    const entries = Object.entries(warns).filter(([, list]) => Array.isArray(list) && list.length);
    if (!entries.length) return api.sendSafe("📋 Box hiện chưa có thành viên bị ghi nhận cảnh cáo.", threadID, messageID);
    const lines = entries.slice(0, 20).map(([uid, list], i) => `${i + 1}. UID ${uid}: ${list.length} cảnh cáo`);
    return api.sendSafe("📋 SỔ CẢNH CÁO RIÊNG CỦA BOX\\n━━━━━━━━━━━━━━━━━━\\n" + lines.join("\\n"), threadID, messageID);
  }

  const uid = targetUid(event, args);
  if (!uid) {
    const usage = command === "warn"
      ? `${prefix}warn @tag [lý do]\\n${prefix}warn list`
      : command === "unwarn"
        ? `${prefix}unwarn @tag`
        : `${prefix}${command} @tag`;
    return api.sendSafe("⚠️ Hãy @tag, reply tin nhắn hoặc nhập UID.\\nCú pháp: " + usage, threadID, messageID);
  }
  if (uid === String(senderID)) return api.sendSafe("⚠️ Không thể tự ghi hoặc tự xóa cảnh cáo của chính mình.", threadID, messageID);

  if (command === "warns" || command === "warnings") {
    const list = Array.isArray(warns[uid]) ? warns[uid] : [];
    if (!list.length) return api.sendSafe(`✅ UID ${uid} hiện không có cảnh cáo trong box này.`, threadID, messageID);
    const lines = list.slice(-10).map((item, i) => `${i + 1}. ${item.reason}\\n   ${formatTime(item.at)} · QTV UID ${item.by}`);
    return api.sendSafe(`⚖️ LỊCH SỬ CẢNH CÁO\\nUID: ${uid} · Tổng: ${list.length}\\n━━━━━━━━━━━━━━━━━━\\n${lines.join("\\n")}`, threadID, messageID);
  }

  if (command === "unwarn") {
    const count = Array.isArray(warns[uid]) ? warns[uid].length : 0;
    delete warns[uid];
    saveDB();
    return api.sendSafe(count ? `🧹 Đã xóa ${count} cảnh cáo của UID ${uid} trong box này.` : `ℹ️ UID ${uid} không có cảnh cáo nào.`, threadID, messageID);
  }

  if (command !== "warn") return api.sendSafe("⚠️ Lệnh cảnh cáo không hợp lệ.", threadID, messageID);
  const hasMention = Object.keys(event.mentions || {}).length > 0;
  const hasReply = !!event.messageReply?.senderID;
  const reason = (hasMention || (!hasReply && /^\\d{6,}$/.test(String(args[0] || "").replace(/^@/, ""))) ? args.slice(1) : args).join(" ").trim() || "Chưa ghi rõ lý do";
  if (reason.length > 180) return api.sendSafe("⚠️ Lý do tối đa 180 ký tự.", threadID, messageID);
  if (!Array.isArray(warns[uid])) warns[uid] = [];
  warns[uid].push({ at: Date.now(), by: String(senderID), reason });
  warns[uid] = warns[uid].slice(-20);
  saveDB();
  return api.sendSafe(`⚖️ ĐÃ GHI NHẬN CẢNH CÁO\\nUID: ${uid}\\nSố cảnh cáo hiện tại: ${warns[uid].length}\\nLý do: ${reason}\\nℹ️ Chỉ là ghi nhận nhắc nhở; bot không tự động kick thành viên.`, threadID, messageID);
}

module.exports = {
  name: "warnings",
  title: "Sổ Cảnh Cáo",
  description: "Ghi nhận và tra cứu cảnh cáo riêng theo từng box.",
  usage: ["!warn @tag [lý do]", "!warns @tag", "!unwarn @tag", "!warn list"],
  commands: { warn: handleWarning, warns: handleWarning, warnings: handleWarning, unwarn: handleWarning }
};
