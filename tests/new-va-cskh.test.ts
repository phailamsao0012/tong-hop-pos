// Khối "New và CSKH" (Marketing) và "Từ Marketing và Tự upsell" (CSKH), anh Vũ 30/12/2026: hai trang phải khớp nhau cùng kỳ, cùng bộ lọc.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { demoWorld } from './support/d1-sqlite';
import { loginAs } from './support/session';
import type { MktCskhChot } from '../lib/reports/mkt-cskh-chot';
import type { SoCskh } from '../lib/reports/so-cskh';
import { POS } from '../lib/shared/report-model';

const ky = { start: '2026-10-15', end: '2026-10-16' };
const xin = async <T>(route: { GET: (r: Request) => Promise<Response> }, path: string, p: Record<string, string>) => {
  const r = await route.GET(new Request(`http://local${path}?${new URLSearchParams({ ...ky, ...p })}`));
  assert.equal(r.status, 200); return await r.json() as T;
};

void test('CSKH ở trang Marketing khớp "Từ Marketing" ở trang CSKH: đơn, doanh thu (trừ hủy sau chốt) và số', async () => {
  const { raw } = await demoWorld(['2026-10-15', '2026-10-16'], Date.parse('2026-10-17T03:00:00Z'));
  await loginAs(raw, 'owner');
  const MKT = await import('../app/api/reports/marketing/cskh/route'), PHEU = await import('../app/api/reports/marketing/route'), CSKH = await import('../app/api/reports/overview/route');
  // Ép có đơn hủy sau khi CSKH chốt, để chênh lệch do hủy luôn được thử.
  const don = raw.prepare(`SELECT o.id FROM raw_pos_orders o JOIN pos_users m ON m.user_id=o.marketer_id AND m.name LIKE '% MKT' JOIN pos_users s ON s.user_id=o.seller_id AND s.name LIKE '% CSKH'
    WHERE o.first_confirmed_at IS NOT NULL AND o.status_code NOT IN (0,17,7,6) ORDER BY o.id LIMIT 2`).all() as { id: string }[];
  assert.equal(don.length, 2);
  for (const d of don) raw.prepare('UPDATE raw_pos_orders SET status_code=6 WHERE id=?').run(d.id);
  const dem = raw.prepare(`SELECT COUNT(DISTINCT TRIM(phone)) AS n FROM raw_pos_orders WHERE created_at>='2026-10-14T17:00:00' AND created_at<'2026-10-16T17:00:00' AND status_code<>7 AND TRIM(phone)<>''
    AND seller_id IN (SELECT user_id FROM pos_users WHERE name LIKE '% CSKH')`);
  let huy = 0, coDon = 0;
  for (const pos of ['', ...POS.map((x) => x.id)]) {
    const loc: Record<string, string> = pos ? { posIds: pos } : {};
    const mkt = await xin<MktCskhChot>(MKT, '/api/reports/marketing/cskh', loc);
    const cskh = await xin<{ origins: { marketerId: string; closedOrders: number; closedNet: number }[] }>(CSKH, '/api/reports/overview', { ...loc, team: 'cskh', groupBy: 'day', compare: 'none' });
    const tu = cskh.origins.filter((r) => r.marketerId);
    assert.deepEqual([mkt.total!.cskhOrders - mkt.cskhHuy.orders, mkt.total!.cskhNet - mkt.cskhHuy.net], [tu.reduce((a, r) => a + r.closedOrders, 0), tu.reduce((a, r) => a + r.closedNet, 0)], pos || 'mọi cửa hàng');
    const { so } = await xin<{ so: SoCskh }>(CSKH, '/api/reports/overview', { ...loc, team: 'cskh', soNguon: '1' });
    assert.equal(mkt.so!.cskh, so.tuMkt, `số ${pos}`);
    assert.equal(so.tuMkt + so.tuUp - so.chung, so.tong);
    assert.ok(so.chung >= 0 && mkt.so!.chung >= 0 && mkt.so!.chung <= Math.min(mkt.so!.moi, mkt.so!.cskh));
    // New = đúng "Số về" của trang.
    const trang = await xin<{ byMarketer: { marketerId: string }[] }>(PHEU, '/api/reports/marketing', { ...loc, basis: 'created', stage: 'confirmed' });
    const an = await (await import('../lib/reports/mkt-analytics')).mktAnalytics({ posIds: pos ? [pos] : POS.map((x) => x.id), ...ky });
    assert.equal(mkt.so!.moi, an.current.phones, 'số New = Số về');
    huy += mkt.cskhHuy.orders; coDon += mkt.total!.cskhOrders;
    if (!pos) {
      assert.equal(so.tong, Number((dem.get() as { n: number }).n));
      const m = trang.byMarketer[0].marketerId, mot = await xin<MktCskhChot>(MKT, '/api/reports/marketing/cskh', { marketerId: m });
      const cuaNguoi = cskh.origins.find((r) => r.marketerId === m);
      assert.equal(mot.total!.cskhOrders - mot.cskhHuy.orders, cuaNguoi?.closedOrders ?? 0, 'một marketer');
    }
  }
  assert.ok(huy >= 2 && coDon > huy);
});

void test('Số của CSKH: chỉ chủ hệ thống và giám đốc nhận được; bộ phận khác hỏi thì không có', async () => {
  const { raw } = await demoWorld(['2026-10-16'], Date.parse('2026-10-17T03:00:00Z'));
  const MKT = await import('../app/api/reports/marketing/cskh/route'), CSKH = await import('../app/api/reports/overview/route');
  for (const [vai, thay] of [['owner', true], ['director', true], ['lead', false]] as const) {
    await loginAs(raw, vai);
    const a = await xin<{ so: SoCskh | null }>(CSKH, '/api/reports/overview', { team: 'cskh', soNguon: '1' }), b = await xin<MktCskhChot>(MKT, '/api/reports/marketing/cskh', {});
    assert.deepEqual([a.so !== null, b.so !== null], [thay, thay], vai);
    if (thay) assert.ok(b.total!.cskhOrders > 0);
  }
  await loginAs(raw, 'owner');
  assert.equal((await xin<{ so: SoCskh | null }>(CSKH, '/api/reports/overview', { team: 'sale', soNguon: '1' })).so, null);
});
