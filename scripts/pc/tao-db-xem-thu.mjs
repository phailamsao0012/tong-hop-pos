// Tạo DB ảo cho bản xem thử trên PC (07/12/2026): file SQLite rỗng, đủ bảng theo drizzle/*.sql. Chạy từ thư mục repo:
//   node scripts/pc/tao-db-xem-thu.mjs C:\thp\xem-thu\d1.sqlite
// Chỉ nhận đường dẫn có chữ "xem-thu" và chưa tồn tại, để không bao giờ đụng DB thật.
import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const file = process.argv[2] ? resolve(process.argv[2]) : '';
if (!file || !/xem-thu/i.test(file)) { console.error('Cần đường dẫn DB có chữ "xem-thu".'); process.exit(1); }
if (existsSync(file)) { console.log('DB xem thử đã có:', file); process.exit(0); }
mkdirSync(dirname(file), { recursive: true });
const db = new DatabaseSync(file);
db.exec('PRAGMA journal_mode=WAL');
db.exec('CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP)');
const dir = join(process.cwd(), 'drizzle');
const names = readdirSync(dir).filter((n) => n.endsWith('.sql')).sort();
for (const n of names) {
  db.exec(readFileSync(join(dir, n), 'utf8').replaceAll('--> statement-breakpoint', ''));
  db.prepare('INSERT INTO d1_migrations (name) VALUES (?)').run(n);
}
db.close();
console.log(`Đã tạo DB xem thử ${file} (${names.length} bước dựng bảng).`);
