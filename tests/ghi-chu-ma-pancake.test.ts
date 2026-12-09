// Ghi chú khách về chậm (anh Vũ 03/12/2026, plan docs/plans/2026-12-03-ghi-chu-khach-ve-cham): Pancake POS nhận mã
// customer_id (mã nguồn) cho load_customer_notes và bộ lọc customer_ids, KHÔNG nhận trường id mà ta lưu ở cột customer_id.
// Pancake giả dưới đây làm đúng như gọi thử thật: hỏi bằng id thì trả rỗng. Dữ liệu ảo, không tên / số thật.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyDb } from './support/d1-sqlite';
import { customerStatements, drainPendingNotes, loadCskhWatch, syncCskhHotWatch, syncCskhWatch, syncCustomersRecent } from '../lib/pancake/customers-sync';
import { enqueueNotes, loadNotesPending } from '../lib/pancake/notes-pending';
import { setPancakeTransport, type SourceCustomer, type SourceNote } from '../lib/pancake/pancake';

const at = '2026-11-20T03:00:00.000Z';
const t0 = Date.parse('2026-11-20T01:00:00Z') / 1000;
const shop = { id: 'p', shop_id: '1' };
const note = (id: string, n: number): SourceNote => ({ id: `${id}-n${n}`, message: 'Ghi chú ảo', created_at: t0 + n * 60 });
const cust = (id: string, notes: number, owner: string | null = 'cs1', updated = at): SourceCustomer =>
  ({ id, customer_id: `src-${id}`, name: 'Khách ảo', assigned_user_id: owner, updated_at: updated, notes: Array.from({ length: notes }, (_, i) => note(id, i)) });

/** Pancake giả: kho khách theo mã nguồn; số ghi chú đầy đủ có thể nhiều hơn danh sách kèm theo. */
function fakePancake(live: Map<string, SourceCustomer>, fullNotes = new Map<string, SourceNote[]>()) {
  const calls = { notes: [] as string[], filters: [] as string[][] };
  setPancakeTransport(async (url) => {
    if (url.pathname.endsWith('/load_customer_notes')) {
      const key = decodeURIComponent(url.pathname.split('/').at(-2)!);
      calls.notes.push(key);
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
