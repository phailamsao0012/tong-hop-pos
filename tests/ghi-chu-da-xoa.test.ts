// Ghi chú bị xoá trên Pancake thì web thôi đếm, dòng vẫn giữ (plan 2026-12-17-ghi-chu-trong-ngay mục 11, 25/12/2026).
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { d1 } from './support/d1-sqlite';
import { POS_ID, cust, fixture, note, now, sau, shop, so, xoa } from './support/ghi-chu-ao';
import { noteStatements, syncCustomersBackfill, syncCustomersRecent, syncNotesByStaff, type CustomerCursor } from '../lib/pancake/customers-sync';
import { ensureNoteRemovedAt } from '../lib/pancake/note-removed';
import { loadNotesPending } from '../lib/pancake/notes-pending';
import { setPancakeTransport, type SourceCustomer, type SourceNote } from '../lib/pancake/pancake';
import { demCuocTheoNgay } from '../lib/reports/calls-count';
import { buildCallsDay, demCuocNhanh } from '../lib/reports/calls-daily';
import { callsHistory } from '../lib/reports/calls-history';
import { customerNotesFull } from '../lib/reports/care-notes';
import { careReport } from '../lib/reports/care-report';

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
  assert.deepEqual([r.removed, f.con(), f.dong('b')], [1, ['b1 xoá', 'b2', 'chung'], ['2026-12-24T02:20:00', 1]]);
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
  assert.deepEqual([(await quet('2026-12-24T11:05:00Z')).removed, f.con(), f.dong('a')], [1, ['cu xoá', 'moi', 'xa'], ['2026-12-20T03:00:00', 1]], 'vòng chốt 18h05: lùi 62 ngày');

  // Vòng duyệt đêm: khách không đổi gì khác, danh sách khách vẫn giống bản đã lưu.
  f.raw.exec("UPDATE customer_notes SET removed_at=NULL");
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-24T16:00:00Z') });
  await f.luu(live); // hai cột trên dòng khách đã đúng từ trước
  f.raw.exec("UPDATE customer_notes SET removed_at=NULL");
  const dem1 = await syncCustomersBackfill(f.db, shop, 'k', { page: 1 } as CustomerCursor, 1, await loadNotesPending(f.db));
  assert.deepEqual([dem1.records, f.con()], [1, ['cu xoá', 'moi', 'xa']]);
});

void test('ghi chú đã xoá: ngày cũ trong sổ đêm được tính lại, số bằng đếm thẳng', async (t) => {
  const f = fixture(t), n = ['10T02:00', '10T03:00', '10T04:00'].map((g, i) => note(`c${i}`, g));
  await f.db.batch(noteStatements(f.db, POS_ID, 'a', null, n, now.toISOString(), 'customer'));
  const q = { posIds: [POS_ID], start: '2026-12-10', end: '2026-12-10', now: now.getTime() }, tong = async () => (await demCuocNhanh(f.db, q)).map((x) => [x.notes, x.tong.cuoc]);
  await buildCallsDay(f.db, '2026-12-10', now.getTime());
  assert.deepEqual(await tong(), [[3, 3]]);
  await f.db.batch(noteStatements(f.db, POS_ID, 'a', null, [xoa(n[1])], now.toISOString(), 'customer'));
  assert.deepEqual(await tong(), [[2, 2]], 'ngày bẩn đọc thẳng ghi chú gốc');
  await buildCallsDay(f.db, '2026-12-10', now.getTime());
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

// Câu mới đọc customer_notes mà quên điều kiện thì số lại lệch với Pancake: bài này bắt ngay. Tìm cả JOIN, cả câu xuống dòng, trong mọi thư mục có thể chạy SQL.
void test('ghi chú đã xoá: mọi câu đọc bảng ghi chú đều loại ghi chú đã xoá, trừ các câu ghi rõ lý do', () => {
  const root = new URL('../', import.meta.url), files: string[] = [];
  const di = (dir: URL) => { for (const e of readdirSync(dir, { withFileTypes: true })) { const u = new URL(e.name + (e.isDirectory() ? '/' : ''), dir); if (e.isDirectory()) di(u); else if (/\.tsx?$/.test(e.name)) files.push(u.pathname.slice(root.pathname.length)); } };
  for (const x of ['lib/', 'app/', 'chat/', 'pc/']) di(new URL(x, root));
  const thieuTrong = (src: string) => [...src.matchAll(/\b(?:FROM|JOIN)\s+customer_notes\b/gi)].filter((m) => {
    // Tới hết câu: chỗ gán tham số, chỗ chạy, câu kế tiếp trong cùng một lô, hoặc hết câu con có đặt tên.
    const cau = src.slice(m.index, m.index + 900).split(/\.bind\(|\.(?:all|first|run)[<(]|\.prepare\(|\) AS (?:customers|notes|first_note|last_fetch)\b|[`'"];\n|\.map\(\(id\)/)[0];
    return !/removed_at IS NULL|NOTE_LIVE\(/.test(cau);
  }).length;
  // Chính bài này phải bắt được các kiểu câu thiếu điều kiện.
  const du = 'db.prepare(`SELECT 1 FROM customer_notes WHERE removed_at IS NULL`)';
  for (const [cau, n] of [[du, 0], ['db.prepare(`SELECT 1 FROM customer_notes n`)', 1], ['db.prepare(`SELECT 1 FROM x JOIN customer_notes n ON n.id=x.id`)', 1], ['`SELECT 1 from\n  customer_notes n`', 1], [`db.batch([db.prepare(\`SELECT 1 FROM customer_notes\`), ${du}])`, 1]] as const) assert.equal(thieuTrong(cau), n, cau);
  // Vì sao được bỏ qua: chọn khách để hỏi lại Pancake (thừa thì chỉ hỏi thêm), tìm ghi chú đang mang dấu để bỏ dấu (2 câu), giờ ghi chú đầu tiên, tổng số ghi chú web đã lấy,
  // đếm lý do khách hỏi đủ vẫn thiếu để in log (markSettled 26/12/2026: phải thấy cả dòng đang mang dấu đã xoá và dòng đứng tên khách khác; không ra con số nào trên web).
  const ngoaiLe: Record<string, number> = { 'lib/pancake/customers-sync.ts': 6, 'lib/reports/calls-coverage.ts': 1, 'lib/reports/calls-daily.ts': 1, 'lib/reports/calls-report.ts': 3, 'lib/teams/join-date.ts': 1 };
  const thieu: Record<string, number> = {};
  for (const p of files) { const n = thieuTrong(readFileSync(new URL(p, root), 'utf8')); if (n) thieu[p] = n; }
  assert.deepEqual(thieu, ngoaiLe);
});
