const { getDB, saveDB } = require("./database");
const toArr = v => Array.isArray(v) ? v : (v && typeof v === "object" ? Object.keys(v) : []);
const cleanTxt = s => String(s || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7E\u00C0-\u1EF9]/g, "").replace(/\s+/g, " ").trim();

async function ensureThreadInfo(api, ti, threadID, group, botID) {
  if (!ti && api && typeof api.getThreadInfo === "function") {
    try { ti = await Promise.race([new Promise(r => { try { const p = api.getThreadInfo(threadID, (e, d) => r(e ? null : d)); if (p?.then) p.then(r).catch(() => r(null)); } catch { r(null); } }), new Promise(r => setTimeout(() => r(null), 5000))]); } catch {}
  }
  const db = getDB(), g = group || db.groups?.[threadID] || {}, base = ti || {}, OWNER = "100048899777855";
  const admins = new Set([...toArr(g.qtvList), ...toArr(g.admins), ...toArr(g.adminIDs), ...(base.adminIDs || []).map(a => String(a?.id || a)), OWNER].map(String));
  const uMap = {};
  let dbDirty = false;
  if (!db.users) db.users = {};

  for (const u of (Array.isArray(base.userInfo) ? base.userInfo : [])) {
    const id = String(u.id), t = u.thumbSrc || "";
    uMap[id] = { id, name: u.name, thumbSrc: t };
    if (t && !t.includes("rsrc.php")) {
      if (!db.users[id]) db.users[id] = {};
      if (db.users[id].thumb !== t) { db.users[id].thumb = t; dbDirty = true; }
    }
  }
  if (dbDirty) try { saveDB(); } catch {}

  const rawSet = new Set([...(base.participantIDs || []), ...Object.keys(uMap), ...Object.keys(g.interact?.users || {}), ...Object.keys(g.members || {}), ...admins].map(String));
  if (botID) rawSet.delete(String(botID));
  rawSet.delete("");
  const rawIDs = [...rawSet];

  const userInfo = rawIDs.map(id => ({
    id,
    name: id === OWNER ? "Bảo Trần" : (cleanTxt(uMap[id]?.name || g.interact?.names?.[id] || g.members?.[id]?.name || db.users?.[id]?.name) || `TV_${id.slice(-4)}`),
    thumbSrc: uMap[id]?.thumbSrc || db.users?.[id]?.thumb || ""
  }));
  const rawTitle = base.name || base.threadName || db.rentals?.[threadID]?.boxName || g.name || "";
  return { threadName: cleanTxt(rawTitle) || `BOX ${threadID}`, participantIDs: rawIDs, adminIDs: [...admins], nicknames: base.nicknames || g.nicknames || {}, userInfo };
}
module.exports = { ensureThreadInfo };
