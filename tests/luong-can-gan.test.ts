// Khung "Cần gán" đầu bảng Lương (29/12/2026). Tên ảo.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canGan } from '../lib/luong/can-gan';

void test('cần gán: chỉ người có đơn mà thiếu văn phòng hoặc nhóm; người chưa có đơn chỉ đếm', () => {
  const r = canGan([
    { ten: 'NV D', vanPhong: null, coChe: 'sale-ga', chuaCoDon: false }, { ten: 'NV A', vanPhong: 'hn', coChe: null, chuaCoDon: false },
    { ten: 'NV B', vanPhong: 'tn', coChe: 'cskh-ga', chuaCoDon: false }, { ten: 'NV C', vanPhong: null, coChe: null, chuaCoDon: true },
  ]);
  assert.deepEqual(r.list.map((x) => [x.r.ten, x.thieuVanPhong, x.thieuNhom]), [['NV A', false, true], ['NV D', true, false]]);
  assert.equal(r.chuaCoDon, 1);
  assert.deepEqual(canGan([]), { list: [], chuaCoDon: 0 });
});
