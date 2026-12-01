// Thêm 2 POS (01/12/2026): MGT (cửa hàng khác MGT - APEX) và HÔ HẤP - COMBO 2. Dữ liệu ảo (thế giới demo), không số thật.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { demoWorld } from './support/d1-sqlite';
import { resetSegmentReadyMemo } from '../lib/reports/stats';
import { overviewReport } from '../lib/reports/overview-report';
import { POS } from '../lib/shared/report-model';
import { posIcon } from '../lib/shared/pos-icons';
import { POS_SHORT } from '../lib/shared/pos-short';
import { POS_BEFORE_0112, restoreSavedPos, savedPosValue } from '../lib/shared/pos-saved';

const DAY = '2026-10-03';
const NEW = ['mgt', 'ho-hap-combo-2'];
const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

void test('danh sách POS: 8 POS, mã không trùng, MGT tách khỏi MGT - APEX, đủ màu --pos-1..8 sáng và tối', () => {
  assert.equal(POS.length, 8);
  assert.equal(new Set(POS.map((p) => p.id)).size, POS.length);
  assert.deepEqual(POS.slice(6).map((p) => [p.id, p.name]), [['mgt', 'MGT'], ['ho-hap-combo-2', 'HÔ HẤP - COMBO 2']]);
  assert.equal(POS.find((p) => p.id === 'mgt-apex')?.name, 'MGT - APEX');
  const css = read('app/globals.css');
  for (let i = 1; i <= POS.length; i++) {
    assert.equal(css.match(new RegExp(`--pos-${i}:#[0-9a-f]{6}`, 'g'))?.length, 2, `--pos-${i} có ở cả nền sáng và tối`);
    assert.ok(css.includes(`--color-pos-${i}: var(--pos-${i})`), `--color-pos-${i}`);
  }
  for (const p of POS) assert.ok(POS_SHORT[p.id], `${p.id}: thiếu tên ngắn trong pos-short`);
});

void test('hàng nút POS: 8 nút vẫn một dòng ở 1366 nhờ tên ngắn, tên đủ cho trình đọc màn hình và tooltip', () => {
  // Ước độ rộng (chữ 12,5px đậm vừa ≈ 7,5px / ký tự; mỗi nút thêm viền, lề, biểu tượng 22px, dấu tích ≈ 61px; khe 6px; "POS:" và "Tất cả" ≈ 70px).
  // 1366 − sidebar 15,5rem (248px) − lề trang 2 × 24px = 1070px.
  const width = (names: string[]) => names.reduce((a, n) => a + n.length * 7.5 + 61, 0) + (names.length + 1) * 6 + 70;
  const short = POS.map((p) => posIcon(p.id)?.short ?? p.name);
  assert.ok(width(short) <= 1070, `tên ngắn rộng ${width(short)}px`);
  assert.equal(new Set(short).size, POS.length, 'tên ngắn không trùng (MGT khác APEX)');
  const view = read('app/overview-view.tsx');
  assert.match(view, /className="pn-f">\{p\.name\}<\/span><span className="pn-s" aria-hidden="true">/);
  assert.match(view, /<div className="poschips /);
  const css = read('app/globals.css');
  assert.match(css, /\.poschips \{ container-type: inline-size; \}/);
  assert.match(css, /@container \(max-width: \d+rem\)/);
});

void test('POS đã lưu trong trình duyệt: đủ 6 POS cũ hoặc "all" thành đủ 8 POS; chọn một phần thì giữ nguyên', () => {
  const all = POS.map((p) => p.id);
  assert.deepEqual(restoreSavedPos([...POS_BEFORE_0112], all, true), all, 'khoá cũ lưu đủ 6 POS = Tất cả');
  assert.deepEqual(restoreSavedPos([...POS_BEFORE_0112].reverse(), all, true), all);
  assert.deepEqual(restoreSavedPos([...POS_BEFORE_0112], all), [...POS_BEFORE_0112], 'khoá mới: bỏ chọn 2 POS mới thì giữ nguyên');
  assert.deepEqual(restoreSavedPos('all', all), all);
  assert.deepEqual(restoreSavedPos(null, all), all);
  assert.deepEqual(restoreSavedPos(['khong-co'], all), all);
  assert.deepEqual(restoreSavedPos(['oxytetra', 'mgt-apex'], all), ['mgt-apex', 'oxytetra']);
  assert.deepEqual(restoreSavedPos(['mgt'], all), ['mgt'], 'MGT không kéo theo MGT - APEX');
  assert.deepEqual(restoreSavedPos(POS_BEFORE_0112.slice(0, 5), all, true), POS_BEFORE_0112.slice(0, 5));
  assert.equal(savedPosValue(all, all), 'all');
  assert.deepEqual(savedPosValue(['mgt', 'bio-nano'], all), ['mgt', 'bio-nano']);
  assert.deepEqual(savedPosValue([...POS_BEFORE_0112], all), [...POS_BEFORE_0112]);
});

void test('Tổng quan: tổng công ty = cộng đủ 8 POS; tổng tăng đúng phần 2 POS mới, số từng POS cũ không đổi', async () => {
  resetSegmentReadyMemo();
  const { raw } = await demoWorld([DAY], Date.parse('2026-10-04T03:00:00Z'));
  try {
    const all = await overviewReport({ posIds: POS.map((p) => p.id), start: DAY, end: DAY });
    const rows = all.current.byPos;
    for (const id of NEW) assert.ok((rows.find((r) => r.posId === id)?.closedOrders ?? 0) > 0, `${id}: có đơn chốt ảo`);
    assert.equal(all.current.total.closedNet, rows.reduce((a, r) => a + r.closedNet, 0), 'doanh thu tổng = cộng 8 POS');
    assert.equal(all.current.total.closedOrders, rows.reduce((a, r) => a + r.closedOrders, 0), 'đơn chốt tổng = cộng 8 POS');
    const oldIds = POS.map((p) => p.id).filter((id) => !NEW.includes(id));
    const old = await overviewReport({ posIds: oldIds, start: DAY, end: DAY });
    const added = rows.filter((r) => NEW.includes(r.posId)).reduce((a, r) => a + r.closedNet, 0);
    assert.equal(all.current.total.closedNet - old.current.total.closedNet, added, 'tổng tăng đúng phần của 2 POS mới');
    for (const r of old.current.byPos) {
      const same = rows.find((x) => x.posId === r.posId);
      assert.equal(same?.closedNet, r.closedNet, r.posId);
      assert.equal(same?.closedOrders, r.closedOrders, r.posId);
    }
  } finally { raw.close(); }
});
