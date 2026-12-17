const axios = require("axios"), fs = require("fs"), path = require("path"), { saveDB } = require("../core/database");
const DIR = path.join(__dirname, "../data/cache"); if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true });
module.exports = { name: "shortcut", title: "Shortcut Video & Lời Nhắn", usage: ["!sc video", "!sc msg <lời nhắn>", "!sc xem", "!sc xoa"], commands: { sc: handleSc, shortcut: handleSc }, triggerTag };
function getVid(e, g, a) { const l = (a || []).find(x => /^https?:\/\//i.test(x)); if (l) return l; const v = [...(e.messageReply?.attachments || []), ...(e.attachments || [])].find(x => x && (x.type === "video" || x.type === "animated_image" || x.playableUrl || x.url)); return v ? (v.playableUrl || v.url || v.previewUrl) : (g?.lastVideoUrl || ""); }
async function sendVid(api, tid, mid, txt, url) { if (!url) return api.sendSafe(txt, tid, mid, true); const f = path.join(DIR, `sc_${Date.now()}.mp4`); try { const r = await axios.get(url, { responseType: "arraybuffer", timeout: 15000 }); fs.writeFileSync(f, Buffer.from(r.data)); await api.sendSafe({ body: txt, attachment: fs.createReadStream(f) }, tid, mid, true); } catch (_) { await api.sendSafe(`${txt}\n🎬 ${url}`, tid, mid, true); } finally { if (fs.existsSync(f)) fs.unlink(f, () => {}); } }
async function getName(api, group, uid) { if (group?.interact?.names?.[uid]) return group.interact.names[uid]; try { const u = await api.getUserInfo(uid); if (u?.[uid]?.name) return u[uid].name; } catch (_) {} return "Quản Trị Viên"; }
async function triggerTag(api, event, group, db, targetUid, isOwnerTag) {
  const data = isOwnerTag ? db.ownerShortcut : group.qtvList?.[targetUid];
  if (!data || (!data.videoUrl && !data.message)) return false;
  const name = isOwnerTag ? await getName(api, group, targetUid) : (data.name || await getName(api, group, targetUid));
  const body = isOwnerTag
    ? `👑 ══『 SHORTCUT OWNER 』══ 👑\n💬 ${data.message || "Chủ sở hữu CIBO BOT VIP!"}\n────────────────────\n👤 Tên: ${name}\n🆔 UID: ${targetUid}\n🔗 Link FB: ${"https://www.facebook." + "com/" + targetUid}`
    : `🛡️ ══『 SHORTCUT QTV 』══ 🛡️\n👤 QTV: ${name}\n💬 ${data.message || "Quản trị viên nhóm!"}`;
  await sendVid(api, event.threadID, event.messageID, body, data.videoUrl);
  return true;
}
async function handleSc({ api, event, args, isStaff, isBotAdmin, group, db }) {
  const { threadID: t, messageID: m, mentions } = event, sub = (args[0] || "").toLowerCase(), tag = Object.keys(mentions || {});
  if (!sub || sub === "help") return api.sendSafe("🎬 ══『 CÀI ĐẶT SHORTCUT (!sc) 』══ 🎬\n• Reply video + !sc video : Cài Video\n• !sc msg <lời nhắn> : Cài Lời nhắn\n• !sc xem : Xem Shortcut đang cài\n• !sc xoa : Xóa Shortcut của bạn", t, m, true);
  if (!isStaff && !isBotAdmin) return api.sendSafe("⛔ Chỉ QTV nhóm hoặc Owner mới được cài Shortcut!", t, m, true);
  if (!group.qtvList) group.qtvList = {};
  const targetUid = String((isBotAdmin && tag[0]) ? tag[0] : event.senderID);
  const targetIsOwner = (db.config?.owners || []).includes(targetUid);
  if (sub === "xoa" || sub === "del") { if (targetIsOwner) db.ownerShortcut = { videoUrl: "", message: "" }; else delete group.qtvList[targetUid]; saveDB(); return api.sendSafe("🗑️ Đã xóa Shortcut thành công!", t, m, true); }
  if (sub === "xem" || sub === "view") { const d = targetIsOwner ? db.ownerShortcut : group.qtvList[targetUid]; if (!d || (!d.videoUrl && !d.message)) return api.sendSafe("ℹ️ Bạn chưa cài Shortcut nào!", t, m, true); return sendVid(api, t, m, `📋 SHORTCUT CỦA BẠN:\n💬 Lời nhắn: ${d.message || "(Chưa có)"}\n🎬 Video: ${d.videoUrl ? "Đã cài ✅" : "Chưa có ❌"}`, d.videoUrl); }
  if (sub === "video") { const u = getVid(event, group, args); if (!u) return api.sendSafe("⚠️ Hãy Reply một video (hoặc gửi video lên box) rồi gõ !sc video!", t, m, true); if (targetIsOwner) { if (!db.ownerShortcut) db.ownerShortcut = {}; db.ownerShortcut.videoUrl = u; } else { if (!group.qtvList[targetUid]) group.qtvList[targetUid] = { name: await getName(api, group, targetUid), message: "" }; group.qtvList[targetUid].videoUrl = u; } saveDB(); return api.sendSafe("🎬 Đã lưu Video Shortcut thành công (không tự gỡ)!", t, m, true); }
  if (sub === "msg") { const txt = args.slice(1).filter(a => !a.startsWith("@")).join(" "); if (!txt) return api.sendSafe("⚠️ Nhập nội dung lời nhắn! Ví dụ: !sc msg Có việc gì gấp inbox nhé!", t, m, true); if (targetIsOwner) { if (!db.ownerShortcut) db.ownerShortcut = {}; db.ownerShortcut.message = txt; } else { if (!group.qtvList[targetUid]) group.qtvList[targetUid] = { name: await getName(api, group, targetUid), videoUrl: "" }; group.qtvList[targetUid].message = txt; } saveDB(); return api.sendSafe("📝 Đã lưu Lời nhắn Shortcut thành công (không tự gỡ)!", t, m, true); }
}
