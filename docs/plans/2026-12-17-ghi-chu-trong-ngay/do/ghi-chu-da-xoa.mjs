// Pancake có trả giờ xoá của ghi chú không, và web đang đếm bao nhiêu ghi chú đã xoá (plan 2026-12-17-ghi-chu-trong-ngay, mục 11).
// CHỈ ĐỌC database của web, chỉ in số đếm: không mã, không tên, không nội dung ghi chú. Không gọi Pancake.
//   node --no-warnings ghi-chu-da-xoa.mjs <đường dẫn thp.sqlite> [số đơn mới nhất cần xem, mặc định 5000]
import { DatabaseSync } from 'node:sqlite';

const [, , tep, soDon = '5000'] = process.argv;
if (!tep) { console.error('Thiếu đường dẫn database.'); process.exit(1); }
const db = new DatabaseSync(tep, { readOnly: true });
db.exec('PRAGMA busy_timeout=5000');
const t0 = Date.now(), pt = (n, tong) => (tong ? `${((n / tong) * 100).toFixed(2).replace('.', ',')}%` : '-');

// 1. Ghi chú kèm trong JSON gốc của đơn: có cái nào mang removed_at không.
let don = 0, coGhiChu = 0, ghiChu = 0, coTruong = 0;
const daXoa = new Set();
for (const { raw_json: j } of db.prepare('SELECT raw_json FROM raw_pos_order_json ORDER BY rowid DESC LIMIT ?').iterate(Number(soDon))) {
  don++;
  let ds;
  try { ds = JSON.parse(j)?.customer?.notes; } catch { continue; }
  if (!Array.isArray(ds) || !ds.length) continue;
  coGhiChu++;
  for (const n of ds) {
    if (!n?.id) continue;
    ghiChu++;
    if ('removed_at' in n) coTruong++;
    if (n.removed_at) daXoa.add(String(n.id));
  }
}
const cot = db.prepare('PRAGMA table_info(customer_notes)').all().some((c) => c.name === 'removed_at');
const tim = db.prepare(`SELECT ${cot ? 'removed_at' : 'NULL'} AS x FROM customer_notes WHERE id=?`);
const luu = [...daXoa].map((id) => tim.get(id)).filter(Boolean);
console.log(`1. JSON gốc của ${don} đơn mới nhất: ${coGhiChu} đơn có ghi chú khách, ${ghiChu} ghi chú, ${coTruong} có trường removed_at.`);
console.log(`   Đã xoá trên Pancake: ${daXoa.size} ghi chú khác nhau (${pt(daXoa.size, ghiChu)}); web đang lưu ${luu.length}, trong đó đã đánh dấu ${luu.filter((r) => r.x).length}, còn đếm ${luu.filter((r) => !r.x).length}.`);

// 2. Sau khi bản mới lên: đã đánh dấu bao nhiêu ghi chú trong 62 ngày.
if (!cot) console.log('2. Bảng ghi chú chưa có cột removed_at (bản web đang chạy chưa có phần này).');
else {
  console.log('2. Ghi chú 62 ngày (POS | đang lưu | đã đánh dấu xoá | tỉ lệ)');
  const tu = new Date(Date.now() - 62 * 86400000).toISOString().slice(0, 19);
  for (const { pos } of db.prepare('SELECT id AS pos FROM pos_shops WHERE enabled=1 AND shop_id IS NOT NULL ORDER BY 1').all()) {
    const r = db.prepare('SELECT COUNT(*) AS n, SUM(removed_at IS NOT NULL) AS x FROM customer_notes WHERE pos_id=? AND created_at>=?').get(pos, tu);
    if (r.n) console.log(`   ${pos} | ${r.n} | ${r.x} | ${pt(Number(r.x), r.n)}`);
  }
}
console.log(`Xong sau ${((Date.now() - t0) / 1000).toFixed(1)} giây.`);
