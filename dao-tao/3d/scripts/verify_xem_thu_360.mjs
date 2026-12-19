import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const HTML_PATH = path.join(ROOT, 'xem-thu', 'index.html');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const html = fs.readFileSync(HTML_PATH, 'utf8');

// 1. Static assertions on Bước 3 & Bước 2A requirements
const checks = [
  ['Color #186932', /#186932/i.test(html)],
  ['Color #7dbe34', /#7dbe34/i.test(html)],
  ['model-viewer tag', /<model-viewer[\s>]/i.test(html)],
  ['environment-image="neutral"', /environment-image="neutral"/.test(html)],
  ['tone-mapping="neutral"', /tone-mapping="neutral"/.test(html)],
  ['shadow-intensity in [0.8, 1.0]', /shadow-intensity="0\.(8\d*|9\d*)|1(\.0+)?"/.test(html)],
  ['shadow-softness ~0.8', /shadow-softness="0\.(7[5-9]|8\d*)"/.test(html)],
  ['camera-controls enabled', /\bcamera-controls\b/.test(html)],
  ['Front button ("Mặt trước")', />\s*Mặt trước\s*<\/button>/.test(html)],
  ['Back button ("Mặt sau")', />\s*Mặt sau\s*<\/button>/.test(html)],
  ['Poster attribute set', /\bposter="\.\.\/anh-studio\/[^"]+\.png"/.test(html)],
];

let failed = false;
console.log('=== 1. KIEM TRA TINH XEM-THU/INDEX.HTML ===');
for (const [label, ok] of checks) {
  console.log(`[${ok ? 'PASS' : 'FAIL'}] ${label}`);
  if (!ok) failed = true;
}

// 2. Verify all referenced relative .glb and .png assets exist on disk
const assetRegex = /\.\.\/(?:mo-hinh|anh-studio)\/[a-z0-9-]+\.(?:glb|png)/g;
const refs = [...new Set(html.match(assetRegex) || [])];
console.log(`\n=== 2. KIEM TRA DUONG DAN TAI NGUYEN (${refs.length} tep) ===`);
for (const rel of refs) {
  const full = path.resolve(path.join(ROOT, 'xem-thu'), rel);
  const exists = fs.existsSync(full) && fs.statSync(full).size > 0;
  console.log(`[${exists ? 'PASS' : 'FAIL'}] ${rel} -> ${exists ? (fs.statSync(full).size / 1024).toFixed(1) + ' KB' : 'MISSING'}`);
  if (!exists) failed = true;
}

// 3. Headless Chrome 360px viewport DOM & layout check (no horizontal overflow!)
if (fs.existsSync(CHROME)) {
  console.log('\n=== 3. KIEM TRA CHROME HEADLESS O MAN HINH RONG 360 PX ===');
  const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript',
    '.css': 'text/css',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.glb': 'model/gltf-binary',
  };

  await new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent(req.url.split('?')[0]);
      if (urlPath === '/__probe_360.html') {
        // Mount /xem-thu/index.html inside an exact 360px-wide iframe so macOS desktop Chrome min-window-width (500px) does not inflate viewport
        const wrapperHtml = `<!doctype html><html><body style="margin:0;padding:0">
          <iframe id="f" src="/xem-thu/index.html" style="width:360px;height:800px;border:0;display:block"></iframe>
          <script>
            const f = document.getElementById('f');
            f.addEventListener('load', () => {
              setTimeout(() => {
                const doc = f.contentDocument;
                const vw = doc.documentElement.clientWidth;
                const sw = doc.documentElement.scrollWidth;
                const cards = doc.querySelectorAll('.prod-card');
                const readyCards = doc.querySelectorAll('.prod-card:not(.pending-card)');
                const mv = doc.getElementById('mv');
                doc.getElementById('btn-back').click();
                const backOrbit = mv.getAttribute('camera-orbit') || mv.cameraOrbit || '';
                doc.getElementById('btn-front').click();
                const frontOrbit = mv.getAttribute('camera-orbit') || mv.cameraOrbit || '';
                // Also test clicking SP05 and SP12 cards
                cards[4].click();
                const sp05Src = mv.getAttribute('src');
                const sp05Variants = doc.querySelectorAll('.variant-btn').length;
                cards[11].click();
                const sp12Src = mv.getAttribute('src');
                document.body.setAttribute('data-probe', JSON.stringify({
                  vw, sw, overflow: sw > vw,
                  cards: cards.length, readyCards: readyCards.length,
                  frontOrbit: String(frontOrbit), backOrbit: String(backOrbit),
                  sp05Src, sp05Variants, sp12Src
                }));
              }, 350);
            });
          </script>
        </body></html>`;
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(wrapperHtml);
        return;
      }
      const rel = urlPath === '/' ? '/xem-thu/index.html' : urlPath;
      const filePath = path.join(ROOT, rel);
      if (!filePath.startsWith(ROOT) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });

    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      const url = `http://127.0.0.1:${port}/__probe_360.html`;
      execFile(CHROME, [
        '--headless=new',
        '--disable-gpu',
        '--no-first-run',
        '--no-default-browser-check',
        '--user-data-dir=/tmp/chrome-probe-360',
        '--window-size=360,800',
        '--virtual-time-budget=1500',
        '--dump-dom',
        url,
      ], { encoding: 'utf8', timeout: 15000, maxBuffer: 10 * 1024 * 1024 }, (err, stdout) => {
        const m = (stdout || '').match(/data-probe="([^"]+)"/);
        if (err || !m) {
          console.log('[FAIL] Could not read data-probe from headless Chrome DOM:', err ? err.message : 'no attribute');
          failed = true;
        } else {
          const jsonStr = m[1].replace(/&quot;/g, '"');
          const info = JSON.parse(jsonStr);
          const widthOk = info.vw === 360 && info.sw <= 360 && !info.overflow;
          const cardsOk = info.cards === 20 && info.readyCards === 12;
          const btnsOk = info.frontOrbit.includes('0deg') && info.backOrbit.includes('180deg');
          const switchOk = info.sp05Src === '../mo-hinh/sp05-oxytetra-50.glb' && info.sp05Variants === 3 && info.sp12Src === '../mo-hinh/sp12-bo-dam-dac.glb';
          console.log(`[${widthOk ? 'PASS' : 'FAIL'}] Exact 360px iframe viewport=${info.vw}px, scrollWidth=${info.sw}px, horizontalOverflow=${info.overflow}`);
          console.log(`[${cardsOk ? 'PASS' : 'FAIL'}] Product cards=${info.cards} (ready 3D=${info.readyCards}, pending batch 2=${info.cards - info.readyCards})`);
          console.log(`[${btnsOk ? 'PASS' : 'FAIL'}] Orbit buttons: front="${info.frontOrbit}", back="${info.backOrbit}"`);
          console.log(`[${switchOk ? 'PASS' : 'FAIL'}] Card switch: sp05="${info.sp05Src}" (variants=${info.sp05Variants}), sp12="${info.sp12Src}"`);
          if (!widthOk || !cardsOk || !btnsOk || !switchOk) failed = true;
        }
        server.closeAllConnections?.();
        server.close(() => resolve());
      });
    });
  });
}

if (failed) {
  process.exit(1);
}
console.log('\nALL XEM-THU 360PX CHECKS PASSED!');
