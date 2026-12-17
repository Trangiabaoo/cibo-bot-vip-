const { saveDB, addLog, getDB } = require("./database");
const spamTracker = new Map();

async function getSenderName(api, group, uid) {
  if (group?.interact?.names?.[uid]) return group.interact.names[uid];
  try {
    const info = await api.getUserInfo(uid);
    if (info?.[uid]?.name) return info[uid].name;
  } catch (_) {}
  return "Thành viên";
}

async function checkAntiSpam(api, event, group) {
  const { threadID, senderID, body, attachments, mentions } = event;
  const owners = getDB().config?.owners || [];
  if (owners.includes(String(senderID))) return false;
  const rules = group.antispam || {};
  const text = body || "";
  const now = Date.now();
  const key = `${threadID}_${senderID}`;
  if (!spamTracker.has(key)) spamTracker.set(key, { timestamps: [], stickers: [], images: [] });
  const tracker = spamTracker.get(key);
  let reason = null, instantKick = false;
  if (rules.msg) {
    tracker.timestamps.push(now);
    tracker.timestamps = tracker.timestamps.filter(t => now - t < 5000);
    if (tracker.timestamps.length >= 6) { tracker.timestamps = []; reason = "Spam tin nhắn liên tục"; }
  }
  if (!reason && rules.char && (text.length > 600 || /(.)\1{25,}/.test(text))) reason = "Spam ký tự dài";
  if (!reason && rules.link && /(https?:\/\/|www\.|bit\.ly|t\.me\/|zalo\.me\/)/i.test(text)) reason = "Gửi liên kết trái phép";
  if (!reason && rules.ad && /(tuyển sỉ|chiết khấu|kiếm tiền online|bán acc|cày thuê|nạp game)/i.test(text)) reason = "Quảng cáo trái phép";
  if (!reason && rules.tagAll && (/@mọi người|@everyone|@all/i.test(text) || Object.keys(mentions || {}).length >= 5)) {
    reason = "Tag all / Tag quá nhiều người"; instantKick = true;
  }
  if (!reason && rules.sticker && Array.isArray(attachments) && attachments.some(a => a.type === "sticker")) {
    tracker.stickers.push(now);
    tracker.stickers = tracker.stickers.filter(t => now - t < 6000);
    if (tracker.stickers.length >= 4) { tracker.stickers = []; reason = "Spam Sticker"; }
  }
  if (!reason && rules.image && Array.isArray(attachments)) {
    const cnt = attachments.filter(a => a.type === "photo").length;
    for (let i = 0; i < cnt; i++) tracker.images.push(now);
    tracker.images = tracker.images.filter(t => now - t < 8000);
    if (tracker.images.length >= 5) { tracker.images = []; reason = "Spam hình ảnh"; }
  }
  if (!reason) return false;
  const sName = await getSenderName(api, group, String(senderID));
  if (instantKick) {
    addLog("ANTISPAM", `Box ${threadID} - ${sName} (${senderID}): ${reason} -> KICK NGAY`);
    await api.sendSafe(`🚨 Thành viên ${sName} (${senderID}) vi phạm: ${reason} -> Tự động kick ngay lập tức!`, threadID);
    api.removeUserFromGroup(senderID, threadID, () => {});
    return true;
  }
  if (!group.warnings) group.warnings = {};
  group.warnings[senderID] = (group.warnings[senderID] || 0) + 1;
  const w = group.warnings[senderID];
  saveDB();
  addLog("ANTISPAM", `Box ${threadID} - ${sName} (${senderID}): ${reason} (${w}/3)`);
  if (w >= 3) {
    group.warnings[senderID] = 0; saveDB();
    await api.sendSafe(`🚨 Thành viên ${sName} (${senderID}) vi phạm 3/3 (${reason}) -> Tự động kick!`, threadID);
    api.removeUserFromGroup(senderID, threadID, () => {});
  } else {
    await api.sendSafe(`⚠️ Cảnh báo (${w}/3) đối với ${sName} (${senderID}): ${reason}!`, threadID);
  }
  return true;
}
module.exports = { checkAntiSpam };
