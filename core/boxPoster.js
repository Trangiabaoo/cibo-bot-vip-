const { ensureThreadInfo } = require("./boxFix");
const { createCanvas, loadImage } = require("canvas");
const axios = require("axios");
const fs = require("fs");
const path = require("path");
const moment = require("moment-timezone");

const THEMES = {
  neon: { name: "NEON CYBERPUNK", bg1: "#050714", bg2: "#0f173a", p1: "#00f3ff", p2: "#b829ff", gold: "#ffd700", card: "rgba(12, 20, 48, 0.88)" },
  hoangkim: { name: "HOÀNG KIM ĐẾ VƯƠNG", bg1: "#120b03", bg2: "#291a07", p1: "#ffd700", p2: "#ff8c00", gold: "#fff2a6", card: "rgba(38, 24, 9, 0.90)" },
  galaxy: { name: "VŨ TRỤ HUYỀN ẢO", bg1: "#080317", bg2: "#1d0c42", p1: "#ff4ecd", p2: "#4deeea", gold: "#ffe066", card: "rgba(24, 11, 56, 0.88)" },
  huyetma: { name: "HUYẾT MA ĐẠO", bg1: "#140205", bg2: "#2e060d", p1: "#ff1e42", p2: "#ff7b00", gold: "#ffd166", card: "rgba(40, 7, 13, 0.90)" },
  ngocbich: { name: "NGỌC BÍCH TIÊN CẢNH", bg1: "#021411", bg2: "#072e28", p1: "#00ffa3", p2: "#00c3ff", gold: "#ffe66d", card: "rgba(7, 40, 35, 0.88)" }
};
function getCookieHeader() {
  for (const f of ["appstate.json", "fbstate.json"]) {
    const p = path.join(__dirname, "..", f);
    if (fs.existsSync(p)) {
      try {
        const data = JSON.parse(fs.readFileSync(p, "utf8"));
        if (Array.isArray(data)) return data.map(c => `${c.key || c.name}=${c.value}`).join("; ");
      } catch (e) {}
    }
  }
  return "";
}

async function fetchRealAvatar(uid, thumbSrc, cookie) {
  const urls = [];
  if (thumbSrc && /^https?:\/\//.test(thumbSrc) && !thumbSrc.includes("static.xx.fbcdn.net/rsrc.php")) {
    urls.push(thumbSrc);
  }
  urls.push(`https://facebook.com{uid}/picture?width=512&height=512&access_token=6628568379%7Cc1e620fa708a1d5696fb991c1bde5662`);
  urls.push(`https://facebook.com{uid}/picture?type=large&redirect=true&width=500&height=500`);

  for (const url of urls) {
    for (let retry = 0; retry < 2; retry++) {
      try {
        const res = await axios.get(url, {
          responseType: "arraybuffer",
          timeout: 12000,
          maxRedirects: 5,
          headers: {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/125.0.0.0 Safari/537.36",
            ...(cookie ? { Cookie: cookie } : {})
          }
        });
        const ctype = String(res.headers["content-type"] || "");
        if (ctype.includes("image") && res.data && res.data.byteLength > 1000) {
          return await loadImage(Buffer.from(res.data));
        }
      } catch (e) {}
    }
  }
  return null;
}
async function collectAllMembers(api, ti) {
  const pIDs = (ti.participantIDs || []).map(String);
  const rawUsers = Array.isArray(ti.userInfo) ? ti.userInfo : [];
  const nicks = ti.nicknames || {};
  const userMap = new Map();

  for (const u of rawUsers) userMap.set(String(u.id), u);
  const missing = pIDs.filter(id => !userMap.has(id) || !userMap.get(id).thumbSrc);

  if (missing.length > 0 && api && typeof api.getUserInfo === "function") {
    for (let i = 0; i < missing.length; i += 40) {
      const chunk = missing.slice(i, i + 40);
      try {
        const info = await new Promise((res) => api.getUserInfo(chunk, (e, d) => res(e ? {} : (d || {}))));
        for (const id of chunk) {
          if (info[id]) {
            const old = userMap.get(id) || { id };
            userMap.set(id, { ...old, id, name: info[id].name || old.name, thumbSrc: info[id].thumbSrc || old.thumbSrc });
          }
        }
      } catch (e) {}
    }
  }

  for (const id of pIDs) if (!userMap.has(id)) userMap.set(id, { id, name: "Thành viên" });

  return Array.from(userMap.values()).map(u => {
    const id = String(u.id);
    const displayName = (nicks[id] && nicks[id].trim()) ? nicks[id].trim() : (u.name || "Thành viên");
    return { id, name: displayName, thumbSrc: u.thumbSrc || "" };
  });
}

async function loadAvatarsBatch(members) {
  const cookie = getCookieHeader();
  const avMap = new Map();
  for (let i = 0; i < members.length; i += 16) {
    const batch = members.slice(i, i + 16);
    await Promise.all(batch.map(async m => {
      avMap.set(m.id, await fetchRealAvatar(m.id, m.thumbSrc, cookie));
    }));
  }
  return avMap;
}
function chamferBox(ctx, x, y, w, h, cut, fill, stroke, lw = 2) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x + cut, y);
  ctx.lineTo(x + w - cut, y);
  ctx.lineTo(x + w, y + cut);
  ctx.lineTo(x + w, y + h - cut);
  ctx.lineTo(x + w - cut, y + h);
  ctx.lineTo(x + cut, y + h);
  ctx.lineTo(x, y + h - cut);
  ctx.lineTo(x, y + cut);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  ctx.restore();
}

function fitStr(ctx, str, maxW) {
  let s = String(str || "Thành viên");
  if (ctx.measureText(s).width <= maxW) return s;
  while (s.length > 1 && ctx.measureText(s + "…").width > maxW) s = s.slice(0, -1);
  return s + "…";
}

function drawCircleAvatar(ctx, img, cx, cy, r, ring1, ring2, name) {
  ctx.save();
  ctx.shadowColor = ring1;
  ctx.shadowBlur = 20;
  const rg = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  rg.addColorStop(0, ring1);
  rg.addColorStop(1, ring2 || ring1);
  ctx.beginPath();
  ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
  ctx.strokeStyle = rg;
  ctx.lineWidth = 4.5;
  ctx.stroke();
  ctx.shadowBlur = 0;

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  if (img) {
    const s = Math.min(img.width, img.height);
    ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, cx - r, cy - r, r * 2, r * 2);
  } else {
    const bg = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    bg.addColorStop(0, "#1e293b");
    bg.addColorStop(1, "#0f172a");
    ctx.fillStyle = bg;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.fillStyle = ring1;
    ctx.font = `bold ${Math.round(r * 0.6)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const ini = (name || "TV").trim().split(/\s+/).slice(-2).map(w => w[0] || "").join("").toUpperCase() || "TV";
    ctx.fillText(ini, cx, cy);
  }
  ctx.restore();
}
function renderHorizontal(ti, all, avMap, th) {
  const adminSet = new Set((ti.adminIDs || []).map(a => String(typeof a === "object" ? a.id : a)));
  let owner = all.find(m => m.id === "100048899777855") || all.find(m => adminSet.has(m.id)) || all[0];
  const admins = all.filter(m => m.id !== owner?.id && adminSet.has(m.id));
  const members = all.filter(m => m.id !== owner?.id && !adminSet.has(m.id));

  const W = 2400;
  const headerH = 295;
  const ownerH = 350;
  const adminCols = Math.min(Math.max(admins.length, 1), 8);
  const adminRows = admins.length ? Math.ceil(admins.length / adminCols) : 0;
  const adminH = admins.length ? (95 + adminRows * 225) : 0;

  const memCols = members.length <= 36 ? 12 : (members.length <= 84 ? 14 : 16);
  const memRows = members.length ? Math.ceil(members.length / memCols) : 1;
  const memRowH = 172;
  const memH = 110 + memRows * memRowH + 40;
  const footerH = 95;
  const H = Math.max(1350, headerH + ownerH + adminH + memH + footerH);

  const cv = createCanvas(W, H);
  const ctx = cv.getContext("2d");

  const bg = ctx.createRadialGradient(W / 2, 240, 120, W / 2, H / 2, Math.max(W, H) * 0.85);
  bg.addColorStop(0, th.bg2);
  bg.addColorStop(1, th.bg1);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = "rgba(255,255,255,0.035)";
  ctx.lineWidth = 1;
  for (let gx = 0; gx < W; gx += 60) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke(); }
  for (let gy = 0; gy < H; gy += 60) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }

  chamferBox(ctx, 34, 34, W - 68, H - 68, 36, null, th.p1, 4);
  chamferBox(ctx, 50, 50, W - 100, H - 100, 26, null, th.p2, 2);
  const title = (ti.threadName || "CỘNG ĐỒNG MESSENGER VIP").toUpperCase();
  ctx.save();
  ctx.textAlign = "center";
  ctx.shadowColor = th.p1;
  ctx.shadowBlur = 32;
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 76px sans-serif";
  ctx.fillText(fitStr(ctx, title, W - 260), W / 2, 138);
  ctx.restore();

  const pills = [
    `TỔNG THÀNH VIÊN: ${all.length}`,
    `OWNER & QTV: ${(owner ? 1 : 0) + admins.length}`,
    `THÀNH VIÊN: ${members.length}`,
    `THEME: ${th.name}`
  ];
  const pw = 440, pg = 26, spx = (W - (pw * 4 + pg * 3)) / 2;
  pills.forEach((txt, i) => {
    const px = spx + i * (pw + pg);
    chamferBox(ctx, px, 178, pw, 58, 14, th.card, i === 0 ? th.gold : th.p1, 2);
    ctx.fillStyle = i === 0 ? th.gold : "#ffffff";
    ctx.font = "bold 24px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(txt, px + pw / 2, 215);
  });

  let curY = headerH;
  if (owner) {
    chamferBox(ctx, 560, curY, W - 1120, 305, 28, th.card, th.gold, 3.5);
    ctx.fillStyle = th.gold;
    ctx.font = "bold 26px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("👑  SUPREME OWNER  👑", W / 2, curY + 42);

    drawCircleAvatar(ctx, avMap.get(owner.id), W / 2, curY + 150, 86, th.gold, "#ff9900", owner.name);

    chamferBox(ctx, W / 2 - 100, curY + 220, 200, 34, 8, th.gold, "#ffffff", 1.5);
    ctx.fillStyle = "#0b0f19";
    ctx.font = "bold 20px sans-serif";
    ctx.fillText("★ OWNER ★", W / 2, curY + 244);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 31px sans-serif";
    ctx.fillText(fitStr(ctx, owner.name, 820), W / 2, curY + 286);
  }
  curY += ownerH;
  if (admins.length > 0) {
    chamferBox(ctx, 90, curY, W - 180, adminH - 25, 24, "rgba(10, 15, 36, 0.78)", th.p2, 2.5);
    ctx.fillStyle = th.p1;
    ctx.font = "bold 30px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`🛡️ BAN QUẢN TRỊ / QTV (${admins.length})`, W / 2, curY + 48);

    const cw = 245, ch = 200, ga = 26;
    for (let r = 0; r < adminRows; r++) {
      const row = admins.slice(r * adminCols, (r + 1) * adminCols);
      const rw = row.length * cw + (row.length - 1) * ga;
      const sx = (W - rw) / 2;
      const sy = curY + 74 + r * 220;

      row.forEach((adm, c) => {
        const cx = sx + c * (cw + ga) + cw / 2;
        chamferBox(ctx, sx + c * (cw + ga), sy, cw, ch, 16, th.card, th.p1, 2);
        drawCircleAvatar(ctx, avMap.get(adm.id), cx, sy + 70, 54, th.p1, th.p2, adm.name);

        chamferBox(ctx, cx - 68, sy + 115, 136, 25, 6, th.p2, null, 0);
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 16px sans-serif";
        ctx.fillText("ADMIN • QTV", cx, sy + 133);

        ctx.fillStyle = "#f8fafc";
        ctx.font = "bold 21px sans-serif";
        ctx.fillText(fitStr(ctx, adm.name, cw - 24), cx, sy + 174);
      });
    }
    curY += adminH;
  }

  chamferBox(ctx, 90, curY, W - 180, memH - 20, 24, "rgba(8, 12, 28, 0.74)", th.p1, 2);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 30px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`⚔️ ĐỘI HÌNH THÀNH VIÊN (${members.length})`, W / 2, curY + 50);

  const areaW = W - 240;
  const cellW = areaW / memCols;
  const avR = Math.min(48, Math.floor(cellW * 0.34));

  members.forEach((mem, idx) => {
    const r = Math.floor(idx / memCols);
    const c = idx % memCols;
    const inRow = (r === memRows - 1 && members.length % memCols !== 0) ? (members.length % memCols) : memCols;
    const rsx = (W - inRow * cellW) / 2;
    const cx = rsx + c * cellW + cellW / 2;
    const cy = curY + 138 + r * memRowH;

    drawCircleAvatar(ctx, avMap.get(mem.id), cx, cy, avR, th.p1, th.p2, mem.name);
    ctx.fillStyle = "#e2e8f0";
    ctx.font = "bold 18px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(fitStr(ctx, mem.name, cellW - 14), cx, cy + avR + 28);
  });

  const nowStr = moment().tz("Asia/Ho_Chi_Minh").format("DD/MM/YYYY • HH:mm");
  ctx.fillStyle = th.p1;
  ctx.font = "bold 25px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("⚡ CIBO BOT VIP • SUPREME EDITION", 96, H - 48);

  ctx.fillStyle = "#cbd5e1";
  ctx.font = "22px sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(`Ngày tạo: ${nowStr} (GMT+7)  |  100% Real Avatars (${all.length} TV)`, W - 96, H - 48);

  return cv.toBuffer("image/png");
}
function renderVertical(ti, all, avMap, th) {
  const adminSet = new Set((ti.adminIDs || []).map(a => String(typeof a === "object" ? a.id : a)));
  const W = 1200, cols = 4, rowH = 195, headerH = 220, footerH = 80;
  const rows = Math.max(1, Math.ceil(all.length / cols));
  const H = headerH + rows * rowH + footerH;
  const cv = createCanvas(W, H), ctx = cv.getContext("2d");

  ctx.fillStyle = th.bg1;
  ctx.fillRect(0, 0, W, H);
  chamferBox(ctx, 24, 24, W - 48, H - 48, 24, null, th.p1, 3);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 46px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(fitStr(ctx, (ti.threadName || "BOX VIP").toUpperCase(), W - 120), W / 2, 105);
  ctx.fillStyle = th.gold;
  ctx.font = "bold 24px sans-serif";
  ctx.fillText(`THÀNH VIÊN: ${all.length}  •  ${th.name}`, W / 2, 155);

  const cellW = (W - 100) / cols;
  all.forEach((m, i) => {
    const r = Math.floor(i / cols), c = i % cols;
    const cx = 50 + c * cellW + cellW / 2, cy = headerH + r * rowH + 70;
    const isAdm = adminSet.has(m.id);
    drawCircleAvatar(ctx, avMap.get(m.id), cx, cy, 48, isAdm ? th.gold : th.p1, th.p2, m.name);
    ctx.fillStyle = isAdm ? th.gold : "#ffffff";
    ctx.font = "bold 19px sans-serif";
    ctx.fillText(fitStr(ctx, m.name, cellW - 20), cx, cy + 78);
  });

  ctx.fillStyle = th.p1;
  ctx.font = "bold 20px sans-serif";
  ctx.fillText("CIBO BOT VIP • SUPREME EDITION", W / 2, H - 38);
  return cv.toBuffer("image/png");
}

async function renderBoxPoster({ api, ti, threadID, group, botID, mode = "ngang", themeKey = "neon" }) {
  ti = await ensureThreadInfo(api, ti, threadID, group, botID);
  const th = THEMES[themeKey] || THEMES.neon;
  const all = await collectAllMembers(api, ti);
  const avMap = await loadAvatarsBatch(all);
  if (mode === "doc") return renderVertical(ti, all, avMap, th);
  return renderHorizontal(ti, all, avMap, th);
}

module.exports = { renderBoxPoster, THEMES };
