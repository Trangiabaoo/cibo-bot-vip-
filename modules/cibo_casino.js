const fs = require("fs");
const path = require("path");
const Canvas = require("canvas");
const GIFEncoder = require("gifencoder");
const { saveDB } = require("../core/database");
const HISTORY_LIMIT = 40;
const DICE = ["⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];
const SYMBOLS = ["🍒", "🍋", "🔔", "⭐", "7️⃣", "💎"];
const fmt = n => Math.floor(Number(n || 0)).toLocaleString("vi-VN");
function ensureStore(group) {
  if (!group.casino || typeof group.casino !== "object") group.casino = {};
  const data = group.casino;
  if (!Array.isArray(data.history)) data.history = [];
  if (!data.players || typeof data.players !== "object") data.players = {};
  return data;
}
function parseBet(raw, bal) {
  if (!raw) return null;
  const s = String(raw).toLowerCase().trim();
  if (s === "all" || s === "tat") return Math.floor(bal || 0);
  const m = s.match(/^(\d+(?:\.\d+)?)(k|m|b)?$/);
  if (!m) return null;
  let v = parseFloat(m[1]);
  if (m[2] === "k") v *= 1e3;
  if (m[2] === "m") v *= 1e6;
  if (m[2] === "b") v *= 1e9;
  return Math.floor(v);
}
function settleBet(user, bet, won, gameName, mult = 2) {
  if (!bet || bet <= 0) return "";
  const bal = Math.floor(user.balance || 0);
  const delta = won ? Math.floor(bet * (mult - 1)) : -bet;
  user.balance = Math.max(0, bal + delta);
  if (!Array.isArray(user.transactions)) user.transactions = [];
  const t = new Date().toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" });
  user.transactions.unshift({ time: t, type: won ? "+" : "-", amt: Math.abs(delta), note: `Casino ${gameName}` });
  if (user.transactions.length > 20) user.transactions.pop();
  return `\n💰 Cược: ${fmt(bet)} Xu ➔ ${won ? `+${fmt(delta)}` : `-${fmt(bet)}`} Xu\n🏦 Số dư box này: ${fmt(user.balance)} Xu`;
}
function playerStats(data, uid, name) {
  const key = String(uid);
  if (!data.players[key]) data.players[key] = { uid: key, name: name || "Thành viên", played: 0, wins: 0, losses: 0, score: 0 };
  if (name) data.players[key].name = name;
  return data.players[key];
}
function pushRound(data, record) {
  data.history.unshift(record);
  if (data.history.length > HISTORY_LIMIT) data.history.length = HISTORY_LIMIT;
}
function makeCanvas() { const canvas = Canvas.createCanvas(640, 360); return { canvas, ctx: canvas.getContext("2d") }; }
function drawDie(ctx, x, y, value, scale = 1) {
  const s = 76 * scale; ctx.fillStyle = "#f7f3e9"; ctx.strokeStyle = "#c9a85d"; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.rect(x, y, s, s); ctx.fill(); ctx.stroke();
  const dots = { 1: [[.5,.5]], 2: [[.28,.28],[.72,.72]], 3: [[.28,.28],[.5,.5],[.72,.72]], 4: [[.28,.28],[.72,.28],[.28,.72],[.72,.72]], 5: [[.28,.28],[.72,.28],[.5,.5],[.28,.72],[.72,.72]], 6: [[.28,.25],[.72,.25],[.28,.5],[.72,.5],[.28,.75],[.72,.75]] };
  ctx.fillStyle = "#171a24";
  for (const [dx, dy] of dots[value]) { ctx.beginPath(); ctx.arc(x + s * dx, y + s * dy, 5.5 * scale, 0, Math.PI * 2); ctx.fill(); }
}
function drawFrame(ctx, title, subtitle, dice, final = false) {
  const g = ctx.createLinearGradient(0, 0, 640, 360); g.addColorStop(0, "#080d1b"); g.addColorStop(1, "#261323");
  ctx.fillStyle = g; ctx.fillRect(0, 0, 640, 360); ctx.strokeStyle = "#d7b56d"; ctx.lineWidth = 5; ctx.strokeRect(14, 14, 612, 332);
  ctx.textAlign = "center"; ctx.fillStyle = "#f4d58b"; ctx.font = "bold 28px sans-serif"; ctx.fillText("CIBO BOT VIP", 320, 55);
  ctx.fillStyle = "#ffffff"; ctx.font = "bold 34px sans-serif"; ctx.fillText(title, 320, 112);
  ctx.fillStyle = "#c7d0e2"; ctx.font = "22px sans-serif"; ctx.fillText(subtitle, 320, 153);
  if (dice && dice.length === 3) { const start = 320 - 132; dice.forEach((v, i) => drawDie(ctx, start + i * 94, 184, v, 1)); }
  else { ctx.fillStyle = final ? "#f4d58b" : "#ffffff"; ctx.font = "bold 42px sans-serif"; ctx.fillText(final ? subtitle : "•••", 320, 260); }
  ctx.fillStyle = "#8f9bb5"; ctx.font = "16px sans-serif"; ctx.fillText(final ? "KẾT QUẢ ĐÃ ĐƯỢC XÁC ĐỊNH" : "ĐANG DIỄN RA • VUI LÒNG CHỜ", 320, 320);
}
async function makeAnimation(title, subtitle, diceFrames, isDice) {
  const dir = path.join(__dirname, "../data/cache"); fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "casino_" + Date.now() + "_" + Math.random().toString(36).slice(2) + ".gif");
  const encoder = new GIFEncoder(640, 360); const output = fs.createWriteStream(file); const readable = encoder.createReadStream();
  const finished = new Promise((res, rej) => { output.once("finish", res); output.once("error", rej); readable.once("error", rej); });
  readable.pipe(output); encoder.start(); encoder.setRepeat(0); encoder.setDelay(180); encoder.setQuality(10);
  for (let i = 0; i < diceFrames.length; i++) { const { ctx } = makeCanvas(); drawFrame(ctx, title, i === diceFrames.length - 1 ? subtitle : "Đang lắc / chia / quay...", isDice ? diceFrames[i] : null, i === diceFrames.length - 1); encoder.addFrame(ctx); }
  encoder.finish(); await finished; return file;
}
async function sendAnimated(api, event, title, subtitle, frames, isDice, body) {
  let file; try { file = await makeAnimation(title, subtitle, frames, isDice); return await api.sendSafe({ body, attachment: fs.createReadStream(file) }, event.threadID, event.messageID); }
  finally { if (file) setTimeout(() => fs.unlink(file, () => {}), 30000); }
}
function recordResult(group, user, game, won, detail) {
  const data = ensureStore(group); const stats = playerStats(data, user.uid || user.id || "unknown", user.name);
  stats.played += 1; if (won) { stats.wins += 1; stats.score += 1; } else stats.losses += 1;
  pushRound(data, { game, uid: String(stats.uid), name: stats.name, won: !!won, detail: String(detail || ""), time: Date.now() });
  saveDB(); return stats;
}
async function tx({ api, event, args, group, user }) {
  const pick = String(args[0] || "").toLowerCase().replace(/[îĩ]/g, "i");
  if (!["tai", "tài", "xiu", "xỉu", "chan", "le", "chẵn", "lẻ"].includes(pick))
    return api.sendSafe("🎲 DÙNG: !tx tài <tiền/all> | !tx xỉu <tiền/all>\n(Bỏ trống tiền để chơi vui)", event.threadID, event.messageID);
  const bal = Math.floor(user.balance || 0); const bet = parseBet(args[1], bal);
  if (args[1] !== undefined) {
    if (!bet || bet < 100) return api.sendSafe(`⚠️ Cược tối thiểu 100 Xu! Ví box này: ${fmt(bal)} Xu`, event.threadID, event.messageID);
    if (bet > bal) return api.sendSafe(`❌ Không đủ Xu trong box này! Hiện có: ${fmt(bal)} Xu`, event.threadID, event.messageID);
  }
  const dice = [1, 2, 3].map(() => 1 + Math.floor(Math.random() * 6));
  const total = dice.reduce((a, b) => a + b, 0); const isTriple = dice.every(v => v === dice[0]);
  const side = total >= 11 && !isTriple ? "tai" : "xiu"; const even = total % 2 === 0 ? "chan" : "le";
  const wantsParity = ["chan", "chẵn", "le", "lẻ"].includes(pick);
  const chosen = ["tai", "tài"].includes(pick) ? "tai" : ["xiu", "xỉu"].includes(pick) ? "xiu" : ["chan", "chẵn"].includes(pick) ? "chan" : "le";
  const won = wantsParity ? chosen === even : (!isTriple && chosen === side);
  const result = wantsParity ? (even === "chan" ? "CHẴN" : "LẺ") : (isTriple ? "BỘ BA - HÒA CỬA TÀI/XỈU" : side.toUpperCase());
  const betLine = settleBet(user, bet, won, "Tài Xỉu", 1.95);
  const stats = recordResult(group, user, "TÀI XỈU", won, dice.join("-") + " = " + total + " / " + result);
  const frames = Array.from({ length: 7 }, (_, i) => i === 6 ? dice : dice.map(() => 1 + Math.floor(Math.random() * 6)));
  const outcome = won ? "THẮNG" : "THUA";
  const body = "🎲 CIBO TÀI XỈU\nXúc xắc: " + dice.join(" • ") + "\nTổng: " + total + "\nKết quả: " + result + "\nBạn chọn: " + chosen.toUpperCase() + "\n" + (won ? "✅ " : "❌ ") + outcome + betLine + "\n🏅 Thành tích: " + stats.wins + " thắng / " + stats.losses + " thua";
  return sendAnimated(api, event, "TÀI XỈU", "KẾT QUẢ: " + result + " • " + outcome, frames, true, body);
}
function pickCard() { return 1 + Math.floor(Math.random() * 13); }
function cardName(n) { return n === 1 ? "A" : n === 11 ? "J" : n === 12 ? "Q" : n === 13 ? "K" : String(n); }
async function simpleGame(ctx) {
  const { api, event, args, group, user, commandName } = ctx;
  const bal = Math.floor(user.balance || 0); const bet = parseBet(args[0], bal);
  if (args[0] !== undefined) {
    if (!bet || bet < 100) return api.sendSafe(`⚠️ Cược tối thiểu 100 Xu! Ví box này: ${fmt(bal)} Xu`, event.threadID, event.messageID);
    if (bet > bal) return api.sendSafe(`❌ Không đủ Xu trong box này! Hiện có: ${fmt(bal)} Xu`, event.threadID, event.messageID);
  }
  let title = "", detail = "", won = false, mult = 2, frames = Array.from({ length: 6 }, () => []);
  if (commandName === "slot") {
    title = "SLOT MACHINE"; const reels = Array.from({ length: 3 }, () => SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)]);
    won = reels.every(x => x === reels[0]); mult = reels[0] === "7️⃣" ? 8 : 3;
    detail = reels.join(" | ") + (won ? " - JACKPOT!" : " - Chưa trúng");
  } else if (commandName === "blackjack") {
    title = "BLACKJACK"; const cards = [pickCard(), pickCard(), pickCard()];
    const score = cards.reduce((sum, n) => sum + (n > 10 ? 10 : n === 1 ? 11 : n), 0);
    won = score <= 21 && (score >= 18 || Math.random() > .5); detail = cards.map(cardName).join(" + ") + " = " + score + (score > 21 ? " - QUÁ 21" : "");
  } else if (commandName === "poker") {
    title = "POKER"; const ranks = Array.from({ length: 5 }, pickCard);
    const counts = ranks.reduce((a, n) => (a[n] = (a[n] || 0) + 1, a), {}); const best = Math.max(...Object.values(counts));
    won = best >= 2; mult = best >= 3 ? 3 : 2; detail = "Bài: " + ranks.map(cardName).join(" • ") + " - " + (best >= 3 ? "BỘ BA" : best === 2 ? "ĐÔI" : "BÀI CAO");
  } else if (commandName === "roulette") {
    title = "ROULETTE"; const n = Math.floor(Math.random() * 37); const color = n === 0 ? "XANH" : (n % 2 ? "ĐỎ" : "ĐEN");
    won = n === 0 || Math.random() > .5; detail = "Ô số " + n + " • " + color;
  } else {
    title = "BACCARAT"; const player = Math.floor(Math.random() * 10); const banker = Math.floor(Math.random() * 10);
    won = player >= banker; detail = "PLAYER " + player + " • BANKER " + banker + " - " + (player === banker ? "HÒA" : player > banker ? "PLAYER THẮNG" : "BANKER THẮNG");
  }
  const betLine = settleBet(user, bet, won, title, mult);
  const stats = recordResult(group, user, title, won, detail);
  const body = "🎰 CIBO " + title + "\n" + detail + "\n" + (won ? "✅ THẮNG" : "❌ THUA") + betLine + "\n🏅 Thành tích: " + stats.wins + " thắng / " + stats.losses + " thua";
  return sendAnimated(api, event, title, detail, frames, false, body);
}
async function menu({ api, event, prefix }) {
  return api.sendSafe("🎰 CIBO CASINO • CÁ CƯỢC XU THEO BOX\n" + prefix + "tx tài | xỉu [tiền/all] – Tài Xỉu GIF\n" + prefix + "slot [tiền/all] – Máy Slot\n" + prefix + "poker [tiền/all] – Poker\n" + prefix + "blackjack [tiền/all] – Xì Dách\n" + prefix + "roulette [tiền/all] – Roulette\n" + prefix + "baccarat [tiền/all] – Baccarat\n" + prefix + "soicau | " + prefix + "lichsutx | " + prefix + "casinotop\n💰 Tiền cược cộng/trừ thẳng vào !sodu riêng của box này.", event.threadID, event.messageID);
}
async function soiCau({ api, event, args, group }) {
  const history = ensureStore(group).history.filter(x => x.game === "TÀI XỈU");
  if (!history.length) return api.sendSafe("🔮 Chưa có dữ liệu Tài Xỉu trong box. Chơi vài ván bằng !tx tài hoặc !tx xỉu trước nhé.", event.threadID, event.messageID);
  const recent = history.slice(0, 20); const big = recent.filter(x => /TÀI/.test(x.detail)).length; const small = recent.filter(x => /XỈU/.test(x.detail)).length;
  const parityEven = recent.filter(x => /CHẴN/.test(x.detail)).length; const parityOdd = recent.filter(x => /LẺ/.test(x.detail)).length;
  const lines = String(args[0] || "").toLowerCase() === "chanle" ? ["CHẴN: " + parityEven, "LẺ: " + parityOdd] : ["TÀI: " + big, "XỈU: " + small];
  return api.sendSafe("🔮 SOI CẦU TÀI XỈU • " + recent.length + " phiên gần nhất\n" + lines.join("\n") + "\nChuỗi mới nhất: " + recent.slice(0, 10).map(x => x.detail.split("/")[1]?.trim() || "?").join(" -> "), event.threadID, event.messageID);
}
async function history({ api, event, group }) {
  const rows = ensureStore(group).history.filter(x => x.game === "TÀI XỈU").slice(0, 15);
  return api.sendSafe("📜 LỊCH SỬ TÀI XỈU\n" + (rows.length ? rows.map((x, i) => (i + 1) + ". " + x.detail + " • " + new Date(x.time).toLocaleString("vi-VN")).join("\n") : "Chưa có phiên nào."), event.threadID, event.messageID);
}
async function prediction({ api, event, group }) {
  const rows = ensureStore(group).history.filter(x => x.game === "TÀI XỈU").slice(0, 20);
  if (!rows.length) return api.sendSafe("Chưa đủ dữ liệu để thống kê. Hãy chơi Tài Xỉu trước.", event.threadID, event.messageID);
  const tai = rows.filter(x => /TÀI/.test(x.detail)).length; const xiu = rows.filter(x => /XỈU/.test(x.detail)).length; const total = tai + xiu || 1;
  return api.sendSafe("📊 THỐNG KÊ THAM KHẢO\nTÀI: " + Math.round(tai / total * 100) + "%\nXỈU: " + Math.round(xiu / total * 100) + "%", event.threadID, event.messageID);
}
async function top({ api, event, group }) {
  const list = Object.values(ensureStore(group).players).sort((a, b) => b.score - a.score || b.wins - a.wins).slice(0, 10);
  return api.sendSafe("🏆 CIBO CASINO • BXH THÀNH TÍCH\n" + (list.length ? list.map((p, i) => (i + 1) + ". " + p.name + " - " + p.wins + " thắng / " + p.losses + " thua • " + p.score + " điểm").join("\n") : "Chưa có dữ liệu."), event.threadID, event.messageID);
}
module.exports = {
  name: "cibo_casino", title: "CIBO Casino Cá Cược", description: "Casino đặt cược Xu theo từng box; giữ nguyên GIF kết quả, lịch sử và thống kê.",
  commands: { casino: menu, tx, slot: simpleGame, poker: simpleGame, blackjack: simpleGame, roulette: simpleGame, baccarat: simpleGame, soicau: soiCau, dudoan: prediction, lichsutx: history, casinotop: top }
};
