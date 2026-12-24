// Lần note cuối và số ghi chú trên dòng khách (cột "Note hôm nay", "Cần note" ở mục CSKH) theo kịp bước quét ghi chú theo người (24/12/2026).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyDb } from './support/d1-sqlite';
import { customerStatements, loadNotesByStaff, saveNotesByStaff, syncNotesByStaff, type NotesByStaffState } from '../lib/pancake/customers-sync';
import { loadNotesPending } from '../lib/pancake/notes-pending';
import { setPancakeTransport, type SourceCustomer, type SourceNote } from '../lib/pancake/pancake';
import { DEFAULT_BUDGET, runScheduledSync } from '../lib/pancake/sync';
import { careReport } from '../lib/reports/care-report';

const now = new Date('2026-12-24T03:00:00Z'); // 10h00 giờ VN
const shop = { id: 'p', shop_id: '1' };
const giay = (gio: string) => Date.parse(`2026-12-${gio}:00Z`) / 1000;
const note = (id: string, gio: string, them: Partial<SourceNote> = {}): SourceNote => ({ id, message: 'Ghi chú ảo', created_at: giay(gio), created_by: { id: 'cs1', name: 'NV ảo' }, ...them });
const cust = (id: string, notes: SourceNote[], owner = 'cs1'): SourceCustomer => ({ id, customer_id: `${id}-src`, name: 'Khách ảo', assigned_user_id: owner, updated_at: '2026-12-01T02:00:00', phone_numbers: ['0900000000'], notes });
const so = (): NotesByStaffState => ({ at: {}, hot: {}, hour: {}, slowUntil: {}, pages: {}, next: {}, holders: {}, saved: '' });

function fixture(t: { after: (fn: () => void) => void }) {
  const f = emptyDb();
  t.after(() => { f.raw.close(); setPancakeTransport(async () => { throw new Error('Transport closed'); }); });
  const dong = (id: string) => f.raw.prepare('SELECT last_note_at AS luc, note_count AS so, assigned_user_id AS giu, phone, updated_at AS sua FROM pos_customers WHERE customer_id=?').get(id) as { luc: string | null; so: number; giu: string; phone: string; sua: string } | undefined;
  const luu = async (pos: string, l: SourceCustomer[]) => { for (const c of l) await f.db.batch(customerStatements(f.db, pos, c, '2026-12-23T03:00:00.000Z')); };
  return { ...f, dong, luu };
}

void test('lần note cuối: quét thấy ghi chú mới thì ghi luôn lên dòng khách, không gọi thêm Pancake; danh sách không kèm đủ thì mới lấy đủ', async (t) => {
  const f = fixture(t);
  await f.luu('p', [
    cust('moi', [note('m1', '10T03:00')]), cust('chua', []), cust('co-san', [note('c1', '24T01:00')]), cust('hom-qua', [note('h1', '10T03:00')]), cust('long', [note('l1', '10T03:00')]),
    cust('cat', [note('k1', '01T03:00'), note('k2', '02T03:00'), note('k3', '10T03:00')]), cust('da-xoa', [note('x1', '10T03:00')]), cust('moi-hon', [note('n1', '10T03:00'), note('n3', '24T02:30')]), cust('im', [note('i1', '10T03:00')]),
  ]);
  const long = cust('long', []) as SourceCustomer & { shop_customer?: unknown };
  delete long.notes; long.shop_customer = { notes: [note('l1', '10T03:00'), note('l2', '24T01:20')] };
  const live = [
    // Có thêm ghi chú sáng nay; m0 là ghi chú cũ web chưa có mà danh sách có kèm.
    cust('moi', [note('m0', '05T03:00'), note('m1', '10T03:00'), note('m2', '24T01:30')]), cust('chua', [note('a1', '24T02:00')]), cust('co-san', [note('c1', '24T01:00')]),
    // Ghi chú tối qua, nay mới thấy.
    cust('hom-qua', [note('h1', '10T03:00'), note('h2', '23T13:00')]), long,
    // Danh sách chỉ kèm 2 ghi chú gần nhất; ghi chú cũ đã bị xoá trên Pancake.
    cust('cat', [note('k3', '10T03:00'), note('k4', '24T01:40')]), cust('da-xoa', [note('x1', '10T03:00', { removed_at: giay('20T03:00') }), note('x2', '24T01:50')]),
    // Dòng đang lưu mới hơn danh sách vừa đọc: không lùi lại. Khách không có ghi chú 2 ngày qua: không đụng tới.
    cust('moi-hon', [note('n1', '10T03:00'), note('n2', '24T01:00')]), cust('im', [note('i1', '10T03:00'), note('i2', '15T03:00')]),
    cust('la', [note('la1', '24T02:10')]), { ...cust('null', []), notes: null }, { ...cust('rong', []), notes: [null] as unknown as SourceNote[] },
  ];
  const goi: string[] = [];
  setPancakeTransport(async (url) => { goi.push(url.searchParams.get('assigned_user_id') ?? url.pathname); return Response.json({ success: true, data: live }); });
  const state = so(), pending = await loadNotesPending(f.db);
  const r = await syncNotesByStaff(f.db, shop, 'k', ['cs1'], state, now, Infinity, undefined, undefined, pending);
  assert.deepEqual([goi, r.errors], [['cs1'], 0]);
  const xem = () => Object.fromEntries(['moi', 'chua', 'co-san', 'hom-qua', 'long', 'cat', 'da-xoa', 'moi-hon', 'im'].map((id) => [id, [f.dong(id)!.luc, f.dong(id)!.so]]));
  const dung = {
    moi: ['2026-12-24T01:30:00', 3], chua: ['2026-12-24T02:00:00', 1], 'co-san': ['2026-12-24T01:00:00', 1], 'hom-qua': ['2026-12-23T13:00:00', 2], long: ['2026-12-24T01:20:00', 2],
    cat: ['2026-12-24T01:40:00', 2], 'da-xoa': ['2026-12-24T01:50:00', 1], 'moi-hon': ['2026-12-24T02:30:00', 2], im: ['2026-12-10T03:00:00', 1],
  };
  assert.deepEqual(xem(), dung);
  assert.equal(f.dong('la'), undefined, 'khách chưa có trên web thì để bước đồng bộ khách thêm');
  // Chỉ hai cột này đổi, các cột khác giữ nguyên.
  assert.deepEqual({ ...f.dong('moi')!, luc: '', so: 0 }, { luc: '', so: 0, giu: 'cs1', phone: '0900000000', sua: '2026-12-01T02:00:00' });
  assert.ok(f.raw.prepare("SELECT 1 FROM customer_notes WHERE id='m0' AND customer_id='moi' AND phone='0900000000'").get(), 'ghi chú cũ có trong danh sách thì lấy luôn');
  assert.deepEqual((pending.customers.p ?? []).sort((a, b) => a.localeCompare(b)), ['cat'], 'số ghi chú lệch thì xếp vào hàng chờ lấy đủ; ghi chú đã xoá không làm lệch');
  // Lượt sau không có gì mới: không ghi lại, không xếp thêm.
  pending.customers.p = [];
  await syncNotesByStaff(f.db, shop, 'k', ['cs1'], state, new Date(now.getTime() + 31 * 60000), Infinity, undefined, undefined, pending);
  assert.deepEqual([goi.length, pending.customers.p, xem()], [2, [], dung]);
});

void test('Data cầm: khách đổi người phụ trách trong ngày thì bước quét theo người ghi luôn, không gọi thêm Pancake', async (t) => {
  const f = fixture(t), giu = (pos: string) => Object.fromEntries((f.raw.prepare('SELECT customer_id AS k, assigned_user_id AS u FROM pos_customers WHERE pos_id=? ORDER BY 1').all(pos) as { k: string; u: string | null }[]).map((r) => [r.k, r.u]));
  const chuaGiao = { ...cust('chua-giao', []), assigned_user_id: null };
  await f.luu('p', [cust('cu', []), cust('nhan', [note('n1', '10T03:00')], 'cs2'), chuaGiao, cust('nguoi-khac', [], 'cs3')]);
  await f.luu('q', [cust('nhan', [], 'cs2')]);
  const truoc = f.dong('nhan')!;
  let goi = 0;
  // Trong danh sách của cs1 có lẫn một khách Pancake ghi là của cs2: không đụng tới. Khách "moi" chưa có trên web.
  setPancakeTransport(async () => { goi++; return Response.json({ success: true, data: [cust('cu', []), cust('nhan', [note('n1', '10T03:00')]), cust('chua-giao', []), cust('nguoi-khac', [], 'cs2'), cust('moi', []), null] }); });
  const state = so(), r = await syncNotesByStaff(f.db, shop, 'k', ['cs1'], state, now);
  assert.deepEqual([goi, r.moved, r.errors], [1, 2, 0]);
  assert.deepEqual(giu('p'), { 'chua-giao': 'cs1', cu: 'cs1', 'nguoi-khac': 'cs3', nhan: 'cs1' });
  assert.deepEqual(giu('q'), { nhan: 'cs2' }, 'POS khác có khách trùng mã thì giữ nguyên');
  assert.deepEqual({ ...f.dong('nhan')! }, { ...truoc, giu: 'cs1' }, 'chỉ đổi người phụ trách');
  // Không ai đổi thì chỉ đọc, không gửi câu ghi nào: câu ghi dù không đổi dòng nào vẫn giữ luồng ghi của cả web.
  const cau: string[] = [], theo = { batch: f.db.batch.bind(f.db), prepare: (sql: string) => { cau.push(sql); return f.db.prepare(sql); } } as unknown as D1Database;
  const { moved } = await syncNotesByStaff(theo, shop, 'k', ['cs1'], state, new Date(now.getTime() + 31 * 60000));
  assert.deepEqual([goi, moved, cau.filter((x) => /assigned_user_id/.test(x)).map((x) => x.split(' ')[0])], [2, 0, ['SELECT']]);
});

void test('Data cầm: vòng chốt ngày so số khách đang giữ với tổng Pancake vừa báo, không gọi thêm; ban ngày và khi Pancake không báo tổng thì thôi', async (t) => {
  const f = fixture(t);
  // cs1: thêm "nhan" vừa chuyển sang, còn thiếu hai khách web chưa có. cs2: web còn giữ "da-xoa" mà Pancake không còn. POS khác không lẫn vào.
  await f.luu('p', [cust('a', []), cust('nhan', [], 'cs2'), cust('x', [], 'cs2'), cust('da-xoa', [], 'cs2')]);
  await f.luu('q', [cust('khac', [])]);
  const ds: Record<string, SourceCustomer[]> = { cs1: [cust('a', []), cust('nhan', []), cust('la', []), cust('la-2', [])], cs2: [cust('x', [], 'cs2')] };
  let goi = 0, tong = true;
  setPancakeTransport(async (url) => { goi++; const l = ds[url.searchParams.get('assigned_user_id')!]; return Response.json({ success: true, data: l, ...(tong ? { total_entries: l.length } : {}) }); });
  const luot = async (gio: string) => (await syncNotesByStaff(f.db, shop, 'k', ['cs1', 'cs2'], so(), new Date(`2026-12-24T${gio}:00Z`))).held;
  assert.equal(await luot('03:00'), null, 'ban ngày không so');
  assert.deepEqual([await luot('12:00'), goi], [{ staff: 2, pancake: 5, missing: 2, extra: 1 }, 4]);
  tong = false;
  assert.equal(await luot('12:00'), null);
});

void test('lần note cuối: ghi hai cột này lỗi thì số cuộc gọi vẫn đủ, bước quét không nghỉ, lượt sau tự ghi lại', async (t) => {
  const f = fixture(t);
  await f.luu('p', [cust('a', [note('a1', '10T03:00')])]);
  setPancakeTransport(async () => Response.json({ success: true, data: [cust('a', [note('a1', '10T03:00'), note('a2', '24T01:00')])] }));
  f.raw.exec("CREATE TRIGGER chan BEFORE UPDATE OF last_note_at ON pos_customers BEGIN SELECT RAISE(ABORT,'bảng khách đang khoá'); END");
  const loi = t.mock.method(console, 'error', () => {}), state = so();
  const r = await syncNotesByStaff(f.db, shop, 'k', ['cs1'], state, now);
  assert.deepEqual([r.newNotes, r.staff, state.rest?.p, state.at['p:cs1'], state.from?.['p:cs1']], [1, 1, undefined, now.toISOString(), now.toISOString()]);
  assert.equal(loi.mock.callCount(), 1);
  assert.equal(f.dong('a')!.luc, '2026-12-10T03:00:00');
  f.raw.exec('DROP TRIGGER chan');
  await syncNotesByStaff(f.db, shop, 'k', ['cs1'], state, new Date(now.getTime() + 31 * 60000));
  assert.deepEqual([f.dong('a')!.luc, f.dong('a')!.so], ['2026-12-24T01:00:00', 2]);
});

void test('cột "Note hôm nay": đủ ngay sau một lượt đồng bộ ban ngày, cả khi lượt xoay vòng đang nhường cho khách của người giữ', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now });
  t.mock.method(console, 'log', () => {}); t.mock.method(console, 'warn', () => {});
  const f = fixture(t), P = 'sieu-vo-gao';
  f.raw.exec(`INSERT INTO pos_shops(id,name,shop_id,status,enabled) VALUES ('${P}','POS ảo','1','connected',1);
    INSERT INTO pos_users(id,pos_id,user_id,name,department,is_active,fetched_at) VALUES ('s:cs1','${P}','cs1','Người ảo CSKH','CSKH',1,'2026-12-17'),('s:cs2','${P}','cs2','Người ảo CSKH','CSKH',1,'2026-12-17'),('s:giu','${P}','giu','Người ảo Kho','Kho',1,'2026-12-17'),('s:nghi','${P}','nghi','Người ảo CSKH','CSKH',0,'2026-12-17')`);
  const khach = [...Array.from({ length: 700 }, (_, i) => cust(`a${i}`, [note(`a${i}-0`, '02T03:00')], i % 2 ? 'cs1' : 'cs2')), ...Array.from({ length: 150 }, (_, i) => cust(`g${i}`, [note(`g${i}-0`, '10T03:00')], 'giu')), ...Array.from({ length: 10 }, (_, i) => cust(`k${i}`, [note(`k${i}-0`, '10T03:00')], 'nghi'))];
  await f.luu(P, khach);
  // Sáng nay 40 khách của cs1 và 1 khách của người giữ có ghi chú mới, updated_at của khách không đổi.
  const live = new Map(khach.map((c) => [String(c.customer_id), c]));
  for (const id of [...Array.from({ length: 40 }, (_, i) => `a${i * 10 + 401 - (i * 10 + 401 > 699 ? 400 : 0)}`), 'g149']) { const c = live.get(`${id}-src`)!; live.set(`${id}-src`, { ...c, notes: [...c.notes!, note(`${id}-1`, '24T01:00')] }); }
  // Danh sách không kèm ghi chú cũ của a401: lấy đủ ghi chú của riêng khách này trong cùng lượt.
  live.set('a401-src', { ...live.get('a401-src')!, notes: [note('a401-1', '24T01:00')] });
  const sokhoi = await loadNotesByStaff(f.db);
  sokhoi.holders = { [P]: { at: now.toISOString(), ids: ['giu', 'nghi'] } }; sokhoi.pages = { [`${P}:giu`]: 26, [`${P}:nghi`]: 1 }; sokhoi.at = { [`${P}:giu`]: now.toISOString(), [`${P}:nghi`]: now.toISOString() };
  await saveNotesByStaff(f.db, sokhoi);
  const goi: Record<string, number> = {}, dem = (k: string) => { goi[k] = (goi[k] ?? 0) + 1; };
  setPancakeTransport(async (url) => {
    const q = url.searchParams, ids = q.get('customer_ids'), uid = q.get('assigned_user_id');
    if (url.pathname.endsWith('load_customer_notes')) { dem('ghi chú đủ'); return Response.json({ customer_notes: [{ notes: live.get(decodeURIComponent(url.pathname.split('/').at(-2)!))?.notes ?? [] }] }); }
    if (ids !== null) { dem(ids === 'g149-src' ? 'khách vừa ghi chú' : ids.startsWith('g') ? 'khách người giữ' : ids.startsWith('k') ? 'khách người đã nghỉ' : 'khách CSKH'); return Response.json({ success: true, data: ids.split(',').map((x) => live.get(x)).filter(Boolean) }); }
    if (uid) { dem('theo người'); return Response.json({ success: true, data: [...live.values()].filter((c) => c.assigned_user_id === uid) }); }
    return Response.json({ success: true, data: [], shops: [], total_entries: 0 });
  });
  const cot = async () => Object.fromEntries((await careReport({ posIds: [P], assigned: 'all', q: '', minDays: 0, size: 1, page: 1, sort: 'note_old' })).staff.filter((x) => x.id.startsWith('cs')).map((x) => [x.id, x.notedToday]));
  assert.deepEqual(await cot(), { cs1: 0, cs2: 0 });
  await runScheduledSync({ DB: f.db, PANCAKE_POS_API_KEY: 'k' } as Cloudflare.Env, now, 50000, DEFAULT_BUDGET);
  assert.deepEqual(await cot(), { cs1: 40, cs2: 0 });
  // 150 khách của người giữ là 2 lô, khách của CSKH đã khoá tài khoản mà CSKH khác hay gọi cũng được hỏi; khách g149 được các bước có sẵn hỏi
  // lại một lần và lấy đủ ghi chú. Khách CSKH chỉ tốn 2 trang theo người và một lượt lấy đủ cho a401.
  assert.deepEqual(goi, { 'khách người giữ': 2, 'khách người đã nghỉ': 1, 'khách vừa ghi chú': 1, 'theo người': 2, 'ghi chú đủ': 2 });
});
