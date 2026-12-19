const crypto = require("crypto");

const FORMAT = "cibo-box-backup";
const VERSION = 1;
const MAX_DEPTH = 50;
const MAX_NODES = 100000;
const BLOCKED_KEYS = new Set(["__proto__", "prototype", "constructor"]);

function isSafeJsonTree(root) {
  const stack = [{ value: root, depth: 0 }];
  let visited = 0;
  while (stack.length) {
    const { value, depth } = stack.pop();
    if (++visited > MAX_NODES || depth > MAX_DEPTH) return false;
    if (value === null || typeof value === "string" || typeof value === "boolean") continue;
    if (typeof value === "number") {
      if (!Number.isFinite(value)) return false;
      continue;
    }
    if (Array.isArray(value)) {
      for (const item of value) stack.push({ value: item, depth: depth + 1 });
      continue;
    }
    if (typeof value !== "object" || Object.getPrototypeOf(value) !== Object.prototype) return false;
    for (const key of Object.keys(value)) {
      if (BLOCKED_KEYS.has(key)) return false;
      stack.push({ value: value[key], depth: depth + 1 });
    }
  }
  return true;
}

function cloneJson(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function stableStringify(value) {
  if (Array.isArray(value)) return "[" + value.map(stableStringify).join(",") + "]";
  if (value && typeof value === "object") {
    return "{" + Object.keys(value).sort().map(key =>
      JSON.stringify(key) + ":" + stableStringify(value[key])
    ).join(",") + "}";
  }
  return JSON.stringify(value);
}

function digestPayload(payload) {
  return crypto.createHash("sha256").update(stableStringify(payload), "utf8").digest("hex");
}

function createBoxBackup(threadID, group) {
  const id = String(threadID || "");
  if (!/^\\d{5,30}$/.test(id) || !group || typeof group !== "object" || Array.isArray(group) || !isSafeJsonTree(group)) {
    throw new Error("Box không hợp lệ hoặc dữ liệu vượt giới hạn an toàn.");
  }
  const snapshot = cloneJson(group);
  snapshot.threadID = id;
  const payload = { format: FORMAT, version: VERSION, threadID: id, group: snapshot };
  return { ...payload, createdAt: new Date().toISOString(), sha256: digestPayload(payload) };
}

// SHA-256 here detects accidental corruption; it is not a signature or proof of origin.
function validateBoxBackup(backup, expectedThreadID) {
  const id = String(expectedThreadID || "");
  if (!/^\\d{5,30}$/.test(id)) return { valid: false, reason: "invalid_target" };
  if (!backup || typeof backup !== "object" || Array.isArray(backup) || !isSafeJsonTree(backup)) {
    return { valid: false, reason: "invalid_envelope_or_unsafe_structure" };
  }
  if (backup.format !== FORMAT || backup.version !== VERSION) return { valid: false, reason: "unsupported_format" };
  if (String(backup.threadID || "") !== id) return { valid: false, reason: "box_id_mismatch" };
  if (!backup.group || typeof backup.group !== "object" || Array.isArray(backup.group)) return { valid: false, reason: "invalid_group" };
  if (backup.group.threadID && String(backup.group.threadID) !== id) return { valid: false, reason: "group_id_mismatch" };
  if (backup.group.users !== undefined && (!backup.group.users || typeof backup.group.users !== "object" || Array.isArray(backup.group.users))) {
    return { valid: false, reason: "invalid_users" };
  }
  const payload = { format: backup.format, version: backup.version, threadID: backup.threadID, group: backup.group };
  const expected = digestPayload(payload);
  const supplied = String(backup.sha256 || "");
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(supplied, "hex");
  if (b.length !== a.length || !crypto.timingSafeEqual(a, b)) return { valid: false, reason: "checksum_mismatch" };
  const group = cloneJson(backup.group);
  group.threadID = id;
  if (!group.users) group.users = {};
  return { valid: true, group };
}

function mergeRestoredGroup(currentGroup, restoredGroup, threadID) {
  const current = currentGroup && typeof currentGroup === "object" ? currentGroup : {};
  const restored = cloneJson(restoredGroup);
  // Never roll back current access controls or moderation state from an older snapshot.
  for (const key of ["admins", "qtvList", "sec", "botEnabled", "botTempUntil", "_fbAdmins"]) {
    if (Object.prototype.hasOwnProperty.call(current, key)) restored[key] = cloneJson(current[key]);
    else delete restored[key];
  }
  restored.threadID = String(threadID);
  if (!restored.users || typeof restored.users !== "object" || Array.isArray(restored.users)) restored.users = {};
  return restored;
}

module.exports = { createBoxBackup, validateBoxBackup, mergeRestoredGroup, digestPayload, isSafeJsonTree };