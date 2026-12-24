// 12 luật của voucher giấy (lib/voucher/trang-thai.ts, plan docs/plans/2026-12-24-voucher-giay mục 4). Mã, tên, số điện thoại đều giả.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Kieu } from '@/lib/voucher/nhan-ma';
import { ngayVn, soSdt, tinhTo, tongTo, type Bo, type Don, type DonCoMa, type LoaiViec, type To } from '@/lib/voucher/trang-thai';

const MA = '7K4MPA', bo: Bo = { id: 1, ten: 'Quà A', dau: 'XX-YY', tuKhoa: [], han: '2027-02-15' };
const to = (x: Partial<To> = {}): To => ({ ma: MA, bo: 1, stt: 1, donPhat: null, phatLuc: null, phatBoi: null, sdt: null, boLuc: null, boLyDo: null, ...x });
let so = 0;
const don = (x: Partial<Don> = {}): Don => { so++; return { id: `p:${so}`, pos: 'p', so: String(so), status: 1, tao: `2027-01-${String(1 + so % 28).padStart(2, '0')}T03:00:00`, sdt: '0900000001', ten: 'Khách A', net: 100, nguoi: 'Nhân viên A', giaoLuc: null, ...x }; };
const co = (d: Don, kieu: Kieu = null, coQua = false): DonCoMa => ({ don: d, kieu, coQua });
type Q = Partial<Record<LoaiViec, string>>;
const tinh = (t: To, cac: DonCoMa[], o: { phat?: Don | null; quyet?: Record<string, Q>; homNay?: string; bo?: Bo } = {}) =>
  tinhTo(t, o.bo ?? bo, cac, o.phat ?? null, (_m, d, l) => o.quyet?.[d]?.[l], o.homNay ?? '2027-01-20');
const viec = (r: ReturnType<typeof tinh>) => r.viec.map((v) => `${v.loai}:${v.don.id}`);
const A = (x: Partial<Don> = {}) => don({ id: 'p:A', so: 'A', tao: '2027-01-02T03:00:00', status: 3, ...x });
const B = (x: Partial<Don> = {}) => don({ id: 'p:B', so: 'B', tao: '2027-01-12T03:00:00', status: 1, ...x });
const C = (x: Partial<Don> = {}) => don({ id: 'p:C', so: 'C', tao: '2027-01-15T03:00:00', status: 1, ...x });

void test('tờ chưa có đơn nào là chưa phát', () => {
  const r = tinh(to(), []);
  assert.equal(r.tt, 'chua'); assert.deepEqual(r.viec, []);
});

void test('luật 2: phát ở trang thì mọi đơn khác ghi mã là đổi quà, kể cả đơn không ghi chữ đổi', () => {
  const t = to({ donPhat: 'p:A', sdt: '0900000001' });
  const giu = tinh(t, [co(A())], { phat: A() });
  assert.equal(giu.tt, 'giu'); assert.equal(giu.phatTu, 'trang'); assert.deepEqual(giu.viec, []);
  const r = tinh(t, [co(A()), co(B())], { phat: A() });
  assert.equal(r.tt, 'doi'); assert.equal(r.donDoi?.id, 'p:B'); assert.deepEqual(r.viec, []);
});

void test('luật 2: chưa phát ở trang thì đơn đầu tiên ghi mã mà không nói đổi là đơn phát', () => {
  const r = tinh(to(), [co(A(), 'phat')]);
  assert.equal(r.tt, 'giu'); assert.equal(r.phatTu, 'ghi_chu'); assert.equal(r.donPhat?.id, 'p:A'); assert.deepEqual(r.viec, []);
  assert.equal(tinh(to(), [co(A())]).tt, 'giu');
  const d = tinh(to(), [co(B(), 'doi'), co(A(), 'phat')]);
  assert.equal(d.tt, 'doi'); assert.equal(d.donPhat?.id, 'p:A'); assert.equal(d.donDoi?.id, 'p:B'); assert.deepEqual(d.viec, []);
});

void test('đơn trước chỉ ghi mã trơn, đơn sau đổi quà: hỏi đơn trước là phát hay đã đổi', () => {
  const cac = [co(A()), co(B(), 'doi')];
  const r = tinh(to(), cac);
  assert.equal(r.tt, 'doi'); assert.deepEqual(viec(r), ['khong_ro:p:B']); assert.equal(r.viec[0].donKhac?.id, 'p:A');
  const phat = tinh(to(), cac, { quyet: { 'p:A': { khong_ro: 'phat' } } });
  assert.deepEqual(viec(phat), []); assert.equal(phat.donDoi?.id, 'p:B');
  const doi = tinh(to(), cac, { quyet: { 'p:A': { khong_ro: 'doi' } } });
  assert.equal(doi.donDoi?.id, 'p:A'); assert.deepEqual(viec(doi), ['hai_don:p:B']);
});

void test('ghi chú có cả chữ kèm lẫn chữ đổi: hỏi ngay, chưa khoá mã', () => {
  const r = tinh(to(), [co(A(), 'lan')]);
  assert.equal(r.tt, 'giu'); assert.deepEqual(viec(r), ['khong_ro:p:A']);
  assert.deepEqual(viec(tinh(to(), [co(A(), 'lan')], { quyet: { 'p:A': { khong_ro: 'phat' } } })), []);
  const doi = tinh(to(), [co(A(), 'lan')], { quyet: { 'p:A': { khong_ro: 'doi' } } });
  assert.equal(doi.tt, 'doi'); assert.deepEqual(viec(doi), []);
});

void test('luật 4: tính theo ngày tạo đơn, tới hết 23h59 giờ Việt Nam của ngày hết hạn', () => {
  const t = to({ donPhat: 'p:A' });
  const cuoi = B({ tao: '2027-02-15T16:59:59' }), tre = B({ tao: '2027-02-15T17:00:00' });
  assert.equal(ngayVn(cuoi.tao), '2027-02-15'); assert.equal(ngayVn(tre.tao), '2027-02-16'); assert.equal(ngayVn('2027-02-15T17:00:00Z'), '2027-02-16');
  assert.equal(tinh(t, [co(cuoi, 'doi')], { phat: A(), homNay: '2027-02-20' }).tt, 'doi');
  const r = tinh(t, [co(tre, 'doi')], { phat: A(), homNay: '2027-02-20' });
  assert.equal(r.tt, 'qua_han'); assert.deepEqual(viec(r), ['qua_han:p:B']);
  const cho = tinh(t, [co(tre, 'doi')], { phat: A(), homNay: '2027-02-20', quyet: { 'p:B': { qua_han: 'cho' } } });
  assert.equal(cho.tt, 'doi'); assert.deepEqual(viec(cho), []);
  const khong = tinh(t, [co(tre, 'doi')], { phat: A(), homNay: '2027-02-20', quyet: { 'p:B': { qua_han: 'khong' } } });
  assert.equal(khong.tt, 'qua_han'); assert.deepEqual(viec(khong), ['go_qua:p:B']);
  assert.equal(tinh(t, [], { phat: A(), homNay: '2027-02-15' }).tt, 'giu');
  assert.equal(tinh(t, [], { phat: A(), homNay: '2027-02-16' }).tt, 'qua_han');
});

void test('luật 5: một mã ở hai đơn, đơn tạo trước giữ, đơn sau vào Cần xem', () => {
  const t = to({ donPhat: 'p:A' }), cac = [co(C(), 'doi'), co(B(), 'doi')];
  const r = tinh(t, cac, { phat: A() });
  assert.equal(r.donDoi?.id, 'p:B'); assert.deepEqual(viec(r), ['hai_don:p:C']); assert.equal(r.viec[0].donKhac?.id, 'p:B');
  // Giữ đơn trước: đơn sau bị từ chối, chưa gửi thì nhắc gỡ quà.
  const giuTruoc = tinh(t, cac, { phat: A(), quyet: { 'p:C': { hai_don: 'khong' } } });
  assert.equal(giuTruoc.donDoi?.id, 'p:B'); assert.deepEqual(viec(giuTruoc), ['go_qua:p:C']);
  // Giữ đơn sau.
  const giuSau = tinh(t, cac, { phat: A(), quyet: { 'p:B': { hai_don: 'khong' } } });
  assert.equal(giuSau.donDoi?.id, 'p:C'); assert.deepEqual(viec(giuSau), ['go_qua:p:B']);
  const xem = tinh(t, cac, { phat: A(), quyet: { 'p:C': { hai_don: 'khong', go_qua: 'xem' } } });
  assert.deepEqual(viec(xem), []);
  // Đơn bị từ chối đã gửi đi rồi thì không nhắc gỡ quà nữa.
  assert.deepEqual(viec(tinh(t, [co(C({ status: 2 }), 'doi'), co(B(), 'doi')], { phat: A(), quyet: { 'p:C': { hai_don: 'khong' } } })), []);
});

void test('luật 6: đơn đổi quà huỷ, xoá, hoàn cả đơn thì mã mở lại; hoàn một phần vẫn là đã dùng', () => {
  const t = to({ donPhat: 'p:A' });
  for (const status of [4, 5, 6, 7]) {
    const r = tinh(t, [co(B({ status }), 'doi')], { phat: A() });
    assert.equal(r.tt, 'giu', String(status)); assert.deepEqual(viec(r), ['doi_huy:p:B']);
  }
  const motPhan = tinh(t, [co(B({ status: 15 }), 'doi')], { phat: A() });
  assert.equal(motPhan.tt, 'doi'); assert.deepEqual(viec(motPhan), []);
  assert.deepEqual(viec(tinh(t, [co(B({ status: 6 }), 'doi')], { phat: A(), quyet: { 'p:B': { doi_huy: 'xem' } } })), []);
  // Đơn huỷ rồi khách đổi ở đơn khác: khoá theo đơn mới, không báo gì thêm.
  const lai = tinh(t, [co(B({ status: 6 }), 'doi'), co(C(), 'doi')], { phat: A() });
  assert.equal(lai.donDoi?.id, 'p:C'); assert.deepEqual(viec(lai), []);
});

void test('luật 7: đơn phát hoàn hoặc huỷ thì tờ về lại chưa phát, đơn đó không bao giờ là đơn đổi', () => {
  for (const status of [4, 5, 6, 7]) {
    const r = tinh(to({ donPhat: 'p:A', sdt: '0900000001' }), [co(A({ status }), 'phat')], { phat: A({ status }) });
    assert.equal(r.tt, 'chua', String(status)); assert.deepEqual(r.viec, []);
    assert.equal(tinh(to(), [co(A({ status }), 'phat')]).tt, 'chua');
  }
  // Phát ở trang mà ghi chú của chính đơn đó lỡ viết "đổi": đơn hoàn thì chỉ là tờ về lại, không phải đơn đổi quà bị huỷ.
  const nham = tinh(to({ donPhat: 'p:A' }), [co(A({ status: 5 }), 'doi')], { phat: A({ status: 5 }) }); assert.equal(nham.tt, 'chua'); assert.deepEqual(nham.viec, []);
  // Phát lại cho khách khác ở trang: đơn cũ đã hoàn không bị coi là đơn đổi quà huỷ.
  const lai = tinh(to({ donPhat: 'p:B', sdt: '0900000002' }), [co(A({ status: 5 }), 'phat')], { phat: B({ sdt: '0900000002' }) });
  assert.equal(lai.tt, 'giu'); assert.deepEqual(lai.viec, []);
});

void test('luật 8: khách khác cầm mã đi đổi vẫn ghi nhận và hỏi; không cho thì mã trả về khách cũ', () => {
  const t = to({ donPhat: 'p:A', sdt: '0900000001' }), cac = [co(B({ sdt: '0900000002' }), 'doi')];
  const r = tinh(t, cac, { phat: A() });
  assert.equal(r.tt, 'doi'); assert.deepEqual(viec(r), ['khach_khac:p:B']);
  assert.deepEqual(viec(tinh(t, cac, { phat: A(), quyet: { 'p:B': { khach_khac: 'cho' } } })), []);
  const khong = tinh(t, cac, { phat: A(), quyet: { 'p:B': { khach_khac: 'khong' } } });
  assert.equal(khong.tt, 'giu'); assert.deepEqual(viec(khong), ['go_qua:p:B']);
  // Số viết kiểu 84, có dấu cách; số trên đơn phát đã sửa sau khi phát: vẫn là đúng khách. Thiếu số thì không kết luận.
  assert.equal(soSdt('+84 900 000 001'), '0900000001');
  assert.deepEqual(viec(tinh(t, [co(B({ sdt: '0900000001' }), 'doi')], { phat: A({ sdt: '0900000009' }) })), [], 'số lúc phát đúng khách, đơn phát sửa số sau đó');
  for (const sdt of ['+84 900 000 001', '84900000001', '']) assert.deepEqual(viec(tinh(t, [co(B({ sdt }), 'doi')], { phat: A() })), [], sdt);
  assert.deepEqual(viec(tinh(t, cac, { phat: A({ sdt: '0900000002' }) })), []);
  // Phát bằng ghi chú cũng so khách theo đơn phát.
  assert.deepEqual(viec(tinh(to(), [co(A(), 'phat'), ...cac])), ['khach_khac:p:B']);
});

void test('luật 9: có mã mà đơn chưa ghi quà, chỉ báo khi bộ có từ khoá và đơn chưa gửi', () => {
  const t = to({ donPhat: 'p:A' }), coKhoa = { ...bo, tuKhoa: ['quà a'] };
  assert.deepEqual(viec(tinh(t, [co(B(), 'doi')], { phat: A(), bo: coKhoa })), ['chua_qua:p:B']);
  assert.deepEqual(viec(tinh(t, [co(B(), 'doi', true)], { phat: A(), bo: coKhoa })), []);
  assert.deepEqual(viec(tinh(t, [co(B({ status: 2 }), 'doi')], { phat: A(), bo: coKhoa })), []);
  assert.deepEqual(viec(tinh(t, [co(B(), 'doi')], { phat: A() })), []);
  assert.deepEqual(viec(tinh(t, [co(B(), 'doi')], { phat: A(), bo: coKhoa, quyet: { 'p:B': { chua_qua: 'xem' } } })), []);
});

void test('luật 10: đổi quà bằng tờ chưa ghi là đã phát', () => {
  const r = tinh(to(), [co(B(), 'doi')]);
  assert.equal(r.tt, 'doi'); assert.deepEqual(viec(r), ['chua_phat:p:B']);
  assert.deepEqual(viec(tinh(to(), [co(B(), 'doi')], { quyet: { 'p:B': { chua_phat: 'dung' } } })), []);
  // Không có chữ đổi nhưng đơn đã có quà của bộ này: cũng là đổi quà.
  assert.deepEqual(viec(tinh(to(), [co(B(), null, true)])), ['chua_phat:p:B']);
  // Bấm "Đây là lúc phát" thì đơn đó thành đơn phát.
  assert.equal(tinh(to({ donPhat: 'p:B' }), [co(B(), 'doi')], { phat: B() }).tt, 'giu');
});

void test('luật 12: tờ đã bỏ thì không đổi được, ai còn ghi mã thì báo', () => {
  const t = to({ donPhat: 'p:A', boLuc: '2027-01-10T00:00:00Z' });
  assert.equal(tinh(t, [], { phat: A() }).tt, 'bo');
  const r = tinh(t, [co(B(), 'doi')], { phat: A() });
  assert.equal(r.tt, 'bo'); assert.equal(r.donDoi, null); assert.deepEqual(viec(r), ['da_bo:p:B']);
  assert.deepEqual(viec(tinh(t, [co(B(), 'doi')], { phat: A(), quyet: { 'p:B': { da_bo: 'xem' } } })), []);
});

void test('luật 11 và số tổng: hai tờ đổi trong một đơn là hai tờ đã đổi, một khách', () => {
  const d = B(), a = tinh(to({ donPhat: 'p:A' }), [co(d, 'doi')], { phat: A() });
  const b = tinh(to({ ma: '9QX3TD', stt: 2, donPhat: 'p:C' }), [co(d, 'doi')], { phat: C({ status: 3 }) });
  const giu = tinh(to({ stt: 3, donPhat: 'p:A' }), [], { phat: A() }), chua = tinh(to({ stt: 4 }), []), bo5 = tinh(to({ stt: 5, boLuc: 'x' }), []);
  const het = tinh(to({ stt: 6, donPhat: 'p:A' }), [], { phat: A(), homNay: '2027-03-01' });
  assert.deepEqual(tongTo([a, b, giu, chua, bo5, het]), { tong: 6, chua: 1, giu: 1, doi: 2, quaHan: 1, bo: 1, phat: 4, khachDoi: 1 });
});
