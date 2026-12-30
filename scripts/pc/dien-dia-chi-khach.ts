// CHỈ CHẠY TRÊN PC, sau 22h30, web vẫn chạy. Điền bảng customer_address cho khách cũ từ đơn đã lưu (plan 2026-12-30, phần B).
// Mặc định từ chối DB thật C:\thp\db\thp.sqlite: thử trên BẢN CHÉP trước; DB thật phải thêm --db-that (chỉ khi có lệnh, đã sao lưu).
// Chỉ ghi bảng customer_address. Chỉ in số đếm, số giây và tên tỉnh lạ. KHÔNG in địa chỉ, SĐT hay tên khách.
// Quá giờ hoặc bấm Ctrl+C thì dừng sau lô đang chạy; chạy lại là đi tiếp (mốc ở <db>.dien-dia-chi.json; --tu-dau để làm lại từ đầu).
// Chạy:
//   npx tsx --import ./tests/support/register.mjs scripts/pc/dien-dia-chi-khach.ts <db> [--phut 60] [--lo 1000] [--nghi 200]
//       [--do-login http://127.0.0.1:8787/login] [--dung-login-giay 3] [--tu-dau] [--db-that]
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { openD1 } from '../../pc/d1';
import { taoBangDiaChi } from '../../lib/khach/dia-chi';
import { dienMotLo } from '../../lib/khach/dien-dia-chi';

const args = process.argv.slice(2);
const file = args.find((a, i) => !a.startsWith('--') && !(args[i - 1]?.startsWith('--') && !['--tu-dau', '--db-that'].includes(args[i - 1])));
const str = (n: string) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
const num = (n: string, d: number) => { const v = Number(str(n) ?? d); return Number.isFinite(v) ? v : d; };
if (!file || !existsSync(file)) { console.error('Thiếu hoặc sai đường dẫn DB.'); process.exit(2); }
if (/[\\/]thp[\\/]db[\\/]thp\.sqlite$/i.test(file) && !args.includes('--db-that')) {
  console.error('Đây là DB thật. Thử trên bản chép trước; muốn chạy DB thật thì thêm --db-that (chỉ khi có lệnh).');
  process.exit(2);
}
const han = Date.now() + num('--phut', 60) * 60000, lo = num('--lo', 1000), nghi = num('--nghi', 200);
const loginUrl = str('--do-login'), loginGiay = num('--dung-login-giay', 3);
const mocFile = `${file}.dien-dia-chi.json`;
let rowid = 0;
if (!args.includes('--tu-dau')) try { rowid = Number((JSON.parse(readFileSync(mocFile, 'utf8')) as { rowid?: number }).rowid) || 0; } catch { /* lần đầu */ }
const db = await openD1(file, { readers: 1 });
await taoBangDiaChi(db);
let dung = '';
process.on('SIGINT', () => { dung = 'bấm dừng'; });
const t0 = Date.now(), la = new Set<string>();
let don = 0, coDiaChi = 0, ghi = 0, soLo = 0, het = false;
while (!het && !dung) {
  if (Date.now() > han) { dung = 'hết giờ'; break; }
  if (loginUrl && soLo % 20 === 0) {
    const s = Date.now();
    try { await fetch(loginUrl, { signal: AbortSignal.timeout(15000) }); } catch { /* lỗi mạng = chậm */ }
    if ((Date.now() - s) / 1000 > loginGiay) { dung = 'web chậm'; break; }
  }
  const r = await dienMotLo(db, rowid, lo);
  rowid = r.rowid; don += r.don; coDiaChi += r.coDiaChi; ghi += r.ghi; het = r.het; soLo++;
  for (const t of r.tinhLa) la.add(t);
  writeFileSync(mocFile, JSON.stringify({ rowid, het }));
  if (soLo % 20 === 0) console.log(`${Math.round((Date.now() - t0) / 1000)}s: đọc ${don} đơn, ${coDiaChi} đơn có địa chỉ, ghi ${ghi}`);
  if (nghi > 0) await new Promise((x) => setTimeout(x, nghi));
}
const khach = await db.prepare('SELECT COUNT(*) AS n, SUM(mien IS NULL) AS la FROM customer_address').first<{ n: number; la: number }>();
console.log(`${het ? 'XONG' : `DỪNG (${dung}), chạy lại để đi tiếp`}: ${don} đơn, ${coDiaChi} có địa chỉ, ${Math.round((Date.now() - t0) / 1000)}s. Bảng có ${khach?.n ?? 0} khách, ${khach?.la ?? 0} khách chưa rõ tỉnh.`);
if (la.size) console.log(`Tên tỉnh lạ: ${[...la].slice(0, 40).join(', ')}`);
process.exit(0);
