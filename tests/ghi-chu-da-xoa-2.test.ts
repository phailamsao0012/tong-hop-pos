// Ghi chú bị xoá trên Pancake, phần khó: một mã ghi chú ở hai khách, khôi phục, ghi lỗi giữa chừng, các đường ghi không chắc kèm giờ xoá
// (plan 2026-12-17-ghi-chu-trong-ngay mục 11.8, 25/12/2026). Phần cơ bản ở tests/ghi-chu-da-xoa.test.ts.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { d1 } from './support/d1-sqlite';
import { POS_ID, cust, fixture, note, now, pancake, sau, shop, so, xoa } from './support/ghi-chu-ao';
import { NOTES_LIVE_CHECK_SQL, drainPendingNotes, noteStatements, syncCustomersBackfill, syncCustomersRecent, syncNotesByStaff, type CustomerCursor } from '../lib/pancake/customers-sync';
import { ensureNoteRemovedAt } from '../lib/pancake/note-removed';
import { enqueueNotes, enqueueNotesGaps, loadNotesPending } from '../lib/pancake/notes-pending';
import { orderStatements, runScheduledSync } from '../lib/pancake/sync';
import { type SourceCustomer, type SourceNote } from '../lib/pancake/pancake';

const CHOT = Date.parse('2026-12-24T11:05:00Z'), DEM = Date.parse('2026-12-24T16:00:00Z'); // 18h05 và 23h00 giờ VN
const im = (t: { mock: { method: typeof import('node:test').mock.method } }) => { for (const k of ['log', 'warn'] as const) t.mock.method(console, k, () => {}); };

void test('ghi chú đã xoá: một mã ở hai khách, bên xoá bên còn thì vẫn đếm một, quét bao nhiêu lượt cũng không lật qua lại', async (t) => {
  for (const truoc of ['cs1', 'cs2']) {
    const f = fixture(t), chung = note('chung', '24T01:00'), s = so(), nguoi = truoc === 'cs1' ? ['cs1', 'cs2'] : ['cs2', 'cs1'], thay: number[] = [];
    await f.luu([cust('a', [chung], 'cs1'), cust('gop', [chung], 'cs2')]);
    pancake(() => [cust('a', [xoa(chung)], 'cs1'), cust('gop', [chung], 'cs2')]);
    for (let i = 0; i < 4; i++) for (const [j, u] of nguoi.entries()) { await syncNotesByStaff(f.db, shop, 'k', [u], s, sau(i * 31 + j * 15)); thay.push((await f.dem())[1]); }
    // Bên đã xoá đang đứng tên nên đánh dấu một lần; bên còn quét tới thì nhận dòng về mình, từ đó giữ nguyên.
    assert.deepEqual([thay, f.cua('chung'), f.con()], [truoc === 'cs1' ? [0, 1, 1, 1, 1, 1, 1, 1] : [1, 0, 1, 1, 1, 1, 1, 1], 'gop', ['chung']], `người quét trước: ${truoc}`);
  }
});

void test('ghi chú đã xoá: một mã ở hai khách trên cùng trang của vòng duyệt đêm thì không mất cuộc nào, kể cả khi dòng khách bên xoá có đổi', async (t) => {
  im(t);
  const f = fixture(t), chung = note('chung', '20T03:00');
  await f.luu([cust('a', [chung]), cust('gop', [chung])]);
  t.mock.timers.enable({ apis: ['Date'], now: DEM });
  pancake(() => [cust('gop', [chung]), cust('a', [xoa(chung)])]);
  await syncCustomersBackfill(f.db, shop, 'k', { page: 1 } as CustomerCursor, 1, await loadNotesPending(f.db));
  assert.deepEqual([f.con(), f.cua('chung'), f.dong('a'), await f.dem('2026-12-20')], [['chung'], 'gop', [null, 0], [1, 1]]);
});

void test('ghi chú đã xoá: khách khác báo xoá thì không đánh dấu được; dòng chưa có tên khách, hoặc mang mã Pancake còn lại của khách, thì được', async (t) => {
  const f = fixture(t), n = note('n1', '24T01:00'), dat = (c: string | null) => f.raw.prepare('INSERT OR REPLACE INTO customer_notes (id,pos_id,customer_id,author_id,message,created_at,fetched_at) VALUES (?,?,?,?,?,?,?)').run('n1', POS_ID, c, 'cs1', 'ảo', '2026-12-24T01:00:00', '2026-12-24T01:01:00');
  const kemDon = async (khach: string) => { await f.db.batch(orderStatements(f.db, POS_ID, '1', { id: 11, bill_phone_number: '0900000000', status: 1, inserted_at: '2026-12-24T02:46:00', updated_at: '2026-12-24T02:46:00', customer: { id: khach, customer_id: `${khach}-src`, notes: [xoa(n)] } }, now.toISOString())); return f.con()[0]; };
  for (const [ten, khach, ra] of [['khac', 'a', 'n1'], ['a', 'a', 'n1 xoá'], [null, 'a', 'n1 xoá']] as const) { dat(ten); assert.equal(await kemDon(khach), ra, `dòng của ${ten}`); }
  pancake(() => [cust('a', [xoa(n)])]);
  for (const [ten, so0] of [['khac', 0], ['a-src', 1], [null, 1]] as const) { dat(ten); assert.equal((await syncNotesByStaff(f.db, shop, 'k', ['cs1'], so(), now)).removed, so0, `dòng của ${ten}`); }
});

void test('ghi chú đã xoá: ghi chú cũ được khôi phục trên Pancake thì vòng chốt ngày và vòng duyệt đêm bỏ dấu, ban ngày thì chưa', async (t) => {
  im(t);
  const f = fixture(t), cu = note('cu', '10T03:00'), moi = note('moi', '20T03:00');
  await f.luu([cust('a', [cu, moi])]);
  const xoaLai = () => f.raw.exec("UPDATE customer_notes SET removed_at='2026-12-23T01:00:00' WHERE id='cu'");
  pancake(() => [cust('a', [cu, moi])]);
  xoaLai();
  assert.deepEqual([(await syncNotesByStaff(f.db, shop, 'k', ['cs1'], so(), now)).restored, f.con()], [0, ['cu xoá', 'moi']]);
  assert.deepEqual([(await syncNotesByStaff(f.db, shop, 'k', ['cs1'], so(), new Date(CHOT))).restored, f.con(), await f.dem('2026-12-10')], [1, ['cu', 'moi'], [1, 1]]);
  xoaLai();
  t.mock.timers.enable({ apis: ['Date'], now: DEM });
  await syncCustomersBackfill(f.db, shop, 'k', { page: 1 } as CustomerCursor, 1, await loadNotesPending(f.db));
  assert.deepEqual(f.con(), ['cu', 'moi']);
  // Tra bảng lỗi thì vẫn ghi được khách và ghi chú vừa đọc.
  xoaLai();
  const loi: string[] = [], hong = { batch: f.db.batch.bind(f.db), prepare: (sql: string) => { if (sql === NOTES_LIVE_CHECK_SQL) throw new Error('đọc lỗi'); return f.db.prepare(sql); } } as unknown as D1Database;
  t.mock.method(console, 'error', (m: string) => { loi.push(m); });
  pancake(() => [cust('a', [cu, moi, note('them', '24T01:00')])]);
  assert.equal((await syncCustomersBackfill(hong, shop, 'k', { page: 1 } as CustomerCursor, 1, await loadNotesPending(f.db))).records, 1);
  assert.deepEqual([loi, f.con()], [['chưa rà được ghi chú khôi phục'], ['cu', 'moi', 'them']], 'khách có đổi nên câu ghi của khách tự bỏ dấu');
});

void test('ghi chú đã xoá: load_customer_notes và ghi chú kèm đơn không kèm giờ xoá thì không làm ghi chú đã xoá sống lại', async (t) => {
  const f = fixture(t), n0 = note('n0', '10T03:00'), nham = note('nham', '24T02:30'), dung = note('dung', '24T02:33');
  await f.luu([cust('a', [n0], 'sale9')]);
  // Gõ nhầm rồi xoá ngay, web chưa từng lưu "nham": danh sách khách báo đã xoá, load_customer_notes trả như còn.
  pancake(() => [cust('a', [n0, xoa(nham, '24T02:32'), dung], 'sale9')], () => [n0, nham, dung]);
  const hang = await loadNotesPending(f.db);
  await syncCustomersRecent(f.db, shop, 'k', 3, 25, hang);
  assert.deepEqual([f.con(), await f.dem()], [['dung', 'n0'], [1, 1]]);
  // Đã lưu rồi mới bị xoá: mọi đường không chắc kèm giờ xoá đều để nguyên dấu.
  await f.db.batch(noteStatements(f.db, POS_ID, 'a', null, [nham], now.toISOString(), 'customer'));
  await f.db.batch(noteStatements(f.db, POS_ID, 'a', null, [xoa(nham)], now.toISOString(), 'customer'));
  enqueueNotes(hang, POS_ID, ['a']);
  await drainPendingNotes(f.db, shop, 'k', hang);
  await f.db.batch(orderStatements(f.db, POS_ID, '1', { id: 11, bill_phone_number: '0900000000', status: 1, inserted_at: '2026-12-24T02:46:00', updated_at: '2026-12-24T02:46:00', customer: { id: 'a', customer_id: 'a-src', notes: [n0, { ...nham, message: 'bản cũ kèm đơn' }] } }, now.toISOString()));
  assert.deepEqual([f.con(), await f.dem()], [['dung', 'n0', 'nham xoá'], [1, 1]]);
  // Chỉ ghi chú kèm danh sách khách mới được mang nguồn 'customer'.
  const nguon = (tep: string) => readFileSync(new URL(`../lib/pancake/${tep}`, import.meta.url), 'utf8').split('\n').filter((d) => /\.\.\.noteStatements\(|write\(db, noteStatements\(/.test(d));
  assert.equal(nguon('sync.ts').length, 3);
  assert.ok(nguon('sync.ts').every((d) => d.trim().endsWith("now, 'order'));")), 'ba chỗ ghi ghi chú kèm đơn');
  assert.equal(nguon('customers-sync.ts').filter((d) => /'full'\)/.test(d)).length, 2, 'hai chỗ gọi load_customer_notes');
});

void test('ghi chú đã xoá: số ghi chú và lần note cuối của khách theo kịp dù lượt trước ghi lỗi, đơn đánh dấu trước, hay xoá ghi chú ở giữa', async (t) => {
  const f = fixture(t), a = [note('a1', '20T01:00'), note('a2', '22T01:00'), note('a3', '24T02:00')], s = so();
  await f.luu([cust('a', a)]);
  let live: SourceCustomer[] = [cust('a', [a[0], a[1], xoa(a[2])])];
  pancake(() => live);
  t.mock.method(console, 'error', () => {});
  f.raw.exec("CREATE TRIGGER chan BEFORE UPDATE OF last_note_at ON pos_customers BEGIN SELECT RAISE(ABORT,'khoá'); END");
  assert.deepEqual([(await syncNotesByStaff(f.db, shop, 'k', ['cs1'], s, now)).removed, f.dong('a')], [1, ['2026-12-24T02:00:00', 3]]);
  f.raw.exec('DROP TRIGGER chan');
  assert.deepEqual([(await syncNotesByStaff(f.db, shop, 'k', ['cs1'], s, sau(31))).removed, f.dong('a')], [0, ['2026-12-22T01:00:00', 2]], 'ghi chú đã mang dấu, dòng khách vẫn được sửa');
  // Đơn đánh dấu trước.
  await f.luu([cust('b', [note('b1', '20T01:00'), note('b2', '24T02:10')])]);
  const b2 = xoa(note('b2', '24T02:10'));
  await f.db.batch(noteStatements(f.db, POS_ID, 'b', null, [b2], now.toISOString(), 'order'));
  live = [cust('b', [note('b1', '20T01:00'), b2])];
  assert.deepEqual([(await syncNotesByStaff(f.db, shop, 'k', ['cs1'], s, sau(62))).removed, f.dong('b')], [0, ['2026-12-20T01:00:00', 1]]);
  // Xoá ghi chú ở giữa: lần note cuối giữ, số ghi chú giảm. Web có ghi chú mới hơn danh sách thì giữ cả hai.
  const c = [note('c1', '24T01:00'), note('c2', '24T01:30'), note('c3', '24T02:20')];
  await f.luu([cust('c', c), cust('d', [note('d1', '24T01:00'), note('d2', '24T02:40')])]);
  live = [cust('c', [c[0], xoa(c[1]), c[2]]), cust('d', [xoa(note('d1', '24T01:00'))])];
  assert.equal((await syncNotesByStaff(f.db, shop, 'k', ['cs1'], s, sau(93))).removed, 2);
  assert.deepEqual([f.dong('c'), f.dong('d')], [['2026-12-24T02:20:00', 2], ['2026-12-24T02:40:00', 2]]);
});

void test('ghi chú đã xoá: đánh dấu lại thì không ghi dòng nào, không làm bẩn ngày; giờ xoá lạ vẫn là đã xoá; quá 80 ghi chú, ghi chú ở shop_customer, ranh 62 ngày', async (t) => {
  im(t);
  const f = fixture(t), n = note('n', '10T03:00'), ghi = (x: SourceNote) => f.db.batch(noteStatements(f.db, POS_ID, 'a', null, [x], now.toISOString(), 'customer'));
  await ghi(n);
  assert.equal((await ghi(xoa(n)))[0].meta.changes, 1);
  for (const lai of [xoa(n), xoa(n, '24T03:00'), { ...n, removed_at: true } as never as SourceNote]) assert.equal((await ghi(lai))[0].meta.changes, 0);
  await ghi({ ...n, id: 'la' });
  await ghi({ ...n, id: 'la', removed_at: true } as never as SourceNote);
  assert.deepEqual([f.con(), (f.raw.prepare("SELECT removed_at AS r FROM customer_notes WHERE id='la'").get() as { r: string }).r], [['la xoá', 'n xoá'], '2026-12-24T03:00:00']);

  const nhieu = Array.from({ length: 205 }, (_, i) => note(`k${i}`, '24T01:00')), ngay = (id: string, d: number): SourceNote => ({ ...note(id, '24T01:00'), created_at: Math.floor(CHOT / 1000) - d * 86400 });
  const phu = [ngay('p55', 55), ngay('p61', 61), ngay('p63', 63)], khac = note('trong-shop', '24T01:00');
  await f.luu([cust('n', nhieu), cust('p', phu), cust('s', [khac])]);
  const { notes: _bo, ...s } = cust('s', []); void _bo;
  pancake(() => [cust('n', nhieu.map((x) => xoa(x))), cust('p', phu.map((x) => xoa(x))), { ...s, shop_customer: { notes: [xoa(khac)] } } as never as SourceCustomer]);
  const r = await syncNotesByStaff(f.db, shop, 'k', ['cs1'], so(), new Date(CHOT));
  assert.deepEqual([r.removed, f.con().filter((x) => !x.startsWith('k'))], [208, ['la xoá', 'n xoá', 'p55 xoá', 'p61 xoá', 'p63', 'trong-shop xoá']]);
  assert.equal(await f.dem().then((x) => x[0]), 0);
});

void test('ghi chú đã xoá: khách thiếu một ghi chú mà có một ghi chú đã xoá vẫn bị dò ra là thiếu', async (t) => {
  const f = fixture(t), l = ['20T01:00', '21T01:00', '22T01:00'].map((g, i) => note(`n${i}`, g)), bo = note('bo', '19T01:00');
  await f.luu([cust('a', l), cust('du', l.map((x) => ({ ...x, id: `d-${x.id}` })))]);
  f.raw.exec("DELETE FROM customer_notes WHERE id='n2'");
  for (const id of ['a', 'du']) for (const x of [{ ...bo, id: `bo-${id}` }, xoa({ ...bo, id: `bo-${id}` })]) await f.db.batch(noteStatements(f.db, POS_ID, id, null, [x], now.toISOString(), 'customer'));
  const hang = await loadNotesPending(f.db);
  assert.deepEqual([await enqueueNotesGaps(f.db, hang, POS_ID, now), hang.customers[POS_ID]], [1, ['a']]);
});

void test('ghi chú đã xoá: hai người cùng lượt cùng nhận một khách thì khách theo người quét sau, không lỗi', async (t) => {
  const f = fixture(t);
  await f.luu([cust('k', [], 'cs0')]);
  let lan = 0;
  pancake(() => [cust('k', [], `cs${Math.min(++lan, 2)}`)]);
  const r = await syncNotesByStaff(f.db, shop, 'k', ['cs1', 'cs2'], so(), now);
  assert.deepEqual([r.moved, r.errors, (f.raw.prepare('SELECT assigned_user_id AS u FROM pos_customers').get() as { u: string }).u], [2, 0, 'cs2']);
});

void test('ghi chú đã xoá: web khởi động và lượt đồng bộ đều thêm cột khi thiếu; database đang bận thì thử lại, lỗi khác thì báo ngay', async (t) => {
  im(t);
  const src = readFileSync(new URL('../pc/server.ts', import.meta.url), 'utf8');
  assert.ok(src.indexOf('await ensureNoteRemovedAt(db);') > 0 && src.indexOf('await ensureNoteRemovedAt(db);') < src.indexOf('Object.assign(env, vars, { DB: db });'), 'cột phải có trước khi web phục vụ');
  const f = fixture(t), co = () => (f.raw.prepare('PRAGMA table_info(customer_notes)').all() as { name: string }[]).some((c) => c.name === 'removed_at');
  const bo = () => { f.raw.exec('ALTER TABLE customer_notes DROP COLUMN removed_at'); assert.equal(co(), false); return d1(f.raw); };
  await runScheduledSync({ DB: bo() } as never, now);
  assert.equal(co(), true);

  const ban = (loi: string, soLan: number) => { const db = bo(); let n = 0; return { dem: () => n, db: { prepare: (sql: string) => (sql.startsWith('ALTER') && n++ < soLan ? { run: async () => { throw new Error(loi); } } : db.prepare(sql)) } as never as D1Database }; };
  const a = ban('database is locked', 2);
  await ensureNoteRemovedAt(a.db, 1, 4); await ensureNoteRemovedAt(a.db, 1, 4);
  assert.deepEqual([a.dem(), co()], [3, true], 'hai lần bận, lần ba được, sau đó không gọi nữa');
  const b = ban('database is locked', 9);
  await assert.rejects(ensureNoteRemovedAt(b.db, 1, 3), /locked/); assert.deepEqual([b.dem(), co()], [3, false]);
  f.raw.exec('ALTER TABLE customer_notes ADD COLUMN removed_at TEXT');
  const c = ban('disk I/O error', 9);
  await assert.rejects(ensureNoteRemovedAt(c.db, 1, 3), /disk/); assert.equal(c.dem(), 1);
});
