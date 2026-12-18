const moment = require("moment-timezone");
const { getDB, saveDB } = require("./database");

const FB_LINK = "https://facebook.com";
const PHONE = "0943157274";
const OWNER_UID = "100048899777855";

function buildRemindMsg(id, r, remain, p) {
  const name = r.boxName || "Nhóm Messenger";
  const renter = r.renterName || "Khách VIP";
  const expStr = moment(Number(r.expireAt)).tz("Asia/Ho_Chi_Minh").format("DD/MM/YYYY HH:mm");
  return `╔═══『 ⏳ NHẮC NHỞ GIA HẠN BOT 』═══╗\n⚜️ CIBO BOT VIP • SUPREME ⚜️\n────────────────────\n🏷️ Nhóm: ${name}\n🆔 ID Box: ${id}\n👤 Khách thuê: ${renter}\n⚠️ Thời hạn còn lại: ${remain} NGÀY\n⏰ Hết hạn lúc: ${expStr}\n────────────────────\n💎 BẢNG GIÁ GIA HẠN VIP:\n  • Gói 1 Tháng: 35.000đ\n  • Gói 2 Tháng: 80.000đ\n  • Gói 3 Tháng: 100.000đ (Tiết kiệm nhất)\n────────────────────\n👑 LIÊN HỆ OWNER GIA HẠN:\n  • Chủ sở hữu: Bảo Trần\n  • Zalo / SĐT: ${PHONE}\n  • UID: ${OWNER_UID}\n  • Facebook: ${FB_LINK}\n────────────────────\n💡 Gõ ${p}thue check để xem chi tiết hợp đồng.\n© CIBO BOT VIP • SUPREME`;
}

async function checkRentReminders(api, force = false) {
  const db = getDB();
  if (!db.rentals) return 0;
  const now = Date.now();
  const p = db.config?.prefix || "!";
  let sent = 0, changed = false;
  for (const [id, r] of Object.entries(db.rentals)) {
    const exp = Number(r?.expireAt || 0);
    if (!exp || exp > 8640000000000000 || exp <= now) continue;
    const remain = Math.ceil((exp - now) / 86400000);
    if (remain > 3) continue;
    if (!force && now - Number(r.lastRemindAt || 0) < 86400000) continue;
    try {
      await api.sendSafe(buildRemindMsg(id, r, remain, p), id, null, true);
      r.lastRemindAt = now;
      changed = true;
      sent++;
    } catch {}
    await new Promise(res => setTimeout(res, 4000));
  }
  if (changed) saveDB();
  return sent;
}
module.exports = { checkRentReminders };
