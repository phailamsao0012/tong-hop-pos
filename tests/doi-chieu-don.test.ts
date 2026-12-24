// Đối chiếu đơn đêm với Pancake (plan 2026-12-22-kiem-so): D1 giả + Pancake giả, mọi mã đơn đều ảo.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyDb } from './support/d1-sqlite';
import { setPancakeTransport, type SourceOrder } from '../lib/pancake/pancake';
import { DOI_CHIEU_DAYS, DOI_CHIEU_KEY, DOI_CHIEU_MAX_HIDE, doiChieuDon, loadDoiChieu, REFUSED_ASK_DAYS, REFUSED_NIGHTS, saveDoiChieu, type DoiChieuState } from '../lib/pancake/doi-chieu-don';
import { customerWalkNightStart, DEFAULT_BUDGET, hideOrders, loadShop, runScheduledSync, saveOrders, type ShopRow } from '../lib/pancake/sync';
import { POS } from '../lib/shared/report-model';

const POS_ID = 'sieu-vo-gao';
const now = new Date('2026-12-22T16:00:00Z'); // 23h 22/12 giờ VN
const night = customerWalkNightStart(now);
const order = (id: string | number, inserted_at: string, extra: Partial<SourceOrder> = {}) =>
  ({ id, inserted_at, updated_at: inserted_at, status: 0, total_price: 0, items: [], status_history: [], ...extra }) as SourceOrder;

type Ask = (id: string) => Response;
function setup(t: { after: (fn: () => void) => void }, source: SourceOrder[], ask: Ask = () => new Response('', { status: 404 }), total?: (n: number) => number) {
  const f = emptyDb();
  t.after(() => { f.raw.close(); setPancakeTransport(async () => { throw new Error('Transport closed'); }); });
  f.raw.prepare("INSERT INTO pos_shops (id,name,shop_id,status,enabled) VALUES (?,?,'1','connected',1)").run(POS_ID, POS_ID);
  const asked: string[] = [], days: string[] = [];
  setPancakeTransport(async (url) => {
    const one = url.pathname.match(/\/orders\/([^/]+)$/);
    if (one) { asked.push(decodeURIComponent(one[1])); return ask(decodeURIComponent(one[1])); }
    if (!url.pathname.endsWith('/orders')) return Response.json({ success: true, data: [], total_entries: 0, shops: [] });
    const p = url.searchParams, page = Number(p.get('page_number')), size = Number(p.get('page_size'));
    if (p.get('updateStatus') !== 'inserted_at') return Response.json({ success: true, data: [], total_entries: 0 });
    const from = Number(p.get('startDateTime')) * 1000, to = Number(p.get('endDateTime')) * 1000 + 999;
    days.push(new Date(from).toISOString());
    const rows = source.filter((o) => { const ms = Date.parse(`${o.inserted_at}Z`); return ms >= from && ms <= to; });
    return Response.json({ success: true, data: rows.slice((page - 1) * size, page * size), total_entries: total ? total(rows.length) : rows.length });
  });
  const run = async (state: DoiChieuState, at = now) => {
    const shop = (await loadShop(f.db, POS_ID)) as ShopRow;
    return doiChieuDon(f.db, shop, 'k', state, customerWalkNightStart(at), at, Infinity, { save: (o) => saveOrders(f.db, shop, o), hide: (ids) => hideOrders(f.db, shop, ids) });
  };
  const seed = async (orders: SourceOrder[]) => saveOrders(f.db, (await loadShop(f.db, POS_ID)) as ShopRow, orders);
  const status = () => Object.fromEntries((f.raw.prepare('SELECT source_order_id AS id,status_code AS s FROM raw_pos_orders ORDER BY id').all() as { id: string; s: number }[]).map((r) => [r.id, r.s]));
  const created = () => Number((f.raw.prepare('SELECT COALESCE(SUM(orders),0) AS n FROM stats_daily').get() as { n: number }).n);
  return { ...f, run, seed, status, asked, days, created };
}

void test('đơn sót được ghi lại, đơn không còn trên Pancake thôi đếm mà không mất dòng, đơn còn thì giữ', async (t) => {
  const d = '2026-12-20T03:00:00';
  const f = setup(t, [order(1, d), order(5, d)], (id) => (id === '3' ? Response.json({ success: true, data: order(3, d, { status: 1 }) }) : new Response('', { status: 404 })));
  await f.seed([order(1, d), order(2, d), order(3, d)]);
  const state = await loadDoiChieu(f.db);
  const r = await f.run(state);
  assert.deepEqual(f.status(), { 1: 0, 2: 7, 3: 1, 5: 0 });
  assert.equal(f.created(), 3, 'số đơn của ngày đã tính lại');
  assert.deepEqual(f.asked.sort(), ['2', '3']);
  assert.equal(r.hidden, 1);
  assert.deepEqual(state.hidden.map((h) => [h.id, h.status]), [[`${POS_ID}:2`, 0]]);
  assert.equal((f.raw.prepare("SELECT is_removed AS x FROM raw_pos_orders WHERE source_order_id='2'").get() as { x: number }).x, 1);
  // Pancake trả lại đơn 2: web đếm lại.
  await f.seed([order(2, d)]);
  assert.equal(f.status()['2'], 0);
  assert.equal(f.created(), 4);
});

void test('danh sách đọc thiếu hoặc Pancake trả lời không rõ thì không ẩn đơn nào', async (t) => {
  const d = '2026-12-21T03:00:00';
  const thieu = setup(t, [order(1, d)], undefined, (n) => (n ? n + 1 : 0));
  await thieu.seed([order(1, d), order(2, d)]);
  await thieu.run(await loadDoiChieu(thieu.db));
  assert.deepEqual(thieu.status(), { 1: 0, 2: 0 });
  assert.deepEqual(thieu.asked, []);
  const loi = setup(t, [order(1, d)], () => new Response('', { status: 403 }));
  await loi.seed([order(1, d), order(2, d)]);
  const r = await loi.run(await loadDoiChieu(loi.db));
  assert.deepEqual(loi.status(), { 1: 0, 2: 0 });
  assert.equal(r.unclear, 1);
});

void test('HTTP 200 kèm success=false hoặc trả lời lạ thì không ẩn; chỉ success=true, data=null mới là không còn', async (t) => {
  const d = '2026-12-21T03:00:00';
  for (const [body, status, unclear] of [[{ success: false, message: 'x' }, 0, 1], [{ success: false, data: null }, 0, 1], [{}, 0, 1], [null, 0, 1], [{ success: true, data: null }, 7, 0]] as const) {
    const f = setup(t, [order(1, d)], () => Response.json(body));
    await f.seed([order(1, d), order(2, d)]);
    const r = await f.run(await loadDoiChieu(f.db));
    assert.deepEqual([f.status()['2'], r.unclear], [status, unclear], JSON.stringify(body));
  }
});

void test('đơn chưa rõ được ghi lại mã, ngày, lý do để người xem; đêm sau của POS đó làm lại danh sách', async (t) => {
  const d = '2026-12-21T03:00:00';
  let body: object = { success: false, message: 'x'.repeat(300) };
  const f = setup(t, [order(1, d)], () => Response.json(body));
  await f.seed([order(1, d), order(2, d)]);
  let state = await loadDoiChieu(f.db);
  state.unclear = [{ id: 'oxytetra:9', pos: 'oxytetra', day: '2026-12-01', status: 0, why: 'cũ' }];
  await f.run(state);
  await saveDoiChieu(f.db, state);
  state = await loadDoiChieu(f.db);
  assert.deepEqual(state.unclear.map((u) => [u.id, u.day, u.status]), [['oxytetra:9', '2026-12-01', 0], [`${POS_ID}:2`, '2026-12-21', 0]]);
  assert.match(state.unclear[1].why, /^200 success=false x+$/);
  assert.equal(state.unclear[1].why.length, 120);
  body = { success: true, data: null };
  await f.run(state, new Date(now.getTime() + 86400000));
  assert.deepEqual(state.unclear.map((u) => u.id), ['oxytetra:9']);
});

// ----- Đơn Pancake từ chối cho xem (plan 2026-12-22-kiem-so, phần 24/12/2026) -----
const TU_CHOI = 'Bạn không có quyền xem đơn hàng này';
const dem = (n: number) => new Date(now.getTime() + n * 86400000);
/** Trả lời hỏi thẳng: đơn trong `tuChoi` bị từ chối quyền, `mat` là đã xoá, còn lại xem được. */
const traLoi = (d: string, tuChoi: string[], mat: string[] = []): Ask => (id) => (tuChoi.includes(id) ? Response.json({ success: false, message: TU_CHOI })
  : mat.includes(id) ? new Response('', { status: 404 }) : Response.json({ success: true, data: order(id, d) }));

void test('đơn Pancake từ chối: đủ 3 đêm mới gắn nhãn, rồi 7 đêm hỏi lại một lần; đơn vẫn được đếm', async (t) => {
  const d = '2026-12-21T03:00:00';
  // Đơn 1 đã xoá nhưng còn trong danh sách ngày: không được lấy làm đơn đối chứng.
  const f = setup(t, [order(1, d, { status: 7 }), order(3, d)], traLoi(d, ['1', '2']));
  await f.seed([order(2, d), order(3, d)]);
  let state = await loadDoiChieu(f.db);
  for (let n = 0; n < REFUSED_NIGHTS; n++) {
    f.asked.length = 0;
    const r = await f.run(state, dem(n)), xong = n === REFUSED_NIGHTS - 1;
    assert.deepEqual(f.asked, ['2', '3'], `đêm ${n + 1}: hỏi đơn bị từ chối rồi một đơn đối chứng`);
    assert.deepEqual([r.unclear, r.refused, state.unclear.length], xong ? [0, 1, 0] : [1, 0, 1], `đêm ${n + 1}`);
    // Chạy lại cùng đêm (sổ ghi hụt) thì không tính thêm đêm.
    state.cursors[POS_ID].next = '2026-12-21'; state.cursors[POS_ID].done = false;
    await f.run(state, dem(n));
    assert.equal(state.refused[0].nights, n + 1);
    await saveDoiChieu(f.db, state); state = await loadDoiChieu(f.db);
  }
  assert.deepEqual(state.refused, [{ id: `${POS_ID}:2`, pos: POS_ID, day: '2026-12-21', status: 0, first: '2026-12-22', last: '2026-12-24', nights: 3 }]);
  f.asked.length = 0;
  for (let n = REFUSED_NIGHTS; n < REFUSED_NIGHTS - 1 + REFUSED_ASK_DAYS; n++) assert.equal((await f.run(state, dem(n))).refused, 1);
  assert.deepEqual(f.asked, [], 'chưa tới hẹn thì không hỏi');
  const lai = await f.run(state, dem(REFUSED_NIGHTS - 1 + REFUSED_ASK_DAYS));
  assert.deepEqual([f.asked, lai.unclear, lai.refused], [['2', '3'], 0, 1]);
  assert.equal(state.refused[0].last, '2026-12-31');
  assert.deepEqual(f.status(), { 2: 0, 3: 0, 1: 7 }, 'không đơn nào đổi trạng thái vì bị từ chối');
});

void test('đơn đối chứng cũng bị từ chối, hoặc ngày không có đơn nào để đối chứng: không tính đêm', async (t) => {
  const d = '2026-12-21T03:00:00';
  for (const [source, ask] of [[[order(3, d)], traLoi(d, ['2', '3'])], [[], traLoi(d, ['2'])]] as [SourceOrder[], Ask][]) {
    const f = setup(t, source, ask);
    await f.seed([order(2, d)]);
    const state = await loadDoiChieu(f.db);
    for (let n = 0; n < 4; n++) assert.equal((await f.run(state, dem(n))).unclear, 1);
    assert.deepEqual(state.refused, []);
    assert.equal(state.unclear.length, 1);
  }
});

void test('đêm lỗi mạng xen giữa không làm mất số đêm; đơn xem được lại, hiện lại hoặc đã xoá thì ra khỏi sổ', async (t) => {
  const d = '2026-12-21T03:00:00';
  let ask = traLoi(d, ['2', '4', '5']);
  const source = [order(3, d)], f = setup(t, source, (id) => ask(id));
  await f.seed([order(2, d), order(3, d), order(4, d), order(5, d)]);
  const state = await loadDoiChieu(f.db), so = () => Object.fromEntries(state.refused.map((u) => [u.id.split(':')[1], u.nights]));
  await f.run(state, dem(0));
  ask = (id) => (id === '3' ? Response.json({ success: true, data: order(3, d) }) : Response.json({ success: false, message: 'Hệ thống bận' }));
  await f.run(state, dem(1));
  assert.deepEqual(so(), { 2: 1, 4: 1, 5: 1 });
  ask = traLoi(d, ['2'], ['4']);
  source.push(order(5, d));
  await f.run(state, dem(2));
  assert.deepEqual(so(), { 2: 2 }, 'đơn 4 đã xoá, đơn 5 hiện lại');
  assert.deepEqual(f.status(), { 2: 0, 3: 0, 4: 7, 5: 0 });
  ask = traLoi(d, []);
  await f.run(state, dem(3));
  assert.deepEqual(so(), {}, 'Pancake cho xem lại thì gỡ');
});

void test('đơn đã gắn nhãn không chiếm chỗ của đơn cần hỏi; ra khỏi 35 ngày thì thôi theo dõi; sổ cũ chưa có mục này vẫn đọc được', async (t) => {
  const d = '2026-12-21T03:00:00', tuChoi = ['100', '101', '102', '103', '104', '105', '106', '107'];
  const f = setup(t, [order(3, d)], traLoi(d, tuChoi, ['108']));
  await f.seed([order(3, d), ...tuChoi.map((id) => order(id, d)), order(108, d)]);
  f.raw.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?)').run(DOI_CHIEU_KEY, JSON.stringify({ cursors: {}, hidden: [{ id: 'cu', status: 0, at: 'x' }], unclear: [] }), 'x');
  const state = await loadDoiChieu(f.db);
  assert.deepEqual([state.refused, state.hidden.length], [[], 1]);
  state.refused = [{ id: `${POS_ID}:1`, pos: POS_ID, day: '2026-11-16', status: 0, first: '2026-12-01', last: '2026-12-20', nights: 5 }, { id: 'oxytetra:1', pos: 'oxytetra', day: '2026-11-01', status: 0, first: '2026-12-01', last: '2026-12-20', nights: 5 }];
  for (let n = 0; n < REFUSED_NIGHTS; n++) { await f.run(state, dem(n)); assert.equal(f.status()['108'], 0, 'tám đơn chưa rõ thì thôi hỏi ngày đó'); }
  assert.deepEqual(state.refused.filter((u) => u.nights === 5).map((u) => u.id), ['oxytetra:1'], 'POS khác thì để nguyên tới lượt của nó');
  await f.run(state, dem(REFUSED_NIGHTS));
  assert.equal(f.status()['108'], 7);
  assert.equal(state.refused.filter((u) => u.pos === POS_ID).length, 8);
});

void test('sổ đơn bị từ chối chung cho mọi POS: POS khác có cả nghìn đơn đang đếm đêm thì không đơn nào bị đẩy ra trước khi đủ đêm', async (t) => {
  const d = '2026-12-21T03:00:00', f = setup(t, [order(3, d)], traLoi(d, ['2']));
  await f.seed([order(2, d), order(3, d)]);
  let state = await loadDoiChieu(f.db);
  state.refused = Array.from({ length: 1200 }, (_, i) => ({ id: `oxytetra:${i}`, pos: 'oxytetra', day: '2026-12-10', status: 0, first: '2026-12-20', last: '2026-12-21', nights: 2 }));
  for (let n = 0; n < REFUSED_NIGHTS; n++) { await f.run(state, dem(n)); await saveDoiChieu(f.db, state); state = await loadDoiChieu(f.db); }
  assert.deepEqual([state.refused.length, state.refused[0].id, state.refused.at(-1)!.nights], [1201, 'oxytetra:0', REFUSED_NIGHTS]);
});

void test('đơn sàn đổi mã: bản cũ chỉ bị ẩn khi mã mới đã có trong danh sách', async (t) => {
  const d = '2026-12-21T03:00:00';
  const ask: Ask = (id) => Response.json({ success: true, data: order(id === 'C100.10' ? 8 : 9, d) });
  const f = setup(t, [order(8, d)], ask);
  await f.seed([order('C100.10', d), order('C200.10', d)]);
  await f.run(await loadDoiChieu(f.db));
  assert.deepEqual(f.status(), { 8: 0, 'C100.10': 7, 'C200.10': 0 });
});

void test('mỗi đêm một vòng 35 ngày, lưu chỗ đang đọc, đêm sau làm lại; quá trần thì để đêm sau', async (t) => {
  const f = setup(t, []);
  const d = '2026-12-21T03:00:00';
  await f.seed(Array.from({ length: DOI_CHIEU_MAX_HIDE + 5 }, (_, i) => order(1000 + i, d)));
  let state = await loadDoiChieu(f.db), r = await f.run(state), runs = 1;
  while (!r.done && runs < 20) { await saveDoiChieu(f.db, state); state = await loadDoiChieu(f.db); r = await f.run(state); runs++; }
  assert.equal(f.days.length, DOI_CHIEU_DAYS);
  assert.equal(f.days[0], '2026-12-20T17:00:00.000Z');
  assert.equal(new Set(f.days).size, DOI_CHIEU_DAYS);
  const left = () => Object.values(f.status()).filter((s) => s !== 7).length;
  assert.equal(left(), 5);
  assert.equal(night, state.cursors[POS_ID].night);
  await f.run(state, new Date(now.getTime() + 86400000));
  assert.equal(left(), 0);
});

void test('Pancake lỗi 3 lần liền thì nghỉ tới đêm sau, con trỏ không nhảy ngày', async (t) => {
  const f = setup(t, []);
  setPancakeTransport(async () => new Response('', { status: 400 }));
  const state = await loadDoiChieu(f.db);
  for (let i = 0; i < 4; i++) await f.run(state);
  assert.equal(state.cursors[POS_ID].done, true);
  assert.equal(state.cursors[POS_ID].next, '2026-12-21');
});

void test('lượt đồng bộ: ban đêm có đối chiếu, ban ngày không', async (t) => {
  const d = '2026-12-21T03:00:00';
  for (const [at, want] of [['2026-12-22T16:00:00Z', 7], ['2026-12-22T07:00:00Z', 0]] as const) {
    const f = setup(t, [order(1, d)]);
    await f.seed([order(1, d), order(2, d)]);
    const iso = new Date(at).toISOString();
    for (const p of POS) f.raw.prepare("INSERT INTO pos_shops (id,name,shop_id,status,enabled) VALUES (?,?,?,'connected',0) ON CONFLICT(id) DO NOTHING").run(p.id, p.id, '9');
    f.raw.prepare('UPDATE pos_shops SET users_synced_at=?,products_synced_at=?,recent_watermark=?,cursor=?').run(iso, iso, new Date().toISOString(), JSON.stringify({ month: '2020-01', page: 1, completed: true, oldestMonth: '2020-02' }));
    const r = await runScheduledSync({ DB: f.db, PANCAKE_POS_API_KEY: 'k' } as Cloudflare.Env, new Date(at), 20000, DEFAULT_BUDGET);
    assert.equal(f.status()['2'], want);
    assert.equal((r.stages.doi_chieu ?? 0) > 0, want === 7);
  }
});

void test('đơn chỉ đổi phần không đếm trong JSON thì không ghi lại; đổi người bán hoặc tiền thì ghi dù giờ sửa cũ', async (t) => {
  const d = '2026-12-20T03:00:00';
  const f = setup(t, [order(1, d, { note: 'x' }), order(2, d, { total_price: 5000 }), order(3, d, { assigning_seller: { id: 'nv-ao' } })]);
  await f.seed([order(1, d), order(2, d), order(3, d)]);
  const before = f.raw.prepare("SELECT fetched_at FROM raw_pos_orders WHERE source_order_id='1'").get();
  const r = await f.run(await loadDoiChieu(f.db));
  assert.equal(r.fixed, 2);
  assert.deepEqual(f.raw.prepare("SELECT fetched_at FROM raw_pos_orders WHERE source_order_id='1'").get(), before);
  assert.equal((f.raw.prepare("SELECT current_total AS x FROM raw_pos_orders WHERE source_order_id='2'").get() as { x: number }).x, 5000);
});
