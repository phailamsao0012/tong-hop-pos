// Chấm hàm xếp "lý do không chốt" trên ghi chú đã được người đọc xếp tay (chạy ở PC, tệp nằm ngoài kho mã).
// Tệp vào: mỗi dòng một JSON {"note": "...", "nhan": "gia_cao"}; `nhan` là mã nhóm trong NHOM_LY_DO, có thể thêm "nhan2" nếu ghi chú có hai lý do.
// Chạy: node --import tsx scripts/pc/cham-ly-do.ts <tệp.jsonl> [--sai]
// Mặc định chỉ in số đếm. `--sai` in thêm ghi chú xếp sai để đọc ngay trên máy; đừng chép phần đó vào kho mã hay tin nhắn.
import { readFileSync } from 'node:fs';
import { NHOM_LY_DO, xepLyDo, type LyDo } from '../../lib/reports/ly-do-chot';

const [tep, ...co] = process.argv.slice(2);
if (!tep) { console.error('Thiếu tệp: node --import tsx scripts/pc/cham-ly-do.ts <tệp.jsonl> [--sai]'); process.exit(1); }
const ds = readFileSync(tep, 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l) as { note: string; nhan: string; nhan2?: string });
const la = ds.filter((d) => !Object.hasOwn(NHOM_LY_DO, d.nhan));
if (la.length) { console.error(`${la.length} dòng có nhãn lạ. Nhãn hợp lệ: ${Object.keys(NHOM_LY_DO).join(', ')}`); process.exit(1); }

const lech = new Map<string, number>(), tu = new Map<string, { dung: number; sai: number }>(), sai: string[] = [];
let dung = 0, dungPhu = 0;
for (const d of ds) {
  const r = xepLyDo(d.note), ok = r.chinh === d.nhan;
  if (ok) dung++; else { lech.set(`${d.nhan} -> ${r.chinh}`, (lech.get(`${d.nhan} -> ${r.chinh}`) ?? 0) + 1); sai.push(`[${d.nhan} -> ${r.chinh}; ${(r.khop[r.chinh] ?? []).join(', ')}] ${d.note}`); }
  if (ok || r.phu.includes(d.nhan as LyDo) || r.chinh === d.nhan2) dungPhu++;
  for (const k of r.khop[r.chinh] ?? []) { const o = tu.get(`${r.chinh}: ${k}`) ?? { dung: 0, sai: 0 }; if (ok) o.dung++; else o.sai++; tu.set(`${r.chinh}: ${k}`, o); }
}
const pt = (n: number) => `${n}/${ds.length} (${ds.length ? (n / ds.length * 100).toFixed(1) : 0}%)`;
console.log(`Nhóm chính đúng: ${pt(dung)}\nLý do đúng có mặt ở chính hoặc phụ: ${pt(dungPhu)}\n\nXếp lệch (người đọc -> hàm):`);
for (const [k, n] of [...lech].sort((a, b) => b[1] - a[1])) console.log(`  ${n}  ${k}`);
console.log('\nTừ khoá có lần sai (sai/đúng):');
for (const [k, o] of [...tu].filter(([, o]) => o.sai).sort((a, b) => b[1].sai - a[1].sai)) console.log(`  ${o.sai}/${o.dung}  ${k}`);
if (co.includes('--sai')) console.log(`\nGhi chú xếp sai:\n${sai.join('\n')}`);
