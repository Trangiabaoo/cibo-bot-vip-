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
    const group = getGroup(threadID); await require("./mentions").normalizeMentions(api, event, group);

  
    const user = getUser(senderID);
    if (isGroup && modules.checktt) modules.checktt.trackMessage(group, senderID);

    if (isGroup && group.name === "Nhóm Messenger") {
        api.getThreadInfo(threadID, (err, info) => {
            if (!err && info && info.threadName) { group.name = info.threadName; saveDB(); }
        });
    }

    const role = await getUserRole(api, threadID, senderID, isGroup);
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

  
  if (event.isGroup && event.mentions && Object.keys(event.mentions).length && !text.startsWith(prefix)) {
    const taggedIds = Object.keys(event.mentions);
    const ownerHit = taggedIds.find(id => db.config.owners.includes(id));
    if (ownerHit && (db.ownerShortcut?.videoUrl || db.ownerShortcut?.message) && modules.shortcut?.commands?.owner) {
      modules.shortcut.commands.owner({ api, event, args: [], isOwner: false, isTagTrigger: true, db });
    } else if (group.qtvList) {
      const qtvHit = taggedIds.find(id => group.qtvList[id]);
      if (qtvHit && modules.shortcut?.commands?.qtv) modules.shortcut.commands.qtv({ api, event, args: [], prefix, isStaff: false, group });
    }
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

    const isStaff = ["OWNER", "ADMIN_BOT", "QTV_BOX"].includes(role);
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

  if (event.logMessageType === "log:subscribe") {
    const botID = api.getCurrentUserID();
    const added = (event.logMessageData?.addedParticipants || []).some(p => p.userFbId === botID);
    if (added) {
      const p = db.groups[event.threadID]?.prefix || db.config.prefix || "!";
      api.changeNickname(`[ ${p} ] CIBO BOT VIP`, event.threadID, botID, () => {});
      api.sendSafe(`🖤❤️💛 CIBO BOT VIP ĐÃ KẾT NỐI! 🖤❤️💛\n⚜️ Gõ ${p}menu để mở bảng điều khiển tối cao!`, event.threadID);
    }
    if (!added) {
      const g = db.groups[event.threadID];
      if (g?.sec?.ruleOn && g.sec.rule && g.sec.rule !== "Chưa cài đặt nội quy nhóm.") {
        api.sendSafe(`📜 NỘI QUY NHÓM DÀNH CHO THÀNH VIÊN MỚI:\n━━━━━━━━━━━━━━━━━━\n${g.sec.rule}`, event.threadID);
      }
    }
  }

    const { threadID, logMessageType, logMessageData } = event;
    const db = getDB();
    const group = getGroup(threadID); await require("./mentions").normalizeMentions(api, event, group);
    if (!group.welcomeEnabled || db.config.disabledModules.includes("group") || group.disabledModules.includes("group")) return;

    if (logMessageType === "log:subscribe") {
        for (const p of (logMessageData.addedParticipants || [])) {
            if (p.userFbId === global.BOT_STATUS.botID) {
                api.sendSafe(`✨ CIBO BOT ĐÃ VÀO NHÓM!\n🆔 ID Box: ${threadID}\n👉 Gõ !menu để xem bảng lệnh VIP.`, threadID);
                continue;
            }
            const owners = db.config.owners || [];
      const memberName = p.fullName || "Thành viên mới";
      const boxTitle = group.name || "Cộng Đồng VIP";
      if (owners.includes(String(p.userFbId))) {
        const fbUrl = "https://www.facebook." + "com/" + p.userFbId;
        api.sendSafe(`👑 ══『 NGHÊNH ĐÓN TỐI CAO 』══ 👑\n\n✨ Nhiệt liệt chào mừng Chủ Sở Hữu ${memberName} đã giá lâm tại ${boxTitle}!\n🆔 UID: ${p.userFbId}\n🔗 Link FB: ${fbUrl}\n────────────────────\n⚜️ CIBO BOT VIP • PEAK SUPREME`, threadID);
      } else {
        api.sendSafe(`🎊 ══『 CHÀO MỪNG THÀNH VIÊN 』══ 🎊\n\n🌸 Trân trọng chào đón ${memberName} đã gia nhập gia đình ${boxTitle}!\n📌 Chúc bạn có những phút giây giao lưu vui vẻ. Gõ !rule để xem nội quy nhóm nhé!\n────────────────────\n⚜️ CIBO BOT VIP • SUPREME`, threadID);
      }
        }
    } else if (logMessageType === "log:unsubscribe") {
        const leftID = logMessageData.leftParticipantFbId;
        if (leftID === global.BOT_STATUS.botID) return;
        const u = getUser(leftID);
        api.sendSafe(group.goodbyeMsg.replace(/{name}/g, u.name || "Thành viên").replace(/{boxName}/g, group.name || "nhóm"), threadID);
    }
}

module.exports = { loadModules, handleMessage, handleEvent, getUserRole };
