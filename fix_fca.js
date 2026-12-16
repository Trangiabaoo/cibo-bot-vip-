const fs = require("fs");
const path = require("path");
function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) walk(p);
    else if (p.endsWith(".js")) {
      let c = fs.readFileSync(p, "utf8");
      if (c.includes("setPostReaction") && !p.includes("setPostReaction.js")) {
        c = c.replace(/api\.setPostReaction\s*\([^)]*\)/g, "Promise.resolve()");
        fs.writeFileSync(p, c);
      }
    }
  }
}
walk(path.join(__dirname, "node_modules/ws3-fca"));
console.log("Clean setPostReaction done!");
