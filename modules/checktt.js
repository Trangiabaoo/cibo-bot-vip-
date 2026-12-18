const moment = require("moment-timezone");
const { saveDB } = require("../core/database");
const pendingResets = new Map();
module.exports = {
  name: "checktt", title: "Tương Tác & Profile",
  usage: ["!check [day/week/month/all]", "!profile [@tag]"],
  commands: {
    check: c => go(c, "all"), checkall: c => show(c, "all"),
    checkngay: c => show(c, "day"), checktuan: c => show(c, "week"),
    checkthang: c => show(c, "month"), profile: prof, resetcheck: rst, xacnhan: confirmReset, huyreset: cancelReset
  },
  trackMessage
};
function keys() { const n = moment().tz("Asia/Ho_Chi_Minh"); return { day: n.format("YYYY-MM-DD"), week: n.format("GGGG-[W]WW"), month: n.format("YYYY-MM") }; }
function trackMessage(g, id) {
  if (!g.interact) g.interact = { keys: keys(), users: {}, names: {} };
  if (!g.interact.names) g.interact.names = {};
  const c = keys(); if (!g.interact.keys) g.interact.keys = c;
  ["day", "week", "month"].forEach(k => { if (g.interact.keys[k] !== c[k]) { Object.values(g.interact.users).forEach(u => u[k] = 0); g.interact.keys[k] = c[k]; } });
  if (!g.interact.users[id]) g.interact.users[id] = { day: 0, week: 0, month: 0, all: 0 };
  const u = g.interact.users[id]; u.day++; u.week++; u.month++; u.all++; saveDB();
}
async function names(api, tid, g) {
  if (!g.interact.names) g.interact.names = {};
  try {
    const i = await new Promise(resolve => {
      let done = false;
      const finish = value => { if (!done) { done = true; clearTimeout(timer); resolve(value || null); } };
      const timer = setTimeout(() => finish(null), 5000);
      try {
        const ret = api.getThreadInfo(tid, (err, info) => finish(err ? null : info));
        if (ret && typeof ret.then === "function") ret.then(finish).catch(() => finish(null));
      } catch (_) { finish(null); }
    });
    (i?.userInfo || []).forEach(u => {
      const id = String(u.id || u.userID || "");
      if (id && u.name) g.interact.names[id] = u.name;
    });
    if (i) saveDB();
    return i;
  } catch (_) { return null; }
}
async function go(c, m) {
  const s = (c.args[0] || "").toLowerCase();
  if (["profile", "info", "me"].includes(s) || Object.keys(c.event.mentions || {}).length || c.event.messageReply) return prof(c);
  if (["day", "ngay"].includes(s)) return show(c, "day");
  if (["week", "tuan"].includes(s)) return show(c, "week");
  if (["month", "thang"].includes(s)) return show(c, "month");
  return show(c, m);
}
async function show({ api, event, group }, m) {
  const { threadID: t, messageID: mid, senderID: sid } = event;
  if (!group.interact) group.interact = { keys: keys(), users: {}, names: {} };
  const inf = await names(api, t, group); const botId = String(api.getCurrentUserID()); (inf?.userInfo || []).forEach(u => { const uid = String(u.id || u.userID || ""); if (uid && uid !== botId && !group.interact.users[uid]) group.interact.users[uid] = { day: 0, week: 0, month: 0, all: 0 }; });
  const T = { day: "TƯƠNG TÁC NGÀY", week: "TƯƠNG TÁC TUẦN", month: "TƯƠNG TÁC THÁNG", all: "TƯƠNG TÁC TỔNG" };
  const l = Object.entries(group.interact.users).map(([id, s]) => ({ id, n: group.interact.names[id] || id, c: s[m] || 0 })).sort((a, b) => b.c - a.c);
  let msg = `📊 ══『 ${T[m]} 』══ 📊\n💬 Tổng: ${l.reduce((a, b) => a + b.c, 0)} tin\n────────────────────\n`;
  l.forEach((u, i) => { msg += `${i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : i + 1 + "."} ${u.n}: ${u.c} tin\n`; });
  const r = l.findIndex(x => x.id === sid) + 1;
  msg += `────────────────────\n👤 Hạng bạn: #${r || "-"} (${(group.interact.users[sid] || {})[m] || 0} tin)\n💡 !profile [@tag/reply] xem hồ sơ`;
  return api.sendSafe(msg, t, mid);
}
async function prof({ api, event, group, role, db }) {
  const { threadID: t, messageID: mid, senderID: sid, mentions, messageReply } = event;
  if (!group.interact) group.interact = { keys: keys(), users: {}, names: {} };
  const uid = Object.keys(mentions || {})[0] || messageReply?.senderID || sid;
  const inf = await names(api, t, group);
  const listIds = v => Array.isArray(v) ? v.map(x => String(x?.id || x?.userID || x)) : v && typeof v === "object" ? Object.keys(v).map(String) : [];
  const ownerIds = new Set([...listIds(db?.config?.owners), ...(uid === String(event.senderID) && role === "OWNER" ? [uid] : [])]);
  const botAdmins = new Set([...listIds(db?.config?.admins), ...(uid === String(event.senderID) && role === "ADMIN_BOT" ? [uid] : [])]);
  const qtvs = new Set([...listIds(group.qtvList), ...(uid === String(event.senderID) && role === "QTV_BOX" ? [uid] : [])]);
  const fbAdmins = new Set(listIds(inf?.adminIDs));
  const title = ownerIds.has(String(uid)) ? "Owner" : botAdmins.has(String(uid)) ? "Admin Bot" : qtvs.has(String(uid)) || fbAdmins.has(String(uid)) ? "Quản Trị Viên" : "Thành Viên";
  const st = group.interact.users[uid] || { day: 0, week: 0, month: 0, all: 0 };
  const rk = Object.entries(group.interact.users || {}).sort((a, b) => (b[1].all || 0) - (a[1].all || 0)).findIndex(([id]) => id === uid) + 1;
  const url = "https://www.facebook." + "com/" + uid;
  return api.sendSafe(`🪪 ══『 HỒ SƠ THÀNH VIÊN 』══ 🪪\n👤 Tên: ${group.interact.names[uid] || "Thành viên"}\n🏷️ Biệt danh: ${inf?.nicknames?.[uid] || "Không có"}\n🆔 UID: ${uid}\n🛡️ Chức vụ: ${title}\n🔗 Link FB: ${url}\n────────────────────\n📊 TƯƠNG TÁC:\n• Ngày: ${st.day} | Tuần: ${st.week}\n• Tháng: ${st.month} | Tổng: ${st.all} (#${rk || "-"})\n────────────────────\n⚜️ CIBO BOT VIP`, t, mid);
}
async function rst(c) {
  const { api, event, args, role } = c;
  const t = String(event.threadID), sid = String(event.senderID);
  if (!["OWNER", "QTV_BOX"].includes(role))
    return api.sendSafe("⛔ Chỉ Owner hoặc QTV Box mới được reset!", t, event.messageID);

  const mode = String(args[0] || "").toLowerCase();
  const valid = ["day", "week", "month", "all"];
  if (!valid.includes(mode))
    return api.sendSafe("⚠️ Dùng: !resetcheck day/week/month/all", t, event.messageID);

  const labels = { day: "NGÀY", week: "TUẦN", month: "THÁNG", all: "TỔNG" };
  pendingResets.set(t + ":" + sid, {
    mode, created: Date.now()
  });
  return api.sendSafe(
    "⚠️ XÁC NHẬN RESET CHECK TIN NHẮN\n" +
    "📊 Phạm vi: " + labels[mode] +
    "\n🔐 Chỉ bạn mới xác nhận được." +
    "\n\nGõ !xacnhan để thực hiện." +
    "\nGõ !huyreset để hủy.\n⏳ Yêu cầu hết hạn sau 2 phút.",
    t, event.messageID
  );
}

async function confirmReset(c) {
  const { api, event, role, group } = c;
  const t = String(event.threadID), sid = String(event.senderID);
  if (!["OWNER", "QTV_BOX"].includes(role))
    return api.sendSafe("⛔ Bạn không có quyền reset!", t, event.messageID);

  const key = t + ":" + sid;
  const req = pendingResets.get(key);
  if (!req) return api.sendSafe("⚠️ Không có yêu cầu reset đang chờ.", t, event.messageID);

  if (Date.now() - req.created > 120000) {
    pendingResets.delete(key);
    return api.sendSafe("⌛ Yêu cầu reset đã hết hạn. Hãy tạo yêu cầu mới.", t, event.messageID);
  }

  const mode = req.mode;
  if (!group.interact) group.interact = { keys: keys(), users: {}, names: {} };
  const users = group.interact.users || {};
  const fields = mode === "all" ? ["day", "week", "month", "all"] : [mode];

  for (const u of Object.values(users)) {
    for (const f of fields) u[f] = 0;
  }

  group.interact.users = users;
  saveDB();
  pendingResets.delete(key);

  return api.sendSafe(
    "✅ ĐÃ RESET CHECK TIN NHẮN " + mode.toUpperCase() +
    "\n📌 Dữ liệu hồ sơ, EXP, tiền và thành viên được giữ nguyên.",
    t, event.messageID
  );
}

async function cancelReset({ api, event }) {
  const key = String(event.threadID) + ":" + String(event.senderID);
  if (!pendingResets.has(key))
    return api.sendSafe("⚠️ Không có yêu cầu reset để hủy.", event.threadID, event.messageID);
  pendingResets.delete(key);
  return api.sendSafe("✅ Đã hủy yêu cầu reset.", event.threadID, event.messageID);
}

async function locMembers(c) {
  const { api, event, args, group, db, isOwner, isBotAdmin, isQtv } = c;
  const { threadID: t, messageID: mid } = event;
  if (!isOwner && !isBotAdmin && !isQtv) return api.sendSafe("⛔ Chỉ QTV Box, Admin Bot hoặc Owner mới dùng được lệnh lọc thành viên!", t, mid);
  if (!args.length) return api.sendSafe("⚠️ Dùng: !loc 90 91 92 hoặc !loc 90-95 (theo số thứ tự bảng !checktt)", t, mid);
  if (!group.interact) group.interact = { users: {}, names: {} };
  const inf = await names(api, t, group);
  const botID = String(api.getCurrentUserID());
  (inf?.userInfo || []).forEach(u => { const uid = String(u.id || u.userID || ""); if (uid && uid !== botID && !group.interact.users[uid]) group.interact.users[uid] = { day: 0, week: 0, month: 0, all: 0 }; });
  const l = Object.entries(group.interact.users).map(([id, s]) => ({ id, n: group.interact.names[id] || id, c: s.all || 0 })).sort((a, b) => b.c - a.c);
  const nums = new Set();
  for (const a of args) {
    if (/^\d+-\d+$/.test(a)) { const [x, y] = a.split("-").map(Number); for (let i = Math.min(x, y); i <= Math.max(x, y); i++) nums.add(i); }
    else if (/^\d+$/.test(a)) nums.add(Number(a));
  }
  if (!nums.size) return api.sendSafe("⚠️ Vui lòng nhập số thứ tự hợp lệ!", t, mid);
  const toArr = v => Array.isArray(v) ? v : (v && typeof v === "object" ? Object.keys(v) : []);
  const qtvs = new Set([...toArr(group.qtvList), ...toArr(group.admins), ...((inf?.adminIDs || []).map(x => String(x.id || x)))].map(String));
  const owners = new Set(["100048899777855", ...(db?.config?.owners || []).map(String), ...(db?.config?.admins || []).map(String)]);
  const kicked = [], skipped = [];
  for (const idx of [...nums].sort((a, b) => a - b)) {
    const u = l[idx - 1];
    if (!u) { skipped.push(`#${idx} (Không tồn tại)`); continue; }
    if (u.id === botID || owners.has(u.id) || qtvs.has(u.id)) { skipped.push(`#${idx} ${u.n} (QTV/Owner)`); continue; }
    try {
      await new Promise((res, rej) => api.removeUserFromGroup(u.id, t, e => e ? rej(e) : res()));
      kicked.push(`#${idx} ${u.n} (${u.id})`);
      await new Promise(r => setTimeout(r, 1500));
    } catch { skipped.push(`#${idx} ${u.n} (Lỗi/Đã rời)`); }
  }
  let res = `🧹 KẾT QUẢ LỌC THÀNH VIÊN\n────────────────────\n✅ Đã kick (${kicked.length}):\n${kicked.length ? kicked.join("\n") : "• Không có"}`;
  if (skipped.length) res += `\n\n🛡️ Bỏ qua (${skipped.length}):\n${skipped.join("\n")}`;
  return api.sendSafe(res, t, mid);
}
module.exports.commands.loc = locMembers;
