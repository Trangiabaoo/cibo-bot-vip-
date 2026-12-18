const { getDB } = require("./database");
const OWNER_ID = "100048899777855";
const norm = s => String(s || "").normalize("NFKC").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();

async function normalizeMentions(api, event, group, prefix) {
  if (!event.mentions) event.mentions = {};
  const body = (event.body || "").trim();
  if (!body.startsWith(prefix)) return;
  if (event.messageReply?.senderID && Object.keys(event.mentions).length === 0) {
    const r = String(event.messageReply.senderID);
    event.mentions[r] = "@" + r;
    return;
  }
  if (Object.keys(event.mentions).length > 0) return;
  const atIdx = body.indexOf("@");
  if (atIdx === -1) return;
  const afterAt = body.slice(atIdx + 1).trim();
  const tailMatch = afterAt.match(/^(.+?)\s+(-?\d+)$/);
  const rawName = tailMatch ? tailMatch[1].trim() : afterAt;
  const tailArg = tailMatch ? " " + tailMatch[2] : "";
  if (/^\d{6,}$/.test(rawName)) { event.mentions[rawName] = "@" + rawName; return; }
  const qNorm = norm(rawName);
  if (!qNorm) return;
  const db = getDB(), list = [];
  let pIDs = null;
  if (event.isGroup) {
    try {
      const ti = await new Promise(r => api.getThreadInfo(event.threadID, (e, d) => r(e ? null : d)));
      if (ti?.participantIDs) pIDs = new Set(ti.participantIDs.map(String));
      for (const [id, n] of Object.entries(ti?.nicknames || {})) if (n && /^\d+$/.test(id)) list.push({ id: String(id), name: n, prio: 1 });
      for (const u of (ti?.userInfo || [])) if (u?.name && /^\d+$/.test(String(u.id))) list.push({ id: String(u.id), name: u.name, prio: 2 });
    } catch {}
  }
  for (const [id, n] of Object.entries(group?.interact?.names || {})) if (n && /^\d+$/.test(id) && (!pIDs || pIDs.has(String(id)))) list.push({ id: String(id), name: n, prio: 3 });
  for (const [id, u] of Object.entries(db.users || {})) if (u?.name && /^\d+$/.test(id) && (!pIDs || pIDs.has(String(id)))) list.push({ id: String(id), name: u.name, prio: 4 });
  const isPunish = /^!(kick|ban|mute|warn|delqtv)\b/i.test(body);
  const matches = list.filter(c => { const cn = norm(c.name); return cn && (cn === qNorm || cn.includes(qNorm) || qNorm.includes(cn)); }).sort((a, b) => (norm(a.name) === qNorm ? -1 : 1) - (norm(b.name) === qNorm ? -1 : 1) || a.prio - b.prio);
  const hit = (isPunish ? matches.find(c => c.id !== OWNER_ID) : null) || matches[0];
  if (hit) { event.mentions[hit.id] = "@" + hit.name; event.body = body.slice(0, atIdx) + hit.id + tailArg; }
}
module.exports = { normalizeMentions };
