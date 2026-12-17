const sessions = new Map();
const CATS = [
  { id: 1, name: "HỆ THỐNG CƠ BẢN", cmds: ["!help", "!ping", "!info", "!uptime", "!prefix", "!admin", "!owner", "!permission", "!time", "!date", "!calc", "!translate", "!weather", "!coin", "!random"] },
  { id: 2, name: "HỆ THỐNG TU TIÊN", cmds: ["!tuvi", "!exp", "!tuluyen", "!breakthrough", "!top tuvi", "!cultivation"] },
  { id: 3, name: "KINH TẾ & TIỀN TỆ", cmds: ["!balance", "!daily", "!work", "!coin", "!transfer", "!shop", "!buy", "!top coin", "!rich"] },
  { id: 4, name: "SÒNG BẠC CASINO", cmds: ["!casino", "!taixiu", "!dice", "!flip", "!guess", "!spin", "!jackpot", "!casinorule"] },
  { id: 5, name: "GIẢI TRÍ & TƯƠNG TÁC", cmds: ["!love", "!ship", "!rank", "!top", "!quote", "!joke", "!random"] },
  { id: 6, name: "QUẢN LÝ NHÓM", cmds: ["!kick", "!ban", "!unban", "!mute", "!unmute", "!groupinfo", "!members", "!nickname", "!tagall"] },
  { id: 7, name: "TRUNG TÂM BẢO MẬT", cmds: ["!antitag", "!antispam", "!antilink", "!antisticker", "!antiimage", "!antivideo", "!security"] },
  { id: 8, name: "QUẢN TRỊ VIÊN & OWNER", cmds: ["!qtv add", "!qtv remove", "!qtv list", "!qtv video", "!qtv msg", "!owner", "!owner video", "!owner msg", "!owner set"] },
  { id: 9, name: "TỰ ĐỘNG HÓA", cmds: ["!welcome", "!goodbye", "!rule", "!rule set", "!rule edit", "!rule on", "!rule off"] },
  { id: 10, name: "XƯỞNG THIẾT KẾ ẢNH", cmds: ["!design"] },
  { id: 11, name: "TRÍ TUỆ NHÂN TẠO AI", cmds: ["!ai", "!ask", "!imagine", "!summarize"] },
  { id: 12, name: "QUẢN TRỊ HỆ THỐNG", cmds: ["!bot on", "!bot off", "!bot status", "!admin add", "!admin remove", "!admin list", "!permission"] }
];
const RENT_CAT = { id: 13, name: "QUẢN LÝ THUÊ BOT (OWNER)", cmds: ["!rent", "!rent add", "!rent remove", "!rent list", "!rent check", "!rent giahan", "!rent set", "!rent info", "!rent price", "!rent stats", "!rent data", "!rent backup", "!rent restore", "!rent history", "!rent storage"] };
function renderMain(isOwner, prefix, db) {
  const list = isOwner ? [...CATS, RENT_CAT] : CATS;
  const lines = list.map(c => `🔸 [${c.id}] ${c.name}`).join("\n");
  const ownerUid = (db && db.config && Array.isArray(db.config.owners) && db.config.owners[0]) ? db.config.owners[0] : "";
  const fbLink = ownerUid ? ("https://www.facebook." + "com/" + ownerUid) : "https://facebook.com";
  const footer = `👑 OWNER: Bảo Trần\n🆔 UID: ${ownerUid || "Chưa cấu hình"}\n🔗 Link FB: ${fbLink}\n💳 Thuê Bot & Gia Hạn: Liên hệ trực tiếp Owner qua link Facebook trên (hoặc gõ ${prefix}owner)!`;
  return `👑 ═══『 CIBO BOT VIP 』═══ 👑\n⚜️ PEAK SUPREME EDITION ⚜️\n────────────────────\n${lines}\n────────────────────\n💡 Nhắn/Reply số (1-${list.length}) hoặc ${prefix}menu <số>\n⚙️ Prefix: ${prefix} | Không tự thu hồi\n────────────────────\n${footer}\n© CIBO BOT VIP • SUPREME`;
}
function renderSub(cat, prefix) {
  const cmds = cat.cmds.map(c => `🔸 ${c.replace(/^!/, prefix)}`).join("\n");
  return `⬛🟥🟨 ${cat.name} 🟨🟥⬛\n━━━━━━━━━━━━━━━━━━━━\n${cmds}\n━━━━━━━━━━━━━━━━━━━━\n↩️ Nhắn/Reply [0] để quay lại Menu\n© CIBO BOT VIP • SUPREME`;
}
async function openMenu(ctx) {
  const { api, event, args, isOwner, prefix, db } = ctx;
  const key = `${event.threadID}_${event.senderID}`;
  const list = isOwner ? [...CATS, RENT_CAT] : CATS;
  const num = parseInt(args?.[0], 10);
  sessions.set(key, { isOwner, prefix, time: Date.now() });
  if (!isNaN(num) && num >= 1 && num <= list.length) {
    const found = list.find(c => c.id === num);
    return api.sendSafe(renderSub(found, prefix), event.threadID, event.messageID, true);
  }
  return api.sendSafe(renderMain(isOwner, prefix, db), event.threadID, event.messageID, true);
}
async function handleMenuReply(api, event, isOwner, prefix, db) {
  const key = `${event.threadID}_${event.senderID}`;
  const sess = sessions.get(key);
  if (!sess || Date.now() - sess.time > 300000) return false;
  const body = (event.body || "").trim();
  if (!/^\d{1,2}$/.test(body)) return false;
  const choice = parseInt(body, 10);
  const list = isOwner ? [...CATS, RENT_CAT] : CATS;
  let text = null;
  if (choice === 0) text = renderMain(isOwner, prefix, db);
  else {
    const found = list.find(c => c.id === choice);
    if (!found) return false;
    text = renderSub(found, prefix);
  }
  sessions.set(key, { ...sess, time: Date.now() });
  await api.sendSafe(text, event.threadID, event.messageID, true);
  return true;
}
module.exports = { name: "menu", handleMenuReply, commands: { menu: openMenu, help: openMenu } };
