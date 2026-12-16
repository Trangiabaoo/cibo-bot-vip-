module.exports = {
  name: "menu",
  title: "Danh sách lệnh",
  commands: {
    menu: async ({ api, event, prefix }) => {
      const msg = `🌟 DANH SÁCH LỆNH CIBO BOT 🌟
━━━━━━━━━━━━━━━━━━
🛡️ QUẢN LÝ NHÓM:
• ${prefix}kick / warn / unwarn / tagall
• ${prefix}anti / checktt
⚔️ TU TIÊN & KINH TẾ:
• ${prefix}tutien / nhapmon / dotpha / bxh
• ${prefix}work / daily / bal / pay / top
🎮 GIẢI TRÍ & AI:
• ${prefix}taixiu / baucua / chanle / xidach
• ${prefix}ai [câu hỏi] • ${prefix}ve [mô tả]
⚙️ HỆ THỐNG:
• ${prefix}owner • ${prefix}rent • ${prefix}shortcut
━━━━━━━━━━━━━━━━━━
💡 Thả cảm xúc vào tin nhắn bot để gỡ!`;
      return api.sendSafe(msg, event.threadID, event.messageID);
    },
    help: async (ctx) => module.exports.commands.menu(ctx)
  }
};
