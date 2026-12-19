const crypto = require("crypto");
const DAY_MS = 86400000;
const AUDIT_LIMIT = 100;
const AUDIT_ROLES = new Set(["OWNER", "ADMIN_BOT", "QTV_BOX", "STAFF"]);

function auditDigest(record) {
  const payload = [record.seq, record.at, record.actorId, record.role, record.command, record.prevHash];
  return crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

function verifyAuditChain(group) {
  const chain = Array.isArray(group.auditChain) ? group.auditChain : [];
  let previousHash = null;
  for (let i = 0; i < chain.length; i += 1) {
    const item = chain[i];
    if (!item || !Number.isSafeInteger(item.seq) || !Number.isFinite(item.at) ||
        !/^\\d{5,30}$/.test(String(item.actorId || "")) ||
        !AUDIT_ROLES.has(String(item.role)) || !/^[a-z0-9_-]{1,40}$/.test(String(item.command || "")) ||
        (item.prevHash !== null && !/^[a-f0-9]{64}$/.test(String(item.prevHash || "")))) {
      return { valid: false, checked: i, reason: "invalid_record", entries: chain.length };
    }
    if (i > 0 && item.prevHash !== previousHash) {
      return { valid: false, checked: i, reason: "broken_link", entries: chain.length };
    }
    if (item.hash !== auditDigest(item)) {
      return { valid: false, checked: i, reason: "hash_mismatch", entries: chain.length };
    }
    previousHash = item.hash;
  }
  return { valid: true, checked: chain.length, reason: null, entries: chain.length };
}

function dateKey(value = Date.now()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(new Date(value));
  const part = type => parts.find(item => item.type === type)?.value || "00";
  return part("year") + "-" + part("month") + "-" + part("day");
}

function previousDateKey(today) {
  return new Date(Date.parse(String(today) + "T00:00:00Z") - DAY_MS).toISOString().slice(0, 10);
}

function ensureAttendance(group) {
  if (!group.attendance || typeof group.attendance !== "object" || Array.isArray(group.attendance)) {
    group.attendance = { users: {} };
  }
  if (!group.attendance.users || typeof group.attendance.users !== "object" || Array.isArray(group.attendance.users)) {
    group.attendance.users = {};
  }
  return group.attendance;
}

function checkIn(group, uid, now = Date.now()) {
  const id = String(uid || "").trim();
  if (!/^\d{5,30}$/.test(id)) throw new Error("UID điểm danh không hợp lệ.");
  const today = dateKey(now);
  const attendance = ensureAttendance(group);
  const previous = attendance.users[id] || { total: 0, streak: 0, lastDate: null };
  if (previous.lastDate === today) return { checked: false, today, record: previous };
  const next = {
    total: Math.max(0, Number(previous.total) || 0) + 1,
    streak: previous.lastDate === previousDateKey(today) ? Math.max(0, Number(previous.streak) || 0) + 1 : 1,
    lastDate: today
  };
  attendance.users[id] = next;
  return { checked: true, today, record: next };
}

function attendanceRanking(group, limit = 10) {
  const users = ensureAttendance(group).users;
  return Object.entries(users)
    .map(([uid, record]) => ({ uid, total: Number(record?.total) || 0, streak: Number(record?.streak) || 0, lastDate: record?.lastDate || null }))
    .sort((a, b) => b.total - a.total || b.streak - a.streak || a.uid.localeCompare(b.uid))
    .slice(0, Math.max(1, Math.min(50, Number(limit) || 10)));
}

function ensureCommandStats(group) {
  if (!group.commandStats || typeof group.commandStats !== "object" || Array.isArray(group.commandStats)) {
    group.commandStats = { total: 0, byCommand: {}, byDay: {} };
  }
  const stats = group.commandStats;
  if (!stats.byCommand || typeof stats.byCommand !== "object" || Array.isArray(stats.byCommand)) stats.byCommand = {};
  if (!stats.byDay || typeof stats.byDay !== "object" || Array.isArray(stats.byDay)) stats.byDay = {};
  stats.total = Math.max(0, Number(stats.total) || 0);
  return stats;
}

function recordCommand(group, { command, actorId, role, isStaff } = {}, now = Date.now()) {
  const name = String(command || "").trim().toLowerCase();
  if (!/^[a-z0-9_-]{1,40}$/.test(name)) return;
  const stats = ensureCommandStats(group);
  stats.total += 1;
  stats.byCommand[name] = (Number(stats.byCommand[name]) || 0) + 1;
  const today = dateKey(now);
  stats.byDay[today] = (Number(stats.byDay[today]) || 0) + 1;
  const cutoff = Date.parse(today + "T00:00:00Z") - 29 * DAY_MS;
  for (const key of Object.keys(stats.byDay)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || Date.parse(key + "T00:00:00Z") < cutoff) delete stats.byDay[key];
  }
  if (isStaff) {
    if (!Array.isArray(group.auditLog)) group.auditLog = [];
    const safeActor = /^\\d{5,30}$/.test(String(actorId || "")) ? String(actorId) : "00000";
    const safeRole = AUDIT_ROLES.has(String(role)) ? String(role) : "STAFF";
    group.auditLog.unshift({ at: Number(now), actorId: safeActor, role: safeRole, command: name });
    group.auditLog = group.auditLog.slice(0, AUDIT_LIMIT);

    if (!Array.isArray(group.auditChain)) group.auditChain = [];
    const previous = group.auditChain[group.auditChain.length - 1];
    const entry = {
      seq: previous && Number.isSafeInteger(previous.seq) ? previous.seq + 1 : 1,
      at: Number(now),
      actorId: safeActor,
      role: safeRole,
      command: name,
      prevHash: previous?.hash || null
    };
    entry.hash = auditDigest(entry);
    group.auditChain.push(entry);
    if (group.auditChain.length > AUDIT_LIMIT) group.auditChain.splice(0, group.auditChain.length - AUDIT_LIMIT);
  }
}

function getAnalytics(group, now = Date.now()) {
  const stats = ensureCommandStats(group);
  const attendance = ensureAttendance(group);
  const today = dateKey(now);
  const topCommands = Object.entries(stats.byCommand)
    .map(([command, count]) => ({ command, count: Number(count) || 0 }))
    .sort((a, b) => b.count - a.count || a.command.localeCompare(b.command))
    .slice(0, 5);
  return {
    memberProfiles: Object.keys(group.users || {}).length,
    trackedMembers: Object.keys(group.interact?.users || {}).length,
    attendanceToday: Object.values(attendance.users).filter(item => item?.lastDate === today).length,
    attendanceTotal: Object.keys(attendance.users).length,
    commandCount: stats.total,
    commandsToday: Number(stats.byDay[today]) || 0,
    uniqueCommands: Object.keys(stats.byCommand).length,
    auditEntries: Array.isArray(group.auditLog) ? group.auditLog.length : 0,
    auditIntegrity: verifyAuditChain(group),
    topCommands
  };
}

module.exports = { dateKey, ensureAttendance, checkIn, attendanceRanking, recordCommand, getAnalytics, verifyAuditChain };
