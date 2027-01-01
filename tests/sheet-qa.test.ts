// Chi phí team QA ở sheet riêng (danh mục sếp 01/01/2027, việc 2): mỗi sheet giữ riêng dòng của mình, trùng thì báo, không cộng. Số ảo.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyDb } from './support/d1-sqlite';
import { checkSheetKey, ingestSheet, newSheetKey, type SheetPayload } from '../lib/ops/sheet-costs';
import { sheetCostScript } from '../lib/ops/sheet-cost-script';

// Một kho cho cả tệp: lib chỉ tạo bảng một lần mỗi tiến trình.
const { raw } = emptyDb();
const DAU = ['Ngày', 'Trang', 'Sản phẩm', 'Chi phí QC Tổng', 'SĐT', 'Đơn', 'DT'];
const gui = (id: string, dong: string[][], them: Partial<SheetPayload> = {}) => ingestSheet({ file: { id, name: id }, tabs: [{ name: 'CPQC Daily', values: [DAU, ...dong] }], ...them });
const d = (ngay: string, ai: string, sp: string, tien: string) => [`${ngay}/12/2026`, ai, sp, tien, '2', '1', '900.000'];

void test('hai sheet không xoá dòng của nhau; dòng trùng của sheet QA để riêng, báo, sửa xong tự nhận lại', async () => {
  for (const [u, n] of [['m1', 'An Ảo MKT'], ['q1', 'Bình Ảo MKT']]) raw.prepare("INSERT INTO pos_users (id,pos_id,user_id,name,is_active,fetched_at) VALUES (?,'bio-nano',?,?,1,'x')").run(u, u, n);
  const tong = () => Object.fromEntries((raw.prepare('SELECT source, SUM(amount) AS n, COUNT(*) AS c FROM ad_costs GROUP BY source ORDER BY source').all() as { source: string; n: number; c: number }[]).map((r) => [r.source, [r.n, r.c]]));
  const QA = { kiemTrung: true };
  await gui('chinh', [d('05', 'An Ảo MKT', 'Gentadox', '1.000.000'), d('06', 'An Ảo MKT', 'Gentadox', '2.000.000')]);
  const qa = [d('05', 'An Ảo MKT', 'gentadox', '700.000'), d('05', 'An Ảo MKT', 'Bencid', '300.000'), d('05', 'Bình Ảo MKT', 'Gentadox', '400.000')];
  const r = await gui('qa', qa, QA);
  assert.deepEqual([r.rows, r.trung], [2, 1]);
  assert.match(r.problems[0], /1 dòng trùng sheet khác, chưa cộng: 05\/12 An Ảo MKT gentadox\./);
  assert.deepEqual(tong(), { 'sheet:chinh': [3_000_000, 2], 'sheet:qa': [700_000, 2] });
  assert.equal((raw.prepare("SELECT COUNT(*) AS n FROM sheet_mkt_stats WHERE source='sheet:qa'").get() as { n: number }).n, 2, 'SĐT, đơn của dòng trùng cũng không cộng');
  // Sheet chính gửi lại, bỏ dòng ngày 05: chỉ dòng của nó đổi; lượt QA sau nhận dòng trước đây bị trùng.
  await gui('chinh', [d('06', 'An Ảo MKT', 'Gentadox', '2.000.000')]);
  assert.deepEqual(tong(), { 'sheet:chinh': [2_000_000, 1], 'sheet:qa': [700_000, 2] });
  await gui('qa', qa, QA);
  assert.deepEqual(tong(), { 'sheet:chinh': [2_000_000, 1], 'sheet:qa': [1_400_000, 3] });
  // QA chỉ còn dòng trùng thì tiền cũ của QA rút hết, không kẹt lại; sheet trống (đang tải) thì giữ nguyên.
  await gui('qa', [d('06', 'An Ảo MKT', 'Gentadox', '9.000.000')], QA);
  assert.deepEqual(tong(), { 'sheet:chinh': [2_000_000, 1] });
  await gui('chinh', []);
  assert.deepEqual(tong(), { 'sheet:chinh': [2_000_000, 1] });
});

void test('mã nối sheet QA tách khỏi mã sheet chính; script sheet chính không đổi', async () => {
  const chinh = await newSheetKey('x'), qa = await newSheetKey('x', 'qa');
  assert.deepEqual([await checkSheetKey(chinh), await checkSheetKey(qa)], [true, true]);
  const qa2 = await newSheetKey('x', 'qa');
  assert.deepEqual([await checkSheetKey(chinh), await checkSheetKey(qa), await checkSheetKey(qa2)], [true, false, true]);
  assert.doesNotMatch(sheetCostScript('https://a.test/api', 'k'), /kiemTrung/);
  assert.match(sheetCostScript('https://a.test/api', 'k', true), /payload: JSON\.stringify\(\{[^\n]*kiemTrung: true, tabs: tabs \}\)/);
});
