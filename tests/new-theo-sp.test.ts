import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SP_CHUA_RO, closedBySp, leadsBySp, sheetKh, spNewRows, spRowsFit } from '../lib/zalo/new-theo-sp';

// Việc 10 (anh chọn cách a 09/12/2026): số new theo sản phẩm marketer chạy, chia theo chi phí; đơn chốt theo bảng tên chung.

void test('tên sản phẩm trên sheet ra ký hiệu tên chung; không khớp hoặc trống thì Chưa rõ', () => {
  assert.equal(sheetKh('Gentadox'), 'GEN');
  assert.equal(sheetKh('Bio Nano Clean'), 'BEN'); // anh xác nhận Bio-Nano Clean là Bencid
  assert.equal(sheetKh('Bio Nano Shield'), 'GEN'); // tên cũ của Gentadox
  assert.equal(sheetKh('Siêu vỏ gạo'), 'SVG');
  assert.equal(sheetKh(''), SP_CHUA_RO);
  assert.equal(sheetKh(null), SP_CHUA_RO);
  assert.equal(sheetKh('Chiến dịch tháng 12'), SP_CHUA_RO);
});

void test('marketer chạy 1 sản phẩm: cả số new vào sản phẩm đó; nhiều sản phẩm: chia theo chi phí; không có dòng sheet: Chưa rõ', () => {
  const m = leadsBySp(
    [{ marketerId: 'a', leads: 10 }, { marketerId: 'b', leads: 20 }, { marketerId: 'c', leads: 5 }, { marketerId: 'd', leads: 0 }],
    [
      { marketerId: 'a', product: 'Gentadox', cost: 1_000_000 },
      { marketerId: 'b', product: 'Gentadox', cost: 3_000_000 }, { marketerId: 'b', product: 'Siêu vỏ gạo', cost: 1_000_000 },
      { marketerId: 'd', product: 'Siêu vỏ gạo', cost: 500_000 },
    ],
  );
  assert.equal(m.get('GEN')?.leads, 10 + 15);
  assert.equal(m.get('SVG')?.leads, 5);
  assert.equal(m.get(SP_CHUA_RO)?.leads, 5);
  // Chi phí theo sản phẩm cộng cả marketer không có số new.
  assert.equal(m.get('GEN')?.cost, 4_000_000);
  assert.equal(m.get('SVG')?.cost, 1_500_000);
  // Cộng số new theo sản phẩm = cộng số new các marketer.
  assert.equal([...m.values()].reduce((a, x) => a + x.leads, 0), 35);
});

void test('có dòng sheet mà chi phí 0: chia đều; tên không khớp: phần đó vào Chưa rõ', () => {
  const m = leadsBySp([{ marketerId: 'a', leads: 9 }], [
    { marketerId: 'a', product: 'Gentadox', cost: 0 }, { marketerId: 'a', product: 'Megaroot', cost: 0 }, { marketerId: 'a', product: 'Tên lạ', cost: 0 },
  ]);
  assert.equal(m.get('GEN')?.leads, 3);
  assert.equal(m.get('MRT')?.leads, 3);
  assert.equal(m.get(SP_CHUA_RO)?.leads, 3);
});

void test('đơn chốt: mỗi đơn tính một lần cho mỗi món hàng bán; đơn chỉ có quà / món lạ vào Chưa rõ', () => {
  const c = closedBySp([
    { id: '1', kh: 'GEN' }, { id: '1', kh: 'GLU' }, { id: '1', kh: 'GEN' },
    { id: '2', kh: 'GEN' },
    { id: '3', kh: 'QUA' },
    { id: '4', kh: null },
    { id: '5', kh: 'SVG' }, { id: '5', kh: 'XXX' },
  ]);
  assert.deepEqual(Object.fromEntries(c), { GEN: 2, GLU: 1, SVG: 1, [SP_CHUA_RO]: 2 });
});

void test('dòng ảnh: nhiều số new trước, Chưa rõ cuối; quá chỗ thì gộp "sản phẩm khác", tổng không mất', () => {
  const leads = new Map([['GEN', { leads: 25, cost: 4e6 }], ['SVG', { leads: 5, cost: 1e6 }], [SP_CHUA_RO, { leads: 5, cost: 0 }], ['MRT', { leads: 8, cost: 2e6 }]]);
  const closed = new Map([['GEN', 10], ['GLU', 3], [SP_CHUA_RO, 1]]);
  const rows = spNewRows(leads, closed);
  assert.deepEqual(rows.map((r) => r.kh), ['GEN', 'MRT', 'SVG', 'GLU', SP_CHUA_RO]);
  assert.equal(rows.at(-1)?.ten, 'Chưa rõ sản phẩm');
  const fit = spRowsFit(rows, 4);
  assert.deepEqual(fit.map((r) => r.kh), ['GEN', 'MRT', '', SP_CHUA_RO]);
  assert.equal(fit[2].ten, '2 sản phẩm khác');
  const sum = (xs: typeof rows, k: 'leads' | 'closed' | 'cost') => xs.reduce((a, r) => a + r[k], 0);
  for (const k of ['leads', 'closed', 'cost'] as const) assert.equal(sum(fit, k), sum(rows, k));
});

void test('báo cáo sếp: bảng theo sản phẩm cộng đủ số new các marketer; marketer không có dòng sheet vào Chưa rõ; đơn chốt không ít hơn đơn New', async () => {
  const { demoWorld } = await import('./support/d1-sqlite');
  const { loginAs } = await import('./support/session');
  const { raw, db } = await demoWorld(['2026-10-16'], Date.parse('2026-10-17T03:00:00Z'));
  await loginAs(raw, 'owner');
  const { bossReportData } = await import('../lib/zalo/boss-data');
  const first = await bossReportData('2026-10-17', '08', true, Date.parse('2026-10-17T03:00:00Z'), db);
  const people = first.mkt.people.filter((p) => p.leads > 0 && p.id);
  assert.ok(people.length >= 2, 'có ít nhất 2 marketer có số new');
  // Marketer đầu chạy Gentadox + Siêu vỏ gạo (3:1), các người khác không có dòng sheet.
  const [a, ...rest] = people;
  const ins = raw.prepare("INSERT INTO ad_costs (id,day,marketer_id,amount,campaign,created_at,updated_at) VALUES (?,?,?,?,?,'x','x')");
  ins.run('t1', '2026-10-16', a.id!, 3_000_000, 'Gentadox');
  ins.run('t2', '2026-10-16', a.id!, 1_000_000, 'Siêu vỏ gạo');
  ins.run('t3', '2026-10-16', 'sheet:TEN LA', 9_000_000, 'Gentadox'); // tên sheet chưa ghép: không tính
  const d = await bossReportData('2026-10-17', '08', true, Date.parse('2026-10-17T03:00:00Z'), db);
  const rows = d.mkt.bySp!;
  const by = Object.fromEntries(rows.map((r) => [r.kh, r]));
  const sumLeads = rows.reduce((s, r) => s + r.leads, 0), sumPeople = d.mkt.people.reduce((s, p) => s + p.leads, 0);
  assert.ok(Math.abs(sumLeads - sumPeople) < 1e-6, `cộng số new theo sản phẩm (${sumLeads}) = cộng số new các marketer (${sumPeople})`);
  assert.ok(Math.abs(by.GEN.leads - a.leads * 0.75) < 1e-6 && Math.abs((by.SVG?.leads ?? 0) - a.leads * 0.25) < 1e-6, 'chia theo chi phí 3:1');
  assert.equal(by.GEN.cost, 3_000_000, 'chi phí tên sheet chưa ghép không cộng');
  assert.ok(Math.abs(by[SP_CHUA_RO].leads - rest.reduce((s, p) => s + p.leads, 0)) < 1e-6, 'marketer không có dòng sheet vào Chưa rõ');
  assert.equal(rows.at(-1)?.kh, SP_CHUA_RO);
  const sumClosed = rows.reduce((s, r) => s + r.closed, 0), newClosed = d.mkt.people.reduce((s, p) => s + (p.closed ?? 0), 0);
  assert.ok(sumClosed >= newClosed && newClosed > 0, `đơn chốt theo món (${sumClosed}) không ít hơn đơn New (${newClosed}): đơn nhiều món tính từng món`);
  raw.close();
});

void test('so tên sheet không phân biệt hoa thường, dấu, khoảng trắng; Godkill → GKL', () => {
  assert.equal(sheetKh('GENTADOX'), 'GEN');
  assert.equal(sheetKh('gen ta dox'), 'GEN');
  assert.equal(sheetKh('  Gentadox  '), 'GEN');
  assert.equal(sheetKh('sieu vo gao'), 'SVG');
  assert.equal(sheetKh('SIÊU VỎ GẠO'), 'SVG');
  assert.equal(sheetKh('Godkill'), 'GKL');
  assert.equal(sheetKh('GOD KILL'), 'GKL');
});

void test('sheet hôm nay chưa về: dùng sản phẩm ngày gần nhất có chi phí, không cộng chi phí, ghi phần prior', () => {
  const m = leadsBySp(
    [{ marketerId: 'a', leads: 10 }, { marketerId: 'b', leads: 4 }, { marketerId: 'c', leads: 3 }],
    [{ marketerId: 'b', product: 'Megaroot', cost: 1_000_000 }],
    [
      { marketerId: 'a', product: 'Siêu vỏ gạo', cost: 900_000, day: '2026-12-01' }, // cũ hơn, bỏ
      { marketerId: 'a', product: 'Gentadox', cost: 3_000_000, day: '2026-12-05' },
      { marketerId: 'a', product: 'Megaroot', cost: 1_000_000, day: '2026-12-05' },
      { marketerId: 'b', product: 'Gentadox', cost: 5_000_000, day: '2026-12-05' }, // b có dòng hôm nay: bỏ
    ],
  );
  assert.equal(m.get('GEN')?.leads, 7.5);
  assert.equal(m.get('GEN')?.prior, 7.5);
  assert.equal(m.get('GEN')?.cost, 0);
  assert.equal(m.get('MRT')?.leads, 2.5 + 4);
  assert.equal(m.get('MRT')?.prior, 2.5);
  assert.equal(m.get('MRT')?.cost, 1_000_000);
  assert.equal(m.get('SVG'), undefined);
  assert.equal(m.get(SP_CHUA_RO)?.leads, 3);
  const rows = spNewRows(m, new Map());
  assert.equal(rows.find((r) => r.kh === 'GEN')?.prior, 7.5);
  assert.equal(rows.find((r) => r.kh === SP_CHUA_RO)?.prior, undefined);
});
