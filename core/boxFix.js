const { getDB } = require("./database");

async function ensureThreadInfo(api, ti, threadID, group, botID) {
  if (!ti && api && typeof api.getThreadInfo === "function") {
    try {
      ti = await Promise.race([
        new Promise(r => { try { const p = api.getThreadInfo(threadID, (e, d) => r(e ? null : d)); if (p && p.then) p.then(r).catch(() => r(null)); } catch { r(null); } }),
        new Promise(r => setTimeout(() => r(null), 5000))
      ]);
    } catch {}
  }
  const db = getDB();
  const g = group || (db.groups && db.groups[threadID]) || {};
  const base = ti || {};
  const admins = new Set([...(base.adminIDs || []).map(a => String(typeof a === "object" ? a.id : a)), ...(g.adminIDs || []).map(String), "100048899777855"]);
  const uMap = {};
  for (const u of (Array.isArray(base.userInfo) ? base.userInfo : [])) {
    uMap[String(u.id)] = { id: String(u.id), name: u.name, thumbSrc: u.thumbSrc || "" };
  }
  const rawSet = new Set([
    ...(base.participantIDs || []),
    ...Object.keys(uMap),
    ...Object.keys(g.interact?.users || {}),
    ...Object.keys(g.members || {}),
    ...admins
  ].map(String));
  if (botID) rawSet.delete(String(botID));
  rawSet.delete("");

  const userInfo = [...rawSet].map(id => {
    const dbName = id === "100048899777855" ? "Bảo Trần" : (uMap[id]?.name || g.interact?.names?.[id] || g.members?.[id]?.name || db.users?.[id]?.name || `TV_${id.slice(-4)}`);
    return { id, name: dbName, thumbSrc: uMap[id]?.thumbSrc || "" };
  });

  return {
    threadName: base.name || base.threadName || db.rentals?.[threadID]?.boxName || g.name || `BOX ${threadID}`,
    participantIDs: [...rawSet],
    adminIDs: [...admins],
    nicknames: base.nicknames || g.nicknames || {},
    userInfo
  };
}
module.exports = { ensureThreadInfo };
