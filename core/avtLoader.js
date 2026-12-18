const axios = require("axios");
const { loadImage } = require("canvas");

async function fetchRealAvatar(uid, thumbSrc, cookie) {
  const list = [];
  if (thumbSrc && /^https?:\/\//.test(thumbSrc) && !thumbSrc.includes("rsrc.php")) list.push({ u: thumbSrc, ck: false });
  list.push({ u: `https://facebook.com{uid}/picture?width=512&height=512&access_token=6628568379%7Cc1e620fa708a1d5696fb991c1bde5662`, ck: false });
  list.push({ u: `https://facebook.com{uid}/picture?width=512&height=512&access_token=275254692598279%7C585aec5b4c27376758abb7ffcb9db2af`, ck: false });
  list.push({ u: `https://facebook.com{uid}/picture?type=large&redirect=true&width=500&height=500`, ck: true });
  list.push({ u: `https://fbsbx.com{uid}&height=500&width=500&ext=1799999999&hash=AeQ`, ck: true });

  for (const item of list) {
    try {
      const res = await axios.get(item.u, {
        responseType: "arraybuffer",
        timeout: 8000,
        maxRedirects: 5,
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/125.0.0.0 Safari/537.36",
          "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
          ...(item.ck && cookie ? { Cookie: cookie } : {})
        }
      });
      if (res.data && res.data.byteLength > 1200) {
        const img = await loadImage(Buffer.from(res.data));
        if (img && img.width > 30) return img;
      }
    } catch (e) {}
  }
  return null;
}

module.exports = { fetchRealAvatar };
