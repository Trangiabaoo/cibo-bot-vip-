const axios = require("axios");
async function askAI(p) {
  const r = await axios.get(`https://text.pollinations.ai/${encodeURIComponent(p)}?model=openai`, { timeout: 25000 });
  return typeof r.data === "string" ? r.data.trim() : JSON.stringify(r.data);
}
module.exports = {
  name: "ai",
  title: "Trí Tuệ Nhân Tạo",
  usage: ["!ai <câu hỏi>", "!ask <câu hỏi>", "!imagine <mô tả tiếng Việt/Anh>", "!summarize <văn bản>"],
  commands: {
    ai: async ({ api, event, args }) => {
      const q = args.join(" ").trim();
      if (!q) return api.sendSafe("⚠️ Nhập câu hỏi cho AI! Ví dụ: !ai Cách làm giàu", event.threadID, event.messageID);
      try {
        const ans = await askAI("Trả lời ngắn gọn, dễ hiểu bằng tiếng Việt: " + q);
        return api.sendSafe(`🤖 CIBO AI:\n━━━━━━━━━━━━━━\n${ans || "Không có phản hồi."}`, event.threadID, event.messageID, true);
      } catch {
        return api.sendSafe("❌ AI đang bận, thử lại sau vài giây nhé!", event.threadID, event.messageID);
      }
    },
    ask: async (ctx) => module.exports.commands.ai(ctx),
    imagine: async (ctx) => {
      const vi = ctx.args.join(" ").trim();
      if (!vi) return ctx.api.sendSafe("⚠️ Nhập mô tả ảnh bằng tiếng Việt! Ví dụ: !imagine mèo phi hành gia trên sao hỏa", ctx.event.threadID, ctx.event.messageID);
      try {
        const en = await askAI("Translate this image prompt to detailed English only, no explanation: " + vi);
        ctx.args = (en || vi).split(/\s+/);
      } catch {}
      return ctx.modules.design?.commands?.ve ? ctx.modules.design.commands.ve(ctx) : ctx.api.sendSafe("⚠️ Lỗi module vẽ ảnh.", ctx.event.threadID, ctx.event.messageID);
    },
    summarize: async ({ api, event, args }) => {
      const txt = args.join(" ") || event.messageReply?.body || "";
      if (!txt) return api.sendSafe("⚠️ Nhập hoặc reply đoạn văn bản cần tóm tắt!", event.threadID, event.messageID);
      try {
        const ans = await askAI("Tóm tắt ngắn gọn các ý chính bằng tiếng Việt:\n" + txt);
        return api.sendSafe(`📝 TÓM TẮT AI:\n━━━━━━━━━━━━━━\n${ans}`, event.threadID, event.messageID, true);
      } catch {
        return api.sendSafe("❌ Lỗi tóm tắt AI, thử lại sau!", event.threadID, event.messageID);
      }
    }
  }
};
