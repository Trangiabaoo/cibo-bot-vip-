const axios = require("axios");
const { loadImage } = require("canvas");

async function fetchRealAvatar(uid, thumbSrc) {
  const urls = [];
  if (thumbSrc && /^https?:\/\//.test(thumbSrc) && !thumbSrc.includes("rsrc.php")) urls.push(thumbSrc);
  urls.push("https://facebook.com" + uid + "/picture?width=512&height=512&access_token=6628568379%7Cc1e620fa708a1d5696fb991c1bde5662");
  urls.push("https://facebook.com" + uid + "/picture?type=large&redirect=true&width=500&height=500");

  for (const url of urls) {
    try {
      const res = await axios.get(url, {
        responseType: "arraybuffer",
        timeout: 7000,
        maxRedirects: 5,
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/125.0.0.0 Safari/537.36",
          "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8"
        }
      });
      if (res.data && res.data.byteLength > 1000) {
        const img = await loadImage(Buffer.from(res.data));
        if (img && img.width > 30) return img;
      }
    } catch (e) {}
  }
  return null;
}

module.exports = { fetchRealAvatar };
