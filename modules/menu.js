const { saveDB } = require("../core/database");
const { loadAutoUpdates, broadcastRentUpdate } = require("../core/changelog");
const sessions = new Map();
const CATS = [
  { id: 1, name: "HỆ THỐNG CƠ BẢN", cmds: ["!help", "!ping", "!info", "!uptime", "!prefix", "!admin", "!owner", "!permission", "!time", "!date", "!calc", "!translate", "!weather", "!coin", "!random"] },
  { id: 2, name: "HỆ THỐNG TU TIÊN", cmds: ["!tuvi", "!exp", "!tuluyen", "!breakthrough", "!top tuvi", "!cultivation", "!addtuvi", "!canhgioitutien", "!sanboss", "!tudo", "!deotrangbi", "!stat", "!stat"] },
  { id: 3, name: "KINH TẾ & TIỀN TỆ", cmds: ["!balance", "!sodu", "!daily", "!work", "!coin", "!transfer", "!shop", "!buy", "!top coin", "!rich"] },
  { id: 4, name: "SÒNG BẠC CASINO", cmds: ["!casino", "!taixiu", "!dice", "!flip", "!guess", "!spin", "!jackpot", "!casinorule"] },
  { id: 5, name: "GIẢI TRÍ & TƯƠNG TÁC", cmds: ["!love", "!ship", "!rank", "!top", "!quote", "!joke", "!random"] },
  { id: 6, name: "QUẢN LÝ NHÓM", cmds: ["!kick", "!ban", "!unban", "!mute", "!unmute", "!groupinfo", "!members", "!nickname", "!tagall", "!loc", "!boximg ngang", "!boximg doc"] },
  { id: 7, name: "TRUNG TÂM BẢO MẬT", cmds: ["!antitag", "!antispam", "!antilink", "!antisticker", "!antiimage", "!antivideo", "!security"] },
  { id: 8, name: "QUẢN TRỊ VIÊN & OWNER", cmds: ["!addqtv", "!delqtv", "!listqtv", "!owner", "!owner video", "!owner msg", "!owner set"] },
  { id: 9, name: "TỰ ĐỘNG HÓA", cmds: ["!welcome", "!goodbye", "!rule", "!rule set", "!rule edit", "!rule on", "!rule off", "!shortcut"] },
  { id: 10, name: "XƯỞNG THIẾT KẾ ẢNH", cmds: ["!design", "!boxmap", "!taoanhbox"] },
  { id: 11, name: "TRÍ TUỆ NHÂN TẠO AI", cmds: ["!ai", "!ask", "!imagine", "!summarize"] },
  { id: 12, name: "QUẢN TRỊ HỆ THỐNG", cmds: ["!bot on", "!bot off", "!botontv", "!bot status", "!admin add", "!admin remove", "!admin list", "!permission", "!update"] }
];
const RENT_CAT = { id: 13, name: "QUẢN LÝ THUÊ BOT (OWNER)", cmds: ["!rent", "!rent add", "!rent remove", "!rent list", "!rent check", "!rent giahan", "!rent set", "!rent info", "!rent price", "!rent stats", "!rent data", "!rent backup", "!rent restore", "!rent history", "!rent storage"] };
function getList(isOwner) {
  const base = isOwner ? [...CATS, RENT_CAT] : [...CATS];
  base.push({ id: base.length + 1, name: "🆕 UPDATE NEW (CẬP NHẬT MỚI)", isUpdate: true, cmds: [] });
  return base;
}
function renderMain(isOwner, prefix, db) {
  const list = getList(isOwner);
  const lines = list.map(c => `🔸 [${c.id}] ${c.name}`).join("\n");
  const ownerUid = db?.config?.owners?.[0] || "100048899777855";
  const fbLink = `https://www.facebook.com/share/1LFQh4kQmx/?mibextid=wwXIfr`;
  const footer = `👑 OWNER: Bảo Trần\n🆔 UID: ${ownerUid}\n📱 Zalo/SĐT: 0943157274\n🔗 Link FB: ${fbLink}\n💳 Thuê Bot & Gia Hạn: Liên hệ trực tiếp Owner qua link Facebook trên (hoặc gõ ${prefix}owner)!`;
  return `╔═══『 CIBO BOT VIP 』═══╗\n⚜️ PEAK SUPREME EDITION ⚜️\n────────────────────\n${lines}\n────────────────────\n💡 Nhắn/Reply số (1-${list.length}) hoặc ${prefix}menu <số>\n⚙️ Prefix: ${prefix} | Không tự thu hồi\n────────────────────\n${footer}\n© CIBO BOT VIP • SUPREME`;
}
function renderSub(cat, prefix, db) {
  if (cat.isUpdate) {
    const ups = loadAutoUpdates(db).map((u, i) => `✨ #${i + 1} [${u.time}] ${u.title}\n   👉 Test: ${u.test.replace(/^!/, prefix)}`).join("\n\n");
    return `╔═══『 🆕 UPDATE NEW 』═══╗\n────────────────────\n${ups}\n────────────────────\n📌 Owner thêm mới: ${prefix}update add <tên> | <lệnh test>\n↩️ Nhắn/Reply [0] để quay lại Menu\n© CIBO BOT VIP • SUPREME`;
  }
  const cmds = cat.cmds.map(c => `🔹 ${c.replace(/^!/, prefix)}`).join("\n");
  return `╔═══『 ${cat.name} 』═══╗\n────────────────────\n${cmds}\n────────────────────\n↩️ Nhắn/Reply [0] để quay lại Menu\n© CIBO BOT VIP • SUPREME`;
}
async function openMenu(ctx) {
  const { api, event, args, isOwner, prefix, db } = ctx;
  const key = `${event.threadID}_${event.senderID}`;
  const list = getList(isOwner);
  const num = parseInt(args?.[0], 10);
  sessions.set(key, { isOwner, prefix, time: Date.now() });
  if (!isNaN(num) && num >= 1 && num <= list.length) {
    const found = list.find(c => c.id === num);
    return api.sendSafe(renderSub(found, prefix, db), event.threadID, event.messageID, true);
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
  const list = getList(isOwner);
  let text = choice === 0 ? renderMain(isOwner, prefix, db) : null;
  if (!text) {
    const found = list.find(c => c.id === choice);
    if (!found) return false;
    text = renderSub(found, prefix, db);
  }
  sessions.set(key, { ...sess, time: Date.now() });
  await api.sendSafe(text, event.threadID, event.messageID, true);
  return true;
}
async function updateCmd(ctx) {
  const { api, event, args, isOwner, prefix, db } = ctx;
  const ups = loadAutoUpdates(db);
  const sub = (args[0] || "").toLowerCase();
  if ((sub === "tb" || sub === "broadcast") && isOwner) { const n = await broadcastRentUpdate(api, db, saveDB, true); return api.sendSafe(`📢 Đã gửi thông báo cập nhật mới tới ${n} box đang thuê!`, event.threadID, event.messageID); }
  if (sub === "add" && isOwner) {
    const [title, test] = args.slice(1).join(" ").split("|").map(s => (s || "").trim());
    if (!title) return api.sendSafe(`⚠️ Cú pháp: ${prefix}update add <tên> | <lệnh test>`, event.threadID, event.messageID);
    ups.unshift({ time: new Date().toLocaleDateString("vi-VN"), title, test: test || "Gõ lệnh để kiểm tra" });
    saveDB();
    return api.sendSafe(`✅ Đã lưu vào UPDATE NEW:\n✨ ${title}`, event.threadID, event.messageID);
  }
  return api.sendSafe(renderSub(getList(isOwner).find(c => c.isUpdate), prefix, db), event.threadID, event.messageID, true);
}
module.exports = { name: "menu", handleMenuReply, commands: { menu: openMenu, help: openMenu, update: updateCmd, new: updateCmd } };
