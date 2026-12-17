const axios = require("axios");
const fs = require("fs");
const path = require("path");
const { saveDB } = require("../core/database");

const CACHE_DIR = path.join(__dirname, "../data/cache");
if (!fs.existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true });

module.exports = {
    name: "shortcut",
    title: "Shortcut Video QTV & Owner",
    description: "Gọi shortcut video + tin nhắn riêng cho từng QTV và Owner",
    usage: ["!qtv", "!qtv add @tag", "!qtv remove @tag", "!qtv list", "!qtv video @tag <link>", "!qtv msg @tag <nd>", "!owner", "!owner video <link>", "!owner msg <nd>"],
    commands: { shortcut: handleShortcutHelp, qtv: handleQtv, owner: handleOwner }
};

async function sendVideo(api, threadID, messageID, text, url) {
    if (!url) return api.sendSafe(text, threadID, messageID);
    const tmp = path.join(CACHE_DIR, `vid_${Date.now()}_${Math.floor(Math.random() * 999)}.mp4`);
    try {
        const res = await axios.get(url, { responseType: "arraybuffer", timeout: 15000 });
        fs.writeFileSync(tmp, Buffer.from(res.data));
        await api.sendSafe({ body: text, attachment: fs.createReadStream(tmp) }, threadID, messageID);
    } catch (_) {
        await api.sendSafe(`${text}\n🎬 Video: ${url}`, threadID, messageID);
    } finally {
        if (fs.existsSync(tmp)) fs.unlink(tmp, () => {});
    }
}

async function handleQtv({ api, event, args, prefix, isStaff, group }) {
    const { threadID, messageID, mentions } = event;
    const sub = (args[0] || "").toLowerCase();
    if (!group.qtvList) group.qtvList = {};
    const tagged = Object.keys(mentions || {});

    if (!sub || (sub.startsWith("@") && tagged.length)) {
        const entries = Object.entries(group.qtvList);
        if (!entries.length) return api.sendSafe(`ℹ️ Nhóm chưa cài QTV. Dùng: ${prefix}qtv add @tag`, threadID, messageID);
        if (tagged.length && group.qtvList[tagged[0]]) {
            const q = group.qtvList[tagged[0]];
            return sendVideo(api, threadID, messageID, `👑 QTV: ${q.name}\n━━━━━━━━━━\n${q.message}`, q.videoUrl);
        }
        for (const [, q] of entries) await sendVideo(api, threadID, messageID, `👑 QTV: ${q.name}\n━━━━━━━━━━\n${q.message}`, q.videoUrl);
        return;
    }

    if (sub === "list") {
        const entries = Object.entries(group.qtvList);
        if (!entries.length) return api.sendSafe("📋 Danh sách QTV trống.", threadID, messageID);
        return api.sendSafe(entries.map(([id, q], i) => `${i + 1}. ${q.name} (${id}) — Video: ${q.videoUrl ? "✅" : "❌"}`).join("\n"), threadID, messageID);
    }

    if (!isStaff) return api.sendSafe("⛔ Chỉ QTV/Admin Bot được chỉnh sửa!", threadID, messageID);
    if (!tagged.length) return api.sendSafe("⚠️ Hãy @tag QTV cần thao tác!", threadID, messageID);
    const uid = tagged[0];

    if (sub === "add") {
        const name = (mentions[uid] || "QTV").replace(/^@/, "");
        group.qtvList[uid] = { name, videoUrl: "", message: `Xin chào! Tôi là ${name} - Quản trị viên nhóm.` };
        saveDB(); return api.sendSafe(`✅ Đã thêm QTV ${name}!`, threadID, messageID);
    }
    if (sub === "remove" || sub === "del") {
        delete group.qtvList[uid]; saveDB(); return api.sendSafe("🗑️ Đã xóa QTV!", threadID, messageID);
    }
    if (!group.qtvList[uid]) return api.sendSafe(`❌ Chưa có trong danh sách. Dùng ${prefix}qtv add @tag trước!`, threadID, messageID);
    if (sub === "video") {
        const url = args.find(a => a.startsWith("http"));
        if (!url) return api.sendSafe("⚠️ Dán link video hợp lệ!", threadID, messageID);
        group.qtvList[uid].videoUrl = url; saveDB(); return api.sendSafe("🎬 Đã lưu video riêng cho QTV!", threadID, messageID);
    }
    if (sub === "msg") {
        const tagTxt = mentions[uid];
        const msg = event.body.slice(event.body.indexOf(tagTxt) + tagTxt.length).trim();
        if (!msg) return api.sendSafe("⚠️ Nhập nội dung lời nhắn!", threadID, messageID);
        group.qtvList[uid].message = msg; saveDB(); return api.sendSafe("📝 Đã lưu tin nhắn riêng cho QTV!", threadID, messageID);
    }
}

async function handleOwner({ api, event, args, isBotAdmin, isTagTrigger, db }) {
  const sub = (args[0] || "").toLowerCase();
  if (!sub) {
    const owners = db.config.owners || [];
    let ownerInfo = [];
    for (const uid of owners) {
      let name = "Bảo Trần";
      try { const info = await api.getUserInfo(uid); if (info?.[uid]?.name) name = info[uid].name; } catch (e) {}
      const fbUrl = "https://www.facebook." + "com/" + uid;
      ownerInfo.push(`👤 Tên: ${name}\n🆔 UID: ${uid}\n🔗 Link FB: ${fbUrl}`);
    }
    const profileBox = `👑 ══『 OWNER PROFILE 』══ 👑\n${ownerInfo.join("\n────────────────────\n")}`;
    if (isTagTrigger) {
      const scMsg = db.ownerShortcut?.message || "Chủ sở hữu CIBO BOT VIP!";
      const fullTagMsg = `👑 SHORTCUT OWNER\n────────────────────\n${scMsg}\n────────────────────\n${profileBox}`;
      return sendVideo(api, event.threadID, event.messageID, fullTagMsg, db.ownerShortcut?.videoUrl);
    }
    return api.sendSafe(`${profileBox}\n────────────────────\n⚜️ CIBO BOT VIP • SUPREME`, event.threadID, event.messageID);
  }
  if (!isBotAdmin) return api.sendSafe("⛔ Chỉ Owner được chỉnh!", event.threadID, event.messageID);
  if (sub === "video") {
    const vUrl = extractVideoUrl(event, args[1]);
    if (!vUrl) return api.sendSafe("⚠️ Hãy gửi video lên box rồi Reply video đó kèm lệnh !owner video!", event.threadID, event.messageID);
    db.ownerShortcut.videoUrl = vUrl; saveDB();
    return api.sendSafe("✅ Đã lưu video Shortcut cho Owner!", event.threadID, event.messageID);
  }
  if (sub === "msg" || sub === "set") {
    db.ownerShortcut.message = args.slice(1).join(" "); saveDB();
    return api.sendSafe("✅ Đã lưu lời nhắn Shortcut cho Owner!", event.threadID, event.messageID);
  }
}

async function handleShortcutHelp({ api, event, prefix }) {
  const p = prefix || "!";
  const msg = `🎬 ══『 HƯỚNG DẪN SHORTCUT 』══ 🎬
Tự động gửi Video & Lời nhắn khi bị @tag!
────────────────────
👑 DÀNH CHO OWNER (Toàn hệ thống):
• ${p}owner video <link_mp4> : Cài video riêng
• ${p}owner msg <nội dung> : Cài lời nhắn riêng
• ${p}owner : Xem Profile & Test Shortcut Owner
────────────────────
🛡️ DÀNH CHO QTV BOX (Riêng từng nhóm):
• ${p}qtv add @tag : Kích hoạt shortcut cho QTV
• ${p}qtv video @tag <link_mp4> : Cài video cho QTV
• ${p}qtv msg @tag <nội dung> : Cài lời nhắn cho QTV
• ${p}qtv list : Xem danh sách QTV có shortcut
• ${p}qtv remove @tag : Xóa shortcut của QTV
────────────────────
💡 Mẹo: Có thể Reply tin nhắn của QTV thay cho @tag!`;
  return api.sendSafe(msg, event.threadID, event.messageID);
}
