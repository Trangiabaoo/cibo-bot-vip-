const axios = require("axios");

module.exports = {
  name: "ai",
  aliases: ["gpt", "ask", "hoi"],
  description: "Hỏi đáp trí tuệ nhân tạo",
  execute: async ({ api, event, args }) => {
    const query = args.join(" ");
    if (!query) return api.sendMessage("⚠️ Nhập câu hỏi cho AI. VD: !ai Viết thơ về tình bạn", event.threadID, event.messageID);

    api.sendMessage("🤖 Đang suy nghĩ...", event.threadID, async (err, info) => {
      try {
        const res = await axios.get(`https://pollinations.ai{encodeURIComponent(query)}`, { timeout: 15000 });
        const reply = res.data || "AI không có phản hồi.";
        api.editMessage ? api.editMessage(`🤖 **CIBO AI:**\n\n${reply}`, info.messageID) : api.sendMessage(`🤖 **CIBO AI:**\n\n${reply}`, event.threadID, event.messageID);
      } catch (e) {
        api.sendMessage("❌ Lỗi kết nối máy chủ AI, vui lòng thử lại sau.", event.threadID, event.messageID);
      }
    }, event.messageID);
  }
};
