// Chạy bộ kiểm cũ từ nhánh đề bài, dùng Chrome cài sẵn và bỏ qua số thập phân khi nhận diện điện thoại.
import { mkdtemp, cp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { once } from 'node:events';
import { pathToFileURL } from 'node:url';

const [folder, ...args] = process.argv.slice(2);
if (!folder) throw new Error('Cần thư mục fixture của bộ kiểm cũ.');
for (const name of ['web-tong', 'dao-tao']) {
  const index = args.indexOf('--' + name);
  if (index < 0 || !/^http:\/\/127\.0\.0\.1:\d+$/.test(args[index + 1])) {
    throw new Error('Chỉ chạy với ' + name + ' cục bộ.');
  }
}
const dir = await mkdtemp(join(tmpdir(), 'dao-tao-kiem-cu-'));
try {
  const legacy = join(dir, 'fixture');
  await cp(resolve(folder), legacy, { recursive: true });
  const script = join(legacy, 'chay.mjs');
  let code = await readFile(script, 'utf8');
  const detect = String.raw`(^|\D)0[35789]\d{8}(\D|$)`;
  if (!code.includes(detect)) throw new Error('Bộ kiểm cũ có quy tắc nhận diện điện thoại khác.');
  code = code.replace(detect, String.raw`(?<![\d.])0[35789]\d{8}(?!\d)`);
  if (args.includes('--anh')) {
    const require = createRequire(import.meta.url);
    const packageDir = process.env.PLAYWRIGHT_PATH ? dirname(resolve(process.env.PLAYWRIGHT_PATH))
      : dirname(require.resolve('playwright/package.json'));
    const pkg = pathToFileURL(join(packageDir, 'index.mjs')).href;
    code = code.replace("await import('playwright')", 'await import(' + JSON.stringify(pkg) + ')')
      .replace('chromium.launch()', "chromium.launch({ channel: 'chrome' })");
  }
  await writeFile(script, code);
  const child = spawn(process.execPath, [script, ...args], { stdio: 'inherit' });
  const [status] = await once(child, 'exit');
  process.exitCode = status ?? 1;
} finally {
  await rm(dir, { recursive: true, force: true });
}
