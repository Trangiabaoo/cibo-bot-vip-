const fs = require("fs");
const path = require("path");
const axios = require("axios");
const { createCanvas, loadImage } = require("canvas");
const { saveDB } = require("../core/database");

const MAX_PARTICIPANTS = 1500;
const MAX_TEXT = 500;

function activeEvent(group) {
  return group?.event?.status === "open" ? group.event : null;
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
  ctx.fillText("THAM GIA: !event thamgia   •   THỂ LỆ: !event xem", 90, 675);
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
        "👉 Gõ " + prefix + "event thamgia để tham gia.",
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
  const lines = [
    "╭━━━━━━ ✦ CIBO EVENT ✦ ━━━━━━╮",
    "┃ " + ev.title,
    "┣━━━━━━━━━━━━━━━━━━━━━━━━━━┫",
    "┃ 🎭 Thể loại: " + ev.type,
    "┃ 🥇 TOP 1: " + clean(ev.prizes?.top1 || ev.reward || "Chưa thiết lập", 100),
    "┃ 🥈 TOP 2: " + clean(ev.prizes?.top2 || "Chưa thiết lập", 100),
    "┃ 🥉 TOP 3: " + clean(ev.prizes?.top3 || "Chưa thiết lập", 100),
    "┃ 👥 Người tham gia: " + participantCount(ev),
    "┃ 📌 Trạng thái: " + (ev.status === "open" ? "ĐANG MỞ" : ev.status === "closed" ? "ĐÃ KẾT THÚC" : "ĐÃ HỦY"),
    "┃ 📝 " + ev.description,
    "┣━━━━━━━━━━━━━━━━━━━━━━━━━━┫",
    "┃ Tham gia: " + prefix + "event thamgia",
    "┃ Nộp bài: " + prefix + "event nop <nội dung>",
    "┃ Bảng điểm: " + prefix + "event top",
    "╰━━━━━━━━━━━━━━━━━━━━━━━━━━╯"
  ];
  if (ev.winnerId) lines.splice(lines.length - 1, 0, "┃ 👑 Người thắng: " + ev.winnerName + " (" + ev.winnerId + ")");
  return lines.join("\n");
}
async function handleEvent({ api, event, args, prefix, group, isStaff, db }) {
  const { threadID, messageID, senderID } = event;
  const sub = String(args[0] || "xem").toLowerCase();
  const current = group.event;
  const open = activeEvent(group);

  if (["tao", "create"].includes(sub)) {
    if (!isStaff) return api.sendSafe("⛔ Chỉ Owner hoặc QTV của chính box này mới được tạo sự kiện.", threadID, messageID);
    if (open) return api.sendSafe("⚠️ Box đang có sự kiện mở. Hãy kết thúc hoặc hủy trước khi tạo sự kiện mới.", threadID, messageID);
    const raw = String(event.body || "").trim().slice(String(prefix || "!").length).trim();
    const payload = raw.replace(/^event\s+(?:tao|create)\s+/i, "");
    const parts = payload.split("|").map(value => value.trim());
    if (parts.length < 3 || !parts[0] || !parts[1] || !parts[2]) {
      return api.sendSafe(
        "🎉 TẠO SỰ KIỆN CIBO\nCú pháp:\n" + prefix + "event tao <Tên sự kiện> | <Thể loại> | <Phần thưởng> | <Mô tả>\n" +
        "Ví dụ:\n" + prefix + "event tao Đại hội võ thuật | Thi đấu tính điểm | 500 xu + danh hiệu | Vượt thử thách kiến thức và tích điểm.\n" +
        "Bạn có thể tự đặt tên và thể lệ, không bị giới hạn trong mẫu có sẵn. Không thu phí tham gia.",
        threadID, messageID
      );
    }
    const title = clean(parts[0], 90), type = clean(parts[1], 55);
    const reward = clean(parts[2], 120), description = clean(parts.slice(3).join(" | ") || "Tham gia sự kiện và làm theo hướng dẫn của ban tổ chức.", 180);
    if (title.length < 3 || reward.length < 2) return api.sendSafe("⚠️ Tên sự kiện hoặc phần thưởng chưa hợp lệ.", threadID, messageID);
    if (current && current.status !== "open") {
      if (!Array.isArray(group.eventHistory)) group.eventHistory = [];
      group.eventHistory.push({
        title: current.title, status: current.status, createdAt: current.createdAt,
        closedAt: current.closedAt || Date.now(), winnerName: current.winnerName || null,
        participants: participantCount(current)
      });
      group.eventHistory = group.eventHistory.slice(-20);
    }
    try {
      const info = await new Promise(resolve => {
        let settled = false;
        const timer = setTimeout(() => { if (!settled) { settled = true; resolve(null); } }, 5000);
        const done = (err, data) => { if (!settled) { settled = true; clearTimeout(timer); resolve(err ? null : data); } };
        const ret = api.getThreadInfo(threadID, done);
        if (ret && typeof ret.then === "function") ret.then(data => done(null, data)).catch(() => done(true));
      });
      if (info?.threadName) group.name = clean(info.threadName, 100);
    } catch (_) {}
    const ev = {
      id: String(Date.now()) + "-" + String(threadID),
      title, type, reward, description,
      prizes: { top1: reward, top2: "Chưa thiết lập", top3: "Chưa thiết lập" },
      status: "open",
      creatorId: String(senderID),
      creatorRole: "BOX_STAFF",
      createdAt: Date.now(),
      participants: {},
      submissions: {},
      scores: {},
      winnerId: null,
      history: []
    };
    group.event = ev;
    saveDB();
    try {
      await sendPoster(api, ev, group, threadID, messageID, prefix);
    } catch (_) {
      await api.sendSafe(renderEvent(ev, prefix), threadID, messageID);
    }
    return;
  }

  if (["setthuong", "giaithuong", "prize", "setprize"].includes(sub)) {
    if (!isStaff) return api.sendSafe("⛔ Chỉ Owner/QTV của box này được thiết lập phần thưởng.", threadID, messageID);
    if (!open) return api.sendSafe("⚠️ Cần có sự kiện đang mở để thiết lập giải.", threadID, messageID);
    const raw = String(event.body || "").trim().slice(String(prefix || "!").length).trim();
    const payload = raw.replace(/^event\\s+(?:setthuong|giaithuong|prize|setprize)\\s+/i, "");
    const parts = payload.split("|").map(value => value.trim());
    if (!open.prizes) open.prizes = { top1: open.reward || "Chưa thiết lập", top2: "Chưa thiết lập", top3: "Chưa thiết lập" };
    if (parts.length === 2 && /^(top)?[123]$/i.test(parts[0]) && parts[1]) {
      const rank = parts[0].toLowerCase().replace("top", "");
      open.prizes["top" + rank] = clean(parts[1], 120);
    } else if (parts.length === 6 && parts.every(Boolean) &&
      /^(top)?1$/i.test(parts[0]) && /^(top)?2$/i.test(parts[2]) && /^(top)?3$/i.test(parts[4])) {
      open.prizes.top1 = clean(parts[1], 120);
      open.prizes.top2 = clean(parts[3], 120);
      open.prizes.top3 = clean(parts[5], 120);
    } else {
      return api.sendSafe(
        "🏆 THIẾT LẬP GIẢI THƯỞNG\\n" +
        "Từng giải: " + prefix + "event setthuong top1 | <giải nhất>\\n" +
        "Đủ 3 giải: " + prefix + "event setthuong top1 | <giải nhất> | top2 | <giải nhì> | top3 | <giải ba>\\n" +
        "Ví dụ: " + prefix + "event setthuong top1 | 1.000 xu + danh hiệu | top2 | 500 xu | top3 | 200 xu",
        threadID, messageID
      );
    }
    saveDB();
    await api.sendSafe(
      "✅ Đã cập nhật phần thưởng riêng cho box này:\\n🥇 TOP 1: " + open.prizes.top1 +
      "\\n🥈 TOP 2: " + open.prizes.top2 + "\\n🥉 TOP 3: " + open.prizes.top3,
      threadID, messageID
    );
    try { await sendPoster(api, open, group, threadID, messageID, prefix); } catch (_) {}
    return;
  }

  if (["xem", "info", "thongtin"].includes(sub)) {
    if (!current) return api.sendSafe("📭 Box này chưa có sự kiện. Owner/QTV có thể tạo bằng " + prefix + "event tao ...", threadID, messageID);
    return api.sendSafe(renderEvent(current, prefix), threadID, messageID);
  }
  if (["thamgia", "join"].includes(sub)) {
    if (!open) return api.sendSafe("⏳ Box hiện không có sự kiện đang mở.", threadID, messageID);
    const uid = String(senderID);
    if (!open.participants[uid] && participantCount(open) >= MAX_PARTICIPANTS) return api.sendSafe("⚠️ Đã đạt giới hạn người tham gia của sự kiện.", threadID, messageID);
    if (open.participants[uid]) return api.sendSafe("✅ Bạn đã có tên trong danh sách tham gia sự kiện này.", threadID, messageID);
    open.participants[uid] = { uid, name: clean(group.users?.[uid]?.name || uid, 70), joinedAt: Date.now() };
    saveDB();
    return api.sendSafe("🎉 Đăng ký thành công! Bạn đã tham gia: " + open.title + "\nGõ " + prefix + "event nop <nội dung> nếu sự kiện yêu cầu nộp bài.", threadID, messageID);
  }
  if (["nop", "submit"].includes(sub)) {
    if (!open) return api.sendSafe("⏳ Không có sự kiện đang mở.", threadID, messageID);
    if (!open.participants[String(senderID)]) return api.sendSafe("⚠️ Hãy tham gia trước bằng " + prefix + "event thamgia.", threadID, messageID);
    const submission = clean(args.slice(1).join(" "), MAX_TEXT);
    if (!submission) return api.sendSafe("⚠️ Nhập nội dung dự thi sau lệnh.", threadID, messageID);
    open.submissions[String(senderID)] = { text: submission, submittedAt: Date.now() };
    saveDB();
    return api.sendSafe("📨 Đã nhận bài dự thi của bạn. Ban tổ chức sẽ xem và chấm điểm.", threadID, messageID);
  }
  if (["diem", "score"].includes(sub)) {
    if (!isStaff) return api.sendSafe("⛔ Chỉ Owner/QTV box được chấm điểm.", threadID, messageID);
    if (!open) return api.sendSafe("⏳ Không có sự kiện đang mở.", threadID, messageID);
    const target = getTarget(event);
    const score = Number(args.find(value => /^\d{1,6}$/.test(value)));
    if (!target || !open.participants[target] || !Number.isInteger(score) || score < 0 || score > 100000) {
      return api.sendSafe("Cú pháp: " + prefix + "event diem @thành_viên <điểm> (thành viên phải tham gia trước).", threadID, messageID);
    }
    open.scores[target] = score;
    saveDB();
    return api.sendSafe("✅ Đã cập nhật điểm cho " + open.participants[target].name + ": " + score, threadID, messageID);
  }
  if (["top", "bangdiem"].includes(sub)) {
    if (!current) return api.sendSafe("📭 Chưa có sự kiện.", threadID, messageID);
    const rows = Object.entries(current.scores || {}).sort((a, b) => b[1] - a[1]).slice(0, 15);
    if (!rows.length) return api.sendSafe("📊 Chưa có điểm. Ban tổ chức có thể dùng " + prefix + "event diem @tag <điểm>.", threadID, messageID);
    return api.sendSafe("🏆 BẢNG ĐIỂM • " + current.title + "\n" + rows.map(([uid, score], i) => (i + 1) + ". " + (current.participants[uid]?.name || uid) + " — " + score + " điểm").join("\n"), threadID, messageID);
  }
  if (["ketthuc", "close", "finish"].includes(sub)) {
    if (!isStaff) return api.sendSafe("⛔ Chỉ Owner/QTV box được kết thúc sự kiện.", threadID, messageID);
    if (!open) return api.sendSafe("⚠️ Không có sự kiện đang mở.", threadID, messageID);
    const winnerId = getTarget(event);
    if (winnerId && !open.participants[winnerId]) return api.sendSafe("⚠️ Người thắng phải nằm trong danh sách tham gia sự kiện.", threadID, messageID);
    open.status = "closed";
    open.closedAt = Date.now();
    open.winnerId = winnerId || null;
    open.winnerName = winnerId ? open.participants[winnerId].name : null;
    saveDB();
    return api.sendSafe("🏁 ĐÃ KẾT THÚC SỰ KIỆN\n" + open.title + (winnerId ? "\n👑 Người thắng: " + open.winnerName + "\n🏆 Phần thưởng: " + open.reward : "\nBan tổ chức chưa công bố người thắng.") + "\n📊 Người tham gia: " + participantCount(open), threadID, messageID);
  }
  if (["huy", "cancel"].includes(sub)) {
    if (!isStaff) return api.sendSafe("⛔ Chỉ Owner/QTV box được hủy sự kiện.", threadID, messageID);
    if (!open) return api.sendSafe("⚠️ Không có sự kiện đang mở.", threadID, messageID);
    open.status = "cancelled";
    open.closedAt = Date.now();
    saveDB();
    return api.sendSafe("🛑 Đã hủy sự kiện: " + open.title, threadID, messageID);
  }
  if (["lichsu", "history"].includes(sub)) {
    const history = Array.isArray(group.eventHistory) ? group.eventHistory.slice(-5).reverse() : [];
    if (!history.length) return api.sendSafe("📭 Box chưa có lịch sử sự kiện.", threadID, messageID);
    return api.sendSafe("📚 LỊCH SỬ SỰ KIỆN RIÊNG BOX\n" + history.map((item, i) => (i + 1) + ". " + item.title + " — " + item.status).join("\n"), threadID, messageID);
  }
  return api.sendSafe(
    "🎉 CIBO EVENT • LỆNH NHANH\n" +
    prefix + "event tao <tên> | <thể loại> | <phần thưởng> | <mô tả>\n" +
    prefix + "event thamgia\n" + prefix + "event nop <nội dung>\n" +
    prefix + "event xem | top | diem @tag <điểm>\n" +
    prefix + "event setthuong top1 | <giải nhất> | top2 | <giải nhì> | top3 | <giải ba>\n" +
    prefix + "event ketthuc @tag | huy | lichsu\n" +
    "Chỉ Owner/QTV của box được tạo, chấm điểm và kết thúc. Thành viên tham gia miễn phí.",
    threadID, messageID
  );
}

module.exports = {
  name: "event",
  title: "Sự Kiện Riêng Từng Box",
  description: "Tạo sự kiện tùy biến, đăng poster AI theo tên box, nhận đăng ký và bài dự thi, chấm điểm và công bố người thắng.",
  usage: [
    "!event tao <tên> | <thể loại> | <phần thưởng> | <mô tả>",
    "!event thamgia",
    "!event nop <nội dung>",
    "!event xem",
    "!event setthuong top1 | <giải nhất> | top2 | <giải nhì> | top3 | <giải ba>",
    "!event top",
    "!event diem @tag <điểm>",
    "!event ketthuc @tag",
    "!event huy",
    "!event lichsu"
  ],
  commands: { event: handleEvent },
  activeEvent
};
