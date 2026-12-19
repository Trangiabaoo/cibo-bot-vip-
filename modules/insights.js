const { saveDB } = require("../core/database");
const { checkIn, attendanceRanking, getAnalytics, verifyAuditChain } = require("../core/boxInsights");

function formatDate(value) {
  return new Date(Number(value) || Date.now()).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
}

async function attendance({ api, event, group }) {
  const result = checkIn(group, event.senderID);
  saveDB();
  const r = result.record;
  if (!result.checked) {
    return api.sendSafe(
      "ℹ️ HÔM NAY BẠN ĐÃ ĐIỂM DANH\n" +
      "📅 Ngày: " + result.today + "\n" +
      "🔥 Chuỗi hiện tại: " + r.streak + " ngày\n" +
      "🏅 Tổng ngày tham gia: " + r.total + "\n" +
      "📌 Mỗi box có sổ điểm danh độc lập.",
      event.threadID, event.messageID
    );
  }
  return api.sendSafe(
    "✅ ĐIỂM DANH THÀNH CÔNG\n" +
    "📅 Ngày: " + result.today + "\n" +
    "🔥 Chuỗi liên tiếp: " + r.streak + " ngày\n" +
    "🏅 Tổng ngày tham gia: " + r.total + "\n" +
    "⚜️ CIBO BOT VIP · BOX ATTENDANCE",
    event.threadID, event.messageID
  );
}

async function attendanceTop({ api, event, group }) {
  const rows = attendanceRanking(group, 10);
  if (!rows.length) return api.sendSafe("📭 Box chưa có lượt điểm danh nào.", event.threadID, event.messageID);
  const lines = rows.map((item, index) => {
    const profile = group.users?.[item.uid];
    const name = profile?.name || group.interact?.names?.[item.uid] || item.uid;
    const medal = index === 0 ? "🥇" : index === 1 ? "🥈" : index === 2 ? "🥉" : (index + 1) + ".";
    return medal + " " + name + " · " + item.total + " ngày · chuỗi " + item.streak;
  });
  return api.sendSafe("🏆 BẢNG ĐIỂM DANH BOX\n━━━━━━━━━━━━━━━━━━\n" + lines.join("\n") + "\n━━━━━━━━━━━━━━━━━━\nDữ liệu chỉ thuộc box hiện tại.", event.threadID, event.messageID);
}

async function audit({ api, event, args, group, isStaff }) {
  if (!isStaff) return api.sendSafe("⛔ Nhật ký quản trị chỉ dành cho Owner, Admin Bot và QTV Box.", event.threadID, event.messageID);
  const limit = Math.max(1, Math.min(20, Number.parseInt(args[0], 10) || 10));
  const entries = (Array.isArray(group.auditLog) ? group.auditLog : []).slice(0, limit);
  if (!entries.length) return api.sendSafe("📭 Box chưa có thao tác quản trị được ghi nhận.", event.threadID, event.messageID);
  const lines = entries.map((item, index) =>
    (index + 1) + ". " + formatDate(item.at) + "\n   " + item.role + " · UID " + item.actorId + "\n   Lệnh: " + item.command
  );
  return api.sendSafe("🧾 NHẬT KÝ QUẢN TRỊ · BOX HIỆN TẠI\n━━━━━━━━━━━━━━━━━━\n" + lines.join("\n") + "\n━━━━━━━━━━━━━━━━━━\nChỉ lưu tên lệnh, UID, quyền và thời điểm; không lưu nội dung tin nhắn hay tham số.", event.threadID, event.messageID);
}

async function auditCheck({ api, event, group, isStaff }) {
  if (!isStaff) return api.sendSafe("⛔ Kiểm tra nhật ký chỉ dành cho Owner, Admin Bot và QTV Box.", event.threadID, event.messageID);
  const result = verifyAuditChain(group);
  const status = result.valid ? "✅ HỢP LỆ" : "⚠️ PHÁT HIỆN BẤT THƯỜNG";
  const detail = result.valid
    ? "Các bản ghi được kiểm tra đều khớp chuỗi SHA-256."
    : "Vị trí kiểm tra: " + result.checked + "\nMã lý do: " + result.reason;
  return api.sendSafe(
    "🔐 KIỂM TRA TOÀN VẸN NHẬT KÝ\n━━━━━━━━━━━━━━━━━━\n" +
    status + "\nSố bản ghi kiểm tra: " + result.checked + "/" + result.entries +
    "\n" + detail +
    "\n━━━━━━━━━━━━━━━━━━\nLưu ý: hash-chain giúp phát hiện sửa đổi thông thường; không thay thế kho log ngoài máy chủ hoặc cơ chế lưu trữ chỉ-ghi.",
    event.threadID, event.messageID
  );
}

async function boxStats({ api, event, group, isStaff }) {
  if (!isStaff) return api.sendSafe("⛔ Thống kê quản trị chỉ dành cho Owner, Admin Bot và QTV Box.", event.threadID, event.messageID);
  const data = getAnalytics(group);
  const top = data.topCommands.length
    ? data.topCommands.map((item, index) => (index + 1) + ". !" + item.command + " · " + item.count).join("\n")
    : "Chưa có dữ liệu lệnh.";
  return api.sendSafe(
    "📊 THỐNG KÊ BOX · " + (group.name || event.threadID) + "\n" +
    "━━━━━━━━━━━━━━━━━━\n" +
    "👥 Hồ sơ thành viên: " + data.memberProfiles + "\n" +
    "💬 Thành viên có thống kê tương tác: " + data.trackedMembers + "\n" +
    "📅 Điểm danh hôm nay: " + data.attendanceToday + "\n" +
    "🏅 Tổng người từng điểm danh: " + data.attendanceTotal + "\n" +
    "⚙️ Tổng lượt dùng lệnh: " + data.commandCount + "\n" +
    "📈 Lượt dùng lệnh hôm nay: " + data.commandsToday + "\n" +
    "🧩 Số lệnh đã dùng: " + data.uniqueCommands + "\n" +
    "🧾 Nhật ký quản trị: " + data.auditEntries + "\n" +
    "🔐 Toàn vẹn nhật ký: " + (data.auditIntegrity?.valid ? "HỢP LỆ" : "CẦN KIỂM TRA") + "\n" +
    "━━━━━━━━━━━━━━━━━━\n🔥 LỆNH PHỔ BIẾN\n" + top,
    event.threadID, event.messageID
  );
}

async function findCommand({ api, event, args, modules, isOwner, prefix }) {
  const query = args.join(" ").trim().toLocaleLowerCase("vi");
  if (!query) return api.sendSafe("🔎 Dùng: " + prefix + "timlenh <từ khóa>\nVí dụ: " + prefix + "timlenh điểm danh", event.threadID, event.messageID);
  const hits = [];
  for (const mod of Object.values(modules || {})) {
    if (!isOwner && /^(rental|rent)$/i.test(String(mod.name || ""))) continue;
    for (const [name, handler] of Object.entries(mod.commands || {})) {
      const haystack = [name, mod.title, mod.description, ...(Array.isArray(mod.usage) ? mod.usage : [])].join(" ").toLocaleLowerCase("vi");
      if (!haystack.includes(query)) continue;
      const usage = (mod.usage || []).find(item => String(item).toLowerCase().includes(name.toLowerCase()));
      hits.push("• " + prefix + name + (usage ? " — " + String(usage).replace(/^!/, prefix) : "") + "\n  ↳ " + (mod.title || mod.name || "Lệnh CIBO"));
    }
  }
  const unique = [...new Set(hits)].slice(0, 15);
  return api.sendSafe(
    unique.length ? "🔎 KẾT QUẢ TÌM LỆNH: " + query + "\n━━━━━━━━━━━━━━━━━━\n" + unique.join("\n") : "Không tìm thấy lệnh phù hợp với: " + query,
    event.threadID, event.messageID
  );
}

module.exports = {
  name: "insights",
  title: "Điểm Danh, Nhật Ký & Thống Kê",
  description: "Điểm danh, xem nhật ký quản trị, thống kê box và tìm kiếm lệnh.",
  usage: ["!diemdanh", "!topdiemdanh", "!audit [số]", "!auditcheck", "!boxstats", "!timlenh <từ khóa>"],
  commands: {
    diemdanh: attendance,
    topdiemdanh: attendanceTop,
    audit,
    auditcheck: auditCheck,
    boxstats: boxStats,
    timlenh: findCommand
  }
};
