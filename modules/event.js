const fs = require("fs");
const path = require("path");
const axios = require("axios");
const { createCanvas, loadImage } = require("canvas");
const { saveDB } = require("../core/database");

const MAX_PARTICIPANTS = 1500;
const MAX_TEXT = 500;

function activeEvent(group) {
  return group?.event && ["open", "playing"].includes(group.event.status) ? group.event : null;
}
function reactRegistered(api, messageID) {
  if (!messageID || typeof api?.setMessageReaction !== "function") return;
  try { const result = api.setMessageReaction("✅", messageID, () => {}); if (result && typeof result.catch === "function") result.catch(() => {}); } catch (_) {}
}
function numberRange(ev) {
  const source = [ev?.type, ev?.description, ev?.rules].join(" ");
  const match = source.match(/(?:random|ngẫu nhiên|chọn số)[^0-9]{0,24}(\d{1,4})\s*(?:đến|tới|to|-|–)\s*(\d{1,4})/i);
  if (!match) return null;
  const min = Number(match[1]), max = Number(match[2]);
  return Number.isInteger(min) && Number.isInteger(max) && max >= min && max - min <= 5000 ? { min, max } : null;
}
function chooseUniqueNumber(ev) {
  const range = numberRange(ev); if (!range) return null;
  const used = new Set(Object.values(ev.participants || {}).map(p => p.number).filter(Number.isInteger));
  const available = []; for (let n = range.min; n <= range.max; n++) if (!used.has(n)) available.push(n);
  return available.length ? available[Math.floor(Math.random() * available.length)] : null;
}
async function startGame({ api, event, group, isStaff }) {
  const { threadID, messageID } = event;
  if (!isStaff) return api.sendSafe("⛔ Chỉ Owner/QTV của box này mới được bắt đầu trò chơi.", threadID, messageID);
  const ev = group?.event;
  if (!ev || ev.status !== "open") return api.sendSafe("⚠️ Box chưa mở đăng ký hoặc event không hợp lệ.", threadID, messageID);
  const ids = Object.keys(ev.participants || {});
  if (!ids.length) return api.sendSafe("⚠️ Chưa có thành viên đăng ký, chưa thể bắt đầu.", threadID, messageID);
  ev.registrationClosed = true; ev.status = "playing"; ev.startedAt = Date.now(); saveDB();
  let body = "🎮 EVENT ĐÃ BẮT ĐẦU: " + clean(ev.title, 90) + "\n📌 Thể lệ: " + clean(ev.rules, 420) + "\n👥 Người chơi hợp lệ: " + ids.length + "\n\n📣 DANH SÁCH NGƯỜI CHƠI:";
  const mentions = [];
  for (const uid of ids) {
    const p = ev.participants[uid], label = "@" + clean(p.name || uid, 48);
    body += "\n" + label;
    mentions.push({ tag: label, id: String(uid), fromIndex: body.lastIndexOf(label) });
  }
  const range = numberRange(ev);
  body += range
    ? "\n\n🎲 Mỗi người chọn một số từ " + range.min + " đến " + range.max + " bằng lệnh !event chon <số>. Không được trùng số."
    : "\n\nChỉ những thành viên được tag đã đăng ký. Hãy làm theo thể lệ của ban tổ chức.";
  return api.sendSafe({ body, mentions }, threadID, messageID, true);
}
function clean(value, max = 160) {
  return String(value || "").replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}
function fit(ctx, value, maxWidth, initialSize, minSize = 22) {
  let size = initialSize;
  do {
    ctx.font = "bold " + size + "px Sans";
    if (ctx.measureText(value).width <= maxWidth || size <= minSize) break;
    size -= 2;
  } while (size > minSize);
  return size;
}
async function buildPoster({ event, group, threadID }) {
  const width = 1280, height = 720;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  let background = null;
  const prompt = [
    "premium cinematic event poster background, no text, no letters, no logos",
    "ultra detailed, elegant dark luxury visual, dramatic lighting, refined gold highlights",
    "theme: " + event.title + ", " + event.type + ", " + event.description,
    "wide 16:9 composition, clean central negative space for typography, high resolution"
  ].join(", ");
  try {
    const response = await axios.get(
      "https://image.pollinations.ai/prompt/" + encodeURIComponent(prompt) + "?width=1280&height=720&nologo=true",
      { responseType: "arraybuffer", timeout: 35000, maxContentLength: 12 * 1024 * 1024 }
    );
    background = await loadImage(Buffer.from(response.data));
  } catch (_) {}

  if (background) {
    const scale = Math.max(width / background.width, height / background.height);
    const sw = background.width * scale, sh = background.height * scale;
    ctx.drawImage(background, (width - sw) / 2, (height - sh) / 2, sw, sh);
  } else {
    const gradient = ctx.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, "#090b16");
    gradient.addColorStop(0.48, "#24101d");
    gradient.addColorStop(1, "#05070d");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
    for (let i = 0; i < 18; i++) {
      ctx.strokeStyle = "rgba(230,194,122," + (0.025 + i * 0.002) + ")";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(width * 0.78, height * 0.5, 70 + i * 25, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  const shade = ctx.createLinearGradient(0, 0, width, 0);
  shade.addColorStop(0, "rgba(3,4,10,0.92)");
  shade.addColorStop(0.55, "rgba(3,4,10,0.70)");
  shade.addColorStop(1, "rgba(3,4,10,0.18)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = "#e8c77e";
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, width - 48, height - 48);
  ctx.strokeStyle = "rgba(232,199,126,0.42)";
  ctx.lineWidth = 1;
  ctx.strokeRect(42, 42, width - 84, height - 84);

  const boxName = clean(group?.name || ("BOX " + threadID), 70).toUpperCase();
  const title = clean(event.title, 90).toUpperCase();
  ctx.textAlign = "left";
  ctx.fillStyle = "#e8c77e";
  ctx.font = "bold 25px Sans";
  ctx.fillText("✦ CIBO BOT VIP • EVENT EXCLUSIVE ✦", 86, 132);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 30px Sans";
  ctx.fillText("BOX: " + boxName, 86, 190);
  ctx.fillStyle = "#f7d995";
  const titleSize = fit(ctx, title, 1040, 76, 34);
  ctx.font = "bold " + titleSize + "px Sans";
  ctx.fillText(title, 86, 330);
  ctx.fillStyle = "#f3f1ec";
  ctx.font = "30px Sans";
  ctx.fillText("SỰ KIỆN: " + clean(event.type, 55), 90, 405);
  const prizes = event.prizes || { top1: event.reward || "Chưa thiết lập", top2: "Chưa thiết lập", top3: "Chưa thiết lập" };
  [["TOP 1 • GIẢI NHẤT", prizes.top1], ["TOP 2 • GIẢI NHÌ", prizes.top2], ["TOP 3 • GIẢI BA", prizes.top3]].forEach((item, index) => {
    ctx.fillStyle = index === 0 ? "#f7d995" : "#f0e6d2";
    ctx.font = "bold 23px Sans";
    ctx.fillText(item[0] + ": " + clean(item[1] || "Chưa thiết lập", 70), 90, 455 + index * 58);
  });
  ctx.fillStyle = "#e7e7e7";
  ctx.font = "21px Sans";
  ctx.fillText(clean(event.description, 120), 90, 635);
  ctx.fillStyle = "#e8c77e";
  ctx.font = "bold 20px Sans";
  ctx.fillText("MỞ ĐĂNG KÝ: !event mo   •   THAM GIA: !event thamgia", 90, 675);
  return canvas.toBuffer("image/png");
}
async function sendPoster(api, event, group, threadID, messageID, prefix) {
  const file = path.join(__dirname, "../event_poster_" + String(threadID).replace(/[^\d]/g, "") + "_" + Date.now() + ".png");
  try {
    const buffer = await buildPoster({ event, group, threadID });
    fs.writeFileSync(file, buffer);
    return await api.sendSafe({
      body: "✦ SỰ KIỆN RIÊNG CỦA BOX: " + clean(group.name || threadID, 80) + "\n" +
        "🎉 " + event.title + "\n" +
        "🏆 Phần thưởng: " + event.reward + "\n" +
        "👉 QTV mở đăng ký bằng " + prefix + "event mo, sau đó thành viên dùng " + prefix + "event thamgia.",
      attachment: fs.createReadStream(file)
    }, threadID, messageID, true);
  } finally {
    try { if (fs.existsSync(file)) fs.unlinkSync(file); } catch (_) {}
  }
}
function getTarget(event) {
  const ids = Object.keys(event.mentions || {});
  if (ids.length) return String(ids[0]);
  if (event.messageReply?.senderID) return String(event.messageReply.senderID);
  return "";
}
function participantCount(ev) {
  return Object.keys(ev?.participants || {}).length;
}
function renderEvent(ev, prefix) {
  const participants = Object.values(ev.participants || {});
  return [
    "╭━━━━━━ ✦ CIBO EVENT ✦ ━━━━━━╮",
    "┃ " + ev.title,
    "┣━━━━━━━━━━━━━━━━━━━━━━━━━━┫",
    "┃ 🎭 Hình thức: " + ev.type,
    "┃ 📌 Thể lệ: " + ev.rules,
    "┃ 🥇 TOP 1: " + clean(ev.prizes?.top1 || "Chưa thiết lập", 100),
    "┃ 🥈 TOP 2: " + clean(ev.prizes?.top2 || "Chưa thiết lập", 100),
    "┃ 🥉 TOP 3: " + clean(ev.prizes?.top3 || "Chưa thiết lập", 100),
    "┃ 👥 Đã tham gia: " + participants.length,
    "┃ 👥 Giới hạn: " + (ev.maxParticipants || (numberRange(ev) ? numberRange(ev).max - numberRange(ev).min + 1 : "Không giới hạn")) + (ev.registrationClosed ? " • ĐÃ KHÓA ĐĂNG KÝ" : ""),
    "┃ 📍 Trạng thái: " + (ev.status === "draft" ? "CHỜ MỞ ĐĂNG KÝ" : ev.status === "open" ? "ĐANG ĐĂNG KÝ" : ev.status === "playing" ? "ĐANG CHƠI" : ev.status === "closed" ? "ĐÃ KẾT THÚC" : "ĐÃ HỦY"),
    "┣━━━━━━━━━━━━━━━━━━━━━━━━━━┫",
    "┃ Đăng ký: " + prefix + "event thamgia",
    "┃ Mở đăng ký: " + prefix + "event mo",
    "┃ Bắt đầu chơi: " + prefix + "batdau",
    "┃ Xem sự kiện: " + prefix + "event xem",
    "╰━━━━━━━━━━━━━━━━━━━━━━━━━━╯"
  ].join("\n");
}
function inferRules(type, description) {
  const value = (String(type) + " " + String(description)).toLowerCase();
  if (/quiz|đố vui|kiến thức|hỏi đáp|trắc nghiệm/.test(value))
    return "Bot đăng câu hỏi theo lượt; người chơi trả lời trực tiếp trong box. Ban tổ chức xác nhận đáp án đúng và công bố thứ hạng.";
  if (/game|liên quân|đấu giải|esport|thi đấu|tournament/.test(value))
    return "Người chơi đăng ký miễn phí, tự ghép trận theo thông báo của ban tổ chức; gửi kết quả trận đấu vào box. QTV xác nhận kết quả và công bố TOP 1–3.";
  if (/ảnh|photo|drawing|vẽ|sáng tạo|thiết kế|video|clip/.test(value))
    return "Người chơi đăng ký miễn phí và đăng tác phẩm trực tiếp trong box; ban tổ chức đánh giá theo tiêu chí đã công bố, sau đó công bố TOP 1–3.";
  if (/hoạt động|tương tác|điểm danh|tham gia/.test(value))
    return "Thành viên đăng ký và tham gia các hoạt động được thông báo trong box; ban tổ chức tổng hợp kết quả và công bố TOP 1–3.";
  return "Thành viên đăng ký miễn phí và làm theo hướng dẫn của ban tổ chức trong box. QTV xác nhận kết quả, chọn TOP 1–3 và công bố phần thưởng.";
}
function getTarget(event) {
  const ids = Object.keys(event.mentions || {});
  if (ids.length) return String(ids[0]);
  if (event.messageReply?.senderID) return String(event.messageReply.senderID);
  return "";
}
function participantCount(ev) { return Object.keys(ev?.participants || {}).length; }
async function startWizard({ api, event, group, isStaff }) {
  const { threadID, messageID, senderID } = event;
  if (!isStaff) return api.sendSafe("⛔ Chỉ Owner hoặc QTV của box này mới được tạo event.", threadID, messageID);
  if (activeEvent(group)) return api.sendSafe("⚠️ Box đang có event mở. Hãy kết thúc hoặc hủy trước.", threadID, messageID);
  group.eventDraft = { ownerId: String(senderID), step: 0, answers: [], startedAt: Date.now() };
  saveDB();
  return api.sendSafe("🎉 **BẮT ĐẦU TẠO EVENT**\nBot sẽ hỏi từng mục. Bạn chỉ cần REPLY tin nhắn của bot.\n\n**Bước 1/7:** Nhập tên sự kiện.", threadID, messageID, true);
}
async function handleWizardReply({ api, event, group, db, isStaff }) {
  const draft = group?.eventDraft;
  if (!draft || String(draft.ownerId) !== String(event.senderID)) return false;
  if (!isStaff) { delete group.eventDraft; saveDB(); await api.sendSafe("⛔ Quyền Owner/QTV đã thay đổi, bản nháp event bị hủy.", event.threadID, event.messageID); return true; }
  if (Date.now() - Number(draft.startedAt || 0) > 30 * 60 * 1000) { delete group.eventDraft; saveDB(); await api.sendSafe("⌛ Bản nháp event đã hết hạn sau 30 phút. Gõ !event batdau để tạo lại.", event.threadID, event.messageID); return true; }
  const botID = String(api.getCurrentUserID?.() || global.BOT_STATUS?.botID || "");
  if (!event.messageReply || String(event.messageReply.senderID || "") !== botID) return false;
  const answer = clean(event.body || "", 500);
  if (!answer) {
    await api.sendSafe("⚠️ Bạn hãy reply tin nhắn bot bằng nội dung chữ để tiếp tục.", event.threadID, event.messageID, true);
    return true;
  }
  draft.answers[draft.step] = answer;
  draft.step += 1;
  const prompts = [
    "Bước 2/6: Event thuộc thể loại nào? Ví dụ: Liên Quân, đố vui, ảnh, sáng tạo, hoạt động...",
    "Bước 3/6: Mô tả mục tiêu hoặc nội dung event.",
    "Bước 4/6: Thể lệ riêng hoặc tiêu chí thắng. Ghi 'mặc định' để bot tự áp dụng thể lệ theo loại event.",
    "Bước 5/6: Phần thưởng TOP 1.",
    "Bước 6/7: Phần thưởng TOP 2 và TOP 3, theo mẫu: giải nhì | giải ba.",
    "Bước 7/7: Số người chơi tối đa (nhập số, ví dụ 20; nhập 0 nếu không giới hạn)."
  ];
  if (draft.step < 7) {
    saveDB();
    await api.sendSafe("✦ Đã ghi nhận.\n\n" + prompts[draft.step - 1], event.threadID, event.messageID, true);
    return true;
  }
  const [title, type, description, customRules, top1, lowerPrizes, maxRaw] = draft.answers;
  const lower = String(lowerPrizes).split("|").map(v => clean(v, 120));
  const rules = /^(mặc định|auto|tự động)$/i.test(customRules) ? inferRules(type, description) : clean(customRules, 350) + " Bot áp dụng các nguyên tắc đăng ký miễn phí và công bố TOP 1–3.";
  const ev = {
    id: String(Date.now()) + "-" + String(event.threadID),
    title: clean(title, 90), type: clean(type, 55), description: clean(description, 180),
    rules, reward: clean(top1, 120),
    prizes: { top1: clean(top1, 120), top2: lower[0] || "Chưa thiết lập", top3: lower[1] || "Chưa thiết lập" },
    status: "draft", registrationClosed: true, maxParticipants: Math.max(0, Math.min(1500, parseInt(maxRaw, 10) || 0)) || null, creatorId: String(event.senderID), creatorRole: "BOX_STAFF",
    createdAt: Date.now(), participants: {}, winnerId: null, winnerName: null
  };
  if (!Array.isArray(group.eventHistory)) group.eventHistory = [];
  if (group.event && group.event.status !== "open") {
    group.eventHistory.push({ title: group.event.title, status: group.event.status, createdAt: group.event.createdAt, closedAt: group.event.closedAt || Date.now(), participants: participantCount(group.event) });
    group.eventHistory = group.eventHistory.slice(-20);
  }
  group.event = ev;
  delete group.eventDraft;
  saveDB();
  try {
    await sendPoster(api, ev, group, event.threadID, event.messageID, group.prefix || db.config?.prefix || "!");
  } catch (_) {
    await api.sendSafe(renderEvent(ev, group.prefix || db.config?.prefix || "!"), event.threadID, event.messageID);
  }
  return true;
}
async function handleEvent({ api, event, args, prefix, group, isStaff }) {
  const { threadID, messageID, senderID } = event;
  const sub = String(args[0] || "xem").toLowerCase();
  const current = group.event;
  const open = activeEvent(group);
  if (["batdau", "tao", "create", "start"].includes(sub)) {
    if (args[0] === "tao" || args[0] === "create") {
      return api.sendSafe("Cách mới: gõ " + prefix + "event batdau, sau đó reply từng câu hỏi của bot. Không cần nhập chuỗi dài.", threadID, messageID);
    }
    return startWizard({ api, event, group, isStaff });
  }
  if (["mo", "open"].includes(sub)) {
    if (!isStaff || !current || current.status !== "draft") return api.sendSafe("⛔ Chỉ Owner/QTV được mở đăng ký cho event đang chờ.", threadID, messageID);
    current.status = "open"; current.registrationClosed = false; current.openedAt = Date.now(); saveDB();
    return api.sendSafe("📣 ĐÃ MỞ ĐĂNG KÝ: " + current.title + "\n👥 Giới hạn: " + (current.maxParticipants || "Không giới hạn") + "\nGõ " + prefix + "event thamgia để đăng ký.", threadID, messageID);
  }
  if (["huytao", "cancelwizard"].includes(sub)) {
    if (group.eventDraft?.ownerId !== String(senderID) && !isStaff) return api.sendSafe("⛔ Bạn không có quyền hủy bản nháp.", threadID, messageID);
    delete group.eventDraft; saveDB();
    return api.sendSafe("Đã hủy bản nháp tạo event.", threadID, messageID);
  }
  if (["thamgia", "join"].includes(sub)) {
    if (!open || open.status !== "open" || open.registrationClosed) return api.sendSafe("⏳ Box hiện không nhận đăng ký mới.", threadID, messageID);
    const uid = String(senderID);
    if (open.participants[uid]) return api.sendSafe("✅ Bạn đã đăng ký event này rồi.", threadID, messageID);
    const range = numberRange(open);
    const inferredCap = range ? range.max - range.min + 1 : MAX_PARTICIPANTS;
    const cap = Math.min(MAX_PARTICIPANTS, Number(open.maxParticipants) || inferredCap);
    if (participantCount(open) >= cap) { open.registrationClosed = true; saveDB(); return api.sendSafe("⚠️ Event đã đủ số lượng và tự khóa đăng ký.", threadID, messageID); }
    open.participants[uid] = { uid, name: clean(group.users?.[uid]?.name || uid, 70), joinedAt: Date.now(), number: null };
    if (participantCount(open) >= cap) open.registrationClosed = true;
    saveDB(); reactRegistered(api, messageID);
    return api.sendSafe("🎉 Đăng ký thành công: " + open.title +
      (open.registrationClosed ? "\n🔒 Đã đủ số lượng, đăng ký tự động khóa." : "\nThể lệ: " + open.rules) +
      "\nBot đã xác nhận bằng dấu ✅ trên tin nhắn đăng ký của bạn.", threadID, messageID);
  }
  if (["chon", "choose", "pick"].includes(sub)) {
    if (!current || current.status !== "playing") return api.sendSafe("⏳ Trò chơi chưa bắt đầu.", threadID, messageID);
    const uid = String(senderID), player = current.participants?.[uid], range = numberRange(current);
    if (!player) return api.sendSafe("⛔ Bạn chưa đăng ký event này nên không thể chọn số.", threadID, messageID);
    if (!range) return api.sendSafe("ℹ️ Event này không sử dụng cơ chế chọn số.", threadID, messageID);
    const chosen = Number(args[1]);
    if (!Number.isInteger(chosen) || chosen < range.min || chosen > range.max) return api.sendSafe("⚠️ Hãy chọn một số từ " + range.min + " đến " + range.max + ". Ví dụ: " + prefix + "event chon 7", threadID, messageID);
    const duplicate = Object.entries(current.participants || {}).some(([id, p]) => id !== uid && Number(p.number) === chosen);
    if (duplicate) return api.sendSafe("❌ Số " + chosen + " đã có người chọn. Hãy chọn số khác.", threadID, messageID);
    player.number = chosen; player.numberChosenAt = Date.now(); saveDB();
    const selected = Object.values(current.participants || {}).filter(p => Number.isInteger(p.number)).length;
    const total = range.max - range.min + 1;
    return api.sendSafe("✅ Bạn đã chọn số " + chosen + " thành công.\n🎯 Đã có " + selected + "/" + total + " số được chọn.", threadID, messageID);
  }
  if (["xem", "info", "thongtin"].includes(sub)) {
    if (!current) return api.sendSafe("📭 Box chưa có event. QTV dùng " + prefix + "event batdau.", threadID, messageID);
    return api.sendSafe(renderEvent(current, prefix), threadID, messageID);
  }
  if (["top", "danhsach"].includes(sub)) {
    if (!current) return api.sendSafe("📭 Box chưa có event.", threadID, messageID);
    const rows = Object.values(current.participants || {});
    return api.sendSafe("👥 DANH SÁCH THAM GIA • " + current.title + "\n" + (rows.length ? rows.map((p, i) => (i + 1) + ". " + p.name).join("\n") : "Chưa có người đăng ký."), threadID, messageID);
  }
  if (["setthuong", "giaithuong", "prize"].includes(sub)) {
    if (!isStaff || !open) return api.sendSafe("⛔ Chỉ Owner/QTV của box đang có event mở mới được sửa giải.", threadID, messageID);
    const parts = String(event.body || "").slice(prefix.length).replace(/^event\s+(?:setthuong|giaithuong|prize)\s*/i, "").split("|").map(v => v.trim());
    if (parts.length !== 6 || !parts[0] || !parts[1] || !parts[2] || !parts[3] || !parts[4] || !parts[5]) return api.sendSafe("Cú pháp: " + prefix + "event setthuong top1 | giải nhất | top2 | giải nhì | top3 | giải ba", threadID, messageID);
    open.prizes = { top1: clean(parts[1], 120), top2: clean(parts[3], 120), top3: clean(parts[5], 120) };
    open.reward = open.prizes.top1; saveDB();
    try { await sendPoster(api, open, group, threadID, messageID, prefix); } catch (_) {}
    return api.sendSafe("✅ Đã cập nhật TOP 1–3 cho event của box này.", threadID, messageID);
  }
  if (["ketthuc", "close", "finish"].includes(sub)) {
    if (!isStaff || !open) return api.sendSafe("⛔ Chỉ Owner/QTV mới được kết thúc event đang mở.", threadID, messageID);
    const winnerId = getTarget(event);
    if (winnerId && !open.participants[winnerId]) return api.sendSafe("⚠️ Người được chọn phải đăng ký event trước.", threadID, messageID);
    open.status = "closed"; open.closedAt = Date.now();
    open.winnerId = winnerId || null; open.winnerName = winnerId ? open.participants[winnerId].name : null;
    saveDB();
    return api.sendSafe("🏁 EVENT ĐÃ KẾT THÚC: " + open.title + (winnerId ? "\n👑 Người thắng: " + open.winnerName : "\nBan tổ chức chưa chọn người thắng.") + "\n🥇 " + open.prizes.top1 + "\n🥈 " + open.prizes.top2 + "\n🥉 " + open.prizes.top3, threadID, messageID);
  }
  if (["huy", "cancel"].includes(sub)) {
    if (!isStaff || !open) return api.sendSafe("⛔ Chỉ Owner/QTV mới được hủy event đang mở.", threadID, messageID);
    open.status = "cancelled"; open.closedAt = Date.now(); saveDB();
    return api.sendSafe("🛑 Đã hủy event: " + open.title, threadID, messageID);
  }
  if (["lichsu", "history"].includes(sub)) {
    const history = Array.isArray(group.eventHistory) ? group.eventHistory.slice(-5).reverse() : [];
    return api.sendSafe(history.length ? "📚 LỊCH SỬ EVENT\n" + history.map((x, i) => (i + 1) + ". " + x.title + " — " + x.status).join("\n") : "📭 Chưa có lịch sử event.", threadID, messageID);
  }
  return api.sendSafe("🎉 CIBO EVENT\n" + prefix + "event batdau — tạo event bằng cách reply bot\n" + prefix + "event thamgia — đăng ký\n" + prefix + "event xem — xem thể lệ\n" + prefix + "event top — danh sách tham gia\n" + prefix + "event ketthuc — kết thúc (reply người thắng hoặc tag)\n" + prefix + "event huy — hủy event\n" + prefix + "event setthuong top1 | giải nhất | top2 | giải nhì | top3 | giải ba\n" + prefix + "event huytao — hủy bản nháp. Không còn lệnh nộp bài/chấm điểm.", threadID, messageID);
}
module.exports = {
  name: "event",
  title: "Sự Kiện Riêng Từng Box",
  description: "Tạo event theo hội thoại reply bot, tự đề xuất thể lệ theo loại sự kiện, đăng ký và công bố TOP 1–3.",
  usage: ["!event batdau", "!event mo", "!event thamgia", "!batdau", "!event xem", "!event top", "!event ketthuc", "!event huy", "!event setthuong top1 | giải nhất | top2 | giải nhì | top3 | giải ba"],
  commands: { event: handleEvent, batdau: startGame },
  activeEvent,
  handleWizardReply
};
