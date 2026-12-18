const fs = require("fs");
const path = require("path");
const https = require("https");
const { createCanvas, loadImage } = require("canvas");
const OWNER_UID = "100048899777855";
const U_FILE = path.join(__dirname, "../updates.json");
let AV_CACHE = null;
const readUps = () => { try { return JSON.parse(fs.readFileSync(U_FILE, "utf8")); } catch { return []; } };
const saveUps = (l) => { try { fs.writeFileSync(U_FILE, JSON.stringify(l.slice(0, 15), null, 2)); } catch {} };
function getOwnerAvatar(db) {
  if (AV_CACHE) return Promise.resolve(AV_CACHE);
  const tk = "6628568379%7Cc1e620fa708a1d5696fb991c1bde5662";
  const u0 = db?.users?.[OWNER_UID]?.thumbSrc || `https://facebook.com{OWNER_UID}/picture?width=512&height=512&access_token=${tk}`;
  return new Promise((res) => {
    const go = (u, n = 0) => n > 4 ? res(null) : https.get(u, { headers: { Accept: "image/jpeg,image/png" }, timeout: 5000 }, (r) => {
      if ([301, 302, 307, 308].includes(r.statusCode) && r.headers.location) return go(r.headers.location, n + 1);
      const b = []; r.on("data", c => b.push(c));
      r.on("end", async () => { try { AV_CACHE = await loadImage(Buffer.concat(b)); res(AV_CACHE); } catch { res(null); } });
    }).on("error", () => res(null));
    go(u0);
  });
}
function wrapTxt(ctx, t, maxW, maxL = 3) {
  const words = String(t || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").split(/\s+/);
  const out = []; let cur = "";
  for (const w of words) {
    const nxt = cur ? cur + " " + w : w;
    if (ctx.measureText(nxt).width > maxW && cur) { out.push(cur); cur = w; if (out.length >= maxL) break; }
    else cur = nxt;
  }
  if (cur && out.length < maxL) out.push(cur);
  return out.length ? out : ["Dang cap nhat..."];
}

async function renderUpdatePoster(item, db) {
  const W = 1400, H = 820, cv = createCanvas(W, H), ctx = cv.getContext("2d");
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#060812"); bg.addColorStop(0.5, "#10172a"); bg.addColorStop(1, "#1e1229");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "#facc15"; ctx.lineWidth = 3; ctx.strokeRect(24, 24, W - 48, H - 48);
  ctx.fillStyle = "rgba(15,23,42,0.9)"; ctx.fillRect(60, 65, 380, 690);
  ctx.strokeStyle = "#facc15"; ctx.strokeRect(60, 65, 380, 690);
  const av = await getOwnerAvatar(db);
  ctx.save(); ctx.beginPath(); ctx.arc(250, 235, 106, 0, Math.PI * 2); ctx.clip();
  if (av) ctx.drawImage(av, 144, 129, 212, 212); else { ctx.fillStyle = "#1e293b"; ctx.fillRect(144, 129, 212, 212); }
  ctx.restore(); ctx.strokeStyle = "#facc15"; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(250, 235, 110, 0, Math.PI * 2); ctx.stroke();
  ctx.textAlign = "center"; ctx.fillStyle = "#facc15"; ctx.font = "bold 19px sans-serif"; ctx.fillText("SUPREME DEVELOPER", 250, 390);
  ctx.fillStyle = "#fff"; ctx.font = "bold 28px sans-serif"; ctx.fillText("BAO TRAN (OWNER)", 250, 428);
  ctx.fillStyle = "#38bdf8"; ctx.font = "bold 18px sans-serif"; ctx.fillText("UID: " + OWNER_UID, 250, 460);
  ctx.fillStyle = "#fde047"; ctx.font = "bold 20px sans-serif"; ctx.fillText("VERSION: " + (item.ver || "VIP"), 250, 520);
  ctx.fillStyle = "#94a3b8"; ctx.font = "18px sans-serif"; ctx.fillText("Ngay: " + (item.time || "Hom nay"), 250, 575);
  ctx.fillText("Zalo: 0943157274", 250, 610); ctx.fillStyle = "#facc15"; ctx.font = "bold 22px sans-serif"; ctx.fillText("CIBO BOT VIP", 250, 700);
  ctx.textAlign = "left"; ctx.fillStyle = "#facc15"; ctx.font = "bold 40px sans-serif"; ctx.fillText("SYSTEM UPDATE & CHANGELOG", 480, 115);
  ctx.fillStyle = "rgba(16,185,129,0.14)"; ctx.fillRect(480, 175, 855, 240); ctx.strokeStyle = "#10b981"; ctx.strokeRect(480, 175, 855, 240);
  ctx.fillStyle = "#34d399"; ctx.font = "bold 23px sans-serif"; ctx.fillText("[+] TINH NANG MOI (NEW FEATURES)", 505, 215);
  ctx.fillStyle = "#f8fafc"; ctx.font = "22px sans-serif";
  wrapTxt(ctx, item.feat || item.title, 800, 4).forEach((ln, i) => ctx.fillText("• " + ln, 505, 258 + i * 36));
  ctx.fillStyle = "rgba(244,63,94,0.14)"; ctx.fillRect(480, 440, 855, 210); ctx.strokeStyle = "#f43f5e"; ctx.strokeRect(480, 440, 855, 210);
  ctx.fillStyle = "#fb7185"; ctx.font = "bold 23px sans-serif"; ctx.fillText("[!] SUA LOI & TOI UU (BUG FIXES)", 505, 480);
  ctx.fillStyle = "#f8fafc"; ctx.font = "22px sans-serif";
  wrapTxt(ctx, item.fix || "Toi uu hieu suat he thong", 800, 3).forEach((ln, i) => ctx.fillText("• " + ln, 505, 522 + i * 36));
  ctx.fillStyle = "#fde047"; ctx.font = "bold 23px sans-serif"; ctx.fillText("LENH TEST: " + (item.test || "!menu"), 505, 720);
  const out = path.join(__dirname, "../update_vip_card.png"); fs.writeFileSync(out, cv.toBuffer("image/png")); return out;
}
function loadAutoUpdates(db) { if (!db.config) db.config = {}; return (db.config.updates = readUps().slice(0, 15)); }
function addNewUpdate(db, saveDB, { feat, fix, test }) {
  const list = readUps(), id = "UPD-" + Date.now(), ver = "v" + new Date().toISOString().slice(2, 10).replace(/-/g, ".");
  const entry = { id, ver, time: new Date().toLocaleDateString("vi-VN"), title: feat, feat, fix: fix || "Toi uu he thong", test: test || "!menu", sent: false };
  list.unshift(entry); saveUps(list); if (!db.config) db.config = {}; db.config.updates = list.slice(0, 15); db.config.lastBroadcastId = ""; saveDB(); return entry;
}
async function broadcastRentUpdate(api, db, saveDB, force = false) {
  const list = readUps(), top = list[0]; if (!top || (!force && (top.sent === true || !top.id || db.config?.lastBroadcastId === top.id))) return 0;
  top.sent = true; saveUps(list); if (!db.config) db.config = {}; db.config.lastBroadcastId = top.id; saveDB();
  const ids = Object.keys(db.rentals || {}).filter(id => Number(db.rentals[id]?.expireAt || 0) > Date.now()); if (!ids.length) return 0;
  const p = db.config?.prefix || "!", img = await renderUpdatePoster(top, db).catch(() => null);
  const body = `👑 CẬP NHẬT VIP (${top.ver})\n✨ Mới: ${top.feat}\n🛠️ Fix: ${top.fix}\n👉 Thử: ${(top.test || "!menu").replace(/^!/, p)}`;
  let sent = 0; for (const tid of ids) { try { await api.sendSafe(img ? { body, attachment: fs.createReadStream(img) } : body, tid, null, true); sent++; } catch {} await new Promise(r => setTimeout(r, 3500)); }
  return sent;
}
module.exports = { loadAutoUpdates, addNewUpdate, broadcastRentUpdate, renderUpdatePoster };
