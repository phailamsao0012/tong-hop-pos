// Sổ lượt xem (sổ đêm bước 2, 06/12/2026): lọc đầu vào, ghi gom, gom nhóm cho trang Thói quen xem, xoá dòng quá 180 ngày.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyDb } from './support/d1-sqlite';
import { POS } from '../lib/shared/report-model';
import {
  cleanApiPath, cleanMetric, cleanPeriod, cleanPos, cleanTeam, cleanView, flushViewLog, insertViewLogRows, logView, periodOfParams,
  cleanLabel, pruneViewLog, rowFromBody, viewHabits, type ViewLogRow,
} from '../lib/ops/view-log';
import { demoViewLogRows } from '../lib/demo/view-log-ao';
import { metricCode } from '../app/view-log-client';

const NOW = Date.parse('2026-12-06T05:00:00Z');
const row = (o: Partial<ViewLogRow>): ViewLogRow => ({ at: new Date(NOW - 3600000).toISOString(), userId: 'u1', kind: 'open', view: 'center', period: 'month', pos: '', team: 'all', dept: '', metric: '', ms: 1000, ...o });

void test('lọc đầu vào: chỉ nhận đúng dạng mã, bỏ mọi thứ lạ', () => {
  assert.equal(cleanView('sale-overview'), 'sale-overview');
  assert.equal(cleanView('<script>'), '');
  assert.equal(cleanPeriod('month'), 'month');
  assert.equal(cleanPeriod('lastMonth'), 'lastMonth', 'mã kỳ có chữ hoa (PRESETS)');
  assert.equal(cleanPeriod('2026-12-01..2026-12-06'), '2026-12-01..2026-12-06');
  assert.equal(cleanPeriod('2026-12-06..2026-12-01'), '', 'kỳ ngược bị bỏ');
  assert.equal(cleanPos([POS[1].id, POS[0].id, 'khong-co']), [POS[0].id, POS[1].id].join(','), 'bỏ POS lạ, sắp theo thứ tự chuẩn');
  assert.equal(cleanPos(POS.map((p) => p.id)), '', 'đủ mọi POS = tất cả');
  assert.equal(cleanTeam('sale:abc_1,def-2'), 'sale:abc_1,def-2');
  assert.equal(cleanTeam('khac'), '');
  assert.equal(cleanMetric('doanh-so#click'), 'doanh-so#click');
  assert.equal(cleanMetric('0912345678 nguyen'), '', 'không nhận chữ tự do (tên, SĐT có khoảng trắng)');
  assert.equal(cleanApiPath('/api/reports/center'), '/api/reports/center');
  assert.equal(periodOfParams(new URLSearchParams('start=2026-12-01&end=2026-12-06')), '2026-12-01..2026-12-06');
  assert.equal(metricCode('Tỉ lệ chốt (Đơn New)'), 'ti-le-chot-don-new');
  assert.equal(rowFromBody('u1', { kind: 'nope', view: 'center' }), null);
  const r = rowFromBody('u1', { kind: 'open', view: 'center', filters: { period: 'month', posIds: [], team: 'all', dept: '' }, ms: 1234 }, new Date(NOW));
  assert.equal(r?.ms, 1234);
  assert.equal(r?.period, 'month');
  // Tên thông số tiếng Việt: giữ dấu, gộp khoảng trắng, bỏ ký tự điều khiển và < >, ≤ 60 ký tự; chỉ dòng metric mới có.
  assert.equal(cleanLabel('  Tỷ lệ   chốt\n<b>'), 'Tỷ lệ chốt b');
  assert.equal(cleanLabel('x'.repeat(80)).length, 60);
  assert.equal(rowFromBody('u1', { kind: 'metric', view: 'center', metric: 'ti-le-chot#click', label: 'Tỷ lệ chốt' })?.label, 'Tỷ lệ chốt');
  assert.equal(rowFromBody('u1', { kind: 'open', view: 'center', label: 'Tỷ lệ chốt' })?.label, '');
});

void test('ghi gom: chưa tới hạn thì chưa ghi, ép đẩy thì ghi hết', async () => {
  const { raw, db } = emptyDb();
  for (let i = 0; i < 5; i++) await logView(db, row({ view: 'center' }), NOW);
  const count = () => { try { return (raw.prepare('SELECT COUNT(*) AS n FROM view_log').get() as { n: number }).n; } catch { return 0; } };
  assert.equal(count(), 0, '5 dòng, chưa đủ 1 phút: còn trong hàng chờ');
  await flushViewLog(db, true, NOW);
  assert.equal(count(), 5);
});

void test('gom nhóm cho trang Thói quen xem', async () => {
  const { raw, db } = emptyDb();
  raw.prepare("INSERT INTO users (id,email,name,password_hash,role,disabled,created_at,updated_at) VALUES ('u1','a@x','Người A','x','director',0,'','')").run();
  await insertViewLogRows(db, [
    row({ ms: 1000 }), row({ ms: 3000 }), row({ ms: 2000 }), row({ view: 'marketing', userId: 'u2', ms: 9000 }),
    row({ kind: 'filter', period: 'today', ms: null }),
    row({ kind: 'metric', metric: 'doanh-so#click', ms: null, label: 'Doanh số' }), row({ kind: 'metric', metric: 'doanh-so#seen', ms: null }), row({ kind: 'metric', metric: 'doanh-so#seen', ms: null }),
    ...Array.from({ length: 10 }, (_, i) => row({ kind: 'api', view: '/api/reports/center', ms: (i + 1) * 100 })),
    row({ at: new Date(NOW - 40 * 86400000).toISOString() }), // ngoài 30 ngày
  ]);
  const h = await viewHabits(db, { days: 30, now: NOW });
  const center = h.pages.find((p) => p.view === 'center')!;
  assert.equal(center.opens, 3);
  assert.equal(center.medianMs, 2000);
  assert.equal(h.pages[0].view, 'center', 'trang mở nhiều nhất đứng đầu');
  assert.equal(h.total.opens, 4);
  assert.equal(h.total.api, 10);
  assert.deepEqual(h.metrics.find((m) => m.metric === 'doanh-so'), { view: 'center', metric: 'doanh-so', label: 'Doanh số', clicks: 1, seen: 2 });
  const slow = h.slow.find((s) => s.path === '/api/reports/center')!;
  assert.deepEqual([slow.n, slow.p50, slow.p90, slow.max], [10, 500, 900, 1000]);
  assert.equal(h.users.find((u) => u.id === 'u1')?.name, 'Người A');
  assert.equal(h.filters.find((f) => f.period === 'today')?.n, 1);
  const one = await viewHabits(db, { days: 30, userId: 'u2', now: NOW });
  assert.deepEqual(one.pages.map((p) => p.view), ['marketing'], 'lọc một người');
});

void test('bảng tạo trước khi có cột tên thông số: tự thêm cột, dòng cũ hiện mã', async () => {
  const { raw, db } = emptyDb();
  raw.prepare(`CREATE TABLE view_log (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, user_id TEXT NOT NULL, kind TEXT NOT NULL, view TEXT NOT NULL,
    period TEXT NOT NULL DEFAULT '', pos TEXT NOT NULL DEFAULT '', team TEXT NOT NULL DEFAULT '', dept TEXT NOT NULL DEFAULT '', metric TEXT NOT NULL DEFAULT '', ms INTEGER)`).run();
  raw.prepare("INSERT INTO view_log (at,user_id,kind,view,metric) VALUES (?,?,?,?,?)").run(new Date(NOW - 3600000).toISOString(), 'u1', 'metric', 'center', 'don-new#seen');
  await insertViewLogRows(db, [row({ kind: 'metric', metric: 'roas#click', ms: null, label: 'ROAS' })]);
  const h = await viewHabits(db, { days: 30, now: NOW });
  assert.equal(h.metrics.find((m) => m.metric === 'don-new')?.label, 'don-new');
  assert.equal(h.metrics.find((m) => m.metric === 'roas')?.label, 'ROAS');
});

void test('xoá dòng quá 180 ngày', async () => {
  const { raw, db } = emptyDb();
  await insertViewLogRows(db, [row({}), row({ at: new Date(NOW - 181 * 86400000).toISOString() })]);
  await pruneViewLog(db, NOW);
  assert.equal((raw.prepare('SELECT COUNT(*) AS n FROM view_log').get() as { n: number }).n, 1);
});

void test('dữ liệu ảo: 30 ngày, mọi dòng qua được bộ lọc đầu vào', () => {
  const rows = demoViewLogRows(['u1', 'u2'], NOW);
  assert.ok(rows.length > 200);
  for (const r of rows) {
    assert.ok(Date.parse(r.at) < NOW && Date.parse(r.at) > NOW - 31 * 86400000);
    assert.equal(r.kind === 'api' ? cleanApiPath(r.view) : cleanView(r.view), r.view);
    assert.equal(cleanPeriod(r.period), r.period);
    assert.equal(cleanTeam(r.team), r.team);
    if (r.metric) { assert.equal(cleanMetric(r.metric), r.metric); assert.ok(r.label && cleanLabel(r.label) === r.label, 'thông số ảo có tên tiếng Việt'); }
  }
});
