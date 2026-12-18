const fs = require("fs");
let b = fs.readFileSync("modules/botcontrol.js", "utf8");
const idx = b.indexOf("async function handleAdmin");
if (idx !== -1) {
  b = b.slice(0, idx) + `async function handleAdmin({ api, event, args, isOwner, db }) {
  const { threadID, messageID } = event;
  const sub = (args[0] || "list").toLowerCase();
  if (!db.config) db.config = {};
  if (!Array.isArray(db.config.admins)) db.config.admins = [];
  const getN = async (id) => {
    let n = db.users?.[id]?.name;
    if (!n || n === "Đạo Hữu" || n === "Thành viên") {
      try { const u = await api.getUserInfo(id); n = u?.[id]?.name || id; if (db.users?.[id]) { db.users[id].name = n; saveDB(); } } catch { n = id; }
    }
    return n;
  };
