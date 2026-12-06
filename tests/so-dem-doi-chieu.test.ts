// Đối chiếu đêm của sổ (06/12/2026): đếm lại đơn gốc theo (POS, ngày tạo) và so với stats_daily, mỗi đêm một lần, một dòng app_settings.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { demoWorld } from './support/d1-sqlite';
import { markRevenueReady } from './support/revenue-ready';
import { DOI_CHIEU_KEY, doiChieuSoDem, doiChieuSoDemNightly, readDoiChieuDem } from '../lib/reports/so-dem-doi-chieu';

const DAYS = ['2026-12-01', '2026-12-02', '2026-12-03'];
const NOW = Date.parse('2026-12-04T03:00:00Z');

void test('Đối chiếu đêm: bảng tổng hợp khớp đơn gốc; sửa lệch một ô thì báo đúng POS, ngày', async () => {
  const { raw, db } = await demoWorld(DAYS, NOW);
  try {
    const r = await doiChieuSoDem(db, DAYS[0], DAYS[2], '2026-12-04T19:50:00Z');
    assert.ok(r.raw.orders > 0, 'bộ số ảo có đơn chốt');
    assert.equal(r.ok, true);
    assert.deepEqual(r.stats, r.raw);
    const cell = raw.prepare('SELECT pos_id, day FROM stats_daily WHERE closed_orders>0 ORDER BY day, pos_id LIMIT 1').get() as { pos_id: string; day: string };
    raw.prepare('UPDATE stats_daily SET closed_orders=closed_orders+1 WHERE rowid=(SELECT rowid FROM stats_daily WHERE pos_id=? AND day=? AND closed_orders>0 LIMIT 1)').run(cell.pos_id, cell.day);
    const bad = await doiChieuSoDem(db, DAYS[0], DAYS[2]);
    assert.equal(bad.ok, false);
    assert.deepEqual(bad.lech.map((l) => [l.posId, l.day, l.stats.orders - l.raw.orders]), [[cell.pos_id, cell.day, 1]]);
  } finally { raw.close(); }
});

void test('Đối chiếu đêm: chạy sau 04:20 VN khi bảng đã sẵn, mỗi đêm một lần, trang đọc lại được kết quả', async () => {
  const { raw, db } = await demoWorld(DAYS, NOW);
  try {
    const at = (vn: string) => new Date(`${vn}+07:00`);
    assert.equal(await readDoiChieuDem(db), null);
    assert.equal(await doiChieuSoDemNightly(db, at('2026-12-04T03:00:00')), 0, 'bảng chưa dựng theo ngày tạo đơn thì chưa chạy');
    markRevenueReady(raw);
    assert.equal(await doiChieuSoDemNightly(db, at('2026-12-04T04:15:00')), 0, 'trước 04:20 chưa chạy');
    assert.equal(await doiChieuSoDemNightly(db, at('2026-12-04T09:00:00')), 0, 'ban ngày không chạy');
    assert.ok(await doiChieuSoDemNightly(db, at('2026-12-04T04:30:00')) > 0);
    const saved = await readDoiChieuDem(db);
    assert.equal(saved?.to, '2026-12-03');
    assert.equal(saved?.at, at('2026-12-04T04:30:00').toISOString());
    assert.equal(saved?.ok, true);
    assert.equal(await doiChieuSoDemNightly(db, at('2026-12-04T05:50:00')), 0, 'cùng đêm không chạy lại');
    assert.equal((raw.prepare('SELECT COUNT(*) AS n FROM app_settings WHERE key=?').get(DOI_CHIEU_KEY) as { n: number }).n, 1);
  } finally { raw.close(); }
});

void test('Đối chiếu đêm số khách: đêm đầu dựng tập; lệch trong 7 đêm đầu thì tắt hẳn đường tính sẵn', async () => {
  const { readKhachKyMeta, khachKyCounts } = await import('../lib/reports/khach-ky');
  const { raw, db } = await demoWorld(DAYS, NOW);
  try {
    markRevenueReady(raw);
    const at = (vn: string) => new Date(`${vn}+07:00`);
    assert.ok(await doiChieuSoDemNightly(db, at('2026-12-03T04:30:00')) > 0);
    assert.equal((await readDoiChieuDem(db))?.khach, null, 'đêm đầu chưa có tập để so');
    assert.equal((await readKhachKyMeta(db))?.nights, 1);
    // Đêm sau, không đổi gì: khớp.
    assert.ok(await doiChieuSoDemNightly(db, at('2026-12-04T04:30:00')) > 0);
    assert.equal((await readDoiChieuDem(db))?.khach?.ok, true);
    // Đổi đơn mà không qua đồng bộ (không đánh dấu SĐT): đêm sau thấy lệch và tắt.
    raw.exec("UPDATE raw_pos_orders SET status_code=7 WHERE id IN (SELECT id FROM raw_pos_orders WHERE phone<>'' AND status_code<>7 ORDER BY id LIMIT 3)");
    await doiChieuSoDemNightly(db, at('2026-12-05T04:30:00'));
    const k = (await readDoiChieuDem(db))?.khach;
    assert.equal(k?.ok, false);
    assert.ok(k?.off);
    assert.ok((await readKhachKyMeta(db))?.off);
    assert.equal(await khachKyCounts(db, { posIds: ['bio-nano'], start: '2026-12-01', end: '2026-12-05', team: 'all', plain: true, today: '2026-12-05' }), null, 'đã tắt thì đọc đơn gốc');
  } finally { raw.close(); }
});
