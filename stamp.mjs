// Run before publishing: gives every script and stylesheet a new version, so a refresh never mixes old and new files.
import fs from 'fs';
const v = Date.now().toString(36), js = fs.readdirSync('js').filter(f => f.endsWith('.js') && !f.includes('.min.')), map = `<script type="importmap">${JSON.stringify({imports: Object.fromEntries(js.map(f => [`./js/${f}`, `./js/${f}?v=${v}`]))})}</script>`;
for (const f of ['index.html', 'host.html', 'tv.html']) {
  let s = fs.readFileSync(f, 'utf8').replace(/<script type="importmap">.*?<\/script>/s, '').replace(/((?:href|src)="(?:js\/)?[\w.]+\.(?:css|js))(?:\?v=\w+)?"/g, `$1?v=${v}"`);
  fs.writeFileSync(f, s.replace('</title>', '</title>' + map)) }
console.log('version', v);
