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
    // Câu dở chạy xong thì luồng nặng nhận câu mới.
    await new Promise((r) => setTimeout(r, 6000));
    assert.deepEqual(await heavyQuery(() => db.prepare('SELECT count(*) AS n FROM t').first()), { n: 1 });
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

void test('duyệt khách cũ: 22h30–05h30 giờ VN chạy đủ, ban ngày một lượt nhỏ 2 trang', async () => {
  const { customerWalkPlan } = await import('../lib/pancake/sync');
  const at = (vn: string) => customerWalkPlan(new Date(`2026-12-08T${vn}:00+07:00`));
  for (const t of ['22:30', '23:59', '00:00', '03:00', '05:29']) assert.deepEqual(at(t), { night: true, pages: 12, rounds: Infinity }, t);
  for (const t of ['05:30', '08:00', '10:07', '15:00', '22:29']) assert.deepEqual(at(t), { night: false, pages: 2, rounds: 1 }, t);
});
