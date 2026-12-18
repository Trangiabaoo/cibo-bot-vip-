const fs = require("fs");
const path = require("path");
const https = require("https");
const { createCanvas, loadImage } = require("canvas");
const OWNER_UID = "100048899777855";
const getOwnerId = db => String((Array.isArray(db?.config?.owners) ? db.config.owners[0] : Object.keys(db?.config?.owners || {})[0]) || OWNER_UID);
const U_FILE = path.join(__dirname, "../updates.json");
let AV_CACHE = null;
const readUps = () => { try { return JSON.parse(fs.readFileSync(U_FILE, "utf8")); } catch { return []; } };
const saveUps = (l) => { try { fs.writeFileSync(U_FILE, JSON.stringify(l.slice(0, 15), null, 2)); } catch {} };
async function getOwnerAvatar(db, api) {
  if (AV_CACHE) return AV_CACHE;
  const ownerId = getOwnerId(db);
  let u0 = db?.users?.[ownerId]?.thumb || db?.users?.[ownerId]?.thumbSrc || "";
  if ((!u0 || (u0.includes("rsrc.php") || u0.includes("t1.30497-1"))) && api?.getUserInfo) {
    const inf = await Promise.race([
      new Promise(res => {
        const r = api.getUserInfo(ownerId, (e, d) => res(e ? {} : (d || {})));
        if (r && typeof r.then === "function") r.then(d => res(d || {})).catch(() => res({}));
      }),
      new Promise(res => setTimeout(() => res({}), 4000))
    ]);
    const o = inf?.[ownerId] || {}; u0 = [o.thumbSrc, o.profilePicture, o.imageSrc, o.thumb, o.uri].find(x => typeof x === "string" && /^https?:\/\//.test(x)) || ("https://graph.facebook.com/" + ownerId + "/picture?type=large");
    if (u0 && db?.users) { if (!db.users[ownerId]) db.users[ownerId] = {}; db.users[ownerId].thumb = u0; }
  }
  if (!u0) return null;
  return new Promise((res) => {
    const go = (u, n = 0) => n > 5 ? res(null) : https.get(u, { headers: { Accept: "image/jpeg,image/png", "User-Agent": "Mozilla/5.0" }, timeout: 6000 }, (r) => {
      if ([301, 302, 307, 308].includes(r.statusCode) && r.headers.location) return go(r.headers.location, n + 1);
      const b = []; r.on("data", c => b.push(c));
      r.on("end", async () => { try { const img = await loadImage(Buffer.concat(b)); if (img.width > 20) { AV_CACHE = img; return res(img); } res(null); } catch { res(null); } });
    }).on("error", () => res(null));
    go(u0);
  });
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
  const av = await getOwnerAvatar(db, api);
  ctx.save(); ctx.beginPath(); ctx.arc(250, 235, 112, 0, Math.PI * 2); ctx.clip();
  if (av) ctx.drawImage(av, 138, 123, 224, 224); else { ctx.fillStyle = "#1e293b"; ctx.fillRect(138, 123, 224, 224); }
  ctx.restore();
  ctx.strokeStyle = "#facc15"; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(250, 235, 116, 0, Math.PI * 2); ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = "#facc15"; ctx.font = "bold 20px sans-serif"; ctx.fillText("★ SUPREME DEVELOPER ★", 250, 395);
  ctx.fillStyle = "#ffffff"; ctx.font = "bold 31px sans-serif"; ctx.fillText("CIBO BOT OWNER", 250, 436);
  ctx.fillStyle = "#38bdf8"; ctx.font = "bold 19px sans-serif"; ctx.fillText("UID: " + getOwnerId(db), 250, 470);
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
  const rentalIds = Object.keys(db.rentals || {}).filter(id => Number(db.rentals[id]?.expireAt || 0) > Date.now());
  const ids = [...new Set([...Object.keys(db.groups || {}), ...rentalIds])];
  if (typeof api.getThreadList === "function") {
    try {
      const rows = await new Promise(resolve => {
        let settled = false;
        const done = value => { if (!settled) { settled = true; resolve(value || []); } };
        const ret = api.getThreadList(100, null, [], (err, list) => done(err ? [] : list));
        if (ret && typeof ret.then === "function") ret.then(done).catch(() => done([]));
        setTimeout(() => done([]), 6000);
      });
      for (const row of rows) {
        const count = Array.isArray(row.participantIDs) ? row.participantIDs.length : Number(row.participantCount || 0);
        if (row.isGroup === true || row.threadType === "GROUP" || count > 2) {
          const tid = String(row.threadID || row.threadId || "");
          if (/^\d+$/.test(tid) && !ids.includes(tid)) ids.push(tid);
        }
      }
    } catch {}
  }
  if (!ids.length) return 0;
  const p = db.config?.prefix || "!", img = await renderUpdatePoster(top, db, api).catch(() => null);
  const body = `👑 CẬP NHẬT CIBO BOT VIP (${top.ver})\n✨ Mới: ${top.feat || top.title}\n🛠️ Fix: ${top.fix}\n👉 Thử: ${(top.test || "!menu").replace(/^!/, p)}`;
  top.sentTo = Array.isArray(top.sentTo) ? top.sentTo : [];
  let sent = 0;
  for (const tid of ids) {
    if (top.sentTo.includes(String(tid))) continue;
    try {
      const info = await api.sendSafe(img ? { body, attachment: fs.createReadStream(img) } : body, tid, null, true);
      if (info?.messageID) { top.sentTo.push(String(tid)); sent++; saveUps(list); }
    } catch {}
    await new Promise(r => setTimeout(r, 1200));
  }
  if (ids.every(id => top.sentTo.includes(String(id)))) {
    top.sent = true; saveUps(list);
    if (!db.config) db.config = {};
    db.config.lastBroadcastId = top.id; saveDB();
  }
  return sent;
}
async function broadcastDeploymentUpdate(api, db, saveDB) {
  const commit = String(process.env.RENDER_GIT_COMMIT || process.env.CIBO_BUILD_ID || "CIBO-VIP-2.1.0").trim();
  if (!commit) return broadcastRentUpdate(api, db, saveDB, false);
  if (db.config?.lastNotifiedDeploy === commit) return 0;
  const id = "DEPLOY-" + commit.slice(0, 12);
  let list = readUps();
  if (list[0]?.id !== id) {
    const entry = { id, ver: "DEPLOY-" + commit.slice(0, 7), time: new Date().toLocaleDateString("vi-VN"),
      title: "CIBO BOT VIP vừa được triển khai phiên bản mới",
      feat: "Cập nhật phiên bản mới cho CIBO BOT VIP",
      fix: "Tối ưu menu, lệnh và trải nghiệm sử dụng", test: "!menu", sent: false, sentTo: [] };
    list = [entry, ...list].slice(0, 15); saveUps(list);
  }
  const count = await broadcastRentUpdate(api, db, saveDB, false);
  const latest = readUps()[0];
  if (latest?.id === id && latest.sent) { if (!db.config) db.config = {}; db.config.lastNotifiedDeploy = commit; saveDB(); }
  return count;
}
module.exports = { loadAutoUpdates, addNewUpdate, broadcastRentUpdate, broadcastDeploymentUpdate, renderUpdatePoster };
