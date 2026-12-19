const QRCode = require("qrcode");
const axios = require("axios");
const moment = require("moment-timezone");
const fs = require("fs");
const path = require("path");
const { getUser } = require("../core/database");

const CACHE_DIR = path.join(__dirname, "../data/cache");
if (!fs.existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true });

module.exports = {
    name: "utility",
    title: "Tiện Ích Thông Minh",
    description: "Tạo mã QR, dịch ngôn ngữ, tính toán, xem giờ, info & tìm kiếm Wikipedia",
    usage: ["!qr <nội dung>", "!dich <vi/en/ja/ko/zh> <văn bản>", "!calc <phép tính>", "!time", "!userinfo [@tag]", "!wiki <từ khóa>"],
    commands: { qr: makeQR, dich: translateTxt, calc: calcMath, time: showTime, userinfo: userProfile, wiki: wikiSearch }
};

async function makeQR({ api, event, args }) {
    const content = args.join(" ");
    if (!content) return api.sendSafe("⚠️ Nhập nội dung tạo mã QR!", event.threadID, event.messageID);
    const file = path.join(CACHE_DIR, `qr_${Date.now()}.png`);
    try {
        await QRCode.toFile(file, content, { width: 500, margin: 2 });
        await api.sendSafe({ body: `📱 Mã QR: "${content}"`, attachment: fs.createReadStream(file) }, event.threadID, event.messageID);
    } finally { if (fs.existsSync(file)) fs.unlink(file, () => {}); }
}

async function translateTxt({ api, event, args }) {
    const lang = (args[0] || "").toLowerCase(), txt = args.slice(1).join(" ");
    if (!lang || !txt) return api.sendSafe("⚠️ Dùng: !dich <vi/en/ja/ko/zh> <văn bản>", event.threadID, event.messageID);
    try {
        const r = await axios.get(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(lang)}&dt=t&q=${encodeURIComponent(txt)}`, { timeout: 10000 });
        return api.sendSafe(`🌐 DỊCH (${lang.toUpperCase()}):\n${r.data[0].map(i => i[0]).join("")}`, event.threadID, event.messageID);
    } catch (_) { return api.sendSafe("❌ Lỗi dịch thuật!", event.threadID, event.messageID); }
}

async function calcMath({ api, event, args }) {
    const expr = args.join(" ").replace(/[^0-9+\-*/().%\s]/g, "");
    if (!expr) return api.sendSafe("⚠️ Nhập phép tính hợp lệ!", event.threadID, event.messageID);
    try { return api.sendSafe(`🧮 ${expr} = ${Function(`"use strict";return (${expr})`)()}`, event.threadID, event.messageID); }
    catch (_) { return api.sendSafe("❌ Phép tính lỗi!", event.threadID, event.messageID); }
}

async function showTime({ api, event }) {
    const n = moment().tz("Asia/Ho_Chi_Minh");
    return api.sendSafe(`🕒 ${n.format("HH:mm:ss")} — Ngày ${n.format("DD/MM/YYYY")}`, event.threadID, event.messageID);
}

async function userProfile({ api, event, user }) {
    const m = Object.keys(event.mentions || {});
    const t = m.length ? getUser(m[0], (event.mentions[m[0]] || "Thành viên").replace(/^@/, "")) : user;
    return api.sendSafe(`👤 ${t.name} (${t.uid})\n💎 Linh Thạch: ${(t.balance + t.bank).toLocaleString()} | 🎮 Điểm: ${t.gamePoints || 0}`, event.threadID, event.messageID);
}

async function wikiSearch({ api, event, args }) {
    const q = args.join(" ");
    if (!q) return api.sendSafe("⚠️ Nhập từ khóa cần tìm!", event.threadID, event.messageID);
    try {
        const r = await axios.get(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(q)}`, { timeout: 10000 });
        if (r.data?.extract) return api.sendSafe(`📚 ${r.data.title}:\n${r.data.extract}`, event.threadID, event.messageID);
    } catch (_) {}
    return api.sendSafe("❌ Không tìm thấy thông tin!", event.threadID, event.messageID);
}

module.exports.commands.translate = translateTxt;
module.exports.commands.date = showTime;

module.exports.commands.ping = async ({ api, event }) => {
  const t0 = Date.now();
  const info = await api.sendSafe("🏓 Đang đo độ trễ...", event.threadID, event.messageID);
  const ms = Date.now() - t0;
  return api.sendSafe(`⚡ PONG! Tốc độ phản hồi: ${ms}ms (Proxy VN Active)`, event.threadID, info?.messageID || event.messageID);
};

module.exports.commands.info = ({ api, event, prefix }) => {
  return api.sendSafe(`🖤❤️💛 CIBO BOT VIP 🖤❤️💛\n✦ PEAK SUPREME EDITION ✦\n• Prefix: ${prefix}\n• Engine: Node.js + ws3-fca + Proxy VN\n• Gõ ${prefix}menu để mở bảng điều khiển`, event.threadID, event.messageID);
};

module.exports.commands.random = ({ api, event, args }) => {
  const raw = args.join(" ");
  if (raw.includes(",")) {
    const items = raw.split(",").map(s => s.trim()).filter(Boolean);
    const pick = items[Math.floor(Math.random() * items.length)];
    return api.sendSafe(`🎲 Kết quả ngẫu nhiên: ${pick}`, event.threadID, event.messageID);
  }
  const min = parseInt(args[0]) || 1, max = parseInt(args[1]) || 100;
  const val = Math.floor(Math.random() * (max - min + 1)) + min;
  return api.sendSafe(`🎲 Số ngẫu nhiên (${min}-${max}): ${val}`, event.threadID, event.messageID);
};

module.exports.commands.weather = async ({ api, event, args }) => {
  const city = args.join(" ") || "Ho Chi Minh";
  try {
    const res = await axios.get(`https://wttr.in/${encodeURIComponent(city)}?format=j1`, { timeout: 10000 });
    const cur = res.data?.current_condition?.[0];
    if (!cur) return api.sendSafe("❌ Không tìm thấy địa điểm này!", event.threadID, event.messageID);
    const desc = cur.lang_vi?.[0]?.value || cur.weatherDesc?.[0]?.value || "";
    return api.sendSafe(`🌤️ THỜI TIẾT: ${city.toUpperCase()}\n• Nhiệt độ: ${cur.temp_C}°C (Cảm giác: ${cur.FeelsLikeC}°C)\n• Trạng thái: ${desc}\n• Độ ẩm: ${cur.humidity}% | Gió: ${cur.windspeedKmph} km/h`, event.threadID, event.messageID);
  } catch (_) {
    return api.sendSafe("❌ Lỗi kết nối máy chủ thời tiết!", event.threadID, event.messageID);
  }
};
