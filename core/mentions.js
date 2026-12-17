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
  const isCmd = body.startsWith(prefix);
  if (!Object.keys(fixed).length && isCmd && event.messageReply?.senderID) {
    const r = String(event.messageReply.senderID);
    if (r && r !== String(global.BOT_STATUS?.botID || "") && r !== String(event.senderID)) fixed[r] = "@Thành viên";
  }
  if (!Object.keys(fixed).length && body.includes("@") && event.isGroup) {
    const owners = require("./database").getDB().config?.owners || [];
    const qtvIds = Object.keys(group?.qtvList || {});
    const aliases = [];
    try {
      const ti = await api.getThreadInfo(event.threadID);
      (ti?.userInfo || []).forEach(u => { if (u.id && u.name) aliases.push([String(u.id), u.name]); });
      Object.entries(ti?.nicknames || {}).forEach(([u, nick]) => { if (u && nick) aliases.push([String(u), nick]); });
    } catch (_) {}
    Object.entries(group?.interact?.names || {}).forEach(([u, n]) => { if (u && n) aliases.push([String(u), n]); });
    const lower = body.toLowerCase();
    const m = aliases.filter(([, n]) => n && lower.includes("@" + n.toLowerCase()));
    const isKickOrBan = /^!(kick|ban)\b/i.test(body);
    const p = isKickOrBan
      ? (m.find(([u]) => !owners.includes(u)) || m[0])
      : (m.find(([u]) => owners.includes(u) || qtvIds.includes(u)) || m[0]);
    if (p) fixed[p[0]] = "@" + p[1];
  }
  event.mentions = fixed;
}
module.exports = { normalizeMentions };
