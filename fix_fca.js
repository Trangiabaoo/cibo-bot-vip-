const fs = require('fs');
const path = require('path');

const ua = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";

function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) walk(p);
    else if (p.endsWith('.js')) {
      let c = fs.readFileSync(p, 'utf8');
      let changed = false;
      if (c.includes('setPostReaction') && !c.includes('PATCHED_REACTION')) {
        c = '// PATCHED_REACTION\n' + c.replace(/api\.setPostReaction\s*\(/g, 'if(false) api.setPostReaction(');
        changed = true;
      }
      if (/Mozilla\/5\.0/.test(c) && !c.includes('PATCHED_UA')) {
        c = '// PATCHED_UA\n' + c.replace(/Mozilla\/5\.0[^"'`]+/g, ua);
        changed = true;
      }
      if (changed) {
        fs.writeFileSync(p, c);
        console.log('Da va:', p);
      }
    }
  }
}
walk('./node_modules/ws3-fca');
console.log('Hoan tat va ws3-fca!');
