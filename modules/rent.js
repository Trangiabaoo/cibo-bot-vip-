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
