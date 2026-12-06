import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BO_LOC, BO_LOC_TEN, BO_LOC_TRANG, boLocCua } from '../lib/shared/bo-loc-trang';
import { ROUTES } from '../lib/shared/duong-dan';

void test('mọi trang có đường dẫn đều khai bộ lọc ở hàng Đang xem', () => {
  for (const r of ROUTES) assert.ok(r.view in BO_LOC_TRANG, `thiếu khai bộ lọc cho trang ${r.view}`);
});

void test('chỉ dùng tên bộ lọc đã định, không lặp', () => {
  for (const [view, list] of Object.entries(BO_LOC_TRANG)) {
    assert.equal(new Set(list).size, list.length, `${view} khai trùng bộ lọc`);
    for (const f of list) assert.ok(BO_LOC.includes(f), `${view}: bộ lọc lạ ${f}`);
  }
  for (const f of BO_LOC) assert.ok(BO_LOC_TEN[f]);
});

void test('trang có lọc team hay văn phòng thì cũng có kỳ hoặc POS; trang lạ coi như không lọc', () => {
  for (const [view, list] of Object.entries(BO_LOC_TRANG))
    if (list.includes('team') || list.includes('van-phong')) assert.ok(list.includes('pos'), view);
  assert.deepEqual(boLocCua('khong-co-trang-nay'), []);
  assert.deepEqual(boLocCua('config'), []);
});
