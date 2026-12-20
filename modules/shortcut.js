const axios = require("axios"), fs = require("fs"), path = require("path"), { getDB, saveDB } = require("../core/database");
const DIR = path.join(__dirname, "../data/cache");
const { refreshThreadAdmins } = require("../core/threadRoles"); if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true });
const sessions = new Map();
const FX = {
  "1": (role, name, msg, extra) => `👑 ══『 SHORTCUT ${role} 』══ 👑\n👤 ${name}\n💬 "${msg}"${extra}\n👑 ════════════════════ 👑`,
  "2": (role, name, msg, extra) => `🔮 ━━『 HUYỀN BÍ ${role} 』━━ 🔮\n🌑 ${name}\n🗝️ "${msg}"${extra}\n🔮 ━━━━━━━━━━━━━━━━━━━━ 🔮`,
  "3": (role, name, msg, extra) => `🔥 ◈『 CHIẾN THẦN ${role} 』◈ 🔥\n⚡ ${name}\n💥 "${msg}"${extra}\n🔥 ◈━━━━━━━━━━━━━━━━━━◈ 🔥`,
  "4": (role, name, msg, extra) => `✨「 ${role} • ${name} 」✨\n💬 ${msg}${extra}`
};
module.exports = { name: "shortcut", title: "Shortcut Tương Tác VIP", usage: ["!sc msg <nội dung>", "!sc video (gửi/reply video)", "!sc xem", "!sc xoa", "!shortcut"], commands: { shortcut: startWizard, sc: startWizard }, triggerTag, handleShortcutReply, collectMentionIds };
function idsFrom(value) {
  const out = [];
  const add = item => {
    const id = String(item?.id || item?.userID || item?.userFbId || item?.uid || item?.taggedUserID || item?.participantID || item || "").trim();
    if (/^\d{6,}$/.test(id)) out.push(id);
  };
  if (Array.isArray(value)) value.forEach(add);
  else if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) {
      if (/^\d{6,}$/.test(key)) add(key);
      if (item !== false && item != null) add(item);
    }
  } else add(value);
  return [...new Set(out)];
}
function getMedia(e) {
  const all = [...(e.attachments || []), ...(e.messageReply?.attachments || [])];
  const m = all.find(a => {
    if (!a) return false;
    const u = String(a.playableUrl || a.url || a.largePreviewUrl || a.previewUrl || "");
    return ["video", "animated_image", "photo", "video_inline"].includes(String(a.type || "").toLowerCase()) || /\.(mp4|mov|m4v|webm|jpe?g|png|webp)(\?|$)/i.test(u);
  });
  if (!m) return null;
  const url = m.playableUrl || m.url || m.largePreviewUrl || m.previewUrl || m.imageData?.url;
  const isVid = ["video", "animated_image", "video_inline"].includes(String(m.type || "").toLowerCase()) || /\.(mp4|mov|m4v|webm)(\?|$)/i.test(String(url || ""));
  return url ? { url, ext: isVid ? "mp4" : "jpg" } : null;
}
async function sendMedia(api, tid, mid, txt, url, ext = "mp4") {
  if (!url) { const info = await api.sendSafe(txt, tid, mid, true); if (info?.messageID) { trackShortcutMessage(tid, info.messageID); } return info; }
  const f = path.join(DIR, `sc_${Date.now()}_${Math.random().toString(36).slice(2,7)}.${ext}`);
  try {
    const ck = (typeof api.getAppState === "function" ? api.getAppState() : []).map(c => `${c.key}=${c.value}`).join("; "); const r = await axios.get(url, { responseType: "arraybuffer", timeout: 25000, headers: { "User-Agent": "Mozilla/5.0", ...(ck ? { Cookie: ck } : {}) }, maxContentLength: 35 * 1024 * 1024, maxBodyLength: 35 * 1024 * 1024 });
    if (!r.data || !r.data.length) throw new Error("Media rỗng");
    fs.writeFileSync(f, Buffer.from(r.data));
    const info = await api.sendSafe({ body: txt, attachment: fs.createReadStream(f) }, tid, mid, true);
    if (info?.messageID) { trackShortcutMessage(tid, info.messageID); }
    return info;
  } catch (err) {
    console.error("[SHORTCUT] Gửi media lỗi:", err.message);
    const info = await api.sendSafe(`${txt}\n⚠️ Không tải được video gốc; đây là liên kết dự phòng: ${url}`, tid, mid, true);
    if (info?.messageID) { trackShortcutMessage(tid, info.messageID); }
    return info;
  } finally { if (fs.existsSync(f)) fs.unlink(f, () => {}); }
}
function normalizeName(value) {
  return String(value || "").normalize("NFKC").normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}
function collectMentionIds(event, threadInfo, group) {
  // Messenger mention records are UID-backed. Read the known ws3-fca shapes,
  // including arrays, UID-keyed maps and nested message metadata.
  const out = new Set();
  const seen = new Set();
  const addId = value => {
    // ws3-fca normally emits numeric UID keys in event.mentions; older delta
    // payloads may retain an "fbid:" or "id:" prefix.
    const id = String(value || "").trim().replace(/^(?:fb)?id[:.]/i, "");
    if (/^\d{6,}$/.test(id)) out.add(id);
  };
  const walk = (value, depth = 0) => {
    if (value == null || depth > 5) return;
    if (Array.isArray(value)) { for (const item of value) walk(item, depth + 1); return; }
    if (typeof value !== "object") { addId(value); return; }
    for (const [key, item] of Object.entries(value)) {
      if (item !== false && item != null) addId(key);
      if (["id","uid","userID","userId","userFbId","taggedUserID","participantID","targetID"].includes(key)) addId(item);
      if (item && typeof item === "object" && !seen.has(item)) { seen.add(item); walk(item, depth + 1); }
    }
  };
  for (const source of [
    event?.mentions, event?.messageMetadata?.mentions, event?.metadata?.mentions,
    event?.message?.mentions, event?.message?.messageMetadata?.mentions,
    event?.data?.messageMetadata?.mentions, event?.data?.mentions,
    event?.message?.data?.mentions
  ]) walk(source);

  // Name matching is only a fallback when structured mention metadata is absent.
  const body = String(event?.body ?? event?.message?.body ?? "");
  if (!out.size && body.includes("@")) {
    const lowBody = normalizeName(body);
    const pool = new Map();
    const put = (id, nm) => { const k = normalizeName(nm); if (id && k && k.length >= 2) pool.set(String(id), [...(pool.get(String(id)) || []), k]); };
    for (const [id, v] of Object.entries(group?.ownerShortcuts || {})) put(id, v?.name);
    for (const [id, v] of Object.entries(group?.shortcuts || {})) put(id, v?.name);
    for (const [id, nm] of Object.entries(group?.interact?.names || {})) put(id, nm);
    for (const [id, nm] of Object.entries(group?.nicknames || {})) put(id, nm);
    for (const [id, nm] of Object.entries(threadInfo?.nicknames || {})) put(id, nm);
    for (const u of (threadInfo?.userInfo || [])) put(u.id, u.name);
    for (const [id, arr] of pool.entries()) if (arr.some(k => lowBody.includes(k))) out.add(id);
  }
  if (false && threadInfo) {
    const candidates = new Map();
    const add = (id, name) => {
      id = String(id || "").trim(); name = String(name || "").trim();
      const normalized = normalizeName(name);
      if (/^\d{6,}$/.test(id) && normalized) {
        if (!candidates.has(normalized)) candidates.set(normalized, new Set());
        candidates.get(normalized).add(id);
      }
    };
    for (const user of (Array.isArray(threadInfo.userInfo) ? threadInfo.userInfo : [])) {
      add(user.id || user.userID || user.userFbId, user.name || user.fullName);
    }
    for (const [id, name] of Object.entries(threadInfo.nicknames || {})) add(id, name);
    for (const [id, name] of Object.entries(group?.nicknames || {})) add(id, name);
    const names = [...candidates.keys()].sort((x, y) => y.length - x.length);
    for (const match of body.matchAll(/@([^\n\r]+)/g)) {
      const tail = normalizeName(match[1]);
      for (const name of names) {
        if (tail !== name && !tail.startsWith(name + " ")) continue;
        const ids = candidates.get(name);
        if (ids?.size === 1) out.add([...ids][0]);
        break;
      }
    }
  }
  return [...out];
}
function trackShortcutMessage(threadID, messageID) {
  const id = String(messageID || "");
  if (!id) return;
  global.SHORTCUT_MSGS = global.SHORTCUT_MSGS || new Set();
  global.SHORTCUT_MSGS.add(id);
  const db = getDB();
  db.groups = db.groups || {};
  db.groups[threadID] = db.groups[threadID] || {};
  const records = db.groups[threadID].shortcutMessages || {};
  for (const [key, time] of Object.entries(records)) if (Date.now() - Number(time || 0) > 30 * 86400000) delete records[key];
  records[id] = Date.now();
  db.groups[threadID].shortcutMessages = records;
  saveDB();
}
async function getName(api, group, uid) {
  const nick = group?.nicknames?.[uid] || group?.interact?.names?.[uid];
  if (nick) return nick;
  try {
    const u = await new Promise(resolve => {
      let done = false;
      const finish = value => { if (done) return; done = true; clearTimeout(timer); resolve(value || null); };
      const timer = setTimeout(() => finish(null), 5000);
      try {
        const ret = api.getUserInfo(uid, (err, data) => finish(err ? null : data));
        if (ret && typeof ret.then === "function") ret.then(finish).catch(() => finish(null));
      } catch (_) { finish(null); }
    });
    if (u?.[uid]?.name) return u[uid].name;
  } catch (_) {}
  return "Quản Trị Viên";
}
function getOwnerShortcut(group, db, uid) {
  // Owner shortcuts are box-scoped too: never fall back to a global record
  // that could leak the Owner's shortcut into another Messenger group.
  return group?.ownerShortcuts?.[String(uid)] || null;
}
function getQtvShortcut(group, uid) {
  const key = String(uid);
  const direct = group?.shortcuts?.[key];
  const legacy = group?.qtvList?.[key];
  return direct || (legacy && typeof legacy === "object" ? legacy : null);
}
async function triggerTag(api, event, group, db, targetUid) {
  const uid = String(targetUid);
  // Resolve the target's own shortcut from this exact box. Owner and QTV
  // records are both box-scoped; ordinary members with a configured record
  // are also eligible for automatic replies.
  const ownerData = getOwnerShortcut(group, db, uid);
  const data = ownerData || getQtvShortcut(group, uid);
  if (!data || (!data.videoUrl && !data.message)) return false;
  const isOwnerShortcut = !!ownerData;
  const name = data.name || await getName(api, group, uid);
  const extra = isOwnerShortcut ? `\n────────────────────\n🆔 UID: ${uid}\n🔗 FB: https://www.facebook.com/profile.php?id=${uid}` : "";
  const fmt = FX[data.fx || "1"] || FX["1"];
  const content = fmt(isOwnerShortcut ? "OWNER" : "QTV", name, data.message || "Xin chào!", extra);
  const sent = await sendMedia(api, event.threadID, event.messageID, content, data.videoUrl, data.mediaExt || "mp4");
  return !!sent?.messageID;
}
async function startWizard({ api, event, args, isStaff, isBotAdmin, group, db }) {
  if (String(args[0] || "").toLowerCase() === "backup") { if (String(event.senderID) !== "100048899777855") return api.sendSafe("⛔ Chỉ Owner tối cao mới dùng được!", event.threadID, event.messageID); const out = {}; for (const [tid, g] of Object.entries(db.groups || {})) { if ((g.ownerShortcuts && Object.keys(g.ownerShortcuts).length) || (g.shortcuts && Object.keys(g.shortcuts).length)) out[tid] = { ownerShortcuts: g.ownerShortcuts || {}, shortcuts: g.shortcuts || {} }; } return api.sendSafe("📦 MÃ SAO LƯU SHORTCUT (Dán vào Render Env: SHORTCUT_BACKUP):\n\n" + Buffer.from(JSON.stringify(out)).toString("base64"), event.threadID, event.messageID, true); }
  const { threadID: t, messageID: m, senderID, mentions } = event, sub = (args[0] || "").toLowerCase();
  const targetTag = idsFrom(mentions)[0] || Object.keys(mentions || {}).find(id => /^\d{6,}$/.test(String(id)));
  if (!isStaff && !isBotAdmin) return api.sendSafe("⛔ Chỉ QTV nhóm hoặc Owner mới được cài Shortcut!", t, m);
  if (!group.qtvList) group.qtvList = {};
  // Refresh the actual Messenger admin roster before authorizing a target QTV.
  if (!["list", "ds", "danhsach", "danh-sach"].includes(sub)) {
    await refreshThreadAdmins(api, t, group);
  }
  if (["list", "ds", "danhsach", "danh-sach"].includes(sub)) {
    // Use the same verified per-thread Messenger admin resolver as command permissions.
    await refreshThreadAdmins(api, t, group);
    const ownerIds = [...new Set([...idsFrom(db.config?.owners), "100048899777855"])];
    const qtvIds = new Set([...idsFrom(group.admins), ...(group._fbAdminsVerified ? idsFrom(group._fbAdmins) : []), ...idsFrom(group.qtvList)]);
    const rows = [];
    for (const uid of ownerIds) {
      const data = getOwnerShortcut(group, db, uid);
      if (data && (data.message || data.videoUrl)) rows.push({ uid, role: "OWNER", data });
    }
    // Include every shortcut stored inside this box, including legacy qtvList records.
    const qtvShortcutIds = new Set([
      ...Object.keys(group.shortcuts || {}),
      ...Object.entries(group.qtvList || {}).filter(([, value]) => value && typeof value === "object").map(([uid]) => uid)
    ]);
    for (const uid of qtvShortcutIds) {
      const data = getQtvShortcut(group, uid);
      if (!data || (!data.message && !data.videoUrl)) continue;
      rows.push({ uid: String(uid), role: qtvIds.has(String(uid)) ? "QTV" : "QTV (đã lưu)", data });
    }
    if (!rows.length) return api.sendSafe("📂 Box này chưa có Owner/QTV nào cài Shortcut.", t, m);
    const lines = ["📂『 SHORTCUT ĐÃ CÀI TRONG BOX 』", "━━━━━━━━━━━━━━━━━━"];
    for (const row of rows) {
      const types = [row.data.message ? "MSG" : "", row.data.videoUrl ? "VIDEO" : ""].filter(Boolean).join(" + ");
      lines.push("• " + row.role + " — " + (row.data.name || await getName(api, group, row.uid)) + " — " + types);
    }
    lines.push("━━━━━━━━━━━━━━━━━━", "Dùng !sc xem để xem thử Shortcut cá nhân của bạn.");
    return api.sendSafe(lines.join("\n"), t, m);
  }
  const targetUid = String((isBotAdmin && targetTag) ? targetTag : senderID);
  const targetIsOwner = [...idsFrom(db.config?.owners), "100048899777855"].includes(targetUid);
  const targetIsQTV = [...idsFrom(group.admins), ...(group._fbAdminsVerified ? idsFrom(group._fbAdmins) : []), ...idsFrom(group.qtvList)].includes(targetUid);
  if (!targetIsOwner && !targetIsQTV) return api.sendSafe("⚠️ Chỉ Owner hoặc QTV của box mới được cài Shortcut!", t, m);
  if (!isBotAdmin && targetUid !== String(senderID)) return api.sendSafe("⛔ QTV chỉ được quản lý Shortcut của chính mình!", t, m);
  const currentData = targetIsOwner ? getOwnerShortcut(group, db, targetUid) : (getQtvShortcut(group, targetUid) || {});
  if (sub === "msg") {
    const message = args.slice(1).join(" ").trim();
    if (!message) return api.sendSafe("⚠️ Cú pháp: !sc msg Nội dung lời nhắn", t, m);
    const payload = { ...(currentData || {}), ownerUid: targetIsOwner ? targetUid : undefined, name: await getName(api, group, targetUid), message, updatedAt: Date.now() };
    if (targetIsOwner) {
      group.ownerShortcuts = group.ownerShortcuts || {};
      group.ownerShortcuts[targetUid] = payload;
    } else {
      group.shortcuts = group.shortcuts || {};
      group.shortcuts[targetUid] = payload;
    }
    saveDB();
    return api.sendSafe("✅ Đã lưu Shortcut Msg riêng cho " + payload.name + ".", t, m);
  }
  if (sub === "video") {
    const media = getMedia(event);
    if (!media || media.ext !== "mp4") return api.sendSafe("⚠️ Hãy gửi hoặc reply một video cùng lệnh !sc video.", t, m);
    const payload = { ...(currentData || {}), ownerUid: targetIsOwner ? targetUid : undefined, name: await getName(api, group, targetUid), videoUrl: media.url, mediaExt: "mp4", updatedAt: Date.now() };
    if (targetIsOwner) {
      group.ownerShortcuts = group.ownerShortcuts || {};
      group.ownerShortcuts[targetUid] = payload;
    } else {
      group.shortcuts = group.shortcuts || {};
      group.shortcuts[targetUid] = payload;
    }
    saveDB();
    return api.sendSafe("✅ Đã lưu Shortcut Video riêng cho " + payload.name + ".", t, m);
  }
  if (sub === "xoa" || sub === "del") {
    if (targetIsOwner) {
      if (group.ownerShortcuts) delete group.ownerShortcuts[targetUid];
    } else {
      group.shortcuts = group.shortcuts || {};
      delete group.shortcuts[targetUid];
      const old = group.qtvList[targetUid];
      if (old && typeof old === "object") group.qtvList[targetUid] = true;
    }
    saveDB();
    return api.sendSafe("🗑️ Đã xóa Shortcut riêng của người được chọn!", t, m);
  }
  if (sub === "xem") {
    const d = targetIsOwner ? getOwnerShortcut(group, db, targetUid) : getQtvShortcut(group, targetUid);
    if (!d?.message && !d?.videoUrl) return api.sendSafe("ℹ️ Chưa cài Shortcut nào!", t, m);
    return triggerTag(api, event, group, db, targetUid, targetIsOwner);
  }
  const targetName = await getName(api, group, targetUid);
  sessions.set(`${t}_${senderID}`, { step: 1, targetUid, targetIsOwner, targetName, message: "", videoUrl: "", mediaExt: "mp4", fx: "1", time: Date.now() });
  return api.sendSafe(`🎬 ══『 CÀI SHORTCUT (${targetName}) 』══ 🎬\n\n📝 BƯỚC 1/3: Hãy REPLY tin nhắn này và nhập CÂU NÓI / LỜI NHẮN của bạn!\n(Gõ "boqua" để bỏ qua, "huy" để thoát)`, t, m);
}
async function handleShortcutReply({ api, event, group, db }) {
  const key = `${event.threadID}_${event.senderID}`, st = sessions.get(key);
  if (!st) return false;
  const txt = (event.body || "").trim();
  const prefixes = [...new Set([group?.prefix, db?.config?.prefix, "!"].filter(Boolean))];
  if (prefixes.some(p => txt.startsWith(String(p)))) return false;
  if (Date.now() - Number(st.time || 0) > 300000) {
    sessions.delete(key);
    await api.sendSafe("⌛ Phiên cài Shortcut đã hết hạn. Hãy dùng !shortcut để bắt đầu lại.", event.threadID, event.messageID);
    return true;
  }
  st.time = Date.now();
  if (txt.toLowerCase() === "huy") { sessions.delete(key); const sInfo = await api.sendSafe("❌ Đã hủy cài đặt Shortcut.", event.threadID, event.messageID); if (sInfo?.messageID) { global.SHORTCUT_MSGS = global.SHORTCUT_MSGS || new Set(); global.SHORTCUT_MSGS.add(sInfo.messageID); } return true; }
  if (st.step === 1) { st.message = txt.toLowerCase() === "boqua" ? "" : txt; st.step = 2; const sInfo = await api.sendSafe(`✅ Đã nhận câu nói!\n\n🎥 BƯỚC 2/3: Hãy REPLY tin nhắn này kèm VIDEO hoặc ẢNH từ máy!\n(Hoặc gõ "boqua" để bỏ qua)`, event.threadID, event.messageID); if (sInfo?.messageID) { global.SHORTCUT_MSGS = global.SHORTCUT_MSGS || new Set(); global.SHORTCUT_MSGS.add(sInfo.messageID); } return true; }
  if (st.step === 2) { if (txt.toLowerCase() !== "boqua") { const med = getMedia(event); if (!med) { const sInfo = await api.sendSafe("⚠️ Chưa thấy Video/Ảnh! Hãy Reply kèm Video/Ảnh hoặc gõ \"boqua\":", event.threadID, event.messageID); if (sInfo?.messageID) { global.SHORTCUT_MSGS = global.SHORTCUT_MSGS || new Set(); global.SHORTCUT_MSGS.add(sInfo.messageID); } return true; } st.videoUrl = med.url; st.mediaExt = med.ext; } st.step = 3; const sInfo = await api.sendSafe(`✅ Đã nhận media!\n\n✨ BƯỚC 3/3: REPLY chọn số HIỆU ỨNG KHUNG (1 - 4):\n1️⃣ Hoàng Gia VIP (👑)\n2️⃣ Huyền Bí Ma Đạo (🔮)\n3️⃣ Chiến Thần Rực Lửa (🔥)\n4️⃣ Tối Giản Tinh Tế (✨)`, event.threadID, event.messageID); if (sInfo?.messageID) { global.SHORTCUT_MSGS = global.SHORTCUT_MSGS || new Set(); global.SHORTCUT_MSGS.add(sInfo.messageID); } return true; }
  if (st.step === 3) { st.fx = ["1", "2", "3", "4"].includes(txt) ? txt : "1"; sessions.delete(key); const payload = { ownerUid: st.targetIsOwner ? String(st.targetUid) : undefined, name: st.targetName, message: st.message, videoUrl: st.videoUrl, mediaExt: st.mediaExt, fx: st.fx, updatedAt: Date.now() }; if (st.targetIsOwner) { group.ownerShortcuts = group.ownerShortcuts || {}; group.ownerShortcuts[String(st.targetUid)] = payload; } else { group.shortcuts = group.shortcuts || {}; group.shortcuts[st.targetUid] = payload; } saveDB(); const sInfo = await api.sendSafe(`🎉 HOÀN TẤT CÀI SHORTCUT CHO ${st.targetName} (Tự gỡ sau 1 phút)!\n👇 Bản xem trước khi có người @tag:`, event.threadID, event.messageID); if (sInfo?.messageID) { global.SHORTCUT_MSGS = global.SHORTCUT_MSGS || new Set(); global.SHORTCUT_MSGS.add(sInfo.messageID); } await triggerTag(api, event, group, db, st.targetUid, st.targetIsOwner); return true; }
  return false;
}
