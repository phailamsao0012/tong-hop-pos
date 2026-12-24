import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyDb } from './support/d1-sqlite';
import { customerStatements, HOLDER_WATCH_DAYS, HOLDER_WATCH_MIN_PAGES, holdersToWatch, loadCskhWatch, loadNotesByStaff, saveCskhWatch, saveNotesByStaff, syncCskhWatch, type NotesByStaffData } from '../lib/pancake/customers-sync';
import { loadNotesPending } from '../lib/pancake/notes-pending';
import { setPancakeTransport, type SourceCustomer, type SourceNote } from '../lib/pancake/pancake';
import { DEFAULT_BUDGET, runScheduledSync } from '../lib/pancake/sync';

const at = '2026-10-28T03:00:00.000Z';
const t0 = Date.parse('2026-10-28T02:00:00Z') / 1000;
const shop = { id: 'p', shop_id: '1' };
const note = (id: string, n: number): SourceNote => ({ id: `${id}-${n}`, message: 'Ghi chú ảo', created_at: t0 + n * 60 });
const cust = (id: string, owner: string, notes: number): SourceCustomer => ({ id, customer_id: `${id}-src`, name: 'Khách ảo', assigned_user_id: owner, notes: Array.from({ length: notes }, (_, i) => note(id, i)) });

function fixture(t: { after: (fn: () => void) => void }) {
  const f = emptyDb();
  t.after(() => { f.raw.close(); setPancakeTransport(async () => { throw new Error('Transport closed'); }); });
  return f;
}

void test('canh CSKH: hỏi theo customer_ids, xếp khách có ghi chú mới vào hàng chờ, xoay hết vòng rồi quay lại', async (t) => {
  const f = fixture(t);
  // 150 khách của cs1, 30 khách của cs2, 20 khách của người Sale (không được hỏi).
  const stored = [...Array.from({ length: 150 }, (_, i) => cust(`a${i}`, 'cs1', 1)), ...Array.from({ length: 30 }, (_, i) => cust(`b${i}`, 'cs2', 1)), ...Array.from({ length: 20 }, (_, i) => cust(`s${i}`, 'sale1', 1))];
  for (const c of stored) await f.db.batch(customerStatements(f.db, 'p', c, at));
  // Trên Pancake: a5, a120, b7 có thêm ghi chú mà updated_at không đổi.
  // Pancake lọc customer_ids theo trường customer_id (mã nguồn), không theo id.
  const live = new Map(stored.map((c) => [String(c.customer_id), c]));
  for (const id of ['a5', 'a120', 'b7']) live.set(`${id}-src`, cust(id, id.startsWith('b') ? 'cs2' : 'cs1', 2));
  const asked: string[][] = [];
  setPancakeTransport(async (url) => {
    const ids = (url.searchParams.get('customer_ids') ?? '').split(',').filter(Boolean);
    asked.push(ids);
    return Response.json({ success: true, data: ids.map((id) => live.get(id)!).filter(Boolean) });
  });
  const watch = await loadCskhWatch(f.db), pending = await loadNotesPending(f.db);
  const first = await syncCskhWatch(f.db, shop, 'fake', ['cs1', 'cs2'], watch, pending, Infinity, 2);
  assert.equal(first.batches, 2);
  assert.equal(first.checked, 150);
  assert.deepEqual(asked.map((x) => x.length), [100, 50]);
  assert.ok(asked.flat().every((id) => id.startsWith('a')));
  assert.deepEqual(pending.customers.p.sort(), ['a120', 'a5']);
  await saveCskhWatch(f.db, watch);
  // Lượt sau đi tiếp sang cs2, hết danh sách thì đánh dấu xong vòng và quay lại đầu.
  const w2 = await loadCskhWatch(f.db);
  const second = await syncCskhWatch(f.db, shop, 'fake', ['cs1', 'cs2'], w2, pending, Infinity, 2);
  assert.equal(second.checked, 30 + 100);
  assert.ok(pending.customers.p.includes('b7'));
  assert.ok(w2.cursors.p.lapAt);
  assert.ok(!asked.flat().some((id) => id.startsWith('s')), 'không hỏi khách của người Sale');
  // Bản lưu đã cập nhật số ghi chú: vòng sau không xếp lại khách đã thấy.
  const before = pending.customers.p.length;
  await syncCskhWatch(f.db, shop, 'fake', ['cs1', 'cs2'], w2, pending, Infinity, 5);
  assert.equal(pending.customers.p.length, before);
});

void test('canh CSKH: Pancake bỏ qua customer_ids thì dừng, không đụng khách lạ', async (t) => {
  const f = fixture(t);
  await f.db.batch(customerStatements(f.db, 'p', cust('a1', 'cs1', 1), at));
  setPancakeTransport(async () => Response.json({ success: true, data: [cust('x1', 'other', 3)] }));
  const watch = await loadCskhWatch(f.db), pending = await loadNotesPending(f.db);
  const r = await syncCskhWatch(f.db, shop, 'fake', ['cs1'], watch, pending);
  assert.equal(r.checked, 0);
  assert.deepEqual(pending.customers.p ?? [], []);
  assert.equal(Number(f.raw.prepare("SELECT COUNT(*) AS n FROM pos_customers WHERE customer_id='x1'").get()!.n), 0);
});

// Người ngoài CSKH giữ quá nhiều trang khách (24/12/2026): ban ngày lượt gọi xoay vòng đổi sang khách của họ, không gọi thêm lượt nào.
const trua = Date.parse('2026-12-24T03:00:00Z'); // 10h00 giờ VN
const so = (pages: Record<string, number>, ids: string[], holdersAt = trua, slowUntil: Record<string, string> = {}): NotesByStaffData =>
  ({ at: {}, hot: {}, hour: {}, slowUntil, pages, next: {}, holders: { p: { at: new Date(holdersAt).toISOString(), ids } } });

void test('người giữ khách nhiều trang: chỉ ban ngày, chỉ người ngoài CSKH quá 12 trang, không khi đang nghỉ 429 hay danh sách cũ', () => {
  const st = so({ 'p:to': HOLDER_WATCH_MIN_PAGES + 1, 'p:nho': HOLDER_WATCH_MIN_PAGES, 'p:cs1': 40, 'q:khac': 40 }, ['to', 'nho', 'cs1', 'khac', 'chua-doc']);
  const luc = (gioVn: string) => new Date(`2026-12-24T${gioVn}:00+07:00`);
  assert.deepEqual(holdersToWatch('p', ['cs1'], st, luc('10:00')), ['to']);
  for (const [gio, co] of [['07:29', false], ['07:30', true], ['17:59', true], ['18:00', false], ['21:00', false], ['23:00', false], ['02:00', false]] as const)
    assert.equal(holdersToWatch('p', ['cs1'], { ...st, holders: { p: { at: luc(gio).toISOString(), ids: st.holders.p.ids } } }, luc(gio)).length > 0, co, gio);
  assert.deepEqual(holdersToWatch('q', ['cs1'], st, luc('10:00')), [], 'POS chưa có danh sách người giữ khách');
  assert.deepEqual(holdersToWatch('p', ['cs1'], so(st.pages, ['to'], trua, { q: luc('10:30').toISOString() }), luc('10:00')), [], 'một POS gặp 429 là mọi POS nghỉ');
  assert.deepEqual(holdersToWatch('p', ['cs1'], so(st.pages, ['to'], trua, { q: luc('09:30').toISOString() }), luc('10:00')), ['to']);
  assert.deepEqual(holdersToWatch('p', ['cs1'], so(st.pages, ['to'], trua - 25 * 3600000), luc('10:00')), ['to']);
  assert.deepEqual(holdersToWatch('p', ['cs1'], so(st.pages, ['to'], trua - 27 * 3600000), luc('10:00')), []);
  assert.deepEqual(holdersToWatch('p', ['cs1'], { ...st, holders: { p: { at: 'hỏng', ids: ['to'] } } }, luc('10:00')), []);
});

void test('người giữ khách nhiều trang: chỉ hỏi khách có ghi chú từ mốc đã cho, đi hết vòng rồi quay lại, không đụng con trỏ của CSKH', async (t) => {
  const f = fixture(t);
  // 260 khách của người giữ, cứ 2 khách thì 1 khách có ghi chú gần đây; 5 khách của cs1.
  const gan = '2026-12-20T03:00:00.000Z', xa = '2026-01-05T03:00:00.000Z', moc = '2026-09-25T03:00:00';
  const stored = [...Array.from({ length: 260 }, (_, i) => cust(`g${i}`, 'giu', 1)), ...Array.from({ length: 5 }, (_, i) => cust(`a${i}`, 'cs1', 1))];
  for (const c of stored) await f.db.batch(customerStatements(f.db, 'p', c, at));
  f.raw.exec(`UPDATE pos_customers SET last_note_at=CASE WHEN CAST(SUBSTR(customer_id,2) AS INTEGER)%2=0 THEN '${gan}' ELSE '${xa}' END`);
  f.raw.exec("UPDATE pos_customers SET last_note_at=NULL WHERE customer_id='g0'; UPDATE pos_customers SET source_customer_id=NULL WHERE customer_id='g2'");
  const live = new Map(stored.map((c) => [String(c.customer_id), c])), asked: string[][] = [];
  setPancakeTransport(async (url) => { const ids = (url.searchParams.get('customer_ids') ?? '').split(',').filter(Boolean); asked.push(ids); return Response.json({ success: true, data: ids.map((id) => live.get(id)!).filter(Boolean) }); });
  const watch = await loadCskhWatch(f.db), pending = await loadNotesPending(f.db);
  watch.cursors.p = { u: 0, r: 3 };
  const mot = await syncCskhWatch(f.db, shop, 'fake', ['giu'], watch, pending, Infinity, 1, moc);
  // Lô đầu 100 khách theo thứ tự, trong đó g2 chưa có mã nguồn nên không hỏi được.
  assert.deepEqual([mot.batches, mot.asked, mot.checked], [1, 99, 99]);
  await saveCskhWatch(f.db, watch);
  const w2 = await loadCskhWatch(f.db);
  assert.deepEqual(w2.cursors.p, { u: 0, r: 3 });
  assert.ok(w2.cursors['giu:p'].r > 0 && !w2.cursors['giu:p'].lapAt);
  asked.length = 0;
  await syncCskhWatch(f.db, shop, 'fake', ['giu'], w2, pending, Infinity, 1, moc);
  assert.ok(!w2.cursors['giu:p'].lapAt);
  await syncCskhWatch(f.db, shop, 'fake', ['giu'], w2, pending, Infinity, 1, moc);
  assert.ok(w2.cursors['giu:p'].lapAt, 'hết 129 khách thì xong một vòng');
  assert.equal(asked[0].length, 29);
  assert.equal(asked[1][0], 'g4-src', 'quay lại từ đầu danh sách');
  assert.ok(asked.flat().every((id) => /^g\d+-src$/.test(id) && Number(id.slice(1, -4)) % 2 === 0 && id !== 'g0-src'));
});

void test('đồng bộ nền: ban ngày hỏi khách của người giữ thay cho lượt xoay vòng, tối và đêm xoay vòng như cũ, tổng lượt gọi bằng nhau', async (t) => {
  const f = fixture(t);
  f.raw.exec(`INSERT INTO pos_shops(id,name,shop_id,status,enabled) VALUES ('sieu-vo-gao','POS ảo','1','connected',1),('oxytetra','POS ảo 2','2','connected',1);
    INSERT INTO pos_users(id,pos_id,user_id,name,department,is_active,fetched_at) VALUES ('s:cs1','sieu-vo-gao','cs1','Người ảo CSKH','CSKH',1,'2026-12-17'),('o:cs1','oxytetra','cs1','Người ảo CSKH','CSKH',1,'2026-12-17')`);
  const live = new Map<string, SourceCustomer>();
  for (const [pos, id, owner, n] of [['sieu-vo-gao', 'g', 'giu', 620], ['sieu-vo-gao', 'a', 'cs1', 620], ['oxytetra', 'h', 'giu2', 620], ['oxytetra', 'b', 'cs1', 620]] as const)
    for (let i = 0; i < n; i++) { const c = { ...cust(`${id}${i}`, owner, 1), updated_at: '2026-10-28T02:00:00' } as SourceCustomer; live.set(String(c.customer_id), c); await f.db.batch(customerStatements(f.db, pos, c, at)); }
  const chay = async (luc: string) => {
    const now = new Date(`2026-12-24T${luc}:00+07:00`), sokhoi = await loadNotesByStaff(f.db);
    // Mọi người vừa được quét xong: bước quét theo người không tới hạn ai, chỉ còn các lượt hỏi theo customer_ids.
    for (const p of ['sieu-vo-gao', 'oxytetra']) for (const u of ['cs1', 'giu', 'giu2']) sokhoi.at[`${p}:${u}`] = now.toISOString();
    sokhoi.holders = { 'sieu-vo-gao': { at: now.toISOString(), ids: ['giu'] }, oxytetra: { at: now.toISOString(), ids: ['giu2'] } };
    sokhoi.pages = { 'sieu-vo-gao:giu': 26, 'oxytetra:giu2': 2 };
    await saveNotesByStaff(f.db, sokhoi);
    const hoi: string[] = [];
    let lan = 0;
    setPancakeTransport(async (url) => {
      const loc = url.searchParams.get('customer_ids');
      if (loc === null) return Response.json({ success: true, data: [], shops: [], total_entries: 0 });
      const ids = loc.split(',').filter(Boolean);
      lan++; hoi.push(...ids);
      return Response.json({ success: true, data: ids.map((id) => live.get(id)!).filter(Boolean) });
    });
    await runScheduledSync({ DB: f.db, PANCAKE_POS_API_KEY: 'k' } as Cloudflare.Env, now, 50000, DEFAULT_BUDGET);
    const dem = (chu: string) => hoi.filter((id) => id.startsWith(chu)).length;
    return { lan, g: dem('g'), a: dem('a'), h: dem('h'), b: dem('b') };
  };
  t.mock.method(console, 'log', () => {}); t.mock.method(console, 'warn', () => {}); t.mock.method(console, 'error', () => {});
  const ngay = await chay('10:00');
  assert.deepEqual({ g: ngay.g, a: ngay.a, h: ngay.h, b: ngay.b }, { g: 500, a: 0, h: 0, b: 500 }, 'POS có người giữ 26 trang hỏi khách của họ; POS kia xoay vòng như cũ');
  const toi = await chay('22:00');
  assert.deepEqual({ g: toi.g, a: toi.a, h: toi.h }, { g: 0, a: 500, h: 0 });
  assert.equal(ngay.lan, 10);
  assert.ok(toi.lan <= ngay.lan);
  // Khách của người giữ đã quá 90 ngày không có ghi chú thì để bước quét theo trang.
  f.raw.exec(`UPDATE pos_customers SET last_note_at='${new Date(trua - (HOLDER_WATCH_DAYS + 1) * 86400000).toISOString()}' WHERE assigned_user_id='giu'`);
  assert.equal((await chay('11:00')).g, 0);
});
