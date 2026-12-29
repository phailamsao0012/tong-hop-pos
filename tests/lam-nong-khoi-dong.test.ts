// Làm nóng Marketing sau khi web khởi động lại (29/12/2026, lib/reports/lam-nong-khoi-dong.ts). Số ảo.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { demoWorld, emptyDb } from './support/d1-sqlite';
import { loginAs, logout } from './support/session';
import { GET } from '../app/api/reports/marketing/route';
import { insertViewLogRows } from '../lib/ops/view-log';
import { MKT_SEED_MAX, marketingSeeds, seedBody } from '../lib/reports/lam-nong-khoi-dong';
import { warmExpired } from '../lib/reports/report-warm';
import { withSegLens } from '../lib/shared/seg-lens';
import { POS } from '../lib/shared/report-model';

const ALL = POS.map((p) => p.id), O = 'https://x', NOW = Date.parse('2026-12-08T09:00:00.000Z');
const dong = (userId: string, phut: number, period: string, pos = '', team = '') => ({ at: new Date(NOW - phut * 60000).toISOString(), userId, kind: 'api' as const, view: '/api/reports/marketing', period, pos, team, dept: '', metric: '', ms: 100, label: '' });

void test('mục làm nóng: kỳ mặc định, rồi kỳ chủ hệ thống và giám đốc vừa xem trong 3 giờ; nhân viên, team con, kỳ dài thì bỏ', async () => {
  const { raw, db } = emptyDb();
  const mac = `${O}/api/reports/marketing?${new URLSearchParams({ start: '2026-12-01', end: '2026-12-08', posIds: ALL.join(','), basis: 'created', stage: 'confirmed', marketingTeamId: '__all' })}`;
  const dau = await marketingSeeds(db, O, NOW);
  assert.deepEqual(dau.map((e) => [e.role, e.url, e.seed]), [['owner', mac, true]], 'chưa có sổ lượt xem');
  assert.equal(warmExpired(dau[0], NOW + 29 * 60000), false);
  assert.equal(warmExpired(dau[0], NOW + 30 * 60000), true, 'không ai mở thì thôi giữ sau 30 phút');
  const chu = await loginAs(raw, 'owner'), gd = await loginAs(raw, 'director'), nv = await loginAs(raw, 'staff');
  logout();
  await insertViewLogRows(db, [dong(nv, 5, '2026-12-08..2026-12-08'), dong(chu, 200, '2026-12-02..2026-12-02'), dong(chu, 6, '2026-12-03..2026-12-03', '', 'sale:t1'), dong(chu, 7, '2026-01-01..2026-12-08'),
    dong(chu, 10, '2026-12-01..2026-12-08'), dong(gd, 20, '2026-12-07..2026-12-07', ALL[1], 'cskh'), dong(chu, 30, '2026-12-06..2026-12-06'), dong(chu, 40, '2026-12-05..2026-12-05')]);
  const l = await marketingSeeds(db, O, NOW), q = (u: string) => new URL(u).searchParams;
  assert.equal(l.length, MKT_SEED_MAX);
  assert.deepEqual(l.map((e) => [e.role, q(e.url).get('start'), q(e.url).get('team')]), [['owner', '2026-12-01', null], ['director', '2026-12-07', 'cskh'], ['owner', '2026-12-06', null]]);
  assert.equal(q(l[1].url).get('posIds'), ALL[1]);
  assert.equal(l[0].at, NOW - 10 * 60000, 'kỳ mặc định có người vừa xem thì giữ theo giờ xem');
});

void test('thân làm nóng giống từng byte với route, cho cả hai vai trò; vai trò khác thì không tính', { timeout: 120000 }, async () => {
  const { raw, db } = await demoWorld(['2026-12-06', '2026-12-07', '2026-12-08'], NOW);
  const mac = (await marketingSeeds(db, O, NOW))[0];
  for (const role of ['owner', 'director'] as const) for (const url of [mac.url, `${mac.url}&team=cskh`]) {
    await loginAs(raw, role);
    const r = await withSegLens(new URL(url), () => GET(new Request(url)));
    logout();
    assert.equal(r.status, 200);
    const chu = await r.text();
    assert.ok(chu.length > 500);
    assert.equal(await seedBody({ url, role }), chu);
  }
  assert.equal(await seedBody({ url: mac.url, role: 'lead' }), null);
  assert.equal(await seedBody({ url: `${O}/api/reports/overview?start=2026-12-01&end=2026-12-08`, role: 'owner' }), null);
});

void test('worker: lượt làm nóng đọc nguồn team trước khi lập khoá bản lưu (web vừa mở, chưa ai gọi API)', () => {
  const src = readFileSync(new URL('../worker.ts', import.meta.url), 'utf8'), w = src.slice(src.indexOf('async function warmOnce('));
  const nguon = w.indexOf('await refreshTeamSource();');
  assert.ok(nguon > 0 && nguon < w.indexOf('cacheKeys(e.role') && nguon < w.indexOf('seedBody(e)'));
});
