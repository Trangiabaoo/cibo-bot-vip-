module.exports = {
  name: "menu",
  aliases: ["help", "lenh"],
  description: "Xem danh sách lệnh của CIBO BOT",
  execute: async ({ api, event }) => {
    const msg = `🌟 **DANH SÁCH LỆNH CIBO BOT** 🌟
━━━━━━━━━━━━━━━━━━
🛡️ **QUẢN LÝ NHÓM:**
• !kick / !warn / !unwarn / !tagall / !setname
• !anti (bật/tắt chống spam, link, tag)
• !checktt (xem top tương tác tuần/tổng)

⚔️ **TU TIÊN & KINH TẾ:**
• !tutien / !nhapmon / !dotpha / !bxh
• !work / !daily / !bal / !pay / !top

🎮 **GIẢI TRÍ & AI:**
• !taixiu / !baucua / !chanle / !xidach / !slot
• !ai [câu hỏi] • !ve [mô tả ảnh]
• !act (đấm, đá, ôm, hôn...)

⚙️ **HỆ THỐNG & THUÊ BOT:**
• !rent (kiểm tra hạn thuê) • !shortcut
━━━━━━━━━━━━━━━━━━
💡 *Thả cảm xúc vào tin nhắn bot để gỡ!*`;
    return api.sendMessage(msg, event.threadID, event.messageID);
  }
};
