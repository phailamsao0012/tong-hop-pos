// Số được chia / tỉ lệ chốt data theo NGÀY TẠO đơn (plan việc tồn 04/12/2026 phần C). Chạy báo cáo thật trên D1 giả (node:sqlite), số ảo.
// Đơn tạo 29/09, giao sale 01/10 phải tính vào "Số được chia" ngày 29/09, không làm tăng số chia ngày 01/10.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { demoWorld } from './support/d1-sqlite';
import { rebuildStats, resetSegmentReadyMemo, SEGMENT_READY_KEY, SEGMENT_READY_VALUE } from '../lib/reports/stats';
import { teamSubquery } from '../lib/teams/team';
import { overviewReport } from '../lib/reports/overview-report';
import type { DatabaseSync } from 'node:sqlite';

const D29 = '2026-09-29', D30 = '2026-09-30', D01 = '2026-10-01';

async function world() {
  resetSegmentReadyMemo();
  const { raw, db } = await demoWorld([D29, D30, D01], Date.parse('2026-10-02T03:00:00Z'));
  const seller = raw.prepare(`SELECT seller_id AS id, pos_id AS pos FROM raw_pos_orders WHERE seller_id IN ${teamSubquery('sale')} LIMIT 1`).get() as { id: string; pos: string } | undefined;
  assert.ok(seller, 'thế giới demo có người bán thuộc Sale');
  return { raw, db, seller };
}
/** Đơn ảo tạo 29/09 10:00 VN, giao sale 01/10 09:00 VN; closed = đã chốt (Đã xác nhận) hay còn Mới. */
function addLateAssigned(raw: DatabaseSync, seller: { id: string; pos: string }, id: string, closed: boolean) {
  raw.prepare(`INSERT INTO raw_pos_orders (id,pos_id,shop_id,source_order_id,fetched_at,created_at,first_closed_at,first_confirmed_at,seller_assigned_at,
    seller_id,marketer_id,tags_json,status_code,current_total,total_discount,net_total,shipping_fee,cod,phone)
    VALUES (?,?,'demo',?,'2026-10-02T00:00:00','2026-09-29T03:00:00',?,?,'2026-10-01T02:00:00',?,NULL,'[]',?,100000,0,100000,0,100000,'0900000001')`)
    .run(id, seller.pos, id, closed ? '2026-10-01T03:00:00' : null, closed ? '2026-10-01T03:00:00' : null, seller.id, closed ? 1 : 0);
}
const assignedOf = (raw: DatabaseSync, pos: string, seller: string, day: string) =>
  raw.prepare('SELECT COALESCE(SUM(assigned_orders),0) AS a, COALESCE(SUM(assigned_closed_orders),0) AS c FROM stats_daily WHERE pos_id=? AND seller_id=? AND day=?').get(pos, seller, day) as { a: number; c: number };

void test('đơn tạo ngày D, giao sale ngày D+2: số được chia tính vào ngày D, bảng tính sẵn = đọc đơn gốc', async () => {
  const { raw, db, seller } = await world();
  try {
    const dirty = new Map([[seller.pos, new Set([D29, D30, D01])]]);
    await rebuildStats(db, dirty);
    const b29 = assignedOf(raw, seller.pos, seller.id, D29), b01 = assignedOf(raw, seller.pos, seller.id, D01);
    addLateAssigned(raw, seller, 'test-assign-late-1', true);
    addLateAssigned(raw, seller, 'test-assign-late-2', false);
    await rebuildStats(db, dirty);
    const a29 = assignedOf(raw, seller.pos, seller.id, D29), a01 = assignedOf(raw, seller.pos, seller.id, D01);
    assert.equal(Number(a29.a) - Number(b29.a), 2, 'hai đơn tạo 29/09 vào số chia 29/09');
    assert.equal(Number(a29.c) - Number(b29.c), 1, 'một đơn đã chốt vào số chia đã chốt 29/09');
    assert.deepEqual([Number(a01.a), Number(a01.c)], [Number(b01.a), Number(b01.c)], 'ngày giao 01/10 không đổi');
    // Đọc đơn gốc (bảng chưa sẵn sàng) và đọc bảng tính sẵn ra cùng số chia mỗi ngày.
    const rawRead = await overviewReport({ posIds: [seller.pos], start: D29, end: D01 });
    raw.prepare('INSERT INTO app_settings(key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(SEGMENT_READY_KEY, SEGMENT_READY_VALUE, D01);
    resetSegmentReadyMemo();
    const stored = await overviewReport({ posIds: [seller.pos], start: D29, end: D01 });
    const bySeries = (r: typeof rawRead) => r.current.series.map((s) => [s.bucket, s.posId, s.assignedOrders, s.assignedClosedOrders]).sort((a, b) => String(a[0]).localeCompare(String(b[0])) || String(a[1]).localeCompare(String(b[1])));
    assert.deepEqual(bySeries(stored), bySeries(rawRead));
    assert.equal(stored.current.total.assignedOrders, rawRead.current.total.assignedOrders);
  } finally { resetSegmentReadyMemo(); raw.close(); }
});

void test('tỉ lệ chốt data (÷ số được chia) không vượt 100% ở mọi dòng', async () => {
  const { raw, db, seller } = await world();
  try {
    addLateAssigned(raw, seller, 'test-assign-late-3', true);
    await rebuildStats(db, new Map([[seller.pos, new Set([D29, D30, D01])]]));
    const r = await overviewReport({ posIds: [], start: D29, end: D01 });
    const t = r.current.total;
    assert.ok((t.assignedOrders ?? 0) > 0);
    for (const row of [t, ...r.current.byPos, ...r.current.byEmployee, ...r.current.series])
      assert.ok((row.assignedClosedOrders ?? 0) <= (row.assignedOrders ?? 0), JSON.stringify([row.assignedClosedOrders, row.assignedOrders]));
  } finally { resetSegmentReadyMemo(); raw.close(); }
});
