const express = require("express");
const path = require("path");
const fs = require("fs");
const { getDB, saveDB } = require("../core/database");

function startDashboard(modules) {
  const app = express();
  const db = getDB();
  const PORT = process.env.PORT || 3000;
  const PIN = String(process.env.DASHBOARD_PIN || process.env.DASHBOARD_TOKEN || "");
  app.use(express.json({ limit: "5mb" }));
  app.use(express.static(path.join(__dirname, "public")));

  const auth = (req, res, next) => {
    if (!PIN) return res.status(503).json({ error: "Dashboard chưa được cấu hình DASHBOARD_PIN." });
    return (req.headers["x-pin"] === PIN || req.query.pin === PIN) ? next() : res.status(401).json({ error: "Sai mã PIN Owner!" });
  };

  app.get("/api/stats", (req, res) => {
    res.json({
      status: global.BOT_STATUS?.online ? "ONLINE • PROXY VN" : "ĐANG CHỜ KẾT NỐI",
      uptime: Math.floor(process.uptime()),
      users: Object.keys(db.users || {}).length,
      threads: Object.keys(db.groups || {}).length,
      rentals: Object.keys(db.rentals || {}).length,
      prefix: db.config?.prefix || "!"
    });
  });

  app.get("/api/admin/data", auth, (req, res) => {
    res.json({ groups: db.groups || {}, rentals: db.rentals || {}, admins: db.config?.admins || [], logs: (db.logs || []).slice(0, 20), prefix: db.config?.prefix || "!" });
  });
  app.post("/api/admin/action", auth, (req, res) => {
    const { action, id, val } = req.body || {};
    if (action === "prefix" && val) db.config.prefix = val.trim();
    if (action === "toggleGroup" && db.groups[id]) db.groups[id].botEnabled = db.groups[id].botEnabled === false;
    if (action === "rentAdd" && id) {
      const days = parseInt(val, 10) || 30;
      const base = Math.max(Date.now(), db.rentals[id]?.expireAt || 0);
      db.rentals[id] = { boxName: db.groups[id]?.name || `Box ${id}`, renterName: "Dashboard VIP", expireAt: base + days * 86400000 };
    }
    saveDB(); res.json({ ok: true });
  });
  app.get("/api/admin/backup", auth, (req, res) => {
    res.setHeader("Content-Disposition", `attachment; filename="cibo_backup_${Date.now()}.json"`);
    res.json(db);
  });
  app.post("/api/admin/restore", auth, (req, res) => {
    if (!req.body?.users || !req.body?.groups) return res.status(400).json({ error: "File backup không hợp lệ!" });
    Object.assign(db, req.body); saveDB(); res.json({ ok: true });
  });

  app.listen(PORT, "0.0.0.0", () => console.log(`[DASHBOARD] Dark Luxury chạy tại cổng ${PORT}`));
}
module.exports = { startDashboard };
