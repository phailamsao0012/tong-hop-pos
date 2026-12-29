import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ALL_VIEWS, scopeApi, type Access } from '../lib/auth/access';
import { accountsOf, mktScopeLabel, personPick } from '../lib/shared/mkt-person';
import type { MktCskhChot } from '../lib/reports/mkt-cskh-chot';
import { demoWorld } from './support/d1-sqlite';
import { loginAs } from './support/session';

type Report = { summary: { orders: number; net: number; createdOrders: number }; byMarketer: { marketerId: string; orders: number; net: number; createdOrders: number }[]; marketerOptions: { id: string; name: string }[] };

void test('Xem một marketer: tên, team và nhãn phạm vi', () => {
  const people = [{ id: 'a', name: 'NV A MKT' }], teams = [{ id: 't1', name: 'Team Ảo', memberIds: ['a', 'b'] }];
  assert.deepEqual(personPick('a', people, teams), { id: 'a', name: 'NV A MKT', team: { id: 't1', name: 'Team Ảo' } });
  assert.deepEqual(personPick('la', people, teams), { id: 'la', name: '', team: null });
  assert.equal(personPick('__all', people, teams), null);
  assert.equal(mktScopeLabel(null, null), 'Cả bộ phận MKT');
  assert.equal(mktScopeLabel(null, { id: 't1', name: 'Team Ảo' }), 'Cả team Ảo');
  assert.equal(mktScopeLabel(null, { id: '__unassigned', name: 'x' }), 'Người chưa phân team');
  assert.equal(mktScopeLabel({ name: 'NV A MKT' }, { id: 't1', name: 'Team Ảo' }), 'NV A MKT');
  assert.deepEqual(accountsOf('A', [{ id: '1', name: 'A' }, { id: '2', name: 'A' }, { id: '1', name: 'A' }, { id: '', name: 'A' }, { id: '3', name: 'B' }]), ['1', '2']);
  assert.deepEqual(accountsOf('A', undefined), []);
  assert.deepEqual(accountsOf('A', [{ id: '', name: 'A', acc: '9' }, { id: '', name: 'A' }]), ['9'], 'tên theo web nhân sự');
});

void test('Xem một marketer: tổng của trang, khối CSKH chốt và khối số chính bằng đúng dòng của người đó', async () => {
  const { raw } = await demoWorld(['2026-10-15', '2026-10-16'], Date.parse('2026-10-17T03:00:00Z'));
  await loginAs(raw, 'owner');
  const REPORT = (await import('../app/api/reports/marketing/route')).GET, CSKH = (await import('../app/api/reports/marketing/cskh/route')).GET, SO = (await import('../app/api/marketing/analytics/route')).GET;
  const get = async <T>(h: (r: Request) => Promise<Response>, path: string, extra = '') => await (await h(new Request(`http://local${path}?start=2026-10-15&end=2026-10-16&basis=created${extra}`))).json() as T;
  const all = await get<Report>(REPORT, '/api/reports/marketing'), cskhAll = await get<MktCskhChot>(CSKH, '/api/reports/marketing/cskh');
  type So = { current: { cost: number; newNet: number }; people: { id: string; cost: number; newNet: number }[] };
  const soAll = await get<So>(SO, '/api/marketing/analytics');
  const who = [...all.byMarketer].sort((a, b) => b.orders - a.orders)[0];
  assert.ok(who.orders > 0 && who.orders < all.summary.orders, 'dữ liệu ảo có nhiều marketer');
  const q = `&marketerId=${encodeURIComponent(who.marketerId)}`;
  const one = await get<Report>(REPORT, '/api/reports/marketing', q);
  assert.deepEqual([one.summary.orders, one.summary.net, one.summary.createdOrders], [who.orders, who.net, who.createdOrders]);
  const cskh = await get<MktCskhChot>(CSKH, '/api/reports/marketing/cskh', q), row = cskhAll.marketers.find((m) => m.id === who.marketerId)!;
  for (const k of ['orders', 'net', 'cskhOrders', 'cskhNet', 'cskhOrderRate', 'cskhNetRate'] as const) assert.equal(cskh.total![k], row[k], k);
  const so = await get<So>(SO, '/api/marketing/analytics', q), p = soAll.people.find((x) => x.id === who.marketerId)!;
  assert.deepEqual([so.current.cost, so.current.newNet], [p.cost, p.newNet], 'dòng tổng nhóm Chi phí của bảng xếp hạng');
});

void test('Xem một marketer: Leader, Mentor, nhân viên MKT chỉ chọn được người trong phạm vi, máy chủ chặn mã lạ', () => {
  for (const role of ['lead', 'mentor', 'staff'] as const) {
    const a = { role, views: ALL_VIEWS, posIds: null, team: 'all', teamScope: { ids: ['ng_m1'], dept: 'mkt' }, nguoiXem: ['m1'], userId: 'u' } as Access & { userId: string };
    const ask = (id: string) => scopeApi(a, 'GET', new URL(`http://local/api/reports/marketing?start=2026-10-15&end=2026-10-16&marketerId=${id}`));
    assert.ok(ask('m2').blocked, `${role} không xem được người ngoài phạm vi`);
    const ok = ask('m1');
    assert.equal(ok.blocked, undefined, role);
    assert.equal(ok.url.searchParams.get('mscope'), 'ng_m1', role);
  }
});
