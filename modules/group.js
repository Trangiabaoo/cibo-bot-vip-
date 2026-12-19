const { saveDB } = require("../core/database");

module.exports = {
    name: "group",
    title: "Quản Lý Nhóm & Bảo Vệ",
    description: "Thêm/xóa thành viên, đổi tên/biệt danh, xem ID, chào mừng & chống spam",
    usage: ["!add <UID>", "!kick @tag", "!setname <tên>", "!setnick @tag <tên>", "!members", "!boxinfo", "!boxid", "!id [@tag]", "!qtvset @tag", "!welcome on/off", "!setwelcome <nd>", "!setgoodbye <nd>", "!antispam <loại> <on/off>"],
    commands: {
        add: addMember, kick: kickMember, setname: setBoxName, setnick: setNickname,
        members: listMembers, boxinfo: getBoxInfo, boxid: getBoxID, id: getUserID,
        qtvset: promoteAdmin, welcome: toggleWelcome, setwelcome: setWelcomeMsg,
        setgoodbye: setGoodbyeMsg, antispam: configAntiSpam
    }
};

async function addMember({ api, event, args, isStaff, group }) {
  if (!isStaff) return api.sendSafe("⛔ Chỉ QTV nhóm mới được dùng lệnh này!", event.threadID, event.messageID);
  if ((args[0] || "").toLowerCase() === "qtv") {
    const target = Object.keys(event.mentions || {})[0] || (event.messageReply?.senderID ? String(event.messageReply.senderID) : "");
    if (!target) return api.sendSafe("⚠️ Hãy @tag hoặc Reply tin nhắn người muốn phong QTV!", event.threadID, event.messageID);
    return api.changeAdminStatus(event.threadID, target, true, err => {
      if (err) return api.sendSafe("❌ Không thể phong QTV (hãy kiểm tra xem bot đã có quyền QTV trong nhóm chưa).", event.threadID, event.messageID);
      if (group) { if (!group.admins) group.admins = []; if (!group.admins.includes(target)) group.admins.push(target); group._fbAdminsTime = 0; }
      return api.sendSafe(`👑 Đã phong Quản trị viên nhóm cho ${target}!`, event.threadID, event.messageID);
    });
  }
  const uid = args[0];
  if (!uid) return api.sendSafe("⚠️ Nhập UID cần thêm (hoặc dùng: !add qtv @tag)!", event.threadID, event.messageID);
  api.addUserToGroup(uid, event.threadID, err => api.sendSafe(err ? "❌ Không thể thêm người này." : `✅ Đã thêm ${uid} vào nhóm!`, event.threadID, event.messageID));
}

async function kickMember({ api, event, args, isStaff }) {
  if (!isStaff) return api.sendSafe("⛔ Chỉ QTV nhóm mới được dùng lệnh này!", event.threadID, event.messageID);
  const targets = Object.keys(event.mentions || {});
  if (!targets.length && event.messageReply?.senderID) targets.push(String(event.messageReply.senderID));
  (args || []).forEach(a => { if (/^\d{8,20}$/.test(a) && !targets.includes(a)) targets.push(a); });
  if (!targets.length) return api.sendSafe("⚠️ Hãy @tag, Reply tin nhắn hoặc nhập UID người cần kick!", event.threadID, event.messageID);
  const owners = require("../core/database").getDB().config?.owners || [];
  const botId = String(api.getCurrentUserID());
  if (targets.some(id => owners.includes(String(id)) || String(id) === botId)) {
    return api.sendSafe("🛡️ CẢNH BÁO TỐI CAO: Không thể kick Chủ Sở Hữu (Owner) hoặc Bot!", event.threadID, event.messageID);
  }
  for (const uid of targets) {
    try { await api.removeUserFromGroup(uid, event.threadID); } catch (_) {}
  }
  return api.sendSafe(`⚡ Đã mời ${targets.length} thành viên rời khỏi nhóm!`, event.threadID, event.messageID);
}

async function setBoxName({ api, event, args, isStaff }) {
    if (!isStaff) return api.sendSafe("⛔ Chỉ QTV nhóm mới được đổi tên!", event.threadID, event.messageID);
    const name = args.join(" ");
    if (!name) return api.sendSafe("⚠️ Nhập tên nhóm mới!", event.threadID, event.messageID);
    api.setTitle(name, event.threadID, err => api.sendSafe(err ? "❌ Đổi tên thất bại!" : `✅ Đã đổi tên nhóm thành: ${name}`, event.threadID, event.messageID));
}

async function setNickname({ api, event, args, isStaff }) {
    if (!isStaff) return api.sendSafe("⛔ Chỉ QTV nhóm mới được đổi biệt danh!", event.threadID, event.messageID);
    const mentions = Object.keys(event.mentions || {});
    let targetID = event.senderID, nick = args.join(" ");
    if (mentions.length) {
        targetID = mentions[0];
        const tag = event.mentions[targetID];
        nick = event.body.slice(event.body.indexOf(tag) + tag.length).trim();
    }
    api.changeNickname(nick, event.threadID, targetID, err => api.sendSafe(err ? "❌ Đổi biệt danh thất bại!" : `✅ Đã đổi biệt danh thành: "${nick || "Mặc định"}"`, event.threadID, event.messageID));
}

async function listMembers({ api, event }) {
    api.getThreadInfo(event.threadID, (err, info) => {
        if (err || !info) return api.sendSafe("❌ Lỗi tải danh sách.", event.threadID, event.messageID);
        let msg = `👥 THÀNH VIÊN NHÓM (${(info.participantIDs || []).length})\n━━━━━━━━━━━━━━━━━━━━\n`;
        (info.userInfo || []).slice(0, 35).forEach((u, i) => { msg += `${i + 1}. ${u.name} (${u.id})\n`; });
        api.sendSafe(msg, event.threadID, event.messageID);
    });
}

async function getBoxInfo({ api, event, group }) {
    api.getThreadInfo(event.threadID, (err, info) => {
        if (err || !info) return api.sendSafe("❌ Lỗi tải thông tin nhóm.", event.threadID, event.messageID);
        api.sendSafe(`📊 THÔNG TIN NHÓM\n🏷️ Tên: ${info.threadName || group.name}\n🆔 ID Box: ${event.threadID}\n👥 Thành viên: ${(info.participantIDs || []).length}\n👑 QTV: ${(info.adminIDs || []).length}\n🤖 Bot: ${group.botEnabled ? "🟢 ON" : "🔴 OFF"}`, event.threadID, event.messageID);
    });
}

async function getBoxID({ api, event }) { return api.sendSafe(`🆔 ID Box: ${event.threadID}`, event.threadID, event.messageID, true); }

async function getUserID({ api, event }) {
    const m = Object.keys(event.mentions || {});
    if (m.length) return api.sendSafe(m.map(id => `• ${event.mentions[id]}: ${id}`).join("\n"), event.threadID, event.messageID, true);
    return api.sendSafe(`🆔 UID của bạn: ${event.senderID}`, event.threadID, event.messageID, true);
}

async function promoteAdmin({ api, event, isStaff }) {
    if (!isStaff) return api.sendSafe("⛔ Chỉ QTV nhóm mới được cấp quyền!", event.threadID, event.messageID);
    const t = Object.keys(event.mentions || {})[0];
    if (!t) return api.sendSafe("⚠️ Hãy @tag người cần cấp QTV!", event.threadID, event.messageID);
    api.changeAdminStatus(event.threadID, t, true, err => api.sendSafe(err ? "❌ Thất bại (Bot cần là QTV trước)." : `👑 Đã cấp QTV cho ${t}!`, event.threadID, event.messageID));
}

async function toggleWelcome({ api, event, args, isStaff, group }) {
    if (!isStaff) return api.sendSafe("⛔ Chỉ QTV mới chỉnh được!", event.threadID, event.messageID);
    const opt = (args[0] || "").toLowerCase();
    if (opt !== "on" && opt !== "off") return api.sendSafe("⚠️ Dùng: !welcome on/off", event.threadID, event.messageID);
    group.welcomeEnabled = opt === "on";
    // Welcome and goodbye are independent per-box settings.
    saveDB();
    return api.sendSafe(`✅ Đã ${group.welcomeEnabled ? "BẬT" : "TẮT"} lời chào thành viên mới!`, event.threadID, event.messageID);
}

async function setWelcomeMsg({ api, event, args, isStaff, group }) {
    if (!isStaff) return api.sendSafe("⛔ Chỉ QTV mới chỉnh được!", event.threadID, event.messageID);
    const msg = args.join(" ");
    if (!msg) return api.sendSafe("⚠️ Nhập lời chào ({name}, {boxName}).", event.threadID, event.messageID);
    group.welcomeMsg = msg; saveDB();
    return api.sendSafe(`✅ Đã lưu lời chào mới!`, event.threadID, event.messageID);
}

async function setGoodbyeMsg({ api, event, args, isStaff, group }) {
    if (!isStaff) return api.sendSafe("⛔ Chỉ QTV mới chỉnh được!", event.threadID, event.messageID);
    const msg = args.join(" ");
    if (!msg) return api.sendSafe("⚠️ Nhập lời tạm biệt ({name}, {boxName}).", event.threadID, event.messageID);
    group.goodbyeMsg = msg; saveDB();
    return api.sendSafe(`✅ Đã lưu lời tạm biệt mới!`, event.threadID, event.messageID);
}

async function configAntiSpam({ api, event, args, isStaff, group }) {
    if (!isStaff) return api.sendSafe("⛔ Chỉ QTV mới chỉnh được!", event.threadID, event.messageID);
    const defaults = { msg: false, char: false, link: false, ad: false, tagAll: false, sticker: false, image: false };
  if (!group.antispam || typeof group.antispam !== "object" || Array.isArray(group.antispam)) group.antispam = {};
  for (const [key, value] of Object.entries(defaults)) {
    if (group.antispam[key] === undefined || group.antispam[key] === null) group.antispam[key] = value;
  }
  const type = (args[0] || "").toLowerCase(), state = (args[1] || "").toLowerCase();
    const map = { msg: "msg", char: "char", link: "link", ad: "ad", tagall: "tagAll", sticker: "sticker", image: "image" };
    if (!type || (state !== "on" && state !== "off")) {
        const s = group.antispam;
        return api.sendSafe(`🛡️ ANTI-SPAM:\n• msg: ${s.msg?"ON":"OFF"} | char: ${s.char?"ON":"OFF"} | link: ${s.link?"ON":"OFF"}\n• ad: ${s.ad?"ON":"OFF"} | tagall: ${s.tagAll?"ON":"OFF"} | sticker: ${s.sticker?"ON":"OFF"} | image: ${s.image?"ON":"OFF"}\n👉 Dùng: !antispam <loại/all> <on/off>`, event.threadID, event.messageID);
    }
    const en = state === "on";
    if (type === "all") Object.keys(group.antispam).forEach(k => group.antispam[k] = en);
    else if (map[type]) group.antispam[map[type]] = en;
    else return api.sendSafe("❌ Loại không hợp lệ!", event.threadID, event.messageID);
    saveDB();
    return api.sendSafe(`✅ Đã ${en ? "BẬT" : "TẮT"} chống spam [${type.toUpperCase()}]!`, event.threadID, event.messageID);
}
module.exports.commands.addqtv = async ({ api, event, isBotAdmin, group }) => {
  if (!isBotAdmin) return api.sendSafe("⛔ Chỉ Owner mới được cấp quyền QTV Bot!", event.threadID, event.messageID);
  const uids = Object.keys(event.mentions || {});
  if (!uids.length && event.messageReply?.senderID) uids.push(String(event.messageReply.senderID));
  if (!uids.length) return api.sendSafe("⚠️ Hãy @tag hoặc Reply tin nhắn của QTV cần cấp quyền!", event.threadID, event.messageID);
  if (!group.admins) group.admins = [];
  uids.forEach(u => { if (!group.admins.includes(String(u))) group.admins.push(String(u)); });
  require("../core/database").saveDB();
  return api.sendSafe(`✅ Đã lưu quyền QTV Box vĩnh viễn cho ${uids.length} người!`, event.threadID, event.messageID);
};
