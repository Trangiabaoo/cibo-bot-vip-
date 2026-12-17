async function normalizeMentions(api, event, group) {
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
  const body = event.body || "";
  if (Object.keys(fixed).length === 0 && body.includes("@") && event.isGroup) {
    let names = (group && group.interact && group.interact.names) ? { ...group.interact.names } : {};
    if (Object.keys(names).length === 0) {
      try {
        const info = await api.getThreadInfo(event.threadID);
        (info?.userInfo || []).forEach(u => { if (u.id && u.name) names[u.id] = u.name; });
      } catch (e) {}
    }
    const lower = body.toLowerCase();
    for (const [uid, name] of Object.entries(names)) {
      if (name && lower.includes("@" + name.toLowerCase())) {
        fixed[uid] = "@" + name;
        break;
      }
    }
  }
  if (Object.keys(fixed).length === 0 && event.messageReply && event.messageReply.senderID) {
    const rUid = String(event.messageReply.senderID);
    const botId = String(global.BOT_STATUS?.botID || "");
    if (rUid && rUid !== botId && rUid !== String(event.senderID)) {
      const rName = group?.interact?.names?.[rUid] || "Thành viên";
      fixed[rUid] = "@" + rName;
    }
  }
  event.mentions = fixed;
}
module.exports = { normalizeMentions };
