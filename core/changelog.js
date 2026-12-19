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
function loadAutoUpdates(db) {
  if (!db.config) db.config = {};
  const fromDB = Array.isArray(db.config.updates) ? db.config.updates : [];
  const fromFile = readUps();
  const merged = new Map();
  // Database delivery receipts are authoritative; merge file history without
  // discarding sentTo markers after a restart or a stale checked-in updates.json.
  for (const item of [...fromDB, ...fromFile]) {
    if (!item || !item.id) continue;
    const key = String(item.id);
    const previous = merged.get(key);
    if (!previous) merged.set(key, { ...item, sentTo: Array.isArray(item.sentTo) ? item.sentTo.map(String) : [] });
    else merged.set(key, {
      ...item, ...previous,
      sentTo: [...new Set([...(Array.isArray(item.sentTo) ? item.sentTo : []), ...(Array.isArray(previous.sentTo) ? previous.sentTo : [])].map(String))]
    });
  }
  const updates = [...merged.values()].slice(0, 15);
  db.config.updates = updates;
  return updates;
}
function persistUpdates(list, db, saveDB) {
  saveUps(list);
  if (!db.config) db.config = {};
  db.config.updates = list.slice(0, 15);
  if (typeof saveDB === "function") saveDB();
}
function activeRentalIds(db, now = Date.now()) {
  return [...new Set(Object.entries(db.rentals || {}).filter(([, rental]) => {
    const exp = Number(rental && rental.expireAt || 0);
    return exp > now || exp > 8640000000000000;
  }).map(([threadID]) => String(threadID)).filter(id => /^\d+$/.test(id)))];
}
function addNewUpdate(db, saveDB, { feat, newCommands = "", changedCommands = "", fix = "", test = "!menu", deployCommit = "" }) {
  const now = new Date();
  const id = "UPD-" + now.getTime();
  const ver = "v" + now.toISOString().slice(2, 10).replace(/-/g, ".") + "-" + now.toISOString().slice(11, 16).replace(":", "");
  const entry = {
    id, ver, time: now.toLocaleDateString("vi-VN"), title: String(feat || "CIBO BOT VIP update").slice(0, 180),
    feat: String(feat || "").slice(0, 1200), newCommands: String(newCommands || "").slice(0, 1000),
    changedCommands: String(changedCommands || "").slice(0, 1000), fix: String(fix || "Tối ưu hệ thống").slice(0, 1200),
    test: String(test || "!menu").slice(0, 120), deployCommit: String(deployCommit || ""),
    published: true, sent: false, sentTo: [], broadcastRequested: true
  };
  const history = loadAutoUpdates(db).filter(item => item && item.id !== id);
  persistUpdates([entry, ...history], db, saveDB);
  if (db.config) db.config.lastBroadcastId = "";
  if (typeof saveDB === "function") saveDB();
  return entry;
}
let broadcastRunning = false;
async function broadcastRentUpdate(api, db, saveDB, force = false, updateId = null) {
  if (broadcastRunning) return 0;
  broadcastRunning = true;
  try {
  const list = loadAutoUpdates(db), top = updateId ? list.find(item => String(item.id) === String(updateId)) : list[0];
  if (!top || !top.id) return 0;
  const ids = activeRentalIds(db);
  if (!ids.length) {
    if (top.broadcastRequested === true) { top.broadcastRequested = false; persistUpdates(list, db, saveDB); }
    return 0;
  }
  top.sentTo = Array.isArray(top.sentTo) ? top.sentTo.map(String) : [];
  if (force) { top.sentTo = []; top.sent = false; top.broadcastRequested = true; persistUpdates(list, db, saveDB); }
  if (top.broadcastRequested !== true) return 0;
  const pending = ids.filter(id => !top.sentTo.includes(id));
  if (!pending.length) {
    top.sent = true;
    top.broadcastRequested = false;
    if (!db.config) db.config = {};
    db.config.lastBroadcastId = top.id;
    persistUpdates(list, db, saveDB);
    return 0;
  }
  const prefix = db.config && db.config.prefix || "!",
    imagePath = await renderUpdatePoster(top, db, api).catch(() => null);
  const body = [
    "✦ CIBO BOT VIP • THÔNG BÁO CẬP NHẬT " + (top.ver || ""),
    "◆ TÍNH NĂNG MỚI: " + (top.feat || top.title || "Cải tiến hệ thống"),
    top.newCommands ? "✧ MODULE / LỆNH MỚI: " + top.newCommands : "",
    top.changedCommands ? "↻ MODULE / LỆNH ĐƯỢC ĐIỀU CHỈNH: " + top.changedCommands : "",
    "⚙ SỬA LỖI: " + (top.fix || "Tối ưu hệ thống"),
    "➜ KIỂM TRA: " + String(top.test || "!menu").replace(/^!/, prefix)
  ].filter(Boolean).join("\n");
  let sent = 0;
  try {
    for (const tid of pending) {
      try {
        const payload = imagePath ? { body, attachment: fs.createReadStream(imagePath) } : body;
        const info = await api.sendSafe(payload, tid, null, true);
        if (info && info.messageID) {
          top.sentTo.push(tid);
          sent++;
          persistUpdates(list, db, saveDB);
        }
      } catch (err) { console.warn("[UPDATE] Không gửi được thông báo tới box:", tid, err && err.message || err); }
      await new Promise(resolve => setTimeout(resolve, 1200));
    }
  } finally {
    if (imagePath) { try { fs.unlinkSync(imagePath); } catch (_) {} }
  }
  top.sent = ids.every(id => top.sentTo.includes(id));
  if (top.sent) {
    if (!db.config) db.config = {};
    db.config.lastBroadcastId = top.id;
    top.broadcastRequested = false;
  }
  persistUpdates(list, db, saveDB);
  return sent;
  } finally { broadcastRunning = false; }
}

function githubJson(pathname) {
  return new Promise((resolve, reject) => {
    const token = String(process.env.GITHUB_READ_TOKEN || "").trim();
    if (!token) return reject(new Error("Thiếu GITHUB_READ_TOKEN để đọc lịch sử commit của repository private."));
    const repo = String(process.env.GITHUB_REPOSITORY || "Trangiabaoo/cibo-bot-vip-").trim();
    if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) return reject(new Error("GITHUB_REPOSITORY không hợp lệ."));
    const url = new URL("https://api.github.com/repos/" + repo + pathname);
    const req = https.get(url, {
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: "Bearer " + token,
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "CIBO-BOT-VIP-Update-Center"
      },
      timeout: 10000
    }, res => {
      const chunks = [];
      let size = 0;
      res.on("data", chunk => {
        size += chunk.length;
        if (size <= 2 * 1024 * 1024) chunks.push(chunk);
        else req.destroy(new Error("GitHub response vượt giới hạn."));
      });
      res.on("end", () => {
        if (size > 2 * 1024 * 1024) return reject(new Error("GitHub response quá lớn."));
        let data;
        try { data = JSON.parse(Buffer.concat(chunks).toString("utf8")); }
        catch { return reject(new Error("GitHub trả về JSON không hợp lệ.")); }
        if (res.statusCode < 200 || res.statusCode >= 300) {
          return reject(new Error("GitHub API HTTP " + res.statusCode + ": " + String(data.message || "request failed").slice(0, 160)));
        }
        resolve(data);
      });
      res.on("error", reject);
    });
    req.on("timeout", () => req.destroy(new Error("GitHub API timeout.")));
    req.on("error", reject);
  });
}
function summarizeDeployChanges(compare, headCommit) {
  const files = Array.isArray(compare?.files) ? compare.files : [];
  const commits = Array.isArray(compare?.commits) ? compare.commits : (headCommit ? [headCommit] : []);
  const messages = commits.map(item => String(item?.commit?.message || "").split("\n")[0].trim()).filter(Boolean).slice(0, 20);
  const changedModules = new Set();
  const addedModules = new Set();
  const coreFiles = new Set();
  const otherFiles = new Set();
  for (const file of files) {
    const name = String(file?.filename || "");
    const previousName = String(file?.previous_filename || "");
    const moduleMatch = name.match(/^modules\/([^/]+)\.js$/);
    if (moduleMatch) {
      changedModules.add(moduleMatch[1]);
      if (file.status === "added") addedModules.add(moduleMatch[1]);
    } else if (/^(core|dashboard)\//.test(name)) {
      coreFiles.add(name);
    } else if (!/^(package-lock\.json|npm-shrinkwrap\.json|updates\.json)$/.test(name)) {
      otherFiles.add(name);
    }
    if (previousName && /^modules\/([^/]+)\.js$/.test(previousName)) changedModules.add(previousName.match(/^modules\/([^/]+)\.js$/)[1]);
  }
  const featureMessages = messages.filter(m => /feat|feature|add|implement|introduc|thêm|tạo|bổ sung/i.test(m));
  const fixMessages = messages.filter(m => /fix|bug|patch|repair|security|hardening|sửa|vá|khắc phục|bảo mật/i.test(m));
  const featParts = [];
  if (featureMessages.length) featParts.push(...featureMessages.slice(0, 6));
  if (addedModules.size) featParts.push("Module mới: " + [...addedModules].slice(0, 12).join(", "));
  if (!featParts.length && changedModules.size) featParts.push("Cập nhật module: " + [...changedModules].slice(0, 12).join(", "));
  if (!featParts.length && coreFiles.size) featParts.push("Cập nhật thành phần hệ thống: " + [...coreFiles].slice(0, 8).join(", "));
  if (!featParts.length && otherFiles.size) featParts.push("Tệp được cập nhật: " + [...otherFiles].slice(0, 8).join(", "));
  const newCommands = addedModules.size ? "Module mới: " + [...addedModules].slice(0, 12).join(", ") : "";
  const changedNames = [...changedModules].filter(name => !addedModules.has(name));
  const changedCommands = changedNames.length ? "Module được cập nhật: " + changedNames.slice(0, 12).join(", ") : "";
  const fix = fixMessages.length
    ? fixMessages.slice(0, 6).join(" • ")
    : (coreFiles.size ? "Có thay đổi ở phần lõi: " + [...coreFiles].slice(0, 8).join(", ") : "Không phát hiện commit ghi rõ nội dung vá lỗi; xem danh sách thay đổi ở phần tính năng.");
  return {
    feat: featParts.length ? [...new Set(featParts)].join(" • ").slice(0, 1200) : "Cập nhật mã nguồn CIBO BOT VIP.",
    newCommands: newCommands.slice(0, 1000),
    changedCommands: changedCommands.slice(0, 1000),
    fix: fix.slice(0, 1200),
    test: "!menu",
    sourceCommits: messages
  };
}
async function getAutomaticReleaseNotes(commit, db) {
  const repo = String(process.env.GITHUB_REPOSITORY || "Trangiabaoo/cibo-bot-vip-").trim();
  let base = String(db?.config?.lastNotifiedDeploy || "").trim();
  if (!/^[a-f0-9]{7,64}$/i.test(base) || base === commit) {
    const head = await githubJson("/commits/" + encodeURIComponent(commit));
    const parent = Array.isArray(head.parents) && head.parents[0] ? String(head.parents[0].sha || "") : "";
    if (!/^[a-f0-9]{7,64}$/i.test(parent)) {
      return summarizeDeployChanges({ files: Array.isArray(head.files) ? head.files : [], commits: [head] }, head);
    }
    base = parent;
  }
  const compare = await githubJson("/compare/" + encodeURIComponent(base) + "..." + encodeURIComponent(commit));
  if (compare?.status === "behind" || compare?.status === "identical") {
    throw new Error("Không có commit mới để tổng hợp.");
  }
  return summarizeDeployChanges(compare, null);
}

async function broadcastDeploymentUpdate(api, db, saveDB) {
  const commit = String(process.env.RENDER_GIT_COMMIT || process.env.CIBO_BUILD_ID || "").trim();
  if (!/^[a-f0-9]{7,64}$/i.test(commit)) return 0;
  if (!db.config) db.config = {};
  if (db.config.lastNotifiedDeploy === commit) return 0;

  let list = loadAutoUpdates(db);
  let entry = list.find(item => item && item.deployCommit === commit);
  if (!entry) {
    const draft = db.config.updateDraft;
    let notes;
    try {
      notes = await getAutomaticReleaseNotes(commit, db);
    } catch (err) {
      if (!draft || !draft.feat) {
        console.warn("[UPDATE] Chưa thể tự tổng hợp release notes:", String(err?.message || err).slice(0, 240));
        return 0;
      }
      console.warn("[UPDATE] Dùng bản nháp Owner vì chưa đọc được GitHub commit:", String(err?.message || err).slice(0, 180));
      notes = { feat: draft.feat, newCommands: draft.newCommands || "", changedCommands: draft.changedCommands || "", fix: draft.fix || "Tối ưu hệ thống", test: draft.test || "!menu" };
    }
    if (draft && draft.feat) {
      notes = {
        ...notes,
        feat: String(draft.feat || notes.feat),
        newCommands: String(draft.newCommands || notes.newCommands),
        changedCommands: String(draft.changedCommands || notes.changedCommands),
        fix: String(draft.fix || notes.fix),
        test: String(draft.test || notes.test)
      };
    }
    entry = addNewUpdate(db, saveDB, { ...notes, deployCommit: commit });
    if (draft) {
      db.config.updateDraft = null;
      if (typeof saveDB === "function") saveDB();
    }
  } else {
    entry.sentTo = Array.isArray(entry.sentTo) ? entry.sentTo.map(String) : [];
    entry.broadcastRequested = true;
  }

  list = loadAutoUpdates(db);
  entry = list.find(item => item && item.deployCommit === commit) || entry;
  if (!entry.sent) {
    entry.broadcastRequested = true;
    persistUpdates(list, db, saveDB);
  }
  const sent = await broadcastRentUpdate(api, db, saveDB, false, entry.id);
  const active = activeRentalIds(db);
  const current = loadAutoUpdates(db).find(item => item && item.deployCommit === commit);
  const allSent = !active.length || (current && active.every(tid => (current.sentTo || []).includes(tid)));
  if (allSent) {
    db.config.lastNotifiedDeploy = commit;
    if (typeof saveDB === "function") saveDB();
  }
  return sent;
}

module.exports = { loadAutoUpdates, addNewUpdate, activeRentalIds, broadcastRentUpdate, broadcastDeploymentUpdate, renderUpdatePoster };
