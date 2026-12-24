// Đo ghi chú CSKH về web nhanh hay chậm (plan 2026-12-17-ghi-chu-trong-ngay, mục 6 "Kiểm"). CHỈ ĐỌC database của web, chỉ in số đếm:
// không mã hay tên nhân viên, không tên khách, không nội dung ghi chú. Không gọi Pancake.
//   node do-ghi-chu.mjs <đường dẫn thp.sqlite> [ngày cuối YYYY-MM-DD, mặc định hôm nay] [số ngày, mặc định 7]
// "Về web lúc" = customer_notes.fetched_at. Ghi chú được sửa lại sau đó thì mốc này là lúc sửa, nên số trễ là số cao nhất có thể.
import { DatabaseSync } from 'node:sqlite';

const [, , tep, ngayCuoi, soNgay = '7'] = process.argv;
if (!tep) { console.error('Thiếu đường dẫn database.'); process.exit(1); }
const db = new DatabaseSync(tep, { readOnly: true });
db.exec('PRAGMA busy_timeout=5000');

const GIO = 3600000, NGAY = 24 * GIO;
const ms = (s) => Date.parse(/Z$|[+-]\d\d:\d\d$/.test(s) ? s : `${s}Z`);
const vn = (t) => new Date(t + 7 * GIO).toISOString();
const homNay = vn(Date.now()).slice(0, 10), cuoi = ngayCuoi || homNay;
const dauNgay = (d) => Date.parse(`${d}T00:00:00Z`) - 7 * GIO;
const utc19 = (t) => new Date(t).toISOString().slice(0, 19);
const pc = (n, tong) => (tong ? `${(Math.round((n / tong) * 1000) / 10).toString().replace('.', ',')}%` : '-');
const giua = (a, q) => (a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * q))] : null);

const so = JSON.parse(db.prepare("SELECT value FROM app_settings WHERE key='notes_by_staff_v1'").get()?.value ?? '{}');
const cacPos = [...new Set(Object.keys(so.at ?? {}).map((k) => k.slice(0, k.indexOf(':'))))].sort();
const nguoiGiu = (p) => new Set(so.holders?.[p]?.ids ?? []);
const nhanVien = (p) => { const g = nguoiGiu(p); return new Set(Object.keys(so.at ?? {}).filter((k) => k.startsWith(`${p}:`)).map((k) => k.slice(p.length + 1)).filter((u) => !g.has(u))); };

console.log(`Đo lúc ${vn(Date.now()).slice(0, 16).replace('T', ' ')} giờ VN, ${soNgay} ngày tới hết ${cuoi}. Đơn vị: số ghi chú của nhân viên CSKH.`);

// 1. Sổ lượt đọc lúc này.
console.log('\n1. SỔ LƯỢT ĐỌC (POS | CSKH | có mốc hôm nay | chậm nhất, phút | quá 60 phút | người giữ khách | chậm nhất, phút | chốt ngày)');
for (const p of cacPos) {
  const dong = (ids) => {
    const moc = [...ids].map((u) => so.from?.[`${p}:${u}`]).filter((x) => x && vn(ms(x)).slice(0, 10) === homNay).map((x) => Math.round((Date.now() - ms(x)) / 60000));
    return { co: moc.length, max: moc.length ? Math.max(...moc) : '-', qua: moc.filter((m) => m > 60).length };
  };
  const nv = nhanVien(p), g = nguoiGiu(p), a = dong(nv), b = dong(g), chot = so.closed?.[p];
  console.log(`${p} | ${nv.size} | ${a.co} | ${a.max} | ${a.qua} | ${g.size} (có mốc ${b.co}) | ${b.max} | ${chot ? vn(ms(chot)).slice(5, 16).replace('T', ' ') : 'chưa'}`);
}

// 2. Ghi chú trong kỳ.
const loai = ['khách của chính mình', 'khách của CSKH khác cùng POS', 'khách của người giữ khách đang được đọc', 'khách của người khác', 'khách chưa giao ai', 'không thấy khách'];
const cau = db.prepare(`SELECT n.author_id AS a, n.created_at AS c, n.fetched_at AS f, c.assigned_user_id AS g, c.customer_id AS k
  FROM customer_notes n LEFT JOIN pos_customers c ON c.pos_id=n.pos_id AND c.customer_id=n.customer_id
  WHERE n.pos_id=? AND n.created_at>=? AND n.created_at<?`);
const tu = dauNgay(cuoi) - (Number(soNgay) - 1) * NGAY, den = dauNgay(cuoi) + NGAY;
const tatCa = [];
for (const p of cacPos) {
  const nv = nhanVien(p), giu = nguoiGiu(p);
  for (const r of cau.iterate(p, utc19(tu), utc19(den))) {
    if (!nv.has(r.a)) continue;
    const l = !r.k ? 5 : !r.g ? 4 : r.g === r.a ? 0 : nv.has(r.g) ? 1 : giu.has(r.g) ? 2 : 3;
    const luc = ms(r.c), ve = ms(r.f);
    tatCa.push({ p, ngay: vn(luc).slice(0, 10), gio: Number(vn(luc).slice(11, 13)), l, tre: Math.max(0, Math.round((ve - luc) / 60000)), ve, luc });
  }
}
const nhom = (ds, f) => { const m = new Map(); for (const x of ds) { const k = f(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return m; };
const cacNgay = [...nhom(tatCa, (x) => x.ngay).entries()].sort(([a], [b]) => a.localeCompare(b));

console.log('\n2. THEO NGÀY (ngày | ghi chú | về trong 10 phút | 30 | 60 | 120 | sau 120 phút | nửa số ghi chú về trong, phút | 90% về trong, phút)');
for (const [d, ds] of cacNgay) {
  const t = ds.map((x) => x.tre), dem = (n) => pc(t.filter((x) => x <= n).length, t.length);
  console.log(`${d} | ${ds.length} | ${dem(10)} | ${dem(30)} | ${dem(60)} | ${dem(120)} | ${pc(t.filter((x) => x > 120).length, t.length)} | ${giua(t, 0.5)} | ${giua(t, 0.9)}`);
}

console.log('\n3. BÁO CÁO THIẾU BAO NHIÊU (ngày | ghi chú viết trước 17h00 mà về sau 17h00 | viết trước 18h00 mà về sau 18h00 | viết trước 22h00 mà về sau 22h00 | viết trước 18h00 mà về sau 22h00)');
for (const [d, ds] of cacNgay) {
  const moc = (viet, ve) => { const a = dauNgay(d) + viet * GIO, b = dauNgay(d) + ve * GIO, truoc = ds.filter((x) => x.luc < a); return `${truoc.filter((x) => x.ve >= b).length}/${truoc.length} (${pc(truoc.filter((x) => x.ve >= b).length, truoc.length)})`; };
  console.log(`${d} | ${moc(17, 17)} | ${moc(18, 18)} | ${moc(22, 22)} | ${moc(18, 22)}`);
}

console.log('\n4. GHI CHÚ NẰM TRÊN KHÁCH CỦA AI, cả kỳ (loại | số ghi chú | phần | về trong 60 phút | về sau 22h cùng ngày)');
for (let i = 0; i < loai.length; i++) {
  const ds = tatCa.filter((x) => x.l === i);
  console.log(`${loai[i]} | ${ds.length} | ${pc(ds.length, tatCa.length)} | ${pc(ds.filter((x) => x.tre <= 60).length, ds.length)} | ${ds.filter((x) => x.ve >= dauNgay(x.ngay) + 22 * GIO && x.luc < dauNgay(x.ngay) + 22 * GIO).length}`);
}

console.log('\n5. GIỜ VIẾT GHI CHÚ, cả kỳ (giờ: số ghi chú)');
const theoGio = nhom(tatCa, (x) => x.gio);
console.log(Array.from({ length: 24 }, (_, g) => `${g}h: ${theoGio.get(g)?.length ?? 0}`).join(' | '));
console.log(`Sau 18h00: ${pc(tatCa.filter((x) => x.gio >= 18).length, tatCa.length)}`);

console.log('\n6. THEO POS, cả kỳ (POS | ghi chú | về trong 60 phút | sau 120 phút | trên khách của người khác và khách chưa giao ai)');
for (const [p, ds] of [...nhom(tatCa, (x) => x.p).entries()].sort(([, a], [, b]) => b.length - a.length))
  console.log(`${p} | ${ds.length} | ${pc(ds.filter((x) => x.tre <= 60).length, ds.length)} | ${pc(ds.filter((x) => x.tre > 120).length, ds.length)} | ${pc(ds.filter((x) => x.l >= 3).length, ds.length)}`);
db.close();
