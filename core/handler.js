const fs = require("fs");
const path = require("path");
const { getDB, getGroup, getUser, addLog, saveDB } = require("./database");
const { checkAntiSpam } = require("./antispam");
const { recordCommand } = require("./boxInsights");

function idsFrom(value) {
  if (Array.isArray(value)) return value.map(x => String(x?.id || x?.userID || x?.userFbId || x?.uid || x?.taggedUserID || x || "").trim()).filter(x => /^\d+$/.test(x));
  if (value && typeof value === "object") return Object.entries(value)
    .filter(([, v]) => v !== false && v != null)
    .map(([k, v]) => /^\d+$/.test(k) ? k : String(v?.id || v?.userID || "").trim())
    .filter(x => /^\d+$/.test(x));
  return [];
}

const nicknameAttempts = new Map();
function ensureBotNickname(api, threadID) {
  if (typeof api?.changeNickname !== "function") return;
  const botID = String(global.BOT_STATUS?.botID || api.getCurrentUserID?.() || "");
  const tid = String(threadID || "");
  if (!botID || !tid) return;
  const last = nicknameAttempts.get(tid) || 0;
  if (Date.now() - last < 6 * 60 * 60 * 1000) return;
  nicknameAttempts.set(tid, Date.now());
  let settled = false;
  const done = err => {
    if (settled) return;
    settled = true;
    if (err) console.warn("[NICKNAME] Không thể đặt biệt danh trong box:", tid, err.message || err);
  };
  try {
    const ret = api.changeNickname("CIBO BOT VIP", tid, botID, done);
    if (ret && typeof ret.then === "function") ret.then(() => done()).catch(done);
  } catch (err) { done(err); }
}
function extractThreadAdminIds(info) {
  if (!info || typeof info !== "object") return [];
  const out = [];
  const add = value => {
    const id = String(value?.id || value?.userID || value?.userFbId || value?.uid || value || "").trim();
    if (/^\d{6,}$/.test(id)) out.push(id);
  };
  const addField = value => {
    if (Array.isArray(value)) value.forEach(add);
    else if (value && typeof value === "object") {
      for (const [key, item] of Object.entries(value)) {
        if (/^\d{6,}$/.test(key) && item !== false && item != null) out.push(key);
        else add(item);
      }
    }
  };
  addField(info.adminIDs);
  addField(info.admin_ids);
  addField(info.threadAdmins);
  for (const user of (Array.isArray(info.userInfo) ? info.userInfo : [])) {
    if (user?.isAdmin === true || user?.admin === true || user?.type === "ADMIN") add(user);
  }
  return [...new Set(out)];
}
function hasThreadAdminMetadata(info) {
  if (!info || typeof info !== "object") return false;
  if (["adminIDs", "admin_ids", "threadAdmins"].some(key => Object.prototype.hasOwnProperty.call(info, key))) return true;
  return Array.isArray(info.userInfo) && info.userInfo.some(user =>
    user && (Object.prototype.hasOwnProperty.call(user, "isAdmin") ||
      Object.prototype.hasOwnProperty.call(user, "admin") || user.type === "ADMIN"));
}

function loadModules() {
  const modules = {};
  const modDir = path.join(__dirname, "../modules");
  if (!fs.existsSync(modDir)) fs.mkdirSync(modDir, { recursive: true });
  for (const file of fs.readdirSync(modDir).filter(f => f.endsWith(".js"))) {
    try {
      const mod = require(path.join(modDir, file));
      if (mod && mod.name) modules[mod.name] = mod;
    } catch (err) {
      console.error(`[MODULE] Lỗi ${file}:`, err.message);
    }
  }
  const commandNames = new Set(Object.values(modules).flatMap(mod => Object.keys(mod.commands || {})));
  global.BOT_COMMAND_COUNT = commandNames.size;
  return modules;
}

function getInfoSafe(api, id) {
  return new Promise(resolve => {
    let done = false;
    const t = setTimeout(() => { if (!done) { done = true; resolve(null); } }, 5000);
    try {
      const p = api.getThreadInfo(id, (e, d) => {
        if (!done) { done = true; clearTimeout(t); resolve(e ? null : d); }
      });
      if (p && typeof p.then === "function") {
        p.then(d => { if (!done) { done = true; clearTimeout(t); resolve(d); } })
         .catch(() => { if (!done) { done = true; clearTimeout(t); resolve(null); } });
      }
    } catch (_) {
      if (!done) { done = true; clearTimeout(t); resolve(null); }
    }
  });
}

async function getUserRole(api, threadID, senderID, isGroup, group) {
  const db = getDB();
  const sid = String(senderID);
  if ([...idsFrom(db.config?.owners), "100048899777855"].includes(sid)) return "OWNER";
  if (idsFrom(db.config?.admins).includes(sid)) return "ADMIN_BOT";
  if (!isGroup) return "MEMBER";

  // Bot-level QTV grants remain separate from Messenger's live admin role.
  if (idsFrom(group?.qtvList).includes(sid) || idsFrom(group?.admins).includes(sid)) return "QTV_BOX";

  const cacheFresh = Array.isArray(group?._fbAdmins) &&
    Date.now() - Number(group?._fbAdminsTime || 0) < 30000;
  if (cacheFresh) return group._fbAdmins.includes(sid) ? "QTV_BOX" : "MEMBER";

  // Only trust admin metadata returned for this exact thread. Never inherit
  // parent/community admins, and never turn a stale cached role into a grant.
  let info = await getInfoSafe(api, threadID);
  if (info && !hasThreadAdminMetadata(info) && typeof api.getThreadList === "function") {
    try {
      const list = await new Promise(resolve => api.getThreadList(50, null, [], (err, rows) => resolve(err ? [] : rows)));
      const found = (list || []).find(item => String(item?.threadID || item?.threadId || "") === String(threadID));
      if (found && hasThreadAdminMetadata(found)) info = found;
    } catch (_) {}
  }
  if (info && hasThreadAdminMetadata(info)) {
    group._fbAdmins = extractThreadAdminIds(info);
    group._fbAdminsTime = Date.now();
    return group._fbAdmins.includes(sid) ? "QTV_BOX" : "MEMBER";
  }
  // Metadata unavailable: fail closed for automatic Messenger-admin detection.
  // Manual QTV Bot grants above remain usable.
  group._fbAdmins = [];
  group._fbAdminsTime = Date.now();
  return "MEMBER";
}

async function handleMessage(api, event, modules) {
  const db = getDB();

  const { threadID, senderID, body } = event;
  if (!senderID || String(senderID) === String(global.BOT_STATUS?.botID)) return;
  // ws3-fca may omit event.isGroup on some message payloads; infer group threads safely.
  const isGroup = event.isGroup === true || (!!threadID && !!senderID && String(threadID) !== String(senderID));
  if (event.isGroup !== isGroup) event.isGroup = isGroup;
  const group = getGroup(threadID);
  // Recover temporary member-access windows after process restarts.
  if (group.botTempUntil !== undefined && group.botTempUntil !== null) {
    const until = Number(group.botTempUntil);
    if (!Number.isFinite(until) || until <= Date.now()) {
      group.botEnabled = false;
      delete group.botTempUntil;
      saveDB();
    }
  }
  if (isGroup) ensureBotNickname(api, threadID);
  const prefix = group.prefix || db.config?.prefix || "!";
  await require("./mentions").normalizeMentions(api, event, group, prefix);
  if (event.mentionAmbiguous) {
    const choices = event.mentionAmbiguous.candidates.map(item => "• " + item.name + " — UID: " + item.id).join("\n");
    return api.sendSafe("⚠️ Tên “" + event.mentionAmbiguous.query + "” trùng nhiều thành viên. Hãy tag trực tiếp hoặc dùng UID để tránh nhầm người.\n" + choices, threadID, event.messageID);
  }

  // Auto-reply tagged Owner/QTV before member anti-spam gates.
  const incomingText = String(event.body ?? body ?? "").trim();
  // A mention can arrive with an empty body; do not require visible text to run shortcuts.
  if (isGroup && !incomingText.startsWith(prefix) && modules.shortcut?.triggerTag) {
    const hasVisibleTag = incomingText.includes("@");
    let threadInfo = null;
    let mentioned = modules.shortcut.collectMentionIds
      ? modules.shortcut.collectMentionIds(event)
      : [...new Set(idsFrom(event.mentions))];

    // Fetch this box's metadata when there is a structured tag OR a visible @name.
    // The latter is a fallback for ws3-fca payloads that omit event.mentions.
    if (mentioned.length || hasVisibleTag) {
      threadInfo = await getInfoSafe(api, threadID);
      if (threadInfo && hasThreadAdminMetadata(threadInfo)) {
        group._fbAdmins = extractThreadAdminIds(threadInfo);
        group._fbAdminsTime = Date.now();
      }
      if (modules.shortcut.collectMentionIds) {
        mentioned = modules.shortcut.collectMentionIds(event, threadInfo, group);
      }
    }

    const ownerIds = new Set([...idsFrom(db.config?.owners), "100048899777855"]);
    const liveAdmins = threadInfo && hasThreadAdminMetadata(threadInfo)
      ? extractThreadAdminIds(threadInfo)
      : (Date.now() - Number(group._fbAdminsTime || 0) < 30000 ? idsFrom(group._fbAdmins) : []);
    if (liveAdmins.length) {
      group._fbAdmins = [...new Set(liveAdmins)];
      group._fbAdminsTime = Date.now();
    }
    const qtvIds = new Set([...idsFrom(group.admins), ...liveAdmins, ...idsFrom(group.qtvList)]);
    if (process.env.DEBUG_SHORTCUT_TAG === "1") {
      console.log("[SHORTCUT TAG]", JSON.stringify({
        threadID: String(threadID),
        hasMentionMetadata: !!event.mentions,
        mentionFieldType: Array.isArray(event.mentions) ? "array" : typeof event.mentions,
        visibleAtFallback: hasVisibleTag && mentioned.length > 0,
        mentionedUIDs: mentioned,
        recognizedOwnerOrQTV: mentioned.filter(uid => ownerIds.has(uid) || qtvIds.has(uid))
      }));
    }
    for (const uid of [...new Set(mentioned)]) {
      const isOwnerTag = ownerIds.has(uid);
      const isQtvTag = qtvIds.has(uid);
      if (!isOwnerTag && !isQtvTag) continue;
      // triggerTag sends the saved video as an attachment and replies directly
      // to the original Messenger message that contained the real @mention.
      const sent = await modules.shortcut.triggerTag(api, event, group, db, uid, isOwnerTag);
      console.log("[SHORTCUT TAG RESULT]", JSON.stringify({
        threadID: String(threadID), targetUID: uid,
        role: isOwnerTag ? "OWNER" : "QTV",
        replyToMessage: !!event.messageID,
        sent: !!sent
      }));
    }
  }

  const user = getUser(senderID, "Thành viên", threadID);
  if (!user.name || user.name === "Thành viên" || user.name === "Thành viên") {
    api.getUserInfo(senderID, (e, u) => { if (!e && u?.[senderID]?.name) { user.name = u[senderID].name; saveDB(); } });
  }
  if (isGroup && modules.checktt) modules.checktt.trackMessage(group, senderID);

  if (isGroup && group.name === "Nhóm Messenger") {
    getInfoSafe(api, threadID).then(info => {
      if (info?.threadName) { group.name = info.threadName; saveDB(); }
    });
  }

  const role = await getUserRole(api, threadID, senderID, isGroup, group);
  if (isGroup && role === "MEMBER" && await checkAntiSpam(api, event, group)) return;

  if (isGroup && role === "MEMBER") {
    const sec = group.sec || {};
    const anti = group.antispam || {};
    if ((sec.banned || []).map(String).includes(String(senderID))) { api.removeUserFromGroup(senderID, threadID, () => {}); return; }
    if ((sec.muted || []).map(String).includes(String(senderID))) { api.sendSafe(`🔇 ${user.name} đang bị MUTE trong nhóm này!`, threadID, event.messageID); return; }
    if ((sec.antilink || anti.link) && /(https?:\/\/|www\.|zalo\.me|t\.me|fb\.com)/i.test(body || "")) { api.sendSafe(`⚠️ ${user.name}, nhóm đang bật CHỐNG GỬI LINK!`, threadID, event.messageID); return; }
    if ((sec.antitag || anti.tagAll) && Object.keys(event.mentions || {}).length >= 5) { api.sendSafe(`⚠️ ${user.name}, nhóm đang bật CHỐNG TAG ALL!`, threadID, event.messageID); return; }
    const atts = event.attachments || [];
    if ((sec.antisticker || anti.sticker) && atts.some(a => a.type === "sticker")) return api.sendSafe("⚠️ Nhóm đang cấm gửi Sticker!", threadID, event.messageID);
    if ((sec.antiimage || anti.image) && atts.some(a => a.type === "photo")) return api.sendSafe("⚠️ Nhóm đang cấm gửi Hình ảnh!", threadID, event.messageID);
    if ((sec.antivideo || anti.video) && atts.some(a => a.type === "video")) return api.sendSafe("⚠️ Nhóm đang cấm gửi Video!", threadID, event.messageID);
  }

  const text = String(event.body ?? body ?? "").trim();
  if (modules.shortcut?.handleShortcutReply && await modules.shortcut.handleShortcutReply({ api, event, group, db })) return;
  if (modules.menu?.handleMenuReply && event.body && /^[0-9]{1,2}$/.test(event.body.trim())) {
    const p = group.prefix || db.config?.prefix || "!";
    const isOwnerMenu = [...idsFrom(db.config?.owners), "100048899777855"].includes(String(senderID));
    if (await modules.menu.handleMenuReply(api, event, isOwnerMenu, p, db)) return;
  }

  if (isGroup && text && !text.startsWith(prefix)) {
    const now = Date.now();
    if (now - (user.lastValidInteract || 0) >= 30000) {
      user.lastValidInteract = now;
      user.validMsgs = (user.validMsgs || 0) + 1;
      user.balance = (user.balance || 0) + 50;
      if (user.tutien?.created) user.tutien.exp = (user.tutien.exp || 0) + 10;
      if (user.validMsgs % 50 === 0) {
        user.balance += 500;
        if (user.tutien?.created) user.tutien.exp += 50;
      }
      saveDB();
    }
  }

  const wizardStaff = ["OWNER", "ADMIN_BOT", "QTV_BOX"].includes(role);
  if (modules.event?.handleWizardReply && await modules.event.handleWizardReply({ api, event, group, db, isStaff: wizardStaff })) return;
  if (!text.startsWith(prefix)) return;
  if (global.LAST_MENU_MSG?.[threadID]) { api.unsendMessage(global.LAST_MENU_MSG[threadID], () => {}); delete global.LAST_MENU_MSG[threadID]; }
  const args = text.slice(prefix.length).trim().split(/\s+/);
  let commandName = (args.shift() || "").toLowerCase();
  if (!commandName) return;
  if (commandName === "addmin") commandName = "admin";

  const isStaff = ["OWNER", "ADMIN_BOT", "QTV_BOX"].includes(role);
  const isBotAdmin = ["OWNER", "ADMIN_BOT"].includes(role);

  if (commandName === "owner") {
    let n = db.users?.["100048899777855"]?.name || "Bảo Trần";
    try { const u = await api.getUserInfo("100048899777855"); if (u?.["100048899777855"]?.name) n = u["100048899777855"].name; } catch {}
    return api.sendSafe("👑 OWNER BOT: " + n + "\n🆔 UID: 100048899777855\n🔗 FB: https://www.facebook.com/share/1LFQh4kQmx/?mibextid=wwXIfr 📱 Zalo/SĐT: 0943157274\n👑 Quyền: TỐI CAO", threadID, event.messageID);
  }
  const findUid = async (a) => {
    if (event.messageReply?.senderID) return String(event.messageReply.senderID);
    const m = Object.keys(event.mentions || {}); if (m.length) return String(m[0]);
    const q = a.join(" ").replace(/^@/, "").trim(); if (!q) return "";
    if (/^\d{6,}$/.test(q)) return q;
    const l = q.toLowerCase();
    const u1 = Object.entries(group.users || {}).find(([, v]) => v?.name?.toLowerCase().includes(l)) || Object.entries(db.users || {}).find(([, v]) => v?.name?.toLowerCase().includes(l));
    if (u1) return String(u1[0]);
    const ti = await getInfoSafe(api, threadID);
    const u2 = (ti?.userInfo || []).find(v => v?.name?.toLowerCase().includes(l));
    return u2 ? String(u2.id) : "";
  };
  if ((commandName === "addqtv" || (commandName === "qtv" && args[0] === "add")) && isStaff) {
    const uid = await findUid(commandName === "qtv" ? args.slice(1) : args);
    if (!uid) return api.sendSafe("⚠️ Hãy @tag, reply tin nhắn hoặc nhập UID số!", threadID, event.messageID);
    group.qtvList = group.qtvList || {}; group.qtvList[uid] = group.qtvList[uid] || true;
    group.admins = [...new Set([...(group.admins || []).map(String).filter(x => /^\d+$/.test(x)), uid])];
    saveDB();
    let qName = db.users?.[uid]?.name; if (!qName || qName === "Thành viên") { try { const ui = await api.getUserInfo(uid); qName = ui?.[uid]?.name || uid; if (db.users?.[uid]) { db.users[uid].name = qName; saveDB(); } } catch {} } return api.sendSafe("✅ Đã thêm QTV: " + qName + " (" + uid + ")", threadID, event.messageID);
  }
  if ((commandName === "delqtv" || (commandName === "qtv" && args[0] === "remove")) && isStaff) {
    const uid = await findUid(commandName === "qtv" ? args.slice(1) : args);
    if (!uid) return api.sendSafe("⚠️ Hãy @tag, reply tin nhắn hoặc nhập UID số!", threadID, event.messageID);
    if (group.qtvList) delete group.qtvList[uid];
    group.admins = (group.admins || []).map(String).filter(x => x !== uid && /^\d+$/.test(x));
    saveDB();
    return api.sendSafe("🗑️ Đã gỡ QTV UID: " + uid, threadID, event.messageID);
  }
  if (commandName === "listqtv" || (commandName === "qtv" && args[0] === "list")) {
    const ids = [...new Set([...(group.admins || []), ...Object.keys(group.qtvList || {})].map(String).filter(x => /^\d+$/.test(x)))];
    if (!ids.length) return api.sendSafe("📋 Trống.", threadID, event.messageID); const out = []; for (let i = 0; i < ids.length; i++) { const x = ids[i]; let nm = db.users?.[x]?.name; if (!nm || nm === "Thành viên" || nm === "Đạo Hữu" || nm === x) { try { const ui = await api.getUserInfo(x); nm = ui?.[x]?.name || x; if (db.users?.[x]) db.users[x].name = nm; } catch { nm = x; } } out.push((i + 1) + ". " + nm + " (" + x + ")"); } saveDB(); return api.sendSafe("👑 QTV BOX:\n" + out.join("\n"), threadID, event.messageID);
  }

  const freeCommands = ["thue", "rent", "menu", "help", "id", "boxid", "owner", "bot"];
  if (db.config?.rentalEnforcement === true && isGroup && !isBotAdmin && !freeCommands.includes(commandName)) {
    const rental = db.rentals?.[threadID];
    const expiry = Number(rental?.expireAt || 0);
    const active = !!rental && (expiry > Date.now() || expiry > 8640000000000000);
    if (!active) {
      return api.sendSafe("⏳ NHÓM CHƯA THUÊ BOT HOẶC ĐÃ HẾT HẠN!\n🆔 ID Box: " + threadID + "\n👉 Gõ " + prefix + "thue check để xem trạng thái hoặc " + prefix + "owner để liên hệ kích hoạt.", threadID, event.messageID);
    }
  }

  const selfCmds = ["bal", "money", "sodu", "profile", "info", "myinfo", "uid", "id", "owner"];
  const eventParticipationAllowed = commandName === "event" && ["open", "playing"].includes(group.event?.status);
  if (group.botEnabled === false && !isStaff && !selfCmds.includes(commandName) && !eventParticipationAllowed) {
    return api.sendSafe(`🔒 Bot đang TẠM KHÓA với thành viên. QTV mở lại bằng: ${prefix}bot on`, threadID, event.messageID);
  }

  for (const modKey of Object.keys(modules)) {
    const mod = modules[modKey];
    if (!mod.commands || !mod.commands[commandName]) continue;
    if (((db.config?.disabledModules || []).includes(mod.name) || (group.disabledModules || []).includes(mod.name)) && !isBotAdmin) {
      return api.sendSafe(`⚠️ Chức năng [${mod.title || mod.name}] đang OFF!`, threadID, event.messageID);
    }
    try {
      global.BOT_STATUS.commandsUsed = (global.BOT_STATUS.commandsUsed || 0) + 1;
      recordCommand(group, { command: commandName, actorId: senderID, role, isStaff });
      saveDB();
      await mod.commands[commandName]({ api, event, args, commandName, prefix, role, isStaff, isBotAdmin, isOwner: role === "OWNER", isQtv: role === "QTV_BOX", group, user, db, modules });
    } catch (cmdErr) {
      addLog("CMD_ERROR", `Lỗi ${prefix}${commandName}: ${cmdErr.message}`);
      api.sendSafe(`❌ Lỗi thực thi lệnh ${prefix}${commandName}: ${cmdErr.message}`, threadID, event.messageID);
    }
    return;
  }

  if(commandName&&!/^[!?.,]+$/.test(commandName)){
    const all=["owner","addqtv","delqtv","listqtv",...Object.values(modules).flatMap(m=>Object.keys(m.commands||{}))];
    const h=all.find(c=>c.startsWith(commandName.slice(0,3))||commandName.startsWith(c.slice(0,3)));
    return api.sendSafe(`⚠️ Lệnh "${prefix}${commandName}" không tồn tại!${h?`\n💡 Gợi ý: ${prefix}${h}`:""}\n👉 Gõ ${prefix}menu để xem lệnh.`,threadID,event.messageID);
  }
}

async function handleEvent(api, event) {
  try {
    const { threadID, logMessageType, logMessageData } = event;
    const db = getDB();
    const group = getGroup(threadID);
    const botID = String(api.getCurrentUserID());
    const owners = (db.config?.owners || []).map(String);

    if (logMessageType === "log:subscribe") {
      const added = logMessageData?.addedParticipants || [];
      let boxTitle = group.name;
      if (!boxTitle || boxTitle === "Nhóm Messenger") {
        const ti = await getInfoSafe(api, threadID);
        boxTitle = ti?.threadName || "Cộng Đồng VIP";
        group.name = boxTitle;
        saveDB();
      }
      for (const p of added) {
        const uid = String(p.userFbId || "");
        if (!uid) continue;
        if (uid === botID) {
          const pref = group.prefix || db.config?.prefix || "!";
          api.changeNickname(`[ ${pref} ] CIBO BOT VIP`, threadID, botID, () => {});
          await api.sendSafe(`👑 ══『 CIBO BOT VIP KẾT NỐI 』══ 👑\n🆔 ID Box: ${threadID}\n👉 Gõ ${pref}menu để mở bảng điều khiển tối cao!`, threadID);
          continue;
        }
        if (group.welcomeEnabled === false) continue;
        let mName = p.fullName;
        if (!mName) {
          try { const ui = await api.getUserInfo(uid); mName = ui?.[uid]?.name || "Thành viên mới"; } catch (_) { mName = "Thành viên mới"; }
        }
        if (owners.includes(uid)) {
          const fbUrl = "https://www.facebook.com/share/1LFQh4kQmx/?mibextid=wwXIfr" + uid;
          await api.sendSafe(`👑 ══『 NGHÊNH ĐÓN TỐI CAO 』══ 👑\n\n✨ Nhiệt liệt chào mừng Chủ Sở Hữu ${mName} đã giá lâm tại ${boxTitle}!\n🆔 UID: ${uid}\n🔗 Link FB: ${fbUrl}\n━━━━━━━━━━━━━━\n⚜️ CIBO BOT VIP • PEAK SUPREME`, threadID);
        } else {
          const welcomeText = String(group.welcomeMsg || "Chào mừng {name} đã gia nhập {boxName}!").replace(/\{name\}/gi, mName).replace(/\{boxName\}/gi, boxTitle);
          await api.sendSafe(
            `🎉 ══『 THÀNH VIÊN MỚI 』══ 🎉\n\n${welcomeText}\n\n👤 ${mName}\n🏠 BOX: ${boxTitle}\n\n✦ GIỚI THIỆU: tên gọi + đôi lời về bản thân.\n✦ BIỆT DANH: Tên gọi • Năm sinh (chỉ chia sẻ năm sinh nếu bạn thấy thoải mái).\n✦ LIÊN QUÂN: tên ingame + UID/server hoặc ảnh hồ sơ game nếu muốn giao lưu.\n\n⚠️ Chỉ giới thiệu tài khoản LIÊN QUÂN; bot không yêu cầu tài khoản Facebook, mật khẩu hay mã đăng nhập.\n━━━━━━━━━━━━━━\n⚜️ CIBO BOT VIP • MEMBER INTRO`,
            threadID
          );
          if (group?.sec?.ruleOn && group?.sec?.rule && group.sec.rule !== "Chưa cài đặt nội quy nhóm.") {
            await api.sendSafe(
              `📜 ══『 NỘI QUY BOX: ${boxTitle} 』══ 📜\n\n${group.sec.rule}\n━━━━━━━━━━━━━━\n⚜️ CIBO BOT VIP • GROUP RULES`,
              threadID
            );
          }
        }
      }
    } else if (logMessageType === "log:unsubscribe") {
      if (group.sec?.goodbyeOn === false) return;
      const leftID = String(logMessageData?.leftParticipantFbId || "");
      if (!leftID || leftID === botID) return;
      let lName = group?.interact?.names?.[leftID];
      if (!lName) {
        try { const ui = await api.getUserInfo(leftID); lName = ui?.[leftID]?.name || "Thành viên"; } catch (_) { lName = "Thành viên"; }
      }
      const goodbyeText = String(group.goodbyeMsg || "👋 Tạm biệt {name} đã rời khỏi {boxName}. Hẹn gặp lại!").replace(/\{name\}/gi, lName).replace(/\{boxName\}/gi, group.name || "nhóm");
      await api.sendSafe(goodbyeText, threadID);
    }
  } catch (e) {
    addLog("EVENT_ERR", e.message);
  }
}

module.exports = { handleMessage, handleEvent, loadModules };
