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

async function getUserRole(api, threadID, senderID, isGroup) {
    const db = getDB();
    if (db.config.owners.includes(senderID)) return "OWNER";
    if (db.config.admins.includes(senderID)) return "ADMIN_BOT";
    if (!isGroup) return "MEMBER";
    try {
        const info = await new Promise(res => api.getThreadInfo(threadID, (e, d) => res(e ? null : d)));
        if (info && Array.isArray(info.adminIDs) && info.adminIDs.some(a => (a.id || a) === senderID)) return "QTV_BOX";
    } catch (_) {}
    return "MEMBER";
}

async function handleMessage(api, event, modules) {
    if (modules.menu?.handleMenuReply && event.body && /^[0-9]{1,2}$/.test(event.body.trim())) { const p = db.groups[event.threadID]?.prefix || db.config.prefix || "!"; if (await modules.menu.handleMenuReply(api, event, db.config.owners.includes(event.senderID), p)) return; }

  
    const { threadID, senderID, body, isGroup } = event;
    if (!senderID || senderID === global.BOT_STATUS.botID) return;
    const db = getDB();
    const group = getGroup(threadID); await require("./mentions").normalizeMentions(api, event, group, group.prefix || db.config.prefix || "!");

  
    const user = getUser(senderID);
    if (isGroup && modules.checktt) modules.checktt.trackMessage(group, senderID);

    if (isGroup && group.name === "Nhóm Messenger") {
        api.getThreadInfo(threadID, (err, info) => {
            if (!err && info && info.threadName) { group.name = info.threadName; saveDB(); }
        });
    }

    let role = await getUserRole(api, threadID, senderID, isGroup);
    if (isGroup && role === "MEMBER" && await checkAntiSpam(api, event, group)) return;

    
  if (event.isGroup && !db.config.owners.includes(senderID) && !db.config.admins.includes(senderID) && !group.qtvList?.[senderID] && group.sec) {
    const s = group.sec;
    if (s.banned?.includes(senderID)) { api.removeUserFromGroup(senderID, threadID, () => {}); return; }
    if (s.muted?.includes(senderID)) { api.sendSafe(`🔇 ${user.name} đang bị MUTE trong nhóm này!`, threadID, event.messageID); return; }
    if (s.antilink && /(https?:\/\/|www\.|zalo\.me|t\.me|fb\.com)/i.test(text)) { api.sendSafe(`⚠️ ${user.name}, nhóm đang bật CHỐNG GỬI LINK!`, threadID, event.messageID); return; }
    if (s.antitag && Object.keys(event.mentions || {}).length >= 5) { api.sendSafe(`⚠️ ${user.name}, nhóm đang bật CHỐNG TAG ALL!`, threadID, event.messageID); return; }
    const atts = event.attachments || [];
    if (s.antisticker && atts.some(a => a.type === "sticker")) return api.sendSafe("⚠️ Nhóm đang cấm gửi Sticker!", threadID, event.messageID);
    if (s.antiimage && atts.some(a => a.type === "photo")) return api.sendSafe("⚠️ Nhóm đang cấm gửi Hình ảnh!", threadID, event.messageID);
    if (s.antivideo && atts.some(a => a.type === "video")) return api.sendSafe("⚠️ Nhóm đang cấm gửi Video!", threadID, event.messageID);
  }

  const prefix = group.prefix || db.config.prefix || "!";
    const text = (body || "").trim();
    if (modules.shortcut?.handleShortcutReply && await modules.shortcut.handleShortcutReply({ api, event, group, db })) return;
    if (modules.menu?.handleMenuReply && await modules.menu.handleMenuReply(api, event, db.config.owners.includes(senderID), prefix)) return;
  
  if (event.isGroup && text && !text.startsWith(prefix)) {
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

  
  if (isGroup && !text.startsWith(prefix) && text.includes("@")) {
      let allTags = Object.keys(event.mentions || {});
      if (!allTags.length) {
        try {
          const ti = await api.getThreadInfo(threadID);
          const low = text.toLowerCase();
          const checkList = [...new Set([...(db.config?.owners || []).map(String), ...Object.keys(group.qtvList || {}).map(String)])];
          for (const u of checkList) {
            const info = (ti?.userInfo || []).find(x => String(x.id) === u);
            if ([info?.name, ti?.nicknames?.[u], group?.interact?.names?.[u]].some(n => n && low.includes("@" + n.toLowerCase()))) allTags.push(u);
          }
        } catch (_) {} }
      const oHit = allTags.find(id => (db.config.owners || []).includes(String(id)));
      const qHit = allTags.find(id => group.qtvList?.[String(id)]);
      if (oHit && modules.shortcut?.triggerTag) await modules.shortcut.triggerTag(api, event, group, db, String(oHit), true);
      else if (qHit && modules.shortcut?.triggerTag) await modules.shortcut.triggerTag(api, event, group, db, String(qHit), false);
    }

  if (!text.startsWith(prefix)) {
        if (group.botEnabled && !db.config.disabledModules.includes("ai") && !group.disabledModules.includes("ai")) {
            const matched = db.config.autoReplies.find(r => text.toLowerCase().includes(r.keyword.toLowerCase()));
            if (matched) return api.sendSafe(matched.reply, threadID, event.messageID);
        }
        return;
    }

    const args = text.slice(prefix.length).trim().split(/\s+/);
    const commandName = (args.shift() || "").toLowerCase();
    if (!commandName) return;

    let isFbAdmin = false;
    if (isGroup) {
      if (!(group._fbAdmins && group._fbAdmins.length) || Date.now() - (group._fbAdminsTime || 0) > 30000) {
        try {
          const ti = await api.getThreadInfo(threadID);
          const raw = Array.isArray(ti?.adminIDs) ? ti.adminIDs : (ti?.adminIDs && typeof ti.adminIDs === "object" ? Object.keys(ti.adminIDs) : []);
          const extra = (ti?.userInfo || []).filter(u => u?.isAdmin).map(u => String(u.id));
          group._fbAdmins = [...new Set([...raw.map(a => String(a?.id || a)), ...extra])].filter(Boolean);
          group._fbAdminsTime = Date.now();
        } catch (_) {}
      }
      isFbAdmin = (group._fbAdmins || []).includes(String(senderID));
      if (isFbAdmin) {
        if (role === "MEMBER") role = "QTV_BOX";
        if (!group.admins) group.admins = [];
        if (!group.admins.includes(String(senderID))) group.admins.push(String(senderID));
      }
    }
    const isStaff = ["OWNER", "ADMIN_BOT", "QTV_BOX"].includes(role) || isFbAdmin;
    const isBotAdmin = ["OWNER", "ADMIN_BOT"].includes(role);
    const freeCommands = ["thue", "rent", "menu", "help", "id", "boxid", "bot", "owner"];

    if (isGroup && !isBotAdmin && !freeCommands.includes(commandName)) {
        const rental = db.rentals[threadID];
        if (!rental || rental.expireAt < Date.now()) {
            return api.sendSafe(`⛔ NHÓM CHƯA THUÊ BOT HOẶC ĐÃ HẾT HẠN!\n🆔 ID Box: ${threadID}\n👉 Gõ ${prefix}owner để liên hệ kích hoạt.`, threadID, event.messageID);
        }
    }

    if (!group.botEnabled && !isStaff && commandName !== "bot") {
        return api.sendSafe(`🔒 Bot đang TẠM KHÓA với thành viên. QTV mở lại bằng: ${prefix}bot on`, threadID, event.messageID);
    }

    for (const modKey of Object.keys(modules)) {
        const mod = modules[modKey];
        if (!mod.commands || !mod.commands[commandName]) continue;
        if ((db.config.disabledModules.includes(mod.name) || group.disabledModules.includes(mod.name)) && !isBotAdmin) {
            return api.sendSafe(`⚠️ Chức năng [${mod.title}] đang OFF!`, threadID, event.messageID);
        }
        try {
            global.BOT_STATUS.commandsUsed += 1;
            await mod.commands[commandName]({ api, event, args, commandName, prefix, role, isStaff, isBotAdmin, isOwner: role === "OWNER", group, user, db, modules });
        } catch (cmdErr) {
            addLog("CMD_ERROR", `Lỗi ${prefix}${commandName}: ${cmdErr.message}`);
            api.sendSafe(`❌ Lỗi thực thi lệnh ${prefix}${commandName}.`, threadID, event.messageID);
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
    const owners = db.config?.owners || [];

    if (logMessageType === "log:subscribe") {
      const added = logMessageData?.addedParticipants || [];
      let boxTitle = group.name;
      if (!boxTitle) {
        try { const ti = await api.getThreadInfo(threadID); boxTitle = ti?.threadName || "Cộng Đồng VIP"; group.name = boxTitle; } catch (_) { boxTitle = "Cộng Đồng VIP"; }
      }
      for (const p of added) {
        const uid = String(p.userFbId || "");
        if (!uid) continue;
        if (uid === botID) {
          const pref = group.prefix || db.config.prefix || "!";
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
          const fbUrl = "https://www.facebook." + "com/" + uid;
          await api.sendSafe(`👑 ══『 NGHÊNH ĐÓN TỐI CAO 』══ 👑\n\n✨ Nhiệt liệt chào mừng Chủ Sở Hữu ${mName} đã giá lâm tại ${boxTitle}!\n🆔 UID: ${uid}\n🔗 Link FB: ${fbUrl}\n────────────────────\n⚜️ CIBO BOT VIP • PEAK SUPREME`, threadID);
        } else {
          const ruleTxt = (group?.sec?.ruleOn && group?.sec?.rule && group.sec.rule !== "Chưa cài đặt nội quy nhóm.") ? `\n────────────────────\n📜 NỘI QUY NHÓM:\n${group.sec.rule}` : "";
          await api.sendSafe(`🎊 ══『 CHÀO MỪNG THÀNH VIÊN 』══ 🎊\n\n🌸 Trân trọng chào đón ${mName} đã gia nhập gia đình ${boxTitle}!\n📌 Chúc bạn có những phút giây giao lưu vui vẻ tại nhóm.${ruleTxt}\n────────────────────\n⚜️ CIBO BOT VIP • SUPREME`, threadID);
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
