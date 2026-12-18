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
