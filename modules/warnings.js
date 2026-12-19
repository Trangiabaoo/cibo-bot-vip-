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

function shortTime(value) {
  const date = new Date(Number(value) || Date.now());
  return date.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
}

async function handleWarn({ api, event, args, isStaff, group, prefix }) {
  const { threadID, messageID, senderID } = event;
  const sub = String(args[0] || "").toLowerCase();
  const warns = ensureWarnings(group);

  if (sub === "list" || sub === "danh-sach") {
    const entries = Object.entries(warns).filter(([, list]) => Array.isArray(list) && list.length);
    if (!entries.length) return api.sendSafe("📋 Box hiện chưa có thành viên bị ghi nhận cảnh cáo.", threadID, messageID);
    const lines = entries.slice(0, 20).map(([uid, list], i) => `${i + 1}. UID ${uid}: ${list.length} cảnh cáo`);
    return api.sendSafe("📋 SỔ CẢNH CÁO RIÊNG CỦA BOX\\n━━━━━━━━━━━━━━━━━━\\n" + lines.join("\\n"), threadID, messageID);
  }

  if (sub === "help") {
    return api.sendSafe(`⚖️ CẢNH CÁO THÀNH VIÊN\\n${prefix}warn @tag [lý do]\\n${prefix}warns @tag\\n${prefix}unwarn @tag\\n${prefix}warn list\\nChỉ QTV/Owner được ghi hoặc gỡ cảnh cáo. Dữ liệu tách riêng từng box.`, threadID, messageID);
  }

  if (sub === "list" || sub === "danh-sach") return;
  if (!["warn", "unwarn", "warnings", "warns"].includes(sub) && sub) {
    // The module is invoked through the command aliases below; unknown subcommands are rejected clearly.
    return api.sendSafe(`⚠️ Dùng: ${prefix}warn @tag [lý do] | ${prefix}warns @tag | ${prefix}unwarn @tag | ${prefix}warn list`, threadID, messageID);
  }

  const command = String(event.body || "").trim().slice(String(prefix || "!").length).split(/\\s+/)[0].toLowerCase();
  if (command === "warns" || command === "warnings") {
    const uid = targetUid(event, args);
    if (!uid) return api.sendSafe(`⚠️ Hãy @tag, reply hoặc nhập UID. Cú pháp: ${prefix}${command} @tag`, threadID, messageID);
    const list = Array.isArray(warns[uid]) ? warns[uid] : [];
    if (!list.length) return api.sendSafe(`✅ UID ${uid} hiện không có cảnh cáo trong box này.`, threadID, messageID);
    const lines = list.slice(-10).map((item, i) => `${i + 1}. ${item.reason}\\n   ${shortTime(item.at)} · QTV UID ${item.by}`);
    return api.sendSafe(`⚖️ LỊCH SỬ CẢNH CÁO\\nUID: ${uid} · Tổng: ${list.length}\\n━━━━━━━━━━━━━━━━━━\\n${lines.join("\\n")}`, threadID, messageID);
  }

  if (!isStaff) return api.sendSafe("⛔ Chỉ QTV Box hoặc Owner mới được quản lý cảnh cáo.", threadID, messageID);
  const uid = targetUid(event, command === "warn" ? args : args.slice(1));
  if (!uid) return api.sendSafe(`⚠️ Hãy @tag, reply hoặc nhập UID. Ví dụ: ${prefix}warn @tag Nhắc nhở nội quy`, threadID, messageID);
  if (uid === String(senderID)) return api.sendSafe("⚠️ Không thể tự ghi cảnh cáo cho chính mình.", threadID, messageID);

  if (command === "unwarn") {
    const count = Array.isArray(warns[uid]) ? warns[uid].length : 0;
    delete warns[uid];
    saveDB();
    return api.sendSafe(count ? `🧹 Đã xóa ${count} cảnh cáo của UID ${uid} trong box này.` : `ℹ️ UID ${uid} không có cảnh cáo nào.`, threadID, messageID);
  }

  const reason = args.slice(event.mentions && Object.keys(event.mentions).length ? 1 : (event.messageReply?.senderID ? 0 : 1)).join(" ").trim() || "Chưa ghi rõ lý do";
  if (reason.length > 180) return api.sendSafe("⚠️ Lý do tối đa 180 ký tự.", threadID, messageID);
  if (!Array.isArray(warns[uid])) warns[uid] = [];
  warns[uid].push({ at: Date.now(), by: String(senderID), reason });
  warns[uid] = warns[uid].slice(-20);
  saveDB();
  return api.sendSafe(`⚖️ ĐÃ GHI NHẬN CẢNH CÁO\\nUID: ${uid}\\nSố cảnh cáo hiện tại: ${warns[uid].length}\\nLý do: ${reason}\\nℹ️ Đây là ghi nhận nhắc nhở; không tự động kick thành viên.`, threadID, messageID);
}

module.exports = {
  name: "warnings",
  title: "Sổ Cảnh Cáo",
  description: "Ghi nhận và tra cứu cảnh cáo riêng theo từng box.",
  usage: ["!warn @tag [lý do]", "!warns @tag", "!unwarn @tag", "!warn list"],
  commands: {
    warn: handleWarn,
    warns: handleWarn,
    warnings: handleWarn,
    unwarn: handleWarn
  }
};
