// Số của trang Voucher và các nút trên trang (lib/voucher/so-lieu.ts, thao-tac.ts). Mã, tên, số điện thoại đều giả.
import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { huyPhat, kiemMa, phatTo, quyetViec, suaBo } from '../lib/voucher/thao-tac';
import { trangVoucher, type GuiQuyet, type TrangVoucher, type ViecXem } from '../lib/voucher/so-lieu';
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
  assert.deepEqual([chua.mau, chua.tieuDe, chua.phatDuoc, chua.ma], ['luu_y', 'Mã thật nhưng chưa ghi là đã phát', true, du(1, 2)]);
  for (const q of [du(1, 1), ma(1, 1), ma(1, 1).toLowerCase(), ` ${ma(1, 1).slice(0, 3)} ${ma(1, 1).slice(3)} `]) {
    const r = await kiem(q); assert.equal(r.tieuDe, 'Dùng được', q); assert.equal(r.mau, 'tot'); assert.equal(r.ghiChu, `ĐỔI ${du(1, 1)}, tặng Quà 1`); assert.equal(r.phatDuoc, false); assert.ok(r.dong.some((d) => d.includes('0900000001')));
  }
  assert.ok(!(await kiem(ma(1, 1), NV)).dong.join().includes('0900000001'), 'nhân viên không thấy đủ số');
  assert.ok(!(await kiem(ma(1, 1), nguoi('staff', { team: 'sale' }))).dong.join().includes('Khách A'), 'tài khoản theo bộ phận không thấy khách');
  assert.equal((await kiem(ma(1, 1), CHU, Date.parse('2027-02-15T16:59:59Z'))).tieuDe, 'Dùng được');
  const het = await kiem(ma(1, 1), CHU, Date.parse('2027-02-15T17:00:00Z')); assert.equal(het.tieuDe, 'Hết hạn từ ngày 16/02/2027'); assert.equal(het.ghiChu, null);
  assert.equal((await kiem(ma(1, 2), CHU, Date.parse('2027-02-15T17:00:00Z'))).tieuDe, 'Hết hạn từ ngày 16/02/2027', 'tờ chưa phát mà hết hạn cũng không dùng được');
  f.ghi(ma(1, 1), f.don(2, { ngay: '2027-01-12' }), `đổi ${ma(1, 1)}`);
  const doi = await kiem(ma(1, 1)); assert.equal(doi.tieuDe, 'Mã đã đổi ở đơn 2'); assert.equal(doi.mau, 'xau'); assert.equal(doi.ghiChu, null);
  assert.equal((await kiem(ma(1, 1), nguoi('staff', { posIds: [Q] }))).tieuDe, 'Mã đã đổi ở một đơn khác');
  f.raw.prepare("UPDATE voucher_ma SET bo_luc='2027-01-10T00:00:00',bo_ly_do='Mất tờ' WHERE bo=1 AND stt=3").run();
  const bo = await kiem(ma(1, 3)); assert.equal(bo.tieuDe, 'Tờ này đã bỏ, không dùng được'); assert.ok(bo.dong.includes('Lý do: Mất tờ'));
  const sai = await kiem(`${ma(1, 1).slice(0, 5)}${ma(1, 1)[5] === '3' ? '4' : '3'}`); assert.equal(sai.tieuDe, 'Không có mã này trong 20 tờ'); assert.match(sai.dong[0], /Gần giống một mã có thật/); assert.equal(sai.ma, null);
  assert.equal((await kiem('')).mau, 'thuong'); assert.equal((await kiem('ab')).tieuDe, 'Gõ đủ 6 ký tự cuối của mã'); assert.equal((await kiem('09000')).tieuDe, 'Gõ đủ số điện thoại');
  assert.equal((await kiem(`${ma(1, 1)} ${ma(1, 2)}`)).tieuDe, 'Không có mã này trong 20 tờ', 'hai mã một lúc thì không chọn hộ');
  // Theo số điện thoại: ưu tiên tờ khách còn giữ.
  f.phat(2, 4, f.don(9, { ngay: '2027-01-15', status: 3 }));
  const sdt = await kiem('0900 000 001'); assert.equal(sdt.tieuDe, 'Dùng được'); assert.ok(sdt.dong.includes(`Mã: ${du(2, 4)}`));
  assert.equal((await kiem('+84900000001')).tieuDe, 'Dùng được'); assert.equal((await kiem('0911111111')).tieuDe, 'Chưa thấy tờ nào phát cho số này');
  assert.equal((await kiem('0900000001', nguoi('staff', { posIds: [Q] }))).tieuDe, 'Chưa thấy tờ nào phát cho số này', 'ngoài phạm vi cửa hàng thì không tra ra');
});

void test('phát một tờ: gắn đơn, báo lại đúng, không phát hai lần, một đơn một tờ', async (t) => {
  const f = await dung(t), phat = async (m: string, d: string, pos?: string, u = CHU) => (await phatTo(f.db, u, { ma: m, don: d, ...(pos ? { pos } : {}) }, NAY)).body;
  f.don(11, { ngay: '2027-01-20', sdt: '84900000001' }); f.don(12, { ngay: '2027-01-20', sdt: KHAC }); f.don(13, { ngay: '2027-01-20', status: 6 });
  const r = await phat(ma(1, 1), ' #11 ');
  assert.equal(r.ok, true); assert.equal(r.tieuDe, `Đã phát ${du(1, 1)}`); assert.ok(r.dong.includes('Còn 9 tờ Quà 1 chưa phát.')); assert.equal(r.to, '1-1');
  assert.deepEqual({ ...f.raw.prepare('SELECT don_phat,phat_luc,phat_boi,sdt FROM voucher_ma WHERE bo=1 AND stt=1').get() }, { don_phat: `${P}:11`, phat_luc: '2027-01-20T02:00:00', phat_boi: 'Người thử', sdt: '0900000001' });
  assert.deepEqual((await f.trang()).vua, ['1-1']); assert.equal((await kiemMa(f.db, CHU, ma(1, 1), NAY)).tieuDe, 'Dùng được');
  const lai = await phat(ma(1, 1), '11'); assert.equal(lai.ok, true); assert.match(lai.tieuDe, /đã ghi cho đơn 11 rồi/);
  assert.match((await phat(ma(1, 1), '12')).tieuDe, /đã phát rồi/);
  const hai = await phat(ma(1, 2), '11'); assert.equal(hai.ok, false); assert.equal(hai.tieuDe, 'Đơn 11 đã có một tờ');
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
  assert.equal((await huy('1-2')).tieuDe, 'Chỉ sửa được tờ phát trong hôm nay'); assert.equal((await huy('1-2', GD)).ok, true);
  assert.equal((await huy('1-3', CHU)).tieuDe, 'Khách đã đổi quà bằng tờ này'); assert.equal((await huy('1-4', CHU)).tieuDe, 'Tờ này không phát ở trang Voucher'); assert.equal((await huyPhat(f.db, CHU, '9-9', NAY)).status, 404);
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
  await f.bam(r.can[1], 'Cho đổi'); await f.bam((await f.trang()).can[0], 'Đã gỡ'); assert.deepEqual(await f.tieuDe(), []);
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
  assert.equal((await quyetViec(f.db, CHU, { ...v.nut[0].gui, chon: 'bậy' }, NAY)).status, 400); assert.equal((await quyetViec(f.db, CHU, { to: '1-4', don: 'x', loai: '__proto__', chon: 'khong' }, NAY)).status, 400);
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
  for (const x of [{ ten: '' }, { han: '2027-02-30' }, { han: '20/02/2027' }, { tuKhoa: 'men' }]) assert.equal((await sua(x)).status, 400, JSON.stringify(x));
  assert.equal((await sua({ bo: 9 })).status, 404); assert.equal((await suaBo(f.db, CHU, { action: 'xoá hết' }, NAY)).status, 400);
});
