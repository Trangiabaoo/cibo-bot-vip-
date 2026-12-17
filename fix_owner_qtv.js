const fs = require("fs");
let h = fs.readFileSync("core/handler.js", "utf8");
const OWNER_UID = "100048899777855";

h = h.replace(
  /if \(\(db\.config\?\.owners \|\| \[\]\)\.map\(String\)\.includes\(sid\)\) return "OWNER";/,
  `const ownerIds = [...new Set([...(db.config?.owners || []).map(String), "${OWNER_UID}"])];
  if (ownerIds.includes(sid)) return "OWNER";`
);

const cmdStart = h.indexOf('  if ((commandName === "addqtv"');
const cmdEnd = h.indexOf('  const freeCommands =');
if (cmdStart !== -1 && cmdEnd !== -1) {
  const newCommands = `  if (commandName === "owner") {
    const oUid = "${OWNER_UID}";
    let oName = db.users?.[oUid]?.name || "Bảo Trần (Chủ Sở Hữu)";
    try { const ui = await api.getUserInfo(oUid); if (ui?.[oUid]?.name) oName = ui[oUid].name; } catch (_) {}
    return api.sendSafe(
      \`👑 ══『 THÔNG TIN OWNER BOT 』══ 👑\\n\\n\` +
      \`👤 Chủ Bot: \${oName}\\n\` +
      \`🆔 UID: \${oUid}\\n\` +
      \`🔗 Facebook: https://facebook.com{oUid}\\n\` +
      \`⚡ Quyền hạn: TỐI CAO (Toàn quyền hệ thống)\\n\` +
      \`━━━━━━━━━━━━━━\\n\` +
      \`⚜️ CIBO BOT VIP • SUPREME\`,
      threadID, event.messageID
    );
  }

  const resolveTargetUid = async (rawArgs) => {
    if (event.messageReply?.senderID) return String(event.messageReply.senderID);
    const mKeys = Object.keys(event.mentions || {});
    if (mKeys.length > 0) return String(mKeys[0]);
    const clean = rawArgs.join(" ").replace(/^@/, "").trim();
    if (!clean) return "";
    if (/^\\d{6,}$/.test(clean)) return clean;
    const low = clean.toLowerCase();
    if (db.users) {
      const f = Object.entries(db.users).find(([, u]) => u?.name && (u.name.toLowerCase().includes(low) || low.includes(u.name.toLowerCase())));
      if (f) return String(f[0]);
    }
    const ti = await getInfoSafe(api, threadID);
    const uList = ti?.userInfo || [];
    const hit = uList.find(u => u?.name && (u.name.toLowerCase().includes(low) || low.includes(u.name.toLowerCase())));
    return hit ? String(hit.id) : "";
  };

  if ((commandName === "addqtv" || (commandName === "qtv" && args[0] === "add")) && isStaff) {
    const uid = await resolveTargetUid(commandName === "qtv" ? args.slice(1) : args);
    if (!uid) return api.sendSafe("⚠️ Không tìm thấy UID! Hãy @tag tên thành viên, reply tin nhắn của họ hoặc nhập UID số.", threadID, event.messageID);
    if (!group.qtvList) group.qtvList = {};
    if (!group.qtvList[uid]) group.qtvList[uid] = true;
    if (!Array.isArray(group.admins)) group.admins = [];
    group.admins = [...new Set([...group.admins.map(String).filter(x => /^\\d+$/.test(x)), uid])];
    saveDB();
    const tName = db.users?.[uid]?.name || uid;
    return api.sendSafe(\`✅ Đã thêm QTV box thành công!\\n👤 Tên: \${tName}\\n🆔 UID: \${uid}\`, threadID, event.messageID);
  }

  if ((commandName === "delqtv" || (commandName === "qtv" && args[0] === "remove")) && isStaff) {
    const uid = await resolveTargetUid(commandName === "qtv" ? args.slice(1) : args);
    if (!uid) return api.sendSafe("⚠️ Không tìm thấy UID cần gỡ! Hãy @tag, reply tin nhắn hoặc nhập UID số.", threadID, event.messageID);
    if (group.qtvList) delete group.qtvList[uid];
    if (Array.isArray(group.admins)) group.admins = group.admins.map(String).filter(id => id !== uid && /^\\d+$/.test(id));
    saveDB();
    return api.sendSafe(\`🗑️ Đã gỡ quyền QTV box của UID: \${uid}!\`, threadID, event.messageID);
  }

  if (commandName === "listqtv" || (commandName === "qtv" && args[0] === "list")) {
    const validIds = [...new Set([
      ...(group.admins || []).map(String).filter(x => /^\\d+$/.test(x)),
      ...Object.keys(group.qtvList || {}).filter(x => /^\\d+$/.test(x))
    ])];
    if (!validIds.length) return api.sendSafe("📋 Danh sách QTV box hiện đang trống.", threadID, event.messageID);
    const lines = validIds.map((id, i) => \`\${i + 1}. \${db.users?.[id]?.namcd ~/cibo-bot && cat << 'EOF' > fix.js
const fs = require("fs");
let h = fs.readFileSync("core/handler.js", "utf8");
const O = "100048899777855";
h = h.replace(/if \(\(db\.config\?\.owners \|\| \[\]\)\.map\(String\)\.includes\(sid\)\) return "OWNER";/, `if ([...(db.config?.owners||[]).map(String),"${O}"].includes(sid)) return "OWNER";`);
const s = h.indexOf('  if ((commandName === "addqtv"'), e = h.indexOf('  const freeCommands =');
let c = `  if (commandName === "owner") {
    let n = db.users?.["${O}"]?.name || "Bảo Trần";
    try { const u = await api.getUserInfo("${O}"); if (u?.["${O}"]?.name) n = u["${O}"].name; } catch {}
    return api.sendSafe("👑 OWNER BOT: " + n + "\\n🆔 UID: ${O}\\n🔗 FB: https://facebook.com{O}\\n⚡ Quyền: TỐI CAO", threadID, event.messageID);
  }
