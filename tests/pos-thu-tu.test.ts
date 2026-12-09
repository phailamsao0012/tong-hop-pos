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

void test('tên POS giống hệt Pancake; ghép cửa hàng, lệnh bot, Ctrl K nhận cả tên mới lẫn tên cũ', async () => {
  const { matchShops } = await import('../lib/pancake/shop-map');
  const { parsePos } = await import('../lib/bot/bot-parse');
  const { findPos } = await import('../lib/shared/tim-ban-ghi');
  const name = (id: string) => POS.find((p) => p.id === id)!.name;
  assert.deepEqual(ORDER.map(name), ['MGT - GENTADOX', 'MGT - MYCOS SUIS', 'MGT - HÔ HẤP & COMBO 2', 'MGT - DOXY TYLO', 'MGT - THUỶ SẢN', 'MGT - MEGAROOT', 'MGT - APEX']);
  // Cửa hàng ảo đặt tên mới (giống Pancake hiện tại) hoặc tên cũ: vẫn ghép đúng mã POS.
  const now = matchShops([{ id: 'tong', name: 'MGT' }, ...ORDER.map((id, i) => ({ id: `s${i}`, name: name(id) }))]);
  for (const [i, id] of ORDER.entries()) assert.equal(now.get(id)?.id, `s${i}`, id);
  const old = matchShops([{ id: 'a', name: 'Siêu Vô Gạo' }, { id: 'b', name: 'Oxytetra - Megatech' }, { id: 'c', name: 'TEAM GÀ' }, { id: 'm', name: 'MGT' }]);
  assert.equal(old.get('sieu-vo-gao')?.id, 'a'); assert.equal(old.get('oxytetra')?.id, 'b'); assert.equal(old.get('bio-nano')?.id, 'c');
  assert.deepEqual(parsePos(['gentadox', 'mycos', 'svg', 'oxytetra']).posIds, ['sieu-vo-gao', 'oxytetra']);
  const who = { role: 'owner', views: null, posIds: null, team: 'all' } as Parameters<typeof findPos>[1];
  assert.deepEqual(findPos('vô gạo', who).map((h) => [h.id, h.title]), [['sieu-vo-gao', 'MGT - GENTADOX']]);
  assert.deepEqual(findPos('team gà', who).map((h) => h.id), ['bio-nano']);
  assert.deepEqual(findPos('doxy tylo', who).map((h) => h.id), ['bio-nano']);
  assert.equal([...now.values()].some((s) => s.name === 'MGT'), false, 'cửa hàng tổng MGT không ghép vào POS nào');
});
