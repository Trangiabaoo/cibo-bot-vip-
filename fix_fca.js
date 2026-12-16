const fs = require("fs");
const path = require("path");
function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) walk(p);
    else if (p.endsWith(".js")) {
      let c = fs.readFileSync(p, "utf8");
      let changed = false;
      if (c.includes("feedback_react")) { c = c.replace(/feedback_react/g, "disabled_react"); changed = true; }
      if (f === "listenMqtt.js" && c.includes("HttpProxyAgent")) {
        c = c.replace(/HttpProxyAgent/g, "HttpsProxyAgent").replace(/http-proxy-agent/g, "https-proxy-agent");
        changed = true;
      }
      if (changed) fs.writeFileSync(p, c);
    }
  }
}
walk(path.join(__dirname, "node_modules/ws3-fca"));
