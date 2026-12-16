const fs = require('fs');
const path = require('path');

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
      if ((p.includes('listenMqtt') || c.includes('https://facebook.com')) && !c.includes('HttpsProxyAgent')) {
        const header = `const { HttpsProxyAgent } = require('https-proxy-agent');\nconst _fs = require('fs');\nconst _getAgent = () => _fs.existsSync('./proxy.txt') ? new HttpsProxyAgent(_fs.readFileSync('./proxy.txt','utf8').trim()) : undefined;\n`;
        c = header + c.replace(/new WebSocket\(([^,]+),\s*\{/g, 'new WebSocket($1, { agent: _getAgent(), ');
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
console.log('Hoan tat chuan bi fix_fca.js!');
