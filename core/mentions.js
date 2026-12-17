const { getDB } = require("./database");
const norm = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();

async function normalizeMentions(api, event, group, prefix) {
  if (!event.mentions) event.mentions = {};
  if (Object.keys(event.mentions).length > 0) return;
  const body = (event.body || "").trim();
  if (!body.startsWith(prefix)) return;
  if (event.messageReply?.senderID) {
    const r = String(event.messageReply.senderID);
    event.mentions[r] = "@" + r;
    return;
  }
  const atIdx = body.indexOf("@");
  if (atIdx === -1) return;
  const qNorm = norm(body.slice(atIdx + 1));
  if (!qNorm) return;
  const db = getDB(), list = [];
  for (const [id, u] of Object.entries(db.users || {})) if (u?.name && /^\d+$/.test(id)) list.push({ id: String(id), name: u.name });
  for (const [id, n] of Object.entries(group?.interact?.names || {})) if (n && /^\d+$/.test(id)) list.push({ id: String(id), name: n });
  if (event.isGroup) {
    try {
      const ti = await new Promise(r => api.getThreadInfo(event.threadID, (e, d) => r(e ? null : d)));
      for (const [id, n] of Object.entries(ti?.nicknames || {})) if (n && /^\d+$/.test(id)) list.push({ id: String(id), name: n });
      for (const u of (ti?.userInfo || [])) if (u?.name && /^\d+$/.test(String(u.id))) list.push({ id: String(u.id), name: u.name });
    } catch {}
  }
  const hit = list.find(c => { const cn = norm(c.name); return cn && (cn === qNorm || cn.includes(qNorm) || qNorm.includes(cn)); });
  if (hit) { event.mentions[hit.id] = "@" + hit.name; event.body = body.slice(0, atIdx) + hit.id; }
}
module.exports = { normalizeMentions };
