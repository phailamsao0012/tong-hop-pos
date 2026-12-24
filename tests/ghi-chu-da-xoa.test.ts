// Ghi chú bị xoá trên Pancake thì web thôi đếm, dòng vẫn giữ (plan 2026-12-17-ghi-chu-trong-ngay mục 11, 25/12/2026).
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { d1, emptyDb } from './support/d1-sqlite';
import { customerStatements, noteStatements, syncCustomersBackfill, syncCustomersRecent, syncNotesByStaff, type CustomerCursor, type NotesByStaffState } from '../lib/pancake/customers-sync';
import { ensureNoteRemovedAt } from '../lib/pancake/note-removed';
import { loadNotesPending } from '../lib/pancake/notes-pending';
import { setPancakeTransport, type SourceCustomer, type SourceNote } from '../lib/pancake/pancake';
import { demCuocTheoNgay } from '../lib/reports/calls-count';
import { buildCallsDay, demCuocNhanh } from '../lib/reports/calls-daily';
import { callsHistory } from '../lib/reports/calls-history';
import { customerNotesFull } from '../lib/reports/care-notes';
import { careReport } from '../lib/reports/care-report';

const POS_ID = 'oxytetra', now = new Date('2026-12-24T03:00:00Z'); // 10h00 giờ VN
const shop = { id: POS_ID, shop_id: '1' };
const giay = (gio: string) => Date.parse(`2026-12-${gio}:00Z`) / 1000;
const note = (id: string, gio: string, them: Partial<SourceNote> = {}): SourceNote => ({ id, message: `Ghi chú ảo ${id}`, created_at: giay(gio), created_by: { id: 'cs1', name: 'NV ảo' }, ...them });
const xoa = (n: SourceNote, gio = '24T02:45'): SourceNote => ({ ...n, removed_at: giay(gio) });
const cust = (id: string, notes: SourceNote[]): SourceCustomer => ({ id, customer_id: `${id}-src`, name: 'Khách ảo', assigned_user_id: 'cs1', updated_at: '2026-12-24T02:50:00', phone_numbers: ['0900000000'], notes });
const so = (): NotesByStaffState => ({ at: {}, hot: {}, hour: {}, slowUntil: {}, pages: {}, next: {}, holders: {}, saved: '' });
const sau = (phut: number) => new Date(now.getTime() + phut * 60000);

function fixture(t: { after: (fn: () => void) => void }) {
  const f = emptyDb();
  t.after(() => { f.raw.close(); setPancakeTransport(async () => { throw new Error('Transport closed'); }); });
  f.raw.prepare("INSERT INTO pos_shops (id,name,status,enabled) VALUES (?,?,'connected',1) ON CONFLICT DO NOTHING").run(POS_ID, 'POS ảo');
  const dem = async (day = '2026-12-24') => { const r = await demCuocTheoNgay(f.db, { posIds: [POS_ID], start: day, end: day, now: now.getTime() }); return r.reduce((s, x) => [s[0] + x.notes, s[1] + x.tong.cuoc], [0, 0]); };
  const con = () => (f.raw.prepare('SELECT id, removed_at IS NOT NULL AS xoa FROM customer_notes ORDER BY id').all() as { id: string; xoa: number }[]).map((r) => `${r.id}${r.xoa ? ' xoá' : ''}`);
  const dong = (id: string) => { const r = f.raw.prepare('SELECT last_note_at AS luc, note_count AS so FROM pos_customers WHERE customer_id=?').get(id) as { luc: string | null; so: number }; return [r.luc, r.so]; };
  const luu = async (l: SourceCustomer[]) => { for (const c of l) await f.db.batch(customerStatements(f.db, POS_ID, c, '2026-12-23T03:00:00.000Z')); };
  return { ...f, dem, con, dong, luu };
}

void test('ghi chú đã xoá: quét lại thì thôi đếm và lùi lần note cuối, dòng vẫn giữ; khôi phục thì đếm lại', async (t) => {
  const f = fixture(t);
  await f.luu([cust('a', []), cust('b', [note('b0', '10T03:00')]), cust('c', [])]);
  const a1 = note('a1', '24T01:00'), a2 = note('a2', '24T02:00'), b0 = note('b0', '10T03:00'), b1 = note('b1', '24T01:30'), c1 = note('c1', '24T01:40');
  let live: SourceCustomer[] = [cust('a', [a1, a2]), cust('b', [b0, b1]), cust('c', [c1])];
  const goi: string[] = [];
  setPancakeTransport(async (url) => { goi.push(url.pathname); return Response.json({ success: true, data: live }); });
  const state = so(), pending = await loadNotesPending(f.db);
  const quet = (phut: number) => syncNotesByStaff(f.db, shop, 'k', ['cs1'], state, sau(phut), Infinity, undefined, undefined, pending);
  assert.equal((await quet(0)).newNotes, 4);
  assert.deepEqual([await f.dem(), f.dong('a'), f.dong('b'), f.dong('c')], [[4, 4], ['2026-12-24T02:00:00', 2], ['2026-12-24T01:30:00', 2], ['2026-12-24T01:40:00', 1]]);

  // Xoá ghi chú mới nhất của a, ghi chú duy nhất trong ngày của b, ghi chú duy nhất của c.
  live = [cust('a', [a1, xoa(a2)]), cust('b', [b0, xoa(b1)]), cust('c', [xoa(c1)])];
  const r = await quet(31);
  assert.deepEqual([r.removed, r.newNotes, r.errors], [3, 0, 0]);
  assert.deepEqual([await f.dem(), f.con()], [[1, 1], ['a1', 'a2 xoá', 'b0', 'b1 xoá', 'c1 xoá']]);
  assert.deepEqual([f.dong('a'), f.dong('b'), f.dong('c')], [['2026-12-24T01:00:00', 1], ['2026-12-10T03:00:00', 1], [null, 0]]);
  // Lượt sau không đánh dấu lại, không xếp hàng chờ.
  assert.deepEqual([(await quet(62)).removed, pending.customers[POS_ID] ?? [], goi.length], [0, [], 3]);

  live = [cust('a', [a1, a2]), cust('b', [b0, xoa(b1)]), cust('c', [xoa(c1)])];
  assert.equal((await quet(93)).removed, 0);
  assert.deepEqual([await f.dem(), f.con()], [[2, 2], ['a1', 'a2', 'b0', 'b1 xoá', 'c1 xoá']]);
  assert.deepEqual(f.dong('a'), ['2026-12-24T02:00:00', 2]);
});

void test('ghi chú đã xoá: chưa từng lưu thì không thêm dòng; ghi chú mới hơn giữ lần note cuối; trong lượt vừa thấy còn sống thì chưa đánh dấu', async (t) => {
  const f = fixture(t), chung = note('chung', '24T01:00');
  await f.luu([cust('a', [chung]), cust('b', [note('b1', '24T01:10'), note('b2', '24T02:20')])]);
  setPancakeTransport(async () => Response.json({ success: true, data: [cust('a', [xoa(chung)]), cust('gop', [chung]), cust('b', [xoa(note('b1', '24T01:10')), note('b2', '24T02:20'), xoa(note('la', '24T01:20'))])] }));
  const r = await syncNotesByStaff(f.db, shop, 'k', ['cs1'], so(), now);
  assert.deepEqual([r.removed, f.con(), f.dong('b')], [1, ['b1 xoá', 'b2', 'chung'], ['2026-12-24T02:20:00', 2]]);
});

void test('ghi chú đã xoá: ghi chú kèm đơn và load_customer_notes chỉ được đánh dấu, không được bỏ dấu; danh sách khách thì được', async (t) => {
  const f = fixture(t), n = note('n1', '24T01:00'), ghi = async (x: SourceNote, nguon: 'customer' | 'full' | 'order') => { const s = noteStatements(f.db, POS_ID, 'a', null, [x], now.toISOString(), nguon); if (s.length) await f.db.batch(s); return f.con()[0]; };
  assert.equal(await ghi(n, 'order'), 'n1');
  assert.equal(await ghi(xoa(n), 'order'), 'n1 xoá');
  assert.equal(await ghi(n, 'order'), 'n1 xoá', 'bản kèm đơn có thể cũ');
  assert.equal(await ghi({ ...n, message: 'sửa chữ' }, 'order'), 'n1 xoá');
  assert.equal(await ghi(n, 'full'), 'n1 xoá', 'load_customer_notes chưa chắc kèm giờ xoá');
  assert.equal(await ghi({ ...n, message: 'sửa chữ nữa' }, 'full'), 'n1 xoá');
  assert.deepEqual({ ...f.raw.prepare('SELECT message, source FROM customer_notes').get() }, { message: 'sửa chữ nữa', source: 'order' });
  assert.equal(await ghi(n, 'customer'), 'n1');
  assert.equal(await ghi(xoa(n), 'full'), 'n1 xoá');
  await ghi(note('n2', '24T01:05'), 'full');
  assert.equal((f.raw.prepare("SELECT source FROM customer_notes WHERE id='n2'").get() as { source: string }).source, 'customer', 'cột source giữ hai giá trị cũ');
  assert.equal(await ghi(n, 'customer'), 'n1');
  // Giờ xoá là chuỗi hoặc giá trị lạ thì vẫn là đã xoá.
  assert.equal(await ghi({ ...n, removed_at: '2026-12-24T02:45:00' }, 'customer'), 'n1 xoá');
  assert.equal((f.raw.prepare("SELECT removed_at AS r FROM customer_notes WHERE id='n1'").get() as { r: string }).r, '2026-12-24T02:45:00');
});

void test('ghi chú đã xoá: khách có ghi chú mới nhất bị xoá không còn bị hỏi lại mỗi lượt', async (t) => {
  const f = fixture(t), c = cust('a', [note('a1', '10T03:00'), xoa(note('a2', '24T01:00'))]), goi: string[] = [];
  setPancakeTransport(async (url) => { goi.push(url.pathname.split('/').at(-1)!); return Response.json(url.pathname.endsWith('load_customer_notes') ? { customer_notes: [{ notes: c.notes }] } : { success: true, data: [c] }); });
  const luot = async () => { goi.length = 0; await syncCustomersRecent(f.db, { id: POS_ID, shop_id: '1' }, 'k'); return [...goi]; };
  assert.deepEqual(await luot(), ['customers', 'load_customer_notes']);
  assert.deepEqual([f.dong('a'), await luot()], [['2026-12-10T03:00:00', 1], ['customers']]);
});

void test('ghi chú đã xoá: ghi chú của ngày cũ chỉ rà ở vòng chốt ngày và vòng duyệt đêm, lùi tối đa 62 ngày', async (t) => {
  const f = fixture(t), cu = note('cu', '10T03:00'), xa = { ...note('xa', '10T03:00'), created_at: Date.parse('2026-10-20T03:00:00Z') / 1000 }, moi = note('moi', '20T03:00');
  await f.luu([cust('a', [cu, xa, moi])]);
  const live = [cust('a', [xoa(cu), xoa(xa), moi])];
  setPancakeTransport(async () => Response.json({ success: true, data: live, total_entries: 1 }));
  const quet = (luc: string) => syncNotesByStaff(f.db, shop, 'k', ['cs1'], so(), new Date(luc));
  assert.deepEqual([(await quet('2026-12-24T07:00:00Z')).removed, f.con()], [0, ['cu', 'moi', 'xa']], 'ban ngày chỉ hôm nay và hôm qua');
  assert.deepEqual([(await quet('2026-12-24T11:05:00Z')).removed, f.con(), f.dong('a')], [1, ['cu xoá', 'moi', 'xa'], ['2026-12-20T03:00:00', 3]], 'vòng chốt 18h05: lùi 62 ngày');

  // Vòng duyệt đêm: khách không đổi gì khác, danh sách khách vẫn giống bản đã lưu.
  f.raw.exec("UPDATE customer_notes SET removed_at=NULL");
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-24T16:00:00Z') });
  await f.luu(live); // hai cột trên dòng khách đã đúng từ trước
  f.raw.exec("UPDATE customer_notes SET removed_at=NULL");
  const dem1 = await syncCustomersBackfill(f.db, shop, 'k', { page: 1 } as CustomerCursor, 1, await loadNotesPending(f.db));
  assert.deepEqual([dem1.records, f.con()], [1, ['cu xoá', 'moi', 'xa']]);
});

void test('ghi chú đã xoá: ngày cũ trong sổ đêm được tính lại, số bằng đếm thẳng', async (t) => {
  const f = fixture(t), n = ['20T02:00', '20T03:00', '20T04:00'].map((g, i) => note(`c${i}`, g));
  await f.db.batch(noteStatements(f.db, POS_ID, 'a', null, n, now.toISOString(), 'customer'));
  const q = { posIds: [POS_ID], start: '2026-12-20', end: '2026-12-20', now: now.getTime() }, tong = async () => (await demCuocNhanh(f.db, q)).map((x) => [x.notes, x.tong.cuoc]);
  await buildCallsDay(f.db, '2026-12-20', now.getTime());
  assert.deepEqual(await tong(), [[3, 3]]);
  await f.db.batch(noteStatements(f.db, POS_ID, 'a', null, [xoa(n[1])], now.toISOString(), 'customer'));
  assert.deepEqual(await tong(), [[2, 2]], 'ngày bẩn đọc thẳng ghi chú gốc');
  await buildCallsDay(f.db, '2026-12-20', now.getTime());
  assert.deepEqual([await tong(), (await demCuocTheoNgay(f.db, q)).map((x) => [x.notes, x.tong.cuoc])], [[[2, 2]], [[2, 2]]]);
});

void test('ghi chú đã xoá: khung Lịch sử, khung ghi chú khách và 3 ghi chú mới nhất cũng không hiện', async (t) => {
  const f = fixture(t);
  await f.luu([{ ...cust('a', [note('a1', '24T01:00'), note('a2', '24T02:00')]), assigned_user_id: null }]);
  await f.db.batch(noteStatements(f.db, POS_ID, 'a', null, [xoa(note('a2', '24T02:00'))], now.toISOString(), 'customer'));
  const ls = await callsHistory('cs1', '2026-12-24', '2026-12-24', [POS_ID], now.getTime());
  assert.deepEqual(ls.items.map((x: { id: string }) => x.id), ['a1']);
  assert.deepEqual((await customerNotesFull(POS_ID, 'a')).notes.map((x) => x.id), ['a1']);
  const bang = await careReport({ posIds: [POS_ID], assigned: '__none', q: '', minDays: 0, size: 20, page: 1, sort: 'note_old' });
  assert.deepEqual(JSON.stringify(bang).match(/Ghi chú ảo a\d/g), ['Ghi chú ảo a1']);
});

void test('ghi chú đã xoá: dữ liệu cũ chưa có cột thì thêm cột một lần, ghi chú cũ vẫn đếm', async () => {
  const raw = new DatabaseSync(':memory:');
  raw.exec("CREATE TABLE customer_notes (id TEXT PRIMARY KEY, pos_id TEXT, created_at TEXT); INSERT INTO customer_notes VALUES ('n1','p','2026-12-24T01:00:00')");
  const lan = [d1(raw), d1(raw)];
  for (const db of [lan[0], lan[0], lan[1]]) await ensureNoteRemovedAt(db);
  assert.equal((raw.prepare('SELECT COUNT(*) AS n FROM customer_notes WHERE removed_at IS NULL').get() as { n: number }).n, 1);
  raw.close();
});

// Câu mới đọc customer_notes mà quên điều kiện thì số lại lệch với Pancake: bài này bắt ngay.
void test('ghi chú đã xoá: mọi câu đọc bảng ghi chú đều loại ghi chú đã xoá, trừ các câu ghi rõ lý do', () => {
  const root = new URL('../lib/', import.meta.url), files: string[] = [];
  const di = (dir: URL) => { for (const e of readdirSync(dir, { withFileTypes: true })) { const u = new URL(e.name + (e.isDirectory() ? '/' : ''), dir); if (e.isDirectory()) di(u); else if (e.name.endsWith('.ts')) files.push(u.pathname.slice(root.pathname.length)); } };
  di(root);
  // Vì sao được bỏ qua: chọn khách để hỏi lại Pancake (thừa thì chỉ hỏi thêm), giờ ghi chú đầu tiên, tổng số ghi chú web đã lấy, đếm bằng chỉ mục.
  const ngoaiLe: Record<string, number> = { 'pancake/customers-sync.ts': 3, 'pancake/notes-pending.ts': 1, 'reports/calls-coverage.ts': 1, 'reports/calls-daily.ts': 1, 'reports/calls-report.ts': 3, 'teams/join-date.ts': 1 };
  const thieu: Record<string, number> = {};
  for (const p of files) {
    const src = readFileSync(new URL(p, root), 'utf8');
    for (const m of src.matchAll(/FROM customer_notes\b/g)) {
      // Tới hết câu: chỗ gán tham số, chỗ chạy, hoặc hết câu con có đặt tên.
      const cau = src.slice(m.index, m.index + 900).split(/\.bind\(|\.all[<(]|\.first[<(]|\) AS (?:customers|notes|first_note|last_fetch)\b|`;\n|\.map\(\(id\)/)[0];
      if (!/removed_at IS NULL|NOTE_LIVE\(/.test(cau)) thieu[p] = (thieu[p] ?? 0) + 1;
    }
  }
  assert.deepEqual(thieu, ngoaiLe);
});
