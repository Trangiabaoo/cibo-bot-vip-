const axios = require("axios");
const fs = require("fs");
const path = require("path");

module.exports = {
  name: "design",
  aliases: ["ve", "anhai", "art"],
  description: "Tạo ảnh AI theo mô tả",
  execute: async ({ api, event, args }) => {
    const prompt = args.join(" ");
    if (!prompt) return api.sendMessage("⚠️ Nhập mô tả ảnh (nên dùng tiếng Anh). VD: !ve cyberpunk cat in vietnam", event.threadID, event.messageID);

    api.sendMessage("🎨 Đang vẽ ảnh AI, chờ 5-10 giây...", event.threadID, event.messageID);
    const imgPath = path.join(__dirname, `../temp_${Date.now()}.jpg`);

    try {
      const url = `https://pollinations.ai{encodeURIComponent(prompt)}?width=768&height=768&nologo=true`;
      const res = await axios.get(url, { responseType: "arraybuffer", timeout: 25000 });
      fs.writeFileSync(imgPath, Buffer.from(res.data, "binary"));

      api.sendMessage({
        body: `🖼️ Ảnh AI theo yêu cầu: "${prompt}"`,
        attachment: fs.createReadStream(imgPath)
      }, event.threadID, () => {
        if (fs.existsSync(imgPath)) fs.unlinkSync(imgPath);
      }, event.messageID);
    } catch (e) {
      if (fs.existsSync(imgPath)) fs.unlinkSync(imgPath);
      api.sendMessage("❌ Không thể tạo ảnh lúc này, thử lại sau nhé!", event.threadID, event.messageID);
    }
  }
};
