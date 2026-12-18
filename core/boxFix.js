const { getDB } = require("./database");
const toArr = v => Array.isArray(v) ? v : (v && typeof v === "object" ? Object.keys(v) : []);
const cleanTxt = s => String(s || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7E\u00C0-\u1EF9]/g, "").replace(/\s+/g, " ").trim();

async function ensureThreadInfo(api, ti, threadID, group, botID) {
  if (!ti && api && typeof api.getThreadInfo === "function") {
    try { ti = await Promise.race([new Promise(r => { try { const p = api.getThreadInfo(threadID, (e, d) => r(e ? null : d)); if (p?.then) p.then(r).catch(() => r(null)); } catch { r(null); } }), new Promise(r => setTimeout(() => r(null), 5000))]); } catch {}
  }
  const db = getDB(), g = group || db.groups?.[threadID] || {}, base = ti || {}, OWNER = "100048899777855";
  const admins = new Set([...toArr(g.qtvList), ...toArr(g.admins), ...toArr(g.adminIDs), ...(base.adminIDs || []).map(a => String(a?.id || a)), OWNER].map(String));
  const uMap = {};
  for (const u of (Array.isArray(base.userInfo) ? base.userInfo : [])) uMap[String(u.id)] = { id: String(u.id), name: u.name, thumbSrc: u.thumbSrc || "" };
  const rawSet = new Set([...(base.participantIDs || []), ...Object.keys(uMap), ...Object.keys(g.interact?.users || {}), ...Object.keys(g.members || {}), ...admins].map(String));
  if (botID) rawSet.delete(String(botID));
  rawSet.delete("");
  const rawIDs = [...rawSet];

  if (api && typeof api.getUserInfo === "function") {
    for (let i = 0; i < rawIDs.length; i += 25) {
      try {
        const inf = await Promise.race([new Promise(r => api.getUserInfo(rawIDs.slice(i, i + 25), (e, d) => r(e ? {} : (d || {})))), new Promise(r => setTimeout(() => r({}), 4000))]);
        for (const [id, v] of Object.entries(inf)) uMap[id] = { id, name: v?.name || uMap[id]?.name, thumbSrc: v?.thumbSrc || v?.thumb || uMap[id]?.thumbSrc || "" };
      } catch {}
    }
  }

  const userInfo = rawIDs.map(id => ({
    id,
    name: id === OWNER ? "Bảo Trần" : (cleanTxt(uMap[id]?.name || g.interact?.names?.[id] || g.members?.[id]?.name || db.users?.[id]?.name) || `TV_${id.slice(-4)}`),
    thumbSrc: uMap[id]?.thumbSrc || ""
  }));
  const rawTitle = base.name || base.threadName || db.rentals?.[threadID]?.boxName || g.name || "";
  return { threadName: cleanTxt(rawTitle) || `BOX ${threadID}`, participantIDs: rawIDs, adminIDs: [...admins], nicknames: base.nicknames || g.nicknames || {}, userInfo };
}
module.exports = { ensureThreadInfo };
