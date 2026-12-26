// Số của trang Voucher và các nút trên trang (lib/voucher/so-lieu.ts, thao-tac.ts). Mã, tên, số điện thoại đều giả.
import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { SAI_10_PHUT, SAI_MOT_NGAY, SO_10_PHUT, xoaHanThu } from '../lib/voucher/han-thu';
import { huyPhat, kiemMa, phatTo, quyetViec, suaBo } from '../lib/voucher/thao-tac';
import { trangVoucher, xemBo, type GuiQuyet, type TrangVoucher, type ViecXem } from '../lib/voucher/so-lieu';
import { du, HAN, ma, NAY, nguoi, P, Q, voucherThu } from './support/voucher-thu';

const CHU = nguoi('owner'), GD = nguoi('director'), NV = nguoi('staff'), KHAC = '0900000002';
async function dung(t: TestContext, tuKhoa?: [string[], string[]]) {
  const f = await voucherThu(tuKhoa);
  t.after(() => f.raw.close());
  const trang = async (u = CHU, now = NAY) => { const r = await trangVoucher(f.db, u, now); assert.equal(r.bat, true); return r as TrangVoucher; };
  const bam = async (v: ViecXem, nhan: string, u = CHU) => { const n = v.nut.find((x) => x.nhan === nhan); assert.ok(n, `không có nút ${nhan}: ${v.nut.map((x) => x.nhan).join(', ')}`); const r = await quyetViec(f.db, u, n.gui, NAY); assert.equal(r.body.ok, true, r.body.error); return n.gui; };
  const tt = (x: TrangVoucher, khoa: string) => x.to.find((k) => k.khoa === khoa)?.tt;
  return { ...f, trang, bam, tt, tieuDe: async (u = CHU) => (await trang(u)).can.map((v) => v.tieuDe) };
}

void test('chưa nạp mã hoặc đang tắt thì trang báo tắt, tra mã không lỗi', async (t) => {
  const f = await dung(t);
  f.raw.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('voucher_v1','{\"on\":false}','x')").run();
  assert.deepEqual(await trangVoucher(f.db, CHU, NAY), { bat: false });
  assert.equal((await kiemMa(f.db, CHU, ma(1, 1), NAY)).tieuDe, 'Chưa có mã voucher nào');
  assert.equal((await phatTo(f.db, CHU, { ma: ma(1, 1), don: '1' }, NAY)).body.ok, false);
});

void test('số tổng khớp danh sách tờ, khớp tổng các loại quà; một đơn đổi hai mã chỉ cộng tiền một lần', async (t) => {
  const f = await dung(t);
  const a = f.don(1, { ngay: '2027-01-02', status: 3 }), a2 = f.don(2, { ngay: '2027-01-03', status: 3 }), doi = f.don(3, { ngay: '2027-01-12', tien: 700 });
  f.phat(1, 1, a); f.phat(2, 1, a2); f.ghi(ma(1, 1), doi, `đổi ${du(1, 1)} và ${du(2, 1)}`); f.ghi(ma(2, 1), doi, `đổi ${du(1, 1)} và ${du(2, 1)}`);
  const b = f.don(4, { ngay: '2027-01-04', status: 3, sdt: KHAC }); f.ghi(ma(1, 2), b, `kèm ${ma(1, 2)}`);
  // Đơn đổi quà bị huỷ: tiền không tính, tờ về lại khách đang giữ.
  const huy = f.don(5, { ngay: '2027-01-15', status: 6, sdt: KHAC, tien: 900 }); f.ghi(ma(1, 2), huy, `đổi ${ma(1, 2)}`);
  // Đổi quà ở cửa hàng khác vẫn tính.
  const c = f.don(6, { ngay: '2027-01-05', status: 3, sdt: '0900000003' }), c2 = f.don(6, { pos: Q, ngay: '2027-01-14', sdt: '84900000003', tien: 50 }); f.phat(2, 2, c); f.ghi(ma(2, 2), c2, `đổi ${ma(2, 2)}`);
  f.raw.prepare("UPDATE voucher_ma SET bo_luc='2027-01-10T00:00:00',bo_ly_do='In hỏng' WHERE bo=2 AND stt=10").run();
  const r = await f.trang();
  assert.deepEqual(r.tong, { tong: 20, chua: 15, giu: 1, doi: 3, quaHan: 0, bo: 1, phat: 4, khachDoi: 2, doanhThu: 750, soDonDoi: 2 });
  for (const k of ['tong', 'chua', 'giu', 'doi', 'quaHan', 'bo', 'phat'] as const) assert.equal(r.bo.reduce((s, x) => s + x.tong[k], 0), r.tong[k], k);
  for (const [k, n] of [['chua', 15], ['giu', 1], ['doi', 3], ['bo', 1]] as const) assert.equal(r.to.filter((x) => x.tt === k).length, n, k);
  assert.equal(r.han, HAN); assert.equal(r.conNgay, 26); assert.deepEqual(r.quyen, { quyet: true, sua: true, tien: true });
  assert.deepEqual(r.can.map((v) => v.tieuDe), ['Đơn đổi quà đã huỷ hoặc hoàn']);
  // Hết hạn: tờ khách còn giữ thành quá hạn, tờ đã đổi giữ nguyên.
  const sau = await f.trang(CHU, Date.parse('2027-02-15T17:00:00Z'));
  assert.equal(sau.tong.quaHan, 1); assert.equal(sau.tong.doi, 3); assert.equal(sau.conNgay, -1);
  assert.equal((await f.trang(CHU, Date.parse('2027-02-15T16:59:59Z'))).tong.quaHan, 0);
});

void test('ai thấy gì: chủ, giám đốc thấy đủ mã và số điện thoại; vai khác thấy 3 ký tự cuối; tài khoản theo bộ phận không thấy khách và tiền', async (t) => {
  const f = await dung(t);
  const a = f.don(1, { ngay: '2027-01-02', status: 3, ten: 'Khách bí mật' }), b = f.don(2, { ngay: '2027-01-12' }), c = f.don(3, { pos: Q, ngay: '2027-01-03', status: 3, sdt: KHAC, ten: 'Khách cửa hàng khác' });
  f.phat(1, 1, a); f.ghi(ma(1, 1), b, `đổi ${ma(1, 1)}`); f.phat(1, 2, c); f.ghi(ma(1, 3), f.don(4, { sdt: KHAC }), `đổi ${ma(1, 3)}`); f.ghi('ZZZZZ9', f.don(5), 'đổi XX-Y1-ZZZZZ9');
  f.ghi('YYYYY9', f.don(6), 'đổi XX-Y1-YYYYY9'); f.phat(1, 4, f.don(7, { ngay: '2027-01-02', status: 3 })); const khac = f.don(8, { sdt: KHAC }); f.ghi(ma(1, 4), khac, `đổi ${ma(1, 4)}`);
  await quyetViec(f.db, CHU, { to: '1-4', don: khac, loai: 'khach_khac', chon: 'cho' }, NAY);
  const moi = await f.trang(CHU);
  assert.equal(moi.daQuyet.length, 1); assert.ok(moi.daQuyet[0].dong.includes(du(1, 4))); assert.equal(moi.to[0].ma, du(1, 1)); assert.ok(moi.to[0].phat && 'sdt' in moi.to[0].phat && moi.to[0].phat.sdt === '0900000001' && moi.to[0].phat.link?.endsWith('/shop/1/orders?order_id=1')); assert.deepEqual(moi.bo[0].tuKhoa, []);
  const gd = await f.trang(GD);
  assert.equal(gd.to[0].ma, du(1, 1)); assert.deepEqual(gd.quyen, { quyet: true, sua: false, tien: true }); assert.equal(gd.bo[0].tuKhoa, undefined); assert.ok(gd.can.every((v) => v.nut.length > 0));
  for (const u of [NV, nguoi('lead'), nguoi('staff', { posIds: [P] }), nguoi('staff', { team: 'sale' }), nguoi('lead', { team: 'cskh' })]) {
    const r = await f.trang(u), chu = JSON.stringify(r);
    for (let i = 1; i <= 10; i++) for (const bo of [1, 2] as const) assert.ok(!chu.includes(ma(bo, i)), `lộ mã ${bo}-${i}`);
    assert.ok(!chu.includes('0900000001') && !chu.includes(KHAC), 'lộ số điện thoại'); assert.equal(r.to[0].ma, `XX-Y1-•••${ma(1, 1).slice(3)}`);
    assert.deepEqual(r.daQuyet, []); assert.ok(r.can.every((v) => !v.nut.length), 'không có nút quyết'); assert.equal(r.quyen.quyet, false);
    assert.equal(r.tong.doi, 3, 'số tờ thì ai cũng thấy như nhau');
  }
  const pos = await f.trang(nguoi('staff', { posIds: [P] }));
  assert.deepEqual(pos.to[1].phat, { an: true }); assert.ok(!JSON.stringify(pos).includes('Khách cửa hàng khác')); assert.equal(pos.tong.doanhThu, 300);
  for (const u of [nguoi('staff', { team: 'sale' }), nguoi('lead', { teamScope: { team: 'x' } as never })]) {
    const r = await f.trang(u);
    assert.equal(r.tong.doanhThu, null); assert.equal(r.quyen.tien, false); assert.deepEqual(r.can, []); assert.deepEqual(r.goi, []); assert.ok(!JSON.stringify(r).includes('Khách bí mật')); assert.deepEqual(r.to[0].doi, { an: true });
  }
});

void test('kiểm mã: đủ mọi trạng thái, gõ thiếu phần đầu, gõ sai, tìm theo số điện thoại', async (t) => {
  const f = await dung(t), kiem = (q: string, u = CHU, now = NAY) => kiemMa(f.db, u, q, now);
  const a = f.don(1, { ngay: '2027-01-02', status: 3 }); f.phat(1, 1, a);
  const chua = await kiem(du(1, 2));
  assert.deepEqual([chua.mau, chua.tieuDe, chua.phatDuoc, chua.ma], ['luu_y', 'Mã thật, chưa ghi là đã phát', true, du(1, 2)]); assert.ok(chua.dong.some((d) => d.startsWith('Đang đóng gói: bấm phát')) && chua.dong.some((d) => d.startsWith('Khách đọc mã để đổi quà: đừng bấm phát')));
  for (const q of [du(1, 1), ma(1, 1), ma(1, 1).toLowerCase(), ` ${ma(1, 1).slice(0, 3)} ${ma(1, 1).slice(3)} `]) {
    const r = await kiem(q); assert.equal(r.tieuDe, 'Dùng được để đổi quà', q); assert.equal(r.mau, 'tot'); assert.ok(r.dong.includes('Phát cho Khách A · 0900000001, đơn 1 ngày 10/01'), r.dong.join('|')); assert.ok(r.dong.includes('Đang đóng gói thì lấy tờ khác, tờ này đã phát rồi.')); assert.equal(r.ghiChu, `ĐỔI ${du(1, 1)}, tặng Quà 1`); assert.equal(r.phatDuoc, false); assert.ok(r.dong.some((d) => d.includes('0900000001')));
  }
  assert.ok(!(await kiem(ma(1, 1), NV)).dong.join().includes('0900000001'), 'nhân viên không thấy đủ số');
  assert.ok(!(await kiem(ma(1, 1), nguoi('staff', { team: 'sale' }))).dong.join().includes('Khách A'), 'tài khoản theo bộ phận không thấy khách');
  assert.equal((await kiem(ma(1, 1), CHU, Date.parse('2027-02-15T16:59:59Z'))).tieuDe, 'Dùng được để đổi quà');
  const het = await kiem(ma(1, 1), CHU, Date.parse('2027-02-15T17:00:00Z')); assert.equal(het.tieuDe, 'Hết hạn từ ngày 16/02/2027'); assert.equal(het.ghiChu, null);
  assert.equal((await kiem(ma(1, 2), CHU, Date.parse('2027-02-15T17:00:00Z'))).tieuDe, 'Hết hạn từ ngày 16/02/2027', 'tờ chưa phát mà hết hạn cũng không dùng được');
  f.ghi(ma(1, 1), f.don(2, { ngay: '2027-01-12' }), `đổi ${ma(1, 1)}`);
  const doi = await kiem(ma(1, 1)); assert.equal(doi.tieuDe, 'Mã đã đổi ở đơn 2'); assert.equal(doi.mau, 'xau'); assert.equal(doi.ghiChu, null);
  assert.equal((await kiem(ma(1, 1), nguoi('staff', { posIds: [Q] }))).tieuDe, 'Mã đã đổi ở một đơn khác');
  f.raw.prepare("UPDATE voucher_ma SET bo_luc='2027-01-10T00:00:00',bo_ly_do='Mất tờ' WHERE bo=1 AND stt=3").run();
  const bo = await kiem(ma(1, 3)); assert.equal(bo.tieuDe, 'Tờ này đã bỏ, không dùng được'); assert.ok(bo.dong.includes('Lý do: Mất tờ'));
  const sai = await kiem(`${ma(1, 1).slice(0, 5)}${ma(1, 1)[5] === '3' ? '4' : '3'}`); assert.equal(sai.tieuDe, 'Không có mã này trong 20 tờ'); assert.match(sai.dong[0], /Gần giống một mã có thật/); assert.equal(sai.ma, null);
  assert.ok(!(await kiem(`${ma(1, 1).slice(0, 5)}${ma(1, 1)[5] === '3' ? '4' : '3'}`, NV)).dong.join().includes('Gần giống'), 'người chỉ thấy 3 ký tự cuối thì không được gợi ý mã gần giống');
  assert.equal((await kiem('')).mau, 'thuong'); assert.equal((await kiem('ab')).tieuDe, 'Gõ đủ 6 ký tự cuối của mã'); assert.equal((await kiem('09000')).tieuDe, 'Gõ đủ số điện thoại');
  assert.equal((await kiem(`${ma(1, 1)} ${ma(1, 2)}`)).tieuDe, 'Không có mã này trong 20 tờ', 'hai mã một lúc thì không chọn hộ');
  // Theo số điện thoại: ưu tiên tờ khách còn giữ.
  f.phat(2, 4, f.don(9, { ngay: '2027-01-15', status: 3 }));
  const sdt = await kiem('0900 000 001'); assert.equal(sdt.tieuDe, 'Dùng được để đổi quà'); assert.ok(sdt.dong.includes(`Mã: ${du(2, 4)}`));
  assert.equal((await kiem('+84900000001')).tieuDe, 'Dùng được để đổi quà'); assert.equal((await kiem('0911111111')).tieuDe, 'Chưa thấy tờ nào phát cho số này');
  assert.equal((await kiem('0900000001', nguoi('staff', { posIds: [Q] }))).tieuDe, 'Chưa thấy tờ nào phát cho số này ở các cửa hàng bạn xem được', 'ngoài phạm vi cửa hàng thì không tra ra');
  for (const u of [nguoi('staff', { team: 'sale' }), nguoi('lead', { team: 'cskh' })]) assert.equal((await kiem('0900000001', u)).tieuDe, 'Tài khoản này không tra được theo số điện thoại', 'không nói sai là khách chưa được phát');
});

void test('tờ còn một việc chưa rõ thì kiểm mã không báo "dùng được"', async (t) => {
  const f = await dung(t); f.ghi(ma(1, 1), f.don(1, { ngay: '2027-01-05' }), `khách đổi quà, kèm voucher ${ma(1, 1)}`); f.phat(1, 2, f.don(2, { ngay: '2027-01-05' })); f.ghi(ma(1, 2), f.don(3, { ngay: '2027-01-08' }), `kèm ${ma(1, 2)}`);
  for (const stt of [1, 2] as const) for (const [u, cau] of [[CHU, 'Trả lời việc đó ở phần Cần xem trước khi hứa với khách.'], [NV, 'Hỏi chủ hệ thống hoặc giám đốc trước khi hứa với khách.']] as const) {
    const r = await kiemMa(f.db, u, ma(1, stt), NAY); assert.deepEqual([r.mau, r.tieuDe, r.dong[0], r.ma, r.ghiChu, r.phatDuoc], ['luu_y', 'Mã này đang có một việc chưa rõ', cau, du(1, stt), null, false]);
  }
  for (const v of (await f.trang()).can) await f.bam(v, v.nut[0].nhan); assert.deepEqual(await f.tieuDe(), []);
  for (const stt of [1, 2]) assert.equal((await kiemMa(f.db, NV, ma(1, stt), NAY)).tieuDe, 'Dùng được để đổi quà');
});

void test('chống dò mã: sai nhiều lần thì phải chờ, kể cả khi gõ đúng; chủ, giám đốc và tra số điện thoại không vướng', async (t) => {
  xoaHanThu(); t.after(xoaHanThu);
  const f = await dung(t), nv = nguoi('staff', { userId: 'u9' }), kiem = async (q: string, now = NAY, u = nv) => (await kiemMa(f.db, u, q, now)).tieuDe, sai = (i: number) => `Q9Q9${String(i).padStart(2, '0')}`, PHUT = 60000;
  f.phat(1, 1, f.don(1, { ngay: '2027-01-02', status: 3 }));
  // Gõ thiếu, gõ số điện thoại không tính là thử sai.
  for (const q of ['ab', '0911111111', '09000', '']) for (let i = 0; i < 10; i++) await kiem(q);
  for (let i = 0; i < SAI_10_PHUT - 1; i++) assert.match(await kiem(sai(i)), /^Không có mã này/);
  assert.equal(await kiem(ma(1, 1)), 'Dùng được để đổi quà');
  assert.equal((await phatTo(f.db, nv, { ma: sai(50), don: '1' }, NAY)).body.canSua, 'ma', 'ô phát cũng đếm');
  const cho = await kiemMa(f.db, nv, ma(1, 1), NAY); assert.equal(cho.tieuDe, 'Thử sai nhiều lần quá'); assert.equal(cho.dong[0], 'Chờ 10 phút rồi kiểm lại.'); assert.equal(cho.ma, null);
  assert.equal((await phatTo(f.db, nv, { ma: ma(1, 2), don: '1' }, NAY)).body.tieuDe, 'Thử sai nhiều lần quá');
  assert.equal(await kiem('0900000001'), 'Dùng được để đổi quà'); assert.equal(await kiem(ma(1, 1), NAY, nguoi('staff', { userId: 'u10' })), 'Dùng được để đổi quà', 'người khác không vướng');
  assert.equal(await kiem(ma(1, 1), NAY + 10 * PHUT - 1), 'Thử sai nhiều lần quá'); assert.equal(await kiem(ma(1, 1), NAY + 10 * PHUT), 'Dùng được để đổi quà');
  // Đủ 60 lượt trong 24 giờ thì chờ tới khi lượt cũ nhất qua ngày.
  for (const luc of [20, 31]) for (let i = 0; i < SAI_10_PHUT; i++) assert.match(await kiem(sai(i), NAY + luc * PHUT), /^Không có mã này/);
  assert.equal(SAI_MOT_NGAY, 3 * SAI_10_PHUT); const ngay = await kiemMa(f.db, nv, ma(1, 1), NAY + 60 * PHUT); assert.equal(ngay.tieuDe, 'Thử sai nhiều lần quá'); assert.equal(ngay.dong[0], 'Chờ 23 giờ rồi kiểm lại.');
  assert.equal(await kiem(ma(1, 1), NAY + 24 * 60 * PHUT + 32 * PHUT), 'Dùng được để đổi quà');
  for (const vai of ['owner', 'director'] as const) { const u = nguoi(vai, { userId: 'u11' }); for (let i = 0; i < 70; i++) await kiem(sai(i), NAY, u); assert.equal(await kiem(ma(1, 1), NAY, u), 'Dùng được để đổi quà', vai); }
});

void test('chống dò mã: dán nhiều mã một lúc thì không tra, câu trả lời giống hệt nhau dù bên trong có mã thật hay không', async (t) => {
  xoaHanThu(); t.after(xoaHanThu);
  const f = await dung(t), nv = nguoi('staff', { userId: 'u9' }), that = ma(1, 1), S = ['Q9Q901', 'Q9Q902', 'Q9Q903'];
  f.phat(1, 1, f.don(1, { ngay: '2027-01-02', status: 3 })); f.don(2, { ngay: '2027-01-20' });
  const cau = (m: string) => [`${m} ${S[0]}`, `${S[0]} ${m}`, `${m},${S[0]}`, `${m}\n${S[0]}`, `${m}${S[0]}`, `${S[0]}${m}${S[1]}`, `XX-Y1-${m} XX-Y1-${S[0]}`, `${m} ${S[0]} ${S[1]} ${S[2]}`, `đổi ${m} ${S[0]}`, `${m}x${S[0]}`];
  const co = cau(that), khong = cau(S[2]); let mau = '';
  for (let i = 0; i < co.length; i++) { const [a, b] = [await kiemMa(f.db, nv, co[i], NAY), await kiemMa(f.db, nv, khong[i], NAY)]; mau ||= JSON.stringify(a); assert.equal(a.tieuDe, 'Mỗi lần chỉ kiểm một mã', JSON.stringify(co[i].replaceAll(that, '<mã>'))); assert.equal(JSON.stringify(a), mau); assert.equal(JSON.stringify(b), mau); }
  for (const x of [co[0], khong[0]]) { const r = (await phatTo(f.db, nv, { ma: x, don: '2' }, NAY)).body; assert.deepEqual([r.ok, r.tieuDe, r.canSua], [false, 'Mỗi lần chỉ phát một tờ', 'ma']); }
  // Câu ghi chú mẫu chép nguyên, mã gõ kiểu nào cũng vẫn tra được một mã.
  for (const x of [`ĐỔI ${du(1, 1)}, tặng Quà 1`, `đổi ${that}`, `doi voucher ${that.toLowerCase()}`, `xx y1 ${that.slice(0, 3)} ${that.slice(3)}`]) assert.equal((await kiemMa(f.db, nv, x, NAY)).tieuDe, 'Dùng được để đổi quà', x);
  // Chủ hệ thống và giám đốc vốn thấy đủ mã nên không vướng câu này.
  assert.equal((await kiemMa(f.db, CHU, `${that} ${S[0]}`, NAY)).tieuDe, 'Dùng được để đổi quà');
});

void test('chống dò mã: chữ có dấu thử được nhiều mã nên tính nhiều lượt; dò số điện thoại đếm riêng', async (t) => {
  const f = await dung(t), nv = nguoi('staff', { userId: 'u9' }), kiem = async (q: string, u = nv) => (await kiemMa(f.db, u, q, NAY)).tieuDe; f.phat(1, 1, f.don(1, { ngay: '2027-01-02', status: 3 }));
  // Mỗi dấu là một phím không rõ gõ ở đâu: chữ sáu ký tự một dấu là hai lượt, chữ ngắn có dấu cũng bị đếm.
  for (const [chu, luot] of [['Q9QẢ9', 2], ['Q9Q9ẢẢ', 3], ['QẢ9', 2], ['Q9Q9099', 2], ['Q9Q901', 1]] as const) { xoaHanThu(); for (let i = 0; i < Math.ceil(SAI_10_PHUT / luot) - 1; i++) await kiem(chu); assert.notEqual(await kiem(ma(1, 1)), 'Thử sai nhiều lần quá', chu); await kiem(chu); assert.equal(await kiem(ma(1, 1)), 'Thử sai nhiều lần quá', chu); }
  // Số điện thoại: số có tờ thì không đếm, số không có tờ đủ 40 lần thì chờ, và không lẫn với lượt gõ mã.
  xoaHanThu(); t.after(xoaHanThu); const la = (i: number) => `09111111${String(i).padStart(2, '0')}`;
  for (let i = 0; i < SO_10_PHUT + 5; i++) assert.equal(await kiem('0900000001'), 'Dùng được để đổi quà');
  for (let i = 0; i < SO_10_PHUT; i++) assert.equal(await kiem(la(i)), 'Chưa thấy tờ nào phát cho số này');
  assert.equal(await kiem(la(99)), 'Tra nhiều số không có tờ nào'); assert.equal(await kiem('0900000001'), 'Tra nhiều số không có tờ nào', 'số đúng cũng phải chờ'); assert.equal(await kiem(ma(1, 1)), 'Dùng được để đổi quà', 'gõ mã vẫn được');
  assert.equal(await kiem('0900000001', nguoi('owner', { userId: 'u9' })), 'Dùng được để đổi quà');
});

void test('phát một tờ: gắn đơn, báo lại đúng, không phát hai lần, một đơn một tờ', async (t) => {
  const f = await dung(t), phat = async (m: string, d: string, pos?: string, u = CHU) => (await phatTo(f.db, u, { ma: m, don: d, ...(pos ? { pos } : {}) }, NAY)).body;
  f.don(11, { ngay: '2027-01-20', sdt: '84900000001' }); f.don(12, { ngay: '2027-01-20', sdt: KHAC }); f.don(13, { ngay: '2027-01-20', status: 6 });
  const r = await phat(ma(1, 1), ' #11 ');
  assert.equal(r.ok, true); assert.equal(r.tieuDe, `Đã phát ${du(1, 1)}`); assert.ok(r.dong.includes('Còn 9 tờ Quà 1 chưa phát.')); assert.equal(r.to, '1-1');
  assert.deepEqual({ ...f.raw.prepare('SELECT don_phat,phat_luc,phat_boi,sdt FROM voucher_ma WHERE bo=1 AND stt=1').get() }, { don_phat: `${P}:11`, phat_luc: '2027-01-20T02:00:00', phat_boi: 'Người thử', sdt: '0900000001' });
  assert.deepEqual((await f.trang()).vua, ['1-1']); assert.equal((await kiemMa(f.db, CHU, ma(1, 1), NAY)).tieuDe, 'Dùng được để đổi quà');
  const lai = await phat(ma(1, 1), '11'); assert.equal(lai.ok, true); assert.match(lai.tieuDe, /đã ghi cho đơn 11 rồi/); assert.match(lai.dong[0], /^Đơn 11 · .+ · Khách A · 84900000001$/); assert.equal(lai.dong[1], 'Không cần làm gì nữa.');
  assert.match((await phat(ma(1, 1), '12')).tieuDe, /đã phát rồi/);
  const hai = await phat(ma(1, 2), '11'); assert.equal(hai.ok, false); assert.equal(hai.tieuDe, 'Đơn 11 đã có một tờ');
  // Ô nào phải gõ lại: số đơn sai thì giữ mã, mã sai thì giữ số đơn.
  assert.deepEqual([hai.canSua, (await phat(ma(1, 1), '12')).canSua, (await phat(ma(1, 2), '99')).canSua, (await phat(ma(1, 2), '')).canSua, (await phat('ZZZZZ9', '12')).canSua, (await phat(ma(1, 2), '13')).canSua, r.canSua], ['don', 'ma', 'don', 'don', 'ma', 'don', null]);
  assert.equal((await phat(ma(1, 2), '13')).tieuDe, 'Đơn 13 đã huỷ hoặc hoàn'); assert.equal((await phat(ma(1, 2), '99')).tieuDe, 'Chưa thấy đơn 99'); assert.equal((await phat(ma(1, 2), '')).tieuDe, 'Thiếu số đơn');
  assert.equal((await phat('ZZZZZ9', '12')).tieuDe, 'Không có mã này trong 20 tờ');
  assert.equal((await phat(ma(1, 2), 'https://pos.pancake.vn/shop/1/orders?order_id=12')).ok, true, 'dán đường dẫn đơn cũng được');
  assert.equal((await phatTo(f.db, CHU, { ma: ma(1, 3), don: '12' }, Date.parse('2027-02-16T02:00:00Z'))).body.tieuDe, 'Tờ này hết hạn ngày 15/02/2027');
  assert.equal(f.raw.prepare('SELECT COUNT(*) AS n FROM voucher_ma WHERE don_phat IS NOT NULL').get()?.n, 2);
});

void test('hai cửa hàng trùng số đơn thì hỏi; đơn cũ quá 30 ngày thì bỏ qua; người giới hạn cửa hàng chỉ phát được đơn của mình', async (t) => {
  const f = await dung(t), phat = async (m: string, d: string, pos?: string, u = CHU) => (await phatTo(f.db, u, { ma: m, don: d, ...(pos ? { pos } : {}) }, NAY)).body;
  f.don(21, { ngay: '2027-01-19' }); f.don(21, { pos: Q, ngay: '2027-01-18', sdt: KHAC }); f.don(22, { ngay: '2026-11-01' }); f.don(22, { pos: Q, ngay: '2027-01-18' });
  const hoi = await phat(ma(1, 1), '21'); assert.equal(hoi.ok, false); assert.deepEqual(hoi.chonPos?.map((x) => x.pos), [P, Q]);
  assert.equal((await phat(ma(1, 1), '21', Q)).ok, true); assert.equal(f.raw.prepare('SELECT don_phat FROM voucher_ma WHERE bo=1 AND stt=1').get()?.don_phat, `${Q}:21`);
  assert.equal((await phat(ma(1, 2), '22')).ok, true); assert.equal(f.raw.prepare('SELECT don_phat FROM voucher_ma WHERE bo=1 AND stt=2').get()?.don_phat, `${Q}:22`);
  const hep = nguoi('staff', { posIds: [Q] });
  assert.equal((await phat(ma(1, 3), '21', P, hep)).ok, false, 'không phát được cho cửa hàng ngoài phạm vi'); assert.equal((await phat(ma(1, 3), '21', undefined, hep)).tieuDe, 'Đơn 21 đã có một tờ');
});

void test('chỉ thấy đơn cũ cùng số thì hỏi lại, không tự ghi vào đơn cũ', async (t) => {
  const f = await dung(t), phat = async (m: string, d: string, pos?: string, u = CHU) => (await phatTo(f.db, u, { ma: m, don: d, ...(pos ? { pos } : {}) }, NAY)).body, dem = () => f.raw.prepare('SELECT COUNT(don_phat) AS n FROM voucher_ma').get()?.n;
  f.don(41, { ngay: '2026-06-10', status: 3, ten: 'Khách cũ' });
  const hoi = await phat(ma(1, 1), '41'); assert.equal(hoi.ok, false); assert.equal(hoi.tieuDe, 'Đơn 41 là đơn cũ hoặc đã giao, đúng gói này không?'); assert.equal(hoi.dong[0], 'Đơn mới tạo thì đợi khoảng 5 phút rồi bấm lại.');
  assert.deepEqual(hoi.chonPos?.map((x) => x.pos), [P]); assert.match(hoi.chonPos![0].khach, /^Đơn ngày 10\/06\/2026 · Đã nhận.* · Khách cũ · 0900000001$/); assert.equal(dem(), 0);
  assert.ok(!(await phat(ma(1, 1), '41', undefined, nguoi('staff', { team: 'sale' }))).chonPos![0].khach.includes('Khách cũ'));
  // Đơn thật của gói về sau vài phút thì phát thẳng vào đơn đó; chọn đúng đơn cũ thì cũng được.
  f.don(41, { pos: Q, ngay: '2027-01-20', ten: 'Khách thật', sdt: KHAC }); const that = await phat(ma(1, 1), '41'); assert.equal(that.ok, true); assert.match(that.dong[0], /Khách thật/); assert.equal(f.raw.prepare('SELECT don_phat FROM voucher_ma WHERE bo=1 AND stt=1').get()?.don_phat, `${Q}:41`);
  assert.equal((await phat(ma(1, 2), '41', P)).ok, true); assert.equal(dem(), 2);
  // Đơn khách đã nhận không thể là gói đang đóng: hỏi lại dù mới tạo. Đã gửi mà chưa nhận thì phát thẳng, có khi ghi bù.
  for (const [i, status] of [3, 16].entries()) { f.don(50 + i, { ngay: '2027-01-19', status }); const h = await phat(ma(1, 3), String(50 + i)); assert.equal(h.ok, false, String(status)); assert.equal(h.tieuDe, `Đơn ${50 + i} là đơn cũ hoặc đã giao, đúng gói này không?`); assert.equal(h.dong[1], 'Đúng đơn đó thì chọn bên dưới.'); assert.deepEqual(h.chonPos?.map((x) => x.pos), [P]); }
  assert.equal(dem(), 2); assert.equal((await phat(ma(1, 3), '50', P)).ok, true); f.don(52, { ngay: '2027-01-19', status: 2 }); assert.equal((await phat(ma(1, 4), '52')).ok, true);
  // Gõ lại đúng số đó bằng tờ đã phát: nhắc gói của cửa hàng khác thì lấy tờ khác.
  assert.equal((await phat(ma(1, 1), '41')).dong[1], 'Gói của cửa hàng khác thì lấy tờ khác.');
});

void test('tờ đã phát mà bỏ vì rách: đơn đó nhận được tờ thay, tờ bỏ không còn ở "Vừa phát", mở lại thì phải gỡ tờ thay', async (t) => {
  const f = await dung(t), phat = async (m: string) => (await phatTo(f.db, NV, { ma: m, don: '51' }, NAY)).body, chu = (x: object) => suaBo(f.db, CHU, x, NAY); f.don(51, { ngay: '2027-01-20' });
  assert.equal((await phat(ma(1, 1))).ok, true); assert.equal((await phat(ma(1, 2))).ok, false); assert.equal((await chu({ action: 'bo_to', to: '1-1', lyDo: 'Rách' })).body.ok, true);
  assert.equal((await phat(ma(1, 2))).ok, true); assert.deepEqual((await f.trang()).vua, ['1-2']);
  const mo = await chu({ action: 'mo_to', to: '1-1' }); assert.equal(mo.status, 409); assert.match(mo.body.error ?? '', /đã có tờ thay/); assert.equal(f.tt(await f.trang(), '1-1'), 'bo');
  assert.equal((await huyPhat(f.db, NV, '1-2', NAY)).body.ok, true); assert.equal((await chu({ action: 'mo_to', to: '1-1' })).body.ok, true); assert.equal(f.tt(await f.trang(), '1-1'), 'giu');
});

void test('hai người bấm cùng lúc: chỉ một người phát được', async (t) => {
  const f = await dung(t); f.don(31, { ngay: '2027-01-20' }); f.don(32, { ngay: '2027-01-20', sdt: KHAC });
  // Người thứ hai đã đọc trạng thái cũ rồi mới tới câu ghi.
  const that = f.db.prepare.bind(f.db); let da = false;
  f.db.prepare = ((sql: string) => { if (!da && sql.startsWith('UPDATE voucher_ma SET don_phat=?')) { da = true; f.phat(1, 1, `${P}:31`, '2027-01-20T01:59:00'); } return that(sql); }) as typeof f.db.prepare;
  const r = (await phatTo(f.db, CHU, { ma: ma(1, 1), don: '32' }, NAY)).body;
  assert.equal(r.ok, false); assert.equal(r.tieuDe, 'Tờ này vừa có người phát'); assert.equal(f.raw.prepare('SELECT don_phat FROM voucher_ma WHERE bo=1 AND stt=1').get()?.don_phat, `${P}:31`);
  da = false;
  f.db.prepare = ((sql: string) => { if (!da && sql.startsWith('UPDATE voucher_ma SET don_phat=?')) { da = true; f.phat(1, 2, `${P}:32`, '2027-01-20T01:59:00'); } return that(sql); }) as typeof f.db.prepare;
  assert.equal((await phatTo(f.db, CHU, { ma: ma(1, 3), don: '32' }, NAY)).body.tieuDe, 'Đơn 32 đã có một tờ');
});

void test('gỡ tờ phát nhầm: trong ngày ai có trang cũng gỡ được, ngày khác chỉ chủ và giám đốc; đã đổi quà thì không', async (t) => {
  const f = await dung(t), huy = async (khoa: string, u = NV) => (await huyPhat(f.db, u, khoa, NAY)).body;
  f.phat(1, 1, f.don(1, { ngay: '2027-01-20' }), '2027-01-19T17:00:00'); f.phat(1, 2, f.don(2, { ngay: '2027-01-19' }), '2027-01-19T16:59:59'); f.phat(1, 3, f.don(3, { ngay: '2027-01-02', status: 3 })); f.ghi(ma(1, 3), f.don(4), `đổi ${ma(1, 3)}`); f.ghi(ma(1, 4), f.don(5), `kèm ${ma(1, 4)}`);
  const r = await f.trang(NV); assert.deepEqual(r.to.slice(0, 4).map((x) => x.huyDuoc), [true, false, false, false]); assert.deepEqual((await f.trang(GD)).to.slice(0, 4).map((x) => x.huyDuoc), [true, true, false, false]);
  assert.equal((await huy('1-1')).ok, true); assert.equal(f.tt(await f.trang(), '1-1'), 'chua');
  // Bấm đúp nút Hoàn tác: lần hai không báo lỗi, tờ vẫn ở số chưa phát.
  const lai = await huy('1-1'); assert.equal(lai.ok, true); assert.equal(lai.tieuDe, 'Tờ số 1 đang chưa phát'); assert.equal(f.tt(await f.trang(), '1-1'), 'chua');
  assert.equal((await huy('1-2')).tieuDe, 'Chỉ sửa được tờ phát trong hôm nay'); assert.equal((await huy('1-2', GD)).ok, true);
  // Ghi chú của đơn vẫn còn mã: nói rõ là tờ chưa về số chưa phát.
  f.phat(1, 6, f.don(6, { ngay: '2027-01-20' }), '2027-01-20T01:00:00'); f.ghi(ma(1, 6), `${P}:6`, `kèm ${ma(1, 6)}`); const con = await huy('1-6'); assert.equal(con.ok, true); assert.equal(con.mau, 'luu_y'); assert.match(con.dong[0], /^Ghi chú đơn 6 vẫn còn mã này/); assert.equal(f.tt(await f.trang(), '1-6'), 'giu');
  assert.equal((await huy('1-3', CHU)).tieuDe, 'Khách đã đổi quà bằng tờ này'); assert.equal((await huy('1-4', CHU)).tieuDe, 'Tờ này không phát ở trang Voucher'); const lac = await huyPhat(f.db, CHU, '9-9', NAY); assert.deepEqual([lac.status, lac.body.ok, lac.body.tieuDe], [undefined, false, 'Không thấy tờ này']);
});

void test('theo phạm vi cửa hàng: gỡ tờ, bấm nút, danh sách đã bấm chỉ trong cửa hàng của mình', async (t) => {
  const f = await dung(t), gdQ = nguoi('director', { posIds: [Q] }), nvQ = nguoi('staff', { posIds: [Q] }), sale = nguoi('staff', { team: 'sale' }), khoa = '1-1';
  const a = f.don(1, { ngay: '2027-01-20' }), b = f.don(2, { ngay: '2027-01-20', sdt: KHAC }); f.phat(1, 1, a, '2027-01-20T01:00:00');
  for (const u of [gdQ, nvQ, sale]) { const r = await huyPhat(f.db, u, khoa, NAY); assert.deepEqual([r.status, r.ma, r.body.ok, r.body.tieuDe], [undefined, 403, false, 'Tờ này không thuộc phạm vi của bạn'], u.role); assert.equal((await f.trang(u)).to[0].huyDuoc, false); }
  // Tự mình phát thì trong ngày tự gỡ được, dù tài khoản không thấy khách của đơn.
  const kho = nguoi('staff', { team: 'sale', displayName: 'Kho' }); assert.equal((await f.trang(kho)).to[0].huyDuoc, true);
  f.ghi(ma(1, 1), b, `đổi ${ma(1, 1)}`); const gui = { to: khoa, don: b, loai: 'khach_khac', chon: 'cho' };
  assert.deepEqual((await f.trang(gdQ)).can, []); assert.equal((await quyetViec(f.db, gdQ, gui, NAY)).status, 403); assert.equal((await quyetViec(f.db, GD, gui, NAY)).body.ok, true);
  assert.equal((await f.trang(GD)).daQuyet.length, 1); assert.deepEqual((await f.trang(gdQ)).daQuyet, []); assert.equal((await quyetViec(f.db, gdQ, { ...gui, chon: null }, NAY)).status, 403);
});

void test('mã ghi sai: người chỉ thấy 3 ký tự cuối không đọc ra mã đủ từ câu nhắc', async (t) => {
  const f = await dung(t), m = ma(1, 1), sai = `${m.slice(0, 5)}${m[5] === '3' ? '4' : '3'}`; f.phat(1, 1, f.don(1, { ngay: '2027-01-02', status: 3 })); f.ghi(sai, f.don(2, { ngay: '2027-01-12' }), `đổi XX-Y1-${sai}`);
  const [v] = (await f.trang(NV)).can, chu = JSON.stringify(v); assert.equal(v.tieuDe, 'Mã ghi sai, không có trong danh sách'); assert.ok(v.dong[0].startsWith(`Ghi "•••${sai.slice(3)}" ở đơn 2`)); assert.deepEqual(v.nut, []);
  for (const x of [sai, sai.slice(0, 4), m, m.slice(0, 4), 'Gần giống']) assert.ok(!chu.includes(x), `lộ ${x}`);
  const [c] = (await f.trang(CHU)).can; assert.ok(c.dong[1].startsWith(`Gần giống: ${du(1, 1)}`)); assert.ok(c.nhac?.includes(sai));
});

void test('Cần xem: mỗi nút làm hết đúng việc đó, hoàn tác thì việc hiện lại', async (t) => {
  const f = await dung(t, [['quà'], []]);
  const a = f.don(1, { ngay: '2027-01-02', status: 3 });
  // Một mã ở hai đơn: tờ phát cho khách của đơn SAU nên nút chính là "Giữ đơn sau".
  f.phat(1, 1, a); const truoc = f.don(2, { ngay: '2027-01-12', sdt: KHAC }), sau = f.don(3, { ngay: '2027-01-13' }); f.ghi(ma(1, 1), truoc, `đổi ${ma(1, 1)} tặng quà`); f.ghi(ma(1, 1), sau, `đổi ${ma(1, 1)} tặng quà`);
  let [v] = (await f.trang()).can; assert.equal(v.tieuDe, 'Một mã ghi ở 2 đơn'); assert.equal(v.muc, 'do'); assert.deepEqual(v.nut.map((n) => [n.nhan, !!n.phu]), [['Giữ đơn trước', true], ['Giữ đơn sau', false]]); assert.match(v.dong[1], /^Phát cho: Khách A/);
  const gui: GuiQuyet = await f.bam(v, 'Giữ đơn sau'); let r = await f.trang();
  assert.deepEqual(r.can.map((x) => x.tieuDe), ['Nhớ gỡ quà khỏi đơn này']); assert.ok(r.to[0].doi && 'so' in r.to[0].doi && r.to[0].doi.so === '3');
  assert.equal(r.daQuyet[0].nhan, 'Không tính đơn này'); assert.equal((await quyetViec(f.db, CHU, { ...r.daQuyet[0].gui, chon: null }, NAY)).body.ok, true);
  assert.deepEqual(await f.tieuDe(), ['Một mã ghi ở 2 đơn']); assert.equal(gui.chon, 'khong');
  await f.bam((await f.trang()).can[0], 'Giữ đơn trước'); r = await f.trang(); assert.ok(r.to[0].doi && 'so' in r.to[0].doi && r.to[0].doi.so === '2');
  // Giữ đơn trước mà tờ phát cho khách khác thì giờ mới hỏi chuyện khách khác.
  assert.deepEqual(r.can.map((x) => x.tieuDe), ['Nhớ gỡ quà khỏi đơn này', 'Mã phát cho khách khác']);
  await f.bam(r.can[1], 'Cho đổi'); [v] = (await f.trang()).can; assert.deepEqual(v.nut, [], 'đơn chưa gửi thì không bấm cho qua được'); assert.match(v.dong.at(-1)!, /xoá mã khỏi ghi chú đơn/);
  // Gửi đi mất rồi thì đổi thành câu hỏi trong gói có quà không.
  f.trangThai(sau, 2); [v] = (await f.trang()).can; assert.equal(v.tieuDe, 'Gói đã gửi, trong gói có quà không?'); assert.deepEqual(v.nut.map((n) => n.nhan), ['Không có quà', 'Có quà']);
  await f.bam(v, 'Có quà'); assert.deepEqual(await f.tieuDe(), []); assert.ok((await f.trang()).daQuyet.some((x) => x.nhan === 'Gói đã gửi có quà')); f.raw.exec("DELETE FROM voucher_quyet WHERE loai='go_qua'"); await f.bam((await f.trang()).can[0], 'Không có quà'); assert.deepEqual(await f.tieuDe(), []);
  // Quên ghi quà (chỉ bộ có từ khoá quà mới kiểm), đơn chưa gửi.
  f.phat(1, 2, f.don(5, { ngay: '2027-01-02', status: 3 })); const quen = f.don(6, { ngay: '2027-01-14' }); f.ghi(ma(1, 2), quen, `đổi ${ma(1, 2)}`);
  f.phat(2, 2, f.don(7, { ngay: '2027-01-02', status: 3 })); f.ghi(ma(2, 2), f.don(8, { ngay: '2027-01-14' }), `đổi ${ma(2, 2)}`);
  assert.deepEqual(await f.tieuDe(), ['Có mã mà chưa thấy ghi quà trong đơn']);
  f.raw.prepare("INSERT INTO raw_pos_order_items (id,order_id,pos_id,name,quantity,line_total) VALUES ('i1',?,?,'Hàng bán',1,100),('i2',?,?,'QUÀ 1 kg',1,0)").run(quen, P, quen, P);
  assert.deepEqual(await f.tieuDe(), [], 'đơn có món 0đ tên quà là đã có quà'); f.raw.exec("DELETE FROM raw_pos_order_items WHERE id='i2'"); f.trangThai(quen, 2); assert.deepEqual(await f.tieuDe(), [], 'đơn đã gửi thì không nhắc nữa');
  // Tờ chưa ghi là đã phát.
  f.ghi(ma(1, 4), f.don(9, { ngay: '2027-01-15' }), `đổi ${ma(1, 4)} tặng quà`); [v] = (await f.trang()).can; assert.equal(v.tieuDe, 'Tờ chưa ghi là đã phát mà đã đổi quà');
  await f.bam(v, 'Đây là lúc phát'); r = await f.trang(); assert.equal(f.tt(r, '1-4'), 'giu'); assert.deepEqual(r.can, []);
  assert.equal((await quyetViec(f.db, CHU, { ...v.nut[1].gui, chon: null }, NAY)).body.ok, true); await f.bam((await f.trang()).can[0], 'Đúng, khách có tờ này'); r = await f.trang(); assert.equal(f.tt(r, '1-4'), 'doi'); assert.deepEqual(r.can, []);
  // Không ai ngoài chủ và giám đốc bấm được; việc đã xong thì báo tải lại, không ghi thêm.
  assert.equal((await quyetViec(f.db, NV, v.nut[0].gui, NAY)).status, 403); assert.equal((await quyetViec(f.db, CHU, { ...v.nut[0].gui, loai: 'khach_khac', chon: 'cho', don: `${P}:777` }, NAY)).status, 409);
  assert.equal((await quyetViec(f.db, CHU, { ...v.nut[0].gui, chon: 'bậy' }, NAY)).status, 400); assert.equal((await quyetViec(f.db, CHU, { to: '1-4', don: `${P}:9`, loai: '__proto__', chon: 'khong' }, NAY)).status, 400); assert.equal((await quyetViec(f.db, CHU, { to: '1-4', don: 'x', loai: 'hai_don', chon: 'khong' }, NAY)).status, 403);
});

void test('nút bấm phải đúng việc đang hỏi, và người bấm phải thấy cả hai đơn', async (t) => {
  const f = await dung(t), so = () => Number(f.raw.prepare('SELECT COUNT(*) AS n FROM voucher_quyet').get()?.n);
  // Tờ 1-1 đang hỏi "khách khác" cho đơn 2: gửi câu của việc khác cho đúng đơn đó thì không nhận.
  f.phat(1, 1, f.don(1, { ngay: '2027-01-02', status: 3 })); const hai = f.don(2, { ngay: '2027-01-12', sdt: KHAC }); f.ghi(ma(1, 1), hai, `đổi ${ma(1, 1)}`);
  assert.deepEqual(await f.tieuDe(), ['Mã phát cho khách khác']);
  for (const [loai, chon] of [['hai_don', 'khong'], ['qua_han', 'cho'], ['chua_phat', 'dung'], ['doi_huy', 'xem'], ['go_qua', 'xem'], ['khong_ro', 'doi']]) assert.equal((await quyetViec(f.db, CHU, { to: '1-1', don: hai, loai, chon }, NAY)).status, 409, loai);
  assert.equal(so(), 0);
  // Tờ 1-2 ghi ở hai đơn, đơn sau ở cửa hàng khác: người chỉ có một cửa hàng không tự chọn đơn nào được giữ.
  f.phat(1, 2, f.don(3, { ngay: '2027-01-02', status: 3 })); const p = f.don(4, { ngay: '2027-01-12' }), q = f.don(5, { pos: Q, ngay: '2027-01-13' }); for (const d of [p, q]) f.ghi(ma(1, 2), d, `đổi ${ma(1, 2)}`);
  const gdQ = nguoi('director', { posIds: [Q] }), gui = { to: '1-2', don: q, loai: 'hai_don', chon: 'khong' };
  assert.equal((await quyetViec(f.db, gdQ, gui, NAY)).status, 409); assert.equal(so(), 0);
  assert.equal((await quyetViec(f.db, GD, gui, NAY)).body.ok, true); assert.equal(so(), 2, 'câu bỏ đơn sau, và đơn được giữ là đơn đổi quà');
});

void test('một mã ở hai đơn: hai màn hình cùng bấm thì câu sau bị từ chối; đơn được giữ huỷ thì đơn kia giữ lại mã, đơn thứ ba phải hỏi', async (t) => {
  const f = await dung(t); f.phat(1, 1, f.don(1, { ngay: '2027-01-02', status: 3 })); const hai = f.don(2, { ngay: '2027-01-12', status: 2 }), ba = f.don(3, { ngay: '2027-01-13', status: 2, sdt: KHAC }); for (const d of [hai, ba]) f.ghi(ma(1, 1), d, `đổi ${ma(1, 1)}`);
  const doi = async () => { const d = (await f.trang()).to[0].doi; return d && 'so' in d ? d.so : null; }, gui = (don: string) => quyetViec(f.db, CHU, { to: '1-1', don, loai: 'hai_don', chon: 'khong' }, NAY), giu = () => f.raw.prepare("SELECT don,giu FROM voucher_quyet WHERE loai='hai_don' ORDER BY don").all().map((x) => `${String(x.don)}>${String(x.giu)}`);
  assert.equal((await gui(ba)).body.ok, true); assert.deepEqual(giu(), [`${ba}>${hai}`]); assert.equal(await doi(), '2');
  assert.equal((await gui(hai)).status, 409, 'màn hình cũ'); assert.equal(await doi(), '2');
  // Đơn 2 huỷ: đơn 3 đã gửi kèm quà nên mã vẫn là đã đổi, rồi đơn 4 dùng lại mã thì hỏi.
  f.trangThai(hai, 6); assert.equal(await doi(), '3'); assert.deepEqual(await f.tieuDe(), ['Đơn này có quà không?', 'Mã phát cho khách khác']); assert.equal((await kiemMa(f.db, CHU, ma(1, 1), NAY)).tieuDe, 'Mã đã đổi ở đơn 3');
  const bon = f.don(4, { ngay: '2027-01-16' }); f.ghi(ma(1, 1), bon, `đổi ${ma(1, 1)}`); const [v] = (await f.trang()).can; assert.equal(v.tieuDe, 'Một mã ghi ở 2 đơn');
  // Bấm giữ đơn trước thì hết hẳn việc hai đơn, không hiện lại; câu cũ của đơn được giữ bị xoá.
  await f.bam(v, 'Giữ đơn trước'); assert.deepEqual(giu(), [`${bon}>${ba}`]); assert.equal(await doi(), '3'); assert.deepEqual(await f.tieuDe(), ['Nhớ gỡ quà khỏi đơn này', 'Mã phát cho khách khác']);
});

void test('giữ một đơn: đơn đó được ghi là đơn đổi quà, sửa ghi chú sau này không mở lại mã; hoàn tác thì gỡ cả hai câu', async (t) => {
  const f = await dung(t), kieu = () => f.raw.prepare('SELECT don,loai,chon FROM voucher_quyet ORDER BY don,loai').all().map((x) => `${String(x.don).slice(P.length + 1)} ${String(x.loai)}=${String(x.chon)}`);
  const mot = f.don(1, { ngay: '2027-01-05' }), hai = f.don(2, { ngay: '2027-01-12' }); for (const d of [mot, hai]) f.ghi(ma(1, 1), d, `đổi ${ma(1, 1)}`);
  await f.bam((await f.trang()).can[0], 'Giữ đơn trước'); assert.deepEqual(kieu(), ['1 khong_ro=doi', '2 hai_don=khong']); let r = await f.trang(); assert.deepEqual(r.daQuyet.map((x) => x.nhan), ['Không tính đơn này'], 'câu web tự ghi thì không bày thành một dòng riêng');
  assert.equal((await quyetViec(f.db, CHU, { ...r.daQuyet[0].gui, chon: null }, NAY)).body.ok, true); assert.deepEqual(kieu(), []);
  // Đã trả lời riêng "là đổi quà" từ trước thì hoàn tác câu hai đơn không đụng vào câu đó.
  f.raw.prepare("INSERT INTO voucher_quyet (ma,don,loai,chon,boi,luc) VALUES (?,?,'khong_ro','doi','Chủ','2027-01-19T00:00:00')").run(ma(1, 1), mot); await f.bam((await f.trang()).can[0], 'Giữ đơn trước'); r = await f.trang(); assert.equal(r.daQuyet.length, 2); await quyetViec(f.db, CHU, { ...r.daQuyet.find((x) => x.nhan === 'Không tính đơn này')!.gui, chon: null }, NAY); assert.deepEqual(kieu(), ['1 khong_ro=doi']);
  // Ghi chú đơn được giữ sửa thành "KÈM" hay mã trơn: lượt kéo đơn bỏ câu của đơn đó, đơn kia phải hỏi lại, mã vẫn khoá.
  for (const chu of [`KÈM ${ma(1, 1)}`, ma(1, 1)]) { f.raw.exec('DELETE FROM voucher_quyet'); f.raw.prepare('UPDATE voucher_don SET ghi_chu=? WHERE don=?').run(`đổi ${ma(1, 1)}`, mot); await f.bam((await f.trang()).can[0], 'Giữ đơn trước'); f.raw.prepare('DELETE FROM voucher_quyet WHERE don=?').run(mot); f.raw.prepare('UPDATE voucher_don SET ghi_chu=? WHERE don=?').run(chu, mot);
    r = await f.trang(); assert.ok(r.can.some((x) => x.tieuDe === 'Đơn này có quà không?'), chu); assert.equal(f.tt(r, '1-1'), 'doi', chu); assert.notEqual((await kiemMa(f.db, NV, ma(1, 1), NAY)).mau, 'tot', chu); }
});

void test('màn hình mở từ trước: ghi chú đã đổi nghĩa hoặc đã sang câu hỏi khác thì nút cũ bị từ chối', async (t) => {
  const f = await dung(t), d = f.don(2, { ngay: '2027-01-12' }); f.ghi(ma(1, 1), d, `khách có voucher ${ma(1, 1)}, chưa đổi`);
  const [cu] = (await f.trang()).can, gui = cu.nut.find((n) => n.nhan === 'Không phải đổi quà')!.gui; f.raw.prepare('UPDATE voucher_don SET ghi_chu=? WHERE don=?').run(`ĐỔI ${ma(1, 1)}`, d);
  const [moi] = (await f.trang()).can; assert.equal(moi.tieuDe, 'Tờ chưa ghi là đã phát mà đã đổi quà'); assert.equal((await quyetViec(f.db, CHU, gui, NAY)).status, 409, 'câu hỏi đã khác'); assert.equal(f.raw.prepare('SELECT COUNT(*) AS n FROM voucher_quyet').get()?.n, 0); assert.equal(f.tt(await f.trang(), '1-1'), 'doi');
  assert.equal((await quyetViec(f.db, CHU, moi.nut.find((n) => n.nhan === 'Đây là lúc phát')!.gui, NAY)).body.ok, true, 'nút của màn hình mới thì nhận');
  // Mọi nút ở Cần xem đều gửi kèm dấu của câu hỏi.
  f.ghi(ma(1, 2), f.don(3, { ngay: '2027-01-12' }), `đổi ${ma(1, 2)}`); f.ghi(ma(1, 2), f.don(4, { ngay: '2027-01-13' }), `đổi ${ma(1, 2)}`); for (const v of (await f.trang()).can) for (const n of v.nut) assert.ok(n.gui.hoi, `${v.tieuDe}: ${n.nhan}`);
});

void test('màn hình mở từ trước: cùng loại câu hỏi mà đơn kia đã khác, hoặc ghi chú hết chữ "chưa đổi", thì nút cũ cũng bị từ chối', async (t) => {
  const f = await dung(t), [nam, sau, bay] = [12, 13, 14].map((n, i) => f.don(5 + i, { ngay: `2027-01-${n}` })), dem = () => f.raw.prepare('SELECT COUNT(*) AS n FROM voucher_quyet').get()?.n;
  const nut = async (viec: string, nhan: string) => { const v = (await f.trang()).can.find((x) => x.tieuDe === viec); assert.ok(v, viec); return v.nut.find((n) => n.nhan === nhan)!.gui; };
  for (const d of [nam, bay]) f.ghi(ma(1, 1), d, `đổi ${ma(1, 1)}`);
  // Đơn 5 huỷ, đơn 6 thế vào chỗ "đơn trước": bấm "Giữ đơn trước" ở màn hình cũ là muốn giữ đơn 5, không được hiểu thành giữ đơn 6.
  const cu = await nut('Một mã ghi ở 2 đơn', 'Giữ đơn trước'); f.trangThai(nam, 6); f.ghi(ma(1, 1), sau, `đổi ${ma(1, 1)}`);
  const moi = await nut('Một mã ghi ở 2 đơn', 'Giữ đơn trước'); assert.equal(moi.don, cu.don); assert.equal((await quyetViec(f.db, CHU, cu, NAY)).status, 409); assert.equal(dem(), 0); assert.equal((await quyetViec(f.db, CHU, moi, NAY)).body.ok, true);
  // "Chưa đổi" sửa thành "KÈM": tên câu hỏi giữ nguyên nhưng ghi chú người bấm đã đọc không còn nữa.
  f.phat(1, 2, f.don(1, { ngay: '2027-01-02', status: 3 })); const tam = f.don(8, { ngay: '2027-01-15' }), viec = 'Chưa rõ đơn này có đổi quà không'; f.ghi(ma(1, 2), tam, `chưa đổi ${ma(1, 2)}`);
  const truoc = await nut(viec, 'Không phải đổi quà'), so = dem(); f.raw.prepare('UPDATE voucher_don SET ghi_chu=? WHERE don=?').run(`KÈM ${ma(1, 2)}`, tam);
  assert.equal((await quyetViec(f.db, CHU, truoc, NAY)).status, 409); assert.equal(dem(), so); assert.equal((await quyetViec(f.db, CHU, await nut(viec, 'Không phải đổi quà'), NAY)).body.ok, true);
});

void test('một mã ở hai đơn: nói rõ gói nào đã gửi; nút chính giữ gói đã đi, câu nhắc nhắm vào gói còn chặn được', async (t) => {
  const f = await dung(t); f.phat(1, 1, f.don(1, { ngay: '2027-01-02', status: 3 })); const hai = f.don(2, { ngay: '2027-01-12' }), ba = f.don(3, { ngay: '2027-01-13', status: 3 }); for (const d of [hai, ba]) f.ghi(ma(1, 1), d, `đổi ${ma(1, 1)}`);
  const xem = async () => { const [v] = (await f.trang()).can; assert.equal(v.tieuDe, 'Một mã ghi ở 2 đơn'); return { dong: v.dong.filter((x) => /^(Trước|Sau)/.test(x)).map((x) => x.split(' · ').slice(0, 2).join(' · ')), chinh: v.nut.filter((n) => !n.phu).map((n) => n.nhan), nhac: v.nhac }; };
  assert.deepEqual(await xem(), { dong: ['Trước: đơn 2 ngày 12/01 · chưa gửi', 'Sau: đơn 3 ngày 13/01 · đã gửi'], chinh: ['Giữ đơn sau'], nhac: 'Đơn 2: mã voucher này đã đổi ở đơn 3, kiểm lại giúp em trước khi gửi quà.' });
  f.trangThai(hai, 2); assert.deepEqual(await xem(), { dong: ['Trước: đơn 2 ngày 12/01 · đã gửi', 'Sau: đơn 3 ngày 13/01 · đã gửi'], chinh: ['Giữ đơn trước'], nhac: 'Đơn 2 và đơn 3 cùng ghi một mã voucher, kiểm lại giúp em xem gói nào có quà.' });
  f.trangThai(ba, 1); assert.deepEqual(await xem(), { dong: ['Trước: đơn 2 ngày 12/01 · đã gửi', 'Sau: đơn 3 ngày 13/01 · chưa gửi'], chinh: ['Giữ đơn trước'], nhac: 'Đơn 3: mã voucher này đã đổi ở đơn 2, kiểm lại giúp em trước khi gửi quà.' });
  // Hai cửa hàng trùng số đơn: thêm tên cửa hàng, không thì đọc không ra đơn nào.
  f.phat(1, 2, f.don(4, { ngay: '2027-01-02', status: 3 })); for (const [i, pos] of [P, Q].entries()) f.ghi(ma(1, 2), f.don(21, { pos, ngay: `2027-01-1${4 + i}` }), `đổi ${ma(1, 2)}`);
  const trung = (await f.trang()).can.find((v) => v.khoa.startsWith('1-2|'))!, ten = trung.nhac!.match(/Đơn 21 (.+): mã voucher này đã đổi ở đơn 21 (.+), kiểm/); assert.ok(ten && ten[1] !== ten[2], trung.nhac!); assert.ok(trung.dong.some((x) => x.startsWith(`Trước: đơn 21 ${ten[2]} ngày 14/01`)));
});

void test('đơn được giữ huỷ: hỏi đơn kia có quà không, trả lời xong thì hết, đơn cũ sống lại là hỏi lại', async (t) => {
  const f = await dung(t); f.phat(1, 1, f.don(1, { ngay: '2027-01-02', status: 3 })); const hai = f.don(2, { ngay: '2027-01-12' }), ba = f.don(3, { ngay: '2027-01-13' }); for (const d of [hai, ba]) f.ghi(ma(1, 1), d, `đổi ${ma(1, 1)}`);
  await f.bam((await f.trang()).can[0], 'Giữ đơn trước'); f.trangThai(hai, 6);
  let [v] = (await f.trang()).can; assert.equal(v.tieuDe, 'Đơn này có quà không?'); assert.deepEqual(v.nut.map((n) => n.nhan), ['Có quà, tính đơn này'], 'chưa gửi thì không tặng nữa là xoá mã khỏi ghi chú'); assert.equal((await kiemMa(f.db, CHU, ma(1, 1), NAY)).tieuDe, 'Mã đã đổi ở đơn 3', 'chưa trả lời thì mã vẫn khoá');
  assert.equal((await quyetViec(f.db, CHU, { to: '1-1', don: ba, loai: 'go_qua', chon: 'xem' }, NAY)).status, 409, 'chưa gửi thì không nhận câu "không có quà"');
  f.trangThai(ba, 2); [v] = (await f.trang()).can; assert.deepEqual(v.nut.map((n) => n.nhan), ['Có quà, tính đơn này', 'Không có quà']); await f.bam(v, 'Có quà, tính đơn này'); assert.deepEqual(await f.tieuDe(), []);
  f.trangThai(hai, 1); assert.deepEqual(await f.tieuDe(), ['Một mã ghi ở 2 đơn'], 'đơn từng được giữ mở lại thì không âm thầm lấy lại mã');
  // Lại bỏ đơn 3 thì câu "có quà" của lần trước hết nghĩa.
  await f.bam((await f.trang()).can[0], 'Giữ đơn trước'); assert.equal(f.raw.prepare("SELECT COUNT(*) AS n FROM voucher_quyet WHERE loai='tinh_lai'").get()?.n, 0); const r = await f.trang(); assert.deepEqual(r.can.map((x) => x.tieuDe), ['Gói đã gửi, trong gói có quà không?']); assert.ok(r.to[0].doi && 'so' in r.to[0].doi && r.to[0].doi.so === '2');
  // Trả lời "không có quà" thì đơn 2 huỷ là mã về lại khách, không xét lại đơn 3 nữa.
  await f.bam(r.can[0], 'Không có quà'); f.trangThai(hai, 6); assert.equal(f.tt(await f.trang(), '1-1'), 'giu'); assert.deepEqual(await f.tieuDe(), ['Đơn đổi quà đã huỷ hoặc hoàn']);
});

void test('tờ "đã đổi" ở một đơn không có quà: chủ và giám đốc mở lại được mã, bấm nhầm thì hoàn tác được', async (t) => {
  const f = await dung(t); f.phat(1, 1, f.don(1, { ngay: '2027-01-02', status: 3 })); const hai = f.don(2, { ngay: '2027-01-12' }); f.ghi(ma(1, 1), hai, `khách có voucher ${ma(1, 1)}`);
  const nut = async (u = CHU) => (await f.trang(u)).to[0].moLai; assert.equal(f.tt(await f.trang(), '1-1'), 'doi'); assert.equal(await nut(), null, 'đơn chưa gửi thì xoá mã khỏi ghi chú là xong');
  assert.equal((await quyetViec(f.db, CHU, { to: '1-1', don: hai, loai: 'khong_ro', chon: 'phat' }, NAY)).status, 409);
  f.trangThai(hai, 3); const gui = await nut(); assert.deepEqual(gui, { to: '1-1', don: hai, loai: 'khong_ro', chon: 'phat' }); assert.deepEqual(await nut(GD), gui); for (const u of [NV, nguoi('director', { posIds: [Q] })]) assert.equal(await nut(u), null, u.role);
  assert.equal((await quyetViec(f.db, NV, gui!, NAY)).status, 403); assert.equal((await quyetViec(f.db, nguoi('director', { posIds: [Q] }), gui!, NAY)).status, 403); assert.equal((await quyetViec(f.db, CHU, { ...gui!, chon: 'doi' }, NAY)).status, 409, 'chỉ nhận đúng câu mở lại');
  assert.equal((await quyetViec(f.db, GD, gui!, NAY)).body.ok, true); let r = await f.trang(); assert.equal(f.tt(r, '1-1'), 'giu'); assert.deepEqual(r.can, []); assert.equal((await kiemMa(f.db, NV, ma(1, 1), NAY)).tieuDe, 'Dùng được để đổi quà');
  assert.equal(r.daQuyet[0].nhan, 'Đơn này không phải đổi quà'); assert.equal((await quyetViec(f.db, CHU, { ...r.daQuyet[0].gui, chon: null }, NAY)).body.ok, true); r = await f.trang(); assert.equal(f.tt(r, '1-1'), 'doi');
});

void test('ghi chú viết "chưa đổi": hai nút ngang nhau, kèm nguyên văn ghi chú; người không thấy đủ mã thì không có nguyên văn', async (t) => {
  const f = await dung(t); f.phat(1, 1, f.don(1, { ngay: '2027-01-02', status: 3 })); f.ghi(ma(1, 1), f.don(2, { ngay: '2027-01-12' }), `khách có voucher ${ma(1, 1)} chưa đổi, gọi lại hỏi`); f.ghi(ma(1, 2), f.don(3, { ngay: '2027-01-13' }), `không đổi ${ma(1, 2)}`);
  const can = (await f.trang()).can; assert.deepEqual(can.map((v) => v.tieuDe), ['Ghi chú viết "không" hoặc "chưa" cạnh chữ đổi', 'Chưa rõ đơn này có đổi quà không']);
  for (const [i, chu] of [`Ghi chú: "không đổi ${ma(1, 2)}"`, `Ghi chú: "khách có voucher ${ma(1, 1)} chưa đổi, gọi lại hỏi"`].entries()) { assert.deepEqual(can[i].nut.map((n) => [n.nhan, !!n.phu]), [['Không phải đổi quà', true], ['Là đổi quà', true]]); assert.ok(can[i].dong.includes(chu), can[i].dong.join(' | ')); }
  for (const v of (await f.trang(NV)).can) { assert.ok(!v.dong.some((x) => x.startsWith('Ghi chú: "'))); assert.ok(!JSON.stringify(v).includes(ma(1, 1)) && !JSON.stringify(v).includes(ma(1, 2))); assert.deepEqual(v.nut, []); }
  await f.bam(can[1], 'Không phải đổi quà'); assert.equal(f.tt(await f.trang(), '1-1'), 'giu'); await f.bam(can[0], 'Là đổi quà'); assert.equal(f.tt(await f.trang(), '1-2'), 'doi'); assert.deepEqual(await f.tieuDe(), []);
});

void test('đơn khác cũng ghi "kèm", phát nhầm vào chính đơn đổi quà: hỏi, trả lời xong là hết', async (t) => {
  const f = await dung(t); f.ghi(ma(1, 1), f.don(1, { ngay: '2027-01-02', status: 3 }), `KÈM ${ma(1, 1)}`); f.ghi(ma(1, 1), f.don(2, { ngay: '2027-01-12' }), `KÈM ${ma(1, 1)}`);
  let [v] = (await f.trang()).can; assert.equal(v.tieuDe, 'Chưa rõ đơn này có đổi quà không'); assert.deepEqual(v.nut.map((n) => n.nhan), ['Không phải đổi quà', 'Là đổi quà']); assert.equal(f.tt(await f.trang(), '1-1'), 'giu');
  await f.bam(v, 'Không phải đổi quà'); let r = await f.trang(); assert.deepEqual(r.can, []); assert.equal(f.tt(r, '1-1'), 'giu'); assert.equal(r.daQuyet[0].nhan, 'Đơn này không phải đổi quà');
  // Bấm phát vào đúng đơn khách đang đổi quà: "Là đổi quà" gỡ luôn chỗ phát nhầm.
  const d = f.don(3, { ngay: '2027-01-20' }); assert.equal((await phatTo(f.db, NV, { ma: ma(1, 2), don: '3' }, NAY)).body.ok, true); f.ghi(ma(1, 2), d, `ĐỔI ${ma(1, 2)}`);
  [v] = (await f.trang()).can; assert.equal(v.tieuDe, 'Đã phát cho đơn này mà ghi chú lại viết "đổi"'); await f.bam(v, 'Là đổi quà'); r = await f.trang(); assert.deepEqual(r.can, []); assert.equal(f.tt(r, '1-2'), 'doi');
  assert.deepEqual({ ...f.raw.prepare('SELECT don_phat,phat_luc,phat_boi,sdt FROM voucher_ma WHERE bo=1 AND stt=2').get() }, { don_phat: null, phat_luc: null, phat_boi: null, sdt: null });
});

void test('hoàn tác: câu "không tính", "không cho" luôn còn để sửa lại, các câu khác giữ 20 câu gần nhất', async (t) => {
  const f = await dung(t), them = (i: number, loai: string, chon: string, luc: string) => { f.raw.prepare('INSERT INTO voucher_quyet (ma,don,loai,chon,boi,luc) VALUES (?,?,?,?,?,?)').run(ma(1, 1), `${P}:${i}`, loai, chon, 'Chủ', luc); };
  them(1, 'khach_khac', 'khong', '2027-01-01T00:00:00'); for (let i = 2; i <= 31; i++) them(i, 'chua_qua', 'xem', `2027-01-02T00:00:${String(i).padStart(2, '0')}`); them(99, 'goi', 'roi', '2027-01-05T00:00:00');
  const ds = (await f.trang()).daQuyet; assert.equal(ds.length, 21); assert.equal(ds.at(-1)?.nhan, 'Không cho khách khác đổi'); assert.ok(ds[0].dong.includes('đơn 31')); assert.ok(ds.every((x) => x.gui.loai !== ('goi' as string)));
});

void test('mã ghi sai: gợi ý mã gần giống, chọn thì tính như ghi đúng, "Không phải voucher" thì bỏ qua', async (t) => {
  const f = await dung(t), sai = `${ma(1, 1).slice(0, 5)}${ma(1, 1)[5] === '3' ? '4' : '3'}`, d = f.don(2, { ngay: '2027-01-12' });
  f.phat(1, 1, f.don(1, { ngay: '2027-01-02', status: 3 })); f.ghi(sai, d, `đổi XX-Y1-${sai}`);
  const [v] = (await f.trang()).can; assert.equal(v.tieuDe, 'Mã ghi sai, không có trong danh sách'); assert.deepEqual(v.nut.map((n) => n.nhan), [`Là ${du(1, 1)}`, 'Không phải voucher']);
  await f.bam(v, `Là ${du(1, 1)}`); let r = await f.trang(); assert.deepEqual(r.can, []); assert.equal(f.tt(r, '1-1'), 'doi'); assert.equal(r.daQuyet[0].nhan, `"${sai}" là ${du(1, 1)}`);
  assert.equal((await quyetViec(f.db, CHU, { ...r.daQuyet[0].gui, chon: null }, NAY)).body.ok, true); r = await f.trang(); assert.equal(f.tt(r, '1-1'), 'giu'); assert.equal(r.can.length, 1);
  await f.bam(r.can[0], 'Không phải voucher'); r = await f.trang(); assert.deepEqual(r.can, []); assert.equal(f.tt(r, '1-1'), 'giu');
  assert.equal((await quyetViec(f.db, CHU, { chu: sai, don: d, loai: 'doc_sai', chon: 'la:ZZZZZ9' }, NAY)).status, 400);
  // Đơn huỷ thì không bắt ai xem nữa.
  await quyetViec(f.db, CHU, { chu: sai, don: d, loai: 'doc_sai', chon: null }, NAY); f.trangThai(d, 6); assert.deepEqual(await f.tieuDe(), []);
});

void test('Nên gọi: khách nhận hàng đủ 14 ngày mà chưa đổi, sắp xếp, đã gọi, đơn mới chưa ghi mã', async (t) => {
  const f = await dung(t);
  f.phat(1, 1, f.don(1, { ngay: '2027-01-01', status: 3, giao: '2027-01-06T03:00:00' })); // đúng 14 ngày
  f.phat(1, 2, f.don(2, { ngay: '2027-01-01', status: 3, giao: '2027-01-07T03:00:00', sdt: KHAC })); // 13 ngày
  f.phat(1, 3, f.don(3, { ngay: '2027-01-01', status: 2, sdt: '0900000003' })); // chưa nhận hàng
  f.phat(1, 4, f.don(4, { ngay: '2026-12-26', status: 3, sdt: '0900000004', ten: 'Khách D' })); f.phat(2, 4, f.don(5, { ngay: '2026-12-27', status: 3, sdt: '84900000004', ten: 'Khách D' })); // một khách hai tờ
  f.phat(1, 5, f.don(6, { ngay: '2026-12-26', status: 3, sdt: '0900000005' })); f.ghi(ma(1, 5), f.don(7, { ngay: '2027-01-12', sdt: '0900000005' }), `đổi ${ma(1, 5)}`); // đã đổi
  f.don(80, { ngay: '2027-01-13', sdt: '0900000004' }); f.don(8, { ngay: '2027-01-15', sdt: '0900000004' }); f.don(9, { ngay: '2026-12-20', sdt: '0900000001' }); f.don(10, { ngay: '2027-01-16', sdt: '0900000001', status: 6 });
  const r = await f.trang();
  assert.deepEqual(r.goi.map((g) => [g.khoa, g.to.length, g.donMoi?.so ?? null, g.nhanNgay, g.conNgay]), [['1-4', 2, '8', '2026-12-26', 26], ['1-1', 1, null, '2027-01-06', 26]]);
  assert.equal(r.goi[0].qua, 'Quà 1, Quà 2');
  // Đơn có ghi một mã bất kỳ thì không phải "mua lại mà quên ghi mã".
  f.ghi(ma(2, 4), f.don(12, { ngay: '2027-01-17', sdt: '0900000004' }), `đổi ${ma(2, 4)}`); assert.deepEqual((await f.trang()).goi.map((g) => [g.khoa, g.to.length, g.donMoi?.so ?? null])[0], ['1-4', 1, '8']);
  f.raw.exec("DELETE FROM voucher_don WHERE don LIKE '%:12'"); f.raw.exec("DELETE FROM raw_pos_orders WHERE id LIKE '%:12'");
  assert.equal((await quyetViec(f.db, NV, { to: '1-4', loai: 'goi', chon: 'roi' }, NAY)).body.ok, true, 'ai có trang cũng đánh dấu đã gọi được');
  assert.deepEqual((await f.trang()).goi.map((g) => [g.khoa, g.daGoi]), [['1-1', false], ['1-4', true]]);
  assert.equal((await quyetViec(f.db, nguoi('staff', { posIds: [Q] }), { to: '1-1', loai: 'goi', chon: 'roi' }, NAY)).status, 403);
  await quyetViec(f.db, NV, { to: '1-4', loai: 'goi', chon: null }, NAY); assert.equal((await f.trang()).goi[0].daGoi, false);
  // Gọi là gọi cho khách: khách đổi xong tờ đã đánh dấu thì tờ còn lại vẫn là đã gọi, hoàn tác ở tờ nào cũng bỏ dấu cho cả khách.
  await quyetViec(f.db, NV, { to: '1-4', loai: 'goi', chon: 'roi' }, NAY); f.ghi(ma(1, 4), f.don(14, { ngay: '2027-01-18', sdt: '0900000004' }), `đổi ${ma(1, 4)}`);
  assert.deepEqual((await f.trang()).goi.map((g) => [g.khoa, g.daGoi]), [['1-1', false], ['2-4', true]]);
  await quyetViec(f.db, NV, { to: '2-4', loai: 'goi', chon: null }, NAY); assert.ok((await f.trang()).goi.every((g) => !g.daGoi)); assert.equal(f.raw.prepare("SELECT COUNT(*) AS n FROM voucher_quyet WHERE loai='goi'").get()?.n, 0);
});

void test('"đã mua lại": chỉ đơn tạo sau khi khách nhận hàng, không phải đơn đang kèm tờ khác; đơn ở cửa hàng khác thì không lộ số đơn', async (t) => {
  const f = await dung(t), goi = async (u = CHU) => (await f.trang(u)).goi.map((g) => [g.khoa, g.donMoi?.so ?? null]);
  f.phat(1, 1, f.don(1, { ngay: '2026-12-26', status: 3, giao: '2026-12-29T03:00:00' })); f.don(2, { ngay: '2026-12-28', status: 3 }); assert.deepEqual(await goi(), [['1-1', null]], 'đơn đặt trước lúc nhận tờ');
  f.phat(2, 1, f.don(3, { ngay: '2027-01-15', status: 2 })); assert.deepEqual(await goi(), [['1-1', null]], 'đơn đang kèm một tờ khác');
  f.don(4, { pos: Q, ngay: '2027-01-16' }); assert.deepEqual(await goi(), [['1-1', '4']]);
  const [g] = (await f.trang(nguoi('director', { posIds: [P] }))).goi; assert.deepEqual(g.donMoi, { so: null, ngay: '2027-01-16', link: null });
});

void test('"Vừa phát" gồm hôm qua và hôm nay theo giờ Việt Nam; đơn thiếu ngày tạo không làm hỏng trang', async (t) => {
  const f = await dung(t); f.phat(1, 1, f.don(1), '2027-01-18T16:59:59'); f.phat(1, 2, f.don(2), '2027-01-18T17:00:00'); f.phat(1, 3, f.don(3), '2027-01-19T13:00:00'); f.phat(1, 4, f.don(4), '2027-01-20T01:59:00');
  assert.deepEqual((await f.trang()).vua, ['1-4', '1-3', '1-2']);
  const d = f.don(5); f.ghi(ma(1, 1), d, `đổi ${ma(1, 1)}`); for (const cot of ['created_at=NULL', "created_at=''", 'created_at=NULL,updated_at=NULL']) { f.raw.exec(`UPDATE raw_pos_orders SET ${cot} WHERE id='${d}'`); const r = await f.trang(); assert.equal(f.tt(r, '1-1'), 'doi', cot); }
});

void test('chủ hệ thống bỏ tờ, mở lại, sửa loại quà; người khác không làm được', async (t) => {
  const f = await dung(t); f.phat(1, 1, f.don(1, { ngay: '2027-01-02', status: 3 })); f.ghi(ma(1, 1), f.don(2), `đổi ${ma(1, 1)}`);
  for (const u of [GD, NV]) assert.equal((await suaBo(f.db, u, { action: 'bo_to', to: '1-2' }, NAY)).status, 403);
  assert.equal((await suaBo(f.db, CHU, { action: 'bo_to', to: '1-1' }, NAY)).status, 409);
  assert.equal((await suaBo(f.db, CHU, { action: 'bo_to', to: '1-2', lyDo: 'Rách' }, NAY)).body.ok, true); let r = await f.trang(); assert.equal(f.tt(r, '1-2'), 'bo'); assert.equal(r.to[1].lyDo, 'Rách');
  assert.equal((await phatTo(f.db, CHU, { ma: ma(1, 2), don: '2' }, NAY)).body.tieuDe, 'Tờ này đã bỏ, không dùng được');
  assert.equal((await suaBo(f.db, CHU, { action: 'mo_to', to: '1-2' }, NAY)).body.ok, true); assert.equal(f.tt(await f.trang(), '1-2'), 'chua');
  const sua = (x: object) => suaBo(f.db, CHU, { action: 'sua', bo: 1, ten: 'Tên mới', han: '2027-02-20', tuKhoa: ['men', 'men', ' ', 'bào tử'], ...x }, NAY);
  assert.equal((await sua({})).body.ok, true); r = await f.trang(); assert.deepEqual([r.bo[0].ten, r.bo[0].han, r.bo[0].tuKhoa], ['Tên mới', '2027-02-20', ['men', 'bào tử']]); assert.equal(r.han, null, 'hai bộ khác hạn thì không có hạn chung');
  for (const x of [{ ten: '' }, { han: '2027-02-30' }, { han: '2027-13-01' }, { han: '20/02/2027' }, { tuKhoa: 'men' }]) assert.equal((await sua(x)).status, 400, JSON.stringify(x));
  // Tên dài có biểu tượng ở đúng chỗ cắt: không để lại nửa biểu tượng, câu Nhật ký vẫn mã hoá được.
  const dai = await sua({ ten: `${'a'.repeat(79)}😀b` }); assert.equal(dai.body.ok, true); assert.doesNotThrow(() => encodeURIComponent(dai.ghi)); assert.equal((await f.trang()).bo[0].ten, `${'a'.repeat(79)}😀`); assert.deepEqual((await f.trang()).bo.map((x) => x.dau), ['XX-Y1-', 'XX-Y2-']);
  assert.equal((await sua({ bo: 9 })).status, 404); assert.equal((await suaBo(f.db, CHU, { action: 'xoá hết' }, NAY)).status, 400);
});

void test('đổi hạn dùng: mọi loại quà hoặc một loại, chỉ chủ hệ thống; tờ tính lại theo hạn mới ngay', async (t) => {
  const f = await dung(t), doi = (x: object, u = CHU) => suaBo(f.db, u, { action: 'doi_han', ...x }, NAY);
  f.phat(1, 1, f.don(1, { ngay: '2027-01-02', status: 3 })); f.phat(2, 1, f.don(2, { ngay: '2027-01-03', status: 3, sdt: KHAC }), '2027-01-10T04:00:00', KHAC);
  for (const u of [GD, NV]) assert.equal((await doi({ han: '2027-06-30' }, u)).status, 403);
  for (const han of ['', '2027-02-30', '30/06/2027', '2027-6-30', 20270630, null]) assert.equal((await doi({ han })).status, 400, String(han));
  assert.equal((await doi({ han: '2027-06-30', bo: 9 })).status, 404);
  let r = await f.trang(); assert.equal(r.han, HAN, 'bị từ chối thì hạn giữ nguyên'); assert.deepEqual([f.tt(r, '1-1'), f.tt(r, '2-1')], ['giu', 'giu']);
  const ca = await doi({ han: '2027-06-30' });
  assert.deepEqual(ca.body, { ok: true, han: '2027-06-30', soBo: 2 }); assert.equal(ca.ghi, `Đổi hạn dùng voucher, cả 2 loại quà: ${HAN} thành 2027-06-30`);
  r = await f.trang(); assert.equal(r.han, '2027-06-30'); assert.deepEqual(r.bo.map((b) => [b.ten, b.han]), [['Quà 1', '2027-06-30'], ['Quà 2', '2027-06-30']], 'đổi hạn không đụng tên quà');
  // Rút hạn của một loại quà về trước hôm nay: tờ khách đang giữ của loại đó thành quá hạn ngay, loại kia không đổi.
  const mot = await doi({ han: '2027-01-19', bo: 2 });
  assert.deepEqual(mot.body, { ok: true, han: '2027-01-19', soBo: 1 }); assert.equal(mot.ghi, 'Đổi hạn dùng voucher, loại quà 2: 2027-06-30 thành 2027-01-19');
  r = await f.trang(); assert.equal(r.han, null, 'hai loại quà khác hạn thì không có hạn chung'); assert.deepEqual(r.bo.map((b) => b.han), ['2027-06-30', '2027-01-19']); assert.deepEqual([f.tt(r, '1-1'), f.tt(r, '2-1')], ['giu', 'qua_han']);
  assert.equal((await kiemMa(f.db, CHU, ma(2, 1), NAY)).tieuDe, 'Hết hạn từ ngày 20/01/2027');
  // Kéo dài lại (số loại quà gửi dạng chữ như app): hết quá hạn, kiểm mã lại dùng được.
  assert.equal((await doi({ han: '2027-03-31', bo: '2' })).body.ok, true); r = await f.trang(); assert.equal(f.tt(r, '2-1'), 'giu'); assert.equal((await kiemMa(f.db, CHU, ma(2, 1), NAY)).mau, 'tot');
  // Hạn đúng bằng hôm nay: còn dùng được hết ngày.
  assert.equal((await doi({ han: '2027-01-20' })).body.soBo, 2); r = await f.trang(); assert.equal(r.conNgay, 0); assert.deepEqual([f.tt(r, '1-1'), f.tt(r, '2-1')], ['giu', 'giu']);
});

void test('hạn dùng cho app: loại quà và hạn, không có mã; chỉ chủ hệ thống được đổi; tắt voucher thì báo tắt', async (t) => {
  const f = await dung(t), r = await xemBo(f.db, CHU, NAY), chung = (await f.trang()).conNgay;
  assert.deepEqual(r, { bat: true, homNay: '2027-01-20', sua: true, bo: [{ id: 1, ten: 'Quà 1', han: HAN, conNgay: chung }, { id: 2, ten: 'Quà 2', han: HAN, conNgay: chung }] }); assert.equal(chung, 26);
  for (const u of [GD, NV]) { const x = await xemBo(f.db, u, NAY); assert.equal(x.bat && x.sua, false); }
  assert.ok(!JSON.stringify(r).includes(ma(1, 1)) && !JSON.stringify(r).includes('XX-Y1-'), 'không có mã, không có phần đầu mã');
  await suaBo(f.db, CHU, { action: 'doi_han', han: '2027-01-18', bo: 1 }, NAY);
  const s = await xemBo(f.db, NV, NAY); assert.deepEqual(s.bat && s.bo.map((b) => b.conNgay), [-2, 26]);
  f.raw.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('voucher_v1','{\"on\":false}','x')").run();
  assert.deepEqual(await xemBo(f.db, CHU, NAY), { bat: false });
});
