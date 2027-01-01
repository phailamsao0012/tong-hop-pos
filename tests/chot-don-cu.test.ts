import assert from 'node:assert/strict';
import { test } from 'node:test';
import { demoWorld } from './support/d1-sqlite';
import { loginAs } from './support/session';

// Cột "Chốt đơn cũ" ở bảng CSKH (30/12/2026): Doanh thu + đơn cũ − đơn chốt sau kỳ = tiền theo ngày xác nhận, như Pancake.
void test('đơn tạo hôm qua chốt hôm nay, tạo hôm nay chốt mai, đơn hủy; khớp số theo ngày xác nhận', async () => {
  const { raw, db } = await demoWorld(['2026-10-15', '2026-10-16'], Date.parse('2026-10-17T03:00:00Z'));
  await loginAs(raw, 'owner');
  const { chotDonCu } = await import('../lib/reports/chot-don-cu');
  const { teamFilter } = await import('../lib/teams/team');
  const { CLOSED, NET } = await import('../lib/reports/stats');
  const s = (await db.prepare(`SELECT o.seller_id AS id, o.pos_id AS pos FROM raw_pos_orders o WHERE 1=1${teamFilter('o.seller_id', 'cskh')} LIMIT 1`).first<{ id: string; pos: string }>())!;
  const sale = (await db.prepare(`SELECT o.seller_id AS id FROM raw_pos_orders o WHERE 1=1${teamFilter('o.seller_id', 'sale')} LIMIT 1`).first<{ id: string }>())!;
  const hoi = (posIds = [s.pos]) => chotDonCu(db, { posIds, start: '2026-10-16', end: '2026-10-16' });
  const truoc = await hoi();
  const them = (id: string, tao: string, chot: string, tt: number, net: number, nguoi = s.id) => db.prepare(`INSERT INTO raw_pos_orders (id,pos_id,shop_id,source_order_id,created_at,status_code,seller_id,net_total,first_closed_at,fetched_at)
    VALUES (?,?,'demo',?,?,?,?,?,?,?)`).bind(id, s.pos, id, tao, tt, nguoi, net, chot, chot).run();
  // Giờ UTC: ngày 16/10 giờ VN là 17h 15/10 đến 17h 16/10.
  await them('hom-qua-chot-hom-nay', '2026-10-15T14:00:00', '2026-10-16T02:00:00', 3, 900_000);
  await them('hom-nay-chot-mai', '2026-10-16T14:00:00', '2026-10-17T02:00:00', 1, 400_000);
  await them('huy-6', '2026-10-15T14:00:00', '2026-10-16T02:00:00', 6, 5e6);
  await them('xoa-7', '2026-10-15T14:00:00', '2026-10-16T02:00:00', 7, 5e6);
  await them('cua-sale', '2026-10-15T14:00:00', '2026-10-16T02:00:00', 3, 5e6, sale.id);
  const sau = await hoi();
  assert.deepEqual([sau.tong.cu.orders - truoc.tong.cu.orders, sau.tong.cu.net - truoc.tong.cu.net], [1, 900_000]);
  assert.deepEqual([sau.tong.sau.orders - truoc.tong.sau.orders, sau.tong.sau.net - truoc.tong.sau.net], [1, 400_000]);
  assert.deepEqual(sau.pos[s.pos][s.id], sau.nguoi[s.id], 'một POS thì số theo POS bằng số của người');
  assert.ok(sau.ten[s.id], 'có tên để bảng thêm dòng');
  const tien = async (cot: string) => Number((await db.prepare(`SELECT COALESCE(SUM(${NET}),0) AS n FROM raw_pos_orders WHERE pos_id=? AND first_closed_at IS NOT NULL AND ${cot}>=? AND ${cot}<? AND ${CLOSED} AND seller_id=?`)
    .bind(s.pos, '2026-10-15T17:00:00', '2026-10-16T17:00:00', s.id).first<{ n: number }>())!.n);
  const x = sau.nguoi[s.id];
  assert.equal(await tien('created_at') + x.cu.net - x.sau.net, await tien('first_closed_at'));
});

void test('Khách theo nhân viên: số từng POS cộng lại đúng số của người đó', async () => {
  const { gopNhanVien } = await import('../lib/reports/care-report');
  const d = (assigned_user_id: string, pos_id: string, n: number) => ({ assigned_user_id, pos_id, n, never_noted: 1, over7: 2, over20: 1, noted_today: 3, can: 1, own_o: 4, own_n: 1000 * n });
  const r = gopNhanVien([d('a', 'p1', 5), d('b', 'p1', 9), d('a', 'p2', 7)]);
  assert.deepEqual(r.map((x) => [x.id, x.assigned, x.ownNet, x.neverNoted]), [['a', 12, 12000, 2], ['b', 9, 9000, 1]]);
  assert.deepEqual(r[0].theoPos.map((x) => [x.posId, x.assigned]), [['p2', 7], ['p1', 5]]);
});
