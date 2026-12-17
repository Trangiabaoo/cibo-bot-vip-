const { getDB } = require("./database");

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
  const query = body.slice(atIdx + 1).trim().toLowerCase();
  if (!query) return;

  const db = getDB();
  let foundUid = "";
  let foundName = "";

  for (const [uid, u] of Object.entries(db.users || {})) {
    if (u?.name && (query.includes(u.name.toLowerCase()) || u.name.toLowerCase().includes(query))) {
      foundUid = String(uid); foundName = u.name; break;
    }
  }

  if (!foundUid && event.isGroup) {
    try {
      const ti = await new Promise(r => api.getThreadInfo(event.threadID, (e, d) => r(e ? null : d)));
      const hit = (ti?.userInfo || []).find(u => u?.name && (query.includes(u.name.toLowerCase()) || u.name.toLowerCase().includes(query)));
      if (hit) { foundUid = String(hit.id); foundName = hit.name; }
    } catch (_) {}
  }

  if (foundUid) {
    event.mentions[foundUid] = "@" + (foundName || query);
    event.body = body.slice(0, atIdx) + foundUid;
  }
}

module.exports = { normalizeMentions };
