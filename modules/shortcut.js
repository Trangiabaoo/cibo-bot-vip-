const axios = require("axios"), fs = require("fs"), path = require("path"), { saveDB } = require("../core/database");
const DIR = path.join(__dirname, "../data/cache"); if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true });
module.exports = { name: "shortcut", title: "Shortcut QTV & Owner", usage: ["!shortcut", "!owner", "!owner video", "!owner msg <nd>", "!qtv video", "!qtv msg <nd>", "!qtv list"], commands: { shortcut: help, qtv, owner } };
function getVid(e, g, a) { const l = (a || []).find(x => /^https?:\/\//i.test(x)); if (l) return l; const v = [...(e.attachments || []), ...(e.messageReply?.attachments || [])].find(x => x && (x.type === "video" || x.type === "animated_image" || x.playableUrl || x.url)); return v ? (v.playableUrl || v.url || v.previewUrl) : (g?.lastVideoUrl || ""); }
async function sendVid(api, tid, mid, txt, url) { if (!url) return api.sendSafe(txt, tid, mid, true); const f = path.join(DIR, `v_${Date.now()}.mp4`); try { const r = await axios.get(url, { responseType: "arraybuffer", timeout: 15000 }); fs.writeFileSync(f, Buffer.from(r.data)); await api.sendSafe({ body: txt, attachment: fs.createReadStream(f) }, tid, mid, true); } catch (_) { await api.sendSafe(`${txt}\n🎬 ${url}`, tid, mid, true); } finally { if (fs.existsSync(f)) fs.unlink(f, () => {}); } }
async function getFbName(api, group, uid) { if (group?.interact?.names?.[uid]) return group.interact.names[uid]; try { const u = await api.getUserInfo(uid); if (u?.[uid]?.name) return u[uid].name; } catch (_) {} return "Quản Trị Viên"; }
async function qtv({ api, event, args, isStaff, group, isTagTrigger, targetQtvId }) {
  const { threadID: t, messageID: m, mentions } = event, s = (args[0] || "").toLowerCase(), tag = Object.keys(mentions || {});
  if (!group.qtvList) group.qtvList = {};
  if (isTagTrigger && targetQtvId && group.qtvList[targetQtvId]) {
    const q = group.qtvList[targetQtvId];
    return sendVid(api, t, m, `🛡️ SHORTCUT QTV: ${q.name}\n────────────\n${q.message || "Quản trị viên nhóm!"}`, q.videoUrl);
  }
  if (!s) { const e = Object.entries(group.qtvList); return api.sendSafe(e.length ? e.map(([id, q], i) => `${i + 1}. ${q.name} (${q.videoUrl ? "✅" : "❌"})`).join("\n") : "📋 QTV dùng: !qtv video hoặc !qtv msg <ghi chú>", t, m, true); }
  if (s === "list") { const e = Object.entries(group.qtvList); return api.sendSafe(e.length ? e.map(([id, q], i) => `${i + 1}. ${q.name} (${id})`).join("\n") : "📋 Trống.", t, m, true); }
  if (!isStaff) return api.sendSafe("⛔ Chỉ QTV nhóm hoặc Owner!", t, m);
  if (s === "remove" || s === "del") { delete group.qtvList[tag[0] || String(event.senderID)]; saveDB(); return api.sendSafe("🗑️ Đã xóa Shortcut QTV!", t, m, true); }
  const uid = String(tag[0] || event.senderID);
  if (!group.qtvList[uid]) { const n = await getFbName(api, group, uid); group.qtvList[uid] = { name: n, videoUrl: "", message: `Xin chào! Tôi là ${n} - QTV nhóm.` }; }
  if (s === "video") { const u = getVid(event, group, args); if (!u) return api.sendSafe("⚠️ Gửi video lên box rồi gõ !qtv video!", t, m); group.qtvList[uid].videoUrl = u; saveDB(); return api.sendSafe(`🎬 Đã lưu video QTV ${group.qtvList[uid].name}!`, t, m); }
  if (s === "msg" || s === "set") { const x = args.slice(1).filter(a => !a.startsWith("@")).join(" "); if (!x) return api.sendSafe("⚠️ Nhập ghi chú!", t, m); group.qtvList[uid].message = x; saveDB(); return api.sendSafe(`📝 Đã lưu ghi chú QTV ${group.qtvList[uid].name}!`, t, m); }
}
async function owner({ api, event, args, isBotAdmin, isTagTrigger, db, group }) {
  const s = (args[0] || "").toLowerCase();
  if (!s) {
    let info = [];
    for (const uid of (db.config.owners || [])) { const n = await getFbName(api, group, uid); info.push(`👤 Tên: ${n}\n🆔 UID: ${uid}\n🔗 Link FB: ${"https://www.facebook." + "com/" + uid}`); }
    const box = `👑 ══『 OWNER PROFILE 』══ 👑\n${info.join("\n────────────\n")}`;
    if (isTagTrigger) return sendVid(api, event.threadID, event.messageID, `👑 SHORTCUT OWNER\n────────────\n${db.ownerShortcut?.message || "Chủ sở hữu CIBO BOT VIP!"}\n────────────\n${box}`, db.ownerShortcut?.videoUrl);
    return api.sendSafe(`${box}\n────────────\n⚜️ CIBO BOT VIP • SUPREME`, event.threadID, event.messageID, true);
  }
  if (!isBotAdmin) return api.sendSafe("⛔ Chỉ Owner!", event.threadID, event.messageID);
  if (s === "video") { const u = getVid(event, group, args); if (!u) return api.sendSafe("⚠️ Gửi video lên box rồi gõ !owner video!", event.threadID, event.messageID); db.ownerShortcut.videoUrl = u; saveDB(); return api.sendSafe("🎬 Đã lưu video Owner!", event.threadID, event.messageID); }
  if (s === "msg" || s === "set") { db.ownerShortcut.message = args.slice(1).join(" "); saveDB(); return api.sendSafe("📝 Đã lưu ghi chú Owner!", event.threadID, event.messageID); }
}
async function help({ api, event, prefix }) {
  const p = prefix || "!";
  return api.sendSafe(`🎬 ══『 HƯỚNG DẪN SHORTCUT 』══ 🎬\n👑 OWNER: Gửi video -> ${p}owner video | ${p}owner msg <ghi chú> | ${p}owner\n🛡️ QTV: Gửi video -> ${p}qtv video | ${p}qtv msg <ghi chú> | ${p}qtv del`, event.threadID, event.messageID, true);
}
