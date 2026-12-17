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
function renderMain(isOwner, prefix) {
  const list = isOwner ? [...CATS, RENT_CAT] : CATS;
  const lines = list.map(c => `♦ [${c.id}] ${c.name}`).join("\n");
  return `⬛🟥🟨 𝐂𝐈𝐁𝐎 𝐁𝐎𝐓 𝐕𝐈𝐏 🟨🟥⬛\n👑 𝐏𝐄𝐀𝐊 𝐒𝐔𝐏𝐑𝐄𝐌𝐄 𝐄𝐃𝐈𝐓𝐈𝐎𝐍 👑\n━━━━━━━━━━━━━━━━━━━━\n${lines}\n━━━━━━━━━━━━━━━━━━━━\n📌 Nhắn hoặc Reply số (1-${list.length}) để mở\n⚜️ Prefix: ${prefix} | Không tự thu hồi\n© CIBO BOT VIP • SUPREME`;
}
function renderSub(cat, prefix) {
  const cmds = cat.cmds.map(c => `🔸 ${c.replace(/^!/, prefix)}`).join("\n");
  return `⬛🟥🟨 ${cat.name} 🟨🟥⬛\n━━━━━━━━━━━━━━━━━━━━\n${cmds}\n━━━━━━━━━━━━━━━━━━━━\n↩️ Nhắn hoặc Reply [0] để quay lại\n© CIBO BOT VIP • SUPREME`;
}
async function openMenu(ctx) {
  const { api, event, isOwner, prefix } = ctx;
  const key = `${event.threadID}_${event.senderID}`;
  const old = sessions.get(key);
  if (old?.msgID) api.unsendMessage(old.msgID, () => {});
  const info = await api.sendSafe(renderMain(isOwner, prefix), event.threadID, event.messageID, true);
  if (info?.messageID) sessions.set(key, { msgID: info.messageID, isOwner, prefix, time: Date.now() });
}
async function handleMenuReply(api, event, isOwner, prefix) {
  const key = `${event.threadID}_${event.senderID}`;
  const sess = sessions.get(key);
  if (!sess) return false;
  const isReplyToMenu = event.type === "message_reply" && event.messageReply?.messageID === sess.msgID;
  const isActiveDirect = Date.now() - sess.time < 180000 && /^\d{1,2}$/.test((event.body || "").trim());
  if (!isReplyToMenu && !isActiveDirect) return false;
  const choice = parseInt((event.body || "").trim(), 10);
  const list = isOwner ? [...CATS, RENT_CAT] : CATS;
  let text = null;
  if (choice === 0) text = renderMain(isOwner, prefix);
  else {
    const found = list.find(c => c.id === choice);
    if (!found) return false;
    text = renderSub(found, prefix);
  }
  api.unsendMessage(sess.msgID, () => {});
  const info = await api.sendSafe(text, event.threadID, event.messageID, true);
  if (info?.messageID) sessions.set(key, { ...sess, msgID: info.messageID, time: Date.now() });
  return true;
}
module.exports = { name: "menu", handleMenuReply, commands: { menu: openMenu, help: openMenu } };
