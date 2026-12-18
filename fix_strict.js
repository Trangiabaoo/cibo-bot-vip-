const fs = require("fs");
let h = fs.readFileSync("core/handler.js", "utf8");
h = h.replace(
  /const sName =[\s\S]*?return "OWNER";/,
  'if (ownerIds.includes(sid)) return "OWNER";'
);
fs.writeFileSync("core/handler.js", h);
