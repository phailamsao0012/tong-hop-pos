// 12 luật của voucher giấy (lib/voucher/trang-thai.ts, plan docs/plans/2026-12-24-voucher-giay mục 4). Mã, tên, số điện thoại đều giả.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Kieu } from '@/lib/voucher/nhan-ma';
import { conSong, daGui, dangHoi, ngayVn, soSdt, tinhTo, tongTo, type Bo, type Don, type DonCoMa, type LoaiViec, type To } from '@/lib/voucher/trang-thai';

const MA = '7K4MPA', bo: Bo = { id: 1, ten: 'Quà A', dau: 'XX-YY', tuKhoa: [], han: '2027-02-15' };
const to = (x: Partial<To> = {}): To => ({ ma: MA, bo: 1, stt: 1, donPhat: null, phatLuc: null, phatBoi: null, sdt: null, boLuc: null, boLyDo: null, ...x });
let so = 0;
const don = (x: Partial<Don> = {}): Don => { so++; return { id: `p:${so}`, pos: 'p', so: String(so), status: 1, tao: `2027-01-${String(1 + so % 28).padStart(2, '0')}T03:00:00`, sdt: '0900000001', ten: 'Khách A', net: 100, nguoi: 'Nhân viên A', giaoLuc: null, ...x }; };
const co = (d: Don, kieu: Kieu = null, coQua = false): DonCoMa => ({ don: d, kieu, coQua });
type Q = Partial<Record<LoaiViec, string>>;
const tinh = (t: To, cac: DonCoMa[], o: { phat?: Don | null; quyet?: Record<string, Q>; giu?: Record<string, string>; homNay?: string; bo?: Bo } = {}) =>
  tinhTo(t, o.bo ?? bo, cac, o.phat ?? null, (_m, d, l) => o.quyet?.[d]?.[l], (_m, d) => o.giu?.[d], o.homNay ?? '2027-01-20');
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
  // Đơn sau của số điện thoại khác: vẫn hỏi đơn trước trước đã, không thì "Cho đổi" xong là một mã hai phần quà mà web im.
  const khac = [co(A()), co(B({ sdt: '0900000002' }), 'doi')]; assert.deepEqual(viec(tinh(to(), khac)), ['khong_ro:p:B']);
  assert.deepEqual(viec(tinh(to(), khac, { quyet: { 'p:A': { khong_ro: 'phat' } } })), ['khach_khac:p:B']);
});

void test('ghi chú chỉ nói "chưa đổi", "không đổi": hỏi, không tự khoá mã cũng không im lặng', () => {
  // Tờ chưa ghi là đã phát.
  const r = tinh(to(), [co(A(), 'khong')]); assert.equal(r.tt, 'giu'); assert.deepEqual(viec(r), ['khong_ro:p:A']); assert.equal(r.viec[0].chuaDoi, true);
  // Tờ đã phát ở trang, hoặc đã phát bằng ghi chú của đơn khác.
  for (const [t, cac, phat] of [[to({ donPhat: 'p:A' }), [co(B(), 'khong')], A()], [to(), [co(A(), 'phat'), co(B(), 'khong')], null]] as const) {
    const x = tinh(t, [...cac], { phat }); assert.equal(x.tt, 'giu'); assert.deepEqual(viec(x), ['kem_hai:p:B']); assert.equal(x.viec[0].chuaDoi, true); assert.equal(x.viec[0].donKhac?.id, 'p:A');
    const thoi = tinh(t, [...cac], { phat, quyet: { 'p:B': { khong_ro: 'phat' } } }); assert.equal(thoi.tt, 'giu'); assert.deepEqual(viec(thoi), []);
    const doi = tinh(t, [...cac], { phat, quyet: { 'p:B': { khong_ro: 'doi' } } }); assert.equal(doi.donDoi?.id, 'p:B'); assert.deepEqual(viec(doi), []);
  }
  assert.equal(tinh(to({ donPhat: 'p:A' }), [co(B(), 'phat')], { phat: A() }).viec[0].chuaDoi, undefined, 'ghi "kèm" thì không phải "chưa đổi"');
  assert.deepEqual(viec(tinh(to({ donPhat: 'p:A' }), [co(B({ status: 6 }), 'khong')], { phat: A() })), [], 'đơn huỷ thì thôi');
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
  const giuTruoc = tinh(t, cac, { phat: A(), quyet: { 'p:C': { hai_don: 'khong' } }, giu: { 'p:C': 'p:B' } });
  assert.equal(giuTruoc.donDoi?.id, 'p:B'); assert.deepEqual(viec(giuTruoc), ['go_qua:p:C']);
  // Giữ đơn sau.
  const giuSau = tinh(t, cac, { phat: A(), quyet: { 'p:B': { hai_don: 'khong' } }, giu: { 'p:B': 'p:C' } });
  assert.equal(giuSau.donDoi?.id, 'p:C'); assert.deepEqual(viec(giuSau), ['go_qua:p:B']);
  // Chưa gửi thì không bấm cho qua được: việc tự hết khi nhân viên xoá mã khỏi ghi chú.
  assert.ok(!dangHoi(giuTruoc.viec[0], 'go_qua', 'p:C')); assert.deepEqual(viec(tinh(t, [co(B(), 'doi')], { phat: A(), quyet: { 'p:C': { hai_don: 'khong' } }, giu: { 'p:C': 'p:B' } })), []);
  // Đơn bị từ chối đã gửi đi rồi: hỏi trong gói có quà không, trả lời câu nào cũng hết việc.
  for (const status of [2, 3, 15, 16]) {
    const gui = (go_qua?: string) => tinh(t, [co(C({ status }), 'doi'), co(B(), 'doi')], { phat: A(), quyet: { 'p:C': { hai_don: 'khong', ...(go_qua ? { go_qua } : {}) } }, giu: { 'p:C': 'p:B' } });
    assert.deepEqual(viec(gui()), ['go_qua:p:C'], String(status)); assert.ok(dangHoi(gui().viec[0], 'go_qua', 'p:C')); for (const x of ['xem', 'co']) { assert.deepEqual(viec(gui(x)), [], x); assert.equal(gui(x).donDoi?.id, 'p:B'); }
  }
  for (const status of [4, 5, 6, 7]) assert.deepEqual(viec(tinh(t, [co(C({ status }), 'doi'), co(B(), 'doi')], { phat: A(), quyet: { 'p:C': { hai_don: 'khong' } }, giu: { 'p:C': 'p:B' } })), [], `đơn bị bỏ đã huỷ hoặc hoàn (${status})`);
});

void test('luật 5: đơn được giữ không còn giữ mã nữa thì xét lại đơn từng bị bỏ, không để mã mở lại im lặng', () => {
  const t = to({ donPhat: 'p:A' }), quyet = { 'p:C': { hai_don: 'khong' } }, giu = { 'p:C': 'p:B' }, D = don({ id: 'p:D', so: 'D', tao: '2027-01-18T03:00:00' });
  for (const status of [4, 5, 6, 7]) {
    const r = tinh(t, [co(B({ status }), 'doi'), co(C(), 'doi')], { phat: A(), quyet, giu }); assert.equal(r.tt, 'doi', String(status)); assert.equal(r.donDoi?.id, 'p:C');
    // Quà có khi đã gỡ ra rồi, nên hỏi "đơn này có quà không". Đơn chưa gửi thì chỉ có nút "có quà"; không tặng nữa thì xoá mã khỏi ghi chú.
    assert.deepEqual(viec(r), ['tinh_lai:p:C']); assert.ok(dangHoi(r.viec[0], 'tinh_lai', 'p:C') && !dangHoi(r.viec[0], 'go_qua', 'p:C') && !dangHoi(r.viec[0], 'tinh_lai', 'p:B'));
    const co_ = tinh(t, [co(B({ status }), 'doi'), co(C(), 'doi')], { phat: A(), quyet: { 'p:C': { hai_don: 'khong', tinh_lai: 'co' } }, giu }); assert.equal(co_.donDoi?.id, 'p:C'); assert.deepEqual(viec(co_), []);
    // Mã lại xuất hiện ở đơn thứ ba: phải hỏi, vì đơn C đã nhận quà.
    const ba = tinh(t, [co(B({ status }), 'doi'), co(C({ status: 3 }), 'doi'), co(D, 'doi')], { phat: A(), quyet, giu }); assert.equal(ba.donDoi?.id, 'p:C'); assert.deepEqual(viec(ba), ['tinh_lai:p:C', 'hai_don:p:D']); assert.ok(dangHoi(ba.viec[0], 'go_qua', 'p:C'), 'đã gửi thì có thêm nút "không có quà"');
  }
  // Đã trả lời "có quà" (lúc xét lại, hoặc lúc hỏi gói đã gửi) thì câu "không tính" cũ hết hẳn: đơn được giữ sống lại là hỏi lại hai đơn, không âm thầm lấy lại mã.
  for (const status of [1, 2, 3]) assert.deepEqual(viec(tinh(t, [co(B({ status }), 'doi'), co(C({ status: 3 }), 'doi')], { phat: A(), quyet: { 'p:C': { hai_don: 'khong', tinh_lai: 'co' } }, giu })), ['hai_don:p:C'], String(status));
  const daCo = tinh(t, [co(B({ status: 6 }), 'doi'), co(C({ status: 3 }), 'doi')], { phat: A(), quyet: { 'p:C': { hai_don: 'khong', go_qua: 'co' } }, giu }); assert.equal(daCo.donDoi?.id, 'p:C'); assert.deepEqual(viec(daCo), []);
  // Ghi chú của đơn được giữ đã xoá mã, hoặc đơn đó bị "Không cho", hoặc hoá ra là lúc phát.
  assert.equal(tinh(t, [co(C(), 'doi')], { phat: A(), quyet, giu }).donDoi?.id, 'p:C');
  for (const x of [{ khach_khac: 'khong' }, { qua_han: 'khong' }, { khong_ro: 'phat' }]) assert.equal(tinh(t, [co(B(), 'doi'), co(C(), 'doi')], { phat: A(), quyet: { ...quyet, 'p:B': x }, giu }).donDoi?.id, 'p:C', JSON.stringify(x));
  // Gói đã gửi mà không có quà thì không xét lại: mã trả về cho khách.
  const go = tinh(t, [co(B({ status: 6 }), 'doi'), co(C({ status: 3 }), 'doi')], { phat: A(), quyet: { 'p:C': { hai_don: 'khong', go_qua: 'xem' } }, giu }); assert.equal(go.tt, 'giu'); assert.deepEqual(viec(go), ['doi_huy:p:B']);
  // Ba đơn: bỏ B giữ C, rồi bỏ C giữ D thì D giữ mã, không hỏi lại B. Hai câu giữ chéo nhau thì không câu nào tính.
  const ba = [co(B(), 'doi'), co(C(), 'doi'), co(D, 'doi')], bo2 = { 'p:B': { hai_don: 'khong' }, 'p:C': { hai_don: 'khong' } };
  const noi = tinh(t, ba, { phat: A(), quyet: bo2, giu: { 'p:B': 'p:C', 'p:C': 'p:D' } }); assert.equal(noi.donDoi?.id, 'p:D'); assert.deepEqual(viec(noi), ['go_qua:p:B', 'go_qua:p:C']);
  assert.deepEqual(viec(tinh(t, ba.slice(0, 2), { phat: A(), quyet: bo2, giu: { 'p:B': 'p:C', 'p:C': 'p:B' } })), ['tinh_lai:p:B', 'hai_don:p:C']);
  // Ghi chú của đơn được giữ sửa lại: thành "kèm", mã trơn, "chưa đổi" thì đơn đó là lúc phát, nên đơn bị bỏ phải xét lại chứ mã không mở im lặng.
  for (const kieu of ['phat', null, 'lan', 'khong'] as const) for (const status of [1, 3]) {
    const r = tinh(to(), [co(B(), kieu), co(C({ status }), 'doi')], { quyet, giu }); assert.equal(r.tt, 'doi', String(kieu)); assert.equal(r.donDoi?.id, 'p:C'); assert.equal(r.donPhat?.id, 'p:B'); assert.ok(viec(r).includes('tinh_lai:p:C'));
    assert.equal(tinh(to(), [co(B(), kieu), co(C({ status }), 'doi')], { quyet: { 'p:C': { hai_don: 'khong', go_qua: 'co' } }, giu }).tt, 'doi', 'trong gói có quà thì mã đã dùng');
    // Bấm giữ đơn nào thì đơn đó là đơn đổi quà, dù ghi chú chỉ có mã hay viết "kèm".
    const chot = tinh(to(), [co(B(), kieu), co(C({ status }), 'doi')], { quyet: { ...quyet, 'p:B': { khong_ro: 'doi' } }, giu }); assert.equal(chot.donDoi?.id, 'p:B', String(kieu)); assert.deepEqual(viec(chot), ['go_qua:p:C']);
  }
  // Giữ đơn sau, rồi đơn sau hoá ra là lúc phát (bấm phát ở trang cho chính đơn đó): đơn trước cũng phải xét lại.
  const phatSau = tinh(to({ donPhat: 'p:C' }), [co(B(), 'doi'), co(C(), null)], { phat: C(), quyet: { 'p:B': { hai_don: 'khong' } }, giu: { 'p:B': 'p:C' } }); assert.equal(phatSau.donDoi?.id, 'p:B'); assert.deepEqual(viec(phatSau), ['tinh_lai:p:B']);
  // Đơn bị bỏ mà sau đó cũng huỷ thì không báo "đơn đổi quà đã huỷ".
  assert.deepEqual(viec(tinh(t, [co(B({ status: 6 }), 'doi'), co(C({ status: 6 }), 'doi')], { phat: A(), quyet, giu })), ['doi_huy:p:B']);
});

void test('đơn tạo sau đơn đã đổi quà không bao giờ là đơn phát; đơn khác cũng ghi "kèm" thì hỏi, không tự khoá mã', () => {
  // Tờ quên ghi lúc phát, đã đổi ở B, đơn C lại ghi mã đó.
  const quyet = { 'p:B': { chua_phat: 'dung' } };
  for (const [kieu, mong] of [['phat', 'hai_don:p:C'], [null, 'hai_don:p:C'], ['lan', 'hai_don:p:C']] as const) { const r = tinh(to(), [co(B(), 'doi'), co(C(), kieu)], { quyet }); assert.equal(r.donDoi?.id, 'p:B', String(kieu)); assert.equal(r.donPhat, null); assert.deepEqual(viec(r), [mong], String(kieu)); }
  // Trả lời thẳng "đơn sau là lúc phát" thì theo câu đó.
  assert.equal(tinh(to(), [co(B(), 'doi'), co(C(), 'phat')], { quyet: { ...quyet, 'p:C': { khong_ro: 'phat' } } }).donPhat?.id, 'p:C');
  // Đơn chép hoặc tách từ đơn phát, còn nguyên chữ "kèm".
  for (const [t, phat] of [[to(), null], [to({ donPhat: 'p:A' }), A()]] as const) {
    const cac = [co(A(), 'phat'), co(B(), 'phat')], r = tinh(t, cac, { phat });
    assert.equal(r.tt, 'giu'); assert.deepEqual(viec(r), ['kem_hai:p:B']); assert.equal(r.viec[0].donKhac?.id, 'p:A');
    const thoi = tinh(t, cac, { phat, quyet: { 'p:B': { khong_ro: 'phat' } } }); assert.equal(thoi.tt, 'giu'); assert.deepEqual(viec(thoi), []);
    const doi = tinh(t, cac, { phat, quyet: { 'p:B': { khong_ro: 'doi' } } }); assert.equal(doi.donDoi?.id, 'p:B'); assert.deepEqual(viec(doi), []);
  }
});

void test('phát ở trang cho đúng đơn đang ghi "đổi": hỏi, trả lời "là đổi quà" thì đơn đó là đơn đổi', () => {
  const t = to({ donPhat: 'p:B' }), cac = [co(B(), 'doi')], r = tinh(t, cac, { phat: B() });
  assert.equal(r.tt, 'giu'); assert.deepEqual(viec(r), ['khong_ro:p:B']); assert.equal(r.viec[0].donKhac, null);
  assert.deepEqual(viec(tinh(t, cac, { phat: B(), quyet: { 'p:B': { khong_ro: 'phat' } } })), []);
  const doi = tinh(t, cac, { phat: B(), quyet: { 'p:B': { khong_ro: 'doi' } } }); assert.equal(doi.tt, 'doi'); assert.equal(doi.donDoi?.id, 'p:B'); assert.equal(doi.donPhat, null);
  for (const kieu of ['phat', null, 'lan'] as const) assert.deepEqual(viec(tinh(t, [co(B(), kieu)], { phat: B() })), [], String(kieu));
});

void test('nút từ màn hình cũ: chỉ nhận khi việc đó còn đang hỏi đúng đơn đó', () => {
  const t = to({ donPhat: 'p:A', sdt: '0900000001' }), cac = [co(B(), 'doi'), co(C({ sdt: '0900000002' }), 'doi')];
  const [v] = tinh(t, cac, { phat: A() }).viec; assert.equal(v.loai, 'hai_don');
  assert.ok(dangHoi(v, 'hai_don', 'p:B') && dangHoi(v, 'hai_don', 'p:C')); assert.ok(!dangHoi(v, 'hai_don', 'p:A') && !dangHoi(v, 'khach_khac', 'p:C') && !dangHoi(v, 'khong_ro', 'p:C'));
  // Đã bỏ B: đơn C chỉ còn việc "khách khác", bấm "Giữ đơn trước" từ màn hình cũ không được nhận.
  const [k] = tinh(t, cac, { phat: A(), quyet: { 'p:B': { hai_don: 'khong', go_qua: 'xem' } } }).viec; assert.equal(k.loai, 'khach_khac'); assert.ok(!dangHoi(k, 'hai_don', 'p:C')); assert.ok(dangHoi(k, 'khach_khac', 'p:C') && !dangHoi(k, 'khach_khac', 'p:A'));
  // "Đơn trước là lúc phát" hỏi về đơn trước, không phải đơn đang đứng tên việc.
  const [m] = tinh(to(), [co(A()), co(B(), 'doi')]).viec; assert.equal(m.loai, 'khong_ro'); assert.ok(dangHoi(m, 'khong_ro', 'p:A') && !dangHoi(m, 'khong_ro', 'p:B'));
  const [c] = tinh(to(), [co(B(), 'doi')]).viec; assert.equal(c.loai, 'chua_phat'); assert.ok(dangHoi(c, 'khong_ro', 'p:B') && dangHoi(c, 'chua_phat', 'p:B'));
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
  // Đơn "kèm" bị huỷ rồi tờ bỏ sang gói tạo sớm hơn: không có ai đổi quà nên không báo. Đơn ghi mã trơn tạo sau đơn phát thì vẫn báo.
  assert.deepEqual(viec(tinh(t, [co(B({ status: 6 }), 'phat')], { phat: A() })), []);
  assert.deepEqual(viec(tinh(t, [co(B({ status: 6 }))], { phat: A() })), ['doi_huy:p:B']);
  // Tờ chưa hề ghi là đã phát mà đơn ghi "đổi" huỷ: tờ vẫn là chưa phát, nhưng vẫn báo để khỏi bỏ sót.
  const chua = tinh(to(), [co(B({ status: 6 }), 'doi')]); assert.equal(chua.tt, 'chua'); assert.deepEqual(viec(chua), ['doi_huy:p:B']);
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
  const phat = tinh(to(), [co(B(), 'doi')], { quyet: { 'p:B': { khong_ro: 'phat' } } }); assert.equal(phat.tt, 'giu'); assert.equal(phat.donPhat?.id, 'p:B'); assert.deepEqual(viec(phat), []);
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

void test('mô phỏng 4.000 mã: bấm nút nào ở Cần xem thì việc đó cũng hết, và không còn đơn mang quà nào mà mã vẫn dùng được', () => {
  let hat = 20261224; const chon = <T>(ds: readonly T[]): T => { hat = (hat * 1103515245 + 12345) % 2147483648; return ds[Math.floor((hat / 2147483648) * ds.length)]; };
  const NUT: Partial<Record<LoaiViec, readonly string[]>> = { hai_don: ['truoc', 'sau'], khong_ro: ['phat', 'doi'], kem_hai: ['phat', 'doi'], khach_khac: ['cho', 'khong'], qua_han: ['cho', 'khong'], chua_phat: ['dung', 'phat'], go_qua: ['xem', 'co'] };
  for (let n = 0; n < 4000; n++) {
    const dem = chon([1, 2, 3]), cac = Array.from({ length: dem }, (_, i) => co(don({ id: `p:${i + 1}`, so: String(i + 1), tao: `2027-01-${10 + i}T03:00:00`, status: chon([1, 2, 3, 6]), sdt: chon(['0900000001', '0900000002']) }), chon(['doi', 'phat', 'lan', 'khong', null] as const)));
    let t = to(chon([{}, { donPhat: 'p:A', sdt: '0900000001' }, { donPhat: 'p:1', sdt: '0900000001' }])); const quyet: Record<string, Q> = {}, giu: Record<string, string> = {}, vet: string[] = [];
    const xem = () => tinh(t, cac, { phat: t.donPhat ? cac.find((c) => c.don.id === t.donPhat)?.don ?? A() : null, quyet, giu });
    for (let vong = 0; vong < 3; vong++) {
      let r = xem();
      for (let i = 0; r.viec.length; i++, r = xem()) {
        const v = chon(r.viec), gui = daGui(v.don), nut = v.loai === 'tinh_lai' ? chon(gui ? ['co', 'xem'] : ['co', 'xoa']) : v.loai === 'go_qua' && !gui ? 'xoa' : chon(NUT[v.loai] ?? ['xem']); vet.push(`${v.loai}:${v.don.id}=${nut}`); assert.ok(i < 18, `bấm mãi không hết: ${vet.join(' ')}`);
        // Đơn chưa gửi mà không tặng nữa: nhân viên xoá mã khỏi ghi chú, lượt kéo đơn bỏ dòng và các câu đã bấm của đơn đó (moc-dong-bo.ts).
        if (nut === 'xoa') { assert.ok(!r.viec.some((x) => dangHoi(x, 'go_qua', v.don.id)), 'không có nút cho qua'); cac.splice(cac.findIndex((c) => c.don.id === v.don.id), 1); delete quyet[v.don.id]; delete giu[v.don.id]; continue; }
        // Như quyetViec: "giữ đơn trước" là bỏ đơn sau và nhớ đơn được giữ.
        const loai = v.loai === 'kem_hai' || (v.loai === 'chua_phat' && nut === 'phat') ? 'khong_ro' : v.loai === 'tinh_lai' && nut === 'xem' ? 'go_qua' : v.loai, d = (v.loai === 'hai_don' && nut === 'sau') || (v.loai === 'khong_ro' && v.donKhac) ? v.donKhac!.id : v.don.id;
        assert.ok(r.viec.some((x) => dangHoi(x, loai, d)), vet.join(' ')); (quyet[d] ??= {})[loai] = loai === 'hai_don' ? 'khong' : nut; if (loai === 'hai_don') delete quyet[d].tinh_lai;
        if (loai === 'hai_don') { const h = r.viec.find((x) => dangHoi(x, loai, d))!, kia = h.don.id === d ? h.donKhac!.id : h.don.id; giu[d] = kia; delete quyet[kia]?.hai_don; (quyet[kia] ??= {}).khong_ro = 'doi'; }
        if (loai === 'khong_ro' && nut === 'doi' && t.donPhat === d) t = to();
        assert.ok(!xem().viec.some((x) => x.loai === v.loai && x.don.id === v.don.id && x.donKhac?.id === v.donKhac?.id), `bấm rồi mà việc còn nguyên: ${vet.join(' ')}`);
      }
      for (const { don: d } of cac) {
        const q = quyet[d.id] ?? {}; if (q.hai_don !== 'khong' || q.tinh_lai === 'co' || !conSong(d) || q.go_qua === 'xem' || q.khong_ro === 'phat' || q.khach_khac === 'khong' || q.qua_han === 'khong' || d.id === r.donDoi?.id || d.id === r.donPhat?.id) continue;
        let k = giu[d.id]; for (let i = 0; i < 4 && quyet[k]?.hai_don === 'khong'; i++) k = giu[k];
        assert.ok(k === r.donDoi?.id, `đơn ${d.id} bị bỏ vì giữ đơn ${k}, mà đơn đổi quà giờ là ${r.donDoi?.id}: ${vet.join(' ')}`);
      }
      if (!cac.length) break;
      const c = chon(cac);
      // Đơn đổi trạng thái, hoặc ghi chú sửa thành nghĩa khác: các câu đã bấm của đơn đó bỏ đi (moc-dong-bo.ts).
      if (chon([0, 1])) { c.don = { ...c.don, status: chon([1, 2, 3, 5, 6]) }; vet.push(`${c.don.id}->${c.don.status}`); }
      else { c.kieu = chon(['doi', 'phat', 'lan', 'khong', null] as const); delete quyet[c.don.id]; delete giu[c.don.id]; vet.push(`${c.don.id} ghi ${c.kieu}`); }
    }
  }
});
