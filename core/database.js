const fs = require("fs");
const path = require("path");
const axios = require("axios");
const zlib = require("zlib");
const { ensureUserStore, getScopedUser } = require("./userScope");

const DATA_DIR = path.join(__dirname, "../data");
const DB_FILE = path.join(DATA_DIR, "cibo_database.json");
function jsonBinAuthHeaders() {
    const accessKey = String(process.env.JSONBIN_ACCESS_KEY || "").trim();
    const masterKey = String(process.env.JSONBIN_KEY || "").trim();
    if (accessKey) return { "X-Access-Key": accessKey };
    if (masterKey) return { "X-Master-Key": masterKey };
    return {};
}
function hasJsonBinCredentials() {
    return !!(String(process.env.JSONBIN_ID || "").trim() && (process.env.JSONBIN_ACCESS_KEY || process.env.JSONBIN_KEY));
}
function decodeCloudRecord(record) {
    if (record && record._ciboStorage === "gzip-json-v1" && typeof record.payload === "string") {
        const raw = zlib.gunzipSync(Buffer.from(record.payload, "base64")).toString("utf8");
        return JSON.parse(raw);
    }
    return record;
}
function encodeCloudRecord(data) {
    const compressed = zlib.gzipSync(Buffer.from(JSON.stringify(data), "utf8"));
    return {
        _ciboStorage: "gzip-json-v1",
        payload: compressed.toString("base64"),
        updatedAt: new Date().toISOString()
    };
}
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
let remoteDirty = false;
let remoteWriteBlocked = false;
let remoteWriteErrorLogged = false;
let remoteRetryAfter = 0;
let remoteFailureCount = 0;

async function initDatabase() {
    try {
        if (fs.existsSync(DB_FILE)) {
            const parsed = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
            db = { ...defaultData, ...parsed, config: { ...defaultData.config, ...(parsed.config || {}) } };
        }
        if (hasJsonBinCredentials()) {
            const res = await axios.get(`https://api.jsonbin.io/v3/b/${process.env.JSONBIN_ID}/latest`, {
                headers: jsonBinAuthHeaders()
            });
            const cloudData = decodeCloudRecord(res.data?.record);
            if (cloudData && typeof cloudData === "object") {
                db = { ...defaultData, ...cloudData, config: { ...defaultData.config, ...(cloudData.config || {}) } };
                fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), "utf8");
                // Migrate legacy plain JSONBin records to compressed storage on the next autosave.
                if (res.data.record?._ciboStorage !== "gzip-json-v1") remoteDirty = true;
            }
        }
    } catch (err) {
        const status = Number(err.response?.status || 0);
        if (status === 401 || status === 403) {
            remoteWriteBlocked = true;
            if (!remoteWriteErrorLogged) {
                const reason = String(err.response?.data?.message || "").slice(0, 180);
                console.error("[DATABASE] JSONBin từ chối quyền đọc (HTTP " + status + "). " + (reason ? "Lý do: " + reason + ". " : "") + "Tiếp tục dùng bản sao cục bộ; kiểm tra loại khóa, quyền và quyền sở hữu Bin.");
                remoteWriteErrorLogged = true;
            }
        } else {
            console.error("[DATABASE] Lỗi tải dữ liệu:", err.message);
        }
    }

    if (process.env.OWNER_UID) {
        process.env.OWNER_UID.split(",").map(s => s.trim()).filter(Boolean).forEach(id => {
            if (!db.config.owners.includes(id)) db.config.owners.push(id);
        });
    }
}

let isSaving = false;
setInterval(async () => {
    const hasRemote = hasJsonBinCredentials();
    if ((!isDirty && (!remoteDirty || !hasRemote || remoteWriteBlocked || Date.now() < remoteRetryAfter)) || isSaving) return;
    isSaving = true;
    const tempFile = DB_FILE + ".tmp";
    try {
        const snapshot = JSON.stringify(db, null, 2);
        // Always persist locally first; cloud permission failures must not block local writes.
        if (isDirty) {
            fs.writeFileSync(tempFile, snapshot, "utf8");
            fs.renameSync(tempFile, DB_FILE);
            isDirty = false;
        }
        if (remoteDirty && hasRemote && !remoteWriteBlocked && Date.now() >= remoteRetryAfter) {
            await axios.put(`https://api.jsonbin.io/v3/b/${process.env.JSONBIN_ID}`, encodeCloudRecord(JSON.parse(snapshot)), {
                headers: { "Content-Type": "application/json", ...jsonBinAuthHeaders() },
                timeout: 20000
            });
            remoteDirty = false;
            remoteFailureCount = 0;
            remoteRetryAfter = 0;
        }
    } catch (err) {
        const status = Number(err.response?.status || 0);
        if (err.response || err.request) {
            remoteDirty = true;
            if (status === 401 || status === 403) {
                remoteWriteBlocked = true;
                if (!remoteWriteErrorLogged) {
                    const reason = String(err.response?.data?.message || "").slice(0, 180);
                    console.error("[DATABASE] JSONBin từ chối quyền ghi (HTTP " + status + "). " + (reason ? "Lý do: " + reason + ". " : "") + "Bản cục bộ vẫn được lưu; tạm dừng ghi cloud đến lần khởi động tiếp theo. Kiểm tra loại khóa, quyền ghi và quyền sở hữu Bin.");
                    remoteWriteErrorLogged = true;
                }
            } else {
                remoteFailureCount = Math.min(remoteFailureCount + 1, 8);
                remoteRetryAfter = Date.now() + Math.min(30000 * (2 ** (remoteFailureCount - 1)), 30 * 60 * 1000);
                console.error("[DATABASE] Lỗi đồng bộ cloud" + (status ? " (HTTP " + status + ")" : "") + "; sẽ thử lại sau " + Math.round((remoteRetryAfter - Date.now()) / 1000) + " giây.");
            }
        } else {
            isDirty = true;
            console.error("[DATABASE] Lỗi ghi bản sao cục bộ:", err.message);
        }
        try { if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile); } catch (_) {}
    } finally {
        isSaving = false;
    }
}, 5000);

function saveDB() {
    isDirty = true;
    if (hasJsonBinCredentials()) remoteDirty = true;
}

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
function restoreShortcutsFromEnv() {
  try {
    const raw = String(process.env.SHORTCUT_BACKUP || "").trim();
    if (!raw) return;
    const map = JSON.parse(Buffer.from(raw, "base64").toString("utf8"));
    let changed = false;
    for (const [tid, sc] of Object.entries(map || {})) {
      const g = getGroup(tid);
      if (sc.ownerShortcuts && (!g.ownerShortcuts || !Object.keys(g.ownerShortcuts).length)) { g.ownerShortcuts = sc.ownerShortcuts; changed = true; }
      if (sc.shortcuts && (!g.shortcuts || !Object.keys(g.shortcuts).length)) { g.shortcuts = sc.shortcuts; changed = true; }
    }
    if (changed) saveDB();
  } catch (e) { console.error("[SHORTCUT_BACKUP] Lỗi khôi phục:", e.message); }
}
setTimeout(restoreShortcutsFromEnv, 4000);
async function flushDBNow() {
  try {
    if (!hasJsonBinCredentials() || !remoteDirty || remoteWriteBlocked || isSaving) return;
    isSaving = true;
    const snap = JSON.stringify(db, null, 2);
    fs.writeFileSync(DB_FILE, snap, "utf8");
    isDirty = false;
    await axios.put(`https://jsonbin.io{process.env.JSONBIN_ID}`, encodeCloudRecord(JSON.parse(snap)), {
      headers: { "Content-Type": "application/json", ...jsonBinAuthHeaders() }, timeout: 10000
    });
    remoteDirty = false;
  } catch (e) { console.error("[DATABASE] Flush error:", e.message); } finally { isSaving = false; }
}
process.on("SIGTERM", async () => { await flushDBNow(); process.exit(0); });
process.on("SIGINT", async () => { await flushDBNow(); process.exit(0); });
