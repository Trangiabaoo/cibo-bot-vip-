async function normalizeMentions(api, event, group, prefix = "!") {
  const raw = event.mentions, fixed = {};
  if (Array.isArray(raw)) raw.forEach(m => { if (m?.id) fixed[String(m.id)] = m.tag || "@Thành viên"; });
  else if (raw && typeof raw === "object") {
    for (const [k, v] of Object.entries(raw)) {
      if (v?.id) fixed[String(v.id)] = v.tag || "@Thành viên";
      else if (/^\d+$/.test(k)) fixed[k] = typeof v === "string" ? v : "@Thành viên";
    }
  }
  const body = (event.body || "").trim();
  if (!Object.keys(fixed).length && body.startsWith(prefix) && event.messageReply?.senderID) {
    const r = String(event.messageReply.senderID);
    if (r && r !== String(global.BOT_STATUS?.botID || "") && r !== String(event.senderID)) fixed[r] = "@Thành viên";
  }
  if (!Object.keys(fixed).length && body.includes("@") && event.isGroup) {
    const owners = require("./database").getDB().config?.owners || [];
    const names = { ...(group?.interact?.names || {}) };
    try {
      const ti = await api.getThreadInfo(event.threadID);
      (ti?.userInfo || []).forEach(u => { if (u.id && u.name) names[String(u.id)] = u.name; });
      if (group?.interact) group.interact.names = names;
    } catch (_) {}
    const m = Object.entries(names).filter(([, n]) => n && body.toLowerCase().includes("@" + n.toLowerCase()));
    const p = m.find(([u]) => !owners.includes(String(u))) || m[0];
    if (p) fixed[p[0]] = "@" + p[1];
  }
  event.mentions = fixed;
}
module.exports = { normalizeMentions };
