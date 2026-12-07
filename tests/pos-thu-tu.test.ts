import assert from 'node:assert/strict';
import { test } from 'node:test';
import { POS, POS_CHON, POS_GOC, POS_THU_TU, posTheoThuTu } from '../lib/shared/report-model';
import { scopedPos } from '../app/access-store';

// Thứ tự POS ở chỗ chọn theo danh sách cửa hàng Pancake (anh Vũ 07/12/2026); mảng POS, POS_GOC giữ nguyên.
const ORDER = ['sieu-vo-gao', 'oxytetra', 'ho-hap-combo-2', 'bio-nano', 'thuy-san', 'megaroot', 'mgt-apex'];

void test('chỗ chọn POS theo thứ tự Pancake, không đổi mảng POS', () => {
  assert.deepEqual([...POS_THU_TU], ORDER);
  assert.deepEqual(POS_CHON.map((p) => p.id), ORDER);
  assert.deepEqual(POS.map((p) => p.id), ['sieu-vo-gao', 'mgt-apex', 'thuy-san', 'bio-nano', 'megaroot', 'oxytetra', 'ho-hap-combo-2']);
  assert.deepEqual([...POS_GOC], ['sieu-vo-gao', 'mgt-apex', 'thuy-san', 'bio-nano', 'megaroot', 'oxytetra']);
  assert.equal(new Set(POS_CHON.map((p) => p.id)).size, POS.length, 'đủ mọi POS, không trùng');
});

void test('POS được cấp giữ thứ tự Pancake; POS lạ đứng cuối', () => {
  assert.deepEqual(scopedPos({ posIds: ['mgt-apex', 'bio-nano', 'sieu-vo-gao'], team: 'all' }).map((p) => p.id), ['sieu-vo-gao', 'bio-nano', 'mgt-apex']);
  assert.deepEqual(scopedPos({ posIds: null, team: 'all' }).map((p) => p.id), ORDER);
  assert.deepEqual(posTheoThuTu([{ id: 'moi' }, { id: 'megaroot' }, { id: 'oxytetra' }]).map((p) => p.id), ['oxytetra', 'megaroot', 'moi']);
});
