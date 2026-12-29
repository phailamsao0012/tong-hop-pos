// Khung "Lương cơ bản theo KPI" luôn hiện (anh Vũ 29/12/2026: sếp bấm vào một người mà không thấy chỗ này). Chỉ sửa cách hiện, không đổi số.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SuaKpi } from '../app/luong-o-sua';
import type { KpiLuong } from '../lib/luong/hoa-hong-rules';
import { tinhLuongCoBan } from '../lib/luong/muc-luong';

const hien = (kpi: KpiLuong, khoa = false, luu: (k: KpiLuong) => void = () => assert.fail('chỉ mở ra xem thì không được lưu')) => renderToStaticMarkup(React.createElement(SuaKpi, { kpi, dat: null, boPhan: 'sale', khoa, onLuu: luu }));
const TAT: KpiLuong = { xet: 'khong', moc: [{ tu: 0, nhan: 100 }] };

void test('chưa xét KPI: vẫn thấy bảng mức ví dụ (mờ, khoá ô) và nút bật; người chỉ xem thì không có nút', () => {
  const h = hien(TAT);
  assert.match(h, /Đang không xét KPI/); assert.match(h, /Ví dụ, chưa áp dụng/); assert.match(h, /Nhận lương cơ bản/);
  assert.equal(h.match(/>Xét KPI /g)?.length, 3);
  assert.equal(h.match(/<input/g)?.length, 6); assert.equal(h.match(/<input[^>]*disabled/g)?.length, 6);
  assert.doesNotMatch(hien(TAT, true), /<button/);
  // Mức đã lưu từ trước thì hiện đúng mức đó, không hiện ví dụ.
  const cu = hien({ xet: 'khong', moc: [{ tu: 0, nhan: 55 }, { tu: 100, nhan: 100 }] });
  assert.match(cu, /value="55"/); assert.doesNotMatch(cu, /Ví dụ/);
});

void test('đang xét KPI: ô sửa được; mọi mức 100% thì nhắc. Mức mặc định lúc mới bật không đổi tiền ai', () => {
  const h = hien({ xet: 'doanh-so', moc: [{ tu: 0, nhan: 60 }, { tu: 100, nhan: 100 }] });
  assert.match(h, /<select/); assert.doesNotMatch(h, /Đang không xét KPI|Mọi mức đang là 100%/);
  const moiBat: KpiLuong = { xet: 'doanh-so', moc: [{ tu: 0, nhan: 100 }, { tu: 100, nhan: 100 }] };
  assert.match(hien(moiBat), /Mọi mức đang là 100%/);
  for (const thucTe of [0, 40, 100, 130]) assert.equal(tinhLuongCoBan(5_000_000, moiBat, { thucTe, mucTieu: 100, denNay: 100 }).tien, 5_000_000);
});
