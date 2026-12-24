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
// 30 triệu dòng (~3–5 s): đủ trên 1 giây cả khi máy kiểm bận (10 triệu từng ra 972 ms).
const SLOW = 'WITH RECURSIVE c(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM c WHERE x<30000000) SELECT count(*) AS n, ? AS tag FROM c';

void test('A6: câu trên 1 giây ghi log kèm đường dẫn, ms, 200 ký tự SQL; không ghi giá trị bind; câu nhanh không ghi', { timeout: 60000 }, async () => {
  assert.equal(queryOrigin(), '');
  assert.equal(withQueryOrigin('GET /api/x', () => queryOrigin()), 'GET /api/x');
  const line = slowQueryLine({ origin: 'GET /api/a', lane: 'r1', sql: `SELECT  ${'x'.repeat(300)}\n FROM t`, runMs: 1200, waitMs: 30, at: Date.parse('2026-12-09T07:05:09Z') });
  assert.match(line, /^14:05:09 câu chậm 1230 ms \(chờ luồng 30 ms, chạy 1200 ms\) GET \/api\/a r1: SELECT x+$/);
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

void test('A1: số lần cuối trong trình duyệt hết hạn 24 giờ, không lưu nhân sự / lương / tài khoản / hồ sơ khách', async () => {
  const { SNAPSHOT_MAX_AGE_MS, snapshotAllowed } = await import('../app/snapshot-policy');
  assert.equal(SNAPSHOT_MAX_AGE_MS, 24 * 3600000);
  for (const ok of ['/api/reports/overview?start=2026-12-01', '/api/reports/exec', '/api/marketing/analytics?x=1', '/api/reports/customers?only=groups', '/api/sync/pos', '/api/teams?list=1', '/api/employees?team=sale'])
    assert.equal(snapshotAllowed(ok), true, ok);
  for (const no of ['/api/luong/hoa-hong?m=2026-12', '/api/hr/people', '/api/users', '/api/auth/me', '/api/audit', '/api/recruit/x', '/api/reports/staff-profile?id=1', '/api/reports/customer-detail?p=1', '/api/reports/customer360', '/api/ai/ask', '/api/voucher', '/api/voucher/kiem?q=1', 'https://x/api/reports/overview'])
    assert.equal(snapshotAllowed(no), false, no);
  assert.equal(snapshotAllowed('/api/reports/staff-profiles-x'), true, 'chỉ chặn đúng tên đường dẫn');
});

void test('A4: GET báo cáo cùng URL đang chạy dùng chung một request; huỷ một nơi không huỷ nơi khác; xong thì lượt sau gọi lại', async () => {
  const { shareInflight } = await import('../app/inflight-share');
  let calls = 0;
  let release!: () => void;
  const gate = new Promise<void>((r) => { release = r; });
  const s = shareInflight(async (url) => { calls++; await gate; return Response.json({ url, n: calls }); });
  const a = new AbortController();
  const p1 = s.fetch('/api/reports/overview?x=1', null);
  const p2 = s.fetch('/api/reports/overview?x=1', a.signal);
  const p3 = s.fetch('/api/reports/overview?x=2', null);
  assert.equal(calls, 2); assert.equal(s.size(), 2);
  a.abort();
  await assert.rejects(p2, /abort/i);
  release();
  const [r1, r3] = await Promise.all([p1, p3]);
  assert.equal((await r1.json() as { url: string }).url, '/api/reports/overview?x=1');
  assert.equal((await r3.json() as { url: string }).url, '/api/reports/overview?x=2');
  assert.equal(s.size(), 0);
  await (await s.fetch('/api/reports/overview?x=1', null)).json();
  assert.equal(calls, 3);
});
