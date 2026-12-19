const express = require("express");
const path = require("path");
const crypto = require("crypto");
const { getClientIP } = require("../core/clientIp");
const { getDB, saveDB } = require("../core/database");
const { getAnalytics } = require("../core/boxInsights");

function startDashboard() {
  const app = express();
  const db = getDB();
  const PORT = process.env.PORT || 3000;
  const PIN = String(process.env.DASHBOARD_PIN || process.env.DASHBOARD_TOKEN || "");
  app.disable("x-powered-by");
  app.use(express.json({ limit: "5mb", strict: true }));
  app.use(express.static(path.join(__dirname, "public")));

  const sameSecret = (a, b) => {
    const x = Buffer.from(String(a || ""));
    const y = Buffer.from(String(b || ""));
    return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y);
  };
  const authFailures = new Map();
  const AUTH_WINDOW_MS = 15 * 60 * 1000;
  const AUTH_MAX_FAILURES = 10;
  const auth = (req, res, next) => {
    if (!PIN) return res.status(503).json({ error: "Dashboard chưa được cấu hình DASHBOARD_PIN." });
    // Render routes public traffic through its edge. Prefer the Cloudflare visitor IP
    // only when the edge trace header is present and the address is valid; otherwise
    // fall back to the socket peer rather than parsing arbitrary X-Forwarded-For values.
    const key = getClientIP(req);
    const now = Date.now();
    const recent = (authFailures.get(key) || []).filter(at => now - at < AUTH_WINDOW_MS);
    if (authFailures.size > 5000) {
      for (const [ip, attempts] of authFailures) {
        if (!attempts.length || now - attempts[attempts.length - 1] >= AUTH_WINDOW_MS) authFailures.delete(ip);
      }
    }
    if (recent.length >= AUTH_MAX_FAILURES) {
      res.set("Retry-After", String(Math.ceil((AUTH_WINDOW_MS - (now - recent[0])) / 1000)));
      return res.status(429).json({ error: "Quá nhiều lần xác thực thất bại. Hãy thử lại sau." });
    }
    if (!sameSecret(req.headers["x-pin"], PIN)) {
      recent.push(now);
      if (!authFailures.has(key) && authFailures.size >= 5000) {
        const oldestKey = authFailures.keys().next().value;
        if (oldestKey !== undefined) authFailures.delete(oldestKey);
      }
      authFailures.set(key, recent);
      return res.status(401).json({ error: "Sai mã PIN Owner!" });
    }
    authFailures.delete(key);
    return next();
  };
  const recordDashboardAudit = (action, threadID, outcome) => {
    db.adminAudit = Array.isArray(db.adminAudit) ? db.adminAudit : [];
    db.adminAudit.unshift({
      at: new Date().toISOString(),
      action: String(action).slice(0, 40),
      threadID: String(threadID || "").slice(0, 30),
      outcome: String(outcome).slice(0, 30)
    });
    db.adminAudit = db.adminAudit.slice(0, 200);
  };
  const validId = id => /^\d{5,30}$/.test(String(id || ""));
  const isRecord = value => value && typeof value === "object" && !Array.isArray(value);

  app.get("/api/stats", (req, res) => {
    res.set("Cache-Control", "no-store");
    res.json({
      status: global.BOT_STATUS?.online ? "ONLINE" : "ĐANG CHỜ KẾT NỐI",
      uptime: Math.floor(process.uptime()),
      users: Object.values(db.groups || {}).reduce((total, group) => total + Object.keys(group.users || {}).length, 0),
      commandsTracked: Object.values(db.groups || {}).reduce((total, group) => total + (Number(group.commandStats?.total) || 0), 0),
      threads: Object.keys(db.groups || {}).length,
      rentals: Object.keys(db.rentals || {}).length,
      prefix: db.config?.prefix || "!"
    });
  });

  app.get("/api/admin/data", auth, (req, res) => {
    res.set("Cache-Control", "no-store");
    res.json({
      groups: db.groups || {},
      rentals: db.rentals || {},
      admins: db.config?.admins || [],
      logs: (db.logs || []).slice(0, 20),
      adminAudit: (db.adminAudit || []).slice(0, 50),
      boxAnalytics: Object.entries(db.groups || {}).map(([threadID, group]) => ({ threadID, name: group.name || "Nhóm Messenger", ...getAnalytics(group) })),
      prefix: db.config?.prefix || "!",
      rentalEnforcement: db.config?.rentalEnforcement === true
    });
  });

  app.post("/api/admin/action", auth, (req, res) => {
    const { action, id, val } = req.body || {};
    if (!db.config) db.config = {};
    if (action === "prefix") {
      const prefix = String(val || "").trim();
      if (!prefix || prefix.length > 5 || /\s/.test(prefix)) return res.status(400).json({ error: "Prefix không hợp lệ." });
      db.config.prefix = prefix;
    } else if (action === "toggleGroup") {
      if (!validId(id) || !db.groups[id]) return res.status(404).json({ error: "Không tìm thấy box." });
      db.groups[id].botEnabled = db.groups[id].botEnabled === false;
    } else if (action === "rentAdd") {
      const days = Number.parseInt(isRecord(val) ? val.days : val, 10);
      if (!validId(id) || !db.groups[id]) return res.status(404).json({ error: "Không tìm thấy box trong dữ liệu bot." });
      if (!Number.isInteger(days) || days < 1 || days > 3650) return res.status(400).json({ error: "Số ngày phải từ 1 đến 3650." });
      const old = db.rentals?.[id];
      const base = Math.max(Date.now(), Number(old?.expireAt || 0));
      const renterName = String(isRecord(val) ? val.renterName || old?.renterName || "Dashboard VIP" : old?.renterName || "Dashboard VIP").trim().slice(0, 80);
      db.rentals = db.rentals || {};
      db.rentals[id] = {
        boxID: id,
        boxName: db.groups[id].name || old?.boxName || "Nhóm Messenger",
        renterName: renterName || "Dashboard VIP",
        days: (Number(old?.days) || 0) + days,
        createdAt: old?.createdAt || Date.now(),
        expireAt: base + days * 86400000,
        approvedBy: "DASHBOARD"
      };
    } else if (action === "rentDel") {
      if (!validId(id) || !db.rentals?.[id]) return res.status(404).json({ error: "Không tìm thấy hợp đồng thuê." });
      delete db.rentals[id];
    } else if (action === "toggleRentalEnforcement") {
      db.config.rentalEnforcement = val === true;
    } else {
      return res.status(400).json({ error: "Thao tác không hợp lệ." });
    }
    saveDB();
    return res.json({ ok: true, rentalEnforcement: db.config.rentalEnforcement === true });
  });

  // Per-box backup: export only one Messenger group's isolated data.
  app.get("/api/admin/boxes/:id/backup", auth, (req, res) => {
    const threadID = String(req.params.id || "");
    if (!validId(threadID) || !isRecord(db.groups?.[threadID])) {
      return res.status(404).json({ error: "Không tìm thấy box." });
    }
    const { createBoxBackup } = require("../core/boxBackup");
    const backup = createBoxBackup(threadID, db.groups[threadID]);
    res.set("Cache-Control", "no-store");
    res.setHeader("Content-Disposition", 'attachment; filename="cibo_box_' + threadID + '_backup.json"');
    return res.json(backup);
  });

  // Restore is deliberately scoped to one existing box; no whole-database replacement.
  app.post("/api/admin/boxes/:id/restore", auth, (req, res) => {
    res.set("Cache-Control", "no-store");
    const threadID = String(req.params.id || "");
    if (!validId(threadID) || !isRecord(db.groups?.[threadID])) {
      return res.status(404).json({ error: "Không tìm thấy box đích." });
    }
    const { validateBoxBackup, mergeRestoredGroup } = require("../core/boxBackup");
    const checked = validateBoxBackup(req.body, threadID);
    if (!checked.valid) {
      recordDashboardAudit("box_restore", threadID, "rejected_" + checked.reason);
      saveDB();
      return res.status(400).json({ error: "Backup không hợp lệ: " + checked.reason });
    }
    // Replace only the requested box. All other group records remain untouched.
    db.groups[threadID] = mergeRestoredGroup(db.groups[threadID], checked.group, threadID);
    recordDashboardAudit("box_restore", threadID, "success");
    saveDB();
    return res.json({ ok: true, threadID, message: "Đã khôi phục riêng box; dữ liệu box khác không bị thay đổi." });
  });

  app.get("/api/admin/backup", auth, (req, res) => {
    res.set("Cache-Control", "no-store");
    res.setHeader("Content-Disposition", `attachment; filename="cibo_backup_${Date.now()}.json"`);
    res.json(db);
  });

  app.post("/api/admin/restore", auth, (req, res) => {
    return res.status(410).json({
      error: "Khôi phục toàn bộ database đã bị tắt để tránh ghi đè chéo dữ liệu các box.",
      use: "POST /api/admin/boxes/:id/restore"
    });
  });

  app.listen(PORT, "0.0.0.0", () => console.log(`[DASHBOARD] Dark Luxury chạy tại cổng ${PORT}`));
}
module.exports = { startDashboard };
