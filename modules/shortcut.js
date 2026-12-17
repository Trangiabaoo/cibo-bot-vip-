const axios = require("axios"), fs = require("fs"), path = require("path"), { saveDB } = require("../core/database");
const DIR = path.join(__dirname, "../data/cache"); if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true });
module.exports = { name: "shortcut", title: "Shortcut QTV & Owner", usage: ["!shortcut", "!owner", "!owner video", "!owner msg <nd>", "!qtv add @tag", "!qtv video @tag", "!qtv msg @tag <nd>"], commands: { shortcut: help, qtv, owner } };
function getVid(e, g, a) { const l = (a || []).find(x => /^https?:\/\//i.test(x)); if (l) return l; const v = [...(e.attachments || []), ...(e.messageReply?.attachments || [])].find(x => x && (x.type === "video" || x.type === "animated_image" || x.playableUrl || x.url)); return v ? (v.playableUrl || v.url || v.previewUrl) : (g?.lastVideoUrl || ""); }
async function sendVid(api, tid, mid, txt, url) { if (!url) return api.sendSafe(txt, tid, mid, true); const f = path.join(DIR, `v_${Date.now()}.mp4`); try { const r = await axios.get(url, { responseType: "arraybuffer", timeout: 15000 }); fs.writeFileSync(f, Buffer.from(r.data)); await api.sendSafe({ body: txt, attachment: fs.createReadStream(f) }, tid, mid, true); } catch (_) { await api.sendSafe(`${txt}\n🎬 ${url}`, tid, mid, true); } finally { if (fs.existsSync(f)) fs.unlink(f, () => {}); } }
async function qtv({ api, event, args, prefix, isStaff, group }) {
  const { threadID: t, messageID: m, mentions } = event, s = (args[0] || "").toLowerCase(), tag = Object.keys(mentions || {});
  if (!group.qtvList) group.qtvList = {};
  if (!s || (s.startsWith("@") && tag.length)) {
    const e = Object.entries(group.qtvList); if (!e.length) return api.sendSafe(`ℹ️ Chưa cài QTV. Dùng: ${prefix}qtv add @tag`, t, m);
    if (tag.length && group.qtvList[tag[0]]) { const q = group.qtvList[tag[0]]; return sendVid(api, t, m, `🎬 QTV: ${q.name}\n────────────\n${q.message}`, q.videoUrl); }
    for (const [, q] of e) await sendVid(api, t, m, `🎬 QTV: ${q.name}\n────────────\n${q.message}`, q.videoUrl); return;
  }
  if (s === "list") { const e = Object.entries(group.qtvList); return api.sendSafe(e.length ? e.map(([id, q], i) => `${i + 1}. ${q.name} (${q.videoUrl ? "✅" : "❌"})`).join("\n") : "📋 Trống.", t, m); }
  if (!isStaff) return api.sendSafe("⛔ Chỉ QTV/Owner!", t, m);
  if (!tag.length) return api.sendSafe("⚠️ Hãy @tag QTV!", t, m);
  const uid = tag[0];
  if (s === "add") { const n = (mentions[uid] || "QTV").replace(/^@/, ""); group.qtvList[uid] = { name: n, videoUrl: "", message: `Xin chào! Tôi là ${n} - QTV nhóm.` }; saveDB(); return api.sendSafe(`✅ Đã thêm QTV ${n}!`, t, m); }
  if (s === "remove" || s === "del") { delete group.qtvList[uid]; saveDB(); return api.sendSafe("🗑️ Đã xóa QTV!", t, m); }
  if (!group.qtvList[uid]) return api.sendSafe(`❌ Dùng ${prefix}qtv add @tag trước!`, t, m);
  if (s === "video") { const u = getVid(event, group, args); if (!u) return api.sendSafe("⚠️ Gửi video lên box rồi gõ !qtv video @tag!", t, m); group.qtvList[uid].videoUrl = u; saveDB(); return api.sendSafe("🎬 Đã lưu video QTV!", t, m); }
  if (s === "msg" || s === "set") { const x = args.slice(1).filter(a => !a.startsWith("@")).join(" "); group.qtvList[uid].message = x || group.qtvList[uid].message; saveDB(); return api.sendSafe("📝 Đã lưu lời nhắn QTV!", t, m); }
}
async function owner({ api, event, args, isBotAdmin, isTagTrigger, db, group }) {
  const s = (args[0] || "").toLowerCase();
  if (!s) {
    let info = [];
    for (const uid of (db.config.owners || [])) {
      let n = "Bảo Trần"; try { const u = await api.getUserInfo(uid); if (u?.[uid]?.name) n = u[uid].name; } catch (_) {}
      info.push(`👤 Tên: ${n}\n🆔 UID: ${uid}\n🔗 Link FB: ${"https://www.facebook." + "com/" + uid}`);
    }
    const box = `👑 ══『 OWNER PROFILE 』══ 👑\n${info.join("\n────────────\n")}`;
    if (isTagTrigger) return sendVid(api, event.threadID, event.messageID, `👑 SHORTCUT OWNER\n────────────\n${db.ownerShortcut?.message || "Chủ sở hữu CIBO BOT VIP!"}\n────────────\n${box}`, db.ownerShortcut?.videoUrl);
    return api.sendSafe(`${box}\n────────────\n⚜️ CIBO BOT VIP • SUPREME`, event.threadID, event.messageID, true);
  }
  if (!isBotAdmin) return api.sendSafe("⛔ Chỉ Owner!", event.threadID, event.messageID);
  if (s === "video") { const u = getVid(event, group, args); if (!u) return api.sendSafe("⚠️ Gửi video lên box rồi gõ !owner video!", event.threadID, event.messageID); db.ownerShortcut.videoUrl = u; saveDB(); return api.sendSafe("🎬 Đã lưu video Owner!", event.threadID, event.messageID); }
  if (s === "msg" || s === "set") { db.ownerShortcut.message = args.slice(1).join(" "); saveDB(); return api.sendSafe("📝 Đã lưu lời nhắn Owner!", event.threadID, event.messageID); }
}
async function help({ api, event, prefix }) {
  const p = prefix || "!";
  return api.sendSafe(`🎬 ══『 HƯỚNG DẪN SHORTCUT 』══ 🎬\n👑 OWNER:\n• Gửi video lên box -> gõ ${p}owner video\n• ${p}owner msg <nd> | ${p}owner : Profile\n🛡️ QTV BOX:\n• ${p}qtv add @tag | ${p}qtv list | ${p}qtv del @tag\n• Gửi video lên box -> gõ ${p}qtv video @tag\n• ${p}qtv msg @tag <nd>`, event.threadID, event.messageID);
}
