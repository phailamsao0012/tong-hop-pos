import assert from 'node:assert/strict';
import { test } from 'node:test';
import { caretAfterGroup, groupMoney } from '../lib/shared/money-input';

void test('groupMoney thêm dấu chấm ngăn hàng nghìn khi gõ số thường', () => {
  assert.equal(groupMoney('1234500000'), '1.234.500.000');
  assert.equal(groupMoney('1.234.5000'), '12.345.000');
  assert.equal(groupMoney('987000000'), '987.000.000');
  assert.equal(groupMoney('500'), '500');
  assert.equal(groupMoney('0'), '0');
  assert.equal(groupMoney('007'), '7');
  assert.equal(groupMoney(''), '');
});

void test('groupMoney để nguyên khi gõ tắt có chữ', () => {
  assert.equal(groupMoney('500tr'), '500tr');
  assert.equal(groupMoney('1,2 tỷ'), '1,2 tỷ');
  assert.equal(groupMoney('450k'), '450k');
});

void test('caretAfterGroup giữ con trỏ sau đúng chữ số vừa gõ', () => {
  // gõ thêm "0" vào cuối "1.000" → "10000", con trỏ ở cuối
  assert.equal(caretAfterGroup('1.0000', 6, groupMoney('1.0000')), '10.000'.length);
  // gõ "5" sau chữ số đầu của "1.000.000" → raw "15.000.000"? raw thực là "15.000.000" (con trỏ 2) → "15.000.000", con trỏ sau "15"
  assert.equal(caretAfterGroup('15.000.000', 2, groupMoney('15.000.000')), 2);
  // xoá dấu chấm trong "1.234.567" ở giữa → raw "1234.567", con trỏ 4 (sau "1234") → "1.234.567", con trỏ sau chữ số thứ 4
  assert.equal(caretAfterGroup('1234.567', 4, groupMoney('1234.567')), 5);
  assert.equal(caretAfterGroup('500tr', 3, '500tr'), 3);
});
