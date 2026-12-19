async function loveCmd({ api, event, user }) {
  const m = Object.entries(event.mentions || {});
  if (!m.length) return api.sendSafe("⚠️ Hãy @tag ít nhất 1 người để ghép đôi!", event.threadID, event.messageID);
  const p1 = m.length >= 2 ? String(m[0][1] || "").replace(/^@/, "") : user.name;
  const p2 = String((m.length >= 2 ? m[1][1] : m[0][1]) || "").replace(/^@/, "");
  const rate = Math.floor(Math.random() * 101);
  return api.sendSafe(`💞 GHÉP ĐÔI VUI ${"💞"}\n• ${p1} ✨ ${p2}\n• Độ hợp nhau ngẫu nhiên: ${rate}%\n• Chỉ là trò vui, không phải đánh giá thật.`, event.threadID, event.messageID);
}
const QUOTES = ["Thành công không phải đích đến mà là hành trình.", "Kỷ luật tạo nên sức mạnh vượt trội.", "Mỗi ngày học thêm một điều mới."];
const JOKES = ["Học không chơi đánh rơi tuổi trẻ, chơi không học vừa khỏe vừa vui.", "Máy tính hỏi sao thức khuya, mình bảo đang debug tương lai."];
module.exports = {
  name: "social_fun",
  title: "Giải trí lành mạnh",
  description: "Trò vui xã hội không dùng tiền cược hoặc phần thưởng đổi thưởng.",
  commands: {
    love: loveCmd,
    ship: loveCmd,
    rank: ({ api, event, user, group }) => {
      const sorted = Object.values(group.users || {}).sort((a, b) => (b.validMsgs || 0) - (a.validMsgs || 0));
      const idx = sorted.findIndex(u => String(u.uid) === String(user.uid)) + 1;
      return api.sendSafe(`🏆 XẾP HẠNG TRONG BOX\n• Hạng tương tác: #${idx || "-"} / ${sorted.length}\n• Tin hợp lệ: ${user.validMsgs || 0} tin\n• Hồ sơ chỉ thuộc box hiện tại.`, event.threadID, event.messageID);
    },
    quote: ({ api, event }) => api.sendSafe(`📜 DANH NGÔN:\n"${QUOTES[Math.floor(Math.random() * QUOTES.length)]}"`, event.threadID, event.messageID),
    joke: ({ api, event }) => api.sendSafe(`😂 TRUYỆN CƯỜI:\n${JOKES[Math.floor(Math.random() * JOKES.length)]}`, event.threadID, event.messageID)
  }
};
