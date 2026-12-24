import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyDb } from './support/d1-sqlite';
import { runScheduledSync } from '../lib/pancake/sync';
import { customerBackfillProgress, customerStatements, parseCustomerCursor, WALK_FILTER_IGNORED, type CustomerCursor } from '../lib/pancake/customers-sync';
import { setPancakeTransport } from '../lib/pancake/pancake';
import { POS } from '../lib/shared/report-model';

void test('G9 + mỗi đêm một vòng (10/12/2026): xong vòng thì chờ tới 22h30 đêm sau mới bắt đầu vòng mới, giữ tiến độ lần đầu', async (t) => {
  // A5 (09/12/2026): duyệt khách cũ chỉ chạy 22h30–05h30 VN, nên các lượt dưới đây chạy từ 23h VN.
  const start = Date.parse('2026-10-17T16:00:00Z'), hour = 3600000;
  t.mock.timers.enable({ apis: ['Date'], now: start });
  const initial: CustomerCursor = { page: 1, total: 0, startedAt: new Date(start).toISOString(),
    windowEnd: start / 1000, windowDays: 1, fetched: 0 };
  const completed: CustomerCursor = { ...initial, completed: true, completedAt: new Date(start + hour).toISOString(),
    firstCompletedAt: new Date(start + hour).toISOString() };
  const run = async (cursor: CustomerCursor, at: number) => {
    t.mock.timers.setTime(at);
    const f = emptyDb({}, { estimateIndexes: true });
    setPancakeTransport(async () => Response.json({ success: true, data: [], total_entries: 0 }));
    try {
      for (const [i, p] of POS.entries()) f.raw.prepare('INSERT INTO pos_shops (id,name,shop_id,enabled,users_synced_at,products_synced_at,cursor,customer_cursor) VALUES (?,?,?,?,?,?,?,?)')
        .run(p.id, 'POS ảo', String(i + 1), i === 0 ? 1 : 0, new Date(at).toISOString(), new Date(at).toISOString(),
          JSON.stringify({ month: '2026-10', page: 1, completed: true }), JSON.stringify(cursor));
      await f.db.batch(customerStatements(f.db, POS[0].id, { id: 'customer-fake', name: 'Khách ảo', notes: [] }, new Date(start).toISOString()));
      const result = await runScheduledSync({ DB: f.db, PANCAKE_POS_API_KEY: 'fake' } as Cloudflare.Env, new Date(at));
      const next = parseCustomerCursor(String(f.raw.prepare('SELECT customer_cursor FROM pos_shops WHERE id=?').get(POS[0].id)!.customer_cursor))!;
      const tables = f.raw.prepare("SELECT name FROM sqlite_master WHERE type='table' AND (name IN ('pos_customers','customer_notes','raw_pos_orders','raw_pos_order_items','customer_stats','customer_seller_stats') OR name LIKE 'stats_daily%')").all();
      const snapshot = Object.fromEntries(tables.map(({ name }) => [String(name), f.raw.prepare(`SELECT * FROM ${String(name)} ORDER BY id`).all()]));
      return { result, next, snapshot };
    } finally { f.raw.close(); }
  };
  try {
    // 10/12/2026: một phút sau khi xong vòng, cùng đêm: KHÔNG duyệt lại (trước đây quét lại ngay, POS nhỏ xong hơn 260 lần/đêm).
    const same = await run(completed, start + hour + 60000);
    assert.deepEqual(same.next, completed);
    assert.ok(!same.result.stages.customers_backfill);
    // Đêm sau (23h VN): vòng mới bắt đầu.
    const soon = start + 24 * hour;
    const next = await run(completed, soon);
    assert.equal(next.next.startedAt, new Date(soon).toISOString());
    assert.equal(next.next.firstCompletedAt, completed.firstCompletedAt);
    assert.ok(next.result.stages.customers_backfill > 0);
    // Lần nạp đầu dừng giữa chừng vì Pancake bỏ qua lọc thời gian: chưa phải là nạp xong, đêm sau đọc lại từ đầu chứ không chỉ 60 ngày.
    const { firstCompletedAt: _bo, ...dungGiua } = { ...completed, stopReason: WALK_FILTER_IGNORED };
    assert.equal((await run(dungGiua, soon)).next.firstCompletedAt, new Date(soon).toISOString());
    const { firstCompletedAt: _bo2, ...banCu } = completed;
    assert.equal((await run(banCu, soon)).next.firstCompletedAt, completed.completedAt);
    const first = await run(initial, start + hour);
    assert.equal(first.next.completed, true);
    assert.equal(first.next.startedAt, initial.startedAt);
    assert.equal(first.next.firstCompletedAt, new Date(start + hour).toISOString());
    const progress = (c: CustomerCursor) => customerBackfillProgress([{ id: POS[0].id, customer_cursor: JSON.stringify(c) }])[0];
    assert.equal(progress(initial).initial, true);
    assert.equal(progress(first.next).percent, 100);
    assert.equal(progress({ page: 1, firstCompletedAt: completed.firstCompletedAt }).initial, false);
    // Vòng duyệt lại cho dữ liệu y hệt vòng mới tinh (không ghi lệch dữ liệu).
    const fresh = await run({ page: 1, total: completed.total, firstCompletedAt: completed.firstCompletedAt }, soon);
    assert.deepEqual(next.snapshot, fresh.snapshot);
    // Ban ngày (10h VN): không duyệt khách cũ, con trỏ giữ nguyên để đêm chạy tiếp, không báo còn việc khách.
    const day = await run(completed, Date.parse('2026-10-18T03:00:00Z'));
    assert.deepEqual(day.next, completed);
    assert.ok(!day.result.stages.customers_backfill);
    const dayHalf = await run({ ...initial, page: 3 }, Date.parse('2026-10-18T03:00:00Z'));
    assert.equal(dayHalf.next.page, 3);
    assert.ok(!dayHalf.result.stages.customers_backfill);
  } finally { setPancakeTransport(async () => { throw new Error('Transport closed'); }); }
});

void test('vòng đêm mới hỏi lại tổng số khách: cửa hàng thêm khách thì khách cũ nhất vẫn được đọc lại', async (t) => {
  const now = Date.parse('2026-11-18T16:00:00Z');
  t.mock.timers.enable({ apis: ['Date'], now });
  const f = emptyDb({}, { estimateIndexes: true });
  // Lần nạp đầu cửa hàng có 100 khách, nay có 250; ghi chú mới nằm ở khách lâu nhất chưa sửa.
  const live = Array.from({ length: 250 }, (_, i) => ({ id: `k${i}`, customer_id: `src-k${i}`, name: 'Khách ảo', updated_at: new Date(now - (i + 1) * 3600000).toISOString().slice(0, 19),
    notes: i === 249 ? [{ id: 'n1', message: 'Ghi chú ảo', created_at: now / 1000 - 7200 }] : [] }));
  setPancakeTransport(async (url) => {
    if (!url.pathname.endsWith('/customers')) return Response.json({ success: true, data: [], total_entries: 0, customer_notes: [{ notes: [] }] });
    const q = url.searchParams, size = Number(q.get('page_size')), page = Number(q.get('page_number')), s = Number(q.get('start_time_updated_at') ?? -Infinity), e = Number(q.get('end_time_updated_at') ?? Infinity);
    if (q.has('assigned_user_id') || q.has('customer_ids')) return Response.json({ success: true, data: [], total_entries: 0 });
    const data = live.filter((c) => { const at = Date.parse(`${c.updated_at}Z`) / 1000; return at >= s && at <= e; });
    return Response.json({ success: true, data: data.slice((page - 1) * size, page * size), total_entries: data.length });
  });
  try {
    for (const [i, p] of POS.entries()) f.raw.prepare('INSERT INTO pos_shops (id,name,shop_id,enabled,users_synced_at,products_synced_at,customers_synced_at,cursor,customer_cursor) VALUES (?,?,?,?,?,?,?,?,?)')
      .run(p.id, 'POS ảo', String(i + 1), i === 0 ? 1 : 0, new Date(now).toISOString(), new Date(now).toISOString(), new Date(now).toISOString(), JSON.stringify({ month: '2026-11', page: 1, completed: true }),
        JSON.stringify({ page: 1, total: 100, fetched: 100, completed: true, startedAt: '2026-11-17T15:30:00.000Z', completedAt: '2026-11-17T15:32:00.000Z', firstCompletedAt: '2026-09-19T00:00:00.000Z' }));
    await runScheduledSync({ DB: f.db, PANCAKE_POS_API_KEY: 'fake' } as Cloudflare.Env, new Date(now));
    const c = parseCustomerCursor(String(f.raw.prepare('SELECT customer_cursor FROM pos_shops WHERE id=?').get(POS[0].id)!.customer_cursor))!;
    assert.deepEqual([c.completed, c.total, c.fetched], [true, 250, 250]);
    assert.equal(Number(f.raw.prepare('SELECT COUNT(*) AS n FROM customer_notes').get()!.n), 1);
  } finally { f.raw.close(); setPancakeTransport(async () => { throw new Error('Transport closed'); }); }
});
