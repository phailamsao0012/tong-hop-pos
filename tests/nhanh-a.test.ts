// Nhanh như Pancake, đợt A (anh Vũ duyệt 09/12/2026 "ok plan nhanh như pancake, build và lên web thật").
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { openD1 } from '../pc/d1';
import { queryOrigin, slowQueryLine, withQueryOrigin } from '../lib/shared/query-origin';

const dir = mkdtempSync(join(tmpdir(), 'nhanh-a-'));
process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
let n = 0;
function fresh() {
  const file = join(dir, `t${++n}.sqlite`);
  const db = new DatabaseSync(file);
  db.exec("CREATE TABLE t (id INTEGER PRIMARY KEY, v TEXT); INSERT INTO t (v) VALUES ('a')");
  db.close();
  return file;
}
const SLOW = 'WITH RECURSIVE c(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM c WHERE x<10000000) SELECT count(*) AS n, ? AS tag FROM c';

void test('A6: câu trên 1 giây ghi log kèm đường dẫn, ms, 200 ký tự SQL; không ghi giá trị bind; câu nhanh không ghi', { timeout: 60000 }, async () => {
  assert.equal(queryOrigin(), '');
  assert.equal(withQueryOrigin('GET /api/x', () => queryOrigin()), 'GET /api/x');
  const line = slowQueryLine({ origin: 'GET /api/a', lane: 'r1', sql: `SELECT  ${'x'.repeat(300)}\n FROM t`, runMs: 1200, waitMs: 30 });
  assert.match(line, /^câu chậm 1230 ms \(chạy 1200, chờ 30\) GET \/api\/a r1: SELECT x+$/);
  assert.equal(line.split(': ')[1].length, 200);
  for (const readers of [2, 0]) {
    const lines: string[] = [];
    const db = await openD1(fresh(), { readers, onSlow: (l) => lines.push(l) });
    try {
      const secret = 'khong-duoc-ghi-0900';
      const t0 = Date.now();
      await withQueryOrigin('GET /api/reports/overview', () => db.prepare(SLOW).bind(secret).first());
      const took = Date.now() - t0;
      await db.prepare('SELECT v FROM t WHERE id=?').bind(1).first();
      assert.ok(took >= 1000, `câu thử phải trên 1 giây (${took} ms)`);
      assert.equal(lines.length, 1, `readers=${readers}`);
      assert.match(lines[0], /GET \/api\/reports\/overview/);
      assert.match(lines[0], /WITH RECURSIVE c\(x\)/);
      assert.ok(!lines[0].includes(secret));
    } finally { await db.close(); }
  }
});
