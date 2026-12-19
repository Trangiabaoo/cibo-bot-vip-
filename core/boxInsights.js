const DAY_MS = 86400000;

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
    group.auditLog.unshift({
      at: Number(now),
      actorId: String(actorId || ""),
      role: String(role || "STAFF"),
      command: name
    });
    group.auditLog = group.auditLog.slice(0, 100);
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
    topCommands
  };
}

module.exports = { dateKey, ensureAttendance, checkIn, attendanceRanking, recordCommand, getAnalytics };
