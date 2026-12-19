try {
  const fsM = require("fs");
  const pM = "./node_modules/ws3-fca/src/listenMqtt.js";
  if (fsM.existsSync(pM)) {
    let s = fsM.readFileSync(pM, "utf8");
    s = s.replace(/globalOptions.proxy/g, "false");
    fsM.writeFileSync(pM, s);
  }
} catch (e) {}
try { console.log("=== MQTT CODE ===\n" + require("fs").readFileSync("./node_modules/ws3-fca/src/listenMqtt.js", "utf8").split("\n").slice(80, 115).join("\n")); } catch(e) {}

try {
  const fsP = require("fs");
  const p = "./node_modules/ws3-fca/src/listenMqtt.js";
  if (fsP.existsSync(p)) {
    let m = fsP.readFileSync(p, "utf8");
    m = m.replace(/new HttpProxyAgent/g, "new (require('https-proxy-agent').HttpsProxyAgent)");
    m = m.replace(/agent:s*globalOptions.agent/g, "agent: new (require('https-proxy-agent').HttpsProxyAgent)(process.env.PROXY_URL)");
    fsP.writeFileSync(p, m);
  }
} catch (e) {}
const login = require("ws3-fca");
const loginGuard = require("./core/loginGuard");
const { HttpsProxyAgent } = require("https-proxy-agent");
const { initDatabase, getDB, getGroup, addLog } = require("./core/database");
const { handleMessage, handleEvent, loadModules } = require("./core/handler");
const { startDashboard } = require("./dashboard/server");

process.on("unhandledRejection", r => console.error("[ANTI-CRASH]", r));
process.on("uncaughtException", e => console.error("[ANTI-CRASH]", e));

global.BOT_STATUS = { online: false, botID: null, startTime: Date.now(), commandsUsed: 0, api: null };

async function startBot() {
    await initDatabase();
    const modules = loadModules();
    startDashboard(modules);

    if (!process.env.APPSTATE) return console.error("[LOGIN] Thiếu APPSTATE!");
    let appState;
    try { appState = JSON.parse(process.env.APPSTATE); } catch (e) { return console.error("[LOGIN] Lỗi JSON:", e.message); }

    const opts = {
        forceLogin: false, listenEvents: true, autoMarkDelivery: true, autoMarkRead: false, selfListen: false, online: true,
        userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
    };
    if (process.env.PROXY_URL) {
  opts.proxy = process.env.PROXY_URL.trim();
}
    login({ appState }, opts, (err, api) => {
        if (err) {
            if (!loginGuard.handle(err, "login", null)) console.error("[LOGIN] Đăng nhập thất bại; kiểm tra log đã được Facebook trả về (không in dữ liệu phiên).");
            return;
        }
        const botID = api.getCurrentUserID();
        global.BOT_STATUS.online = true; global.BOT_STATUS.botID = botID; global.BOT_STATUS.api = api;
        console.log(`[CIBO BOT] Đăng nhập thành công! UID: ${botID}`);
        addLog("SYSTEM", `Bot online (UID: ${botID})`);

        api.setOptions({ listenEvents: true, selfListen: false, updatePresence: true });
        api.sendSafe = (msg, threadID, replyID = null, noUnsend = false) => new Promise(resolve => {
            const group = getGroup(threadID);
            setTimeout(() => { try { api.sendTypingIndicator(threadID, () => {}); } catch (_) {} api.sendMessage(msg, threadID, (e, info) => {
                if (e) return resolve(null);
                if (!noUnsend && group.autoUnsend && info?.messageID) {
                    setTimeout(() => api.unsendMessage(info.messageID, () => {}), (group.unsendDelay || 60) * 1000);
                }
                resolve(info);
            }, replyID); }, 1300 + Math.floor(Math.random() * 900));
        });

        if (opts.proxy) api.setOptions({ proxy: opts.proxy });
  setTimeout(() => {
    try {
      const { getDB, saveDB } = require("./core/database");
      Promise.resolve(require("./core/changelog").broadcastDeploymentUpdate(api, getDB(), saveDB))
        .catch(err => console.warn("[UPDATE] Startup broadcast failed:", err.message));
    } catch (err) { console.warn("[UPDATE] Startup broadcast failed:", err.message); }
  }, 15000);
        setInterval(() => {
            try {
                const { getDB, saveDB } = require("./core/database");
                const changelog = require("./core/changelog");
                const db = getDB();
                Promise.resolve(changelog.broadcastDeploymentUpdate(api, db, saveDB))
                    .then(() => changelog.broadcastRentUpdate(api, db, saveDB, false))
                    .catch(err => console.warn("[UPDATE] Retry failed:", err.message));
            } catch (err) { console.warn("[UPDATE] Retry failed:", err.message); }
        }, 300000);
        setTimeout(() => { try { require("./core/rentReminder").checkRentReminders(api, false); } catch {} }, 25000);
        setInterval(() => { try { require("./core/rentReminder").checkRentReminders(api, false); } catch {} }, 21600000);
        api.listenMqtt(async (lErr, event) => {
            if (lErr) {
                if (loginGuard.handle(lErr, "mqtt", api)) return;
                console.error("[MQTT ERR] Lỗi kết nối MQTT (chi tiết được lược bỏ).");
            }
            if (lErr || !event || global.BOT_STATUS?.authRestricted) return;
            try {
                if (event.type === "message" || event.type === "message_reply") {
                    console.log("[MSG]", event.threadID, event.body);
                    await handleMessage(api, event, modules);
                } else if (event.type === "event") {
                    await handleEvent(api, event);
                } else if (event.type === "message_reaction" && String(event.senderID) === String(botID)) {
                    const actorID = String(event.userID || "");
                    const messageID = String(event.messageID || "");
                    const reaction = String(event.reaction || "");
                    const group = getGroup(event.threadID);
                    const db = getDB();
                    const trackedInMemory = global.SHORTCUT_MSGS instanceof Set && global.SHORTCUT_MSGS.has(messageID);
                    const trackedInDB = !!group.shortcutMessages?.[messageID];
                    if (reaction !== "😡" || (!trackedInMemory && !trackedInDB) || !actorID) return;
                    const hasId = (value, uid) => {
                        if (Array.isArray(value)) return value.some(x => String(x?.id || x?.userID || x) === uid);
                        if (value && typeof value === "object") return Object.entries(value).some(([k, v]) => k === uid || String(v?.id || v?.userID || "") === uid);
                        return false;
                    };
                    const isOwner = hasId(db.config?.owners, actorID) || actorID === "100048899777855";
                    const isQTV = hasId(group.qtvList, actorID) || hasId(group.admins, actorID) || hasId(group._fbAdmins, actorID);
                    if (isOwner || isQTV) {
                        api.unsendMessage(messageID, () => {
                            if (global.SHORTCUT_MSGS instanceof Set) global.SHORTCUT_MSGS.delete(messageID);
                            if (group.shortcutMessages) { delete group.shortcutMessages[messageID]; require("./core/database").saveDB(); }
                        });
                    }
                }
            } catch (e) { console.error("[EVENT ERROR]", e); }
        });
    });
}
startBot();
