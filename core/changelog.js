const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

function loadAutoUpdates(db) {
  if (!db.config) db.config = {};
  const file = path.join(__dirname, "../updates.json");
  let list = [];
  try { if (fs.existsSync(file)) list = JSON.parse(fs.readFileSync(file, "utf8")); } catch {}
  try {
    const raw = execSync('git log -n 5 --pretty=format:"%ad|%s" --date=format:"%d/%m/%Y"', { cwd: path.join(__dirname, "..") }).toString().trim();
    for (const line of raw.split("\n")) {
      const [time, msg] = line.split("|");
      if (msg && !list.some(u => u.title === msg)) {
        list.push({ time: time || "Mới", title: msg, test: "Gõ lệnh tương ứng để kiểm tra" });
      }
    }
  } catch {}
  if (Array.isArray(db.config.updates)) {
    for (const u of db.config.updates) if (!list.some(x => x.title === u.title)) list.unshift(u);
  }
  db.config.updates = list.slice(0, 10);
  return db.config.updates;
}
module.exports = { loadAutoUpdates };

async function broadcastRentUpdate(api, db, saveDB, force = false) {
  const list = loadAutoUpdates(db);
  if (!list.length) return 0;
  const top = list[0];
  if (!force && db.config.lastBroadcastTitle === top.title) return 0;
  db.config.lastBroadcastTitle = top.title;
  saveDB();
  const rentals = db.rentals || {};
  const activeIDs = Object.keys(rentals).filter(id => Number(rentals[id]?.expireAt || 0) > Date.now());
  if (!activeIDs.length) return 0;
  const p = db.config?.prefix || "!";
  const msg = `╔══『 🆕 CẬP NHẬT HỆ THỐNG 』══╗\n📅 Ngày: ${top.time}\n✨ Nội dung: ${top.title}\n👉 Thử ngay: ${top.test.replace(/^!/, p)}\n────────────────────\n💡 Gõ ${p}menu -> chọn mục 14 để xem toàn bộ cập nhật mới!\n© CIBO BOT VIP • SUPREME`;
  let sent = 0;
  for (const tid of activeIDs) {
    try { await api.sendSafe(msg, tid, null, true); sent++; } catch {}
    await new Promise(r => setTimeout(r, 3500));
  }
  return sent;
}
module.exports = { loadAutoUpdates, broadcastRentUpdate };
