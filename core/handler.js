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
    const { threadID, senderID, body, isGroup } = event;
    if (!senderID || senderID === global.BOT_STATUS.botID) return;
    const db = getDB();
    const group = getGroup(threadID);
    const user = getUser(senderID);
    if (isGroup && modules.checktt) modules.checktt.trackMessage(group, senderID);

    if (isGroup && group.name === "Nhóm Messenger") {
        api.getThreadInfo(threadID, (err, info) => {
            if (!err && info && info.threadName) { group.name = info.threadName; saveDB(); }
        });
    }

    const role = await getUserRole(api, threadID, senderID, isGroup);
    if (isGroup && role === "MEMBER" && await checkAntiSpam(api, event, group)) return;

    const prefix = group.prefix || db.config.prefix || "!";
    const text = (body || "").trim();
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
    const { threadID, logMessageType, logMessageData } = event;
    const db = getDB();
    const group = getGroup(threadID);
    if (!group.welcomeEnabled || db.config.disabledModules.includes("group") || group.disabledModules.includes("group")) return;

    if (logMessageType === "log:subscribe") {
        for (const p of (logMessageData.addedParticipants || [])) {
            if (p.userFbId === global.BOT_STATUS.botID) {
                api.sendSafe(`✨ CIBO BOT ĐÃ VÀO NHÓM!\n🆔 ID Box: ${threadID}\n👉 Gõ !menu để xem bảng lệnh VIP.`, threadID);
                continue;
            }
            api.sendSafe(group.welcomeMsg.replace(/{name}/g, p.fullName || "Thành viên mới").replace(/{boxName}/g, group.name || "nhóm"), threadID);
        }
    } else if (logMessageType === "log:unsubscribe") {
        const leftID = logMessageData.leftParticipantFbId;
        if (leftID === global.BOT_STATUS.botID) return;
        const u = getUser(leftID);
        api.sendSafe(group.goodbyeMsg.replace(/{name}/g, u.name || "Thành viên").replace(/{boxName}/g, group.name || "nhóm"), threadID);
    }
}

module.exports = { loadModules, handleMessage, handleEvent, getUserRole };
