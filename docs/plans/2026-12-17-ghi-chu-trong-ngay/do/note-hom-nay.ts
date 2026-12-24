// Đo CHỈ ĐỌC (24/12/2026): cột "Note hôm nay" ở trang CSKH đang thiếu bao nhiêu so với ghi chú web đã có, và danh sách khách ngắn của
// người giữ khách dài bao nhiêu. Mở database chế độ chỉ đọc; chỉ in số đếm và số ms, không in mã người, tên, số điện thoại.
import { existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { cskhStaffByPos, holdersToWatch, loadNotesByStaff, HOLDER_WATCH_DAYS } from '@/lib/pancake/customers-sync';

const i = process.argv.indexOf('--db'), tep = i > 0 ? process.argv[i + 1] : '';
if (!tep || !existsSync(tep)) { console.error('Cách dùng: node note-hom-nay.mjs --db <thp.sqlite>'); process.exit(1); }
const sq = new DatabaseSync(tep, { readOnly: true });
sq.exec('PRAGMA busy_timeout=5000');
type Bind = string | number | null;
const prepare = (sql: string) => {
  const cau = (gan: Bind[]) => ({
    bind: (...x: Bind[]) => cau(x),
    all: async () => ({ results: sq.prepare(sql).all(...gan), success: true, meta: {} }),
    first: async (cot?: string) => { const r = sq.prepare(sql).get(...gan) as Record<string, unknown> | undefined; return r ? (cot ? r[cot] : r) : null; },
    run: async () => { throw new Error('Bản đo không được ghi'); },
  });
  return cau([]);
};
const db = { prepare } as unknown as D1Database;
const now = Date.now(), VN = 7 * 3600000, NGAY = 86400000, bat = performance.now();
const iso = (t: number) => new Date(t).toISOString().slice(0, 19), gio = (t: number) => new Date(t + VN).toISOString().slice(11, 16);
const dauNgay = Math.floor((now + VN) / NGAY) * NGAY - VN;
const mot = <T,>(sql: string, ...x: Bind[]) => sq.prepare(sql).get(...x) as T;
const nhieu = <T,>(sql: string, ...x: Bind[]) => sq.prepare(sql).all(...x) as T[];
const pt = (a: number, b: number) => (b ? `${Math.round((a / b) * 1000) / 10}%` : '-');
console.log(`Bây giờ ${gio(now)}`);
console.log(`Chỉ mục có sẵn: ${nhieu<{ name: string }>("SELECT name FROM sqlite_master WHERE type='index' AND name IN ('idx_pos_customers_assigned','idx_pos_customers_assigned_note','idx_customer_notes_customer','idx_customer_notes_pos_created','idx_pos_customers_customer') ORDER BY name").map((r) => r.name).join(', ')}`);
const pos = nhieu<{ id: string }>('SELECT id FROM pos_shops WHERE enabled=1 AND shop_id IS NOT NULL ORDER BY id').map((r) => r.id);
const state = await loadNotesByStaff(db, true), khoa = new Map<string, string[]>(), staff = await cskhStaffByPos(db, pos, khoa);
const moiCskh = new Set([...staff.values(), ...khoa.values()].flat());
for (const p of pos) {
  const co = staff.get(p) ?? [];
  if (!co.length) continue;
  const J = JSON.stringify(co), t24 = iso(now - NGAY), t0 = performance.now();
  // Khách của nhân viên CSKH có ghi chú trong 24 giờ theo bảng ghi chú của web, so với cột lần note cuối trên dòng khách (cột mà trang CSKH đếm).
  const that = mot<{ n: number; cot: number; qua20: number }>(`SELECT COUNT(*) AS n, SUM(cot) AS cot, SUM(qua20) AS qua20 FROM (SELECT DISTINCT n.customer_id, COALESCE(c.last_note_at,'')>=? AS cot, COALESCE(c.last_note_at,'')<? AS qua20
    FROM customer_notes n INDEXED BY idx_customer_notes_pos_created JOIN pos_customers c INDEXED BY idx_pos_customers_customer ON c.pos_id=n.pos_id AND c.customer_id=n.customer_id
    WHERE n.pos_id=? AND n.created_at>=? AND c.assigned_user_id IN (SELECT value FROM json_each(?)))`, t24, iso(now - 20 * NGAY), p, t24, J);
  const web = mot<{ n: number }>('SELECT COUNT(*) AS n FROM json_each(?) u CROSS JOIN pos_customers c INDEXED BY idx_pos_customers_assigned_note WHERE c.assigned_user_id=u.value AND c.last_note_at>=? AND c.pos_id=?', J, t24, p);
  console.log(`\n${p}: ${co.length} nhân viên CSKH, đo ${Math.round(performance.now() - t0)} ms`);
  console.log(`  khách CSKH có ghi chú trong 24 giờ: bảng ghi chú có ${that.n}, cột "Note hôm nay" đang đếm ${web.n}, tức ${pt(Number(that.cot ?? 0), that.n)}; đang bị xếp nhầm vào "quá 20 ngày / chưa note": ${that.qua20 ?? 0}`);
  // Danh sách khách của Pancake kèm đủ ghi chú hay chỉ vài ghi chú mới nhất: xem số ghi chú trên dòng khách so với số web đang giữ.
  const gc = nhieu<{ k: number; co: number }>(`SELECT c.note_count AS k, (SELECT COUNT(*) FROM customer_notes n WHERE n.pos_id=c.pos_id AND n.customer_id=c.customer_id) AS co
    FROM json_each(?) u CROSS JOIN pos_customers c INDEXED BY idx_pos_customers_assigned_note WHERE c.assigned_user_id=u.value AND c.last_note_at>=? AND c.pos_id=?`, J, iso(now - 7 * NGAY), p);
  const dem = new Map<number, number>(); for (const g of gc) dem.set(g.k, (dem.get(g.k) ?? 0) + 1);
  const lon = Math.max(0, ...dem.keys());
  console.log(`  ${gc.length} khách có note 7 ngày: số ghi chú nhiều nhất trên một khách ${lon} (${dem.get(lon) ?? 0} khách đúng bằng số này); từ 5: ${gc.filter((g) => g.k >= 5).length}, từ 10: ${gc.filter((g) => g.k >= 10).length}, từ 20: ${gc.filter((g) => g.k >= 20).length}, từ 50: ${gc.filter((g) => g.k >= 50).length}; web giữ ít hơn: ${gc.filter((g) => g.co < g.k).length}, bằng: ${gc.filter((g) => g.co === g.k).length}, nhiều hơn: ${gc.filter((g) => g.co > g.k).length}`);
}
console.log('\nNgười giữ khách và khách của CSKH đã khoá tài khoản:');
for (const p of pos) {
  const co = staff.get(p) ?? [];
  if (!co.length) continue;
  const tu = iso(now - HOLDER_WATCH_DAYS * NGAY), t0 = performance.now(), gan = iso(now - 7 * NGAY), hn = iso(dauNgay);
  const kh90 = (u: string) => mot<{ n: number }>('SELECT COUNT(*) AS n FROM pos_customers INDEXED BY idx_pos_customers_assigned WHERE pos_id=? AND assigned_user_id=? AND last_note_at>=?', p, u, tu).n;
  const giu = state.holders[p]?.ids ?? [], luc = new Date(dauNgay + 14 * 3600000);
  const ds = holdersToWatch(p, co, { ...state, rest: {}, slowUntil: {}, holders: Object.fromEntries(Object.entries(state.holders).map(([k, h]) => [k, { ...h, at: luc.toISOString() }])) }, luc);
  console.log(`\n  ${p}: ${giu.length} người giữ khách, trong đó ${giu.filter((u) => moiCskh.has(u)).length} là CSKH đã khoá hoặc của POS khác; ban ngày hỏi thêm khách của ${ds.length} người`);
  for (const u of giu) console.log(`    ${state.pages[`${p}:${u}`] ?? '?'} trang, ${kh90(u)} khách có note trong 90 ngày${ds.includes(u) ? '' : ' (không hỏi thêm)'}`);
  if (ds.length) { const n = ds.map(kh90), goi = n.reduce((a, x) => a + Math.ceil(x / 100), 0); console.log(`    một vòng ${goi} lượt gọi, khoảng ${Math.ceil(goi / 5) * 5} phút`); }
  // Khách đứng tên CSKH không còn hoạt động ở POS này mà cũng không được tính là người giữ khách.
  const nghi = [...moiCskh].filter((u) => !co.includes(u) && !giu.includes(u)).map((u) => ({ u, n: kh90(u) })).filter((x) => x.n);
  const N = JSON.stringify(nghi.map((x) => x.u));
  const gh = mot<{ hn: number; b7: number; tat7: number }>(`SELECT SUM(ngoai AND luc>=?) AS hn, SUM(ngoai) AS b7, COUNT(*) AS tat7 FROM (SELECT n.created_at AS luc, c.assigned_user_id IN (SELECT value FROM json_each(?)) AS ngoai
    FROM customer_notes n INDEXED BY idx_customer_notes_pos_created JOIN pos_customers c INDEXED BY idx_pos_customers_customer ON c.pos_id=n.pos_id AND c.customer_id=n.customer_id WHERE n.pos_id=? AND n.created_at>=?)`, hn, N, p, gan);
  console.log(`    CSKH đã khoá hoặc của POS khác còn đứng tên khách: ${nghi.length} người, ${nghi.reduce((a, x) => a + x.n, 0)} khách có note trong 90 ngày (${nghi.reduce((a, x) => a + Math.ceil(x.n / 100), 0)} lượt gọi); ghi chú trên khách của họ: hôm nay ${gh.hn ?? 0}, 7 ngày ${gh.b7 ?? 0} trên ${gh.tat7} (${pt(Number(gh.b7 ?? 0), gh.tat7)}); đo ${Math.round(performance.now() - t0)} ms`);
}
console.log(`\nXong trong ${Math.round(performance.now() - bat)} ms, chỉ đọc.`);
sq.close();
