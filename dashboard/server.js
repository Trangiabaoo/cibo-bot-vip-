const express = require("express");
const path = require("path");
const fs = require("fs");

function startDashboard(app) {
  app.use(express.json());
  app.use(express.static(path.join(__dirname, "public")));

  app.get("/api/stats", (req, res) => {
    try {
      const dbPath = path.join(__dirname, "../data/database.json");
      const data = fs.existsSync(dbPath) ? JSON.parse(fs.readFileSync(dbPath, "utf8")) : {};
      res.json({
        status: "Online",
        uptime: Math.floor(process.uptime()),
        users: Object.keys(data.users || {}).length,
        threads: Object.keys(data.threads || {}).length
      });
    } catch (e) {
      res.json({ status: "Online", uptime: Math.floor(process.uptime()), users: 0, threads: 0 });
    }
  });
}

module.exports = { startDashboard };
