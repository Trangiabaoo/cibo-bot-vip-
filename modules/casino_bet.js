const moment = require("moment-timezone");
const { saveDB } = require("../core/database");
const fmt = n => Math.floor(Number(n || 0)).toLocaleString("vi-VN");
function addTx(u, type, amt, note) {
  if (!Array.isArray(u.transactions)) u.transactions = [];
  u.transactions.unshift({ time: moment().tz("Asia/Ho_Chi_Minh").format("DD/MM HH:mm"), type, amt, note });
  if (u.transactions.length > 20) u.transactions.pop();
}
function parseBet(raw, bal) {
  if (!raw) return 0;
  const s = String(raw).toLowerCase().trim();
  if (s === "all" || s === "tat") return Math.floor(bal || 0);
  const m = s.match(/^(\d+(?:\.\d+)?)(k|m|b)?$/);
  if (!m) return 0;
  let v = parseFloat(m[1]);
  if (m[2] === "k") v *= 1e3;
  if (m[2] === "m") v *= 1e6;
  if (m[2] === "b") v *= 1e9;
  return Math.floor(v);
}
function checkBet(api, event, user, rawBet, usage) {
  const bal = Math.floor(user.balance || 0);
  const bet = parseBet(rawBet, bal);
  if (bet < 100) {
    api.sendSafe(`⚠️ Cược tối thiểu 100 Xu!\n📌 Cú pháp: ${usage}\n💰 Ví box này: ${fmt(bal)} Xu`, event.threadID, event.messageID);
    return 0;
  }
  if (bet > bal) {
    api.sendSafe(`❌ Không đủ Xu trong box này!\n💰 Ví hiện có: ${fmt(bal)} Xu`, event.threadID, event.messageID);
    return 0;
  }
  return bet;
}
async function playTaiXiu({ api, event, args, user }) {
  const side = (args[0] || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (!["tai", "xiu"].includes(side)) return api.sendSafe("🎲 Dùng: !taixiu <tai/xiu> <tiền hoặc all>", event.threadID, event.messageID);
  const bet = checkBet(api, event, user, args[1], "!taixiu <tai/xiu> <tiền/all>");
  if (!bet) return;
  const d = [1, 2, 3].map(() => Math.floor(Math.random() * 6) + 1);
  const sum = d[0] + d[1] + d[2];
  const triple = d[0] === d[1] && d[1] === d[2];
  const res = triple ? "bao" : (sum >= 11 ? "tai" : "xiu");
  const win = !triple && side === res;
  const delta = win ? Math.floor(bet * 0.95) : -bet;
  user.balance = Math.max(0, (user.balance || 0) + delta);
  addTx(user, win ? "+" : "-", Math.abs(delta), `Tài Xỉu (${res.toUpperCase()})`);
  saveDB();
  const label = triple ? `BÃO ${d[0]}` : (res === "tai" ? "TÀI" : "XỈU");
  return api.sendSafe(`🎲 ══『 TÀI XỈU CASINO 』══ 🎲\n🎯 Xúc xắc: [ ${d.join(" - ")} ] ➔ ${sum} điểm (${label})\n📌 Bạn chọn: ${side === "tai" ? "TÀI" : "XỈU"} | Cược: ${fmt(bet)} Xu\n${win ? `🎉 THẮNG: +${fmt(delta)} Xu` : `💸 THUA: -${fmt(bet)} Xu`}\n💰 Số dư box này: ${fmt(user.balance)} Xu`, event.threadID, event.messageID);
}
async function playBauCua({ api, event, args, user }) {
  const map = { bau: "🍐 Bầu", cua: "🦀 Cua", tom: "🦐 Tôm", ca: "🐟 Cá", ga: "🐓 Gà", nai: "🦌 Nai" };
  const pick = (args[0] || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (!map[pick]) return api.sendSafe("🦀 Dùng: !baucua <bau/cua/tom/ca/ga/nai> <tiền/all>", event.threadID, event.messageID);
  const bet = checkBet(api, event, user, args[1], "!baucua <con> <tiền/all>");
  if (!bet) return;
  const keys = Object.keys(map);
  const roll = [0, 1, 2].map(() => keys[Math.floor(Math.random() * 6)]);
  const hits = roll.filter(k => k === pick).length;
  const delta = hits > 0 ? bet * hits : -bet;
  user.balance = Math.max(0, (user.balance || 0) + delta);
  addTx(user, hits > 0 ? "+" : "-", Math.abs(delta), `Bầu Cua (${map[pick]})`);
  saveDB();
  return api.sendSafe(`🦀 ══『 BẦU CUA TÔM CÁ 』══ 🦀\n🎯 Kết quả: ${roll.map(k => map[k]).join(" | ")}\n📌 Bạn đặt: ${map[pick]} (${fmt(bet)} Xu)\n${hits > 0 ? `🎉 TRÚNG ${hits} MẶT: +${fmt(delta)} Xu` : `💸 TRƯỢT: -${fmt(bet)} Xu`}\n💰 Số dư box này: ${fmt(user.balance)} Xu`, event.threadID, event.messageID);
}
async function playChanLe({ api, event, args, user }) {
  const pick = (args[0] || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (!["chan", "le"].includes(pick)) return api.sendSafe("🪙 Dùng: !chanle <chan/le> <tiền/all>", event.threadID, event.messageID);
  const bet = checkBet(api, event, user, args[1], "!chanle <chan/le> <tiền/all>");
  if (!bet) return;
  const num = Math.floor(Math.random() * 100) + 1;
  const res = num % 2 === 0 ? "chan" : "le";
  const win = pick === res;
  const delta = win ? Math.floor(bet * 0.95) : -bet;
  user.balance = Math.max(0, (user.balance || 0) + delta);
  addTx(user, win ? "+" : "-", Math.abs(delta), `Chẵn Lẻ (${num})`);
  saveDB();
  return api.sendSafe(`🪙 ══『 CHẴN LẺ 』══ 🪙\n🎯 Số quay ra: ${num} (${res === "chan" ? "CHẴN" : "LẺ"})\n📌 Bạn chọn: ${pick === "chan" ? "CHẴN" : "LẺ"} | Cược: ${fmt(bet)} Xu\n${win ? `🎉 THẮNG: +${fmt(delta)} Xu` : `💸 THUA: -${fmt(bet)} Xu`}\n💰 Số dư box này: ${fmt(user.balance)} Xu`, event.threadID, event.messageID);
}
async function playSlot({ api, event, args, user }) {
  const bet = checkBet(api, event, user, args[0], "!slot <tiền/all>");
  if (!bet) return;
  const icons = ["🍒", "🍋", "🍇", "💎", "7️⃣"];
  const r = [0, 1, 2].map(() => icons[Math.floor(Math.random() * icons.length)]);
  let mult = 0;
  if (r[0] === r[1] && r[1] === r[2]) mult = r[0] === "7️⃣" ? 10 : 3;
  else if (r[0] === r[1] || r[1] === r[2] || r[0] === r[2]) mult = 1.5;
  const delta = mult > 0 ? Math.floor(bet * (mult - 1)) : -bet;
  user.balance = Math.max(0, (user.balance || 0) + delta);
  addTx(user, mult > 0 ? "+" : "-", Math.abs(delta), `Slot (${r.join("")})`);
  saveDB();
  return api.sendSafe(`🎰 ══『 QUAY HŨ SLOT 』══ 🎰\n┃ ${r.join(" ┃ ")} ┃\n${mult > 0 ? `🎉 NỔ X${mult}: +${fmt(delta)} Xu` : `💸 HỤT: -${fmt(bet)} Xu`}\n💰 Số dư box này: ${fmt(user.balance)} Xu`, event.threadID, event.messageID);
}
module.exports = {
  name: "casino_bet",
  title: "Casino Cá Cược Xu",
  description: "Cá cược Tài Xỉu, Bầu Cua, Chẵn Lẻ, Quay Hũ dùng số dư riêng từng box.",
  usage: ["!taixiu <tai/xiu> <tiền>", "!baucua <con> <tiền>", "!chanle <chan/le> <tiền>", "!slot <tiền>"],
  commands: { taixiu: playTaiXiu, tx: playTaiXiu, baucua: playBauCua, bc: playBauCua, chanle: playChanLe, cl: playChanLe, slot: playSlot, quayhu: playSlot }
};
