// Bộ câu thật cho ô Tìm mọi thứ (đánh giá 06/12/2026, đợt 1): các câu anh và sếp hay hỏi, kèm trang đúng.
// Đạt khi trang đúng nằm trong 3 dòng đầu ≥ 90% và ở dòng đầu ≥ 75%. Câu lệnh (đăng xuất, sáng tối, đổi kỳ) để đợt 3.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findPages } from '../lib/shared/tim-kiem';

/** [câu gõ, trang đúng (một trong các trang)]. */
export const CAU_THAT: [string, string[]][] = [
  ['ai nhận báo cáo', ['giao-viec-bao-cao']],
  ['ai nhan', ['giao-viec-bao-cao']],
  ['người nhận ảnh sếp', ['giao-viec-bao-cao']],
  ['giờ gửi báo cáo zalo', ['giao-viec-bao-cao']],
  ['qr zalo', ['giao-viec-zalo']],
  ['nối zalo', ['giao-viec-zalo']],
  ['danh bạ zalo', ['giao-viec-zalo']],
  ['hoa hồng', ['luong']],
  ['bảng lương', ['luong']],
  ['lương theo dự án', ['luong']],
  ['bậc hoa hồng', ['luong']],
  ['chốt nóng', ['shift']],
  ['trong ngày', ['shift']],
  ['số được chia', ['sale-overview', 'shift', 'sale-kpi']],
  ['data được cấp', ['batches']],
  ['tỉ lệ chốt', ['sale-overview', 'compare']],
  ['tl chốt sale', ['sale-overview', 'compare']],
  ['ty le chot', ['sale-overview', 'compare']],
  ['doanh thu', ['center', 'overview']],
  ['doanh số', ['center', 'overview']],
  ['dt', ['center', 'overview']],
  ['doanh thu tháng', ['monthly', 'center']],
  ['báo cáo cuối tháng', ['monthly']],
  ['bc tháng', ['monthly']],
  ['sao lưu', ['config']],
  ['chia team', ['config']],
  ['thêm pos', ['config']],
  ['phân quyền', ['config']],
  ['tài khoản người dùng', ['config']],
  ['đơn kẹt', ['pipeline']],
  ['vận hành đơn', ['pipeline']],
  ['top sản phẩm', ['products']],
  ['sản phẩm bán chạy', ['products']],
  ['so sánh nhân viên', ['compare']],
  ['so sanh nv', ['compare']],
  ['xếp hạng sale', ['compare', 'sale-overview']],
  ['kpi sale', ['sale-kpi']],
  ['kpi cskh', ['cskh-kpi']],
  ['kpi team', ['giao-viec-kpi']],
  ['nhập chỉ tiêu', ['sale-kpi', 'cskh-kpi', 'giao-viec-kpi']],
  ['chi phí quảng cáo', ['mkt-roas']],
  ['cp ads', ['mkt-roas']],
  ['roas', ['mkt-roas']],
  ['số new marketing', ['marketing']],
  ['tổng quan mkt', ['marketing']],
  ['số về mkt', ['marketing']],
  ['cuộc gọi cskh', ['calls']],
  ['note pancake', ['calls']],
  ['đơn hoàn', ['returns']],
  ['lý do hoàn', ['returns']],
  ['tỉ lệ hoàn', ['returns', 'van-don']],
  ['vận đơn', ['van-don']],
  ['đơn chuyển đi', ['van-don']],
  ['khách lâu chưa mua', ['dormant']],
  ['khách cũ', ['dormant', 'repurchase']],
  ['mua lại', ['repurchase']],
  ['upsell', ['repurchase']],
  ['tìm khách', ['customers', 'customer360']],
  ['hồ sơ khách', ['customers']],
  ['hồ sơ nhân viên', ['person', 'ho-so']],
  ['kỷ lục', ['ho-so']],
  ['tăng trưởng', ['growth']],
  ['tuyển dụng', ['recruit']],
  ['sơ đồ tổ chức', ['org']],
  ['cấp bậc', ['levels']],
  ['nhật ký', ['audit']],
  ['ai đã sửa', ['audit']],
  ['mật khẩu', ['security']],
  ['đổi mật khẩu', ['security']],
  ['giao việc', ['giao-viec']],
  ['họp', ['giao-viec-hop']],
  ['tổng quan sale', ['sale-overview']],
  ['tổng quan cskh', ['cskh-overview']],
  ['điều hành', ['center']],
  ['tổng quan pos', ['overview']],
  ['đơn pancake', ['raw-orders']],
  ['tra mã đơn', ['raw-orders']],
  ['hỏi ai', ['ai-ask']],
  ['doanh thu ngoài hậu tố', ['uncounted']],
  ['team của tôi', ['mentor']],
  ['voucher', ['voucher']],
  ['quét voucher', ['voucher']],
  ['đổi quà', ['voucher']],
  ['phiếu quà tặng', ['voucher']],
];

const all = () => true;

void test('bộ câu thật: trang đúng nằm trong 3 dòng đầu ≥ 90%, dòng đầu ≥ 75%', () => {
  const miss: string[] = [];
  let top1 = 0, top3 = 0;
  for (const [q, want] of CAU_THAT) {
    const views = findPages(q, all, 8).map((h) => h.route.view);
    if (want.includes(views[0])) top1++;
    if (views.slice(0, 3).some((v) => want.includes(v))) top3++;
    else miss.push(`${q} → ${views.slice(0, 3).join(', ') || '(không có)'}`);
  }
  const n = CAU_THAT.length;
  assert.ok(n >= 70, `cần ít nhất 70 câu, có ${n}`);
  assert.ok(top3 / n >= 0.9, `3 dòng đầu ${top3}/${n}; trượt: ${miss.join(' | ')}`);
  assert.ok(top1 / n >= 0.75, `dòng đầu ${top1}/${n}`);
});

void test('tên trang đầy đủ ở menu đều tìm ra ở dòng đầu', () => {
  for (const [q, v] of [['So sánh nhân viên', 'compare'], ['Cuộc gọi CSKH', 'calls'], ['Hồ sơ khách hàng', 'customers'], ['Tăng trưởng nhân viên', 'growth'], ['Giao việc', 'giao-viec']] as const)
    assert.equal(findPages(q, all)[0]?.route.view, v, q);
});

void test('mọi trang trong menu đều có từ hay gọi', async () => {
  const { PAGE_LIST } = await import('../lib/shared/page-list');
  const { PAGE_WORDS } = await import('../lib/shared/tim-kiem');
  assert.deepEqual(PAGE_LIST.filter((p) => !PAGE_WORDS[p.id]?.length).map((p) => p.id), []);
});

void test('bộ 70 câu Đầu não đo 06/12 (vai Chủ hệ thống): trang đúng trong 3 dòng đầu ≥ 90%', async () => {
  const { readFileSync } = await import('node:fs');
  const { canView } = await import('../lib/auth/access');
  const set = JSON.parse(readFileSync(new URL('./tim-kiem-70-cau.json', import.meta.url), 'utf8')) as [string, string][];
  const owner = { role: 'owner' } as Parameters<typeof canView>[0];
  const miss: string[] = [];
  let top3 = 0;
  for (const [q, w] of set) {
    const want = w.split('|');
    const views = findPages(q, (id) => canView(owner, id)).map((h) => h.route.view);
    if (views.slice(0, 3).some((v) => want.includes(v))) top3++;
    else miss.push(q);
  }
  assert.equal(set.length, 70);
  // 4 câu lệnh (sáng tối, đăng xuất, đổi kỳ, tháng trước) chờ đợt 3 nên chưa đạt.
  assert.ok(top3 / set.length >= 0.9, `3 dòng đầu ${top3}/70; trượt: ${miss.join(' | ')}`);
});
