const axios = require("axios");
const fs = require("fs");
const path = require("path");
module.exports = {
  name: "design",
  title: "Vẽ ảnh AI",
  commands: {
    ve: async ({ api, event, args, group }) => {
      const p = args.join(" ");
      if (!p) return api.sendSafe("⚠️ Nhập mô tả ảnh (tiếng Anh)!", event.threadID, event.messageID);
      const img = path.join(__dirname, `../temp_${Date.now()}.jpg`);
      try {
        const res = await axios.get(`https://image.pollinations.ai/prompt/${encodeURIComponent(p)}?width=768&height=768&nologo=true`, { responseType: "arraybuffer", timeout: 25000 });
        fs.writeFileSync(img, Buffer.from(res.data, "binary"));
        const info = await api.sendSafe({ body: `🖼️ Ảnh AI: "${p}"`, attachment: fs.createReadStream(img) }, event.threadID, event.messageID);\n        if (fs.existsSync(img)) fs.unlinkSync(img);\n        return info;
      } catch (e) {
        if (fs.existsSync(img)) fs.unlinkSync(img);
        return api.sendSafe("❌ Không thể tạo ảnh lúc này!", event.threadID, event.messageID);
      }
    }
  }
};

const { createCanvas } = require("canvas");
module.exports.commands.design = async ({ api, event, args, group }) => {
  const mode = (args[0] || "banner").toLowerCase();
  const raw = args.slice(1).join(" ").split("|");
  const title = (raw[0] || "CIBO BOT VIP").trim().toUpperCase();
  const sub = (raw[1] || "PEAK SUPREME EDITION • LUXURY").trim();
  const sizes = { banner: [1200, 500], poster: [700, 1000], avatar: [800, 800], info: [1000, 650] };
  const [w, h] = sizes[mode] || sizes.banner;
  const cv = createCanvas(w, h), ctx = cv.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, "#0a0a0c"); g.addColorStop(0.5, "#1f060c"); g.addColorStop(1, "#09090b");
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#e6c27a"; ctx.lineWidth = 10; ctx.strokeRect(24, 24, w - 48, h - 48);
  ctx.strokeStyle = "#b91c1c"; ctx.lineWidth = 3; ctx.strokeRect(40, 40, w - 80, h - 80);

  ctx.textAlign = "center";
  ctx.fillStyle = "#b91c1c"; ctx.font = "bold 26px Sans";
  ctx.fillText("✦ CIBO BOT VIP • DARK LUXURY STUDIO ✦", w / 2, h * 0.28);
  ctx.fillStyle = "#f5d78e"; ctx.font = `bold ${mode === "avatar" ? 54 : 64}px Sans`;
  ctx.fillText(title.slice(0, 28), w / 2, h * 0.50);
  ctx.fillStyle = "#e5e7eb"; ctx.font = "28px Sans";
  ctx.fillText(sub.slice(0, 48), w / 2, h * 0.64);
  ctx.fillStyle = "#e6c27a"; ctx.font = "italic 22px Sans";
  ctx.fillText(`Mẫu: ${mode.toUpperCase()} | PEAK SUPREME EDITION`, w / 2, h - 65);
  const out = path.join(__dirname, `../design_${Date.now()}.png`);
  fs.writeFileSync(out, cv.toBuffer("image/png"));
  const info = await api.sendSafe({ body: `🎨 Thiết kế Dark Luxury (${mode.toUpperCase()}) hoàn tất!`, attachment: fs.createReadStream(out) }, event.threadID, event.messageID);\n  if (fs.existsSync(out)) fs.unlinkSync(out);\n  return info;
};

module.exports.commands.boximg = async ({ api, event, args, group, db }) => {
  const { createCanvas } = require("canvas");
  const fs = require("fs"), path = require("path");
  const isVert = (args[0] || "ngang").toLowerCase().startsWith("d");
  let ti = null;
  try { ti = await new Promise(r => api.getThreadInfo(event.threadID, (e, d) => r(e ? null : d))); } catch {}
  const memMap = new Map();
  for (const u of (ti?.userInfo || [])) if (u?.id) memMap.set(String(u.id), u.name || String(u.id));
  for (const [id, n] of Object.entries(group?.interact?.names || {})) if (!memMap.has(String(id)) && /^\d+$/.test(id)) memMap.set(String(id), n);
  const members = [...memMap.entries()].map(([id, name]) => ({ id, name }));
  if (!members.length) return api.sendSafe("⚠️ Không lấy được danh sách thành viên box!", event.threadID, event.messageID);
  const cols = isVert ? 2 : 4, rows = Math.ceil(members.length / cols);
  const w = isVert ? 860 : 1440, h = 160 + rows * 72;
  const cv = createCanvas(w, h), ctx = cv.getContext("2d");
  ctx.fillStyle = "#0b0f19"; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#f59e0b"; ctx.lineWidth = 6; ctx.strokeRect(14, 14, w - 28, h - 28);
  ctx.fillStyle = "#fbbf24"; ctx.font = "bold 30px Sans"; ctx.textAlign = "center";
  ctx.fillText(`SƠ ĐỒ THÀNH VIÊN: ${(ti?.threadName || group?.name || "BOX VIP").toUpperCase()} (${members.length})`, w / 2, 70);
  ctx.textAlign = "left";
  const qtvs = new Set([...(group?.admins || []).map(String), ...Object.keys(group?.qtvList || {})]);
  const cw = (w - 72) / cols;
  members.forEach((m, i) => {
    const r = Math.floor(i / cols), c = i % cols, x = 36 + c * cw, y = 110 + r * 72;
    const isO = m.id === "100048899777855", isQ = qtvs.has(m.id);
    ctx.fillStyle = isO ? "#422006" : isQ ? "#0c4a6e" : "#1e293b"; ctx.fillRect(x, y, cw - 14, 58);
    ctx.fillStyle = isO ? "#facc15" : isQ ? "#38bdf8" : "#f8fafc"; ctx.font = "bold 18px Sans";
    ctx.fillText(`${i + 1}. ${isO ? "[OWNER] " : isQ ? "[QTV] " : ""}${m.name.slice(0, 19)}`, x + 12, y + 26);
    ctx.fillStyle = "#94a3b8"; ctx.font = "14px Sans"; ctx.fillText(`UID: ${m.id}`, x + 12, y + 48);
  });
  const dirCache = path.join(__dirname, "../data/cache");
  if (!fs.existsSync(dirCache)) fs.mkdirSync(dirCache, { recursive: true });
  const out = path.join(dirCache, `box_${Date.now()}.png`);
  fs.writeFileSync(out, cv.toBuffer("image/png"));
  const info = await api.sendSafe({ body: `🖼️ Sơ đồ thành viên box dạng ${isVert ? "DỌC" : "NGANG"} (${members.length} thành viên)`, attachment: fs.createReadStream(out) }, event.threadID, event.messageID);\n  if (fs.existsSync(out)) fs.unlinkSync(out);\n  return info;
};
module.exports.commands.boxmap = module.exports.commands.boximg;

const { renderBoxPoster, THEMES } = require("../core/boxPoster");
module.exports.commands.taoanhbox = async ({ api, event, args, group }) => {
  const { threadID, messageID } = event;
  const mode = (args[0] || "").toLowerCase();
  const eff = (args[1] || "neon").toLowerCase();
  if (!["ngang", "doc", "vuong"].includes(mode) || !THEMES[eff]) {
    return api.sendSafe(`🎨 TẠO ẢNH THÀNH VIÊN BOX SIÊU NÉT\n────────────────────\n👉 Cú pháp: !taoanhbox <ngang/doc/vuong> <hiệu ứng>\n✨ Các hiệu ứng có sẵn:\n  • neon (Cyberpunk Tím Xanh)\n  • hoangkim (Vàng Kim Đế Vương)\n  • galaxy (Vũ Trụ Huyền Ảo)\n  • huyetma (Đỏ Đen Ma Đạo)\n  • ngocbich (Xanh Ngọc Tiên Cảnh)\n💡 Ví dụ: !taoanhbox ngang neon`, threadID, messageID);
  }
  await api.sendSafe(`⏳ Đang tải 100% Avatar thành viên & dựng ảnh ${mode.toUpperCase()} hiệu ứng [${THEMES[eff].name}] siêu nét...`, threadID, messageID);
  const img = path.join(__dirname, `../box_${Date.now()}.png`);
  try {
    const ti = await new Promise((res, rej) => api.getThreadInfo(threadID, (e, d) => e ? rej(e) : res(d)));
    const posterMode = mode === "vuong" ? "vuong" : mode;
    const buf = await renderBoxPoster({ api, ti, threadID, group, botID: api.getCurrentUserID(), mode: posterMode, themeKey: eff });
    fs.writeFileSync(img, buf);
    const info = await api.sendSafe({ body: `🖼️ ẢNH THÀNH VIÊN BOX (${mode.toUpperCase()} • ${THEMES[eff].name})\n👑 Đầy đủ 100% Avatar Thành Viên & QTV!`, attachment: fs.createReadStream(img) }, threadID, messageID);\n    if (fs.existsSync(img)) fs.unlinkSync(img);\n    return info;
  } catch (e) {
    if (fs.existsSync(img)) fs.unlinkSync(img);
    return api.sendSafe(`❌ Lỗi tạo ảnh box: ${e.message}`, threadID, messageID);
  }
};
