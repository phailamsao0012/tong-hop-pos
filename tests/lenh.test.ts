// Ô Tìm mọi thứ đợt 3 bước 7: nhóm Lệnh.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allLenh, findLenh } from '../lib/shared/lenh';

const owner = { owner: true, teamFree: true, posIds: null };
const staff = { owner: false, teamFree: false, posIds: ['thuy-san'] };
const first = (q: string, ctx = owner) => findLenh(q, ctx)[0]?.lenh.id;

void test('4 câu lệnh của bộ 70 câu ra đúng lệnh ở dòng đầu', () => {
  assert.equal(first('đăng xuất'), 'logout');
  assert.equal(first('tháng trước'), 'ky:lastMonth');
  assert.equal(first('đổi kỳ'), 'ky:today');
  assert.match(first('sáng tối') ?? '', /^theme:/);
});

void test('lệnh khác: trình chiếu, cách tính, tải lại, đồng bộ, chọn POS, bộ phận', () => {
  assert.equal(first('trình chiếu'), 'present');
  assert.equal(first('cách tính'), 'cach-tinh');
  assert.equal(first('tải lại'), 'reload');
  assert.equal(first('đồng bộ ngay'), 'sync');
  assert.equal(first('thủy sản'), 'pos:thuy-san');
  assert.equal(first('bộ phận cskh'), 'team:cskh');
});

void test('đăng xuất và đồng bộ cần Enter lần hai', () => {
  const byId = new Map(allLenh(owner).map((l) => [l.id, l]));
  assert.ok(byId.get('logout')?.confirm);
  assert.ok(byId.get('sync')?.confirm);
  assert.equal(byId.get('reload')?.confirm, undefined);
});

void test('vai không phải chủ hệ thống: không có đồng bộ; bộ phận khoá thì không đổi bộ phận; POS chỉ trong phạm vi', () => {
  const ids = allLenh(staff).map((l) => l.id);
  assert.ok(!ids.includes('sync'));
  assert.ok(!ids.some((id) => id.startsWith('team:')));
  assert.ok(!ids.some((id) => id.startsWith('pos:')), 'chỉ 1 POS thì không cần lệnh chọn POS');
  assert.ok(allLenh({ ...staff, posIds: ['thuy-san', 'bio-nano'] }).every((l) => !l.id.startsWith('pos:') || ['pos:all', 'pos:thuy-san', 'pos:bio-nano'].includes(l.id)));
});

void test('chữ một ký tự không ra lệnh', () => assert.deepEqual(findLenh('t', owner), []));

void test('chữ riêng của lệnh giao diện thắng chữ chung', () => {
  const ctx = { owner: false, teamFree: false, posIds: null };
  for (const [q, id] of [['nền tối', 'theme:dark'], ['chế độ tối', 'theme:dark'], ['dark mode', 'theme:dark'], ['nền sáng', 'theme:light'], ['chế độ sáng', 'theme:light']] as const)
    assert.equal(findLenh(q, ctx)[0]?.lenh.id, id, q);
});
