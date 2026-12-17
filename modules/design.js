const axios = require("axios");
const fs = require("fs");
const path = require("path");
module.exports = {
  name: "design",
  title: "Vẽ ảnh AI",
  commands: {
    ve: async ({ api, event, args }) => {
      const p = args.join(" ");
      if (!p) return api.sendSafe("⚠️ Nhập mô tả ảnh (tiếng Anh)!", event.threadID, event.messageID);
      const img = path.join(__dirname, `../temp_${Date.now()}.jpg`);
      try {
        const res = await axios.get(`https://pollinations.ai{encodeURIComponent(p)}?width=768&height=768&nologo=true`, { responseType: "arraybuffer", timeout: 25000 });
        fs.writeFileSync(img, Buffer.from(res.data, "binary"));
        return api.sendMessage({ body: `🖼️ Ảnh AI: "${p}"`, attachment: fs.createReadStream(img) }, event.threadID, () => fs.existsSync(img) && fs.unlinkSync(img), event.messageID);
      } catch (e) {
        if (fs.existsSync(img)) fs.unlinkSync(img);
        return api.sendSafe("❌ Không thể tạo ảnh lúc này!", event.threadID, event.messageID);
      }
    }
  }
};

const { createCanvas } = require("canvas");
module.exports.commands.design = async ({ api, event, args }) => {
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
  return api.sendMessage({ body: `🎨 Thiết kế Dark Luxury (${mode.toUpperCase()}) hoàn tất!`, attachment: fs.createReadStream(out) }, event.threadID, () => fs.existsSync(out) && fs.unlinkSync(out), event.messageID);
};
