async function normalizeMentions(api, event, group, prefix = "!") {
  const raw = event.mentions;
  const fixed = {};
  if (Array.isArray(raw)) {
    raw.forEach(m => { if (m && m.id) fixed[String(m.id)] = m.tag || "@Thành viên"; });
  } else if (raw && typeof raw === "object") {
    for (const [k, v] of Object.entries(raw)) {
      if (v && typeof v === "object" && v.id) fixed[String(v.id)] = v.tag || "@Thành viên";
      else if (/^\d+$/.test(k)) fixed[k] = typeof v === "string" ? v : "@Thành viên";
    }
  }
  const body = (event.body || "").trim();
  const isCmd = body.startsWith(prefix);
  if (Object.keys(fixed).length === 0 && isCmd && event.messageReply && event.messageReply.senderID) {
    const rUid = String(event.messageReply.senderID);
    const botId = String(global.BOT_STATUS?.botID || "");
    if (rUid && rUid !== botId && rUid !== String(event.senderID)) {
      fixed[rUid] = "@" + (group?.interact?.names?.[rUid] || "Thành viên");
    }
  }
  if (Object.keys(fixed).length === 0 && body.includes("@") && event.isGroup) {
    const owners = require("./database").getDB().config?.owners || [];
    const names = (group && group.interact && group.interact.names) ? group.interact.names : {};
    const lower = body.toLowerCase();
    const matches = Object.entries(names).filter(([, n]) => n && lower.includes("@" + n.toLowerCase()));
    const nonOwner = matches.find(([uid]) => !owners.includes(String(uid)));
    const picked = nonOwner || matches[0];
    if (picked) fixed[picked[0]] = "@" + picked[1];
  }
  event.mentions = fixed;
}
module.exports = { normalizeMentions };
