const axios = require("axios");
const fs = require("fs");
const path = require("path");
module.exports = {
  name: "design",
  title: "Vẽ ảnh AI",
  commands: {
    ve: async ({ api, event, args, group }) => {
      const p = args.join(" ");
      if (!p) return api.sendSafe("⚠️ Nhập mô tả ảnh (tiếng Anh)!", event.threadID, event.messageID);
      const img = path.join(__dirname, `../temp_${Date.now()}.jpg`);
      try {
        const res = await axios.get(`https://image.pollinations.ai/prompt/${encodeURIComponent(p)}?width=768&height=768&nologo=true`, { responseType: "arraybuffer", timeout: 25000 });
        fs.writeFileSync(img, Buffer.from(res.data, "binary"));
        const info = await api.sendSafe({ body: `🖼️ Ảnh AI: "${p}"`, attachment: fs.createReadStream(img) }, event.threadID, event.messageID);
        if (fs.existsSync(img)) fs.unlinkSync(img);
        return info;
      } catch (e) {
        if (fs.existsSync(img)) fs.unlinkSync(img);
        return api.sendSafe("❌ Không thể tạo ảnh lúc này!", event.threadID, event.messageID);
      }
    }
  }
};

const { createCanvas } = require("canvas");
module.exports.commands.design = async ({ api, event, args, group }) => {
  const mode = (args[0] || "banner").toLowerCase();
  const raw = args.slice(1).join(" ").split("|");
  const title = (raw[0] || "CIBO BOT VIP").trim().toUpperCase();
  const sub = (raw[1] || "PEAK SUPREME EDITION • LUXURY").trim();
  const sizes = { banner: [1200, 500], poster: [700, 1000], avatar: [800, 800], info: [1000, 650] };
  const [w, h] = sizes[mode] || sizes.banner;
  const cv = createCanvas(w, h), ctx = cv.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, "#0a0a0c"); g.addColorStop(0.5, "#1f060c"); g.addColorStop(1, "#09090b");
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#e6c27a"; ctx.lineWidth = 10; ctx.strokeRect(24, 24, w - 48, h - 48);
  ctx.strokeStyle = "#b91c1c"; ctx.lineWidth = 3; ctx.strokeRect(40, 40, w - 80, h - 80);

  ctx.textAlign = "center";
  ctx.fillStyle = "#b91c1c"; ctx.font = "bold 26px Sans";
  ctx.fillText("✦ CIBO BOT VIP • DARK LUXURY STUDIO ✦", w / 2, h * 0.28);
  ctx.fillStyle = "#f5d78e"; ctx.font = `bold ${mode === "avatar" ? 54 : 64}px Sans`;
  ctx.fillText(title.slice(0, 28), w / 2, h * 0.50);
  ctx.fillStyle = "#e5e7eb"; ctx.font = "28px Sans";
  ctx.fillText(sub.slice(0, 48), w / 2, h * 0.64);
  ctx.fillStyle = "#e6c27a"; ctx.font = "italic 22px Sans";
  ctx.fillText(`Mẫu: ${mode.toUpperCase()} | PEAK SUPREME EDITION`, w / 2, h - 65);
  const out = path.join(__dirname, `../design_${Date.now()}.png`);
  fs.writeFileSync(out, cv.toBuffer("image/png"));
  const info = await api.sendSafe({ body: `🎨 Thiết kế Dark Luxury (${mode.toUpperCase()}) hoàn tất!`, attachment: fs.createReadStream(out) }, event.threadID, event.messageID);
  if (fs.existsSync(out)) fs.unlinkSync(out);
  return info;
};

const { renderBoxPoster, THEMES } = require("../core/boxPoster");

function invokeApi(api, method, args, timeout = 9000) {
  return new Promise(resolve => {
    let settled = false;
    const finish = value => { if (settled) return; settled = true; clearTimeout(timer); resolve(value || null); };
    const timer = setTimeout(() => finish(null), timeout);
    try {
      const fn = api && api[method];
      if (typeof fn !== "function") return finish(null);
      const ret = fn.call(api, ...args, (err, data) => finish(err ? null : data));
      if (ret && typeof ret.then === "function") ret.then(finish).catch(() => finish(null));
    } catch (_) { finish(null); }
  });
}
function hasRoster(info) {
  return !!(info && ((Array.isArray(info.participantIDs) && info.participantIDs.length) ||
    (Array.isArray(info.userInfo) && info.userInfo.length) ||
    (info.userInfo && typeof info.userInfo === "object" && Object.keys(info.userInfo).length) ||
    (Array.isArray(info.participants) && info.participants.length) ||
    (info.members && Object.keys(info.members).length)));
}
async function getCompleteThreadInfo(api, threadID, group, event) {
  let info = await invokeApi(api, "getThreadInfo", [threadID], 10000);
  if (hasRoster(info)) return info;
  const threadList = await invokeApi(api, "getThreadList", [100, null, []], 10000);
  if (Array.isArray(threadList)) {
    const found = threadList.find(item => String(item && (item.threadID || item.threadId) || "") === String(threadID));
    if (hasRoster(found)) return found;
  }
  const cached = { threadID, threadName: group && group.name,
    participantIDs: event?.participantIDs || group?.participantIDs || group?.memberIDs || group?.membersIDs,
    participants: event?.participants || group?.participants,
    userInfo: event?.userInfo || group?.userInfo,
    nicknames: event?.nicknames || group?.nicknames,
    adminIDs: group?.adminIDs || group?.admins };
  if ((Array.isArray(cached.participantIDs) && cached.participantIDs.length) ||
      (Array.isArray(cached.participants) && cached.participants.length)) return cached;
  throw new Error("Messenger không trả về danh sách thành viên. Đã thử thông tin nhóm, danh sách hội thoại và dữ liệu cache; không tạo ảnh thiếu người.");
}
async function createBoxMemberPoster({ api, event, args, group }) {
  const threadID = event.threadID, messageID = event.messageID;
  const mode = String(args[0] || "ngang").toLowerCase();
  const theme = String(args[1] || "neon").toLowerCase();
  if (!["ngang", "doc", "vuong"].includes(mode) || !THEMES[theme]) {
    return api.sendSafe("🖼️ CIBO BOX POSTER • FULL AVATAR\nCú pháp: !taoanhbox <ngang/doc/vuong> <neon/hoangkim/galaxy/huyetma/ngocbich>\nVí dụ: !taoanhbox ngang hoangkim\nLệnh thay thế: !boximg ngang neon hoặc !boxmap ngang neon", threadID, messageID);
  }
  await api.sendSafe("⏳ CIBO STUDIO • Đang đồng bộ roster và tải avatar theo UID...", threadID, messageID);
  const out = path.join(__dirname, "../box_poster_" + Date.now() + ".png");
  try {
    const ti = await getCompleteThreadInfo(api, threadID, group, event);
    const buf = await renderBoxPoster({ api, ti, threadID, group, botID: api.getCurrentUserID(), mode, themeKey: theme });
    fs.writeFileSync(out, buf);
    return await api.sendSafe({ body: "✦ CIBO BOT VIP • MEMBER INTELLIGENCE\nKhung: " + mode.toUpperCase() + " • " + THEMES[theme].name + "\nĐã xác minh roster và đủ avatar theo 3 tầng: OWNER • QTV • THÀNH VIÊN.", attachment: fs.createReadStream(out) }, threadID, messageID);
  } catch (err) {
    return api.sendSafe("❌ CIBO STUDIO KHÔNG THỂ XUẤT POSTER\n" + err.message + "\nKhông xuất ảnh thiếu thành viên hoặc avatar.", threadID, messageID);
  } finally { if (fs.existsSync(out)) fs.unlink(out, () => {}); }
}

module.exports.commands.boximg = createBoxMemberPoster;
module.exports.commands.boxmap = createBoxMemberPoster;
module.exports.commands.taoanhbox = createBoxMemberPoster;
