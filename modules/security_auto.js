const { saveDB } = require("../core/database");

function ensureSec(group) {
  const defaults = {
    antitag: false, antilink: false, antisticker: false, antiimage: false,
    antivideo: false, banned: [], muted: [],
    rule: "Chưa cài đặt nội quy nhóm.", ruleOn: true, goodbyeOn: true
  };
  if (!group.sec || typeof group.sec !== "object" || Array.isArray(group.sec)) group.sec = {};
  for (const [key, value] of Object.entries(defaults)) {
    if (group.sec[key] === undefined || group.sec[key] === null) {
      group.sec[key] = Array.isArray(value) ? [] : value;
    }
  }
  if (!Array.isArray(group.sec.banned)) group.sec.banned = [];
  if (!Array.isArray(group.sec.muted)) group.sec.muted = [];
  if (typeof group.sec.rule !== "string") group.sec.rule = defaults.rule;
  return group.sec;
}
async function banCmd({ api, event, args, isStaff, group }) {
  if (!isStaff) return api.sendSafe("⛔ Chỉ QTV mới được dùng lệnh này!", event.threadID, event.messageID);
  const sec = ensureSec(group);
  const uid = Object.keys(event.mentions || {})[0] || (args[0] || "").replace(/\D/g, "");
  if (!uid) return api.sendSafe("⚠️ Hãy @tag hoặc nhập UID cần Ban!", event.threadID, event.messageID); const owners = require("../core/database").getDB().config.owners || []; if (owners.includes(String(uid)) || String(uid) === String(api.getCurrentUserID())) return api.sendSafe("🛡️ CẢNH BÁO TỐI CAO: Không thể BAN Chủ Sở Hữu (Owner) hoặc Bot!", event.threadID, event.messageID);
  if (!sec.banned.includes(uid)) sec.banned.push(uid);
  saveDB();
  api.removeUserFromGroup(uid, event.threadID, () => {});
  return api.sendSafe(`🚫 Đã BAN vĩnh viễn UID [${uid}] khỏi nhóm!`, event.threadID, event.messageID);
}
async function unbanCmd({ api, event, args, isStaff, group }) {
  if (!isStaff) return api.sendSafe("⛔ Chỉ QTV mới được dùng!", event.threadID, event.messageID);
  const sec = ensureSec(group);
  const uid = (args[0] || "").replace(/\D/g, "");
  sec.banned = sec.banned.filter(id => id !== uid); saveDB();
  return api.sendSafe(`✅ Đã gỡ BAN cho UID [${uid}]!`, event.threadID, event.messageID);
}

async function muteCmd({ api, event, isStaff, group, commandName }) {
  if (!isStaff) return api.sendSafe("⛔ Chỉ QTV mới được dùng!", event.threadID, event.messageID);
  const sec = ensureSec(group);
  const uid = Object.keys(event.mentions || {})[0];
  if (!uid) return api.sendSafe("⚠️ Hãy @tag thành viên!", event.threadID, event.messageID);
  if (commandName === "mute") { if (!sec.muted.includes(uid)) sec.muted.push(uid); saveDB(); return api.sendSafe(`🔇 Đã MUTE (cấm chat) UID [${uid}]!`, event.threadID, event.messageID); }
  sec.muted = sec.muted.filter(id => id !== uid); saveDB();
  return api.sendSafe(`🔊 Đã UNMUTE cho UID [${uid}]!`, event.threadID, event.messageID);
}
async function tagAllCmd({ api, event, args, isStaff }) {
  if (!isStaff) return api.sendSafe("⛔ Chỉ QTV mới được dùng !tagall!", event.threadID, event.messageID);
  const info = await api.getThreadInfo(event.threadID);
  const ids = (info.participantIDs || []).filter(id => id !== api.getCurrentUserID());
  const body = args.join(" ") || "📢 THÔNG BÁO CHUNG TỚI TOÀN THỂ THÀNH VIÊN!";
  const mentions = ids.map(id => ({ tag: "‎", id }));
  return api.sendMessage({ body: `${body}\n${"‎".repeat(ids.length)}`, mentions }, event.threadID);
}

async function antiToggle({ api, event, args, isStaff, group, commandName }) {
  if (!isStaff) return api.sendSafe("⛔ Chỉ QTV mới được cấu hình bảo mật!", event.threadID, event.messageID);
  const sec = ensureSec(group);
  const key = commandName.replace("anti", "anti");
  const mode = (args[0] || "").toLowerCase();
  sec[key] = mode === "on" ? true : mode === "off" ? false : !sec[key];
  saveDB();
  return api.sendSafe(`🛡️ Đã chuyển [${commandName.toUpperCase()}] sang: ${sec[key] ? "🟢 BẬT" : "🔴 TẮT"}`, event.threadID, event.messageID);
}
async function ruleCmd({ api, event, args, isStaff, group }) {
  const sec = ensureSec(group);
  const sub = (args[0] || "").toLowerCase();
  if (["set", "edit", "on", "off"].includes(sub)) {
    if (!isStaff) return api.sendSafe("⛔ Chỉ QTV mới được sửa nội quy!", event.threadID, event.messageID);
    if (sub === "on" || sub === "off") sec.ruleOn = sub === "on";
    else { const raw = (event.body || "").replace(/^\S+\s+\S+\s*/, "").trim(); if (raw) sec.rule = raw; }
    saveDB();
    return api.sendSafe(`✅ Đã cập nhật Nội Quy nhóm! (Trạng thái: ${sec.ruleOn ? "BẬT" : "TẮT"})`, event.threadID, event.messageID);
  }
  return api.sendSafe(`📜 NỘI QUY NHÓM:\n━━━━━━━━━━━━━━━━━━\n${sec.rule}`, event.threadID, event.messageID);
}
module.exports = {
  name: "security_auto", ensureSec,
  commands: {
    ban: banCmd, unban: unbanCmd, mute: muteCmd, unmute: muteCmd, tagall: tagAllCmd, rule: ruleCmd,
    antitag: antiToggle, antilink: antiToggle, antisticker: antiToggle, antiimage: antiToggle, antivideo: antiToggle,
    groupinfo: (ctx) => ctx.modules.group?.commands?.boxinfo(ctx),
    nickname: (ctx) => ctx.modules.group?.commands?.setnick(ctx),
    goodbye: ({ api, event, args, isStaff, group }) => {
      if (!isStaff) return api.sendSafe("⛔ Chỉ QTV!", event.threadID, event.messageID);
      const sec = ensureSec(group); const v = args.join(" ");
      if (v === "on" || v === "off") sec.goodbyeOn = v === "on"; else if (v) group.goodbyeMsg = v;
      saveDB(); return api.sendSafe(`👋 Đã cập nhật Goodbye (${sec.goodbyeOn ? "BẬT" : "TẮT"})!`, event.threadID, event.messageID);
    },
    security: ({ api, event, group }) => {
      const s = ensureSec(group);
      return api.sendSafe(`🛡️ TRUNG TÂM BẢO MẬT NHÓM:\n• Anti-TagAll: ${s.antitag ? "🟢" : "🔴"} | Anti-Link: ${s.antilink ? "🟢" : "🔴"}\n• Anti-Sticker: ${s.antisticker ? "🟢" : "🔴"} | Anti-Image: ${s.antiimage ? "🟢" : "🔴"} | Anti-Video: ${s.antivideo ? "🟢" : "🔴"}\n• Ban: ${s.banned.length} | Mute: ${s.muted.length}`, event.threadID, event.messageID);
    }
  }
};
