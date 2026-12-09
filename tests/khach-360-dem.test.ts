// Khách hàng 360 tính một lần ban đêm (07/12/2026, lib/reports/khach-360-dem.ts): số bản đêm (gộp 2 lượt) phải giống hệt câu cũ (4 lượt),
// route ban ngày chỉ đọc bản lưu, không gộp customer_stats, kể cả khi chưa có bản.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { demoWorld } from './support/d1-sqlite';
import { loginAs, logout } from './support/session';
import { customer360Cu } from './support/customer360-cu';
import { POS } from '../lib/shared/report-model';
import { addDays, todayVn } from '../lib/shared/report-time';
import { buildCustomerStatsMonth } from '../lib/reports/customer-stats';
import { customer360 } from '../lib/reports/customer360';
import { khach360DemKey, khach360DemNightly, khach360PosSets, readKhach360Dem } from '../lib/reports/khach-360-dem';

const TODAY = todayVn();
const ALL = POS.map((p) => p.id);
const NIGHT = new Date(`${TODAY}T04:40:00+07:00`);

function recordSql(db: D1Database) {
  const seen: string[] = [];
  const prepare = db.prepare.bind(db);
  db.prepare = ((sql: string) => { seen.push(sql); return prepare(sql); }) as typeof db.prepare;
  return { seen, restore: () => { db.prepare = prepare; } };
}

void test('khoá bản Khách 360: tất cả POS hoặc một POS', () => {
  assert.equal(khach360DemKey(ALL.slice().reverse()), 'all');
  assert.equal(khach360DemKey([ALL[2]]), ALL[2]);
  assert.equal(khach360DemKey(ALL.slice(0, 2)), null);
  assert.equal(khach360DemKey(['khong-co']), null);
  assert.equal(khach360PosSets().length, POS.length + 1);
});

void test('Khách 360: gộp 2 lượt ra đúng số câu cũ; đêm tính đủ bản; route ban ngày chỉ đọc', async () => {
  // Đơn rải 200 ngày để có đủ giai đoạn (mới, mua lại, nguy cơ, ngủ) và khoảng cách mua lại.
  const days = [-200, -150, -120, -95, -80, -70, -45, -30, -20, -10, -3, -1, 0].map((d) => addDays(TODAY, d));
  const { db, raw } = await demoWorld(days, Date.now());
  try {
    const months = [...new Set(days.map((d) => d.slice(0, 7)))];
    for (const p of POS) for (const m of months) await buildCustomerStatsMonth(db, p.id, m);
    for (const posIds of [ALL, [ALL[1]], ALL.slice(0, 3)]) {
      const now = await customer360(db, { posIds }, TODAY);
      const old = await customer360Cu(db, { posIds }, TODAY);
      assert.deepEqual(now, old, `${posIds.length} POS`);
      if (posIds === ALL) {
        assert.ok(old.total.unique > 0 && old.medianGap !== null && old.due.length > 0, 'thế giới ảo phải có khách, trung vị, danh sách gọi lại');
        assert.ok(old.stages.filter((s) => s.n > 0).length >= 4, 'đủ giai đoạn');
      }
    }

    await loginAs(raw, 'owner');
    const { GET } = await import('../app/api/reports/customer360/route');
    const url = (q: string) => new Request(`http://local/api/reports/customer360?${q}`);
    // Chưa có bản: không tính sống.
    let rec = recordSql(db);
    let res = await GET(url(`posIds=${ALL.join(',')}`));
    rec.restore();
    assert.deepEqual(await res.json(), { status: 'missing' });
    assert.deepEqual(rec.seen.filter((s) => s.includes('customer_stats')), []);

    assert.equal(await khach360DemNightly(db, new Date(`${TODAY}T09:00:00+07:00`)), 0, 'ngoài cửa sổ đêm không tính');
    assert.equal(await khach360DemNightly(db, NIGHT, 600000), khach360PosSets().length);
    assert.equal(await khach360DemNightly(db, NIGHT, 600000), 0, 'đã đủ thì lượt sau không tính lại');
    const saved = await readKhach360Dem(db, 'all');
    assert.equal(saved?.day, TODAY);
    assert.deepEqual(saved?.body, JSON.parse(JSON.stringify(await customer360Cu(db, { posIds: ALL }, TODAY))));

    // Route ban ngày: trả bản lưu, không đụng customer_stats.
    rec = recordSql(db);
    res = await GET(url(''));
    rec.restore();
    const body = await res.json() as { status: string; day: string; builtAt: string; total: { unique: number } };
    assert.equal(body.status, 'ok');
    assert.equal(body.day, TODAY);
    assert.ok(body.builtAt && body.total.unique > 0);
    assert.deepEqual(rec.seen.filter((s) => s.includes('customer_stats')), []);
    assert.equal((await GET(url(`posIds=${ALL[3]}`)).then((r) => r.json()) as { status: string }).status, 'ok');
    assert.deepEqual(await (await GET(url(`posIds=${ALL.slice(0, 2).join(',')}`))).json(), { status: 'scope' });
    assert.equal((await GET(url('posIds=khong-co'))).status, 400);
  } finally { logout(); raw.close(); }
});

void test('route Khách 360 không nạp hàm tính', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../app/api/reports/customer360/route.ts', import.meta.url), 'utf8');
  assert.ok(!/customer360\(|lib\/reports\/customer360'/.test(src));
});
