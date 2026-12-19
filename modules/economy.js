const moment = require("moment-timezone");
const { saveDB, getUser } = require("../core/database");

module.exports = {
    name: "economy",
    title: "Tiền Tệ & Linh Thạch",
    description: "Số dư Linh Thạch, điểm danh, nhiệm vụ, chuyển khoản, ngân hàng & BXH",
    usage: ["!bal [@tag]", "!daily", "!work", "!pay @tag <tiền>", "!bank <gui|rut> <tiền>", "!topbal", "!lichsu", "!setbal @tag <tiền>"],
    commands: { bal: checkBal, money: checkBal, sodu: checkBal, daily: claimDaily, work: doWork, pay: payUser, bank: handleBank, topbal: topRich, topcoin: topRich, lichsu: txHistory, setbal: setBalAdmin }
};

function addTx(u, type, amt, note) {
    if (!Array.isArray(u.transactions)) u.transactions = [];
    u.transactions.unshift({ time: moment().tz("Asia/Ho_Chi_Minh").format("DD/MM HH:mm"), type, amt, note });
    if (u.transactions.length > 20) u.transactions.pop();
}
const fmt = n => Number(n || 0).toLocaleString("vi-VN");

async function getFbName(api, group, uid) {
  if (group?.interact?.names?.[uid]) return group.interact.names[uid];
  try {
    const info = await api.getUserInfo(uid);
    if (info?.[uid]?.name) {
      if (group?.interact?.names) group.interact.names[uid] = info[uid].name;
      return info[uid].name;
    }
  } catch (_) {}
  return "Thành viên Facebook";
}

async function checkBal({ api, event, user, group }) {
  const m = Object.keys(event.mentions || {});
  const targetID = String(m[0] || event.messageReply?.senderID || event.senderID);
  const t = targetID === String(event.senderID) ? user : getUser(targetID, "Thành viên", event.threadID);
  const fbName = await getFbName(api, group, targetID);
  const total = (t.balance || 0) + (t.bank || 0);
  return api.sendSafe(`💰 ══『 TÀI KHOẢN THÀNH VIÊN 』══ 💰\n\n👤 Tên FB: ${fbName}\n🆔 UID: ${targetID}\n────────────────────\n💵 Ví hiện có: ${fmt(t.balance)} Xu\n🏦 Ngân hàng: ${fmt(t.bank)} Xu\n💎 Tổng tài sản: ${fmt(total)} Xu\n💬 Tương tác hợp lệ: ${t.validMsgs || 0} tin\n────────────────────\n💡 Gõ !moc để kiểm tra & nhận quà cột mốc!`, event.threadID, event.messageID);
}

async function claimDaily({ api, event, user }) {
    const now = Date.now(), cd = 72000000;
    if (now - (user.lastDaily || 0) < cd) return api.sendSafe(`⏳ Quay lại sau ${Math.ceil((cd - (now - user.lastDaily)) / 3600000)} giờ nữa!`, event.threadID, event.messageID);
    const rw = Math.floor(Math.random() * 2000) + 1500;
    user.balance += rw; user.lastDaily = now; addTx(user, "+", rw, "Điểm danh"); saveDB();
    return api.sendSafe(`🎁 Điểm danh nhận +${fmt(rw)} 💎!\n💰 Số dư: ${fmt(user.balance)} 💎`, event.threadID, event.messageID);
}

async function doWork({ api, event, user }) {
    const now = Date.now(), cd = 60000;
    if (now - (user.lastWork || 0) < cd) return api.sendSafe(`⏳ Nghỉ ngơi ${Math.ceil((cd - (now - user.lastWork)) / 1000)}s rồi làm tiếp!`, event.threadID, event.messageID);
    const jobs = ["Khai thác mỏ Linh Thạch", "Hộ tống thương đoàn", "Luyện Trúc Cơ Đan", "Diệt yêu thú", "Hái linh thảo"];
    const job = jobs[Math.floor(Math.random() * jobs.length)], earn = Math.floor(Math.random() * 800) + 400;
    user.balance += earn; user.lastWork = now; addTx(user, "+", earn, job); saveDB();
    return api.sendSafe(`⚒️ ${job}: +${fmt(earn)} 💎!\n💰 Ví: ${fmt(user.balance)} 💎`, event.threadID, event.messageID);
}

async function payUser({ api, event, args, user }) {
    const m = Object.keys(event.mentions || {});
    if (!m.length || m[0] === event.senderID) return api.sendSafe("⚠️ Hãy @tag người nhận hợp lệ!", event.threadID, event.messageID);
    const amt = parseInt(args.find(a => /^\d+$/.test(a)), 10);
    if (isNaN(amt) || amt <= 0 || user.balance < amt) return api.sendSafe("❌ Số tiền không hợp lệ hoặc không đủ!", event.threadID, event.messageID);
    const target = getUser(m[0], (event.mentions[m[0]] || "Thành viên").replace(/^@/, ""), event.threadID);
    user.balance -= amt; target.balance += amt;
    addTx(user, "-", amt, `Chuyển cho ${target.name}`); addTx(target, "+", amt, `Nhận từ ${user.name}`); saveDB();
    return api.sendSafe(`💸 Đã chuyển ${fmt(amt)} 💎 cho ${target.name}!`, event.threadID, event.messageID);
}

async function handleBank({ api, event, args, user }) {
    const act = (args[0] || "").toLowerCase(), raw = args[1];
    if (!["gui", "rut"].includes(act) || !raw) return api.sendSafe("⚠️ Dùng: !bank gui/rut <tiền | all>", event.threadID, event.messageID);
    if (act === "gui") {
        const amt = raw === "all" ? user.balance : parseInt(raw, 10);
        if (isNaN(amt) || amt <= 0 || user.balance < amt) return api.sendSafe("❌ Ví không đủ tiền!", event.threadID, event.messageID);
        user.balance -= amt; user.bank += amt; addTx(user, "BANK", amt, "Gửi ngân hàng"); saveDB();
        return api.sendSafe(`🏦 Đã gửi ${fmt(amt)} 💎 vào ngân hàng!`, event.threadID, event.messageID);
    }
    const amt = raw === "all" ? user.bank : parseInt(raw, 10);
    if (isNaN(amt) || amt <= 0 || user.bank < amt) return api.sendSafe("❌ Ngân hàng không đủ tiền!", event.threadID, event.messageID);
    user.bank -= amt; user.balance += amt; addTx(user, "BANK", amt, "Rút ngân hàng"); saveDB();
    return api.sendSafe(`🏦 Đã rút ${fmt(amt)} 💎 về ví!`, event.threadID, event.messageID);
}

async function topRich({ api, event, group }) {
  const arr = Object.entries(group.users || {}).map(([id, u]) => ({ id, bal: Number(u.balance || 0), name: u.name })).sort((a, b) => b.bal - a.bal).slice(0, 10);
  const lines = [];
  for (let i = 0; i < arr.length; i++) {
    const x = arr[i];
    let nm = x.name;
    if (!nm || nm === "Đạo Hữu" || nm === "Thành viên" || nm === x.id) {
      try { const ui = await api.getUserInfo(x.id); nm = ui?.[x.id]?.name || x.id; if (group.users?.[x.id]) group.users[x.id].name = nm; } catch { nm = x.id; }
    }
    lines.push(`#${i + 1} ${nm} (${x.id}) — ${x.bal.toLocaleString()} 💎`);
  }
  saveDB();
  return api.sendSafe("🏆 BXH ĐẠI GIA LINH THẠCH\n━━━━━━━━━━━━━━\n" + lines.join("\n"), event.threadID, event.messageID);
}

async function txHistory({ api, event, user }) {
    const list = user.transactions || [];
    if (!list.length) return api.sendSafe("📜 Chưa có giao dịch nào.", event.threadID, event.messageID);
    return api.sendSafe(`📜 LỊCH SỬ GIAO DỊCH\n━━━━━━━━━━━━━━━━━━━━\n` + list.slice(0, 10).map(t => `[${t.time}] ${t.type}${fmt(t.amt)} 💎 — ${t.note}`).join("\n"), event.threadID, event.messageID);
}

async function setBalAdmin({ api, event, args, isBotAdmin }) {
    if (!isBotAdmin) return api.sendSafe("⛔ Chỉ Owner/Admin Bot!", event.threadID, event.messageID);
    const m = Object.keys(event.mentions || {}), amt = parseInt(args.find(a => /^\d+$/.test(a)), 10);
    if (!m.length || isNaN(amt)) return api.sendSafe("⚠️ Dùng: !setbal @tag <số tiền>", event.threadID, event.messageID);
    const t = getUser(m[0], (event.mentions[m[0]] || "Thành viên").replace(/^@/, ""), event.threadID);
    t.balance = amt; saveDB();
    return api.sendSafe(`✅ Đã đặt số dư của ${t.name} thành ${fmt(amt)} 💎!`, event.threadID, event.messageID);
}

module.exports.commands.balance = checkBal;
module.exports.commands.transfer = payUser;
module.exports.commands.rich = topRich;
module.exports.commands.coin = ({ api, event, user }) => {
  return api.sendSafe(`💰 TÀI KHOẢN XU VIP\n• Ví hiện có: ${fmt(user.balance)} Xu\n• Ngân hàng: ${fmt(user.bank)} Xu\n• Tương tác hợp lệ: ${user.validMsgs || 0} tin\n💡 Mốc thưởng: Mỗi 50 tin hợp lệ nhận ngay +500 Xu & +50 EXP!`, event.threadID, event.messageID);
};

const VIP_SHOP = [
  { id: 1, name: "Tụ Khí Đan (+300 EXP)", price: 2000, type: "exp", val: 300 },
  { id: 2, name: "Trúc Cơ Đan (+1000 EXP)", price: 6000, type: "exp", val: 1000 },
  { id: 3, name: "Hộ Thân Phù VIP", price: 5000, type: "item", val: "Hộ Thân Phù" },
  { id: 4, name: "Lệnh Bài Chí Tôn", price: 15000, type: "item", val: "Lệnh Bài Chí Tôn" }
];

module.exports.commands.shop = ({ api, event }) => {
  const list = VIP_SHOP.map(i => `[${i.id}] ${i.name} — 💎 ${fmt(i.price)} Xu`).join("\n");
  return api.sendSafe(`🏪 CỬA HÀNG VẬT PHẨM VIP\n━━━━━━━━━━━━━━━━━━\n${list}\n━━━━━━━━━━━━━━━━━━\n🛒 Gõ: !buy <ID> để mua vật phẩm`, event.threadID, event.messageID);
};

module.exports.commands.buy = ({ api, event, args, user }) => {
  const id = parseInt(args[0], 10);
  const item = VIP_SHOP.find(i => i.id === id);
  if (!item) return api.sendSafe("⚠️ Nhập ID vật phẩm hợp lệ! Gõ !shop để xem.", event.threadID, event.messageID);
  if ((user.balance || 0) < item.price) return api.sendSafe("❌ Số dư không đủ (không cho phép số dư âm)!", event.threadID, event.messageID);
  user.balance -= item.price;
  addTx(user, "-", item.price, `Mua ${item.name}`);
  if (item.type === "exp" && user.tutien?.created) user.tutien.exp = (user.tutien.exp || 0) + item.val;
  else {
    if (!Array.isArray(user.items)) user.items = [];
    user.items.push({ name: item.val || item.name, boughtAt: Date.now() });
  }
  saveDB();
  return api.sendSafe(`✅ Mua thành công: ${item.name}!\n💰 Số dư còn lại: ${fmt(user.balance)} Xu`, event.threadID, event.messageID);
};

const MILESTONES = [
  { msgs: 50, xu: 500, exp: 50, title: "Tân Binh Tích Cực" },
  { msgs: 100, xu: 1500, exp: 150, title: "Thành Viên Năng Động" },
  { msgs: 300, xu: 5000, exp: 400, title: "Chiến Thần Giao Tiếp" },
  { msgs: 500, xu: 10000, exp: 800, title: "Trụ Cột Cộng Đồng" },
  { msgs: 1000, xu: 25000, exp: 1500, title: "Huyền Thoại Tương Tác" },
  { msgs: 2000, xu: 60000, exp: 3500, title: "Chí Tôn Bất Diệt" }
];

module.exports.commands.moc = async ({ api, event, user, group }) => {
  const uid = String(event.senderID);
  const fbName = await getFbName(api, group, uid);
  const cur = user.validMsgs || 0;
  if (!Array.isArray(user.claimedMocs)) user.claimedMocs = [];
  let totalXu = 0, totalExp = 0, newly = [];
  for (const m of MILESTONES) {
    if (cur >= m.msgs && !user.claimedMocs.includes(m.msgs)) {
      user.claimedMocs.push(m.msgs);
      user.balance = (user.balance || 0) + m.xu;
      user.exp = (user.exp || 0) + m.exp;
      totalXu += m.xu;
      totalExp += m.exp;
      newly.push(`🎉 Mốc ${m.msgs} tin (${m.title}): +${fmt(m.xu)} Xu & +${m.exp} EXP`);
    }
  }
  if (newly.length > 0) {
    addTx("SYSTEM", fbName, totalXu, "Thưởng cột mốc tương tác");
    saveDB();
  }
  const lines = MILESTONES.map(m => {
    const done = user.claimedMocs.includes(m.msgs);
    const st = done ? "✅ Đã nhận" : (cur >= m.msgs ? "🎁 Sẵn sàng" : `⏳ (${cur}/${m.msgs})`);
    return `• Mốc ${m.msgs} tin [${m.title}]: +${fmt(m.xu)} Xu | ${st}`;
  }).join("\n");
  let msg = `🏆 ══『 CỘT MỐC NHẬN QUÀ 』══ 🏆\n\n👤 Thành viên: ${fbName}\n🆔 UID: ${uid}\n💬 Tương tác hợp lệ: ${cur} tin\n────────────────────\n${lines}`;
  if (newly.length > 0) {
    msg += `\n────────────────────\n✨ VỪA NHẬN THƯỞNG MỚI:\n${newly.join("\n")}`;
  }
  return api.sendSafe(msg, event.threadID, event.messageID);
};

module.exports.commands.top = async (ctx) => module.exports.commands.topbal(ctx);
