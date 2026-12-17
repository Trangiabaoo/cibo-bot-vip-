const { saveDB, addLog } = require("../core/database");

module.exports = {
    name: "botcontrol",
    title: "Quyền Bot & Tự Thu Hồi",
    description: "Bật/tắt quyền dùng bot, chỉnh tự động thu hồi 15s và quản trị bot",
    usage: ["!bot on/off/status", "!unsend on/off/time <giây>", "!uptime", "!prefix <ký tự>", "!module <tên> <on/off>", "!backup"],
    commands: { bot: handleBot, unsend: handleUnsend, uptime: handleUptime, prefix: handlePrefix, module: handleMod, backup: handleBackup }
};

async function handleBot({ api, event, args, isStaff, isBotAdmin, group }) {
    const act = (args[0] || "status").toLowerCase();
    if (act === "status") {
        return api.sendSafe(`🤖 TRẠNG THÁI BOT:\n• Quyền thành viên: ${group.botEnabled ? "🟢 ON" : "🔴 OFF"}\n• Tự thu hồi: ${group.autoUnsend ? `🟢 ${group.unsendDelay}s` : "🔴 OFF"}\n• Prefix: [${group.prefix}]`, event.threadID, event.messageID);
    }
    if (!isStaff && !isBotAdmin && !(group.admins || []).includes(String(event.senderID))) return api.sendSafe("⛔ Chỉ QTV nhóm mới được chỉnh quyền bot!", event.threadID, event.messageID);
    group.botEnabled = act === "on"; saveDB();
    return api.sendSafe(group.botEnabled ? "🟢 ĐÃ MỞ QUYỀN DÙNG BOT CHO THÀNH VIÊN!" : "🔴 ĐÃ KHÓA QUYỀN DÙNG BOT CỦA THÀNH VIÊN!", event.threadID, event.messageID);
}

async function handleUnsend({ api, event, args, isStaff, isBotAdmin, group }) {
    if (!isStaff && !isBotAdmin && !(group.admins || []).includes(String(event.senderID))) return api.sendSafe("⛔ Chỉ QTV nhóm mới chỉnh được!", event.threadID, event.messageID);
    const sub = (args[0] || "").toLowerCase();
    if (sub === "on" || sub === "off") {
        group.autoUnsend = sub === "on"; saveDB();
        return api.sendSafe(`✅ Đã ${group.autoUnsend ? "BẬT" : "TẮT"} tự thu hồi tin nhắn bot!`, event.threadID, event.messageID, true);
    }
    if (sub === "time") {
        const sec = parseInt(args[1], 10);
        if (isNaN(sec) || sec < 3 || sec > 300) return api.sendSafe("⚠️ Nhập số giây từ 3 đến 300!", event.threadID, event.messageID);
        group.unsendDelay = sec; saveDB();
        return api.sendSafe(`⏱️ Đã đặt tự thu hồi sau ${sec} giây!`, event.threadID, event.messageID);
    }
    return api.sendSafe("⚠️ Dùng: !unsend on | off | time <giây>", event.threadID, event.messageID);
}

async function handleUptime({ api, event, db }) {
    const ms = Date.now() - global.BOT_STATUS.startTime;
    const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000), s = Math.floor((ms % 60000) / 1000);
    const ram = (process.memoryUsage().rss / 1048576).toFixed(1);
    return api.sendSafe(`⚡ UPTIME: ${h}h ${m}m ${s}s\n🧠 RAM: ${ram} MB\n📊 Lệnh xử lý: ${global.BOT_STATUS.commandsUsed}\n👥 Users: ${Object.keys(db.users).length} | 💎 Thuê: ${Object.keys(db.rentals).length}`, event.threadID, event.messageID);
}

async function handlePrefix({ api, event, args, isStaff, isBotAdmin, group }) {
    if (!isStaff) return api.sendSafe("⛔ Chỉ QTV mới đổi được prefix!", event.threadID, event.messageID);
    if (!args[0] || args[0].length > 3) return api.sendSafe("⚠️ Prefix tối đa 3 ký tự!", event.threadID, event.messageID);
    group.prefix = args[0]; saveDB();
    return api.sendSafe(`✅ Prefix mới của nhóm: [${args[0]}]`, event.threadID, event.messageID);
}

async function handleMod({ api, event, args, isStaff, isBotAdmin, group, db, modules }) {
    if (!isStaff) return api.sendSafe("⛔ Không đủ quyền!", event.threadID, event.messageID);
    const name = (args[0] || "").toLowerCase(), st = (args[1] || "").toLowerCase();
    if (!modules[name] || (st !== "on" && st !== "off")) return api.sendSafe("⚠️ Dùng: !module <tên> <on/off>", event.threadID, event.messageID);
    const en = st === "on";
    if (isBotAdmin) {
        db.config.disabledModules = db.config.disabledModules.filter(m => m !== name);
        if (!en) db.config.disabledModules.push(name);
    } else {
        group.disabledModules = group.disabledModules.filter(m => m !== name);
        if (!en) group.disabledModules.push(name);
    }
    saveDB();
    return api.sendSafe(`✅ Module [${name}] -> ${en ? "🟢 ON" : "🔴 OFF"}`, event.threadID, event.messageID);
}

async function handleBackup({ api, event, isBotAdmin }) {
    if (!isBotAdmin) return api.sendSafe("⛔ Chỉ Owner/Admin Bot!", event.threadID, event.messageID);
    saveDB();
    return api.sendSafe("💾 Đã kích hoạt sao lưu dữ liệu thành công!", event.threadID, event.messageID);
}

module.exports.commands.admin = async ({ api, event, args, isOwner, db }) => {
  const sub = (args[0] || "list").toLowerCase();
  const list = db.config.admins || [];
  if (!sub || sub === "list") {
    const getName = async (id) => {
      let n = db.users?.[id]?.name;
      if (!n || n === "Thành viên" || n === "Thành viên") {
        try { const u = await api.getUserInfo(id); n = u?.[id]?.name || id; if (db.users?.[id]) { db.users[id].name = n; saveDB(); } } catch { n = id; }
      }
      return n;
    };
    const oIds = [...new Set([...(db.config?.owners || []).map(String), "100048899777855"])];
    const oLines = [];
    for (let i = 0; i < oIds.length; i++) oLines.push((i + 1) + ". " + (await getName(oIds[i])) + " (" + oIds[i] + ")");
    const aIds = (db.config?.admins || []).map(String).filter(x => /^\d+$/.test(x));
    const aLines = [];
    for (let i = 0; i < aIds.length; i++) aLines.push((i + 1) + ". " + (await getName(aIds[i])) + " (" + aIds[i] + ")");
    return api.sendSafe("👑 OWNER BOT (TỐI CAO):\n" + oLines.join("\n") + "\n\n🛡️ DANH SÁCH ADMIN BOT:\n" + (aLines.length ? aLines.join("\n") : "Chưa có Admin Bot nào."), threadID, event.messageID);
  }
  if (!isOwner) return api.sendSafe("⛔ Chỉ Owner mới được cấp/gỡ quyền Admin!", event.threadID, event.messageID);
  const target = Object.keys(event.mentions || {})[0] || (args[1] || "").replace(/\D/g, "");
  if (!target) return api.sendSafe("⚠️ Hãy @tag hoặc nhập UID!", event.threadID, event.messageID);
  if (sub === "add") {
    if (!list.includes(target)) { list.push(target); db.config.admins = list; saveDB(); }
    return api.sendSafe(`✅ Đã thêm Admin Bot: ${target}`, event.threadID, event.messageID);
  }
  if (sub === "remove" || sub === "del") {
    db.config.admins = list.filter(id => id !== target); saveDB();
    return api.sendSafe(`🗑️ Đã gỡ Admin Bot: ${target}`, event.threadID, event.messageID);
  }
};

module.exports.commands.owner_info = ({ api, event, db }) => {
  const owners = (db.config.owners || []).join(", ");
  return api.sendSafe(`👑 OWNER CIBO BOT VIP:\n• Tên: Bảo Trần\n• UID: ${owners}\n• Phiên bản: PEAK SUPREME EDITION`, event.threadID, event.messageID);
};

module.exports.commands.permission = ({ api, event, role, isOwner, isBotAdmin, isStaff }) => {
  return api.sendSafe(`🛡️ QUYỀN HẠN CỦA BẠN:\n• Vai trò: ${role}\n• Owner: ${isOwner ? "✅" : "❌"} | Admin Bot: ${isBotAdmin ? "✅" : "❌"} | QTV Box: ${isStaff ? "✅" : "❌"}`, event.threadID, event.messageID);
};
module.exports.commands.perm = module.exports.commands.permission;
