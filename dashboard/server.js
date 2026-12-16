const express = require("express");
const path = require("path");
const fs = require("fs");

function startDashboard(modules) {
  const app = express();
  const PORT = process.env.PORT || 3000;

  app.use(express.json());
  app.use(express.static(path.join(__dirname, "public")));

  app.get("/api/stats", (req, res) => {
    try {
      const dbPath = path.join(__dirname, "../data/cibo_database.json");
      const data = fs.existsSync(dbPath) ? JSON.parse(fs.readFileSync(dbPath, "utf8")) : {};
      res.json({
        status: global.BOT_STATUS?.online ? "Online" : "Đang kết nối",
        uptime: Math.floor(process.uptime()),
        users: Object.keys(data.users || {}).length,
        threads: Object.keys(data.groups || {}).length
      });
    } catch (e) {
      res.json({ status: "Online", uptime: Math.floor(process.uptime()), users: 0, threads: 0 });
    }
  });

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[DASHBOARD] Web server đang chạy tại cổng ${PORT}`);
  });
}

module.exports = { startDashboard };
