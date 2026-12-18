const moment = require("moment-timezone");
const { saveDB, addLog } = require("../core/database");

module.exports = {
  name: "rent",
  title: "Hệ Thống Cho Thuê Bot",
  description: "Quản lý thuê bot, lưu ID Box, tên box, tên người thuê và gia hạn",
  usage: ["!thue check", "!thue list", "!thue add <ID> <ngày> <tên>", "!thue giahan <ID> <ngày>", "!thue del <ID>"],
  commands: { thue: handleRent, rent: handleRent }
};

const safeTime = (ts) => {
  const n = Number(ts);
  if (!n) return "Chưa thiết lập";
  if (n > 8640000000000000) return "Vĩnh viễn";
  const m = moment(n);
  return m.isValid() ? m.tz("Asia/Ho_Chi_Minh").format("DD/MM/YYYY HH:mm") : "Không xác định";
};

async function handleRent({ api, event, args, prefix, isOwner, db }) {
  const { threadID, senderID, messageID } = event;
  const sub = (args[0] || "check").toLowerCase();
  if (!db.rentals) db.rentals = {};

  if (sub === "check" || sub === "info") {
    const id = isOwner && args[1] ? args[1] : threadID;
    const r = db.rentals[id];
    if (!r) return api.sendSafe(`🆔 ID Box: ${id}\n📌 Trạng thái: 🔴 CHƯA THUÊ BOT\n👉 Gõ ${prefix}owner để liên hệ thuê!`, threadID, messageID);
    const exp = Number(r.expireAt || 0);
    const remain = exp > 8640000000000000 ? 99999 : Math.max(0, Math.ceil((exp - Date.now()) / 86400000));
    const bName = r.boxName || db.groups?.[id]?.name || "Nhóm Messenger";
    return api.sendSafe(`📜 HỢP ĐỒNG THUÊ BOT\n━━━━━━━━━━━━━━\n📦 Box: ${bName}\n🆔 ID Box: ${id}\n👤 Người thuê: ${r.renterName || "Khách VIP"}\n⏳ Hết hạn: ${safeTime(exp)} (${remain > 0 ? `Còn ${remain} ngày` : "HẾT HẠN"})`, threadID, messageID);
  }
  if (!isOwner) return api.sendSafe("⛔ Chỉ Owner Tối Cao mới được quản lý thuê bot!", threadID, messageID);

  if (sub === "nhac" || sub === "remind") { const n = await require("../core/rentReminder").checkRentReminders(api, true); return api.sendSafe(`⏳ Đã gửi nhắc nhở gia hạn tới ${n} box sắp hết hạn (<= 3 ngày)!`, threadID, messageID); }
  if (sub === "add") {
    const id = args[1], days = parseInt(args[2], 10);
    const renterName = args.slice(3).join(" ") || "Khách VIP";
    if (!/^\\d{5,30}$/.test(String(id || "")) || !Number.isInteger(days) || days <= 0 || days > 3650) return api.sendSafe(`⚠️ Dùng: ${prefix}thue add <ID Box> <ngày 1-3650> <tên người thuê>`, threadID, messageID);
    let boxName = db.groups?.[id]?.name || "Nhóm Messenger";
    try {
      const ti = await new Promise(resolve => {
        let done = false;
        const finish = value => { if (!done) { done = true; clearTimeout(timer); resolve(value || null); } };
        const timer = setTimeout(() => finish(null), 5000);
        try {
          const ret = api.getThreadInfo(id, (e, d) => finish(e ? null : d));
          if (ret && typeof ret.then === "function") ret.then(finish).catch(() => finish(null));
        } catch (_) { finish(null); }
      });
      if (ti?.threadName) boxName = ti.threadName;
    } catch {}
    const previous = db.rentals[id];
    const base = Math.max(Date.now(), Number(previous?.expireAt || 0));
    db.rentals[id] = { boxID: id, boxName, renterName: renterName.slice(0, 80), days, createdAt: previous?.createdAt || Date.now(), expireAt: base + days * 86400000, approvedBy: senderID };
    saveDB();
    addLog("RENT", `Thuê ${days} ngày: ${boxName} (${id}) - ${renterName}`);
    return api.sendSafe(`✅ Đã thêm thuê ${days} ngày:\n📦 Box: ${boxName} (${id})\n👤 Khách thuê: ${renterName}`, threadID, messageID);
  }

  if (sub === "list") {
    const list = Object.entries(db.rentals);
    if (!list.length) return api.sendSafe("📭 Danh sách thuê bot đang trống.", threadID, messageID);
    const lines = list.map(([id, r], i) => {
      const bName = r.boxName || db.groups?.[id]?.name || "Nhóm Messenger";
      const rem = Math.max(0, Math.ceil((Number(r.expireAt || 0) - Date.now()) / 86400000));
      return `${i + 1}. 👤 ${r.renterName || "Khách VIP"}\n   📦 Box: ${bName} (${id})\n   ⏳ Còn ${rem} ngày (${safeTime(r.expireAt)})`;
    });
    return api.sendSafe(`👑 DANH SÁCH KHÁCH THUÊ BOT (${list.length})\n━━━━━━━━━━━━━━\n${lines.join("\n\n")}`, threadID, messageID);
  }

  if (sub === "giahan") {
    const id = args[1], days = parseInt(args[2], 10);
    if (!/^\\d{5,30}$/.test(String(id || "")) || !db.rentals[id] || !Number.isInteger(days) || days <= 0 || days > 3650) return api.sendSafe(`⚠️ Dùng: ${prefix}thue giahan <ID Box> <ngày 1-3650>`, threadID, messageID);
    const oldExpiry = Number(db.rentals[id].expireAt || 0);
    if (oldExpiry > 8640000000000000) return api.sendSafe("ℹ️ Box này đang có thời hạn vĩnh viễn.", threadID, messageID);
    db.rentals[id].expireAt = Math.max(Date.now(), oldExpiry) + days * 86400000;
    db.rentals[id].days = (Number(db.rentals[id].days) || 0) + days;
    saveDB();
    addLog("RENT_EXTEND", `Gia hạn +${days} ngày: ${db.rentals[id].boxName || id} (${id})`);
    return api.sendSafe(`✅ Đã gia hạn +${days} ngày cho Box ${db.rentals[id].boxName || id}!`, threadID, messageID);
  }

  if (sub === "del" || sub === "remove") {
    const id = args[1];
    if (!db.rentals[id]) return api.sendSafe("❌ Không tìm thấy ID Box này!", threadID, messageID);
    delete db.rentals[id]; saveDB();
    return api.sendSafe(`🗑️ Đã xóa hợp đồng thuê của Box ${id}.`, threadID, messageID);
  }

  if (sub === "history" || sub === "data") {
    const logs = (db.logs || []).slice(0, 10).map((l, i) => typeof l === "string" ? l : `${i + 1}. [${l.type || "LOG"}] ${l.message || l.msg || JSON.stringify(l)}`);
    return api.sendSafe(`📜 LỊCH SỬ THUÊ & HỆ THỐNG:\n${logs.length ? logs.join("\n") : "Chưa có lịch sử."}`, threadID, messageID);
  }

  if (sub === "stats" || sub === "storage") {
    const total = Object.keys(db.rentals).length;
    const active = Object.values(db.rentals).filter(r => Number(r.expireAt || 0) > Date.now()).length;
    return api.sendSafe(`📊 THỐNG KÊ THUÊ BOT:\n• Tổng nhóm thuê: ${total} | Đang hoạt động: ${active}\n• Tổng Box lưu trữ: ${Object.keys(db.groups || {}).length} | Users: ${Object.keys(db.users || {}).length}`, threadID, messageID);
  }
}
