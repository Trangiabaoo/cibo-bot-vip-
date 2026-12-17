const fs = require("fs");
const path = require("path");
const { getDB, getGroup, getUser, addLog, saveDB } = require("./database");
const { checkAntiSpam } = require("./antispam");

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
  if ((db.config?.owners || []).map(String).includes(sid)) return "OWNER";
  if ((db.config?.admins || []).map(String).includes(sid)) return "ADMIN_BOT";
  if (!isGroup) return "MEMBER";
  if (group?.qtvList?.[sid] || (group?.admins || []).map(String).includes(sid)) return "QTV_BOX";
  if (group?._fbAdmins && Date.now() - (group._fbAdminsTime || 0) < 600000) {
    if (group._fbAdmins.includes(sid)) return "QTV_BOX";
  }
  const ti = await getInfoSafe(api, threadID);
  if (ti) {
    let admins = Array.isArray(ti.adminIDs) ? ti.adminIDs : (ti.adminIDs && typeof ti.adminIDs === "object" ? Object.keys(ti.adminIDs) : []);
    if (!admins.length && ti.parentThreadID) {
      const pti = await getInfoSafe(api, ti.parentThreadID);
      if (Array.isArray(pti?.adminIDs)) admins = pti.adminIDs;
    }
    const extra = (ti.userInfo || []).filter(u => u?.isAdmin).map(u => String(u.id));
    const allIds = [...new Set([...admins.map(a => String(a?.id || a)), ...extra])].filter(Boolean);
    if (group) {
      group._fbAdmins = allIds;
      group._fbAdminsTime = Date.now();
      if (allIds.includes(sid)) {
        if (!Array.isArray(group.admins)) group.admins = [];
        if (!group.admins.map(String).includes(sid)) { group.admins.push(sid); saveDB(); }
        return "QTV_BOX";
      }
    } else if (allIds.includes(sid)) return "QTV_BOX";
  }
  return "MEMBER";
}

async function handleMessage(api, event, modules) {
  const db = getDB();
  if (modules.menu?.handleMenuReply && event.body && /^[0-9]{1,2}$/.test(event.body.trim())) {
    const p = db.groups?.[event.threadID]?.prefix || db.config?.prefix || "!";
    if (await modules.menu.handleMenuReply(api, event, (db.config?.owners || []).map(String).includes(String(event.senderID)), p)) return;
  }

  const { threadID, senderID, body, isGroup } = event;
  if (!senderID || String(senderID) === String(global.BOT_STATUS?.botID)) return;
  const group = getGroup(threadID);
  const prefix = group.prefix || db.config?.prefix || "!";
  await require("./mentions").normalizeMentions(api, event, group, prefix);

  const user = getUser(senderID);
  if (isGroup && modules.checktt) modules.checktt.trackMessage(group, senderID);

  if (isGroup && group.name === "Nhóm Messenger") {
    getInfoSafe(api, threadID).then(info => {
      if (info?.threadName) { group.name = info.threadName; saveDB(); }
    });
  }

  const role = await getUserRole(api, threadID, senderID, isGroup, group);
  if (isGroup && role === "MEMBER" && await checkAntiSpam(api, event, group)) return;

  if (isGroup && role === "MEMBER" && group.sec) {
    const s = group.sec;
    if ((s.banned || []).map(String).includes(String(senderID))) { api.removeUserFromGroup(senderID, threadID, () => {}); return; }
    if ((s.muted || []).map(String).includes(String(senderID))) { api.sendSafe(`🔇 ${user.name} đang bị MUTE trong nhóm này!`, threadID, event.messageID); return; }
    if (s.antilink && /(https?:\/\/|www\.|zalo\.me|t\.me|fb\.com)/i.test(body || "")) { api.sendSafe(`⚠️ ${user.name}, nhóm đang bật CHỐNG GỬI LINK!`, threadID, event.messageID); return; }
    if (s.antitag && Object.keys(event.mentions || {}).length >= 5) { api.sendSafe(`⚠️ ${user.name}, nhóm đang bật CHỐNG TAG ALL!`, threadID, event.messageID); return; }
    const atts = event.attachments || [];
    if (s.antisticker && atts.some(a => a.type === "sticker")) return api.sendSafe("⚠️ Nhóm đang cấm gửi Sticker!", threadID, event.messageID);
    if (s.antiimage && atts.some(a => a.type === "photo")) return api.sendSafe("⚠️ Nhóm đang cấm gửi Hình ảnh!", threadID, event.messageID);
    if (s.antivideo && atts.some(a => a.type === "video")) return api.sendSafe("⚠️ Nhóm đang cấm gửi Video!", threadID, event.messageID);
  }

  const text = (body || "").trim();
  if (modules.shortcut?.handleShortcutReply && await modules.shortcut.handleShortcutReply({ api, event, group, db })) return;
  if (modules.menu?.handleMenuReply && await modules.menu.handleMenuReply(api, event, (db.config?.owners || []).map(String).includes(String(senderID)), prefix)) return;

  if (isGroup && !text.startsWith(prefix) && Object.keys(event.mentions || {}).length > 0) {
    if (modules.shortcut?.handleTag) await modules.shortcut.handleTag({ api, event, group, db, noAutoUnsend: true });
    else if (modules.shortcut?.handleMention) await modules.shortcut.handleMention({ api, event, group, db, noAutoUnsend: true });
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
        api.sendSafe(`🎉 Chúc mừng ${user.name} đạt mốc ${user.validMsgs} tương tác hợp lệ! Thưởng +500 Xu & +50 EXP!`, threadID);
      }
      saveDB();
    }
  }

  if (!text.startsWith(prefix)) return;
  const args = text.slice(prefix.length).trim().split(/\s+/);
  const commandName = (args.shift() || "").toLowerCase();
  if (!commandName) return;

  const isStaff = ["OWNER", "ADMIN_BOT", "QTV_BOX"].includes(role);
  const isBotAdmin = ["OWNER", "ADMIN_BOT"].includes(role);

  if (commandName === "addqtv" && isStaff) {
    const uid = Object.keys(event.mentions || {})[0] || args[0];
    if (!uid) return api.sendSafe("⚠️ Hãy @tag người cần thêm làm QTV box!", threadID, event.messageID);
    if (!group.qtvList) group.qtvList = {};
    group.qtvList[String(uid)] = true;
    saveDB();
    return api.sendSafe(`✅ Đã thêm UID ${uid} vào danh sách QTV box!`, threadID, event.messageID);
  }

  const freeCommands = ["thue", "rent", "menu", "help", "id", "boxid", "bot", "owner", "addqtv"];
  if (isGroup && !isBotAdmin && !freeCommands.includes(commandName)) {
    const rental = db.rentals?.[threadID];
    if (!rental || rental.expireAt < Date.now()) {
      return api.sendSafe(`⏳ NHÓM CHƯA THUÊ BOT HOẶC ĐÃ HẾT HẠN!\n🆔 ID Box: ${threadID}\n👉 Gõ ${prefix}owner để liên hệ kích hoạt.`, threadID, event.messageID);
    }
  }

  if (group.botEnabled === false && !isStaff) {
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
      await mod.commands[commandName]({ api, event, args, commandName, prefix, role, isStaff, isBotAdmin, isOwner: role === "OWNER", group, user, db, modules });
    } catch (cmdErr) {
      addLog("CMD_ERROR", `Lỗi ${prefix}${commandName}: ${cmdErr.message}`);
      api.sendSafe(`❌ Lỗi thực thi lệnh ${prefix}${commandName}: ${cmdErr.message}`, threadID, event.messageID);
    }
    return;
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
          const fbUrl = "https://facebook.com" + uid;
          await api.sendSafe(`👑 ══『 NGHÊNH ĐÓN TỐI CAO 』══ 👑\n\n✨ Nhiệt liệt chào mừng Chủ Sở Hữu ${mName} đã giá lâm tại ${boxTitle}!\n🆔 UID: ${uid}\n🔗 Link FB: ${fbUrl}\n━━━━━━━━━━━━━━\n⚜️ CIBO BOT VIP • PEAK SUPREME`, threadID);
        } else {
          const ruleTxt = (group?.sec?.ruleOn && group?.sec?.rule && group.sec.rule !== "Chưa cài đặt nội quy nhóm.") ? `\n━━━━━━━━━━━━━━\n📜 NỘI QUY NHÓM:\n${group.sec.rule}` : "";
          await api.sendSafe(`🎉 ══『 CHÀO MỪNG THÀNH VIÊN 』══ 🎉\n\n🌸 Trân trọng chào đón ${mName} đã gia nhập gia đình ${boxTitle}!\n💖 Chúc bạn có những phút giây giao lưu vui vẻ tại nhóm.${ruleTxt}\n━━━━━━━━━━━━━━\n⚜️ CIBO BOT VIP • SUPREME`, threadID);
        }
      }
    } else if (logMessageType === "log:unsubscribe") {
      if (group.welcomeEnabled === false) return;
      const leftID = String(logMessageData?.leftParticipantFbId || "");
      if (!leftID || leftID === botID) return;
      let lName = group?.interact?.names?.[leftID];
      if (!lName) {
        try { const ui = await api.getUserInfo(leftID); lName = ui?.[leftID]?.name || "Thành viên"; } catch (_) { lName = "Thành viên"; }
      }
      await api.sendSafe(`👋 Tạm biệt ${lName} đã rời khỏi ${group.name || "nhóm"}. Hẹn gặp lại!`, threadID);
    }
  } catch (e) {
    addLog("EVENT_ERR", e.message);
  }
}

module.exports = { handleMessage, handleEvent, loadModules };
