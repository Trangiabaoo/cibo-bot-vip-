const { createCanvas, loadImage } = require("canvas");
const axios = require("axios");
const { getDB } = require("./database");

const THEMES = {
  neon: { name: "NEON CYBERPUNK", bg: ["#070514", "#150a36", "#06182c"], p: "#00f5d4", s: "#9b5de5", glow: "rgba(0,245,212,0.55)" },
  hoangkim: { name: "HOÀNG KIM ĐẾ VƯƠNG", bg: ["#0d0904", "#261a08", "#0f0b05"], p: "#ffd166", s: "#f77f00", glow: "rgba(255,209,102,0.6)" },
  galaxy: { name: "VŨ TRỤ GALAXY", bg: ["#04030f", "#140c38", "#1d1147"], p: "#c77dff", s: "#4cc9f0", glow: "rgba(199,125,255,0.55)" },
  huyetma: { name: "HUYẾT MA RỰC LỬA", bg: ["#0c0204", "#2b060c", "#120306"], p: "#ff2a55", s: "#ff9e00", glow: "rgba(255,42,85,0.6)" },
  ngocbich: { name: "NGỌC BÍCH TIÊN CẢNH", bg: ["#03120e", "#082e24", "#041712"], p: "#2ec4b6", s: "#cbf3f0", glow: "rgba(46,196,182,0.55)" }
};

async function fetchAvt(uid, thumb) {
  const g1 = "https://facebook.com" + uid + "/picture?width=512&height=512&access_token=6628568379%7Cc1e620fa708a1d5696fb991c1bde5662";
  const g2 = "https://facebook.com" + uid + "/picture?type=large";
  for (const u of [g1, thumb, g2].filter(Boolean)) {
    try {
      const res = await axios.get(u, { responseType: "arraybuffer", timeout: 8000, headers: { "User-Agent": "Mozilla/5.0" } });
      const img = await loadImage(Buffer.from(res.data));
      if (img && img.width > 20) return img;
    } catch {}
  }
  return null;
}

const toArr = v => Array.isArray(v) ? v : (v && typeof v === "object" ? Object.keys(v) : []);
const badN = (n, id) => !n || n === "Đạo Hữu" || n === "Thành viên" || String(n) === String(id);
const cleanTitle = s => String(s || "").normalize("NFKD").replace(/[^\x20-\x7E\u00C0-\u1EF9]/g, "").replace(/\s+/g, " ").trim();

async function renderBoxPoster({ api, ti, threadID, group, botID, mode, themeKey }) {
  const db = getDB(), th = THEMES[themeKey] || THEMES.neon;
  const isVert = mode === "doc", OWNER_ID = "100048899777855";
  const admins = new Set([...toArr(group?.qtvList), ...toArr(group?.admins), ...((ti?.adminIDs || []).map(x => String(x.id || x)))].map(String));
  const uMap = Object.fromEntries((ti?.userInfo || []).map(u => [String(u.id), { name: u.name, thumb: u.thumbSrc }]));
  const rawSet = new Set([...(ti?.participantIDs || []), ...Object.keys(uMap), ...Object.keys(group?.interact?.users || {}), ...admins].map(String));
  rawSet.delete(String(botID)); rawSet.delete("");
  const rawIDs = [...rawSet];

  for (let i = 0; i < rawIDs.length; i += 40) {
    try {
      const inf = await new Promise(r => api.getUserInfo(rawIDs.slice(i, i + 40), (e, d) => r(e ? {} : (d || {}))));
      for (const [id, v] of Object.entries(inf)) uMap[id] = { name: v?.name || uMap[id]?.name, thumb: v?.thumbSrc || uMap[id]?.thumb };
    } catch {}
  }
  const getName = id => id === OWNER_ID ? "Bảo Trần" : ((!badN(uMap[id]?.name, id) && uMap[id].name) || (!badN(group?.interact?.names?.[id], id) && group.interact.names[id]) || (!badN(db.users?.[id]?.name, id) && db.users[id].name) || ti?.nicknames?.[id] || `TV_${id.slice(-4)}`);
  const members = rawIDs.map(id => ({ id, name: cleanTitle(getName(id)) || `TV_${id.slice(-4)}`, role: id === OWNER_ID ? 0 : admins.has(id) ? 1 : 2, thumb: uMap[id]?.thumb || "" })).sort((a, b) => a.role - b.role);
  const rawBox = ti?.name || ti?.threadName || db.rentals?.[threadID]?.boxName || group?.name || "";
  const boxTitle = cleanTitle(rawBox) || `BOX ${threadID}`;
  const avts = new Array(members.length).fill(null);
  for (let i = 0; i < members.length; i += 20) {
    const chunk = await Promise.all(members.slice(i, i + 20).map(m => fetchAvt(m.id, m.thumb)));
    chunk.forEach((img, j) => { avts[i + j] = img; });
  }

  const n = Math.max(1, members.length), W = isVert ? 1600 : 2500;
  const cols = isVert ? Math.max(4, Math.min(8, Math.ceil(Math.sqrt(n * 0.65)))) : Math.max(6, Math.min(12, Math.ceil(Math.sqrt(n * 1.5))));
  const rows = Math.ceil(n / cols), areaW = W - 140, cellW = areaW / cols, cellH = Math.max(145, Math.min(225, cellW * 1.15));
  const H = Math.max(isVert ? 2200 : 1450, 230 + rows * cellH + 150);
  const cv = createCanvas(W, H), ctx = cv.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, th.bg[0]); g.addColorStop(0.5, th.bg[1]); g.addColorStop(1, th.bg[2]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 180; i++) { ctx.beginPath(); ctx.arc(Math.random() * W, Math.random() * H, Math.random() * 2.5 + 0.5, 0, Math.PI * 2); ctx.fillStyle = i % 2 ? th.p + "55" : th.s + "44"; ctx.fill(); }
  ctx.strokeStyle = th.p; ctx.lineWidth = 8; ctx.strokeRect(26, 26, W - 52, H - 52);
  ctx.strokeStyle = th.s + "88"; ctx.lineWidth = 2; ctx.strokeRect(42, 42, W - 84, H - 84);

  ctx.textAlign = "center"; ctx.fillStyle = th.p; ctx.font = "bold 54px Sans";
  ctx.fillText(boxTitle.toUpperCase().slice(0, 40), W / 2, 112);
  ctx.fillStyle = "#ffffff"; ctx.font = "bold 28px Sans";
  ctx.fillText(`THÀNH VIÊN: ${members.length}  •  QUẢN TRỊ VIÊN: ${admins.size}  •  ${th.name}`, W / 2, 162);

  const rad = Math.max(26, Math.min(cellW * 0.34, cellH * 0.32)), maxChars = Math.max(10, Math.floor(cellW / 11));
  for (let i = 0; i < members.length; i++) {
    const r = Math.floor(i / cols), c = i % cols, m = members[i];
    const rowCount = r === rows - 1 ? n - r * cols : cols;
    const cx = 70 + (areaW - rowCount * cellW) / 2 + c * cellW + cellW / 2, cy = 220 + r * cellH + rad + 10;
    ctx.save(); ctx.shadowColor = m.role === 0 ? "#ffd166" : m.role === 1 ? th.p : th.glow; ctx.shadowBlur = m.role < 2 ? 22 : 10;
    ctx.beginPath(); ctx.arc(cx, cy, rad + 5, 0, Math.PI * 2); ctx.fillStyle = m.role === 0 ? "#ffd166" : m.role === 1 ? th.p : th.s; ctx.fill(); ctx.restore();
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.clip();
    if (avts[i]) ctx.drawImage(avts[i], cx - rad, cy - rad, rad * 2, rad * 2);
    else { ctx.fillStyle = "#1f2438"; ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2); ctx.fillStyle = "#fff"; ctx.font = `bold ${Math.floor(rad * 0.7)}px Sans`; ctx.fillText(m.name.slice(0, 2).toUpperCase(), cx, cy + rad * 0.25); }
    ctx.restore();
    const tag = m.role === 0 ? "[OWNER] " : m.role === 1 ? "[QTV] " : "";
    ctx.fillStyle = m.role === 0 ? "#ffd166" : m.role === 1 ? th.p : "#f8fafc";
    ctx.font = `bold ${Math.max(12, Math.min(16, Math.floor(cellW * 0.095)))}px Sans`;
    ctx.fillText((tag + m.name).slice(0, maxChars), cx, cy + rad + 24);
  }
  ctx.fillStyle = th.p; ctx.font = "bold 32px Sans"; ctx.fillText("CIBO BOT VIP • SUPREME EDITION", W / 2, H - 82);
  ctx.fillStyle = "#e2e8f0"; ctx.font = "24px Sans"; ctx.fillText("Thuê Bot VIP Siêu Mượt (35k/tháng • 100k/3 tháng) — Liên hệ Zalo Owner: 0943157274", W / 2, H - 44);
  return cv.toBuffer("image/png");
}
module.exports = { renderBoxPoster, THEMES };
