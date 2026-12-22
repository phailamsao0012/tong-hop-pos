import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile, readdir } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = new URL('../../', import.meta.url);
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim().split('\n').filter(Boolean);
const sensitive = /\bsk-[A-Za-z0-9]{20,}\b|\bAKIA[0-9A-Z]{16}\b|-----BEGIN [A-Z ]*PRIVATE KEY/;
const price = /\d{1,3}[.,]\d{3}[.,]\d{3}\s?(?:đ|VNĐ)/i;
const phone = /(?<![\d.])0[35789]\d{8}(?!\d)/;
// Bài Pancake được nhắc tên ô "combo" trên màn hình; mức mua, quà và giá cụ thể thì chỉ nằm trong sheet.
const chuongTrinh = /quà tặng|combo\s*\d|\d+\s*(?:hộp|gói|chai|thùng|bao)[^".]{0,20}tặng\s*\d/i;
function scan(raw, file) {
  if (sensitive.test(raw) || price.test(raw) || phone.test(raw)) throw new Error('Dữ liệu cần kiểm tra lại: ' + file);
}

export async function quetPhamVi(pass = (...args) => console.log('PASS', ...args)) {
  const publicDir = new URL('dao-tao/public/', root);
  const files = await readdir(publicDir, { recursive: true, withFileTypes: true });
  const textFiles = files.filter(file => file.isFile() && /\.(?:html|js|css|txt|svg)$/.test(file.name));
  assert.ok(files.every(file => !['.json', '.md', '.blend'].includes(extname(file.name))));
  for (const file of textFiles) scan(await readFile(resolve(file.parentPath, file.name), 'utf8'), file.name);
  const changes = git('diff', '--name-only', '--diff-filter=d', '73300a06');
  for (const file of changes.filter(path => /^dao-tao\/(src\/.*\.ts|slide\/du-lieu\/.+\.json)$/.test(path))) {
    const raw = await readFile(new URL(file, root), 'utf8');
    if (file.includes('/du-lieu/') && chuongTrinh.test(raw)) throw new Error('Nội dung ngoài phạm vi: ' + file);
    scan(raw, file);
  }
  pass('B21', 'gói tĩnh và mã nguồn tích hợp qua quét số điện thoại, khoá và giá; hồ sơ thử dùng fixture giả');
  for (const rev of ['73300a06', 'bbb30843']) {
    const paths = git('diff', '--name-only', rev);
    assert.ok(paths.every(path => path.startsWith('dao-tao/')));
  }
  pass('B22', 'so với cả hai gốc, thay đổi đều trong dao-tao/');
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await quetPhamVi();
