const fs = require("fs");
const path = require("path");
const https = require("https");
const { createCanvas, loadImage } = require("canvas");
const OWNER_UID = "100048899777855";
const getOwnerId = db => String((Array.isArray(db?.config?.owners) ? db.config.owners[0] : Object.keys(db?.config?.owners || {})[0]) || OWNER_UID);
const U_FILE = path.join(__dirname, "../updates.json");
let AV_CACHE = { id: "", image: null, name: "" };
const readUps = () => { try { return JSON.parse(fs.readFileSync(U_FILE, "utf8")); } catch { return []; } };
const saveUps = (l) => { try { fs.writeFileSync(U_FILE, JSON.stringify(l.slice(0, 15), null, 2)); } catch {} };
async function getOwnerProfile(db, api) {
  const ownerId = getOwnerId(db);
  if (AV_CACHE.id === ownerId && AV_CACHE.image) return AV_CACHE;
  let name = db?.users?.[ownerId]?.name || "CIBO BOT OWNER";
  let url = db?.users?.[ownerId]?.thumb || db?.users?.[ownerId]?.thumbSrc || "";
  if (api?.getUserInfo) {
    const info = await new Promise(resolve => {
      let done = false;
      const finish = value => { if (!done) { done = true; clearTimeout(timer); resolve(value || {}); } };
      const timer = setTimeout(() => finish({}), 4000);
      try {
        const ret = api.getUserInfo(ownerId, (err, data) => finish(err ? {} : data));
        if (ret && typeof ret.then === "function") ret.then(finish).catch(() => finish({}));
      } catch { finish({}); }
    });
    const user = info?.[ownerId] || {};
    name = user.name || name;
    url = [user.thumbSrc, user.profilePicture, user.imageSrc, user.thumb, user.uri, url].find(x => typeof x === "string" && /^https?:\/\//.test(x)) || "";
    if (db?.users) {
      db.users[ownerId] = { ...(db.users[ownerId] || {}), name, ...(url ? { thumb: url } : {}) };
    }
  }
  const candidates = [...new Set([url, "https://graph.facebook.com/" + ownerId + "/picture?type=large", "https://www.facebook.com/profile/picture?profile_id=" + ownerId].filter(Boolean))];
  for (const candidate of candidates) {
    const image = await new Promise(resolve => {
      const fetch = (target, depth = 0) => {
        if (depth > 5) return resolve(null);
        let parsed;
        try { parsed = new URL(target); } catch { return resolve(null); }
        const transport = parsed.protocol === "https:" ? https : require("http");
        const req = transport.get(parsed, { headers: { Accept: "image/*", "User-Agent": "Mozilla/5.0" }, timeout: 6500 }, response => {
          if ([301, 302, 303, 307, 308].includes(response.statusCode) && response.headers.location) {
            const next = new URL(response.headers.location, parsed).toString();
            response.resume(); return fetch(next, depth + 1);
          }
          if (response.statusCode !== 200) { response.resume(); return resolve(null); }
          const chunks = []; let size = 0;
          response.on("data", chunk => { size += chunk.length; if (size <= 8 * 1024 * 1024) chunks.push(chunk); else req.destroy(); });
          response.on("end", async () => {
            if (size > 8 * 1024 * 1024) return resolve(null);
            try { const img = await loadImage(Buffer.concat(chunks)); resolve(img.width > 20 && img.height > 20 ? img : null); }
            catch { resolve(null); }
          });
          response.on("error", () => resolve(null));
        });
        req.on("timeout", () => { req.destroy(); resolve(null); });
        req.on("error", () => resolve(null));
      };
      fetch(candidate);
    });
    if (image) {
      AV_CACHE = { id: ownerId, image, name };
      return AV_CACHE;
    }
  }
  AV_CACHE = { id: ownerId, image: null, name };
  return AV_CACHE;
}
function wrapTxt(ctx, t, maxW, maxL = 3) {
  const words = String(t || "").split(/\s+/);
  const out = []; let cur = "";
  for (const w of words) {
    const nxt = cur ? cur + " " + w : w;
    if (ctx.measureText(nxt).width > maxW && cur) { out.push(cur); cur = w; if (out.length >= maxL) break; }
    else cur = nxt;
  }
  if (cur && out.length < maxL) out.push(cur);
  return out.length ? out : ["Dang cap nhat he thong..."];
}

async function renderUpdatePoster(item, db, api) {
  const W = 1440, H = 840, cv = createCanvas(W, H), ctx = cv.getContext("2d");
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#050714"); bg.addColorStop(0.5, "#0f172a"); bg.addColorStop(1, "#1e1035");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "rgba(250,204,21,0.12)";
  for (let x = 0; x < W; x += 60) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  for (let y = 0; y < H; y += 60) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  ctx.strokeStyle = "#facc15"; ctx.lineWidth = 4; ctx.strokeRect(22, 22, W - 44, H - 44);
  ctx.fillStyle = "rgba(15,23,42,0.88)"; ctx.fillRect(55, 58, 390, 724);
  ctx.strokeStyle = "#facc15"; ctx.lineWidth = 2; ctx.strokeRect(55, 58, 390, 724);
  const owner = await getOwnerProfile(db, api);
  const av = owner.image;
  ctx.save(); ctx.beginPath(); ctx.arc(250, 235, 112, 0, Math.PI * 2); ctx.clip();
  if (av) ctx.drawImage(av, 138, 123, 224, 224); else { ctx.fillStyle = "#1e293b"; ctx.fillRect(138, 123, 224, 224); }
  ctx.restore();
  ctx.strokeStyle = "#facc15"; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(250, 235, 116, 0, Math.PI * 2); ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = "#facc15"; ctx.font = "bold 20px sans-serif"; ctx.fillText("★ SUPREME DEVELOPER ★", 250, 395);
  ctx.fillStyle = "#ffffff"; ctx.font = "bold 27px sans-serif";
  const ownerName = String(owner.name || "CIBO BOT OWNER").slice(0, 25);
  ctx.fillText(ownerName, 250, 436);
  ctx.fillStyle = "#38bdf8"; ctx.font = "bold 17px sans-serif"; ctx.fillText("FACEBOOK • OWNER PROFILE", 250, 470);
  ctx.fillStyle = "#fde047"; ctx.font = "bold 22px sans-serif"; ctx.fillText("VERSION: " + (item.ver || "VIP"), 250, 535);
  ctx.fillStyle = "#cbd5e1"; ctx.font = "19px sans-serif"; ctx.fillText("Ngay: " + (item.time || "Hom nay"), 250, 598);
  ctx.fillText("MESSENGER • VIP SYSTEM", 250, 634);
  ctx.fillStyle = "#facc15"; ctx.font = "bold 25px sans-serif"; ctx.fillText("CIBO BOT VIP", 250, 730);
  ctx.textAlign = "left";
  ctx.fillStyle = "#facc15"; ctx.font = "bold 46px sans-serif"; ctx.fillText("SYSTEM UPDATE VIP", 485, 115);
  ctx.fillStyle = "#38bdf8"; ctx.font = "bold 21px sans-serif"; ctx.fillText("NANG CAP TINH NANG & TOI UU HIEU NANG", 485, 152);

  ctx.fillStyle = "rgba(16,185,129,0.16)"; ctx.fillRect(485, 180, 895, 250);
  ctx.strokeStyle = "#10b981"; ctx.lineWidth = 2.5; ctx.strokeRect(485, 180, 895, 250);
  ctx.fillStyle = "#34d399"; ctx.font = "bold 26px sans-serif"; ctx.fillText("✦ TINH NANG MOI (NEW FEATURES)", 512, 224);
  ctx.fillStyle = "#ffffff"; ctx.font = "bold 25px sans-serif";
  wrapTxt(ctx, item.feat || item.title, 835, 4).forEach((ln, i) => ctx.fillText("• " + ln, 512, 272 + i * 40));

  ctx.fillStyle = "rgba(244,63,94,0.16)"; ctx.fillRect(485, 455, 895, 220);
  ctx.strokeStyle = "#f43f5e"; ctx.lineWidth = 2.5; ctx.strokeRect(485, 455, 895, 220);
  ctx.fillStyle = "#fb7185"; ctx.font = "bold 26px sans-serif"; ctx.fillText("⚙ SUA LOI & TOI UU (BUG FIXES)", 512, 499);
  ctx.fillStyle = "#ffffff"; ctx.font = "bold 25px sans-serif";
  wrapTxt(ctx, item.fix || "Toi uu toc do phan hoi & chong lag", 835, 3).forEach((ln, i) => ctx.fillText("• " + ln, 512, 547 + i * 40));

  ctx.fillStyle = "rgba(250,204,21,0.2)"; ctx.fillRect(485, 700, 895, 82);
  ctx.strokeStyle = "#facc15"; ctx.lineWidth = 2; ctx.strokeRect(485, 700, 895, 82);
  ctx.fillStyle = "#fde047"; ctx.font = "bold 26px sans-serif";
  ctx.fillText("➤ LENH THU NGHIEM:  " + (item.test || "!menu"), 512, 750);

  const out = path.join(__dirname, "../update_vip_card.png"); fs.writeFileSync(out, cv.toBuffer("image/png")); return out;
}
function loadAutoUpdates(db) { if (!db.config) db.config = {}; const u = readUps(); return (db.config.updates = u.length ? [u[0]] : []); }
function addNewUpdate(db, saveDB, { feat, fix, test }) {
  const id = "UPD-" + Date.now(), ver = "v" + new Date().toISOString().slice(2, 10).replace(/-/g, ".");
  const entry = { id, ver, time: new Date().toLocaleDateString("vi-VN"), title: feat, feat, fix: fix || "Toi uu he thong", test: test || "!menu", sent: false };
  saveUps([entry]); if (!db.config) db.config = {}; db.config.updates = [entry]; db.config.lastBroadcastId = ""; saveDB(); return entry;
}
async function broadcastRentUpdate(api, db, saveDB, force = false) {
  const list = readUps(), top = list[0];
  if (!top || (!force && (top.sent === true || !top.id || db.config?.lastBroadcastId === top.id))) return 0;

  // Chỉ gửi tới các box có hợp đồng thuê còn hiệu lực; tuyệt đối không quét toàn bộ nhóm trong tài khoản.
  const now = Date.now();
  const ids = [...new Set(Object.entries(db.rentals || {})
    .filter(([, rental]) => {
      const exp = Number(rental?.expireAt || 0);
      return exp > now || exp > 8640000000000000;
    })
    .map(([threadID]) => String(threadID))
    .filter(id => /^\\d+$/.test(id)))];

  if (!ids.length) {
    top.sent = true;
    top.sentTo = [];
    saveUps(list);
    if (!db.config) db.config = {};
    db.config.lastBroadcastId = top.id;
    saveDB();
    return 0;
  }

  const p = db.config?.prefix || "!", img = await renderUpdatePoster(top, db, api).catch(() => null);
  const body = `👑 CIBO BOT VIP • THÔNG BÁO CẬP NHẬT (${top.ver})
✨ Tính năng mới: ${top.feat || top.title}
🛠️ Sửa lỗi: ${top.fix || "Tối ưu hệ thống"}
👉 Lệnh kiểm tra: ${(top.test || "!menu").replace(/^!/, p)}`;
  top.sentTo = Array.isArray(top.sentTo) ? top.sentTo : [];
  let sent = 0;
  for (const tid of ids) {
    if (top.sentTo.includes(tid)) continue;
    try {
      const info = await api.sendSafe(img ? { body, attachment: fs.createReadStream(img) } : body, tid, null);
      if (info?.messageID) {
        top.sentTo.push(tid);
        sent++;
        saveUps(list);
      }
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 1200));
  }
  if (ids.every(id => top.sentTo.includes(id))) {
    top.sent = true;
    saveUps(list);
    if (!db.config) db.config = {};
    db.config.lastBroadcastId = top.id;
    saveDB();
  }
  return sent;
}
async function broadcastDeploymentUpdate(api, db, saveDB) {
  const commit = String(process.env.RENDER_GIT_COMMIT || process.env.CIBO_BUILD_ID || "CIBO-VIP-2.2.0").trim();
  if (!commit || db.config?.lastNotifiedDeploy === commit) return 0;
  const id = "DEPLOY-" + commit.slice(0, 12);
  let list = readUps();
  if (list[0]?.id !== id) {
    const entry = {
      id, ver: "DEPLOY-" + commit.slice(0, 7),
      time: new Date().toLocaleDateString("vi-VN"),
      title: "CIBO BOT VIP • BẢN CẬP NHẬT HỆ THỐNG",
      feat: "Cải tiến giao diện menu tiếng Việt, sắp xếp danh mục và hướng dẫn sử dụng rõ ràng hơn.",
      fix: "Khôi phục thông báo cập nhật tự động, chỉ gửi đến các nhóm có hợp đồng thuê còn hiệu lực và tránh gửi trùng.",
      test: "!menu", sent: false, sentTo: []
    };
    list = [entry, ...list].slice(0, 15);
    saveUps(list);
  }
  if (!db.config) db.config = {};
  db.config.updates = [list[0]];
  saveDB();
  const sent = await broadcastRentUpdate(api, db, saveDB, false);
  const activeIds = Object.entries(db.rentals || {}).filter(([, rental]) => {
    const exp = Number(rental?.expireAt || 0);
    return exp > Date.now() || exp > 8640000000000000;
  }).map(([threadID]) => String(threadID)).filter(id => /^\\d+$/.test(id));
  const current = readUps()[0];
  if (!activeIds.length || (current?.sentTo || []).length >= new Set(activeIds).size) {
    db.config.lastNotifiedDeploy = commit;
    saveDB();
  }
  return sent;
}

module.exports = { loadAutoUpdates, addNewUpdate, broadcastRentUpdate, broadcastDeploymentUpdate, renderUpdatePoster };
