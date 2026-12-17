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

module.exports.commands.ask = module.exports.commands.ai;
module.exports.commands.imagine = (ctx) => ctx.modules.design?.commands?.ve(ctx);
module.exports.commands.summarize = async ({ api, event, args }) => {
  const txt = args.join(" ") || event.messageReply?.body || "";
  if (!txt) return api.sendSafe("⚠️ Nhập hoặc reply đoạn văn bản cần tóm tắt!", event.threadID, event.messageID);
  try {
    const res = await axios.get(`https://pollinations.ai{encodeURIComponent("Tóm tắt ngắn gọn bằng tiếng Việt đoạn văn sau: " + txt)}`, { timeout: 15000 });
    return api.sendSafe(`📝 TÓM TẮT AI:\n━━━━━━━━━━━━━━━━━━\n${res.data || "Không có kết quả."}`, event.threadID, event.messageID, true);
  } catch (_) {
    return api.sendSafe("❌ Lỗi kết nối AI khi tóm tắt!", event.threadID, event.messageID);
  }
};
