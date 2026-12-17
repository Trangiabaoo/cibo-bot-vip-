const axios = require("axios"), fs = require("fs"), path = require("path"), { saveDB } = require("../core/database");
const DIR = path.join(__dirname, "../data/cache"); if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true });
const DEF = {
  dam: { ep: "punch", txt: "👊 {sender} tung cú đấm sấm sét khiến {target} bay vèo!" },
  da: { ep: "kick", txt: "🦵 {sender} tung cước đá thẳng {target} văng khỏi Trái Đất!" },
  tat: { ep: "slap", txt: "🖐️ {sender} vả một cái cực căng vào mặt {target}!" },
  om: { ep: "hug", txt: "🤗 {sender} chạy tới ôm chầm lấy {target} thật ấm áp!" },
  hon: { ep: "kiss", txt: "💋 {sender} đặt một nụ hôn ngọt ngào lên má {target}!" }
};
module.exports = { name: "action", title: "Hành Động Anime", usage: ["!da @tag", "!dam @tag", "!tat @tag", "!om @tag", "!hon @tag", "!setaction <lệnh> <nd>"], commands: Object.assign({ setaction: setAct }, Object.fromEntries(Object.keys(DEF).map(k => [k, c => run(k, c)]))) };
async function getGif(ep) {
  try { const r = await axios.get("https://api.waifu." + "pics/sfw/" + ep, { timeout: 6000 }); if (r.data?.url) return r.data.url; } catch (_) {}
  try { const r = await axios.get("https://nekos." + "best/api/v2/" + ep, { timeout: 6000 }); if (r.data?.results?.[0]?.url) return r.data.results[0].url; } catch (_) {}
  return "";
}
async function run(k, { api, event, group }) {
  const t = Object.keys(event.mentions || {}); if (!t.length) return api.sendSafe("⚠️ Hãy @tag hoặc Reply người muốn tương tác!", event.threadID, event.messageID);
  let sn = group?.interact?.names?.[event.senderID] || "Thành viên", tn = group?.interact?.names?.[t[0]] || "Thành viên";
  try { const u = await api.getUserInfo([event.senderID, t[0]]); sn = u?.[event.senderID]?.name || sn; tn = u?.[t[0]]?.name || tn; } catch (_) {}
  const body = (group?.customActions?.[k] || DEF[k].txt).replace(/\{sender\}/gi, sn).replace(/\{target\}/gi, tn);
  const url = group?.customActionGifs?.[k] || await getGif(DEF[k].ep);
  const f = path.join(DIR, `a_${Date.now()}.gif`);
  try { const img = await axios.get(url, { responseType: "arraybuffer", timeout: 10000 }); fs.writeFileSync(f, Buffer.from(img.data)); await api.sendSafe({ body, attachment: fs.createReadStream(f) }, event.threadID, event.messageID); }
  catch (_) { await api.sendSafe(body, event.threadID, event.messageID); } finally { if (fs.existsSync(f)) fs.unlink(f, () => {}); }
}
async function setAct({ api, event, args, isStaff, group }) {
  if (!isStaff) return api.sendSafe("⛔ Chỉ QTV nhóm mới được chỉnh!", event.threadID, event.messageID);
  if (!group.customActions) group.customActions = {}; if (!group.customActionGifs) group.customActionGifs = {};
  const s = (args[0] || "").toLowerCase();
  if (s === "reset") { const k = (args[1] || "").toLowerCase(); delete group.customActions[k]; delete group.customActionGifs[k]; saveDB(); return api.sendSafe(`🔄 Đã reset !${k}!`, event.threadID, event.messageID); }
  if (s === "gif") { const k = (args[1] || "").toLowerCase(); if (!DEF[k]) return api.sendSafe("⚠️ Lệnh: da, dam, tat, om, hon", event.threadID, event.messageID); const v = [...(event.attachments || []), ...(event.messageReply?.attachments || [])].find(a => a?.playableUrl || a?.url); const u = v ? (v.playableUrl || v.url) : (group?.lastVideoUrl || ""); if (!u) return api.sendSafe("⚠️ Gửi GIF/Video lên box rồi Reply + !setaction gif " + k, event.threadID, event.messageID); group.customActionGifs[k] = u; saveDB(); return api.sendSafe(`🎬 Đã lưu GIF !${k}!`, event.threadID, event.messageID); }
  if (!DEF[s]) return api.sendSafe("⚠️ Dùng: !setaction <da|dam|tat|om|hon> <câu thoại>", event.threadID, event.messageID);
  const txt = args.slice(1).join(" "); if (!txt) return api.sendSafe("⚠️ Nhập câu thoại!", event.threadID, event.messageID);
  group.customActions[s] = txt; saveDB(); return api.sendSafe(`✅ Đã lưu câu thoại !${s}!`, event.threadID, event.messageID);
}
