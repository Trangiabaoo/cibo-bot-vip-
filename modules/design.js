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
