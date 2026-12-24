// Ghi chú khách về chậm (anh Vũ 03/12/2026, plan docs/plans/2026-12-03-ghi-chu-khach-ve-cham): Pancake POS nhận mã
// customer_id (mã nguồn) cho load_customer_notes và bộ lọc customer_ids, KHÔNG nhận trường id mà ta lưu ở cột customer_id.
// Pancake giả dưới đây làm đúng như gọi thử thật: hỏi bằng id thì trả rỗng. Dữ liệu ảo, không tên / số thật.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyDb } from './support/d1-sqlite';
import { customerStatements, drainPendingNotes, loadCskhWatch, NOTES_EMPTY_REST_MS, syncCskhHotWatch, syncCskhWatch, syncCustomersRecent } from '../lib/pancake/customers-sync';
import { enqueueNotes, loadNotesPending } from '../lib/pancake/notes-pending';
import { setPancakeTransport, type SourceCustomer, type SourceNote } from '../lib/pancake/pancake';

const at = '2026-11-20T03:00:00.000Z';
const t0 = Date.parse('2026-11-20T01:00:00Z') / 1000;
const shop = { id: 'p', shop_id: '1' };
const note = (id: string, n: number): SourceNote => ({ id: `${id}-n${n}`, message: 'Ghi chú ảo', created_at: t0 + n * 60 });
const cust = (id: string, notes: number, owner: string | null = 'cs1', updated = at): SourceCustomer =>
  ({ id, customer_id: `src-${id}`, name: 'Khách ảo', assigned_user_id: owner, updated_at: updated, notes: Array.from({ length: notes }, (_, i) => note(id, i)) });

/** Pancake giả: kho khách theo mã nguồn; số ghi chú đầy đủ có thể nhiều hơn danh sách kèm theo. */
function fakePancake(live: Map<string, SourceCustomer>, fullNotes = new Map<string, SourceNote[]>(), rieng: (key: string, init: RequestInit) => Promise<Response> | null = () => null) {
  const calls = { notes: [] as string[], filters: [] as string[][] };
  setPancakeTransport(async (url, init) => {
    if (url.pathname.endsWith('/load_customer_notes')) {
      const key = decodeURIComponent(url.pathname.split('/').at(-2)!);
      calls.notes.push(key);
      const khac = rieng(key, init);
      if (khac) return khac;
      const c = live.get(key);
      // Hỏi bằng mã id (sai): Pancake trả nhóm rỗng, không báo lỗi.
      return Response.json({ customer_notes: [{ notes: c ? fullNotes.get(key) ?? c.notes ?? [] : [] }] });
    }
    const filter = url.searchParams.get('customer_ids');
    if (filter !== null) {
      const ids = filter.split(',').filter(Boolean);
      calls.filters.push(ids);
      const data = ids.map((k) => live.get(k)).filter((c): c is SourceCustomer => !!c);
      return Response.json({ success: true, data, total_entries: data.length });
    }
    const data = [...live.values()];
    return Response.json({ success: true, data, total_entries: data.length });
  });
  return calls;
}

function fixture(t: { after: (fn: () => void) => void }) {
  const f = emptyDb();
  f.raw.exec("INSERT INTO pos_shops (id,name,shop_id,enabled) VALUES ('p','POS ảo','1',1)");
  t.after(() => { f.raw.close(); setPancakeTransport(async () => { throw new Error('Transport closed'); }); });
  return f;
}
const notesOf = (f: ReturnType<typeof emptyDb>, id: string) =>
  Number(f.raw.prepare('SELECT COUNT(*) AS n FROM customer_notes WHERE customer_id=?').get(id)!.n);

void test('lưu mã nguồn source_customer_id; lấy đủ ghi chú bằng mã nguồn, không bằng id', async (t) => {
  const f = fixture(t);
  const a = cust('a', 2);
  const live = new Map([[a.customer_id!, a]]);
  const calls = fakePancake(live, new Map([[a.customer_id!, [note('a', 0), note('a', 1), note('a', 2), note('a', 3)]]]));
  const r = await syncCustomersRecent(f.db, shop, 'fake');
  assert.equal(r.fullNotes, 1);
  assert.deepEqual(calls.notes, ['src-a']);
  assert.equal(f.raw.prepare("SELECT source_customer_id FROM pos_customers WHERE customer_id='a'").get()!.source_customer_id, 'src-a');
  // Ghi chú lưu theo mã id của ta (khớp các báo cáo cũ), đủ 4 ghi chú chứ không chỉ 2 trong danh sách.
  assert.equal(notesOf(f, 'a'), 4);
});

void test('rút hàng chờ: hỏi bằng mã nguồn; chưa có mã nguồn thì giữ chờ; Pancake trả rỗng mà khách có ghi chú thì giữ và đưa về đầu', async (t) => {
  const f = fixture(t);
  const ok = cust('ok', 1), none = cust('none', 1), empty = cust('empty', 3);
  for (const c of [ok, none, empty]) await f.db.batch(customerStatements(f.db, 'p', c, at));
  f.raw.exec("UPDATE pos_customers SET source_customer_id=NULL WHERE customer_id='none'");
  const live = new Map([[ok.customer_id!, ok], [empty.customer_id!, { ...empty, notes: [] }]]);
  const calls = fakePancake(live);
  const queue = await loadNotesPending(f.db);
  enqueueNotes(queue, 'p', ['empty', 'none', 'ok']);
  const warn = t.mock.method(console, 'warn', () => {});
  const r = await drainPendingNotes(f.db, shop, 'fake', queue);
  assert.deepEqual(calls.notes, ['src-ok', 'src-empty']);
  assert.deepEqual([r.fetched, r.noSource, r.empty], [1, 1, 1]);
  assert.equal(notesOf(f, 'ok'), 1);
  assert.deepEqual(queue.customers.p, ['empty', 'none']);
  assert.ok(warn.mock.calls.some((c) => String(c.arguments[0]).includes('trả rỗng')));
});

void test('rút hàng chờ: khách Pancake luôn báo lỗi và khách chưa có mã không chặn khách khác, vẫn nằm trong hàng chờ', async (t) => {
  const f = fixture(t);
  t.mock.method(console, 'warn', () => {});
  const tot = Array.from({ length: 50 }, (_, i) => `tot${i}`), loi = Array.from({ length: 6 }, (_, i) => `loi${i}`), chuaMa = Array.from({ length: 45 }, (_, i) => `chua${i}`);
  const live = new Map<string, SourceCustomer>();
  for (const id of [...tot, ...loi, ...chuaMa]) { const c = cust(id, 1); await f.db.batch(customerStatements(f.db, 'p', { ...c, notes: [] }, at)); live.set(c.customer_id!, c); }
  f.raw.exec("UPDATE pos_customers SET note_count=1; UPDATE pos_customers SET source_customer_id=NULL WHERE customer_id LIKE 'chua%'");
  fakePancake(live, undefined, (key) => key.startsWith('src-loi') ? Promise.resolve(new Response('', { status: 404 })) : null);
  const queue = await loadNotesPending(f.db);
  // Khách lỗi và khách chưa có mã đứng đúng chỗ được lấy trước (cuối hàng).
  enqueueNotes(queue, 'p', [...tot, ...chuaMa, ...loi]);
  for (let i = 0; i < 8; i++) await drainPendingNotes(f.db, shop, 'fake', queue);
  assert.equal(Number(f.raw.prepare('SELECT COUNT(*) AS n FROM customer_notes').get()!.n), 50, 'đủ 50 khách lấy được');
  assert.deepEqual([...queue.customers.p].sort(), [...chuaMa, ...loi].sort(), 'khách chưa lấy được vẫn chờ');
});

void test('rút hàng chờ: hết quỹ thời gian giữa chừng thì khách đang hỏi giữ nguyên chỗ, lượt sau hỏi lại trước', async (t) => {
  const f = fixture(t);
  t.mock.method(console, 'warn', () => {});
  const ds = ['cu', 'moi'].map((id) => cust(id, 1));
  for (const c of ds) await f.db.batch(customerStatements(f.db, 'p', { ...c, notes: [] }, at));
  let treo = true;
  const calls = fakePancake(new Map(ds.map((c) => [c.customer_id!, c])), undefined, (_key, init) => treo ? new Promise((_, loi) => { init.signal!.addEventListener('abort', () => loi(new Error('hết giờ'))); }) : null);
  const queue = await loadNotesPending(f.db);
  enqueueNotes(queue, 'p', ['cu', 'moi']);
  // Hẹn giờ của AbortSignal không giữ tiến trình sống: cần một hẹn giờ khác trong lúc chờ.
  const giu = setInterval(() => {}, 20);
  try { await drainPendingNotes(f.db, shop, 'fake', queue, Date.now() + 80); } finally { clearInterval(giu); }
  assert.deepEqual(queue.customers.p, ['cu', 'moi']);
  treo = false; calls.notes.length = 0;
  assert.equal((await drainPendingNotes(f.db, shop, 'fake', queue)).fetched, 2);
  assert.deepEqual(calls.notes, ['src-moi', 'src-cu']);
});

void test('rút hàng chờ: khách Pancake luôn trả 500 làm hết quỹ thời gian hai lượt liền thì nhường chỗ, khách khác vẫn được lấy', async (t) => {
  const f = fixture(t);
  t.mock.method(console, 'warn', () => {});
  const ds = ['tot-x', 'tot-y', 'hong-x'].map((id) => cust(id, 1));
  for (const c of ds) await f.db.batch(customerStatements(f.db, 'p', { ...c, notes: [] }, at));
  const calls = fakePancake(new Map(ds.map((c) => [c.customer_id!, c])), undefined, (key) => key === 'src-hong-x' ? Promise.resolve(new Response('', { status: 500 })) : null);
  const queue = await loadNotesPending(f.db);
  enqueueNotes(queue, 'p', ['tot-x', 'tot-y', 'hong-x']);
  const luot = async () => (await drainPendingNotes(f.db, shop, 'fake', queue, Date.now() + 150)).fetched;
  assert.equal(await luot(), 0);
  assert.deepEqual(queue.customers.p, ['tot-x', 'tot-y', 'hong-x'], 'lượt đầu chưa chắc tại khách');
  assert.equal(await luot(), 0);
  assert.deepEqual(queue.customers.p, ['hong-x', 'tot-x', 'tot-y']);
  assert.ok(calls.notes.every((k) => k === 'src-hong-x'));
  assert.equal(await luot(), 2);
  assert.deepEqual(queue.customers.p, ['hong-x'], 'khách lỗi vẫn chờ');
});

void test('rút hàng chờ: khách Pancake báo không có (404) nghỉ 3 giờ; hai cửa hàng trùng mã khách không nghỉ lây nhau', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-20T04:00:00Z') });
  const f = fixture(t);
  t.mock.method(console, 'warn', () => {});
  f.raw.exec("INSERT INTO pos_shops (id,name,shop_id,enabled) VALUES ('q','POS ảo 2','2',1)");
  const c = cust('trung-ma', 1);
  await f.db.batch(customerStatements(f.db, 'p', { ...c, notes: [] }, at)); await f.db.batch(customerStatements(f.db, 'q', { ...c, notes: [] }, at));
  let cuaHang = 'p';
  const calls = fakePancake(new Map([[c.customer_id!, c]]), undefined, () => cuaHang === 'p' ? Promise.resolve(new Response('', { status: 404 })) : null);
  const queue = await loadNotesPending(f.db);
  enqueueNotes(queue, 'p', ['trung-ma']); enqueueNotes(queue, 'q', ['trung-ma']);
  for (let i = 0; i < 12; i++) { await drainPendingNotes(f.db, shop, 'fake', queue); t.mock.timers.tick(5 * 60_000); }
  assert.deepEqual([calls.notes.length, queue.customers.p], [1, ['trung-ma']]);
  cuaHang = 'q';
  assert.equal((await drainPendingNotes(f.db, { id: 'q', shop_id: '2' }, 'fake', queue)).fetched, 1);
  cuaHang = 'p'; t.mock.timers.tick(NOTES_EMPTY_REST_MS);
  await drainPendingNotes(f.db, shop, 'fake', queue);
  assert.equal(calls.notes.length, 3, 'quá 3 giờ thì hỏi lại');
});

void test('rút hàng chờ: khách Pancake trả rỗng nghỉ 3 giờ mới hỏi lại, vẫn nằm trong hàng chờ', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-20T04:00:00Z') });
  const f = fixture(t);
  t.mock.method(console, 'warn', () => {});
  const rong = cust('rong-nghi', 2), moi = cust('moi-nghi', 1);
  for (const c of [rong, moi]) await f.db.batch(customerStatements(f.db, 'p', c, at));
  const live = new Map([[rong.customer_id!, { ...rong, notes: [] as SourceNote[] }], [moi.customer_id!, moi]]);
  const calls = fakePancake(live);
  const queue = await loadNotesPending(f.db);
  enqueueNotes(queue, 'p', ['rong-nghi']);
  const chay = () => drainPendingNotes(f.db, shop, 'fake', queue);
  for (let i = 0; i < 12; i++) { if (i === 3) enqueueNotes(queue, 'p', ['moi-nghi']); await chay(); t.mock.timers.tick(5 * 60_000); }
  assert.deepEqual(calls.notes, ['src-rong-nghi', 'src-moi-nghi'], 'một giờ đầu chỉ hỏi khách trả rỗng một lượt, khách mới vẫn được lấy');
  assert.deepEqual(queue.customers.p, ['rong-nghi']);
  t.mock.timers.tick(NOTES_EMPTY_REST_MS);
  live.set(rong.customer_id!, { ...rong });
  assert.equal((await chay()).fetched, 1);
  assert.deepEqual(queue.customers.p, []);
});

void test('canh CSKH hỏi customer_ids bằng mã nguồn và nhận đúng khách; Pancake trả 0 thì cảnh báo, dừng', async (t) => {
  const f = fixture(t);
  const stored = Array.from({ length: 3 }, (_, i) => cust(`k${i}`, 1));
  for (const c of stored) await f.db.batch(customerStatements(f.db, 'p', c, at));
  // k1 có ghi chú mới trên Pancake mà updated_at không đổi.
  const live = new Map(stored.map((c) => [c.customer_id!, c]));
  live.set('src-k1', cust('k1', 2));
  const calls = fakePancake(live);
  const watch = await loadCskhWatch(f.db), pending = await loadNotesPending(f.db);
  const r = await syncCskhWatch(f.db, shop, 'fake', ['cs1'], watch, pending, Infinity, 1);
  assert.deepEqual(calls.filters, [['src-k0', 'src-k1', 'src-k2']]);
  assert.deepEqual([r.asked, r.checked, r.changed, r.empty], [3, 3, 1, 0]);
  assert.deepEqual(pending.customers.p, ['k1']);
  // Pancake không nhận mã (trả 0 khách): cảnh báo, không coi là xong lô.
  fakePancake(new Map());
  const warn = t.mock.method(console, 'warn', () => {});
  const w2 = await loadCskhWatch(f.db);
  const r2 = await syncCskhWatch(f.db, shop, 'fake', ['cs1'], w2, pending, Infinity, 1);
  assert.deepEqual([r2.asked, r2.checked, r2.empty], [3, 0, 1]);
  assert.ok(warn.mock.calls.some((c) => /hỏi 3 khách, Pancake trả 0/.test(String(c.arguments[0]))));
});

void test('vòng nóng: chỉ khách CSKH có hoạt động trong 2 ngày, xoay hết vòng thì quay lại đầu', async (t) => {
  const f = fixture(t);
  const now = new Date('2026-11-20T05:00:00Z');
  const recent = Array.from({ length: 150 }, (_, i) => cust(`h${i}`, 1, 'cs1', '2026-11-19T10:00:00'));
  const old = [cust('o1', 0, 'cs1', '2026-11-01T10:00:00'), cust('s1', 1, 'sale1', '2026-11-19T10:00:00')];
  for (const c of [...recent, ...old]) await f.db.batch(customerStatements(f.db, 'p', c, at));
  // Khách cũ o1 không có ghi chú gần đây: last_note_at và updated_at cũ.
  f.raw.exec("UPDATE pos_customers SET last_note_at='2026-11-01T10:00:00' WHERE customer_id='o1'");
  const calls = fakePancake(new Map([...recent, ...old].map((c) => [c.customer_id!, c])));
  const watch = await loadCskhWatch(f.db), pending = await loadNotesPending(f.db);
  const r = await syncCskhHotWatch(f.db, shop, 'fake', ['cs1'], watch, pending, now, Infinity, 1);
  assert.deepEqual([r.batches, r.asked, r.checked], [1, 100, 100]);
  const r2 = await syncCskhHotWatch(f.db, shop, 'fake', ['cs1'], watch, pending, now, Infinity, 5);
  assert.deepEqual([r2.batches, r2.asked], [1, 50]);
  assert.ok(watch.cursors['hot:p'].lapAt, 'xong một vòng');
  assert.equal(watch.cursors['hot:p'].r, 0);
  const asked = calls.filters.flat();
  assert.equal(new Set(asked).size, 150);
  assert.ok(!asked.includes('src-o1') && !asked.includes('src-s1'), 'không hỏi khách cũ hay khách của Sale');
});
