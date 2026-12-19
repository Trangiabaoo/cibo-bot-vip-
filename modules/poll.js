const { saveDB } = require("../core/database");

function activePoll(group) {
  const poll = group?.poll;
  return poll && poll.status === "open" ? poll : null;
}

function renderResults(poll) {
  const counts = poll.options.map(() => 0);
  for (const choice of Object.values(poll.votes || {})) {
    if (Number.isInteger(choice) && counts[choice] !== undefined) counts[choice]++;
  }
  const total = Object.values(poll.votes || {}).length;
  const lines = poll.options.map((option, i) => {
    const count = counts[i];
    const pct = total ? Math.round(count * 100 / total) : 0;
    const bar = "▰".repeat(Math.round(pct / 10)) + "▱".repeat(10 - Math.round(pct / 10));
    return `${i + 1}. ${option}\n   ${bar} ${count} phiếu (${pct}%)`;
  });
  return `📊 KẾT QUẢ BÌNH CHỌN\n❓ ${poll.question}\n━━━━━━━━━━━━━━━━━━\n${lines.join("\n")}\n━━━━━━━━━━━━━━━━━━\n👥 Tổng lượt bình chọn: ${total}\n🔒 Danh tính người chọn không hiển thị.`;
}

function getOptionIndex(poll, raw) {
  const value = String(raw || "").trim();
  if (/^\d+$/.test(value)) {
    const index = Number(value) - 1;
    return index >= 0 && index < poll.options.length ? index : -1;
  }
  return poll.options.findIndex(option => option.toLocaleLowerCase("vi") === value.toLocaleLowerCase("vi"));
}

async function handlePoll({ api, event, args, prefix, group, isStaff }) {
  const { threadID, messageID, senderID } = event;
  const sub = String(args[0] || "info").toLowerCase();

  if (sub === "create" || sub === "tao") {
    if (activePoll(group)) return api.sendSafe("⚠️ Box đang có bình chọn mở. Hãy đóng bình chọn hiện tại trước khi tạo bình chọn mới.", threadID, messageID);
    const raw = String(event.body || "").trim().slice(String(prefix || "!").length).trim();
    const payload = raw.replace(/^poll\s+(?:create|tao)\s+/i, "");
    const parts = payload.split("|").map(x => x.trim()).filter(Boolean);
    if (parts.length < 3 || parts.length > 7) {
      return api.sendSafe(`⚠️ Cú pháp: ${prefix}poll create Câu hỏi | Lựa chọn 1 | Lựa chọn 2 [| Lựa chọn 3 ...]\n• Từ 2 đến 6 lựa chọn.\n• Ví dụ: ${prefix}poll create Chọn lịch họp | Thứ 7 | Chủ nhật`, threadID, messageID);
    }
    const question = parts.shift();
    if (question.length > 140 || parts.some(x => x.length > 70)) return api.sendSafe("⚠️ Câu hỏi tối đa 140 ký tự; mỗi lựa chọn tối đa 70 ký tự.", threadID, messageID);
    const unique = new Set(parts.map(x => x.toLocaleLowerCase("vi")));
    if (unique.size !== parts.length) return api.sendSafe("⚠️ Các lựa chọn không được trùng nhau.", threadID, messageID);
    if (group.poll?.status === "closed") {
      const archived = group.poll;
      const counts = archived.options.map(() => 0);
      for (const choice of Object.values(archived.votes || {})) {
        if (Number.isInteger(choice) && counts[choice] !== undefined) counts[choice]++;
      }
      if (!Array.isArray(group.pollHistory)) group.pollHistory = [];
      group.pollHistory.push({
        id: archived.id, question: archived.question, options: archived.options,
        counts, total: Object.values(archived.votes || {}).length,
        createdAt: archived.createdAt, closedAt: archived.closedAt || Date.now()
      });
      group.pollHistory = group.pollHistory.slice(-10);
    }
    group.poll = {
      id: String(Date.now()),
      question,
      options: parts,
      votes: {},
      status: "open",
      creatorId: String(senderID),
      createdAt: Date.now()
    };
    saveDB();
    return api.sendSafe(`🗳️ ĐÃ TẠO BÌNH CHỌN\n❓ ${question}\n━━━━━━━━━━━━━━━━━━\n${parts.map((x, i) => `${i + 1}. ${x}`).join("\n")}\n━━━━━━━━━━━━━━━━━━\n👉 Bình chọn: ${prefix}poll vote <số hoặc lựa chọn>\n📊 Xem kết quả: ${prefix}poll results\n🔒 Mỗi người có một phiếu và có thể đổi lựa chọn.`, threadID, messageID);
  }

  if (sub === "history" || sub === "lichsu") {
    const history = Array.isArray(group.pollHistory) ? group.pollHistory.slice(-5).reverse() : [];
    if (!history.length) return api.sendSafe("📭 Box chưa có lịch sử bình chọn đã lưu.", threadID, messageID);
    const lines = history.map((item, i) => {
      const result = (item.options || []).map((option, index) => `${index + 1}. ${option}: ${item.counts?.[index] || 0}`).join(" | ");
      return `${i + 1}. ${item.question}\n   ${result}\n   Tổng: ${item.total || 0} phiếu`;
    });
    return api.sendSafe("📚 LỊCH SỬ BÌNH CHỌN (5 GẦN NHẤT)\n━━━━━━━━━━━━━━━━━━\n" + lines.join("\n\n"), threadID, messageID);
  }

  const poll = activePoll(group);
  if (!poll) {
    const previous = group.poll;
    if (sub === "results" && previous?.status === "closed") return api.sendSafe(renderResults(previous) + "\n\n🔐 Bình chọn đã đóng.", threadID, messageID);
    return api.sendSafe(`📭 Box chưa có bình chọn đang mở.\nTạo mới: ${prefix}poll create Câu hỏi | A | B`, threadID, messageID);
  }

  if (sub === "vote" || sub === "chon") {
    const rawChoice = args.slice(1).join(" ").trim();
    const index = getOptionIndex(poll, rawChoice);
    if (index < 0) return api.sendSafe(`⚠️ Lựa chọn không hợp lệ. Hãy dùng số 1-${poll.options.length} hoặc nhập đúng nội dung lựa chọn.\n${poll.options.map((x, i) => `${i + 1}. ${x}`).join("\n")}`, threadID, messageID);
    const uid = String(senderID);
    const previous = poll.votes[uid];
    poll.votes[uid] = index;
    saveDB();
    return api.sendSafe(previous === undefined ? `✅ Đã ghi nhận phiếu của bạn: ${index + 1}. ${poll.options[index]}` : previous === index ? "ℹ️ Lựa chọn này đã được ghi nhận trước đó." : `🔄 Đã đổi phiếu sang: ${index + 1}. ${poll.options[index]}`, threadID, messageID);
  }

  if (sub === "results" || sub === "ketqua") return api.sendSafe(renderResults(poll), threadID, messageID);

  if (sub === "close" || sub === "dong") {
    if (!isStaff && String(poll.creatorId) !== String(senderID)) return api.sendSafe("⛔ Chỉ người tạo bình chọn hoặc QTV/Owner mới được đóng bình chọn.", threadID, messageID);
    poll.status = "closed";
    poll.closedAt = Date.now();
    saveDB();
    return api.sendSafe(renderResults(poll) + "\n\n🔐 Bình chọn đã đóng, không nhận thêm phiếu.", threadID, messageID);
  }

  return api.sendSafe(`🗳️ BÌNH CHỌN ĐANG MỞ\n❓ ${poll.question}\n━━━━━━━━━━━━━━━━━━\n${poll.options.map((x, i) => `${i + 1}. ${x}`).join("\n")}\n━━━━━━━━━━━━━━━━━━\n👉 ${prefix}poll vote <số hoặc lựa chọn>\n📊 ${prefix}poll results\n🔒 ${prefix}poll close (người tạo/QTV)`, threadID, messageID);
}

module.exports = {
  name: "poll",
  title: "Bình Chọn Nhóm",
  description: "Tạo bình chọn riêng từng box, một phiếu mỗi người, được đổi lựa chọn và lưu qua khởi động lại.",
  usage: ["!poll create <câu hỏi> | <A> | <B>", "!poll vote <số>", "!poll results", "!poll close", "!poll history"],
  commands: { poll: handlePoll }
};
