// Số MKT (DT chốt, DT New, đơn New) xếp theo ngày TẠO đơn từ 27/11/2026: chữ giải thích trên web không được ghi "theo ngày xác nhận".
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const FILES = ['app/mkt-headline.tsx', 'app/mkt-trend-panel.tsx', 'app/staff-profile.tsx', 'lib/shared/num-detail.ts', 'lib/ops/ad-costs.ts', 'lib/bot/advisor.ts', 'lib/reports/exec-report.ts', 'lib/reports/mkt-orders.ts',
  // Không phải số MKT nhưng cũng xếp theo ngày tạo đơn: khối Số tham chiếu Pancake, định nghĩa gửi Hỏi AI (stats_daily).
  'app/pancake-reference.tsx', 'lib/ai/ai-ask-pack.ts'];

void test('chữ giải thích số MKT ghi theo ngày tạo đơn, không ghi theo ngày xác nhận', () => {
  for (const f of FILES) {
    const s = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
    assert.ok(!/theo ngày xác nhận/i.test(s), `${f} còn ghi "theo ngày xác nhận"`);
    assert.match(s, /theo ngày tạo đơn/i, `${f} phải ghi "theo ngày tạo đơn"`);
  }
});

void test('trang Tăng trưởng và bảng Marketing: riêng dòng số MKT ghi theo ngày tạo đơn', () => {
  const growth = readFileSync(new URL('../app/growth-view.tsx', import.meta.url), 'utf8');
  assert.match(growth, /từng marketer, theo ngày tạo đơn/);
  const view = readFileSync(new URL('../app/marketing-view.tsx', import.meta.url), 'utf8');
  assert.match(view, /DT chốt theo ngày tạo đơn/);
  assert.match(view, /doanh thu tính ROAS theo ngày tạo đơn/);
});

void test('định nghĩa gửi Hỏi AI nói rõ bảng ngày, tuần theo ngày tạo và Giờ vàng theo giờ chia, giờ chốt', () => {
  const s = readFileSync(new URL('../lib/ai/ai-ask-pack.ts', import.meta.url), 'utf8');
  assert.match(s, /số được chia;số đơn đã chia cho nhân viên, tính theo ngày tạo đơn/);
  assert.match(s, /bảng Giờ vàng;số chia theo giờ đơn được chia, doanh thu theo giờ chốt đơn; không so trực tiếp/);
});
