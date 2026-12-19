const fs = require("fs");
const path = require("path");
const { createCanvas } = require("canvas");
const { saveDB } = require("../core/database");
const { loadAutoUpdates, addNewUpdate, broadcastRentUpdate, renderUpdatePoster } = require("../core/changelog");
const sessions = new Map();
const CATS = [
  { id: 1, name: "CƠ BẢN", cmds: ["!help", "!ping", "!info", "!uptime", "!prefix", "!admin", "!owner", "!permission", "!time", "!date", "!calc", "!translate", "!weather", "!coin", "!random"] },
  { id: 2, name: "TU TIÊN", cmds: ["!tuvi", "!exp", "!tuluyen", "!breakthrough", "!top tuvi", "!cultivation", "!addtuvi", "!canhgioitutien", "!sanboss", "!tudo", "!deotrangbi", "!stat"] },
  { id: 3, name: "KINH TẾ", cmds: ["!balance", "!sodu", "!daily", "!work", "!coin", "!transfer", "!shop", "!buy", "!top coin", "!rich"] },
  { id: 4, name: "CASINO", cmds: ["!casino", "!taixiu", "!dice", "!flip", "!guess", "!spin", "!jackpot", "!casinorule"] },
  { id: 5, name: "TƯƠNG TÁC", cmds: ["!check", "!checkngay", "!checktuan", "!checkthang", "!profile", "!resetcheck day/week/month/all", "!xacnhan", "!huyreset", "!love", "!ship", "!rank", "!top", "!quote", "!joke", "!random"], note: "📊 Check ngày/tuần/tháng/tổng và xem hồ sơ thành viên. 🔐 Reset chỉ Owner hoặc QTV thực hiện: dùng !resetcheck, sau đó !xacnhan để xác nhận hoặc !huyreset để hủy." },
  { id: 6, name: "QUẢN LÝ NHÓM", cmds: ["!kick", "!ban", "!unban", "!mute", "!unmute", "!groupinfo", "!members", "!nickname", "!tagall", "!loc", "!boximg ngang", "!boximg doc"] },
  { id: 7, name: "BẢO MẬT", cmds: ["!antitag", "!antispam", "!antilink", "!antisticker", "!antiimage", "!antivideo", "!security"] },
  { id: 8, name: "QTV & OWNER", cmds: ["!addqtv", "!delqtv", "!listqtv", "!owner", "!owner video", "!owner msg", "!owner set"] },
  { id: 9, name: "TỰ ĐỘNG HÓA", cmds: ["!welcome", "!goodbye", "!rule", "!rule set", "!rule edit", "!rule on", "!rule off", "!shortcut"] },
  { id: 10, name: "THIẾT KẾ ẢNH", cmds: ["!design", "!boxmap", "!taoanhbox ngang/doc/vuong"], note: "🖼️ Tạo poster thành viên box theo khung ngang, dọc hoặc vuông; hỗ trợ các giao diện màu VIP." },
  { id: 11, name: "AI", cmds: ["!ai", "!ask", "!imagine", "!summarize"] },
  { id: 12, name: "QUẢN TRỊ", cmds: ["!bot on", "!bot off", "!botontv", "!bot status", "!admin add", "!admin remove", "!admin list", "!permission", "!update"] }
];
const RENT_CAT = { id: 13, name: "THUÊ BOT (OWNER)", cmds: ["!rent", "!rent add", "!rent remove", "!rent list", "!rent check", "!rent giahan", "!rent set", "!rent info", "!rent price", "!rent stats", "!rent data", "!rent backup", "!rent restore", "!rent history", "!rent storage"] };
function getList(isOwner) {
  const base = isOwner ? [...CATS, RENT_CAT] : [...CATS];
  base.push({ id: base.length + 1, name: "CẬP NHẬT MỚI", isUpdate: true, cmds: [] });
  return base;
}
function renderMain(isOwner, prefix, db) {
  const list = getList(isOwner);
  const labels = {
    1: "HỆ THỐNG CƠ BẢN", 2: "THẾ GIỚI TU TIÊN", 3: "KINH TẾ & TÀI SẢN",
    4: "CASINO & GIẢI TRÍ", 5: "TƯƠNG TÁC THÀNH VIÊN", 6: "QUẢN TRỊ NHÓM",
    7: "AN NINH & BẢO MẬT", 8: "HỘI ĐỒNG QTV & OWNER", 9: "HỆ THỐNG TỰ ĐỘNG",
    10: "CREATIVE STUDIO", 11: "ARTIFICIAL INTELLIGENCE",
    12: "SYSTEM ADMINISTRATION", 13: "RENTAL MANAGEMENT", 14: "SUPREME UPDATE LOG"
  };
  const lines = list.map(c => {
    if (c.isUpdate) return `♛  ${String(c.id).padStart(2, "0")}  ◈  SUPREME UPDATE LOG`;
    const label = labels[c.id] || c.name;
    if (c.id === 13) return `♛  13  ◈  ${label}  [OWNER]\n    └─ OWNER EXCLUSIVE`;
    return `✦  ${String(c.id).padStart(2, "0")}  ◈  ${label}`;
  }).join("\n");
  const ownerUid = db?.config?.owners?.[0] || "100048899777855";
  const ownerContact = `╭────── ♛ OWNER CONTACT ♛ ──────╮\n👑 OWNER: Bảo Trần  •  UID: ${ownerUid}\n☎️ PHONE: 0943157274\n🔗 FACEBOOK: https://www.facebook.com/share/1LFQh4kQmx/?mibextid=wwXIfr\n╰────── RENTAL • PARTNERSHIP ──────╯`;
  return `╔══════════════════════════════╗
║       ♛  C I B O  ♛          ║
║       B O T  V I P           ║
║   ✧ PEAK SUPREME EDITION ✧   ║
╚══════════════════════════════╝
╭──────── ◈ COMMAND HUB ◈ ────────╮
│  PEAK SUPREME  •  COMMAND DIRECTORY  │
╰─────────────────────────────────╯
${lines}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
◈ QUICK ACCESS
➤ Gửi số danh mục để mở lệnh
➤ Gửi 0 để trở về trang chủ
➤ ${prefix}menu tim <từ khóa> để tìm lệnh
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
       ✦ CIBO BOT VIP ✦
      SUPREME • ELITE • LEGACY
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
${ownerContact}`;
}
const COMMAND_GUIDES = {
  ping: "Kiểm tra bot có phản hồi và độ trễ.",
  help: "Mở bảng hướng dẫn lệnh.",
  menu: "Mở menu chính; gửi số để chọn danh mục.",
  profile: "Xem hồ sơ và thông tin cá nhân.",
  daily: "Nhận phần thưởng ngày.",
  balance: "Xem số dư hiện tại.",
  sodu: "Xem số dư hiện tại.",
  transfer: "Chuyển xu cho thành viên khác.",
  shop: "Xem danh sách vật phẩm.",
  buy: "Mua vật phẩm theo tên hoặc mã.",
  check: "Xem thống kê tương tác.",
  checkngay: "Xem thống kê tin nhắn hôm nay.",
  checktuan: "Xem thống kê tin nhắn tuần.",
  checkthang: "Xem thống kê tin nhắn tháng.",
  resetcheck: "Owner/QTV tạo yêu cầu reset; cần xác nhận bằng lệnh xác nhận.",
  xacnhan: "Xác nhận thao tác reset đang chờ.",
  huyreset: "Hủy thao tác reset đang chờ.",
  taoanhbox: "Tạo poster thành viên có avatar theo khung ngang/dọc/vuông.",
  boximg: "Tạo sơ đồ thành viên dạng ngang hoặc dọc.",
  shortcut: "Cài video và lời nhắn khi người khác tag bạn.",
  sc: "Xem, cài hoặc xóa Shortcut cá nhân.",
  update: "Xem lịch sử cập nhật; Owner có thể thêm và phát thông báo.",
  owner: "Xem thông tin liên hệ Owner.",
  addqtv: "Thêm QTV cho box bằng tag, reply hoặc UID.",
  delqtv: "Gỡ quyền QTV khỏi box.",
  listqtv: "Liệt kê QTV hiện tại của box.",
  rent: "Mở chức năng quản lý thuê bot (Owner)."
};
function renderSub(cat, prefix, db) {
  if (cat.isUpdate) {
    const ups = loadAutoUpdates(db).map((u, i) => `✧ #${i + 1} [${u.time}] ${u.title}\n   └─ Test: ${u.test.replace(/^!/, prefix)}`).join("\n");
    return `╔══════ ✦ CIBO SUPREME ✦ ══════╗\n◈ SUPREME UPDATE LOG\n╠══════════════════════════════╣\n${ups || "Chưa có bản cập nhật mới."}\n╠══════════════════════════════╣\n♛ Owner: ${prefix}update add <tên> | <lệnh test>\n↩ Gửi 0 để quay lại menu\n╚══════════════════════════════╝`;
  }
  const cmds = cat.cmds.map((c, i) => {
    const root = c.replace(/^!/, "").split(/[ <]/)[0].toLowerCase();
    const hint = COMMAND_GUIDES[root];
    return `✦ ${String(i + 1).padStart(2, "0")}  ${c.replace(/^!/, prefix)}${hint ? `  › ${hint}` : ""}`;
  }).join("\n");
  const note = cat.note ? `\n◈ NOTE: ${cat.note.replace(/!([a-z])/gi, `${prefix}$1`)}` : "";
  return `╔══════ ✦ CIBO VIP ✦ ══════╗\n◈ ${cat.name}\n╠══════════════════════════╣\n${cmds}${note}\n╠══════════════════════════╣\n➤ Gửi 0 để quay lại menu chính\n➤ ${prefix}menu tim <từ khóa> để tìm lệnh\n╚════ DARK LUXURY COMMANDS ════╝`;
}
function makeMenuPoster(isOwner, prefix, db) {
  const list = getList(isOwner), W = 1200, H = 1640, cv = createCanvas(W, H), ctx = cv.getContext("2d");
  const bg = ctx.createLinearGradient(0, 0, W, H); bg.addColorStop(0, "#05070f"); bg.addColorStop(.48, "#11152b"); bg.addColorStop(1, "#260b1a"); ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  for (let x = 0; x < W; x += 48) { ctx.strokeStyle = "rgba(212,175,95,.055)"; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  ctx.strokeStyle = "#d6b46a"; ctx.lineWidth = 5; ctx.strokeRect(24, 24, W - 48, H - 48); ctx.strokeStyle = "rgba(192,132,60,.7)"; ctx.lineWidth = 2; ctx.strokeRect(40, 40, W - 80, H - 80);
  ctx.textAlign = "center"; ctx.fillStyle = "#f6d991"; ctx.font = "bold 34px sans-serif"; ctx.fillText("✦  C I B O   B O T   V I P  ✦", W / 2, 105);
  ctx.fillStyle = "#fff"; ctx.font = "bold 66px sans-serif"; ctx.fillText("DARK LUXURY", W / 2, 190);
  ctx.fillStyle = "#b8c4dd"; ctx.font = "24px sans-serif"; ctx.fillText("SUPREME CONTROL CENTER  •  COMMAND DIRECTORY", W / 2, 238);
  const cols = 2, gap = 24, cardW = 540, cardH = 142, startX = 48, startY = 300;
  list.forEach((cat, i) => { const col = i % cols, row = Math.floor(i / cols), x = startX + col * (cardW + gap), y = startY + row * (cardH + 18);
    ctx.fillStyle = "rgba(12,18,36,.92)"; ctx.fillRect(x, y, cardW, cardH); ctx.strokeStyle = i === list.length - 1 ? "#e6c46f" : "#485a80"; ctx.lineWidth = 2; ctx.strokeRect(x, y, cardW, cardH);
    ctx.fillStyle = "#e6c46f"; ctx.font = "bold 30px sans-serif"; ctx.textAlign = "left"; ctx.fillText(String(cat.id).padStart(2,"0"), x + 24, y + 48);
    ctx.fillStyle = "#fff"; ctx.font = "bold 23px sans-serif"; const title = cat.name.replace(/[👑🆕]/g,"").trim(); ctx.fillText(title.slice(0, 34), x + 95, y + 48);
    ctx.fillStyle = "#9fb0cf"; ctx.font = "19px sans-serif"; ctx.fillText(cat.isUpdate ? "LỊCH SỬ PHIÊN BẢN MỚI" : `${cat.cmds.length} LỆNH • CHỌN SỐ ${cat.id}`, x + 95, y + 92);
  });
  ctx.textAlign = "center"; ctx.fillStyle = "#f4d58b"; ctx.font = "bold 25px sans-serif"; ctx.fillText(`GỬI SỐ 1–${list.length} ĐỂ MỞ DANH MỤC  •  0 ĐỂ QUAY LẠI`, W / 2, H - 125);
  ctx.fillStyle = "#b7c1d5"; ctx.font = "20px sans-serif"; ctx.fillText(`${prefix}menu tim <từ khóa>  •  SEARCH COMMANDS`, W / 2, H - 82);
  const dir = path.join(__dirname, "../data/cache"); if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const out = path.join(dir, `menu_${Date.now()}.png`); fs.writeFileSync(out, cv.toBuffer("image/png")); return out;
}
async function sendMenu(api, event, content, visual = false, isOwner = false, prefix = "!", db = null) {
  global.LAST_MENU_MSG = global.LAST_MENU_MSG || {};
  const oldId = global.LAST_MENU_MSG[event.threadID];
  if (oldId) {
    try { api.unsendMessage(oldId, () => {}); } catch (_) {}
    delete global.LAST_MENU_MSG[event.threadID];
  }
  let img = null, info = null;
  try {
    if (visual) {
      img = makeMenuPoster(isOwner, prefix, db || require("../core/database").getDB());
      info = await api.sendSafe({ body: content, attachment: fs.createReadStream(img) }, event.threadID, event.messageID, true);
    } else info = await api.sendSafe(content, event.threadID, event.messageID, true);
  } finally { if (img && fs.existsSync(img)) fs.unlink(img, () => {}); }
  if (info?.messageID) global.LAST_MENU_MSG[event.threadID] = info.messageID;
  return info;
}
async function openMenu(ctx) {
  const { api, event, args, isOwner, prefix, db } = ctx;
  const key = `${event.threadID}_${event.senderID}`;
  const list = getList(isOwner);
  const num = parseInt(args?.[0], 10);
  sessions.set(key, { isOwner, prefix, time: Date.now() });
  if (["tim", "search", "find"].includes(String(args?.[0] || "").toLowerCase())) {
    const q = args.slice(1).join(" ").trim().toLowerCase();
    if (!q) return sendMenu(api, event, `🔎 TÌM LỆNH\nDùng: ${prefix}menu tim <từ khóa>\nVí dụ: ${prefix}menu tim check`);
    const hits = list.flatMap(cat => cat.cmds.filter(cmd => cmd.toLowerCase().includes(q)).map(cmd => `• ${cmd.replace(/^!/, prefix)} — ${cat.name}`));
    return sendMenu(api, event, hits.length ? `🔎 KẾT QUẢ TÌM “${q}”\n${hits.slice(0, 30).join("\n")}` : `Không tìm thấy lệnh “${q}”.`);
  }
  if (!isNaN(num) && num >= 1 && num <= list.length) {
    const found = list.find(c => c.id === num);
    return sendMenu(api, event, renderSub(found, prefix, db));
  }
  return sendMenu(api, event, renderMain(isOwner, prefix, db), false, isOwner, prefix, db);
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
  await sendMenu(api, event, text, false, isOwner, prefix, db);
  return true;
}
async function updateCmd(ctx) {
  const { api, event, args, isOwner, prefix, db, saveDB } = ctx, ups = loadAutoUpdates(db), sub = (args[0] || "").toLowerCase();
  if ((sub === "tb" || sub === "broadcast") && isOwner) { const n = await broadcastRentUpdate(api, db, saveDB, true); return api.sendSafe(`📢 Đã gửi Thiệp Update VIP tới ${n} box!`, event.threadID, event.messageID); }
  if ((sub === "add" || sub === "fix") && isOwner) {
    const r = args.slice(1).join(" ").split("|").map(x => (x || "").trim());
    const feat = sub === "fix" ? "Nâng cấp & Vá lỗi hệ thống VIP" : r[0], fix = sub === "fix" ? r[0] : (r[1] || "Tối ưu hệ thống"), test = sub === "fix" ? (r[1] || "!menu") : (r[2] || "!menu");
    if (!feat && !fix) return api.sendSafe(`⚠️ Dùng: ${prefix}update add <tính năng> | <fix lỗi> | <lệnh test>`, event.threadID, event.messageID);
    const en = addNewUpdate(db, saveDB, { feat, fix, test }), img = await renderUpdatePoster(en, db, api).catch(() => null);
    const body = `✅ ĐÃ TẠO UPDATE MỚI & RESET TRẠNG THÁI!
🔖 ${en.ver} | ✨ ${en.feat}
🛠️ Fix: ${en.fix}
👉 Gõ ${prefix}update tb để phát toàn bộ box!`;
    return api.sendSafe(img ? { body, attachment: fs.createReadStream(img) } : body, event.threadID, event.messageID);
  }
  const latest = ups[0], img = latest ? await renderUpdatePoster(latest, db, api).catch(() => null) : null, txt = renderSub(getList(isOwner).find(c => c.isUpdate), prefix, db);
  return api.sendSafe(img ? { body: txt, attachment: fs.createReadStream(img) } : txt, event.threadID, event.messageID);
}
module.exports = { name: "menu", handleMenuReply, commands: { menu: openMenu, help: openMenu, update: updateCmd, new: updateCmd } };
