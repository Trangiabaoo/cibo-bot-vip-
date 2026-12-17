const moment = require("moment-timezone");
const { saveDB, addLog } = require("../core/database");

module.exports = {
    name: "rent",
    title: "Hệ Thống Cho Thuê Bot",
    description: "Quản lý thuê bot, lưu ID Box, người thuê và gia hạn",
    usage: ["!thue check", "!thue list", "!thue add <ID> <ngày> <tên>", "!thue giahan <ID> <ngày>", "!thue del <ID>"],
    commands: { thue: handleRent, rent: handleRent }
};

async function handleRent({ api, event, args, prefix, isBotAdmin, db }) {
    const { threadID, senderID, messageID } = event;
    const sub = (args[0] || "check").toLowerCase();

    if (sub === "check" || sub === "info") {
        const id = args[1] || threadID;
        const r = db.rentals[id];
        if (!r) return api.sendSafe(`💎 ID Box: ${id}\n📌 Trạng thái: 🔴 CHƯA THUÊ BOT\n👉 Gõ ${prefix}owner để đăng ký!`, threadID, messageID);
        const remain = Math.max(0, Math.ceil((r.expireAt - Date.now()) / 86400000));
        const endStr = moment(r.expireAt).tz("Asia/Ho_Chi_Minh").format("DD/MM/YYYY HH:mm");
        return api.sendSafe(`💎 HỢP ĐỒNG THUÊ BOT\n🏷️ Box: ${r.boxName}\n🆔 ID: ${id}\n👤 Người thuê: ${r.renterName}\n⏳ Hết hạn: ${endStr} (${remain > 0 ? `Còn ${remain} ngày` : "HẾT HẠN"})`, threadID, messageID);
    }
    if (!isBotAdmin) return api.sendSafe("⛔ Chỉ Owner/Admin Bot mới được quản lý thuê bot!", threadID, messageID);

    if (sub === "list") {
        const list = Object.entries(db.rentals);
        if (!list.length) return api.sendSafe("📋 Danh sách thuê bot đang trống.", threadID, messageID);
        let msg = `👑 DANH SÁCH THUÊ CIBO BOT (${list.length})\n━━━━━━━━━━━━━━━━━━━━\n`;
        list.forEach(([id, r], i) => {
            const remain = Math.max(0, Math.ceil((r.expireAt - Date.now()) / 86400000));
            msg += `${i + 1}. ${remain > 0 ? "🟢" : "🔴"} ${r.boxName}\n   🆔 ID: ${id} | 👤 ${r.renterName} | ⏳ Còn ${remain} ngày\n`;
        });
        return api.sendSafe(msg, threadID, messageID, true);
    }

    if (sub === "add") {
        const id = args[1];
        const days = parseInt(args[2], 10);
        const renterName = args.slice(3).join(" ") || "Khách VIP";
        if (!id || isNaN(days) || days <= 0) return api.sendSafe(`⚠️ Dùng: ${prefix}thue add <ID Box> <ngày> <tên>`, threadID, messageID);
        let boxName = (db.groups[id] && db.groups[id].name) || "Nhóm Messenger";
        try {
            const info = await new Promise(res => api.getThreadInfo(id, (e, d) => res(e ? null : d)));
            if (info?.threadName) boxName = info.threadName;
        } catch (_) {}
        db.rentals[id] = { boxID: id, boxName, renterName, days, createdAt: Date.now(), expireAt: Date.now() + days * 86400000, approvedBy: senderID };
        saveDB();
        addLog("RENT", `Thêm thuê ${days} ngày: Box ${id} (${renterName})`);
        return api.sendSafe(`✅ Đã lưu hợp đồng thuê ${days} ngày cho Box ${id} (${renterName})!`, threadID, messageID);
    }

    if (sub === "giahan") {
        const id = args[1], days = parseInt(args[2], 10);
        if (!db.rentals[id] || isNaN(days) || days <= 0) return api.sendSafe(`⚠️ Dùng: ${prefix}thue giahan <ID Box> <ngày>`, threadID, messageID);
        db.rentals[id].expireAt = Math.max(Date.now(), db.rentals[id].expireAt) + days * 86400000;
        saveDB();
        return api.sendSafe(`✅ Đã gia hạn +${days} ngày cho Box ${id}!`, threadID, messageID);
    }

    if (sub === "del") {
        const id = args[1];
        if (!db.rentals[id]) return api.sendSafe("❌ Không tìm thấy ID Box này!", threadID, messageID);
        delete db.rentals[id];
        saveDB();
        return api.sendSafe(`🗑️ Đã xóa hợp đồng thuê của Box ${id}.`, threadID, messageID);
    }
}

const fs = require("fs");
const path = require("path");
const _baseRent = module.exports.commands.rent;
module.exports.commands.rent = async (ctx) => {
  const { api, event, args, isOwner, db } = ctx;
  const sub = (args[0] || "check").toLowerCase();
  if (!["check", "info"].includes(sub) && !isOwner) return api.sendSafe("⛔ Hệ thống Thuê Bot chỉ dành riêng cho OWNER!", event.threadID, event.messageID);
  if (sub === "remove") { ctx.args[0] = "del"; return _baseRent(ctx); }
  if (sub === "price") {
    if (args[1]) { db.config.rentPrice = args.slice(1).join(" "); saveDB(); }
    return api.sendSafe(`💎 BẢNG GIÁ THUÊ CIBO BOT VIP:\n${db.config.rentPrice || "30.000đ / 30 ngày (Liên hệ Owner Bảo Trần)"}`, event.threadID, event.messageID);
  }
  if (sub === "stats" || sub === "storage") {
    const total = Object.keys(db.rentals).length;
    const active = Object.values(db.rentals).filter(r => r.expireAt > Date.now()).length;
    return api.sendSafe(`📊 THỐNG KÊ THUÊ BOT:\n• Tổng nhóm thuê: ${total} | Đang hoạt động: ${active}\n• Tổng Box lưu trữ: ${Object.keys(db.groups).length} | Users: ${Object.keys(db.users).length}`, event.threadID, event.messageID);
  }
  if (sub === "data" || sub === "history") {
    const logs = (db.logs || []).slice(0, 10).join("\n") || "Chưa có lịch sử giao dịch thuê.";
    return api.sendSafe(`📜 LỊCH SỬ & DỮ LIỆU THUÊ:\n${logs}`, event.threadID, event.messageID);
  }
  if (sub === "backup") {
    const bk = path.join(__dirname, "../data/rent_backup.json");
    fs.writeFileSync(bk, JSON.stringify({ rentals: db.rentals, groups: db.groups, users: db.users }, null, 2));
    return api.sendSafe("💾 Đã sao lưu toàn bộ dữ liệu Thuê Bot & Nhóm thành công!", event.threadID, event.messageID);
  }
  if (sub === "restore") {
    const bk = path.join(__dirname, "../data/rent_backup.json");
    if (!fs.existsSync(bk)) return api.sendSafe("❌ Chưa có bản sao lưu nào!", event.threadID, event.messageID);
    const d = JSON.parse(fs.readFileSync(bk, "utf8"));
    Object.assign(db.rentals, d.rentals); Object.assign(db.groups, d.groups); Object.assign(db.users, d.users); saveDB();
    return api.sendSafe("♻️ Đã khôi phục dữ liệu Thuê Bot & Nhóm từ bản sao lưu!", event.threadID, event.messageID);
  }
  return _baseRent(ctx);
};

const _v3Rent = module.exports.commands.rent;
module.exports.commands.rent = async (ctx) => {
  const { api, event, args, isOwner, db } = ctx;
  const sub = (args[0] || "check").toLowerCase();
  if (sub === "id") return api.sendSafe(`🆔 ID Box hiện tại của bạn là:\n${event.threadID}`, event.threadID, event.messageID);
  if (sub === "boxes" && isOwner) {
    const entries = Object.entries(db.groups || {});
    if (!entries.length) return api.sendSafe("📭 Bot chưa ghi nhận dữ liệu nhóm nào.", event.threadID, event.messageID);
    const list = entries.map(([id, g], i) => `${i + 1}. ${g.name || "Nhóm chưa rõ tên"}\n   🆔 ID: ${id}`).join("\n");
    return api.sendSafe(`📦 DANH SÁCH ID CÁC BOX BOT ĐANG Ở (${entries.length}):\n━━━━━━━━━━━━━━━━━━\n${list}`, event.threadID, event.messageID, true);
  }
  return _v3Rent(ctx);
};
module.exports.commands.thue = module.exports.commands.rent;
