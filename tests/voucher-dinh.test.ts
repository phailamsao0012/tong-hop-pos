// Đính voucher cho khách, phát ngẫu nhiên, tự gắn đơn và lịch sử tờ (28/12/2026). Mã, tên, số điện thoại đều giả.
import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { env } from 'cloudflare:workers';
import type { SessionUser } from '../lib/auth/auth';
import { openPhoneRef, phoneRef } from '../lib/auth/phone-privacy';
import type { SourceOrder } from '../lib/pancake/pancake';
import { docNgauNhien, KHOA_NGAU_NHIEN } from '../lib/voucher/bang';
import { xoaHanThu } from '../lib/voucher/han-thu';
import { lichSuTo } from '../lib/voucher/lich-su';
import { docVoucherTrongDon } from '../lib/voucher/moc-dong-bo';
import { trangVoucher, type TrangVoucher } from '../lib/voucher/so-lieu';
import { kiemGhi, kiemMa, phatTo, quyetViec, suaBo } from '../lib/voucher/thao-tac';
import { dinhMa, goDinh, timKhach } from '../lib/voucher/thao-tac-dinh';
import * as dinhRoute from '../app/api/voucher/dinh/route';
import * as khachRoute from '../app/api/voucher/khach/route';
import * as kiemRoute from '../app/api/voucher/kiem/route';
import * as lichSuRoute from '../app/api/voucher/lich-su/route';
import { du, ma, NAY, nguoi, P, Q, voucherThu } from './support/voucher-thu';
import { loginAs, logout } from './support/session';

Object.assign(env as object, { AUTH_SECRET: 'khoa-gia-cho-bai-kiem' });
const PHUT = 60000, NGAY = 86400000, A = '0900000001', B = '0900000002';
const ai = (x: Partial<SessionUser> = {}) => nguoi(x.role ?? 'staff', { userId: 'u-a', displayName: 'Nhân viên A', ...x }) as SessionUser;
const chu = nguoi('owner', { userId: 'u-chu', displayName: 'Chủ' }) as SessionUser;
const luc = (now: number) => new Date(now).toISOString().slice(0, 19);
async function dung(t: TestContext) {
  const f = await voucherThu([[], []], [1, 2]);
  t.after(() => { logout(); xoaHanThu(); f.raw.close(); });
  for (const [sdt, ten] of [[A, 'Khách A'], [B, 'Khách B']]) f.raw.prepare("INSERT INTO pos_customers (id,pos_id,customer_id,phone,name,fetched_at) VALUES (?,?,?,?,?,'2027-01-01')").run(`${P}:${sdt}`, P, sdt, sdt, ten);
  const keo = (so: number | string, now: number, note = '', x: Partial<SourceOrder> = {}, pos = P) => docVoucherTrongDon(f.db, pos, [{ id: so, note, status: 1, ...x } as SourceOrder], new Date(now).toISOString());
  const su = async (to = '1-1', u: SessionUser = chu, now = NAY) => (await lichSuTo(f.db, u, to, now))!.dong;
  const kiem = (now = NAY, u: SessionUser = chu, stt = 1) => kiemMa(f.db, u, ma(1, stt), now);
  const dinh = async (sdt: string, x: { u?: SessionUser; don?: string | null; now?: number; stt?: number; pos?: string } = {}) => (await dinhMa(f.db, x.u ?? chu, { ma: du(1, x.stt ?? 1), sdt, pos: x.pos ?? P, ...('don' in x ? { don: x.don } : { don: null }) }, x.now ?? NAY)).body;
  return { ...f, keo, su, kiem, dinh };
}

void test('chưa có dòng cài đặt thì mọi bộ phát ngẫu nhiên; danh sách rỗng là tắt', async (t) => {
  const f = await dung(t);
  f.raw.prepare('DELETE FROM app_settings WHERE key=?').run(KHOA_NGAU_NHIEN);
  assert.equal((await docNgauNhien(f.db))(1), true);
  f.raw.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES (?,'{\"bo\":[2]}','x')").run(KHOA_NGAU_NHIEN);
  const co = await docNgauNhien(f.db); assert.equal(co(1), false); assert.equal(co(2), true);
});

void test('phát ngẫu nhiên: tờ chưa ghi phát là chưa dùng, mã trơn trong ghi chú là đã dùng, KÈM thì chưa', async (t) => {
  const f = await dung(t);
  assert.deepEqual([(await f.kiem()).ketQua, (await f.kiem()).dinhDuoc, (await f.kiem()).phatDuoc], ['chua_dung', true, false]);
  f.ghi(ma(1, 1), f.don(1), du(1, 1)); f.ghi(ma(1, 2), f.don(2, { sdt: B }), `ĐỔI ${du(1, 2)}`); f.ghi(ma(1, 3), f.don(3, { sdt: B }), `KÈM ${du(1, 3)}`);
  assert.equal((await f.kiem()).ketQua, 'da_dung'); assert.equal((await f.kiem(NAY, chu, 2)).ketQua, 'da_dung'); assert.equal((await f.kiem(NAY, chu, 3)).ketQua, 'chua_dung');
  const r = await trangVoucher(f.db, chu, NAY) as TrangVoucher;
  assert.deepEqual(r.can, []); assert.equal(r.tong.chua, 0); assert.equal(r.tong.doi, 2); assert.equal(r.ngauNhien, true); assert.deepEqual(r.goi, []);
  assert.equal((await phatTo(f.db, chu, { ma: ma(1, 5), don: '1' }, NAY)).body.ok, false);
  f.trangThai(`${P}:1`, 6); assert.equal((await f.kiem()).ketQua, 'chua_dung', 'đơn huỷ thì mã mở lại');
  assert.equal((await kiemMa(f.db, chu, ma(1, 4), Date.parse('2027-02-20T02:00:00Z'))).ketQua, 'het_han');
});

void test('đính là đã dùng ngay; gửi lại không ghi thêm; khách khác bị từ chối', async (t) => {
  const f = await dung(t), r = await f.dinh(A);
  assert.equal(r.ok, true, r.tieuDe); assert.equal(r.dinh?.choDon, true); assert.equal(r.dinh?.khach, 'Khách A');
  assert.equal((await f.kiem()).ketQua, 'da_dung');
  const dem = () => f.raw.prepare("SELECT COUNT(*) AS n FROM voucher_su WHERE viec='dinh'").get()?.n;
  assert.equal((await f.dinh(A)).ok, true); assert.equal(dem(), 1);
  const khac = await f.dinh(B); assert.equal(khac.ok, false); assert.equal(khac.canSua, 'ma'); assert.match(khac.tieuDe, /đã đính/); assert.equal(dem(), 1);
  assert.equal((await f.dinh(A, { stt: 2, pos: 'khong-co' })).canSua, 'khach');
});

void test('hai người đính cùng lúc: đúng một người được', async (t) => {
  const f = await dung(t);
  await f.dinh(A, { stt: 9 });
  const r = await Promise.all([f.dinh(A), f.dinh(B, { u: { ...chu, userId: 'u-khac' } })]);
  assert.equal(r.filter((x) => x.ok).length, 1); assert.equal((await f.su()).filter((d) => d.viec === 'dinh').length, 1);
});

void test('khách có đơn hôm nay: hỏi, chọn thì gắn; đơn lạ hoặc của khách khác thì không', async (t) => {
  const f = await dung(t), don = f.don(1, { luc: luc(NAY - 90 * PHUT) }), khac = f.don(2, { luc: luc(NAY), sdt: B });
  const hoi = await f.dinh(A, { don: undefined });
  assert.equal(hoi.ok, false); assert.equal(hoi.canSua, 'don'); assert.deepEqual(hoi.chonDon?.map((d) => d.id), [don]);
  assert.equal((await f.dinh(A, { don: khac })).canSua, 'don');
  const r = await f.dinh(A, { don }); assert.equal(r.ok, true); assert.equal(r.dinh?.don?.so, '1');
});

void test('chờ đơn: đơn về đúng số, đúng cửa hàng, sau lúc đính thì tự gắn vào đơn đầu tiên', async (t) => {
  const f = await dung(t), thay = f.don(1, { luc: luc(NAY - 10 * PHUT) });
  await f.dinh(A); // người đính đã thấy đơn 1 mà không chọn
  f.don(2, { luc: luc(NAY + PHUT), pos: Q }); await f.keo(2, NAY + 2 * PHUT, '', {}, Q);
  f.don(3, { luc: luc(NAY + PHUT), sdt: B }); await f.keo(3, NAY + 2 * PHUT);
  assert.equal((await f.kiem()).dinh?.choDon, true, `không gắn ${thay} hay đơn khác`);
  f.don(5, { luc: luc(NAY + 9 * PHUT), sdt: '84900000001' }); f.don(4, { luc: luc(NAY + 5 * PHUT) }); await f.keo(4, NAY + 10 * PHUT); await f.keo(5, NAY + 10 * PHUT);
  assert.equal((await f.kiem()).dinh?.don?.so, '4');
  assert.deepEqual((await f.su()).filter((d) => d.viec !== 'kiem').map((d) => [d.viec, d.ai, d.don?.so ?? null]), [['gan_don', 'Web', '4'], ['dinh', 'Chủ', null]]);
  f.trangThai(`${P}:4`, 6); await f.keo(4, NAY + 20 * PHUT, '', { status: 6 });
  assert.equal((await f.kiem()).ketQua, 'chua_dung'); assert.ok((await f.su()).some((d) => d.viec === 'mo_lai' && d.don?.so === '4'));
  assert.equal((await f.dinh(B, { now: NAY + 21 * PHUT })).ok, true, 'mã mở lại thì đính được cho khách khác');
});

void test('lên đơn ngay trước lúc đính mà đơn chưa về web: vẫn gắn trong 30 phút', async (t) => {
  const f = await dung(t); await f.dinh(A);
  f.don(1, { luc: luc(NAY - 20 * PHUT) }); await f.keo(1, NAY + 3 * PHUT);
  assert.equal((await f.kiem()).dinh?.don?.so, '1');
  await f.dinh(B, { stt: 2 }); f.don(2, { sdt: B, luc: luc(NAY - 40 * PHUT) }); await f.keo(2, NAY + 3 * PHUT);
  assert.equal((await f.kiem(NAY, chu, 2)).dinh?.choDon, true);
});

void test('ghi chú có mã: đúng khách đã đính thì gắn chung, khách khác thì hỏi và trả lời được', async (t) => {
  const f = await dung(t); await f.dinh(A);
  f.don(1, { luc: luc(NAY + PHUT) }); await f.keo(1, NAY + 2 * PHUT, `ĐỔI ${du(1, 1)}`);
  let r = await trangVoucher(f.db, chu, NAY + 3 * PHUT) as TrangVoucher; assert.deepEqual(r.can, []); assert.equal(r.dinh[0].don?.so, '1');
  f.don(2, { luc: luc(NAY + 5 * PHUT), sdt: B }); await f.keo(2, NAY + 6 * PHUT, du(1, 1));
  r = await trangVoucher(f.db, chu, NAY + 7 * PHUT) as TrangVoucher; assert.equal(r.can.length, 1); assert.equal(r.can[0].tieuDe, 'Mã đã đính cho khách khác');
  const [giu, tinh] = r.can[0].nut;
  assert.equal((await quyetViec(f.db, chu, tinh.gui, NAY + 8 * PHUT)).body.ok, true);
  assert.equal((await f.kiem()).dinh, null); assert.equal(((await trangVoucher(f.db, chu, NAY)) as TrangVoucher).to[0].tt, 'doi');
  assert.equal((await quyetViec(f.db, chu, { ...tinh.gui, chon: null }, NAY + 9 * PHUT)).body.ok, true);
  assert.equal((await quyetViec(f.db, chu, giu.gui, NAY + 10 * PHUT)).body.ok, true);
  assert.equal((await f.kiem()).dinh?.don?.so, '1');
  const viec = (await f.su()).map((d) => d.viec); for (const v of ['viec', 'tra_loi', 'hoan_tac']) assert.ok(viec.includes(v as never), v);
});

void test('quá 3 ngày chưa có đơn thì vào Cần xem; đã xem thì hết', async (t) => {
  const f = await dung(t); await f.dinh(A);
  const can = async (now: number) => ((await trangVoucher(f.db, chu, now)) as TrangVoucher).can;
  assert.equal((await can(NAY + 2 * NGAY)).length, 0);
  const [v] = await can(NAY + 3 * NGAY + PHUT); assert.equal(v.tieuDe, 'Đã đính mã mà chưa thấy đơn'); assert.deepEqual(v.mo, []); assert.deepEqual(v.nut.map((n) => n.nhan), ['Gỡ đính', 'Đã xem']);
  assert.equal((await quyetViec(f.db, chu, v.nut[1].gui, NAY + 3 * NGAY + PHUT)).body.ok, true); assert.equal((await can(NAY + 4 * NGAY)).length, 0);
});

void test('gỡ: người đính trong ngày, chủ lúc nào cũng được, người khác không; lịch sử còn nguyên', async (t) => {
  const f = await dung(t), a = ai({ team: 'cskh' }), b = ai({ userId: 'u-b', displayName: 'Nhân viên B', team: 'cskh' });
  const r = await f.dinh(A, { u: a }); assert.equal(r.ok, true); assert.equal(r.goDuoc, true);
  const go = async (u: SessionUser, now = NAY) => (await goDinh(f.db, u, '1-1', now)).body;
  assert.equal((await go(b)).ok, false); assert.match((await go(b)).dong.join(' '), /Nhờ chủ hệ thống hoặc giám đốc/);
  assert.equal((await go(a, NAY + NGAY)).ok, false); assert.equal((await kiemMa(f.db, a, ma(1, 1), NAY + NGAY)).goNhac, 'Nhờ chủ hệ thống hoặc giám đốc');
  assert.equal((await go(chu, NAY + NGAY)).ok, true); assert.equal((await f.kiem()).ketQua, 'chua_dung'); assert.equal((await go(chu)).ok, true);
  assert.deepEqual((await f.su()).filter((d) => ['dinh', 'go'].includes(d.viec)).map((d) => d.viec), ['go', 'dinh']);
  assert.throws(() => f.raw.exec('DELETE FROM voucher_su'), /không xoá được/); assert.throws(() => f.raw.exec("UPDATE voucher_su SET chu=''"), /không sửa được/);
});

void test('che theo quyền: tài khoản lọc theo bộ phận chỉ thấy khách mình đính', async (t) => {
  const f = await dung(t), a = ai({ team: 'cskh' }), b = ai({ userId: 'u-b', displayName: 'Nhân viên B', team: 'cskh' });
  await f.dinh(A, { u: a });
  const cua = await kiemMa(f.db, a, ma(1, 1), NAY), nguoiKhac = await kiemMa(f.db, b, ma(1, 1), NAY);
  assert.ok(cua.dinh?.khach); assert.ok(!cua.dinh?.sdt?.includes(A)); assert.equal(nguoiKhac.dinh?.khach, null); assert.equal(nguoiKhac.dinh?.ai, null);
  const xem = JSON.stringify([await trangVoucher(f.db, b, NAY), await f.su('1-1', b), nguoiKhac]);
  for (const s of [A, 'Khách A', 'Nhân viên A', ma(1, 1)]) assert.ok(!xem.replace(JSON.stringify(nguoiKhac.ma), '').includes(s) || s === ma(1, 1), s);
  assert.ok(!JSON.stringify([await trangVoucher(f.db, b, NAY), await f.su('1-1', b)]).includes(ma(1, 1)), 'lịch sử và danh sách không có mã đủ');
});

void test('tìm khách: đúng quyền sẵn có, số luôn che, có đơn hôm nay; gõ đủ số lạ thì cho đính số mới', async (t) => {
  const f = await dung(t); f.don(1, { luc: luc(NAY - PHUT) }); f.don(2, { luc: luc(NAY - 2 * NGAY) }); f.don(3, { luc: luc(NAY), status: 6 });
  const r = (await timKhach(f.db, chu, '0001', NAY)).body; assert.equal(r.khach.length, 1); assert.deepEqual(r.khach[0].don.map((d) => d.so), ['1']); assert.ok(!JSON.stringify(r).includes(A));
  assert.equal((await openPhoneRef(r.khach[0].ref))?.phone, A);
  assert.equal((await timKhach(f.db, chu, 'Khách', NAY)).body.khach.length, 2);
  // Nhân viên không giữ khách nào: không thấy khách, cũng không được biết khách có đơn.
  const nv = ai({ team: 'cskh' }), la = (await timKhach(f.db, nv, A, NAY)); assert.equal(la.body.khach.length, 0); assert.equal(la.body.soMoi?.sdt, A); assert.ok(!la.ghi.includes(A));
  const d = await f.dinh(A, { u: nv, don: undefined }); assert.equal(d.ok, true); assert.equal(d.chonDon, null); assert.ok(!d.tieuDe.includes('Khách A'));
  assert.equal((await f.kiem()).dinh?.don?.so, '1', 'đơn vừa lên thì web tự gắn');
});

void test('chống dò vẫn nguyên ở đường đính; mã sai không ghi gì', async (t) => {
  const f = await dung(t), a = ai();
  for (let i = 0; i < 20; i++) await dinhMa(f.db, a, { ma: `ZZZZ${10 + i}`, sdt: A, pos: P, don: null }, NAY);
  const r = await f.dinh(A, { u: a }); assert.equal(r.ok, false); assert.match(r.tieuDe, /Thử sai nhiều lần/); assert.equal((await kiemMa(f.db, a, ma(1, 1), NAY)).ketQua, 'cho');
  assert.equal((await f.dinh(A)).ok, true, 'chủ hệ thống không bị chờ');
});

void test('lịch sử: kiểm mã, bỏ tờ, mở lại, đổi hạn đều có dòng; đổi hạn hiện ở mọi tờ của bộ', async (t) => {
  const f = await dung(t); await f.kiem();
  await suaBo(f.db, chu, { action: 'bo_to', to: '1-1', lyDo: 'Rách' }, NAY); await suaBo(f.db, chu, { action: 'mo_to', to: '1-1' }, NAY); await suaBo(f.db, chu, { action: 'doi_han', han: '2027-03-01', bo: 1 }, NAY);
  assert.deepEqual((await f.su()).map((d) => d.viec), ['doi_han', 'mo_to', 'bo', 'kiem']); assert.equal((await f.su('1-7')).length, 1); assert.equal((await f.su('2-1')).length, 0);
});

void test('lên bản trên dữ liệu đang có: chép việc cũ thành lịch sử một lần, không báo lại việc cũ', async (t) => {
  const f = await dung(t); f.phat(1, 1, f.don(1, { status: 3 })); f.ghi(ma(1, 2), f.don(2, { sdt: B }), `ĐỔI ${du(1, 2)}`);
  await f.keo(9, NAY); await f.keo(9, NAY + PHUT);
  assert.deepEqual((await f.su()).map((d) => d.viec), ['phat']); assert.deepEqual((await f.su('1-2')).map((d) => d.viec), ['ghi_chu']);
});

void test('các đường mới: 403 nói rõ trang hay nút, Nhật ký không có mã hay số điện thoại', async (t) => {
  const f = await dung(t); Object.assign(env as object, { DB: f.db }); f.raw.exec("UPDATE voucher_bo SET han='2099-12-31'");
  const gui = (body: unknown) => new Request('http://local/api/voucher/x', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const ref = await phoneRef(P, A);
  const moi: [string, (r: Request) => Promise<Response>, unknown][] = [['kiem', kiemRoute.POST, { ma: ma(1, 1) }], ['khach', khachRoute.POST, { q: A }], ['dinh', dinhRoute.POST, { ma: ma(1, 1), ref, don: null }], ['lich-su', lichSuRoute.POST, { to: '1-1' }]];
  await loginAs(f.raw, 'staff', { views: ['calls'] });
  for (const [ten, goi, body] of moi) { const r = await goi(gui(body)); assert.equal(r.status, 403, ten); assert.equal((await r.json() as { loai403: string }).loai403, 'trang'); }
  await loginAs(f.raw, 'owner');
  for (const [ten, goi, body] of moi) {
    const r = await goi(gui(body)), dau = decodeURIComponent([...r.headers.values()].join(' ')); assert.equal(r.status, 200, `${ten}: ${await r.clone().text()}`);
    assert.ok(!dau.includes(ma(1, 1)) && !dau.includes(A), `${ten}: ${dau}`);
  }
  assert.equal((await kiemGhi(f.db, chu, ma(1, 1))).body.ketQua, 'da_dung');
  const nut = await quyetViec(f.db, ai(), { to: '1-1', loai: 'hai_don', don: `${P}:1`, chon: 'khong' }); assert.equal(nut.body.loai403, 'nut');
});
