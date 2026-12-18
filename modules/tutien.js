const { saveDB, getUser } = require("../core/database");

const REALMS = [
    { name: "Luyện Khí Kỳ", reqExp: 200, hp: 150, atk: 30, def: 15 },
    { name: "Trúc Cơ Kỳ", reqExp: 600, hp: 400, atk: 75, def: 40 },
    { name: "Kim Đan Kỳ", reqExp: 1500, hp: 1000, atk: 180, def: 95 },
    { name: "Nguyên Anh Kỳ", reqExp: 3500, hp: 2500, atk: 420, def: 220 },
    { name: "Hóa Thần Kỳ", reqExp: 8000, hp: 6000, atk: 950, def: 500 },
    { name: "Luyện Hư Kỳ", reqExp: 18000, hp: 14000, atk: 2100, def: 1100 },
    { name: "Hợp Thể Kỳ", reqExp: 40000, hp: 32000, atk: 4800, def: 2500 },
    { name: "Đại Thừa Kỳ", reqExp: 90000, hp: 75000, atk: 11000, def: 5800 },
    { name: "Độ Kiếp Kỳ", reqExp: 200000, hp: 180000, atk: 25000, def: 13000 },
    { name: "Chân Tiên", reqExp: 500000, hp: 500000, atk: 65000, def: 35000 }
];

const ITEMS = [
    { id: 1, name: "Huyền Thiết Kiếm", type: "weapon", atk: 60, def: 10, price: 2500 },
    { id: 2, name: "Thanh Vân Kiếm", type: "weapon", atk: 220, def: 40, price: 8000 },
    { id: 3, name: "Tru Tiên Thần Kiếm", type: "weapon", atk: 850, def: 150, price: 30000 },
    { id: 4, name: "Huyền Vũ Chiến Giáp", type: "armor", atk: 15, def: 90, price: 3000 },
    { id: 5, name: "Thiên Tằm Bảo Y", type: "armor", atk: 50, def: 320, price: 12000 }
];

module.exports = {
    name: "tutien",
    title: "Hệ Thống Tu Tiên VIP",
    description: "Tạo nhân vật Chính/Ma Đạo, tu luyện, đột phá, PK, săn Boss và mua trang bị",
    usage: ["!tutien create <Chính/Ma>", "!tutien info", "!tuluyen", "!dotpha", "!pk @tag", "!boss", "!trangbi [mua <ID>]", "!toptutien"],
    commands: { tutien: mainTutien, tuluyen: cultivate, dotpha: breakthrough, pk: pkPlayer, boss: huntBoss, trangbi: shopEquip, toptutien: topTutien }
};

function hasChar(api, event, user) {
    if (!user.tutien?.created) {
        api.sendSafe("⚠️ Bạn chưa nhập môn Tu Tiên! Gõ: !tutien create Chính (hoặc Ma)", event.threadID, event.messageID);
        return false;
    }
    return true;
}

async function mainTutien({ api, event, args, user }) {
    const sub = (args[0] || "info").toLowerCase();
    if (sub === "create" || sub === "tao") {
        if (user.tutien?.created) return api.sendSafe(`ℹ️ Bạn đã thuộc [${user.tutien.dao}] rồi!`, event.threadID, event.messageID);
        const dao = (args[1] || "").toLowerCase().includes("ma") ? "Ma Đạo" : "Chính Đạo";
        user.tutien = { created: true, dao, realmIndex: 0, level: 1, exp: 0, hp: 150, atk: 30, def: 15, weapon: "Mộc Kiếm", armor: "Bố Y", inventory: [], lastCultivate: 0 };
        saveDB();
        return api.sendSafe(`✨ KHAI MỞ LINH CĂN THÀNH CÔNG!\n👤 ${user.name} [${dao}]\n🏔️ Luyện Khí Kỳ (Tầng 1)\n👉 Gõ !tuluyen để tu luyện!`, event.threadID, event.messageID);
    }
    if (!hasChar(api, event, user)) return;
    const t = user.tutien, r = REALMS[t.realmIndex] || REALMS[0];
    return api.sendSafe(`⚔️ HỒ SƠ TU TIÊN\n👤 ${user.name} [${t.dao}]\n🏔️ ${r.name} (Tầng ${t.level})\n✨ Tu vi: ${t.exp}/${r.reqExp}\n❤️ HP: ${t.hp} | ⚔️ Công: ${t.atk} | 🛡️ Thủ: ${t.def}\n🗡️ ${t.weapon} | 👘 ${t.armor}`, event.threadID, event.messageID);
}

async function cultivate({ api, event, user }) {
    if (!hasChar(api, event, user)) return;
    const t = user.tutien, now = Date.now();
    if (now - (t.lastCultivate || 0) < 30000) return api.sendSafe(`⏳ Chờ ${Math.ceil((30000 - (now - t.lastCultivate)) / 1000)}s nữa!`, event.threadID, event.messageID);
    const gain = Math.floor(Math.random() * 120) + 80 + t.realmIndex * 50;
    t.exp += gain; t.lastCultivate = now;
    const r = REALMS[t.realmIndex] || REALMS[0];
    if (t.exp >= r.reqExp * (t.level / 3) && t.level < 9) { t.level += 1; t.hp += Math.floor(r.hp * 0.1); t.atk += Math.floor(r.atk * 0.1); t.def += Math.floor(r.def * 0.1); }
    saveDB();
    return api.sendSafe(`🧘 Hấp thụ +${gain} Tu Vi!\n🏔️ ${r.name} (Tầng ${t.level}) — ${t.exp}/${r.reqExp}${t.exp >= r.reqExp ? "\n🔥 Đã đủ tu vi! Gõ !dotpha ngay!" : ""}`, event.threadID, event.messageID);
}

async function breakthrough({ api, event, user }) {
    if (!hasChar(api, event, user)) return;
    const t = user.tutien, cur = REALMS[t.realmIndex];
    if (t.realmIndex >= REALMS.length - 1) return api.sendSafe("👑 Bạn đã đạt Chân Tiên đỉnh phong!", event.threadID, event.messageID);
    if (t.exp < cur.reqExp) return api.sendSafe(`❌ Chưa đủ tu vi (${t.exp}/${cur.reqExp})!`, event.threadID, event.messageID);
    if (Math.random() * 100 <= Math.max(45, 90 - t.realmIndex * 5)) {
        t.exp -= cur.reqExp; t.realmIndex += 1; t.level = 1;
        const nxt = REALMS[t.realmIndex]; t.hp += nxt.hp; t.atk += nxt.atk; t.def += nxt.def; saveDB();
        return api.sendSafe(`⚡ ĐỘT PHÁ THÀNH CÔNG lên 【${nxt.name}】!`, event.threadID, event.messageID);
    }
    t.exp = Math.max(0, t.exp - Math.floor(cur.reqExp * 0.25)); saveDB();
    return api.sendSafe("💥 Đột phá thất bại, tổn thất 25% tu vi!", event.threadID, event.messageID);
}

async function pkPlayer({ api, event, user }) {
    if (!hasChar(api, event, user)) return;
    const m = Object.keys(event.mentions || {});
    if (!m.length || m[0] === event.senderID) return api.sendSafe("⚠️ Hãy @tag đối thủ hợp lệ!", event.threadID, event.messageID);
    const enemy = getUser(m[0], (event.mentions[m[0]] || "Đối thủ").replace(/^@/, ""));
    if (!enemy.tutien?.created) return api.sendSafe(`❌ ${enemy.name} chưa nhập môn Tu Tiên!`, event.threadID, event.messageID);
    const win = (user.tutien.atk * 2 + user.tutien.def + Math.random() * 50) >= (enemy.tutien.atk * 2 + enemy.tutien.def + Math.random() * 50);
    if (win) { user.tutien.exp += 120; user.balance += 500; } else { enemy.tutien.exp += 120; enemy.balance += 500; }
    saveDB();
    return api.sendSafe(`⚔️ ${user.name} vs ${enemy.name}\n🏆 Thắng: ${win ? user.name : enemy.name} (+120 Tu Vi & +500 💎)`, event.threadID, event.messageID);
}

async function huntBoss({ api, event, user }) {
    if (!hasChar(api, event, user)) return;
    const t = user.tutien;
    const bosses = [{ name: "Hỏa Kỳ Lân", req: 120, exp: 350, stone: 1500 }, { name: "Cửu Vĩ Yêu Hồ", req: 600, exp: 1200, stone: 4500 }, { name: "Thượng Cổ Hắc Long", req: 3000, exp: 4500, stone: 15000 }];
    const b = bosses[Math.min(2, Math.floor(t.realmIndex / 2))];
    const pwr = t.atk * 2 + t.def + Math.floor(Math.random() * 80);
    if (pwr >= b.req) {
        t.exp += b.exp; user.balance += b.stone; saveDB();
        return api.sendSafe(`🐉 Trảm diệt ${b.name} thành công! Nhận +${b.exp} Tu Vi & +${b.stone} 💎`, event.threadID, event.messageID);
    }
    return api.sendSafe(`💀 Thất bại trước ${b.name} (Chiến lực ${pwr}/${b.req})!`, event.threadID, event.messageID);
}

async function shopEquip({ api, event, args, user }) {
    if (!hasChar(api, event, user)) return;
    if ((args[0] || "").toLowerCase() === "mua") {
        const it = ITEMS.find(i => i.id === parseInt(args[1], 10));
        if (!it || user.balance < it.price) return api.sendSafe("❌ Không tìm thấy vật phẩm hoặc không đủ 💎!", event.threadID, event.messageID);
        user.balance -= it.price; user.tutien.atk += it.atk; user.tutien.def += it.def;
        if (it.type === "weapon") user.tutien.weapon = it.name; else user.tutien.armor = it.name;
        saveDB();
        return api.sendSafe(`✅ Đã trang bị [${it.name}] (+${it.atk} Công, +${it.def} Thủ)!`, event.threadID, event.messageID);
    }
    return api.sendSafe(`🏪 TÀNG BẢO CÁC\n` + ITEMS.map(i => `[ID ${i.id}] ${i.name} (+${i.atk} Công, +${i.def} Thủ) — ${i.price} 💎`).join("\n") + `\n👉 Dùng: !trangbi mua <ID>`, event.threadID, event.messageID);
}

async function topTutien({ api, event, db }) {
    const list = Object.values(db.users).filter(u => u.tutien?.created).sort((a, b) => (b.tutien.realmIndex * 1e6 + b.tutien.exp) - (a.tutien.realmIndex * 1e6 + a.tutien.exp)).slice(0, 10);
    if (!list.length) return api.sendSafe("📋 Chưa có đạo hữu nào tu tiên.", event.threadID, event.messageID);
    return api.sendSafe(`🏔️ BXH TU TIÊN\n━━━━━━━━━━\n` + list.map((u, i) => `#${i + 1} ${u.name} [${u.tutien.dao}] — ${REALMS[u.tutien.realmIndex]?.name} (Tầng ${u.tutien.level})`).join("\n"), event.threadID, event.messageID);
}

module.exports.commands.breakthrough = breakthrough;
module.exports.commands.cultivation = mainTutien;
module.exports.commands.tuvi = mainTutien;

module.exports.commands.exp = ({ api, event, user }) => {
  if (!user.tutien?.created) return api.sendSafe("⚠️ Bạn chưa nhập môn! Gõ: !tutien create Chính (hoặc Ma)", event.threadID, event.messageID);
  const t = user.tutien;
  const r = REALMS[t.realmIndex] || REALMS[0];
  const next = REALMS[t.realmIndex + 1];
  const req = next ? next.reqExp : r.reqExp;
  return api.sendSafe(`✨ TU VI & KINH NGHIỆM\n• Cảnh giới: ${r.name} (Tầng ${t.level || 1})\n• EXP hiện tại: ${t.exp || 0} / ${req}\n• Trạng thái: ${(t.exp || 0) >= req ? "✅ Đủ EXP! Gõ !breakthrough để đột phá" : "⏳ Tiếp tục tương tác hoặc !tuluyen"}`, event.threadID, event.messageID);
};

async function addTuVi({ api, event, args, isOwner, db }) {
  const { threadID, messageID, senderID, mentions, messageReply } = event;
  if (!isOwner) return api.sendSafe("⛔ Chỉ Chủ Sở Hữu (Owner) mới được dùng lệnh cộng Tu Vi!", threadID, messageID);
  const nums = args.filter(a => /^-?\d+$/.test(a));
  const amount = nums.length ? parseInt(nums[nums.length - 1], 10) : NaN;
  if (isNaN(amount) || amount === 0) return api.sendSafe("⚠️ Cú pháp:\n• Cộng cho bản thân: !addtuvi <số tu vi>\n• Cộng cho thành viên: !addtuvi @tên/biệt_danh <số tu vi> (hoặc Reply + !addtuvi <số>)", threadID, messageID);
  const mIds = Object.keys(mentions || {});
  const uidArg = args.find(a => /^\d{6,}$/.test(a) && String(a) !== String(amount));
  const hasTag = (event.body || "").includes("@") || args.some(a => !/^-?\d+$/.test(a)); if (hasTag && !messageReply?.senderID && !mIds.length && !uidArg) return api.sendSafe("⚠️ Không tìm thấy thành viên khớp với @tag! Hãy kiểm tra lại tên/biệt danh hoặc Reply tin nhắn người đó.", threadID, messageID); const targetID = String(messageReply?.senderID || mIds[0] || uidArg || senderID);
  const targetUser = getUser(targetID);
  if (!targetUser.tutien || !targetUser.tutien.created) {
    targetUser.tutien = { created: true, dao: "Chính Đạo", realmIndex: 0, level: 1, exp: 0, hp: 100, maxHp: 100, atk: 15, def: 10 };
  }
  const t = targetUser.tutien;
  t.exp = Math.max(0, (Number(t.exp) || 0) + amount);
  while (t.realmIndex < REALMS.length - 1) {
    const req = Number(REALMS[t.realmIndex + 1]?.reqExp || REALMS[t.realmIndex]?.reqExp || 999999999);
    if (t.exp >= req) { t.exp -= req; t.realmIndex++; t.level = 1; t.maxHp = (t.maxHp || 100) + 150; t.hp = t.maxHp; t.atk = (t.atk || 15) + 30; t.def = (t.def || 10) + 20; }
    else break;
  }
  const realmName = REALMS[t.realmIndex]?.name || "Phàm Nhân";
  const tName = (mentions?.[targetID] || "").replace(/^@/, "") || targetUser.name || targetID;
  saveDB();
  return api.sendSafe(`✨ ĐÃ CẬP NHẬT TU VI & CẢNH GIỚI\n────────────────────\n👤 Đạo hữu: ${tName} (${targetID})\n⚡ Tu vi cộng thêm: ${amount > 0 ? "+" + amount : amount} EXP\n🌟 Cảnh giới hiện tại: ${realmName} (Tầng ${t.level || 1})\n📊 EXP dư: ${t.exp}\n⚔️ Công: ${t.atk} | 🛡️ Thủ: ${t.def} | ❤️ Máu: ${t.maxHp}`, threadID, messageID);
}
module.exports.commands.addtuvi = addTuVi;
module.exports.commands.settuvi = addTuVi;

const MSG_MILESTONES = [50, 150, 300, 500, 800, 1200, 1800, 2600, 3600, 5000];
const badN = (n, id) => !n || n === "Đạo Hữu" || n === "Thành viên" || String(n) === String(id);
async function canhGioiTuTien({ api, event, group }) {
  const { threadID, messageID } = event;
  const ti = await new Promise(r => api.getThreadInfo(threadID, (e, d) => r(e ? null : d)));
  const botID = String(api.getCurrentUserID());
  const pIDs = (ti?.participantIDs || Object.keys(group?.interact?.users || {})).map(String).filter(id => id && id !== botID);
  const uMap = Object.fromEntries((ti?.userInfo || []).map(u => [String(u.id), u.name]));
  const need = pIDs.filter(id => badN(getUser(id)?.name, id) && badN(group?.interact?.names?.[id], id) && badN(uMap[id], id));
  for (let i = 0; i < need.length; i += 40) {
    try {
      const info = await new Promise(r => api.getUserInfo(need.slice(i, i + 40), (e, d) => r(e ? {} : (d || {}))));
      for (const [id, v] of Object.entries(info)) if (v?.name && !badN(v.name, id)) { uMap[id] = v.name; getUser(id).name = v.name; if (group?.interact?.names) group.interact.names[id] = v.name; }
    } catch {}
  }
  const board = REALMS.map((r, i) => `🔸 ${i + 1}. ${r.name}: ${MSG_MILESTONES[i]} tin nhắn`).join("\n");
  const members = [];
  for (const uid of pIDs) {
    const msgs = Number(group?.interact?.users?.[uid]?.all || 0);
    const u = getUser(uid);
    const name = (!badN(u?.name, uid) ? u.name : null) || (!badN(group?.interact?.names?.[uid], uid) ? group.interact.names[uid] : null) || (!badN(uMap[uid], uid) ? uMap[uid] : null) || ti?.nicknames?.[uid] || uid;
    let mIdx = -1;
    for (let i = 0; i < MSG_MILESTONES.length; i++) if (msgs >= MSG_MILESTONES[i]) mIdx = i;
    if (mIdx >= 0) {
      if (!u.tutien?.created) u.tutien = { created: true, dao: "Chính Đạo", realmIndex: mIdx, level: 1, exp: 0, hp: REALMS[mIdx].hp, maxHp: REALMS[mIdx].hp, atk: REALMS[mIdx].atk, def: REALMS[mIdx].def };
      else if (mIdx > (u.tutien.realmIndex || 0)) u.tutien.realmIndex = mIdx;
    }
    const rName = u.tutien?.created ? (REALMS[u.tutien.realmIndex]?.name || REALMS[0].name) : "Phàm Nhân";
    members.push({ msgs, line: `• ${name} (${uid}) [${rName}]` });
  }
  saveDB();
  members.sort((a, b) => b.msgs - a.msgs);
  const text = `╔══『 🌌 CẢNH GIỚI TU TIÊN 』══╗\n📜 ĐIỀU KIỆN ĐẠT CẢNH GIỚI:\n${board}\n────────────────────\n👥 DANH SÁCH THÀNH VIÊN (${members.length}):\n${members.map(m => m.line).join("\n")}\n© CIBO BOT VIP • SUPREME`;
  return api.sendSafe(text, threadID, messageID);
}
module.exports.commands.canhgioitutien = canhGioiTuTien;
module.exports.commands.canhgioi = canhGioiTuTien;
const { BOSSES } = require("../core/bossData");
const getStats = t => {
  const w = t.eqWeapon || { atk: 0, def: 0 }, a = t.eqArmor || { atk: 0, def: 0 };
  return { hp: (t.maxHp || t.hp || 100), atk: (t.atk || 15) + (w.atk || 0) + (a.atk || 0), def: (t.def || 10) + (w.def || 0) + (a.def || 0) };
};
async function sanBoss({ api, event, args, user }) {
  const { threadID, messageID } = event;
  if (!user.tutien?.created) return api.sendSafe("⚠️ Bạn chưa nhập môn Tu Tiên! Gõ: !tutien create Chính (hoặc Ma)", threadID, messageID);
  const t = user.tutien;
  if (!Array.isArray(t.bag)) t.bag = [];
  const st = getFullStats(t);
  const id = parseInt(args[0], 10);
  if (isNaN(id) || id < 1 || id > BOSSES.length) {
    const list = BOSSES.map(b => `👹 [${b.id}] ${b.name} (Rơi đồ: ${b.rate}%)\n   📋 ĐK: ❤️${b.hp} | ⚔️${b.atk} | 🛡️${b.def}\n   🎁 Đồ rơi: ${b.drops.map(d => `${d.name} (+${d.atk}⚔️/+${d.def}🛡️)`).join(", ")}`).join("\n\n");
    return api.sendSafe(`╔══『 👹 BẢNG SĂN BOSS TU TIÊN 』══╗\n📊 Chỉ số của bạn: ❤️${st.hp} | ⚔️${st.atk} | 🛡️${st.def}\n────────────────────\n${list}\n────────────────────\n👉 Gõ: !sanboss <1-6> để khiêu chiến!`, threadID, messageID);
  }
  const b = BOSSES[id - 1];
  if (st.hp < b.hp || st.atk < b.atk || st.def < b.def) return api.sendSafe(`❌ CHƯA ĐỦ ĐIỀU KIỆN SĂN [${b.name}]!\n• Yêu cầu: ❤️${b.hp} | ⚔️${b.atk} | 🛡️${b.def}\n• Hiện tại: ❤️${st.hp} | ⚔️${st.atk} | 🛡️${st.def}\n💡 Hãy nâng cảnh giới hoặc gõ !deotrangbi để tăng lực chiến!`, threadID, messageID);
  if (!t.bossCd) t.bossCd = 0;
  if (Date.now() - t.bossCd < 15000) return api.sendSafe(`⏳ Đang hồi linh lực sau trận chiến! Chờ ${Math.ceil((15000 - (Date.now() - t.bossCd)) / 1000)}s nữa.`, threadID, messageID);
  t.bossCd = Date.now();
  t.exp = (t.exp || 0) + b.exp;
  user.coin = (user.coin || 0) + b.coin;
  const roll = Math.random() * 100;
  let dropMsg = "💨 Lần này Boss không rơi trang bị (Chúc đạo hữu may mắn lần sau!)";
  if (roll <= b.rate) {
    const item = { ...b.drops[Math.floor(Math.random() * b.drops.length)] };
    t.bag.push(item);
    dropMsg = `🎊 BẠO KÍCH RƠI ĐỒ HIẾM (${b.rate}%):\n   ✨ Nhận được: [${item.name}] (+${item.atk}⚔️ Công | +${item.def}🛡️ Thủ | Giá trị: ${item.val.toLocaleString()}💎)\n   👉 Gõ !deotrangbi để mặc ngay trang bị mạnh nhất!`;
  }
  saveDB();
  return api.sendSafe(`⚔️ TIÊU DIỆT THÀNH CÔNG [${b.name}]!\n────────────────────\n🎁 Thưởng cố định: +${b.exp} EXP & +${b.coin} Linh Thạch\n${dropMsg}`, threadID, messageID);
}

async function tuDo({ api, event, user }) {
  const { threadID, messageID } = event;
  if (!user.tutien?.created) return api.sendSafe("⚠️ Bạn chưa nhập môn Tu Tiên!", threadID, messageID);
  const t = user.tutien;
  if (!Array.isArray(t.bag)) t.bag = [];
  const st = getFullStats(t);
  const wTxt = t.eqWeapon ? `${t.eqWeapon.name} (+${t.eqWeapon.atk}⚔️/+${t.eqWeapon.def}🛡️)` : "Chưa đeo";
  const aTxt = t.eqArmor ? `${t.eqArmor.name} (+${t.eqArmor.atk}⚔️/+${t.eqArmor.def}🛡️)` : "Chưa đeo";
  const bagTxt = t.bag.length ? t.bag.map((it, i) => `${i + 1}. [${it.type === "weapon" ? "Vũ Khí" : "Giáp"}] ${it.name} (+${it.atk}⚔️/+${it.def}🛡️ | ${it.val.toLocaleString()}💎)`).join("\n") : "• Tủ đồ đang trống (Gõ !sanboss để săn trang bị)";
  return api.sendSafe(`╔══『 🎒 TỦ ĐỒ & TRANG BỊ 』══╗\n⚔️ Vũ khí đang đeo: ${wTxt}\n🛡️ Giáp đang đeo: ${aTxt}\n📊 Tổng chỉ số: ❤️${st.hp} | ⚔️${st.atk} | 🛡️${st.def}\n────────────────────\n📦 KHO ĐỒ (${t.bag.length} món):\n${bagTxt}\n────────────────────\n💡 Gõ !deotrangbi để tự động mặc trang bị mạnh nhất!`, threadID, messageID);
}
async function deoTrangBi({ api, event, user }) {
  const { threadID, messageID } = event;
  if (!user.tutien?.created) return api.sendSafe("⚠️ Bạn chưa nhập môn Tu Tiên!", threadID, messageID);
  const t = user.tutien;
  if (!Array.isArray(t.bag)) t.bag = [];
  const pool = [...t.bag, ...(t.eqWeapon ? [t.eqWeapon] : []), ...(t.eqArmor ? [t.eqArmor] : [])];
  if (!pool.length) return api.sendSafe("⚠️ Tủ đồ của bạn chưa có trang bị nào! Hãy gõ !sanboss để săn Boss rơi đồ.", threadID, messageID);
  const score = it => (Number(it.atk) || 0) + (Number(it.def) || 0);
  const weapons = pool.filter(x => x.type === "weapon").sort((a, b) => score(b) - score(a));
  const armors = pool.filter(x => x.type === "armor").sort((a, b) => score(b) - score(a));
  const bestW = weapons[0] || null, bestA = armors[0] || null;
  t.eqWeapon = bestW; t.eqArmor = bestA;
  t.bag = [...weapons.slice(1), ...armors.slice(1)];
  saveDB();
  const st = getFullStats(t);
  return api.sendSafe(`⚡ ĐÃ TỰ ĐỘNG TRANG BỊ MẠNH NHẤT!\n────────────────────\n⚔️ Vũ khí tối thượng: ${bestW ? `${bestW.name} (+${bestW.atk}⚔️/+${bestW.def}🛡️)` : "Không có"}\n🛡️ Giáp tối thượng: ${bestA ? `${bestA.name} (+${bestA.atk}⚔️/+${bestA.def}🛡️)` : "Không có"}\n📊 Lực chiến sau khi mặc: ❤️${st.hp} | ⚔️${st.atk} | 🛡️${st.def}`, threadID, messageID);
}
module.exports.commands.sanboss = sanBoss;
module.exports.commands.tudo = tuDo;
module.exports.commands.deotrangbi = deoTrangBi;

const calcStatPts = t => {
  if (!t.statAlloc) t.statAlloc = { hp: 0, atk: 0, def: 0 };
  const total = ((Number(t.realmIndex) || 0) + 1) * 10;
  const used = (t.statAlloc.hp || 0) + (t.statAlloc.atk || 0) + (t.statAlloc.def || 0);
  return { total, used, free: Math.max(0, total - used), alloc: t.statAlloc };
};
const getFullStats = t => {
  const b = getStats(t), { alloc } = calcStatPts(t);
  return { hp: b.hp + alloc.hp * 500, atk: b.atk + alloc.atk * 80, def: b.def + alloc.def * 50 };
};
async function nangStat({ api, event, args, user }) {
  const { threadID, messageID } = event;
  if (!user.tutien?.created) return api.sendSafe("⚠️ Bạn chưa nhập môn Tu Tiên!", threadID, messageID);
  const t = user.tutien, p = calcStatPts(t), rName = REALMS[t.realmIndex]?.name || "Phàm Nhân";
  const sub = (args[0] || "").toLowerCase(), val = parseInt(args[1], 10);
  if (sub === "reset") { t.statAlloc = { hp: 0, atk: 0, def: 0 }; saveDB(); return api.sendSafe(`♻️ Đã tẩy tủy hoàn lại toàn bộ ${p.total} điểm tiềm năng!`, threadID, messageID); }
  const map = { hp: "hp", mau: "hp", atk: "atk", cong: "atk", def: "def", thu: "def" };
  if (map[sub]) {
    if (isNaN(val) || val <= 0) return api.sendSafe("⚠️ Nhập số điểm muốn cộng! VD: !stat cong 30", threadID, messageID);
    if (val > p.free) return api.sendSafe(`❌ Bạn chỉ còn ${p.free} điểm tiềm năng chưa cộng!`, threadID, messageID);
    t.statAlloc[map[sub]] += val; saveDB();
    const st = getFullStats(t);
    return api.sendSafe(`✅ Đã cộng +${val} điểm vào ${map[sub] === "hp" ? "MÁU (HP)" : map[sub] === "atk" ? "CÔNG KÍCH" : "PHÒNG THỦ"}!\n🎯 Điểm còn lại: ${p.free - val}/${p.total}\n📊 Chỉ số mới: ❤️${st.hp} | ⚔️${st.atk} | 🛡️${st.def}`, threadID, messageID);
  }
  const st = getFullStats(t);
  return api.sendSafe(`╔══『 ⚡ BẢNG ĐIỂM TIỀM NĂNG 』══╗\n🌟 Cảnh giới: ${rName} (Tối đa ${p.total} điểm)\n🎯 Điểm chưa cộng: ${p.free} điểm\n────────────────────\n📌 Đã phân bổ:\n  • ❤️ Máu (hp/mau): ${p.alloc.hp} điểm (+${p.alloc.hp * 500} HP)\n  • ⚔️ Công (atk/cong): ${p.alloc.atk} điểm (+${p.alloc.atk * 80} Công)\n  • 🛡️ Thủ (def/thu): ${p.alloc.def} điểm (+${p.alloc.def * 50} Thủ)\n📊 Tổng chỉ số: ❤️${st.hp} | ⚔️${st.atk} | 🛡️${st.def}\n────────────────────\n👉 Cộng điểm: !stat hp <số> | !stat atk <số> | !stat def <số>\n👉 Tẩy điểm: !stat reset`, threadID, messageID);
}
module.exports.commands.stat = nangStat;
module.exports.commands.nangstat = nangStat;
