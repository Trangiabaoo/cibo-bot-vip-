const { getDB } = require("./database");
const OWNER_ID = "100048899777855";
const norm = s => String(s || "").normalize("NFKC").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();

function getThreadInfo(api, threadID) {
  return new Promise(resolve => {
    let done = false;
    const finish = value => { if (done) return; done = true; clearTimeout(timer); resolve(value || null); };
    const timer = setTimeout(() => finish(null), 7000);
    try {
      const ret = api.getThreadInfo(threadID, (err, data) => finish(err ? null : data));
      if (ret && typeof ret.then === "function") ret.then(finish).catch(() => finish(null));
    } catch (_) { finish(null); }
  });
}
function toRows(value) {
  if (Array.isArray(value)) return value;
  if (value && typeof value === "object") return Object.entries(value).map(([id, item]) => ({ id, ...(item && typeof item === "object" ? item : { name: item }) }));
  return [];
}
async function normalizeMentions(api, event, group, prefix) {
  if (!event.mentions || typeof event.mentions !== "object") event.mentions = {};
  const body = String(event.body || "").trim();
  if (!body.startsWith(prefix)) return;
  if (event.messageReply?.senderID && Object.keys(event.mentions).length === 0) {
    const id = String(event.messageReply.senderID);
    if (/^\d{6,}$/.test(id)) event.mentions[id] = "@" + id;
    return;
  }
  if (Object.keys(event.mentions).length) return;
  const atIdx = body.indexOf("@");
  if (atIdx < 0) return;
  const afterAt = body.slice(atIdx + 1).trim();
  const tailMatch = afterAt.match(/^(.+?)\s+(-?\d+)$/);
  let rawName = (tailMatch ? tailMatch[1] : afterAt).trim().replace(/[.,;]+$/, "");
  let tailArg = tailMatch ? " " + tailMatch[2] : "";
  if (/^\d{6,}$/.test(rawName)) {
    event.mentions[rawName] = "@" + rawName;
    event.body = body.slice(0, atIdx) + rawName + tailArg;
    return;
  }
  const q = norm(rawName);
  if (!q) return;
  const db = getDB(), candidates = new Map();
  const add = (id, name, priority) => {
    id = String(id || "").trim();
    if (!/^\d{6,}$/.test(id) || !name) return;
    const key = id + "|" + norm(name), old = candidates.get(key);
    if (!old || priority < old.priority) candidates.set(key, { id, name: String(name), priority });
  };
  let pIDs = null;
  if (event.isGroup) {
    const ti = await getThreadInfo(api, event.threadID);
    if (Array.isArray(ti?.participantIDs)) pIDs = new Set(ti.participantIDs.map(String));
    else if (Array.isArray(group?.participantIDs)) pIDs = new Set(group.participantIDs.map(String));
    for (const u of toRows(ti?.userInfo)) {
      const id = String(u.id || u.userID || u.userFbId || "");
      if (!pIDs || pIDs.has(id)) add(id, u.name || u.fullName, 1);
    }
    for (const [id, name] of Object.entries(ti?.nicknames || {})) if (!pIDs || pIDs.has(String(id))) add(id, name, 0);
  }
  for (const [id, name] of Object.entries(group?.nicknames || {})) if (!pIDs || pIDs.has(String(id))) add(id, name, 0);
  for (const [id, name] of Object.entries(group?.interact?.names || {})) if (!pIDs || pIDs.has(String(id))) add(id, name, 2);
  if (pIDs) for (const [id, user] of Object.entries(group?.users || {})) if (pIDs.has(String(id))) add(id, user?.name, 3);
  if (pIDs) for (const [id, user] of Object.entries(db.users || {})) if (pIDs.has(String(id))) add(id, user?.name, 4);

  const all = [...candidates.values()];
  let exact = all.filter(item => norm(item.name) === q);
  if (!exact.length) {
    const prefixHits = all.filter(item => {
      const name = norm(item.name), full = norm(afterAt);
      return name && (full === name || full.startsWith(name + " "));
    }).sort((a, b) => norm(b.name).length - norm(a.name).length);
    if (prefixHits.length) {
      rawName = prefixHits[0].name;
      const consumed = afterAt.slice(0, rawName.length);
      tailArg = afterAt.slice(consumed.length).trim();
      if (tailArg) tailArg = " " + tailArg;
      exact = prefixHits.filter(item => norm(item.name) === norm(rawName));
    }
  }
  let pool = exact.length ? exact : all.filter(item => {
    const name = norm(item.name);
    return name && (name.startsWith(q) || q.startsWith(name));
  });
  const isPunish = /^!(kick|ban|mute|warn|delqtv)\b/i.test(body);
  if (isPunish) pool = pool.filter(item => item.id !== OWNER_ID);
  const uniqueIds = [...new Set(pool.map(item => item.id))];
  if (uniqueIds.length > 1) {
    event.mentionAmbiguous = { query: rawName, candidates: pool.slice(0, 8).map(item => ({ id: item.id, name: item.name })) };
    return;
  }
  if (uniqueIds.length === 1) {
    const hit = pool.find(item => item.id === uniqueIds[0]);
    event.mentions[hit.id] = "@" + hit.name;
    event.body = body.slice(0, atIdx) + hit.id + tailArg;
  }
}
module.exports = { normalizeMentions };