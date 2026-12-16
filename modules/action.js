const axios = require("axios");
const fs = require("fs");
const path = require("path");
const { saveDB } = require("../core/database");

const CACHE_DIR = path.join(__dirname, "../data/cache");
if (!fs.existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true });

module.exports = {
    name: "action",
    title: "Hành Động QTV (Đấm & Đá)",
    description: "QTV & Owner tung chiêu đấm/đá thành viên kèm GIF Anime và chữ tự chỉnh",
    usage: ["!dam @tag", "!da @tag", "!setdam <nội dung>", "!setda <nội dung>"],
    commands: { dam: punchCmd, da: kickCmd, setdam: setDamMsg, setda: setDaMsg }
};

async function getAnimeGif(type) {
    try {
        const r = await axios.get(`https://waifu.pics{type}`, { timeout: 8000 });
        if (r.data?.url) return r.data.url;
    } catch (_) {}
    try {
        const r2 = await axios.get(`https://nekos.best{type}`, { timeout: 8000 });
        if (r2.data?.results?.[0]?.url) return r2.data.results[0].url;
    } catch (_) {}
    return null;
}

async function runAction(api, event, group, user, type) {
    const targets = Object.keys(event.mentions || {});
    if (!targets.length) return api.sendSafe("⚠️ Hãy @tag thành viên muốn thực hiện!", event.threadID, event.messageID);
    const targetName = (event.mentions[targets[0]] || "Thành viên").replace(/^@/, "");
    const def = type === "punch"
        ? "👊 {sender} tung cú đấm sấm sét thẳng mặt {target}! Chừa tội láo nháo nhé!"
        : "🦵 {sender} tung cước đá bay {target} ra tận ngoài vũ trụ!";
    const txt = (type === "punch" ? (group.punchMsg || def) : (group.kickMsg || def))
        .replace(/{sender}/g, user.name || "QTV")
        .replace(/{target}/g, targetName);

    const url = await getAnimeGif(type);
    if (!url) return api.sendSafe(txt, event.threadID, event.messageID);
    const tmp = path.join(CACHE_DIR, `act_${Date.now()}.gif`);
    try {
        const res = await axios.get(url, { responseType: "arraybuffer", timeout: 12000 });
        fs.writeFileSync(tmp, Buffer.from(res.data));
        await api.sendSafe({ body: txt, attachment: fs.createReadStream(tmp) }, event.threadID, event.messageID);
    } catch (_) {
        await api.sendSafe(txt, event.threadID, event.messageID);
    } finally {
        if (fs.existsSync(tmp)) fs.unlink(tmp, () => {});
    }
}

async function punchCmd({ api, event, isStaff, group, user }) {
    if (!isStaff) return api.sendSafe("⛔ Chỉ Owner và QTV mới được dùng lệnh Đấm!", event.threadID, event.messageID);
    return runAction(api, event, group, user, "punch");
}

async function kickCmd({ api, event, isStaff, group, user }) {
    if (!isStaff) return api.sendSafe("⛔ Chỉ Owner và QTV mới được dùng lệnh Đá!", event.threadID, event.messageID);
    return runAction(api, event, group, user, "kick");
}

async function setDamMsg({ api, event, args, isStaff, group }) {
    if (!isStaff) return api.sendSafe("⛔ Chỉ Owner và QTV mới được chỉnh!", event.threadID, event.messageID);
    const m = args.join(" ");
    if (!m) return api.sendSafe("⚠️ Nhập nội dung ({sender}, {target}).", event.threadID, event.messageID);
    group.punchMsg = m; saveDB();
    return api.sendSafe("✅ Đã lưu câu lệnh Đấm mới!", event.threadID, event.messageID);
}

async function setDaMsg({ api, event, args, isStaff, group }) {
    if (!isStaff) return api.sendSafe("⛔ Chỉ Owner và QTV mới được chỉnh!", event.threadID, event.messageID);
    const m = args.join(" ");
    if (!m) return api.sendSafe("⚠️ Nhập nội dung ({sender}, {target}).", event.threadID, event.messageID);
    group.kickMsg = m; saveDB();
    return api.sendSafe("✅ Đã lưu câu lệnh Đá mới!", event.threadID, event.messageID);
}
