const fs = require('fs');
const path = require('path');

function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) walk(p);
    else if (p.endsWith('.js')) {
      let c = fs.readFileSync(p, 'utf8');
      if (c.includes('setPostReaction') && !c.includes('// PATCHED_BY_CIBO')) {
        c = c.replace(/api\.setPostReaction\s*\(/g, 'if(false) api.setPostReaction(');
        c = '// PATCHED_BY_CIBO\n' + c;
        fs.writeFileSync(p, c);
        console.log('Da va:', p);
      }
    }
  }
}
walk('./node_modules/ws3-fca');
console.log('Hoan tat va loi ws3-fca!');
