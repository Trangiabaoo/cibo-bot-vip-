const { saveDB } = require("../core/database");
const activeGames = new Map();

const WORDS = [
    { w: "TRÍ TUỆ NHÂN TẠO", h: "Công nghệ giúp máy tính suy nghĩ (4 từ)" },
    { w: "THIÊN ĐỊA VÔ CỰC", h: "Sự bao la vô tận của trời đất (4 từ)" },
    { w: "PHONG BA BÃO TÁP", h: "Thành ngữ chỉ nhiều gian nan thử thách (4 từ)" },
    { w: "CIBO BOT ĐẲNG CẤP", h: "Tên con bot VIP đang quản lý nhóm (4 từ)" }
];

const TRIVIA = [
    { q: "Hành tinh nào lớn nhất Hệ Mặt Trời?", a: "sao mộc" },
    { q: "Đỉnh núi nào cao nhất Việt Nam?", a: "fansipan" },
    { q: "Nguyên tố hóa học có ký hiệu Au là gì?", a: "vàng" },
    { q: "Thủ đô của Nhật Bản là thành phố nào?", a: "tokyo" }
];

module.exports = {
    name: "game",
    title: "Giải Trí & Minigame",
    description: "Đoán chữ, hỏi đáp kiến thức, tài xỉu và bảng xếp hạng điểm",
    usage: ["!doanchu", "!hoidap", "!traloi <đáp án>", "!taixiu <tài|xỉu> <tiền>", "!topdiem"],
    commands: { doanchu: wordGame, hoidap: quizGame, traloi: ansGame, taixiu: taiXiu, topdiem: topPoints }
};

async function wordGame({ api, event }) {
    const item = WORDS[Math.floor(Math.random() * WORDS.length)];
    const scr = item.w.split("").sort(() => Math.random() - 0.5).join(" ");
    activeGames.set(event.threadID, { ans: item.w.toLowerCase(), pts: 50, money: 800 });
    return api.sendSafe(`🧩 ĐOÁN CHỮ: [ ${scr} ]\n💡 Gợi ý: ${item.h}\n👉 Gõ: !traloi <đáp án>`, event.threadID, event.messageID);
}

async function quizGame({ api, event }) {
    const item = TRIVIA[Math.floor(Math.random() * TRIVIA.length)];
    activeGames.set(event.threadID, { ans: item.a.toLowerCase(), pts: 40, money: 600 });
    return api.sendSafe(`❓ HỎI ĐÁP: ${item.q}\n👉 Gõ: !traloi <đáp án>`, event.threadID, event.messageID);
}

async function ansGame({ api, event, args, user }) {
    const g = activeGames.get(event.threadID);
    if (!g) return api.sendSafe("ℹ️ Chưa có câu đố nào. Gõ !doanchu hoặc !hoidap!", event.threadID, event.messageID);
    if (args.join(" ").trim().toLowerCase() !== g.ans) return api.sendSafe("❌ Chưa chính xác, thử lại nhé!", event.threadID, event.messageID);
    activeGames.delete(event.threadID);
    user.gamePoints = (user.gamePoints || 0) + g.pts;
    user.balance += g.money; saveDB();
    return api.sendSafe(`🎉 CHÍNH XÁC! Đáp án: ${g.ans.toUpperCase()}\n🏆 ${user.name} nhận +${g.pts} Điểm & +${g.money} 💎!`, event.threadID, event.messageID);
}

async function taiXiu({ api, event, args, user }) {
    const c = (args[0] || "").toLowerCase(), bet = parseInt(args[1], 10);
    if (!["tai", "tài", "xiu", "xỉu"].includes(c) || isNaN(bet) || bet <= 0 || user.balance < bet) {
        return api.sendSafe("⚠️ Dùng: !taixiu <tài|xỉu> <tiền cược hợp lệ>", event.threadID, event.messageID);
    }
    const d1 = Math.floor(Math.random() * 6) + 1, d2 = Math.floor(Math.random() * 6) + 1, d3 = Math.floor(Math.random() * 6) + 1;
    const sum = d1 + d2 + d3, res = sum >= 11 ? "tài" : "xỉu";
    const win = (c === "tai" || c === "tài" ? "tài" : "xỉu") === res;
    if (win) { user.balance += bet; user.gamePoints = (user.gamePoints || 0) + 20; } else user.balance -= bet;
    saveDB();
    return api.sendSafe(`🎲 [${d1}-${d2}-${d3}] = ${sum} (${res.toUpperCase()})\n${win ? `🎉 Thắng +${bet} 💎` : `💸 Thua -${bet} 💎`} | Ví: ${user.balance} 💎`, event.threadID, event.messageID);
}

async function topPoints({ api, event, db }) {
    const list = Object.values(db.users).filter(u => (u.gamePoints || 0) > 0).sort((a, b) => b.gamePoints - a.gamePoints).slice(0, 10);
    if (!list.length) return api.sendSafe("📋 Chưa có ai ghi điểm giải trí.", event.threadID, event.messageID);
    return api.sendSafe(`🏆 BXH ĐIỂM GIẢI TRÍ\n━━━━━━━━━━\n` + list.map((u, i) => `#${i + 1} ${u.name} — ${u.gamePoints} điểm`).join("\n"), event.threadID, event.messageID);
}
