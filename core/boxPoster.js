const { createCanvas, loadImage } = require("canvas");
const axios = require("axios");

const THEMES = {
  neon: { name: "NEON CYBERPUNK", bg: ["#070514", "#150a36", "#06182c"], p: "#00f5d4", s: "#9b5de5", glow: "rgba(0,245,212,0.55)" },
  hoangkim: { name: "HOÀNG KIM ĐẾ VƯƠNG", bg: ["#0d0904", "#261a08", "#0f0b05"], p: "#ffd166", s: "#f77f00", glow: "rgba(255,209,102,0.6)" },
  galaxy: { name: "VŨ TRỤ GALAXY", bg: ["#04030f", "#140c38", "#1d1147"], p: "#c77dff", s: "#4cc9f0", glow: "rgba(199,125,255,0.55)" },
  huyetma: { name: "HUYẾT MA RỰC LỬA", bg: ["#0c0204", "#2b060c", "#120306"], p: "#ff2a55", s: "#ff9e00", glow: "rgba(255,42,85,0.6)" },
  ngocbich: { name: "NGỌC BÍCH TIÊN CẢNH", bg: ["#03120e", "#082e24", "#041712"], p: "#2ec4b6", s: "#cbf3f0", glow: "rgba(46,196,182,0.55)" }
};

async function fetchAvt(uid, fallbackUrl) {
  const urls = [`https://facebook.com{uid}/picture?width=320&height=320&access_token=6628568379%7Cc1e620fa708a1d5696fb991c1bde5662`, fallbackUrl].filter(Boolean);
  for (const u of urls) {
    try {
      const res = await axios.get(u, { responseType: "arraybuffer", timeout: 8000 });
      if (res.data && res.data.length > 500) return await loadImage(Buffer.from(res.data));
    } catch {}
  }
  return null;
}

async function renderBoxPoster({ ti, botID, mode, themeKey }) {
  const th = THEMES[themeKey] || THEMES.neon;
  const isVert = mode === "doc";
  const W = isVert ? 1500 : 2400, H = isVert ? 2500 : 1450;
  const cv = createCanvas(W, H), ctx = cv.getContext("2d");

  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, th.bg[0]); g.addColorStop(0.5, th.bg[1]); g.addColorStop(1, th.bg[2]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

  for (let i = 0; i < 160; i++) {
    ctx.beginPath();
    ctx.arc(Math.random() * W, Math.random() * H, Math.random() * 2.6 + 0.5, 0, Math.PI * 2);
    ctx.fillStyle = i % 2 === 0 ? th.p + "55" : th.s + "44";
    ctx.fill();
  }
  ctx.strokeStyle = th.p; ctx.lineWidth = 8; ctx.strokeRect(26, 26, W - 52, H - 52);
  ctx.strokeStyle = th.s + "88"; ctx.lineWidth = 2; ctx.strokeRect(42, 42, W - 84, H - 84);

  const OWNER_ID = "100048899777855";
  const admins = new Set((ti?.adminIDs || []).map(x => String(x.id || x)));
  const uInfoMap = Object.fromEntries((ti?.userInfo || []).map(u => [String(u.id), u]));
  const rawIDs = (ti?.participantIDs || Object.keys(uInfoMap)).map(String).filter(id => id && id !== String(botID));
  const members = rawIDs.map(id => ({ id, role: id === OWNER_ID ? 0 : admins.has(id) ? 1 : 2, thumb: uInfoMap[id]?.thumbSrc || "" })).sort((a, b) => a.role - b.role);

  const avts = new Array(members.length).fill(null);
  for (let i = 0; i < members.length; i += 25) {
    const chunk = await Promise.all(members.slice(i, i + 25).map(m => fetchAvt(m.id, m.thumb)));
    chunk.forEach((img, j) => { avts[i + j] = img; });
  }

  ctx.textAlign = "center";
  ctx.fillStyle = th.p; ctx.font = "bold 54px Sans";
  ctx.fillText((ti?.threadName || "CỘNG ĐỒNG MESSENGER").toUpperCase().slice(0, 42), W / 2, 115);
  ctx.fillStyle = "#ffffff"; ctx.font = "bold 28px Sans";
  ctx.fillText(`🔥 TỔNG THÀNH VIÊN: ${members.length}  •  👑 QUẢN TRỊ VIÊN: ${admins.size}  •  ✨ ${th.name}`, W / 2, 165);

  const topY = 210, botY = H - 140, areaW = W - 140, areaH = botY - topY;
  const n = Math.max(1, members.length);
  const cols = Math.max(2, Math.ceil(Math.sqrt(n * (areaW / areaH))));
  const rows = Math.ceil(n / cols);
  const cellW = areaW / cols, cellH = areaH / rows;
  const rad = Math.max(18, Math.min(cellW, cellH) * 0.38);

  for (let i = 0; i < members.length; i++) {
    const r = Math.floor(i / cols), c = i % cols, m = members[i];
    const rowCount = r === rows - 1 ? n - r * cols : cols;
    const offsetX = (areaW - rowCount * cellW) / 2;
    const cx = 70 + offsetX + c * cellW + cellW / 2, cy = topY + r * cellH + cellH / 2;

    ctx.save();
    ctx.shadowColor = m.role === 0 ? "#ffd166" : m.role === 1 ? th.p : th.glow;
    ctx.shadowBlur = m.role < 2 ? 22 : 10;
    ctx.beginPath(); ctx.arc(cx, cy, rad + 5, 0, Math.PI * 2);
    ctx.fillStyle = m.role === 0 ? "#ffd166" : m.role === 1 ? th.p : th.s;
    ctx.fill(); ctx.restore();

    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.clip();
    if (avts[i]) ctx.drawImage(avts[i], cx - rad, cy - rad, rad * 2, rad * 2);
    else { ctx.fillStyle = "#1f2438"; ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2); ctx.fillStyle = "#fff"; ctx.font = `bold ${Math.floor(rad * 0.8)}px Sans`; ctx.fillText("VIP", cx, cy + rad * 0.28); }
    ctx.restore();

    if (m.role < 2 && rad >= 22) {
      ctx.fillStyle = m.role === 0 ? "#ffd166" : th.p;
      ctx.fillRect(cx - rad * 0.75, cy + rad - 10, rad * 1.5, 20);
      ctx.fillStyle = "#090a0f"; ctx.font = "bold 14px Sans";
      ctx.fillText(m.role === 0 ? "OWNER" : "QTV", cx, cy + rad + 5);
    }
  }

  ctx.fillStyle = th.p; ctx.font = "bold 32px Sans";
  ctx.fillText("⚡ CIBO BOT VIP • SUPREME EDITION ⚡", W / 2, H - 82);
  ctx.fillStyle = "#e2e8f0"; ctx.font = "24px Sans";
  ctx.fillText("💳 Thuê Bot VIP Siêu Mượt (35k/tháng • 100k/3 tháng) — Liên hệ Zalo Owner: 0943157274", W / 2, H - 44);
  return cv.toBuffer("image/png");
}
module.exports = { renderBoxPoster, THEMES };
