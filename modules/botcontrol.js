const { saveDB } = require("../core/database");
module.exports = {
  name: "botcontrol",
  title: "Điều Khiển Bot",
  commands: {
    bot: async ({ api, event, args, isStaff, group }) => {
      const { threadID, messageID } = event, s = (args[0] || "").toLowerCase();
      if (!isStaff) return api.sendSafe("⛔ Chỉ QTV hoặc Owner mới được chỉnh quyền bot!", threadID, messageID);
      if (s === "off") { group.botEnabled = false; saveDB(); return api.sendSafe("🔴 ĐÃ KHÓA QUYỀN DÙNG BOT CỦA THÀNH VIÊN!", threadID, messageID); }
      if (s === "on") { group.botEnabled = true; saveDB(); return api.sendSafe("🟢 ĐÃ MỞ LẠI QUYỀN DÙNG BOT CHO THÀNH VIÊN!", threadID, messageID); }
      return api.sendSafe(`⚙️ Bot: ${group.botEnabled === false ? "🔴 KHÓA" : "🟢 MỞ"}`, threadID, messageID);
    },
    prefix: async ({ api, event, args, isStaff, group }) => {
      if (!isStaff) return api.sendSafe("⛔ Chỉ QTV/Owner!", event.threadID, event.messageID);
      if (!args[0]) return api.sendSafe("📌 Prefix: " + (group.prefix || "!"), event.threadID, event.messageID);
      group.prefix = args[0]; saveDB(); return api.sendSafe("✅ Prefix mới: " + args[0], event.threadID, event.messageID);
    },
    unsend: async ({ api, event, args, isStaff, group }) => {
    if (!isStaff) return api.sendSafe("⛔ Chỉ QTV Box hoặc Owner mới dùng được lệnh này!", event.threadID, event.messageID);
    const sub = (args[0] || "").toLowerCase();
    if (sub === "time" || sub === "delay") {
      const sec = parseInt(args[1], 10);
      if (isNaN(sec) || sec < 5 || sec > 3600) return api.sendSafe("⚠️ Nhập số giây hợp lệ (5 - 3600s). VD: !unsend time 50", event.threadID, event.messageID);
      group.autoUnsend = true; group.unsendDelay = sec; saveDB();
      return api.sendSafe(`⏱️ Đã bật tự thu hồi tin nhắn bot sau ${sec} giây!`, event.threadID, event.messageID);
    }
    if (sub === "on") { group.autoUnsend = true; group.unsendDelay = group.unsendDelay || 60; saveDB(); return api.sendSafe(`✅ Đã BẬT tự thu hồi tin nhắn bot (${group.unsendDelay}s)!`, event.threadID, event.messageID); }
    if (sub === "off") { group.autoUnsend = false; saveDB(); return api.sendSafe("🔕 Đã TẮT tự thu hồi tin nhắn bot!", event.threadID, event.messageID); }
    if (event.messageReply) return api.unsendMessage(event.messageReply.messageID);
    return api.sendSafe(`⏱️ Tự thu hồi: ${group.autoUnsend ? `BẬT (${group.unsendDelay || 60}s)` : "TẮT"}\n💡 Dùng: !unsend time <giây> | !unsend on/off | Reply + !unsend`, event.threadID, event.messageID);
  },
    admin: async ({ api, event, args, isOwner, db }) => {
      const tid = event.threadID, mid = event.messageID, sub = (args[0] || "list").toLowerCase();
      db.config = db.config || {}; db.config.admins = db.config.admins || [];
      const getN = async (id) => {
        let n = db.users?.[id]?.name;
        if (!n || n === "Đạo Hữu" || n === "Thành viên" || n === id) {
          try { const u = await api.getUserInfo(id); n = u?.[id]?.name || id; if (db.users?.[id]) { db.users[id].name = n; saveDB(); } } catch { n = id; }
        }
        return n;
      };
      if (sub === "list") {
        const oIds = [...new Set([...(db.config.owners || []).map(String), "100048899777855"])];
        const oL = []; for (let i = 0; i < oIds.length; i++) oL.push(`${i + 1}. ${await getN(oIds[i])} (${oIds[i]})`);
        const aIds = db.config.admins.map(String).filter(x => /^\d+$/.test(x));
        const aL = []; for (let i = 0; i < aIds.length; i++) aL.push(`${i + 1}. ${await getN(aIds[i])} (${aIds[i]})`);
        return api.sendSafe(`👑 OWNER BOT:\n${oL.join("\n")}\n\n🛡️ ADMIN BOT:\n${aL.length ? aL.join("\n") : "Trống"}`, tid, mid);
      }
      if (!isOwner) return api.sendSafe("⛔ Chỉ Owner mới được chỉnh Admin Bot!", tid, mid);
      const uid = Object.keys(event.mentions || {})[0] || event.messageReply?.senderID || args[1];
      if (!uid || !/^\d+$/.test(String(uid))) return api.sendSafe("⚠️ Hãy @tag, reply hoặc nhập UID!", tid, mid);
      const sid = String(uid);
      if (sub === "add") { if (!db.config.admins.map(String).includes(sid)) { db.config.admins.push(sid); saveDB(); } return api.sendSafe(`✅ Đã thêm Admin Bot: ${await getN(sid)} (${sid})`, tid, mid); }
      if (sub === "del" || sub === "remove") { db.config.admins = db.config.admins.map(String).filter(x => x !== sid); saveDB(); return api.sendSafe(`🗑️ Đã xóa Admin Bot: ${sid}`, tid, mid); }
    }
  }
};
