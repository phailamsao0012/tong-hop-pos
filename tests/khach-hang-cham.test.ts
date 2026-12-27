// Sự cố 08/12/2026 (trang Khách hàng 400–600 s/lượt chiếm hết luồng đọc trên PC): gộp lượt trùng, giới hạn 60 s,
// câu nặng chỉ chạy trên 2 luồng đọc và bị cắt khi quá giờ, tắt web không chờ câu đọc dài.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { heavyQuery, isHeavyQuery, singleFlight, withTimeout } from '../lib/shared/heavy-query';
import { HEAVY_LANES, openD1 } from '../pc/d1';

const dir = mkdtempSync(join(tmpdir(), 'kh-cham-'));
process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
let n = 0;
function fresh() {
  const file = join(dir, `t${++n}.sqlite`);
  const db = new DatabaseSync(file);
  db.exec("CREATE TABLE t (id INTEGER PRIMARY KEY, v TEXT); INSERT INTO t (v) VALUES ('a')");
  db.close();
  return file;
}
// Câu đọc chạy vài giây (đếm tới 30 triệu) để giả câu khách hàng chạy lâu.
const SLOW = 'WITH RECURSIVE c(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM c WHERE x<30000000) SELECT count(*) AS n FROM c';

void test('gộp lượt trùng: cùng khoá đang tính thì chỉ chạy một lần; xong thì lượt sau chạy lại', async () => {
  const f = singleFlight<number>();
  let runs = 0;
  const job = () => new Promise<number>((r) => setTimeout(() => r(++runs), 30));
  const [a, b, c] = await Promise.all([f.run('k', job), f.run('k', job), f.run('khac', job)]);
  assert.equal(runs, 2); assert.equal(a, b); assert.notEqual(a, c);
  assert.equal(f.size(), 0);
  await f.run('k', job); assert.equal(runs, 3);
  await assert.rejects(withTimeout(new Promise(() => {}), 20, 'quá giờ'), /quá giờ/);
  assert.equal(await withTimeout(Promise.resolve(5), 20, 'x'), 5);
  assert.equal(isHeavyQuery(), false);
  assert.equal(heavyQuery(() => isHeavyQuery()), true);
  assert.equal(await heavyQuery(async () => { await new Promise((r) => setTimeout(r, 5)); return isHeavyQuery(); }), true);
});

void test('PC: câu nặng chỉ trên 2 luồng, quá giờ trả lỗi ngay; câu thường vẫn chạy ngay; luồng xong câu dở thì chạy tiếp', { timeout: 60000 }, async () => {
  assert.equal(HEAVY_LANES, 2);
  const db = await openD1(fresh(), { readers: 4, heavyTimeoutMs: 800, readerCloseMs: 500 });
  try {
    const t0 = Date.now();
    const slow = [1, 2, 3].map(() => heavyQuery(() => db.prepare(SLOW).first()));
    // Ba câu nặng chiếm tối đa 2 luồng; câu thường đi luồng khác, không phải chờ.
    await new Promise((r) => setTimeout(r, 100));
    assert.deepEqual(await db.prepare('SELECT v FROM t').first(), { v: 'a' });
    assert.ok(Date.now() - t0 < 700, 'câu thường không xếp sau câu nặng');
    for (const p of slow) await assert.rejects(p, /quá 1 giây, đã dừng chờ/);
    assert.ok(Date.now() - t0 < 2000, 'người gọi nhận lỗi sau ~0,8 s, không chờ câu chạy xong');
    assert.equal(db.stats().heavy, 3);
    // Câu dở chạy xong thì luồng nặng nhận câu mới. Từ 27/12/2026 các câu bắn cùng nhịp chia ra cả 2 luồng nặng (trước đó dồn vào một
    // luồng, luồng kia rảnh sẵn), nên phải chờ câu dở trên cả hai luồng chạy xong. Máy chậm thì lâu hơn 6 giây: thử lại tới khi được.
    await new Promise((r) => setTimeout(r, 6000));
    const han = Date.now() + 40000;
    let got: unknown;
    for (;;) {
      try { got = await heavyQuery(() => db.prepare('SELECT count(*) AS n FROM t').first()); break; } catch (e) { if (Date.now() > han) throw e; }
    }
    assert.deepEqual(got, { n: 1 });
  } finally { await db.close(); }
});

void test('PC: tắt web không chờ câu đọc dài (đóng tối đa readerCloseMs rồi dừng hẳn)', { timeout: 60000 }, async () => {
  const db = await openD1(fresh(), { readers: 3, heavyTimeoutMs: 600000, readerCloseMs: 300 });
  const slow = heavyQuery(() => db.prepare(SLOW).first());
  slow.catch(() => {});
  await new Promise((r) => setTimeout(r, 200));
  const t0 = Date.now();
  await db.close();
  assert.ok(Date.now() - t0 < 5000, `đóng trong ${Date.now() - t0} ms`);
  await assert.rejects(slow, /đã dừng/);
});

void test('đếm nhóm khách tính chung một lần: lọc POS / người bán / team ra đúng số câu riêng cũ', async () => {
  const { mock } = await import('node:test');
  const { demoWorld } = await import('./support/d1-sqlite');
  const { loginAs } = await import('./support/session');
  const { POS } = await import('../lib/shared/report-model');
  const { addDays } = await import('../lib/shared/report-time');
  const { buildCustomerStatsMonth } = await import('../lib/reports/customer-stats');
  const { teamFilter } = await import('../lib/teams/team');
  const NOW = Date.parse('2026-11-05T05:00:00Z');
  mock.timers.enable({ apis: ['Date'], now: NOW });
  const { db, raw } = await demoWorld(Array.from({ length: 10 }, (_, i) => addDays('2026-11-05', i - 9)), NOW);
  try {
    for (const p of POS) for (const m of ['2026-10', '2026-11']) await buildCustomerStatsMonth(db, p.id, m);
    await loginAs(raw, 'owner');
    const { GET } = await import('../app/api/reports/customers/route');
    const seller = (await db.prepare('SELECT seller_id AS s FROM customer_stats WHERE seller_id IS NOT NULL GROUP BY seller_id ORDER BY COUNT(*) DESC LIMIT 1').first<{ s: string }>())!.s;
    const two = POS.slice(0, 2).map((p) => p.id);
    const seen: string[] = [];
    const prepare = db.prepare.bind(db);
    db.prepare = ((sql: string) => { seen.push(sql); return prepare(sql); }) as typeof db.prepare;
    for (const [pos, sellerId, team] of [[POS.map((p) => p.id), '', 'all'], [two, '', 'all'], [POS.map((p) => p.id), '', 'sale'], [POS.map((p) => p.id), '', 'cskh'], [POS.map((p) => p.id), seller, 'all']] as const) {
      const qs = `posIds=${pos.join(',')}&group=all&only=groups${sellerId ? `&sellerId=${sellerId}` : ''}${team !== 'all' ? `&team=${team}` : ''}`;
      const res = await GET(new Request(`http://local/api/reports/customers?${qs}`));
      assert.equal(res.status, 200, qs);
      const body = await res.json() as { groups: { total: number; never: number }; segments: { ltvTotal: number } };
      const ref = (await prepare(`SELECT COUNT(*) AS total, SUM(CASE WHEN success_orders=0 THEN 1 ELSE 0 END) AS never, SUM(CASE WHEN success_orders>0 THEN success_net ELSE 0 END) AS ltv
        FROM customer_stats WHERE pos_id IN (${pos.map(() => '?').join(',')})${sellerId ? ' AND seller_id=?' : ''}${teamFilter('seller_id', team)}`).bind(...pos, ...(sellerId ? [sellerId] : [])).first<{ total: number; never: number | null; ltv: number | null }>())!;
      assert.equal(body.groups.total, ref.total, qs);
      assert.equal(body.groups.never, Number(ref.never ?? 0), qs);
      assert.equal(body.segments.ltvTotal, Number(ref.ltv ?? 0), qs);
    }
    assert.ok(seen.filter((s) => /FROM customer_stats GROUP BY pos_id, seller_id/.test(s)).length === 1, 'quét customer_stats đúng một lần cho năm phạm vi');
  } finally { mock.timers.reset(); }
});
