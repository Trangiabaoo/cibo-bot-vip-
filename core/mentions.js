const { getDB } = require("./database");
const norm = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();

async function normalizeMentions(api, event, group, prefix) {
  if (!event.mentions) event.mentions = {};
  if (Object.keys(event.mentions).length > 0) return;
  const body = (event.body || "").trim();
  if (!body.startsWith(prefix)) return;

  if (event.messageReply?.senderID) {
    const rUid = String(event.messageReply.senderID);
    event.mentions[rUid] = "@" + rUid;
    return;
  }

  const atIdx = body.indexOf("@");
  if (atIdx === -1) return;
  const rawQuery = body.slice(atIdx + 1).trim();
  const qNorm = norm(rawQuery);
  if (!qNorm) return;

  const db = getDB();
  const candidates = [];
  for (const [id, u] of Object.entries(db.users || {})) {
    if (u?.name && /^\d+$/.test(id)) candidates.push({ id: String(id), name: u.name });
  }
  for (const [id, name] of Object.entries(group?.interact?.names || {})) {
    if (name && /^\d+$/.test(id)) candidates.push({ id: String(id), name });
  }
  if (event.isGroup) {
    try {
      const ti = await new Promise(r => api.getThreadInfo(event.threadID, (e, d) => r(e ? null : d)));
      for (const [id, nick] of Object.entries(ti?.nicknames || {})) {
        if (nick && /^\d+$/.test(id)) candidates.push({ id: String(id), name: nick });
      }
      for (const u of (ti?.userInfo || [])) {
        if (u?.name && /^\d+$/.test(String(u.id))) candidates.push({ id: String(u.id), name: u.name });
      }
    } catch (_) {}
  }

  const hit = candidates.find(c => {
    const cn = norm(c.name);
    return cn && (cn === qNorm || cn.includes(qNorm) || qNorm.includes(cn));
  });

  if (hit) {
    event.mentions[hit.id] = "@" + hit.name;
    event.body = body.slice(0, atIdx) + hit.id;
  }
}

module.exports = { normalizeMentions };
