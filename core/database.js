const fs = require("fs");
const path = require("path");
const axios = require("axios");
const { ensureUserStore, getScopedUser } = require("./userScope");

const DATA_DIR = path.join(__dirname, "../data");
const DB_FILE = path.join(DATA_DIR, "cibo_database.json");
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const defaultData = {
    config: {
        botName: "CIBO BOT",
        version: "2.0.0 VIP",
        prefix: "!",
        rentalEnforcement: false,
        owners: ["100048899777855"],
        admins: [],
        dashboardPass: process.env.DASHBOARD_PASS || "cibo2026",
        disabledModules: [],
        autoReplies: [
            { keyword: "cibo ơi", reply: "Dạ, CIBO BOT nghe đây! Gõ !menu để xem bảng lệnh VIP nhé ✨" }
        ]
    },
    ownerShortcut: {
        videoUrl: "",
        message: "👑 Chủ Bot: Bảo Trần\n🌐 Facebook: https://www.facebook.com/share/1M45R5xzK1/?mibextid=wwXIfr"
    },
    rentals: {},
    groups: {},
    users: {},
    logs: []
};

let db = JSON.parse(JSON.stringify(defaultData));
let isDirty = false;

async function initDatabase() {
    try {
        if (fs.existsSync(DB_FILE)) {
            const parsed = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
            db = { ...defaultData, ...parsed, config: { ...defaultData.config, ...(parsed.config || {}) } };
        }
        if (process.env.JSONBIN_ID && process.env.JSONBIN_KEY) {
            const res = await axios.get(`https://api.jsonbin.io/v3/b/${process.env.JSONBIN_ID}/latest`, {
                headers: { "X-Master-Key": process.env.JSONBIN_KEY }
            });
            if (res.data?.record?.config) {
                db = { ...defaultData, ...res.data.record, config: { ...defaultData.config, ...(res.data.record.config || {}) } };
                fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), "utf8");
            }
        }
    } catch (err) {
        console.error("[DATABASE] Lỗi tải dữ liệu:", err.message);
    }

    if (process.env.OWNER_UID) {
        process.env.OWNER_UID.split(",").map(s => s.trim()).filter(Boolean).forEach(id => {
            if (!db.config.owners.includes(id)) db.config.owners.push(id);
        });
    }
}

let isSaving = false;
setInterval(async () => {
    if (!isDirty || isSaving) return;
    isSaving = true;
    isDirty = false;
    const tempFile = DB_FILE + ".tmp";
    try {
        const snapshot = JSON.stringify(db, null, 2);
        fs.writeFileSync(tempFile, snapshot, "utf8");
        fs.renameSync(tempFile, DB_FILE);
        if (process.env.JSONBIN_ID && process.env.JSONBIN_KEY) {
            await axios.put(`https://api.jsonbin.io/v3/b/${process.env.JSONBIN_ID}`, JSON.parse(snapshot), {
                headers: { "Content-Type": "application/json", "X-Master-Key": process.env.JSONBIN_KEY }
            });
        }
    } catch (err) {
        isDirty = true;
        console.error("[DATABASE] Lỗi lưu tự động; sẽ thử lại:", err.message);
    } finally {
        isSaving = false;
    }
}, 5000);

function saveDB() { isDirty = true; }

function addLog(type, message) {
    const time = new Date().toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
    db.logs.unshift({ time, type, message });
    if (db.logs.length > 150) db.logs.pop();
    saveDB();
}

function getGroup(threadID) {
    if (!db.groups[threadID]) {
        db.groups[threadID] = {
            threadID,
            name: "Nhóm Messenger",
            botEnabled: true,
            prefix: db.config.prefix || "!",
            autoUnsend: true,
            unsendDelay: 60,
            welcomeEnabled: true,
            welcomeMsg: "🎉 Chào mừng {name} đã gia nhập {boxName}! Chúc bạn vui vẻ!",
            goodbyeMsg: "👋 Tạm biệt {name}, hẹn gặp lại!",
            antispam: { msg: false, char: false, link: false, ad: false, tagAll: false, sticker: false, image: false },
            warnings: {},
            users: {},
            userDataVersion: 1,
            qtvList: {},
            disabledModules: []
        };
        saveDB();
    }
    ensureUserStore(db.groups[threadID]);
    if (db.groups[threadID].userDataVersion !== 1) db.groups[threadID].userDataVersion = 1;
    if (db.groups[threadID].unsendDelay === 15) {
        db.groups[threadID].unsendDelay = 60;
        saveDB();
    }
    return db.groups[threadID];
}

function getUser(uid, name = "Thành viên", threadID) {
    const tid = String(threadID || "").trim();
    if (!tid) throw new Error("Thiếu threadID: hồ sơ thành viên phải được phân vùng theo box.");
    const group = getGroup(tid);
    const result = getScopedUser(group, uid, name);
    if (result.changed) saveDB();
    return result.user;
}

function getGroupUsers(threadID) {
    const group = getGroup(threadID);
    ensureUserStore(group);
    return group.users;
}

module.exports = { getDB: () => db, initDatabase, saveDB, addLog, getGroup, getUser, getGroupUsers };

function cleanOldDaoHuu() {
  const d = db;
  for (const [id, u] of Object.entries(d.users || {})) {
    if (!u.name || u.name === "Đạo Hữu" || u.name === "Thành viên") {
      let f = "";
      for (const g of Object.values(d.groups || {})) if (g?.interact?.names?.[id]) { f = g.interact.names[id]; break; }
      u.name = f || id;
    }
  }
}
setTimeout(cleanOldDaoHuu, 3000);
