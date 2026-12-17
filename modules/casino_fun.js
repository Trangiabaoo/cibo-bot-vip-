const { saveDB } = require("../core/database");
let jackpotPool = 25000;

function checkBet(api, event, user, rawBet) {
  const bet = parseInt(rawBet, 10);
  if (isNaN(bet) || bet < 100 || bet > 50000) {
    api.sendSafe("⚠️ Mức cược xu ảo hợp lệ: 100 - 50,000 Xu!", event.threadID, event.messageID);
    return null;
  }
  if ((user.balance || 0) < bet) {
    api.sendSafe("❌ Số dư xu ảo không đủ để đặt cược!", event.threadID, event.messageID);
    return null;
  }
  return bet;
}
function logCasino(user, game, delta) {
  if (!Array.isArray(user.casinoHistory)) user.casinoHistory = [];
  user.casinoHistory.unshift(`${game}: ${delta >= 0 ? "+" : ""}${delta} Xu`);
  if (user.casinoHistory.length > 15) user.casinoHistory.pop();
  saveDB();
}

async function casinoInfo({ api, event }) {
  return api.sendSafe(`🎰 CASINO CLUB • PEAK SUPREME 🎰\n━━━━━━━━━━━━━━━━━━\n• !taixiu <tai|xiu> <cược>\n• !dice <1-6> <cược> (x5)\n• !flip <ngua|sap> <cược> (x1.95)\n• !guess <1-10> <cược> (x8)\n• !spin <cược> / !jackpot <cược>\n💎 Quỹ Jackpot ảo hiện tại: ${jackpotPool.toLocaleString()} Xu\n📜 Luật: Chỉ dùng xu ảo, cược 100 - 50.000 Xu.`, event.threadID, event.messageID);
}
async function diceCmd({ api, event, args, user }) {
  const pick = parseInt(args[0], 10);
  if (isNaN(pick) || pick < 1 || pick > 6) return api.sendSafe("⚠️ Chọn mặt xúc xắc (1-6) + tiền cược!", event.threadID, event.messageID);
  const bet = checkBet(api, event, user, args[1]); if (!bet) return;
  const roll = Math.floor(Math.random() * 6) + 1;
  const win = roll === pick ? bet * 4 : -bet;
  user.balance += win; if (win < 0) jackpotPool += Math.floor(bet * 0.2);
  logCasino(user, "Dice", win);
  return api.sendSafe(`🎲 XÚC XẮC: Ra mặt [${roll}] (Bạn chọn [${pick}])\n${win > 0 ? `🎉 THẮNG +${(bet * 5).toLocaleString()} Xu` : `💸 THUA -${bet.toLocaleString()} Xu`}\n💰 Ví hiện có: ${user.balance.toLocaleString()} Xu`, event.threadID, event.messageID);
}

async function flipCmd({ api, event, args, user }) {
  const side = (args[0] || "").toLowerCase();
  if (!["ngua", "sap"].includes(side)) return api.sendSafe("⚠️ Dùng: !flip <ngua|sap> <cược>", event.threadID, event.messageID);
  const bet = checkBet(api, event, user, args[1]); if (!bet) return;
  const res = Math.random() < 0.5 ? "ngua" : "sap";
  const win = res === side ? Math.floor(bet * 0.95) : -bet;
  user.balance += win; logCasino(user, "Flip", win);
  return api.sendSafe(`🪙 TUNG ĐỒNG XU: Kết quả [${res.toUpperCase()}]\n${win > 0 ? `🎉 THẮNG +${(bet + win).toLocaleString()} Xu` : `💸 THUA -${bet.toLocaleString()} Xu`}\n💰 Ví: ${user.balance.toLocaleString()} Xu`, event.threadID, event.messageID);
}
async function guessCmd({ api, event, args, user }) {
  const num = parseInt(args[0], 10);
  if (isNaN(num) || num < 1 || num > 10) return api.sendSafe("⚠️ Dùng: !guess <1-10> <cược>", event.threadID, event.messageID);
  const bet = checkBet(api, event, user, args[1]); if (!bet) return;
  const ans = Math.floor(Math.random() * 10) + 1;
  const win = num === ans ? bet * 7 : -bet;
  user.balance += win; logCasino(user, "Guess", win);
  return api.sendSafe(`🔢 ĐOÁN SỐ: Số bí mật là [${ans}]\n${win > 0 ? `🎉 TRÚNG LỚN +${(bet * 8).toLocaleString()} Xu` : `💸 TRẬT RỒI -${bet.toLocaleString()} Xu`}\n💰 Ví: ${user.balance.toLocaleString()} Xu`, event.threadID, event.messageID);
}

async function spinCmd({ api, event, args, user }) {
  const bet = checkBet(api, event, user, args[0] || 500); if (!bet) return;
  const icons = ["🍒", "🍋", "💎", "7️⃣", "👑"];
  const s = [0, 1, 2].map(() => icons[Math.floor(Math.random() * icons.length)]);
  let win = -bet, tag = "💸 Chúc may mắn lần sau!";
  if (s[0] === s[1] && s[1] === s[2]) { win = bet * 10 + jackpotPool; tag = `💥 NỔ HŨ JACKPOT +${win.toLocaleString()} Xu!`; jackpotPool = 25000; }
  else if (s[0] === s[1] || s[1] === s[2] || s[0] === s[2]) { win = bet; tag = `🎉 TRÚNG CẶP +${(bet * 2).toLocaleString()} Xu!`; }
  else jackpotPool += Math.floor(bet * 0.3);
  user.balance += win; logCasino(user, "Slot", win);
  return api.sendSafe(`🎰 SLOT MACHINE: [ ${s.join(" | ")} ]\n${tag}\n💰 Ví: ${user.balance.toLocaleString()} Xu`, event.threadID, event.messageID);
}
async function loveCmd({ api, event, user }) {
  const m = Object.entries(event.mentions || {});
  if (!m.length) return api.sendSafe("⚠️ Hãy @tag ít nhất 1 người để ghép đôi!", event.threadID, event.messageID);
  const p1 = m.length >= 2 ? m[0][1].replace(/^@/, "") : user.name;
  const p2 = (m.length >= 2 ? m[1][1] : m[0][1]).replace(/^@/, "");
  const rate = Math.floor(Math.random() * 101);
  return api.sendSafe(`💘 GHÉP ĐÔI TÌNH DUYÊN 💘\n• ${p1} ❤️ ${p2}\n• Tỷ lệ hợp nhau: 【 ${rate}% 】\n• Lời phán: ${rate >= 80 ? "Trời sinh một cặp!" : rate >= 50 ? "Rất có duyên, hãy tiến tới!" : "Làm bạn thân sẽ bền lâu hơn!"}`, event.threadID, event.messageID);
}

const QUOTES = ["Thành công không phải đích đến mà là hành trình.", "Kỷ luật tạo nên sức mạnh vượt trội.", "Người giàu tích lũy tài sản, người nghèo tích lũy lý do."];
const JOKES = ["Tiền không mua được hạnh phúc, nhưng khóc trên xe Mercedes vẫn thoải mái hơn xe đạp.", "Học không chơi đánh rơi tuổi trẻ, chơi không học vừa khỏe vừa vui."];

module.exports = {
  name: "casino_fun",
  commands: {
    casino: casinoInfo, casinorule: casinoInfo, dice: diceCmd, flip: flipCmd, guess: guessCmd, spin: spinCmd, jackpot: spinCmd,
    love: loveCmd, ship: loveCmd,
    rank: ({ api, event, user, db }) => {
      const sorted = Object.values(db.users).sort((a, b) => (b.validMsgs || 0) - (a.validMsgs || 0));
      const idx = sorted.findIndex(u => u.uid === user.uid) + 1;
      return api.sendSafe(`🏆 XẾP HẠNG CỦA BẠN:\n• Hạng tương tác: #${idx} / ${sorted.length}\n• Tin hợp lệ: ${user.validMsgs || 0} tin\n• Tài sản: ${(user.balance || 0).toLocaleString()} Xu`, event.threadID, event.messageID);
    },
    quote: ({ api, event }) => api.sendSafe(`📜 DANH NGÔN:\n"${QUOTES[Math.floor(Math.random() * QUOTES.length)]}"`, event.threadID, event.messageID),
    joke: ({ api, event }) => api.sendSafe(`😂 TRUYỆN CƯỜI:\n${JOKES[Math.floor(Math.random() * JOKES.length)]}`, event.threadID, event.messageID)
  }
};
