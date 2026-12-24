// Xem trước CHỈ ĐỌC (24/12/2026): chạy đúng mã tính mốc giờ của mục Cuộc gọi (bản sắp lên) trên database thật, in câu mà web sẽ hiện.
// Mở database chế độ chỉ đọc; chỉ in câu chữ, số đếm và số ms, không in mã người, tên, số điện thoại.
import { existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { docDuToi } from '@/lib/reports/du-toi';
import { cskhStaffByPos, holdersToWatch, loadNotesByStaff, HOLDER_WATCH_DAYS } from '@/lib/pancake/customers-sync';

const i = process.argv.indexOf('--db'), tep = i > 0 ? process.argv[i + 1] : '';
if (!tep || !existsSync(tep)) { console.error('Cách dùng: node xem-moc-that.mjs --db <thp.sqlite>'); process.exit(1); }
const sq = new DatabaseSync(tep, { readOnly: true });
sq.exec('PRAGMA busy_timeout=5000');
type Bind = string | number | null;
// D1 tối thiểu trên node:sqlite, chỉ có đường đọc: câu nào ghi thì database chỉ đọc tự từ chối.
const prepare = (sql: string) => {
  const cau = (gan: Bind[]) => ({
    bind: (...x: Bind[]) => cau(x),
    all: async () => ({ results: sq.prepare(sql).all(...gan), success: true, meta: {} }),
    first: async (cot?: string) => { const r = sq.prepare(sql).get(...gan) as Record<string, unknown> | undefined; return r ? (cot ? r[cot] : r) : null; },
    run: async () => { throw new Error('Bản xem trước không được ghi'); },
  });
  return cau([]);
};
const db = { prepare } as unknown as D1Database;
(globalThis as unknown as { __THP_ENV__: { DB?: D1Database } }).__THP_ENV__.DB = db;

const now = Date.now(), VN = 7 * 3600000, gio = (t: number) => new Date(t + VN).toISOString().slice(11, 16), ngay = new Date(now + VN).toISOString().slice(0, 10);
const dauNgay = Math.floor((now + VN) / 86400000) * 86400000 - VN;
console.log(`Bây giờ ${gio(now)}`);
const pos = (sq.prepare('SELECT id FROM pos_shops WHERE enabled=1 AND shop_id IS NOT NULL ORDER BY id').all() as { id: string }[]).map((r) => r.id);
const state = await loadNotesByStaff(db, true), khoa = new Map<string, string[]>(), staff = await cskhStaffByPos(db, pos, khoa);
for (const [ten, ids] of [...pos.map((p) => [p, [p]] as const), ['CẢ CÔNG TY', pos] as const]) for (const team of ['cskh', 'all'] as const) {
  if (team === 'all' && ids.length === 1) continue;
  const t = performance.now(), k = await docDuToi(db, { posIds: ids, start: ngay, end: ngay, team, now }), ms = Math.round((performance.now() - t) * 10) / 10;
  const nhan = [...k.nguoi.values()].filter((n) => n.duToiNhan).length;
  console.log(`\n${ten}${team === 'all' ? ' (bộ lọc Tất cả)' : ''}: ${k.the ? `[${k.the.muc}] "${k.the.chu}" (${k.the.nguoi} nhân viên CSKH, ${k.the.cham} người chậm hơn 60 phút, ${nhan} người có chữ nhỏ dưới tên)` : 'không có mốc'}; khoá giữa ngày ${k.ngung.size}; tính ${ms} ms`);
  if (k.the) console.log(`   giải thích: ${k.the.giai}`);
}
console.log('\nNgười có mốc hôm nay trong sổ mà không nằm trong danh sách CSKH lúc này:');
for (const p of pos) {
  const co = new Set(staff.get(p) ?? []), kh = new Set(khoa.get(p) ?? []), giu = new Set(state.holders[p]?.ids ?? []), dem: Record<string, string[]> = {};
  for (const [k, v] of Object.entries(state.from ?? {})) {
    const u = k.slice(p.length + 1), t = Date.parse(v);
    if (!k.startsWith(`${p}:`) || !(t >= dauNgay) || co.has(u)) continue;
    const r = sq.prepare('SELECT COALESCE(is_active,1) AS con FROM pos_users WHERE pos_id=? AND user_id=? LIMIT 1').get(p, u) as { con: number } | undefined;
    const loai = giu.has(u) ? 'người giữ khách' : kh.has(u) ? 'CSKH đã khoá tài khoản' : !r ? 'không còn trong danh sách nhân viên' : r.con ? 'còn làm, không phải CSKH, không còn là người giữ khách' : 'đã khoá, không phải CSKH';
    (dem[loai] ??= []).push(gio(t));
  }
  console.log(`  ${p}: ${Object.entries(dem).map(([k, x]) => `${k}: ${x.length} (mốc ${x.sort().join(', ')})`).join('; ') || 'không có'}; CSKH chưa có mốc hôm nay: ${[...co].filter((u) => !(Date.parse(state.from?.[`${p}:${u}`] ?? '') >= dauNgay)).length}/${co.size}`);
}
console.log('\nKhách của người giữ nhiều trang mà ban ngày sẽ được hỏi theo danh sách ngắn:');
for (const p of pos) {
  // Lấy lúc 14:00 hôm nay để kết quả không phụ thuộc giờ chạy lệnh này.
  const luc = new Date(dauNgay + 14 * 3600000), ids = holdersToWatch(p, staff.get(p) ?? [], { ...state, rest: {}, holders: Object.fromEntries(Object.entries(state.holders).map(([k, h]) => [k, { ...h, at: luc.toISOString() }])) }, luc);
  const tu = new Date(now - HOLDER_WATCH_DAYS * 86400000).toISOString().slice(0, 19), t = performance.now();
  const n = ids.map((u) => (sq.prepare('SELECT COUNT(*) AS n FROM pos_customers INDEXED BY idx_pos_customers_assigned WHERE pos_id=? AND assigned_user_id=? AND last_note_at>=?').get(p, u, tu) as { n: number }).n), tong = n.reduce((a, b) => a + b, 0);
  if (ids.length) console.log(`  ${p}: ${ids.length} người, ${tong} khách, khoảng ${Math.ceil(tong / 100)} lượt gọi một vòng, 5 lượt mỗi 5 phút thì ${Math.ceil(tong / 500) * 5} phút một vòng (đếm ${Math.round(performance.now() - t)} ms)`);
}
sq.close();
