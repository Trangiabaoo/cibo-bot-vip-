const fs = require("fs");
const path = require("path");
const { createCanvas } = require("canvas");
const { saveDB } = require("../core/database");
const { loadAutoUpdates, addNewUpdate, broadcastRentUpdate, renderUpdatePoster } = require("../core/changelog");
const sessions = new Map();
const CATS = [
  { id: 1, name: "HỆ THỐNG CƠ BẢN", cmds: ["!help", "!ping", "!info", "!prefix", "!time", "!date", "!calc", "!translate", "!qr", "!dich", "!wiki", "!userinfo", "!id", "!boxid", "!timlenh <từ khóa>"] },
  { id: 2, name: "THẾ GIỚI TU TIÊN", cmds: ["!tutien create <Chính|Ma>", "!tutien info", "!tuluyen", "!dotpha", "!pk @tag", "!boss", "!trangbi [mua <ID>]", "!toptutien"] },
  { id: 3, name: "KINH TẾ & LINH THẠCH", cmds: ["!bal [@tag]", "!money", "!sodu", "!daily", "!work", "!pay @tag <tiền>", "!bank <gui|rut> <tiền>", "!topbal", "!topcoin", "!lichsu", "!setbal @tag <tiền>"] },
  { id: 4, name: "TƯƠNG TÁC & GIẢI TRÍ", cmds: ["!check", "!checkall", "!checkngay", "!checktuan", "!checkthang", "!profile", "!resetcheck", "!xacnhan", "!huyreset", "!doanchu", "!hoidap", "!traloi", "!topdiem", "!poll create <câu hỏi> | <A> | <B>", "!poll vote <số>", "!poll results", "!poll close", "!poll history", "!event batdau (reply từng câu hỏi)", "!event mo", "!event thamgia", "!batdau", "!event chon <số>", "!event xem", "!event top", "!event ketthuc", "!event huy", "!diemdanh", "!topdiemdanh"] },
  { id: 5, name: "QUẢN LÝ THÀNH VIÊN", cmds: ["!add <UID>", "!kick @tag", "!setname <tên>", "!setnick @tag <tên>", "!members", "!boxinfo", "!boxid", "!id [@tag]", "!qtvset @tag", "!warn @tag <lý do>", "!warns @tag", "!unwarn @tag", "!warn list"] },
  { id: 6, name: "BẢO MẬT & NỘI QUY", cmds: ["!antitag on/off", "!antilink on/off", "!antisticker on/off", "!antiimage on/off", "!antivideo on/off", "!antispam <loại> <on/off>", "!security", "!rule", "!welcome on/off", "!setwelcome <nội dung>", "!goodbye <on/off|nội dung>", "!ban @tag", "!unban @tag", "!mute @tag", "!unmute @tag", "!tagall"] },
  { id: 7, name: "CHỦ BOT & QUẢN TRỊ", cmds: ["!admin list", "!admin add @tag", "!admin remove @tag", "!unsend on/off", "!unsend time <giây>", "!audit [số]", "!auditcheck", "!boxstats"] },
  { id: 8, name: "SHORTCUT & TƯƠNG TÁC", cmds: ["!shortcut", "!sc msg <nội dung>", "!sc video", "!sc xem", "!sc list", "!sc xoa", "!da @tag", "!dam @tag", "!tat @tag", "!om @tag", "!hon @tag", "!setaction <lệnh> <nội dung>"] },
  { id: 9, name: "THIẾT KẾ & ẢNH BOX", cmds: ["!design", "!ve", "!boximg ngang", "!boxmap ngang", "!taoanhbox ngang", "!taoanhbox doc", "!taoanhbox vuong"], note: "🖼️ Lệnh boximg, boxmap và taoanhbox dùng chung bộ dựng poster: lấy danh sách thành viên, phân tầng Owner/QTV và tải avatar từng UID. Có thể chọn hiệu ứng neon, hoangkim, galaxy, huyetma hoặc ngocbich." },
  { id: 10, name: "TRỢ LÝ AI", cmds: ["!ai", "!ask", "!imagine", "!summarize"] },
  { id: 11, name: "ĐIỀU KHIỂN BOT", cmds: ["!bot on", "!bot off", "!bot status", "!botontv <thời gian>", "!prefix <ký tự>"] },
  { id: 12, name: "🎰 CIBO CASINO", cmds: ["!casino", "!tx <tài|xỉu>", "!slot", "!poker", "!blackjack", "!roulette", "!baccarat", "!soicau", "!soicau tx", "!soicau chanle", "!duDoan tx", "!lichsutx", "!casinotop"], note: "Trò chơi mô phỏng không đặt cược; kết quả thắng/thua và điểm thành tích không quy đổi. Hoạt ảnh xúc xắc hiển thị đúng kết quả đã xác định." }
];
const RENT_CAT = { id: 13, name: "THUÊ BOT (CHỈ CHỦ BOT)", cmds: ["!thue check", "!thue add <ID> <ngày> <tên>", "!thue list", "!thue giahan <ID> <ngày>", "!thue del <ID>", "!thue history", "!thue stats"] };
function getList(isOwner) {
  const updateId = isOwner ? 14 : 13;
  return [...CATS, ...(isOwner ? [RENT_CAT] : []), { id: updateId, name: "TRUNG TÂM CẬP NHẬT", isUpdate: true, cmds: [] }];
}
function renderMain(isOwner, prefix, db) {
  const list = getList(isOwner);
  const latest = loadAutoUpdates(db)[0];
  const commandCount = Number(global.BOT_COMMAND_COUNT || 0);
  const icons = {1:"◈",2:"⚔",3:"◇",4:"✧",5:"♙",6:"⬡",7:"♛",8:"⌘",9:"▧",10:"✺",11:"⚙",12:"🎰",13:"♜",14:"✦"};
  const rows = list.map(cat => {
    const id = String(cat.id).padStart(2, "0");
    const label = cat.name;
    const suffix = cat.isUpdate && latest?.ver ? "  ·  " + latest.ver : "";
    return "┃ " + (cat.isUpdate ? "✦" : icons[cat.id]) + "  " + id + "  " + label + suffix;
  }).join("\n");
  const ownerUid = db?.config?.owners?.[0] || "100048899777855";
  return "╭━━━━━━━━━━ ✦ ━━━━━━━━━━╮\n" +
    "       C I B O  B O T  V I P\n" +
    "          P E A K  S U P R E M E\n" +
    "     PRIVATE MESSENGER CONTROL\n" +
    "┣━━━━━━━━━━━━━━━━━━━━━━━━━━┫\n" +
    "┃  ◈  " + commandCount + " LỆNH  ·  " + list.length + " DANH MỤC\n" +
    "┣━━━━━━━━━━━━━━━━━━━━━━━━━━┫\n" +
    rows + "\n" +
    "┣━━━━━━━━━━━━━━━━━━━━━━━━━━┫\n" +
    "┃ ⌕  MENU  ·  Gửi 01–" + String(list.length).padStart(2, "0") + " để mở\n" +
    "┃ ⌕  TÌM  ·  " + prefix + "menu tim <từ khóa>\n" +
    "┃ ↻  UPDATE  ·  " + prefix + "update xem\n" +
    "┣━━━━━━━━━━━━━━━━━━━━━━━━━━┫\n" +
    "┃  ♛  OWNER  ·  BẢO TRẦN\n" +
    "┃  UID: " + ownerUid + "\n" +
    "┃  ☎  0943 157 274\n" +
    "┃  FB: facebook.com/share/1LFQh4kQmx\n" +
    "┣━━━━━━━━━━━━━━━━━━━━━━━━━━┫\n" +
    "┃  THUÊ BOT  ·  HỢP TÁC  ·  HỖ TRỢ\n" +
    "╰━━━━━━━━━━ ✦ PEAK SUPREME ✦ ━╯";
}

const COMMAND_GUIDES = {
  help: "Mở menu hướng dẫn; gửi số để xem danh mục.",
  menu: "Mở menu chính; gửi số để chọn danh mục.",
  ping: "Kiểm tra bot có phản hồi và độ trễ.",
  diemdanh: "Điểm danh một lần mỗi ngày; dữ liệu riêng từng box.",
  topdiemdanh: "Xem bảng xếp hạng điểm danh của box hiện tại.",
  audit: "Owner, Admin Bot hoặc QTV xem nhật ký thao tác quản trị của box.",
  auditcheck: "Kiểm tra tính toàn vẹn chuỗi nhật ký quản trị của box.",
  boxstats: "Xem thống kê thành viên, lệnh và điểm danh của box.",
  timlenh: "Tìm lệnh theo tên, mô tả hoặc danh mục.",
  info: "Xem thông tin phiên bản và prefix.",
  prefix: "Xem hoặc đổi prefix theo quyền được cấp.",
  owner: "Xem thông tin liên hệ Owner.",
  time: "Xem giờ hiện tại tại Việt Nam.",
  date: "Xem ngày hiện tại.",
  calc: "Tính biểu thức số học.",
  translate: "Dịch văn bản.",
  dich: "Dịch văn bản theo ngôn ngữ đích.",
  weather: "Tra cứu thời tiết theo thành phố.",
  random: "Tạo kết quả ngẫu nhiên.",
  qr: "Tạo mã QR từ nội dung nhập vào.",
  wiki: "Tìm thông tin tóm tắt trên Wikipedia.",
  userinfo: "Xem hồ sơ thành viên.",
  id: "Xem UID người dùng.",
  boxid: "Xem ID nhóm Messenger.",
  tutien: "Tạo nhân vật hoặc xem hồ sơ tu tiên.",
  tuluyen: "Tu luyện để tích lũy tu vi.",
  dotpha: "Đột phá khi đạt điều kiện tu vi.",
  pk: "Thách đấu nhân vật khác trong hệ thống tu tiên.",
  boss: "Tham gia hoạt động Boss trong game tu tiên.",
  trangbi: "Xem hoặc mua trang bị tu tiên.",
  toptutien: "Xem bảng xếp hạng tu tiên.",
  tuvi: "Xem cảnh giới và tiến độ tu tiên.",
  exp: "Xem kinh nghiệm tu luyện.",
  breakthrough: "Thử đột phá khi đủ điều kiện.",
  cultivation: "Mở thông tin hệ thống tu tiên.",
  addtuvi: "Chủ bot/QTV điều chỉnh dữ liệu tu tiên.",
  settuvi: "Thiết lập cảnh giới theo quyền được cấp.",
  canhgioitutien: "Xem danh sách cảnh giới.",
  canhgioi: "Xem cảnh giới hiện tại.",
  sanboss: "Mở hoạt động săn Boss.",
  tudo: "Xem thông tin tu đạo.",
  deotrangbi: "Quản lý trang bị nhân vật.",
  stat: "Xem chỉ số nhân vật.",
  nangstat: "Nâng chỉ số theo hệ thống tu tiên.",
  bal: "Xem số dư ví và ngân hàng.",
  money: "Xem tài khoản tiền tệ.",
  sodu: "Xem số dư hiện tại.",
  balance: "Xem tài khoản thành viên.",
  daily: "Điểm danh nhận xu theo thời gian chờ.",
  work: "Làm nhiệm vụ nhận xu.",
  pay: "Chuyển xu cho thành viên được tag.",
  bank: "Gửi hoặc rút xu ngân hàng.",
  topbal: "Xem bảng xếp hạng số dư.",
  topcoin: "Xem bảng xếp hạng xu.",
  lichsu: "Xem lịch sử giao dịch.",
  setbal: "Admin Bot đặt số dư theo quyền.",
  transfer: "Chuyển xu cho thành viên.",
  rich: "Xem bảng xếp hạng tài sản.",
  coin: "Xem thông tin ví và ngân hàng.",
  shop: "Xem cửa hàng vật phẩm.",
  buy: "Mua vật phẩm theo mã.",
  check: "Xem thống kê tương tác.",
  checkall: "Xem tổng tương tác.",
  checkngay: "Xem thống kê hôm nay.",
  checktuan: "Xem thống kê tuần.",
  checkthang: "Xem thống kê tháng.",
  profile: "Xem hồ sơ thành viên.",
  resetcheck: "Chủ bot/QTV tạo yêu cầu đặt lại; cần xác nhận.",
  xacnhan: "Xác nhận thao tác reset đang chờ.",
  huyreset: "Hủy thao tác reset đang chờ.",
  doanchu: "Mở trò đoán chữ.",
  hoidap: "Mở câu hỏi kiến thức.",
  traloi: "Gửi đáp án cho câu hỏi đang mở.",
  topdiem: "Xem bảng điểm minigame.",
  poll: "Tạo và quản lý bình chọn riêng trong từng box; mỗi người một phiếu, có thể đổi lựa chọn.",
  event: "Owner/QTV tạo event theo box, mở đăng ký bằng !event mo và bắt đầu bằng !batdau; bot xác nhận đăng ký bằng ✅, khóa khi đủ số lượng, tag riêng người chơi đã đăng ký và kiểm tra lựa chọn không trùng theo thể lệ. Dữ liệu riêng từng box.",
  add: "Thêm thành viên theo UID hoặc thao tác QTV.",
  warn: "Ghi nhận cảnh cáo riêng trong box; không tự động kick.",
  warns: "Xem lịch sử cảnh cáo của thành viên trong box.",
  warnings: "Xem lịch sử cảnh cáo của thành viên trong box.",
  unwarn: "Xóa các cảnh cáo của thành viên trong box.",
  kick: "QTV mời thành viên rời nhóm.",
  setname: "Đổi tên nhóm.",
  setnick: "Đổi biệt danh thành viên.",
  members: "Xem danh sách thành viên.",
  boxinfo: "Xem thông tin nhóm.",
  qtvset: "Cấp quyền quản trị nhóm.",
  addqtv: "Thêm QTV bot cho box.",
  delqtv: "Gỡ QTV bot khỏi box.",
  listqtv: "Liệt kê QTV bot của box.",
  ban: "QTV áp dụng lệnh cấm thành viên theo quy định nhóm.",
  unban: "Gỡ trạng thái cấm theo quyền QTV.",
  mute: "Tắt quyền nhắn tin của thành viên.",
  unmute: "Mở lại quyền nhắn tin.",
  tagall: "Gửi thông báo gắn thẻ theo quyền QTV.",
  antitag: "Bật/tắt bảo vệ chống tag hàng loạt.",
  unban: "Gỡ lệnh cấm thành viên.",
  mute: "Tạm khóa quyền nhắn tin của thành viên.",
  unmute: "Mở lại quyền nhắn tin của thành viên.",
  tagall: "Gắn thẻ thành viên theo quyền QTV.",
  groupinfo: "Xem thông tin nhóm.",
  nickname: "Đổi biệt danh thành viên.",
  antilink: "Bật/tắt kiểm soát liên kết.",
  antisticker: "Bật/tắt kiểm soát sticker.",
  antiimage: "Bật/tắt kiểm soát hình ảnh.",
  antivideo: "Bật/tắt kiểm soát video.",
  antispam: "Cấu hình chống spam nhóm.",
  security: "Xem trạng thái bảo mật nhóm.",
  rule: "Xem hoặc cấu hình nội quy nhóm.",
  welcome: "Bật/tắt lời chào thành viên mới.",
  antispam: "Cấu hình chống spam theo loại nội dung.",
  setwelcome: "Thiết lập nội dung lời chào.",
  goodbye: "Bật/tắt hoặc đổi lời tạm biệt.",
  goodbye: "Bật/tắt hoặc tùy chỉnh lời tạm biệt riêng của box.",
  admin: "Quản lý Admin Bot theo quyền Owner.",
  bot: "Bật, tắt hoặc xem trạng thái bot.",
  botontv: "Mở quyền thành viên dùng bot trong thời hạn.",
  unsend: "Cấu hình tự thu hồi hoặc thu hồi tin nhắn được reply.",
  shortcut: "Cài video/lời nhắn; !sc list xem danh sách shortcut Owner/QTV đã cài trong box.",
  sc: "Xem thử shortcut cá nhân, liệt kê shortcut trong box bằng !sc list hoặc xóa shortcut.",
  setaction: "Tùy chỉnh nội dung hiệu ứng tương tác.",
  da: "Hiệu ứng tương tác với thành viên được tag.",
  dam: "Hiệu ứng tương tác với thành viên được tag.",
  tat: "Hiệu ứng tương tác với thành viên được tag.",
  om: "Hiệu ứng tương tác thân thiện với thành viên.",
  hon: "Hiệu ứng tương tác vui nhộn với thành viên.",
  design: "Tạo ảnh thiết kế theo mẫu Dark Luxury.",
  ve: "Gửi mô tả để tạo ảnh AI.",
  boximg: "Tạo poster box ngang/dọc có avatar thành viên.",
  boxmap: "Tạo poster box có avatar thành viên.",
  taoanhbox: "Tạo poster ngang/dọc/vuông, đầy đủ avatar.",
  ai: "Đặt câu hỏi cho trợ lý AI.",
  ask: "Đặt câu hỏi cho trợ lý AI.",
  imagine: "Tạo yêu cầu hình ảnh từ mô tả.",
  summarize: "Tóm tắt nội dung được cung cấp.",
  thue: "Kiểm tra hoặc quản lý hợp đồng thuê bot (Owner).",
  rent: "Lệnh tương thích cho hệ thống thuê bot.",
  casino: "Mở danh mục trò chơi mô phỏng CIBO CASINO.",
  tx: "Chọn Tài hoặc Xỉu; bot lắc xúc xắc, phát hoạt ảnh và công bố thắng/thua.",
  slot: "Quay máy Slot mô phỏng, không đặt cược.",
  poker: "Chơi Poker mô phỏng và so kết quả bài.",
  blackjack: "Chơi Blackjack mô phỏng, rút bài và so điểm.",
  roulette: "Quay Roulette mô phỏng, không đặt cược.",
  baccarat: "Chơi Baccarat mô phỏng, so điểm hai tay bài.",
  soicau: "Thống kê lịch sử Tài/Xỉu và Chẵn/Lẻ; không đảm bảo dự đoán.",
  duDoan: "Dự đoán tham khảo dựa trên tần suất lịch sử.",
  lichsutx: "Xem lịch sử kết quả Tài/Xỉu trong box.",
  casinotop: "Xem bảng thành tích Casino của box."
};
function renderSub(cat, prefix, db) {
  if (cat.isUpdate) {
    const ups = loadAutoUpdates(db).map((u, i) =>
      "┃ ✧ " + String(i + 1).padStart(2, "0") + "  [" + (u.time || "Mới") + "] " + (u.title || u.feat || "Cập nhật hệ thống") + "\n" +
      "┃    ↳ Kiểm tra: " + String(u.test || "!menu").replace(/^!/, prefix)
    ).join("\n");
    return "╭━━━━━━ ✦ CIBO BOT VIP ✦ ━━━━━━╮\n" +
      "┃          UPDATE CENTER\n" +
      "┣━━━━━━━━━━━━━━━━━━━━━━━━━━━━┫\n" +
      (ups || "┃ Chưa có bản cập nhật mới.") + "\n" +
      "┣━━━━━━━━━━━━━━━━━━━━━━━━━━━━┫\n" +
      "┃ Owner: " + prefix + "update create <tính năng> | <lệnh mới> | <lệnh sửa> | <fix> | <test>\n" +
      "┃ Gửi 0 để quay lại trang chủ\n" +
      "╰━━━━━━━━━━ PEAK SUPREME ━━━━━╯";
  }
  const cmds = cat.cmds.map((command, i) => {
    const root = command.replace(/^!/, "").split(/[ <]/)[0].toLowerCase();
    const hint = COMMAND_GUIDES[root];
    const shown = command.replace(/^!/, prefix);
    return "┃ " + String(i + 1).padStart(2, "0") + "  " + shown + (hint ? "\n┃     ↳ " + hint : "");
  }).join("\n");
  const note = cat.note ? "\n┣━━━━━━━━━━━━━━━━━━━━━━━━━━━━┫\n┃ ✧ GHI CHÚ: " + cat.note.replace(/!([a-z])/gi, prefix + "$1") : "";
  return "╭━━━━━━ ✦ CIBO BOT VIP ✦ ━━━━━━╮\n" +
    "┃  DANH MỤC " + String(cat.id).padStart(2, "0") + "\n" +
    "┃  " + cat.name + "\n" +
    "┣━━━━━━━━━━━━━━━━━━━━━━━━━━━━┫\n" +
    cmds + note + "\n" +
    "┣━━━━━━━━━━━━━━━━━━━━━━━━━━━━┫\n" +
    "┃  0  ·  Trang chủ\n" +
    "┃  " + prefix + "menu tim <từ khóa>\n" +
    "╰━━━━━━━━━━ PEAK SUPREME ━━━━━╯";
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
    if (!q) return sendMenu(api, event, `🔎 TÌM KIẾM LỆNH\nCách dùng: ${prefix}menu tim <từ khóa>\nVí dụ: ${prefix}menu tim check`);
    const hits = list.flatMap(cat => cat.cmds.filter(cmd => cmd.toLowerCase().includes(q)).map(cmd => `• ${cmd.replace(/^!/, prefix)} — ${cat.name}`));
    return sendMenu(api, event, hits.length ? `🔎 KẾT QUẢ CHO “${q}”\n${hits.slice(0, 30).join("\n")}` : `Không tìm thấy lệnh “${q}”.`);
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
function formatUpdate(item, prefix) {
  if (!item) return "✦ CIBO BOT VIP • UPDATE CENTER\nChưa có bản cập nhật được phát hành.";
  return [
    "╭━━━━ ✦ CIBO BOT VIP • UPDATE CENTER ✦ ━━━━╮",
    "┃ PHIÊN BẢN: " + (item.ver || "VIP"),
    "┃ NGÀY: " + (item.time || "—"),
    "┣━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┫",
    "✦ TÍNH NĂNG MỚI",
    item.feat || item.title || "—",
    item.newCommands ? "✧ LỆNH MỚI\n" + item.newCommands : "",
    item.changedCommands ? "↻ LỆNH ĐƯỢC ĐIỀU CHỈNH\n" + item.changedCommands : "",
    "⚙ SỬA LỖI\n" + (item.fix || "—"),
    "➜ KIỂM TRA: " + String(item.test || "!menu").replace(/^!/, prefix),
    "╰━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━╯"
  ].filter(Boolean).join("\n");
}
async function updateCmd(ctx) {
  const { api, event, args, isOwner, prefix, db } = ctx;
  const persist = ctx.saveDB || saveDB;
  if (!db.config) db.config = {};
  const sub = String(args[0] || "latest").toLowerCase();
  const history = loadAutoUpdates(db);

  if (["create", "add", "fix"].includes(sub)) {
    if (!isOwner) return api.sendSafe("⛔ Chỉ Owner được tạo bản cập nhật.", event.threadID, event.messageID);
    const parts = args.slice(1).join(" ").split("|").map(x => x.trim());
    const draft = {
      feat: String(parts[0] || "").slice(0, 1200),
      newCommands: String(parts[1] || "").slice(0, 1000),
      changedCommands: String(parts[2] || "").slice(0, 1000),
      fix: String(parts[3] || "Tối ưu hệ thống").slice(0, 1200),
      test: String(parts[4] || "!menu").slice(0, 120),
      createdAt: Date.now()
    };
    if (!draft.feat) return api.sendSafe(
      "Cách dùng:\n" + prefix + "update create <tính năng> | <lệnh mới> | <lệnh chỉnh sửa> | <sửa lỗi> | <lệnh test>",
      event.threadID, event.messageID
    );
    db.config.updateDraft = draft;
    persist();
    return api.sendSafe("📝 ĐÃ LƯU BẢN NHÁP UPDATE\n\n" + formatUpdate({ ...draft, ver: "BẢN NHÁP", time: "Chưa phát hành" }, prefix) +
      "\n\nDùng " + prefix + "update preview để xem lại hoặc " + prefix + "update publish sau khi bản cập nhật đã triển khai.", event.threadID, event.messageID);
  }

  if (sub === "preview") {
    const draft = db.config.updateDraft;
    return api.sendSafe(draft
      ? "👁 XEM TRƯỚC BẢN NHÁP\n" + formatUpdate({ ...draft, ver: "BẢN NHÁP", time: "Chưa phát hành" }, prefix)
      : "Không có bản nháp. Owner tạo bằng " + prefix + "update create ...", event.threadID, event.messageID);
  }

  if (sub === "cancel") {
    if (!isOwner) return api.sendSafe("⛔ Chỉ Owner được hủy bản nháp.", event.threadID, event.messageID);
    if (!db.config.updateDraft) return api.sendSafe("Không có bản nháp để hủy.", event.threadID, event.messageID);
    db.config.updateDraft = null; persist();
    return api.sendSafe("🗑 Đã hủy bản nháp; không gửi thông báo tới nhóm thuê.", event.threadID, event.messageID);
  }

  if (sub === "publish" || sub === "phathanh") {
    if (!isOwner) return api.sendSafe("⛔ Chỉ Owner được phát hành bản cập nhật.", event.threadID, event.messageID);
    const draft = db.config.updateDraft;
    if (!draft?.feat) return api.sendSafe("Không có bản nháp. Tạo trước bằng " + prefix + "update create ...", event.threadID, event.messageID);
    const item = addNewUpdate(db, persist, draft);
    db.config.updateDraft = null;
    persist();
    const sent = await broadcastRentUpdate(api, db, persist, false);
    const active = Object.values(db.rentals || {}).filter(r => {
      const expiry = Number(r?.expireAt || 0);
      return expiry > Date.now() || expiry > 8640000000000000;
    }).length;
    const pending = Math.max(0, active - (item.sentTo || []).length);
    return api.sendSafe(
      "✅ ĐÃ PHÁT HÀNH " + item.ver + "\n📢 Đã gửi thành công: " + sent + " box\n" +
      "⏳ Còn chờ gửi lại: " + pending + " box\n" +
      "Lệnh " + prefix + "update sẽ hiển thị bản mới nhất.",
      event.threadID, event.messageID
    );
  }

  if (sub === "resend" || sub === "tb" || sub === "broadcast") {
    if (!isOwner) return api.sendSafe("⛔ Chỉ Owner được gửi lại thông báo.", event.threadID, event.messageID);
    const latest = history[0];
    if (!latest) return api.sendSafe("Chưa có bản cập nhật.", event.threadID, event.messageID);
    const sent = await broadcastRentUpdate(api, db, persist, true);
    return api.sendSafe("📢 Đã yêu cầu gửi lại bản " + latest.ver + " tới " + sent + " box.", event.threadID, event.messageID);
  }

  if (sub === "history" || sub === "lichsu") {
    const lines = history.slice(0, 10).map((item, i) =>
      (i + 1) + ". " + (item.ver || "VIP") + " • " + (item.time || "—") + "\n" +
      "   " + (item.feat || item.title || "Cập nhật hệ thống")
    );
    return api.sendSafe("📚 LỊCH SỬ CẬP NHẬT\n" + (lines.join("\n\n") || "Chưa có lịch sử."), event.threadID, event.messageID);
  }

  return api.sendSafe(formatUpdate(history[0], prefix), event.threadID, event.messageID);
}module.exports = { name: "menu", handleMenuReply, commands: { menu: openMenu, help: openMenu, update: updateCmd, new: updateCmd } };
