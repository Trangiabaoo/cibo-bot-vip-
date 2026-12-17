const moment = require("moment-timezone");
const { saveDB } = require("../core/database");
module.exports = {
  name: "checktt", title: "Tương Tác & Profile",
  usage: ["!check [day/week/month/all]", "!profile [@tag]"],
  commands: {
    check: c => go(c, "all"), checkall: c => show(c, "all"),
    checkngay: c => show(c, "day"), checktuan: c => show(c, "week"),
    checkthang: c => show(c, "month"), profile: prof, resetcheck: rst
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
  try { const i = await api.getThreadInfo(tid); (i?.userInfo || []).forEach(u => { if (u.id && u.name) g.interact.names[u.id] = u.name; }); saveDB(); return i; } catch (e) { return null; }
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
  const inf = await names(api, t, group); const botId = String(api.getCurrentUserID()); (inf?.userInfo || []).forEach(u => { const uid = String(u.id); if (uid && uid !== botId && !group.interact.users[uid]) group.interact.users[uid] = { day: 0, week: 0, month: 0, all: 0 }; });
  const T = { day: "TƯƠNG TÁC NGÀY", week: "TƯƠNG TÁC TUẦN", month: "TƯƠNG TÁC THÁNG", all: "TƯƠNG TÁC TỔNG" };
  const l = Object.entries(group.interact.users).map(([id, s]) => ({ id, n: group.interact.names[id] || id, c: s[m] || 0 })).sort((a, b) => b.c - a.c);
  let msg = `📊 ══『 ${T[m]} 』══ 📊\n💬 Tổng: ${l.reduce((a, b) => a + b.c, 0)} tin\n────────────────────\n`;
  l.forEach((u, i) => { msg += `${i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : i + 1 + "."} ${u.n}: ${u.c} tin\n`; });
  const r = l.findIndex(x => x.id === sid) + 1;
  msg += `────────────────────\n👤 Hạng bạn: #${r || "-"} (${(group.interact.users[sid] || {})[m] || 0} tin)\n💡 !profile [@tag/reply] xem hồ sơ`;
  return api.sendSafe(msg, t, mid);
}
async function prof({ api, event, group }) {
  const { threadID: t, messageID: mid, senderID: sid, mentions, messageReply } = event;
  if (!group.interact) group.interact = { keys: keys(), users: {}, names: {} };
  const uid = Object.keys(mentions || {})[0] || messageReply?.senderID || sid;
  const inf = await names(api, t, group);
  const adm = (inf?.adminIDs || []).some(a => (a.id || a) === uid);
  const st = group.interact.users[uid] || { day: 0, week: 0, month: 0, all: 0 };
  const rk = Object.entries(group.interact.users || {}).sort((a, b) => (b[1].all || 0) - (a[1].all || 0)).findIndex(([id]) => id === uid) + 1;
  const url = "https://www.facebook." + "com/" + uid;
  return api.sendSafe(`🪪 ══『 HỒ SƠ THÀNH VIÊN 』══ 🪪\n👤 Tên: ${group.interact.names[uid] || "Thành viên"}\n🏷️ Biệt danh: ${inf?.nicknames?.[uid] || "Không có"}\n🆔 UID: ${uid}\n🛡️ Chức vụ: ${adm ? "Quản Trị Viên" : "Thành Viên"}\n🔗 Link FB: ${url}\n────────────────────\n📊 TƯƠNG TÁC:\n• Ngày: ${st.day} | Tuần: ${st.week}\n• Tháng: ${st.month} | Tổng: ${st.all} (#${rk || "-"})\n────────────────────\n⚜️ CIBO BOT VIP`, t, mid);
}
async function rst({ api, event, isStaff, group }) {
  if (!isStaff) return api.sendSafe("⛔ Chỉ QTV nhóm mới được reset!", event.threadID, event.messageID);
  group.interact = { keys: keys(), users: {}, names: {} }; saveDB();
  return api.sendSafe("✅ Đã reset tương tác nhóm!", event.threadID, event.messageID);
}
