const axios = require("axios");
module.exports = {
  name: "ai",
  title: "Trí tuệ nhân tạo",
  commands: {
    ai: async ({ api, event, args }) => {
      const q = args.join(" ");
      if (!q) return api.sendSafe("⚠️ Nhập câu hỏi cho AI!", event.threadID, event.messageID);
      try {
        const res = await axios.get(`https://pollinations.ai{encodeURIComponent(q)}`, { timeout: 15000 });
        return api.sendSafe(`🤖 CIBO AI:\n\n${res.data || "Không có phản hồi."}`, event.threadID, event.messageID, true);
      } catch (e) {
        return api.sendSafe("❌ Lỗi kết nối AI, thử lại sau.", event.threadID, event.messageID);
      }
    }
  }
};
