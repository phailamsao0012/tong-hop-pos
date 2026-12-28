// Ảnh báo cáo leader/Mentor: bảng cả team thay "Tốt nhất"; trang Vận đơn của ảnh "Báo cáo riêng" đổi tiêu đề (sếp 13/12/2026, hình mẫu). Số ảo.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildMorningReport, morningText, type MorningData } from '../lib/zalo/morning-report';
import { goiPages, VANDON_TITLE } from '../lib/zalo/goi/trang';
import type { GoiReport } from '../lib/zalo/goi/danh-muc';

const base: MorningData = { team: 'Team Demo', dept: 'cskh', today: '2026-12-14', slotHour: '12', days: [], monthNet: 0, goal: null, workingDays: null, people: [], overdue: [], dueToday: [] };

void test('bảng cả team: mọi người theo doanh số, còn thiếu KPI, dòng tổng; thiếu số tháng thì giữ kiểu Tốt nhất', () => {
  const old = buildMorningReport({ ...base, people: [{ name: 'A', net: 5e6, orders: 2 }, { name: 'B', net: 0, orders: 0 }] });
  assert.equal(old.staff, null);
  assert.equal(old.best.length, 1);
  const r = buildMorningReport({ ...base, people: [
    { name: 'B', net: 0, orders: 0, monthNet: 30e6, goal: 50e6 },
    { name: 'A', net: 5e6, orders: 2, monthNet: 90e6, goal: 80e6 },
    { name: 'C', net: 1e6, orders: 1, monthNet: 10e6, goal: null },
  ] });
  assert.deepEqual(r.best, []);
  assert.deepEqual(r.staff!.map((x) => [x.name, x.missing]), [['A', 0], ['C', null], ['B', 20e6]]);
  assert.deepEqual(r.staffTotal, { name: 'Tổng team', net: 6e6, orders: 3, monthNet: 130e6, goal: 130e6, missing: 20e6 });
  const text = morningText(r);
  assert.ok(text.includes('• B: 0 tr · 0 đơn · KPI 30 tr/50 tr, thiếu 20 tr'));
  assert.ok(!text.includes('Cần kèm'));
});

void test('ảnh Báo cáo riêng: trang chỉ có Vận đơn mang tiêu đề "Báo cáo bộ phận Vận đơn", trang khác giữ nguyên', () => {
  const table = (dept: 'sale' | 'vandon', n: number) => ({ dept, kind: 'table' as const, title: dept, head: ['a'], widths: [100], rows: Array.from({ length: n }, () => [{ t: 'x' }]) });
  const r: GoiReport = { kind: 'goi', title: 'MEGATECH · Báo cáo riêng', sub: '', foot: [], blocks: [table('sale', 38), table('vandon', 5)] };
  const pages = goiPages(r);
  assert.equal(pages.length, 2);
  assert.equal(pages[0].title, 'MEGATECH · Báo cáo riêng');
  assert.equal(pages[1].title, VANDON_TITLE);
  assert.equal(goiPages({ ...r, blocks: [table('sale', 2), table('vandon', 2)] })[0].title, 'MEGATECH · Báo cáo riêng');
  assert.equal(goiPages({ ...r, title: 'MEGATECH · Sale', blocks: [table('vandon', 2)] })[0].title, 'MEGATECH · Sale');
});
