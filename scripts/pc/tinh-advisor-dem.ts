// CHỈ CHẠY TRÊN PC, khi Đầu não ra lệnh. Tính tay MỘT LẦN các bản "Dự đoán & khuyến nghị" (lib/reports/advisor-dem.ts) cho kỳ Hôm qua,
// dùng cho ngày vừa lên bản (đêm chưa kịp tính). Bình thường việc đêm 04h30–06h tự tính; ban ngày web không tính.
// Mặc định từ chối DB thật C:\thp\db\thp.sqlite: muốn chạy DB thật phải thêm --db-that. Chỉ in khoá, số giây; không in số kinh doanh.
// Chạy: npx tsx --import ./tests/support/register.mjs scripts/pc/tinh-advisor-dem.ts <db> [--db-that]
import { openD1 } from '../../pc/d1';
import { ADVISOR_SHAPES, advisorDemKey, advisorPosSets, buildAdvisorDem } from '../../lib/reports/advisor-dem';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
if (!file) { console.error('Thiếu đường dẫn DB.'); process.exit(2); }
if (/[\\/]thp[\\/]db[\\/]thp\.sqlite$/i.test(file) && !args.includes('--db-that')) {
  console.error('Đây là DB thật. Muốn chạy DB thật thì thêm --db-that (chỉ khi có lệnh).');
  process.exit(2);
}
const db = await openD1(file, { readers: 1 });
const t0 = Date.now();
let n = 0;
for (const posIds of advisorPosSets()) for (const shape of ADVISOR_SHAPES) {
  const t = Date.now();
  await buildAdvisorDem(db, posIds, shape);
  n++;
  console.log(`${advisorDemKey(posIds, shape.team, shape.depts)} ${((Date.now() - t) / 1000).toFixed(1)}s`);
}
console.log(`Xong ${n} bản trong ${((Date.now() - t0) / 1000).toFixed(0)}s`);
process.exit(0);
