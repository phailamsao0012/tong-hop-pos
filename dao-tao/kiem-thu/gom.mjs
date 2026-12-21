import { cp, mkdir, readFile, readdir, rm, stat } from 'node:fs/promises';
import { dirname, resolve, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const publicDir = resolve(root, 'public');
const media = /\.(png|jpe?g|webp|svg|gif|avif|glb)$/i;
const staticFile = /\.(html|js|css|wasm|txt)$/i;

await rm(publicDir, { recursive: true, force: true });
await mkdir(resolve(publicDir, 'hoc'), { recursive: true });
async function copy(source, destination) {
  await mkdir(dirname(destination), { recursive: true });
  await cp(source, destination);
}
for (const file of ['index.html', 'bai.html']) {
  await copy(resolve(root, 'slide', file), resolve(publicDir, 'hoc', file));
}
for (const dir of ['khung', 'hinh', 'anh-that']) {
  const source = resolve(root, 'slide', dir);
  for (const file of await readdir(source, { recursive: true })) {
    if (!(media.test(file) || dir === 'khung' && staticFile.test(file))) continue;
    const path = resolve(source, file);
    if ((await stat(path)).isFile()) await copy(path, resolve(publicDir, 'hoc', dir, file));
  }
}

const used = new Set();
function collect(value) {
  if (typeof value === 'string' && value.startsWith('../3d/')) {
    const path = posix.normalize(value.slice(3));
    if (path.startsWith('3d/') && media.test(path)) used.add(path);
  } else if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach(collect);
  }
}
const data = resolve(root, 'slide/du-lieu');
for (const file of await readdir(data)) {
  if (file.endsWith('.json')) collect(JSON.parse(await readFile(resolve(data, file), 'utf8')));
}
for (const path of used) await copy(resolve(root, path), resolve(publicDir, path));
const files = (await readdir(publicDir, { recursive: true })).map(file => stat(resolve(publicDir, file)));
const sizes = (await Promise.all(files)).filter(entry => entry.isFile()).map(entry => entry.size);
if (sizes.length > 20_000 || Math.max(...sizes) > 25 * 2 ** 20) throw new Error('Vượt giới hạn Workers Assets Free');
console.log(`Đã gom ${sizes.length} file (${(sizes.reduce((a, b) => a + b, 0) / 2 ** 20).toFixed(1)} MiB), ${used.size} file từ 3d.`);
