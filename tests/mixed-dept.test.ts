import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hasMixedDept } from '../lib/shared/mixed-dept';

void test('cột Bộ phận chỉ hiện khi trộn từ 2 bộ phận', () => {
  assert.equal(hasMixedDept([]), false);
  assert.equal(hasMixedDept([{ department: 'CSKH' }, { department: 'CSKH' }, { department: null }]), false, 'ai cũng CSKH');
  assert.equal(hasMixedDept([{ department: 'CSKH' }, { department: ' cskh ' }]), false, 'khác hoa thường / khoảng trắng vẫn là một');
  assert.equal(hasMixedDept([{ department: 'Sale' }, { department: 'CSKH' }]), true);
});
