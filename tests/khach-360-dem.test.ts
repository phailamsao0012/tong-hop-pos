// Khách hàng 360 tính một lần ban đêm (07/12/2026, lib/reports/khach-360-dem.ts): số bản đêm (gộp 2 lượt) phải giống hệt câu cũ (4 lượt),
// route ban ngày chỉ đọc bản lưu, không gộp customer_stats, kể cả khi chưa có bản.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { demoWorld, emptyDb } from './support/d1-sqlite';
import { loginAs, logout } from './support/session';
import { customer360Cu } from './support/customer360-cu';
import { POS } from '../lib/shared/report-model';
import { DUE_MAX } from '../lib/shared/due-max';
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
      const { dueTotal, ...now } = await customer360(db, { posIds }, TODAY);
      const old = await customer360Cu(db, { posIds }, TODAY);
      assert.deepEqual(now, old, `${posIds.length} POS`);
      if (now.due.length < DUE_MAX) assert.equal(dueTotal, now.due.length); else assert.ok(dueTotal! >= DUE_MAX);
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
    const { dueTotal, ...luu } = saved!.body as { dueTotal?: number };
    assert.deepEqual(luu, JSON.parse(JSON.stringify(await customer360Cu(db, { posIds: ALL }, TODAY))));
    assert.equal(typeof dueTotal, 'number');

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

void test('route Khách 360 chỉ tính ban ngày khi có phạm vi team, bản cả công ty chỉ đọc bản đêm', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../app/api/reports/customer360/route.ts', import.meta.url), 'utf8');
  assert.deepEqual(src.match(/customer360\([^)]*\)/g), ['customer360(env.DB, { posIds: ids, scope: scope ?? [] }, day)']);
  assert.ok(src.indexOf('customer360(env.DB') > src.indexOf('if (user.teamScope || scope)'));
});

void test('Tới hạn gọi lại: số khách là số thật, danh sách giữ đủ người mua nhiều nhất', async () => {
  const { db, raw } = emptyDb(), P = POS[0].id;
  try {
    const cot = (raw.prepare('PRAGMA table_info(customer_stats)').all() as { name: string; type: string; notnull: number; dflt_value: string | null }[]);
    const them = cot.filter((c) => c.notnull && c.dflt_value === null).map((c) => c.name);
    const cau = (o: Record<string, string | number>) => raw.prepare(`INSERT INTO customer_stats (${Object.keys(o).join(',')}) VALUES (${Object.keys(o).map(() => '?').join(',')})`).run(...Object.values(o));
    const lan = (n: number) => `${addDays(TODAY, -n)}T03:00:00`;
    for (let i = 0; i < DUE_MAX + 45; i++) {
      // Mua hai lần cách 20 ngày, lần cuối 25 ngày trước: hạn đã qua 5 ngày.
      const o: Record<string, string | number> = { id: `k${i}`, pos_id: P, phone: `09${10_000_000 + i}`, name: `Khách ảo ${i}`, orders: 2, success_orders: 2, success_net: 1000 + i, first_success_at: lan(45), last_success_at: lan(25) };
      for (const c of them) o[c] ??= 0;
      cau(o);
    }
    const r = await customer360(db, { posIds: [P] }, TODAY);
    assert.equal(r.dueTotal, DUE_MAX + 45);
    assert.equal(r.due.length, DUE_MAX);
    assert.equal(r.due[0].net, 1000 + DUE_MAX + 44);
    assert.equal(r.due.at(-1)!.net, 1000 + 45);
  } finally { raw.close(); }
});
