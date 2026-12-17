const fs = require("fs");
const path = require("path");
const db = require("./database");

const commands = new Map();
const events = [];
const replies = new Map();
const qtvCache = new Map();

function loadModules() {
  commands.clear();
  events.length = 0;
  const dir = path.join(__dirname, "../modules");
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  for (const file of fs.readdirSync(dir).filter(f => f.endsWith(".js"))) {
    try {
      delete require.cache[require.resolve(path.join(dir, file))];
      const mod = require(path.join(dir, file));
      if (mod.config?.name) {
        commands.set(mod.config.name.toLowerCase(), mod);
        (mod.config.aliases || []).forEach(a => commands.set(a.toLowerCase(), mod));
      }
      if (typeof mod.handleEvent === "function") events.push(mod);
    } catch (e) {
      console.error("Lỗi load module " + file + ":", e.message);
    }
  }
  console.log("Đã nạp " + commands.size + " lệnh thành công.");
}

async function isBoxAdmin(api, threadID, senderID) {
  const sid = String(senderID);
  if ((db.isOwner ? db.isOwner(sid) : String(sid) === "100048899777855") || (db.isAdmin ? db.isAdmin(sid) : false)) return true;
  const data = db.getThread ? db.getThread(threadID) : {};
  if (Array.isArray(data.customAdmins) && data.customAdmins.includes(sid)) return true;

  const cached = qtvCache.get(threadID);
  if (cached && Date.now() - cached.time < 1800000) return cached.ids.includes(sid);

  try {
    const info = await api.getThreadInfo(threadID);
    let ids = (info.adminIDs || []).map(a => String(a.id || a));
    if (info.parentThreadID) {
      const pInfo = await api.getThreadInfo(info.parentThreadID).catch(() => null);
      if (pInfo?.adminIDs) ids.push(...pInfo.adminIDs.map(a => String(a.id || a)));
    }
    ids = [...new Set(ids)];
    qtvCache.set(threadID, { ids, time: Date.now() });
    return ids.includes(sid);
  } catch {
    return false;
  }
}

async function handleMessage(api, event) {
  if (!event || !event.body && !event.attachments?.length) return;
  const { threadID, senderID, messageID, body = "", mentions = {}, messageReply } = event;
  const sid = String(senderID);
  const isOwner = (db.isOwner ? db.isOwner(sid) : String(sid) === "100048899777855");
  const isQTV = await isBoxAdmin(api, threadID, sid);
  const tData = db.getThread ? db.getThread(threadID) : {};
  const prefix = tData.prefix || "!";

  for (const mod of events) {
    try { await mod.handleEvent({ api, event, db, isOwner, isQTV, replies }); } catch {}
  }

  if (messageReply && replies.has(messageReply.messageID)) {
    const rData = replies.get(messageReply.messageID);
    if (!rData.author || String(rData.author) === sid) {
      const mod = commands.get(rData.name);
      if (mod?.handleReply) return mod.handleReply({ api, event, db, replyData: rData, replies, isOwner, isQTV });
    }
  }

  const mentionIDs = Object.keys(mentions || {});
  if (mentionIDs.length > 0 && !body.startsWith(prefix)) {
    const scMod = commands.get("shortcut");
    if (scMod?.handleTag) await scMod.handleTag({ api, event, db, mentionIDs, noAutoUnsend: true });
  }

  if (!body.startsWith(prefix)) return;
  if (tData.botOff && !isOwner && !isQTV) return;

  const args = body.slice(prefix.length).trim().split(/\s+/);
  const cmdName = (args.shift() || "").toLowerCase();

  if (cmdName === "addqtv" && (isOwner || isQTV)) {
    const uid = mentionIDs[0] || args[0];
    if (!uid) return api.sendMessage("⚠️ Hãy @tag người cần thêm QTV!", threadID, messageID);
    tData.customAdmins = [...new Set([...(tData.customAdmins || []), String(uid)])];
    if (db.saveThread) db.saveThread(threadID, tData); else db.save?.();
    return api.sendMessage("✅ Đã thêm UID " + uid + " vào danh sách QTV box!", threadID, messageID);
  }

  const cmd = commands.get(cmdName);
  if (!cmd) return;
  try {
    await cmd.run({ api, event, args, db, isOwner, isQTV, replies, prefix });
  } catch (e) {
    api.sendMessage("❌ Lỗi lệnh " + cmdName + ": " + e.message, threadID, messageID);
  }
}

const exp = (a, e) => handleMessage(a, e); Object.assign(exp, { loadModules, handleMessage, handleEvent: handleMessage, isBoxAdmin, commands, replies }); module.exports = exp;
