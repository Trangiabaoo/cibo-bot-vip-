function drawAvatar(ctx, img, x, y, r, c1, c2, name) {
  ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.closePath(); ctx.clip();
  if (img) ctx.drawImage(img, x - r, y - r, r * 2, r * 2);
  else {
    const g = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
    g.addColorStop(0, c1 || "#1e293b"); g.addColorStop(1, c2 || "#0f172a");
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.fillStyle = "#fff"; ctx.font = "bold " + Math.round(r * 0.75) + "px sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(String(name || "?").trim().charAt(0).toUpperCase(), x, y);
  }
  ctx.restore();
  const rg = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  rg.addColorStop(0, c1 || "#facc15"); rg.addColorStop(1, c2 || c1 || "#38bdf8");
  ctx.strokeStyle = rg; ctx.lineWidth = Math.max(3, r * 0.09);
  ctx.beginPath(); ctx.arc(x, y, r + 2, 0, Math.PI * 2); ctx.stroke();
}
function fitStr(ctx,str,maxW){let s=String(str||"");while(s.length>1&&ctx.measureText(s).width>maxW)s=s.slice(0,-1);return s!==String(str||"")?s+"…":s;}
const { createCanvas, loadImage } = require("canvas");
const https = require("https");
const http = require("http");
const moment = require("moment-timezone");
const { getDB, saveDB } = require("./database");

const THEMES = {
  neon: { name: "NEON CYBERPUNK", bg1: "#050714", bg2: "#0f173a", p1: "#00f3ff", p2: "#b829ff", gold: "#ffd700", card: "rgba(12, 20, 48, 0.88)" },
  hoangkim: { name: "HOÀNG KIM ĐẾ VƯƠNG", bg1: "#120b03", bg2: "#291a07", p1: "#ffd700", p2: "#ff8c00", gold: "#fff2a6", card: "rgba(38, 24, 9, 0.90)" },
  galaxy: { name: "VŨ TRỤ HUYỀN ẢO", bg1: "#080317", bg2: "#1d0c42", p1: "#ff4ecd", p2: "#4deeea", gold: "#ffe066", card: "rgba(24, 11, 56, 0.88)" },
  huyetma: { name: "HUYẾT MA ĐẠO", bg1: "#140205", bg2: "#2e060d", p1: "#ff1e42", p2: "#ff7b00", gold: "#ffd166", card: "rgba(40, 7, 13, 0.90)" },
  ngocbich: { name: "NGỌC BÍCH TIÊN CẢNH", bg1: "#021411", bg2: "#072e28", p1: "#00ffa3", p2: "#00c3ff", gold: "#ffe66d", card: "rgba(7, 40, 35, 0.88)" }
};

function fetchBuffer(url, depth = 0) {
  return new Promise(resolve => {
    if (!url || depth > 5) return resolve(null);
    const lib = url.startsWith("https") ? https : http;
    const req = lib.get(url, {
      timeout: 8000,
      headers: {
        "User-Agent": "Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36",
        "Accept": "image/jpeg,image/png,image/*;q=0.5"
      }
    }, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        return resolve(fetchBuffer(new URL(res.headers.location, url).toString(), depth + 1));
      }
      if (res.statusCode !== 200 || !/^image\//i.test(String(res.headers["content-type"] || ""))) { res.resume(); return resolve(null); }
      const chunks = []; let size = 0;
      res.on("data", c => {
        size += c.length;
        if (size > 8 * 1024 * 1024) { req.destroy(); return; }
        chunks.push(c);
      });
      res.on("end", () => resolve(size ? Buffer.concat(chunks) : null));
      res.on("error", () => resolve(null));
    });
    req.on("timeout", () => { req.destroy(); resolve(null); });
    req.on("error", () => resolve(null));
  });
}

async function downloadAvatar(thumbSrc, uid) {
  const urls = [...new Set([thumbSrc, uid ? `https://graph.facebook.com/${uid}/picture?type=large` : "", uid ? `https://www.facebook.com/profile/picture?profile_id=${uid}` : ""].filter(x => x && /^https?:\/\//.test(x)))];
  for (const url of urls) {
    try { const buf = await fetchBuffer(url); if (buf && buf.length > 800) { const img = await loadImage(buf); if (img && img.width > 20 && img.height > 20) return img; } } catch {}
  }
  return null;
}
const toArr = v => Array.isArray(v) ? v : (v && typeof v === "object" ? Object.keys(v) : []);
const idsOf = value => {
  const out = [];
  const add = v => { const id = String(v ?? "").trim(); if (/^\d{6,}$/.test(id)) out.push(id); };
  if (Array.isArray(value)) {
    for (const item of value) {
      if (item && typeof item === "object") add(item.id || item.userID || item.userFbId || item.uid || item.participantID);
      else add(item);
    }
  } else if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) {
      if (/^\d{6,}$/.test(key)) add(key);
      if (item && typeof item === "object") add(item.id || item.userID || item.userFbId || item.uid || item.participantID);
      else if (typeof item === "string") add(item);
    }
  } else add(value);
  return [...new Set(out)];
};
const cleanTxt = s => String(s || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7E\u00C0-\u1EF9]/g, "").replace(/\s+/g, " ").trim();

async function buildBoxData({ api, ti, threadID, group, botID }) {
  const db = getDB(), g = group || db.groups?.[threadID] || {}, base = ti || {};
  const OWNER_IDS = new Set([...(Array.isArray(db.config?.owners) ? db.config.owners.map(String) : Object.keys(db.config?.owners || {})), "100048899777855"]);
  if (!db.users) db.users = {};

  // The live roster returned for this exact thread is the only source of members.
  // Global user caches and other boxes may enrich a matching UID, never add a UID.
  const infoRows = Array.isArray(base.userInfo) ? base.userInfo
    : (base.userInfo && typeof base.userInfo === "object"
      ? Object.entries(base.userInfo).map(([id, u]) => ({ id, ...(u || {}) })) : []);
  const rosterIDs = [...new Set([
    ...idsOf(base.participantIDs), ...idsOf(base.participants), ...idsOf(base.members),
    ...idsOf(base.userInfo), ...idsOf(base.participantInfo), ...idsOf(base.participantList)
  ].map(String))].filter(id => id.length >= 6 && /^[0-9]+$/.test(id) && id !== String(botID || ""));
  if (!rosterIDs.length) throw new Error("Roster của box hiện tại không có dữ liệu xác thực; từ chối ghép thành viên từ box khác.");

  const rosterSet = new Set(rosterIDs);
  const idOf = a => String(a?.id || a?.userID || a || "").trim();
  const admins = new Set([
    ...toArr(g.qtvList), ...toArr(g.admins), ...toArr(g.adminIDs),
    ...idsOf(base.adminIDs), ...idsOf(base.admin_ids), ...idsOf(base.threadAdmins)
  ].map(idOf).filter(id => rosterSet.has(id)));
  const uMap = {};
  for (const u of infoRows) {
    const id = String(u.id || u.userID || u.userFbId || "");
    if (!rosterSet.has(id)) continue;
    if (u?.isAdmin || u?.admin || u?.type === "ADMIN") admins.add(id);
    const t = [u.thumbSrc, u.profilePicture, u.imageSrc, u.avatar, u.thumb, u.uri].find(x => typeof x === "string" && (x.startsWith("https://") || x.startsWith("http://"))) || "";
    uMap[id] = { name: u.name || u.fullName || u.firstName, thumb: t };
    if (t) { if (!db.users[id]) db.users[id] = {}; db.users[id].thumb = t; }
  }
  const rawIDs = rosterIDs;

  // Refresh profile data for every participant with a missing/known-bad avatar URL.
  // Existing valid URLs are retained to avoid unnecessary Messenger API calls.
  const needInfo = rawIDs.filter(id => {
    const t = uMap[id]?.thumb || db.users[id]?.thumb || "";
    return !t || /rsrc\.php/i.test(t);
  });
  if (needInfo.length > 0 && api?.getUserInfo) {
    for (let i = 0; i < needInfo.length; i += 20) {
      const batch = needInfo.slice(i, i + 20);
      try {
        const inf = await Promise.race([
          new Promise(res => {
            const ret = api.getUserInfo(batch, (err, d) => res(err ? {} : (d || {})));
            if (ret && typeof ret.then === "function") ret.then(d => res(d || {})).catch(() => res({}));
          }),
          new Promise(res => setTimeout(() => res({}), 5000))
        ]);
        for (const [id, v] of Object.entries(inf || {})) {
          const rawT = [v?.thumbSrc, v?.profilePicture, v?.imageSrc, v?.avatar, v?.thumb, v?.uri].find(x => typeof x === "string" && /^https?:\/\//.test(x));
          const t = rawT || uMap[id]?.thumb || db.users[id]?.thumb || ("https://graph.facebook.com/" + id + "/picture?type=large");
          uMap[id] = { name: v?.name || v?.fullName || uMap[id]?.name, thumb: t };
          if (t) { if (!db.users[id]) db.users[id] = {}; db.users[id].thumb = t; }
        }
      } catch {}
    }
  }
  try { saveDB(); } catch {}

  const all = rawIDs.map(id => ({
    id,
    name: cleanTxt(uMap[id]?.name || g.interact?.names?.[id] || g.members?.[id]?.name || db.users?.[id]?.name || base.nicknames?.[id] || (OWNER_IDS.has(id) ? "Owner" : "")) || `TV_${id.slice(-4)}`,
    isOwner: OWNER_IDS.has(id),
    isAdmin: admins.has(id),
    thumb: uMap[id]?.thumb || db.users[id]?.thumb || (id ? "https://graph.facebook.com/" + id + "/picture?type=large" : "")
  }));
  const rawTitle = base.name || base.threadName || db.rentals?.[threadID]?.boxName || g.name || "";
  const boxTitle = cleanTxt(rawTitle) || `BOX ${threadID}`;
  return { all, boxTitle };
}
function chamferBox(ctx, x, y, w, h, cut, fill, stroke, lw = 2) {
  ctx.save(); ctx.beginPath();
  ctx.moveTo(x + cut, y); ctx.lineTo(x + w - cut, y); ctx.lineTo(x + w, y + cut); ctx.lineTo(x + w, y + h - cut);
  ctx.lineTo(x + w - cut, y + h); ctx.lineTo(x + cut, y + h); ctx.lineTo(x, y + h - cut); ctx.lineTo(x, y + cut); ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  ctx.restore();
}

function renderHorizontal(boxTitle, all, avMap, th) {
  const owners = all.filter(m => m.isOwner);
  const admins = all.filter(m => !m.isOwner && m.isAdmin);
  const members = all.filter(m => !m.isOwner && !m.isAdmin);
  const headerH = 295, ownerRows = Math.ceil(owners.length / 6), ownerH = owners.length ? 95 + ownerRows * 145 : 80;
  const adminCols = Math.min(Math.max(admins.length, 1), 8);
  const adminRows = admins.length ? Math.ceil(admins.length / adminCols) : 0;
  const adminH = admins.length ? (95 + adminRows * 225) : 0;
  const memCols = Math.min(24, Math.max(12, Math.ceil(Math.max(1, members.length) / 8)));
  const memRows = members.length ? Math.ceil(members.length / memCols) : 1;
  const memRowH = 172, memH = 110 + memRows * memRowH + 40, footerH = 95;
  const H = Math.max(1350, headerH + ownerH + adminH + memH + footerH);\n  // Keep the requested horizontal format horizontal even for large boxes.\n  const W = Math.max(2400, H + 240);
  const cv = createCanvas(W, H), ctx = cv.getContext("2d");
  const bg = ctx.createRadialGradient(W / 2, 240, 120, W / 2, H / 2, Math.max(W, H) * 0.85);
  bg.addColorStop(0, th.bg2); bg.addColorStop(1, th.bg1); ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  chamferBox(ctx, 34, 34, W - 68, H - 68, 36, null, th.p1, 4);
  chamferBox(ctx, 50, 50, W - 100, H - 100, 26, null, th.p2, 2);
  ctx.save(); ctx.textAlign = "center"; ctx.shadowColor = th.p1; ctx.shadowBlur = 32;
  ctx.fillStyle = "#ffffff"; ctx.font = "bold 76px sans-serif";
  ctx.fillText(fitStr(ctx, boxTitle.toUpperCase(), W - 260), W / 2, 138); ctx.restore();
  const pills = [`TỔNG THÀNH VIÊN: ${all.length}`, `OWNER & QTV: ${owners.length + admins.length}`, `THÀNH VIÊN: ${members.length}`, `STYLE: ${th.name}`];
  const pw = 440, pg = 26, spx = (W - (pw * 4 + pg * 3)) / 2;
  pills.forEach((txt, i) => {
    const px = spx + i * (pw + pg);
    chamferBox(ctx, px, 178, pw, 58, 14, th.card, i === 0 ? th.gold : th.p1, 2);
    ctx.fillStyle = i === 0 ? th.gold : "#ffffff"; ctx.font = "bold 24px sans-serif"; ctx.textAlign = "center";
    ctx.fillText(txt, px + pw / 2, 215);
  });
  let curY = headerH;
  if (owners.length) {
    chamferBox(ctx, 90, curY, W - 180, ownerH - 20, 28, th.card, th.gold, 3.5);
    ctx.fillStyle = th.gold; ctx.font = "bold 26px sans-serif"; ctx.textAlign = "center";
    ctx.fillText(`★ TẦNG 1 • OWNER (${owners.length}) ★`, W / 2, curY + 42);
    const ownerCols = Math.min(owners.length, 6), ownerCardW = Math.min(360, (W - 260) / ownerCols);
    const ownerGap = 24;
    owners.forEach((item, i) => {
      const row = Math.floor(i / ownerCols), col = i % ownerCols;
      const rowCount = Math.min(ownerCols, owners.length - row * ownerCols);
      const rowW = rowCount * ownerCardW + (rowCount - 1) * ownerGap;
      const x = (W - rowW) / 2 + col * (ownerCardW + ownerGap);
      const cx = x + ownerCardW / 2, cy = curY + 100 + row * 145;
      drawAvatar(ctx, avMap.get(item.id), cx, cy, 58, th.gold, "#ff9900", item.name);
      ctx.fillStyle = "#0b0f19"; ctx.font = "bold 17px sans-serif"; ctx.textAlign = "center";
      ctx.fillText("OWNER", cx, cy + 82);
      ctx.fillStyle = "#ffffff"; ctx.font = "bold 22px sans-serif";
      ctx.fillText(fitStr(ctx, item.name, ownerCardW - 20), cx, cy + 111);
    });
  }
  curY += ownerH;
  if (admins.length > 0) {
    chamferBox(ctx, 90, curY, W - 180, adminH - 25, 24, "rgba(10, 15, 36, 0.78)", th.p2, 2.5);
    ctx.fillStyle = th.p1; ctx.font = "bold 30px sans-serif"; ctx.textAlign = "center";
    ctx.fillText(`◆ TẦNG 2 • QUẢN TRỊ VIÊN (${admins.length})`, W / 2, curY + 48);
    const cw = 245, ch = 200, ga = 26;
    for (let r = 0; r < adminRows; r++) {
      const row = admins.slice(r * adminCols, (r + 1) * adminCols);
      const sx = (W - (row.length * cw + (row.length - 1) * ga)) / 2, sy = curY + 74 + r * 220;
      row.forEach((adm, c) => {
        const cx = sx + c * (cw + ga) + cw / 2;
        chamferBox(ctx, sx + c * (cw + ga), sy, cw, ch, 16, th.card, th.p1, 2);
        drawAvatar(ctx, avMap.get(adm.id), cx, sy + 70, 54, th.p1, th.p2, adm.name);
        chamferBox(ctx, cx - 76, sy + 115, 152, 25, 6, th.p2, null, 0);
        ctx.fillStyle = "#ffffff"; ctx.font = "bold 15px sans-serif"; ctx.fillText("QUẢN TRỊ VIÊN", cx, sy + 133);
        ctx.fillStyle = "#f8fafc"; ctx.font = "bold 21px sans-serif"; ctx.fillText(fitStr(ctx, adm.name, cw - 24), cx, sy + 174);
      });
    }
    curY += adminH;
  }
  chamferBox(ctx, 90, curY, W - 180, memH - 20, 24, "rgba(8, 12, 28, 0.74)", th.p1, 2);
  ctx.fillStyle = "#ffffff"; ctx.font = "bold 30px sans-serif"; ctx.textAlign = "center";
  ctx.fillText(`◆ TẦNG 3 • THÀNH VIÊN (${members.length})`, W / 2, curY + 50);
  const cellW = (W - 240) / memCols, avR = Math.min(48, Math.floor(cellW * 0.34));
  members.forEach((mem, idx) => {
    const r = Math.floor(idx / memCols), c = idx % memCols;
    const inRow = (r === memRows - 1 && members.length % memCols !== 0) ? (members.length % memCols) : memCols;
    const cx = (W - inRow * cellW) / 2 + c * cellW + cellW / 2, cy = curY + 138 + r * memRowH;
    drawAvatar(ctx, avMap.get(mem.id), cx, cy, avR, th.p1, th.p2, mem.name);
    ctx.fillStyle = "#e2e8f0"; ctx.font = "bold 18px sans-serif"; ctx.textAlign = "center";
    ctx.fillText(fitStr(ctx, mem.name, cellW - 14), cx, cy + avR + 28);
  });
  const nowStr = moment().tz("Asia/Ho_Chi_Minh").format("DD/MM/YYYY • HH:mm");
  ctx.fillStyle = th.p1; ctx.font = "bold 25px sans-serif"; ctx.textAlign = "left";
  ctx.fillText("★ CIBO BOT VIP • ẢNH THÀNH VIÊN BOX", 96, H - 48);
  ctx.fillStyle = "#cbd5e1"; ctx.font = "22px sans-serif"; ctx.textAlign = "right";
  ctx.fillText(`Ngày tạo: ${nowStr} (GMT+7)  |  Tổng: ${all.length} thành viên`, W - 96, H - 48);
  return cv.toBuffer("image/png");
}

function renderVertical(boxTitle, all, avMap, th) {
  const W = 1200, cols = 4, rowH = 195, headerH = 220, footerH = 80;
  const rows = Math.max(1, Math.ceil(all.length / cols)), H = headerH + rows * rowH + footerH;
  const cv = createCanvas(W, H), ctx = cv.getContext("2d");
  ctx.fillStyle = th.bg1; ctx.fillRect(0, 0, W, H);
  chamferBox(ctx, 24, 24, W - 48, H - 48, 24, null, th.p1, 3);
  ctx.fillStyle = "#ffffff"; ctx.font = "bold 46px sans-serif"; ctx.textAlign = "center";
  ctx.fillText(fitStr(ctx, boxTitle.toUpperCase(), W - 120), W / 2, 105);
  ctx.fillStyle = th.gold; ctx.font = "bold 24px sans-serif";
  ctx.fillText(`THÀNH VIÊN: ${all.length}  •  ${th.name}`, W / 2, 155);
  const cellW = (W - 100) / cols;
  all.forEach((m, i) => {
    const r = Math.floor(i / cols), c = i % cols, cx = 50 + c * cellW + cellW / 2, cy = headerH + r * rowH + 70;
    const isTop = m.isOwner || m.isAdmin;
    drawAvatar(ctx, avMap.get(m.id), cx, cy, 48, isTop ? th.gold : th.p1, th.p2, m.name);
    ctx.fillStyle = isTop ? th.gold : "#ffffff"; ctx.font = "bold 19px sans-serif";
    ctx.fillText(fitStr(ctx, m.name, cellW - 20), cx, cy + 78);
  });
  ctx.fillStyle = th.p1; ctx.font = "bold 20px sans-serif"; ctx.fillText("CIBO BOT VIP • ẢNH THÀNH VIÊN BOX", W / 2, H - 38);
  return cv.toBuffer("image/png");
}

function renderSquare(boxTitle, all, avMap, th) {
  const W = 1800, H = 1800, headerH = 230, footerH = 80;
  const cols = Math.max(1, Math.min(14, Math.ceil(Math.sqrt(Math.max(1, all.length) * 1.15))));
  const rows = Math.max(1, Math.ceil(all.length / cols));
  const rowH = (H - headerH - footerH) / rows, cellW = W / cols;
  const cv = createCanvas(W, H), ctx = cv.getContext("2d");
  const bg = ctx.createRadialGradient(W / 2, 160, 80, W / 2, H / 2, W);
  bg.addColorStop(0, th.bg2); bg.addColorStop(1, th.bg1);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  chamferBox(ctx, 28, 28, W - 56, H - 56, 30, null, th.p1, 4);
  ctx.textAlign = "center"; ctx.fillStyle = "#fff"; ctx.font = "bold 58px sans-serif";
  ctx.fillText(fitStr(ctx, boxTitle.toUpperCase(), W - 160), W / 2, 105);
  ctx.fillStyle = th.gold; ctx.font = "bold 25px sans-serif";
  ctx.fillText(`OWNER & QTV: ${all.filter(m => m.isOwner || m.isAdmin).length}  •  THÀNH VIÊN: ${all.filter(m => !m.isOwner && !m.isAdmin).length}  •  TỔNG: ${all.length}`, W / 2, 165);
  all.forEach((m, i) => {
    const r = Math.floor(i / cols), c = i % cols;
    const cx = c * cellW + cellW / 2, cy = headerH + r * rowH + rowH * 0.42;
    const radius = Math.max(16, Math.min(48, cellW * 0.27, rowH * 0.27));
    const c1 = m.isOwner ? th.gold : m.isAdmin ? th.p1 : "#64748b";
    const c2 = m.isOwner ? "#ff8c00" : m.isAdmin ? th.p2 : "#334155";
    drawAvatar(ctx, avMap.get(m.id), cx, cy, radius, c1, c2, m.name);
    ctx.fillStyle = c1; ctx.font = "bold 14px sans-serif";
    ctx.fillText(m.isOwner ? "OWNER" : m.isAdmin ? "QTV" : "MEMBER", cx, cy + radius + 20);
    ctx.fillStyle = "#f8fafc"; ctx.font = "bold 15px sans-serif";
    ctx.fillText(fitStr(ctx, m.name, cellW - 12), cx, cy + radius + 43);
  });
  ctx.fillStyle = th.p1; ctx.font = "bold 22px sans-serif";
  ctx.fillText("CIBO BOT VIP • BOX MEMBER POSTER", W / 2, H - 45);
  return cv.toBuffer("image/png");
}

const AVATAR_CACHE = new Map();
const AVATAR_CACHE_TTL = 10 * 60 * 1000;
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function getCachedAvatar(member) {
  const cacheKey = member.id + "|" + member.thumb;
  const old = AVATAR_CACHE.get(cacheKey);
  if (old && Date.now() - old.ts < AVATAR_CACHE_TTL && old.image) return old.image;
  const image = await downloadAvatar(member.thumb, member.id);
  // Cache only successful images. Failed downloads must be eligible for refresh/retry.
  if (image) AVATAR_CACHE.set(cacheKey, { ts: Date.now(), image });
  if (AVATAR_CACHE.size > 2000) {
    const cutoff = Date.now() - AVATAR_CACHE_TTL;
    for (const [key, value] of AVATAR_CACHE) if (value.ts < cutoff) AVATAR_CACHE.delete(key);
    while (AVATAR_CACHE.size > 2000) AVATAR_CACHE.delete(AVATAR_CACHE.keys().next().value);
  }
  return image;
}

async function renderBoxPoster({ api, ti, threadID, group, botID, mode = "ngang", themeKey = "neon" }) {
  const th = THEMES[themeKey] || THEMES.neon;
  // Refresh the current participant roster; avatar requests are limited to members
  // whose first image download failed, avoiding unnecessary account/API activity.
  const { all, boxTitle } = await buildBoxData({ api, ti, threadID, group, botID });
  if (!all.length) throw new Error("Không tìm thấy thành viên trong box.");
  const avMap = new Map();
  for (let i = 0; i < all.length; i += 6) {
    await Promise.all(all.slice(i, i + 6).map(async m => {
      const avatar = await getCachedAvatar(m);
      if (avatar) avMap.set(m.id, avatar);
    }));
    if (i + 6 < all.length) await sleep(300);
  }

  // Retry only missing avatars using the Messenger profile endpoint, in small batches.
  const missing = all.filter(m => !avMap.has(m.id));
  if (missing.length && api?.getUserInfo) {
    for (let i = 0; i < missing.length; i += 10) {
      const batch = missing.slice(i, i + 10);
      try {
        const info = await Promise.race([
          new Promise(resolve => {
            const ret = api.getUserInfo(batch.map(m => m.id), (err, data) => resolve(err ? {} : (data || {})));
            if (ret && typeof ret.then === "function") ret.then(data => resolve(data || {})).catch(() => resolve({}));
          }),
          new Promise(resolve => setTimeout(() => resolve({}), 6000))
        ]);
        for (const member of batch) {
          const profile = info?.[member.id] || {};
          const fresh = [profile.thumbSrc, profile.profilePicture, profile.imageSrc, profile.avatar, profile.thumb, profile.uri]
            .find(url => typeof url === "string" && (url.startsWith("https://") || url.startsWith("http://")));
          if (fresh) member.thumb = fresh;
          const avatar = await downloadAvatar(member.thumb, member.id);
          if (avatar) {
            avMap.set(member.id, avatar);
            AVATAR_CACHE.set(member.id + "|" + member.thumb, { ts: Date.now(), image: avatar });
          }
        }
      } catch (_) {}
      if (i + 10 < missing.length) await sleep(800);
    }
  }

  const stillMissing = all.filter(m => !avMap.has(m.id));
  if (stillMissing.length) {
    throw new Error(`Tải được ${all.length - stillMissing.length}/${all.length} avatar; còn ${stillMissing.length} avatar không truy cập được. Không xuất ảnh thiếu thành viên.`);
  }
  return mode === "doc" ? renderVertical(boxTitle, all, avMap, th) : mode === "vuong" ? renderSquare(boxTitle, all, avMap, th) : renderHorizontal(boxTitle, all, avMap, th);
}

module.exports = { renderBoxPoster, THEMES };
