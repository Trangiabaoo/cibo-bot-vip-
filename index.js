require("./fix_fca.js");
const _fs = require('fs');
const _WS = require('ws');
const { HttpsProxyAgent: _Agent } = require('https-proxy-agent');
const _pUrl = _fs.existsSync('./proxy.txt') ? _fs.readFileSync('./proxy.txt', 'utf8').trim() : '';
if (_pUrl) {
  require.cache[require.resolve('ws')].exports = function(address, protocols, options) {
    if (typeof protocols === 'object' && protocols !== null && !Array.isArray(protocols)) {
      options = protocols; protocols = undefined;
    }
    options = Object.assign({}, options, { agent: new _Agent(_pUrl) });
    return protocols ? new _WS(address, protocols, options) : new _WS(address, options);
  };
  Object.assign(require.cache[require.resolve('ws')].exports, _WS);
}
const fs = require("fs");
const _fca = require("ws3-fca");
const login = typeof _fca === "function" ? _fca : (_fca.login || _fca.default);
const { HttpsProxyAgent } = require("https-proxy-agent");
const { initDatabase, getGroup, addLog } = require("./core/database");
const { handleMessage, handleEvent, loadModules } = require("./core/handler");
const { startDashboard } = require("./dashboard/server");

process.on("unhandledRejection", r => console.error("[ANTI-CRASH]", r));
process.on("uncaughtException", e => console.error("[ANTI-CRASH]", e));

global.BOT_STATUS = { online: false, botID: null, startTime: Date.now(), commandsUsed: 0, api: null };

async function startBot() {
    await initDatabase();
    const modules = loadModules();
    startDashboard(modules);

    if (!(fs.existsSync("./appstate.json") ? fs.readFileSync("./appstate.json", "utf8") : (fs.existsSync("./appstate.json") ? fs.readFileSync("./appstate.json", "utf8") : process.env.APPSTATE))) return console.error("[LOGIN] Thiếu APPSTATE!");
    let appState;
    try { appState = JSON.parse((fs.existsSync("./appstate.json") ? fs.readFileSync("./appstate.json", "utf8") : process.env.APPSTATE)); } catch (e) { return console.error("[LOGIN] Lỗi JSON:", e.message); }

    const opts = {
        forceLogin: false, listenEvents: true, autoMarkDelivery: true, autoMarkRead: false, selfListen: false, online: true,
        userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1"
    };
    if ((fs.existsSync("./proxy.txt") ? fs.readFileSync("./proxy.txt", "utf8").trim() : (fs.existsSync("./proxy.txt") ? fs.readFileSync("./proxy.txt", "utf8").trim() : process.env.PROXY_URL))) {
        opts.proxy = (fs.existsSync("./proxy.txt") ? fs.readFileSync("./proxy.txt", "utf8").trim() : (fs.existsSync("./proxy.txt") ? fs.readFileSync("./proxy.txt", "utf8").trim() : process.env.PROXY_URL)).trim();
    }
    login({ appState }, opts, (err, api) => {
        if (err) return console.error("[LOGIN] Thất bại:", err);
        const botID = api.getCurrentUserID();
        global.BOT_STATUS.online = true; global.BOT_STATUS.botID = botID; global.BOT_STATUS.api = api;
        console.log(`[CIBO BOT] Đăng nhập thành công! UID: ${botID}`);
        addLog("SYSTEM", `Bot online (UID: ${botID})`);

        if (opts.proxy && typeof api.setProxy === "function") api.setProxy(opts.proxy);
    api.setOptions({ listenEvents: true, selfListen: false, updatePresence: true, proxy: opts.proxy, userAgent: opts.userAgent });
        api.sendSafe = (msg, threadID, replyID = null, noUnsend = false) => new Promise(resolve => {
            const group = getGroup(threadID);
            api.sendMessage(msg, threadID, (e, info) => {
                if (e) return resolve(null);
                if (!noUnsend && group.autoUnsend && info?.messageID) {
                    setTimeout(() => api.unsendMessage(info.messageID, () => {}), (group.unsendDelay || 15) * 1000);
                }
                resolve(info);
            }, replyID);
        });

        api.listenMqtt(async (lErr, event) => {
            if (lErr) return console.error("[MQTT ERROR]", lErr); if (!event) return;
            try {
                if (event.type === "message" || event.type === "message_reply") {
                    console.log("[MSG]", event.threadID, event.body);
                    await handleMessage(api, event, modules);
                } else if (event.type === "event") {
                    await handleEvent(api, event);
                } else if (event.type === "message_reaction" && event.senderID === botID) {
                    api.unsendMessage(event.messageID, () => {});
                }
            } catch (e) { console.error("[EVENT ERROR]", e); }
        });
    });
}
startBot();
