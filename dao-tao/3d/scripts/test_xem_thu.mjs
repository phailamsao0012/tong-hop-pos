import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = '/Users/namdepchai/Downloads/tong-hop-pos-dao-tao/dao-tao/3d';
const OUT = process.env.INSPECT_DIR || '/Users/namdepchai/.gemini/antigravity/brain/1dd79034-ee47-4e5d-8947-b68eebbccb15/scratch/inspect';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.glb': 'model/gltf-binary',
  '.md': 'text/markdown; charset=utf-8',
};

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent(req.url.split('?')[0]);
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
  const url = `http://127.0.0.1:${port}/xem-thu/index.html`;
  console.log('Serving', url);

  for (const [name, size] of [['viewer_360px.png', '360,1100'], ['viewer_desktop.png', '1280,960']]) {
    const outPath = path.join(OUT, name);
    const res = spawnSync(CHROME, [
      '--headless=new',
      '--disable-gpu-sandbox',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      `--window-size=${size}`,
      '--virtual-time-budget=6000',
      `--screenshot=${outPath}`,
      url,
    ], { encoding: 'utf8' });
    console.log(name, 'exit=', res.status, fs.existsSync(outPath) ? `${(fs.statSync(outPath).size/1024).toFixed(1)} KB` : 'MISSING');
  }

  // Also dump DOM check for 360px width overflow & 20 cards count
  const domRes = spawnSync(CHROME, [
    '--headless=new',
    '--window-size=360,800',
    '--virtual-time-budget=3000',
    '--dump-dom',
    url,
  ], { encoding: 'utf8' });
  const cardMatches = (domRes.stdout.match(/class="prod-card/g) || []).length;
  console.log('Rendered product cards in DOM at 360px:', cardMatches);
  if (cardMatches !== 20) {
    console.error('Expected 20 product cards!');
    process.exitCode = 1;
  }

  server.close();
});
