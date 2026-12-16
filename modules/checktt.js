const moment = require("moment-timezone");
const { saveDB, getUser } = require("../core/database");

module.exports = {
    name: "checktt",
    title: "Kiểm Tra Tương Tác Nhóm",
    description: "Đếm và xếp hạng tương tác theo Ngày, Tuần, Tháng và Tổng (All)",
    usage: ["!check [@tag]", "!checkngay", "!checktuan", "!checkthang", "!checkall", "!resetcheck"],
    commands: {
        check: ctx => showCheck(ctx, "all"),
        checkall: ctx => showCheck(ctx, "all"),
        checkngay: ctx => showCheck(ctx, "day"),
        checktuan: ctx => showCheck(ctx, "week"),
        checkthang: ctx => showCheck(ctx, "month"),
        resetcheck: resetInteract
    },
    trackMessage
};

function getTimeKeys() {
    const now = moment().tz("Asia/Ho_Chi_Minh");
    return { day: now.format("YYYY-MM-DD"), week: now.format("GGGG-[W]WW"), month: now.format("YYYY-MM") };
}

function trackMessage(group, senderID) {
    if (!group.interact) group.interact = { keys: getTimeKeys(), users: {} };
    const cur = getTimeKeys();
    if (!group.interact.keys) group.interact.keys = cur;

    if (group.interact.keys.day !== cur.day) {
        Object.values(group.interact.users).forEach(u => { u.day = 0; });
        group.interact.keys.day = cur.day;
    }
    if (group.interact.keys.week !== cur.week) {
        Object.values(group.interact.users).forEach(u => { u.week = 0; });
        group.interact.keys.week = cur.week;
    }
    if (group.interact.keys.month !== cur.month) {
        Object.values(group.interact.users).forEach(u => { u.month = 0; });
        group.interact.keys.month = cur.month;
    }

    if (!group.interact.users[senderID]) group.interact.users[senderID] = { day: 0, week: 0, month: 0, all: 0 };
    const u = group.interact.users[senderID];
    u.day += 1; u.week += 1; u.month += 1; u.all += 1;
    saveDB();
}

async function showCheck({ api, event, group, user }, mode) {
    const { threadID, messageID, mentions } = event;
    if (!group.interact) group.interact = { keys: getTimeKeys(), users: {} };
    const tagged = Object.keys(mentions || {});

    if (tagged.length > 0 && mode === "all") {
        const uid = tagged[0];
        const target = getUser(uid, (mentions[uid] || "Thành viên").replace(/^@/, ""));
        const s = group.interact.users[uid] || { day: 0, week: 0, month: 0, all: 0 };
        return api.sendSafe(
            `📊 TƯƠNG TÁC CỦA ${target.name.toUpperCase()}\n━━━━━━━━━━━━━━━━━━━━\n` +
            `📅 Hôm nay: ${s.day} tin nhắn\n📆 Tuần này: ${s.week} tin nhắn\n🗓️ Tháng này: ${s.month} tin nhắn\n🏆 Tổng cộng: ${s.all} tin nhắn`,
            threadID, messageID
        );
    }

    const titles = { day: "HÔM NAY", week: "TUẦN NÀY", month: "THÁNG NÀY", all: "TOÀN THỜI GIAN (ALL)" };
    const entries = Object.entries(group.interact.users)
        .map(([uid, s]) => ({ uid, name: getUser(uid).name, count: s[mode] || 0 }))
        .sort((a, b) => b.count - a.count);

    const total = entries.reduce((sum, x) => sum + x.count, 0);
    let msg = `╔══════════════════════════╗\n║  📊 CHECK TƯƠNG TÁC ${titles[mode]}  ║\n╚══════════════════════════╝\n`;
    msg += `💬 Tổng tin nhắn nhóm: ${total.toLocaleString("vi-VN")}\n━━━━━━━━━━━━━━━━━━━━\n`;

    entries.slice(0, 20).forEach((u, i) => {
        const medal = i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `${i + 1}.`;
        msg += `${medal} ${u.name}: ${u.count} tin\n`;
    });
    const myRank = entries.findIndex(x => x.uid === user.uid) + 1;
    const myCount = (group.interact.users[user.uid] || {})[mode] || 0;
    msg += `━━━━━━━━━━━━━━━━━━━━\n👤 Hạng của bạn: #${myRank || "-"} (${myCount} tin)`;
    return api.sendSafe(msg, threadID, messageID);
}

async function resetInteract({ api, event, isStaff, group }) {
    if (!isStaff) return api.sendSafe("⛔ Chỉ QTV nhóm mới được reset tương tác!", event.threadID, event.messageID);
    group.interact = { keys: getTimeKeys(), users: {} };
    saveDB();
    return api.sendSafe("🔄 Đã reset toàn bộ bảng đếm tương tác của nhóm về 0!", event.threadID, event.messageID);
}
