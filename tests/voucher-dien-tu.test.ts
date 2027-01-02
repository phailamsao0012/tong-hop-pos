// Voucher điện tử gửi khách qua Zalo (docs/plans/2027-01-02-voucher-dien-tu): mỗi dòng của bảng tình huống trong plan có một bài. Mã, mức giảm, khách đều giả.
import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { env } from 'cloudflare:workers';
import * as anhRoute from '../app/api/voucher/dien-tu/anh/route';
import * as huyRoute from '../app/api/voucher/dien-tu/huy/route';
import * as loaiRoute from '../app/api/voucher/dien-tu/loai/route';
import * as dtRoute from '../app/api/voucher/dien-tu/route';
import type { SessionUser } from '../lib/auth/auth';
import { SAU_AO, TRUOC_AO } from '../lib/demo/voucher-hinh';
import { maAo } from '../lib/demo/voucher';
import type { SourceOrder } from '../lib/pancake/pancake';
import { KHOA_DIEN_TU, maMoi } from '../lib/voucher/dien-tu';
import { anhDt, huyDt, luuLoai, taoDt, trangDienTu } from '../lib/voucher/dien-tu-viec';
import { xoaHanThu } from '../lib/voucher/han-thu';
import { lichSuTo } from '../lib/voucher/lich-su';
import { docVoucherTrongDon } from '../lib/voucher/moc-dong-bo';
import { tenGon } from '../lib/voucher/khuon-anh';
import { docMuc, timMuc, type MucGiam } from '../lib/voucher/muc-giam';
import { lechMot } from '../lib/voucher/nhan-ma';
import { trangVoucher, type TrangVoucher } from '../lib/voucher/so-lieu';
import { kiemGhi, phatTo, suaBo } from '../lib/voucher/thao-tac';
import { dinhMa, goDinh, timKhach } from '../lib/voucher/thao-tac-dinh';
import { loginAs, logout } from './support/session';
import { NAY, nguoi, P, Q, voucherThu } from './support/voucher-thu';

Object.assign(env as object, { AUTH_SECRET: 'khoa-gia-cho-bai-kiem' });
const A = '0900000001', B = '0900000002', C = '0900000003', NGAY = 86400000;
const MUC: MucGiam[] = [{ tu: 100, tuHon: false, den: 200, denHet: false, giam: 10 }, { tu: 200, tuHon: false, den: 300, denHet: true, giam: 20 }, { tu: 500, tuHon: true, den: null, denHet: false, giam: 50 }];
const chu = nguoi('owner', { userId: 'u-chu', displayName: 'Chủ' }) as SessionUser;
/** Nhân viên CSKH cầm khách A và C; người khác cầm khách B. Đường từ tài khoản web tới mã POS đi qua hồ sơ nhân sự. */
const nv = (so: 1 | 2) => nguoi('staff', { userId: `u-nv${so}`, displayName: `Nhân viên ${so}`, email: `nv${so}@thu` } as Partial<SessionUser>) as SessionUser;

async function dung(t: TestContext) {
  const f = await voucherThu([[], []], [1, 2]);
  t.after(() => { logout(); xoaHanThu(); f.raw.close(); });
  for (const so of [1, 2]) {
    f.raw.prepare("INSERT INTO pos_users (id,pos_id,user_id,name,email,fetched_at) VALUES (?,?,?,?,?,'2027-01-01')").run(`${P}:cs${so}`, P, `cs${so}`, `Nhân viên ${so} CSKH`, `nv${so}@thu`);
    f.raw.prepare("INSERT INTO users (id,email,name,password_hash,role,disabled,created_at,updated_at) VALUES (?,?,?,'-','staff',0,'2027-01-01','2027-01-01')").run(`u-nv${so}`, `nv${so}@thu`, `Nhân viên ${so}`);
  }
  for (const [sdt, ten, ai] of [[A, 'Khách A', 'cs1'], [B, 'Khách B', 'cs2'], [C, 'Khách C', 'cs1']]) f.raw.prepare("INSERT INTO pos_customers (id,pos_id,customer_id,phone,name,assigned_user_id,fetched_at) VALUES (?,?,?,?,?,?,'2027-01-01')").run(`${P}:${sdt}`, P, sdt, sdt, ten, ai);
  const loai = async (x: Record<string, unknown> = {}) => (await luuLoai(f.db, chu, { ten: 'Loại thử', dau: 'DT1-', tu: '2027-01-10', han: '2027-01-31', muc: MUC, truoc: TRUOC_AO, sau: SAU_AO, ...x }, NAY)).body;
  const id = (await loai()).id!;
  const tao = async (sdt: string, u: SessionUser = chu, now = NAY, bo = id) => (await taoDt(f.db, u, { bo, sdt, pos: P }, now)).body;
  const kiem = async (ma: string, sdt: string | null, u: SessionUser = chu, now = NAY, giaTri: number | null = null) => (await kiemGhi(f.db, u, ma, now, { mua: sdt ? [{ pos: P, sdt, phone: sdt }] : [], giaTri })).body;
  const dungMa = async (ma: string, sdt: string, x: { u?: SessionUser; now?: number; van?: boolean; don?: string | null } = {}) => (await dinhMa(f.db, x.u ?? chu, { ma, sdt, pos: P, don: x.don === undefined ? null : x.don, vanDung: x.van }, x.now ?? NAY)).body;
  const keo = (so: number, now: number, note = '', x: Partial<SourceOrder> = {}) => docVoucherTrongDon(f.db, P, [{ id: so, note, status: 1, ...x } as SourceOrder], new Date(now).toISOString());
  const su = async (to: string, u: SessionUser = chu, now = NAY) => (await lichSuTo(f.db, u, to, now))?.dong ?? null;
  return { ...f, id, loai, tao, kiem, dungMa, keo, su };
}

void test('mức giảm: đúng hai đầu từng khoảng, khoảng trống giữa hai mức thì chưa đủ mức', () => {
  const g = (n: number) => timMuc(MUC, n)?.giam ?? null;
  assert.deepEqual([99, 100, 199, 200, 300, 301, 500, 501].map(g), [null, 10, 10, 20, 20, null, null, 50]);
  assert.equal(docMuc([{ tu: 1, tuHon: false, den: 5, denHet: true, giam: 1 }, { tu: 5, tuHon: false, den: null, denHet: false, giam: 2 }]), null, 'chồng nhau ở số 5');
  for (const sai of [[{ tu: -1, giam: 1 }], [{ tu: 1, den: 1, giam: 1 }], [{ tu: 1, giam: 0 }], 'x', [{ tu: 1.5, giam: 2 }]]) assert.equal(docMuc(sai), null);
});

void test('mã mới: đủ 6 ký tự dễ đọc, không lệch một ký tự với mã nào đã có', () => {
  const co = new Set(maAo());
  for (let i = 0; i < 300; i++) { const m = maMoi(co); assert.match(m, /^[ACDEFHJKMNPRTUVWXY3479]{6}$/); assert.match(m, /\d/); assert.match(m, /[A-Z]/); assert.ok(![...co].some((x) => x === m || lechMot(x, m))); co.add(m); }
});

void test('tạo: gắn khách ngay nhưng chưa phải đã dùng; bấm lại ra voucher cũ; huỷ rồi mới có mã mới; mã giấy y nguyên', async (t) => {
  const f = await dung(t), giay = () => JSON.stringify(f.raw.prepare('SELECT * FROM voucher_ma WHERE bo<=2 ORDER BY ma').all()), truoc = giay(), cu = await trangVoucher(f.db, chu, NAY) as TrangVoucher;
  const a = await f.tao(A, nv(1)), v = a.voucher!;
  assert.deepEqual([a.ok, a.moi, v.tt, v.khach, v.ai], [true, true, 'chua_dung', 'Khách A', 'Nhân viên 1']); assert.match(v.ma, /^DT1-[A-Z0-9]{6}$/);
  assert.equal(f.raw.prepare('SELECT COUNT(*) AS n FROM voucher_dinh').get()?.n, 0, 'tạo không đụng bảng đính');
  const lai = await f.tao(A, nv(1)); assert.deepEqual([lai.ok, lai.moi, lai.voucher?.ma], [true, false, v.ma]);
  assert.equal((await huyDt(f.db, nv(2), v.to, NAY)).status ?? (await huyDt(f.db, nv(2), v.to, NAY)).ma, 404, 'người khác team không thấy');
  assert.equal((await huyDt(f.db, nv(1), v.to, NAY)).body.ok, true);
  assert.equal((await f.kiem(v.ma, A)).tieuDe, 'Voucher đã huỷ'); assert.equal((await f.dungMa(v.ma, A, { van: true })).ok, false);
  const moi = await f.tao(A, nv(1)); assert.equal(moi.moi, true); assert.notEqual(moi.voucher!.ma, v.ma);
  assert.equal(giay(), truoc);
  const sau = await trangVoucher(f.db, chu, NAY) as TrangVoucher; assert.deepEqual([sau.tong, sau.bo, sau.can], [cu.tong, cu.bo, cu.can], 'số của voucher giấy không đổi');
});

void test('hai người cùng tạo cho một khách: cùng một mã', async (t) => {
  const f = await dung(t), ra = await Promise.all([f.tao(A, nv(1)), f.tao(A), f.tao(A, nv(1))]);
  assert.equal(new Set(ra.map((r) => r.voucher?.ma)).size, 1); assert.equal(f.raw.prepare('SELECT COUNT(*) AS n FROM voucher_dien_tu').get()?.n, 1); assert.equal(f.raw.prepare('SELECT COUNT(*) AS n FROM voucher_ma WHERE bo>2').get()?.n, 1);
});

void test('kiểm: đúng khách xanh, sai khách đỏ và vẫn dùng được, chưa chọn khách thì nhắc chọn', async (t) => {
  const f = await dung(t), v = (await f.tao(A)).voucher!;
  const d = await f.kiem(v.ma, A, chu, NAY, 250); assert.deepEqual([d.mau, d.tieuDe, d.dinhDuoc, d.dienTu?.khachDung, d.dienTu?.giam], ['tot', 'Đúng khách, chưa dùng', true, true, 20]); assert.ok(d.dong.includes('Giảm 20đ'));
  assert.ok((await f.kiem(v.ma, A, chu, NAY, 400)).dong.includes('Chưa đủ mức giảm'));
  const s = await f.kiem(v.ma, B); assert.deepEqual([s.mau, s.tieuDe, s.dinhDuoc, s.dienTu?.dungDuoc, s.dienTu?.canhBao], ['xau', 'Thông tin khách hàng không đúng', false, true, ['sai_khach']]);
  const k = await f.kiem(v.ma.slice(-6).toLowerCase(), null); assert.deepEqual([k.mau, k.dienTu?.khachDung], ['luu_y', null]);
});

void test('sai khách: câu báo không lộ tên, số khách thật hay người tạo cho nhân viên khác', async (t) => {
  const f = await dung(t), v = (await f.tao(A, nv(1))).voucher!, r = await f.kiem(v.ma, B, nv(2));
  assert.equal(r.tieuDe, 'Thông tin khách hàng không đúng'); assert.equal(r.dienTu?.capCho, null);
  const lo = /Khách A|0900000001|0001|Nhân viên 1/; assert.doesNotMatch(JSON.stringify(r), lo);
  assert.doesNotMatch(JSON.stringify(await f.dungMa(v.ma, B, { u: nv(2) })), lo);
  // Dùng xong, đọc lịch sử và danh sách: vẫn không thấy khách của người khác.
  assert.equal((await f.dungMa(v.ma, B, { u: nv(2), van: true })).ok, true);
  assert.doesNotMatch(JSON.stringify([await f.kiem(v.ma, B, nv(2)), await f.su(v.to, nv(2)), await trangDienTu(f.db, nv(2), NAY)]), lo);
  // Người cấp mã không thấy tên, số của khách đã dùng sai (khách của người khác).
  assert.doesNotMatch(JSON.stringify([await f.su(v.to, nv(1)), (await trangDienTu(f.db, nv(1), NAY)).ds, await f.kiem(v.ma, A, nv(1))]), /Khách B|0900000002|0002/);
});

void test('Vẫn dùng: thiếu vanDung thì dừng lại với câu đỏ; có thì dùng, lịch sử ghi cả hai khách, chủ hệ thống thấy Dùng sai khách', async (t) => {
  const f = await dung(t), v = (await f.tao(A, nv(1))).voucher!;
  const r1 = await f.dungMa(v.ma, B, { u: nv(2) }); assert.deepEqual([r1.ok, r1.mau, r1.dienTu?.dungDuoc], [false, 'xau', true]);
  const r2 = await f.dungMa(v.ma, B, { u: nv(2), van: true }); assert.equal(r2.ok, true, r2.tieuDe);
  const dong = (await f.su(v.to))!, viec = dong.map((d) => d.viec); for (const x of ['tao', 'dinh']) assert.ok(viec.includes(x), viec.join()); assert.ok(dong.some((d) => d.khach === 'Khách A')); assert.ok(dong.some((d) => d.khach === 'Khách B' && /Sai khách/.test(d.chiTiet)));
  const p = await trangDienTu(f.db, chu, NAY); assert.deepEqual([p.tong.saiKhach, p.ds[0].saiKhach, p.ds[0].tt], [1, true, 'da_dung']);
  const lai = await f.dungMa(v.ma, A, { van: true }); assert.equal(lai.ok, false, 'đã dùng thì không dùng lại được');
});

void test('quá hạn và chưa tới ngày: báo đỏ đúng ngày, vẫn dùng được', async (t) => {
  const f = await dung(t), v = (await f.tao(A, chu, NAY - 15 * NGAY)).voucher!; assert.equal(v.tt, 'chua_toi', 'tạo và gửi trước ngày được');
  const s = await f.kiem(v.ma, A, chu, NAY - 15 * NGAY); assert.deepEqual([s.mau, s.tieuDe, s.dienTu?.dungDuoc], ['xau', 'Chưa tới ngày áp dụng', true]);
  assert.equal((await f.kiem(v.ma, A, chu, Date.parse('2027-01-31T16:59:00Z'))).mau, 'tot', 'hết ngày cuối vẫn còn hạn');
  const q = Date.parse('2027-01-31T17:01:00Z'), r = await f.kiem(v.ma, A, chu, q); assert.deepEqual([r.tieuDe, r.dienTu?.canhBao], ['Voucher quá hạn từ ngày 01/02/2027', ['qua_han']]);
  assert.equal((await f.dungMa(v.ma, A, { now: q })).ok, false); assert.equal((await f.dungMa(v.ma, A, { now: q, van: true })).ok, true);
  assert.equal((await f.tao(B, chu, q)).ok, false, 'loại hết hạn thì không tạo mới');
});

void test('hai người bấm Dùng cùng lúc: một người được', async (t) => {
  const f = await dung(t), v = (await f.tao(A)).voucher!, ra = await Promise.all([f.dungMa(v.ma, A, { u: nv(1) }), f.dungMa(v.ma, B, { u: nv(2), van: true })]);
  assert.equal(ra.filter((r) => r.ok).length, 1, ra.map((r) => r.tieuDe).join(' | ')); assert.equal(f.raw.prepare('SELECT COUNT(*) AS n FROM voucher_dinh').get()?.n, 1);
});

void test('huỷ và dùng cùng lúc: chỉ một bên xong', async (t) => {
  const f = await dung(t), v = (await f.tao(A)).voucher!, [h, d] = await Promise.all([huyDt(f.db, chu, v.to, NAY), f.dungMa(v.ma, A)]);
  assert.equal([h.body.ok, d.ok].filter(Boolean).length, 1);
  const w = (await f.tao(C)).voucher!; await f.dungMa(w.ma, C); assert.equal((await huyDt(f.db, chu, w.to, NAY)).body.tieuDe, 'Voucher đã dùng, không huỷ được');
});

void test('dùng khi đơn chưa về: chờ rồi tự gắn; đơn huỷ thì mã mở lại', async (t) => {
  const f = await dung(t), v = (await f.tao(A)).voucher!, r = await f.dungMa(v.ma, A); assert.ok(r.dong.some((s) => /chờ đơn/.test(s)));
  const sau = NAY + 20 * 60000, luc = new Date(sau).toISOString().slice(0, 19); f.don(7, { luc }); await f.keo(7, sau);
  const k = await f.kiem(v.ma, A, chu, sau); assert.match(k.tieuDe, /^Đã dùng ở đơn 7, ngày /);
  assert.equal((await trangDienTu(f.db, chu, sau)).ds[0].don?.so, '7');
  f.trangThai(`${P}:7`, 6); await f.keo(7, sau + 60000, '', { status: 6 });
  assert.equal((await f.kiem(v.ma, A, chu, sau + 120000)).tieuDe, 'Đúng khách, chưa dùng');
});

void test('mã viết trong ghi chú đơn: đúng khách là đã dùng; đơn khách khác vẫn tính đã dùng và lên Cần xem', async (t) => {
  const f = await dung(t), v = (await f.tao(A)).voucher!, w = (await f.tao(C)).voucher!;
  f.ghi(v.ma.slice(-6), f.don(1, { ngay: '2027-01-15' }), v.ma); f.ghi(w.ma.slice(-6), f.don(2, { ngay: '2027-01-15', sdt: B, ten: 'Khách B' }), w.ma);
  assert.match((await f.kiem(v.ma, A)).tieuDe, /^Đã dùng ở đơn 1/); assert.match((await f.kiem(w.ma, C)).tieuDe, /^Đã dùng ở đơn 2/);
  const r = await trangVoucher(f.db, chu, NAY) as TrangVoucher; assert.equal(r.can.length, 1); assert.match(JSON.stringify(r.can), new RegExp(`"to":"${w.to}"`));
  const p = await trangDienTu(f.db, chu, NAY); assert.equal(p.tong.saiKhach, 1); assert.equal(p.tong.daDung, 2);
});

void test('khách mua mà không đưa mã: voucher còn nguyên', async (t) => {
  const f = await dung(t), v = (await f.tao(A)).voucher!; f.don(3, { luc: '2027-01-20T01:30:00' }); await f.keo(3, NAY + 60000, 'giao nhanh');
  assert.equal((await f.kiem(v.ma, A)).tieuDe, 'Đúng khách, chưa dùng');
});

void test('quyền: nhân viên chỉ tạo và thấy khách mình cầm; cửa hàng ngoài phạm vi thì không', async (t) => {
  const f = await dung(t);
  const r = await f.tao(B, nv(1)); assert.deepEqual([r.ok, r.voucher], [false, null]); assert.doesNotMatch(JSON.stringify(r), /Khách B/);
  assert.equal((await f.tao('0911111111', nv(1))).ok, false); assert.equal((await f.tao('0911111111')).ok, false, 'khách chưa có trên web');
  await f.tao(A); await f.tao(B); await f.tao(C);
  assert.deepEqual((await trangDienTu(f.db, nv(1), NAY)).ds.map((x) => x.khach).sort(), ['Khách A', 'Khách C']); assert.equal((await trangDienTu(f.db, chu, NAY)).ds.length, 3);
  const b = (await trangDienTu(f.db, nv(2), NAY)).ds[0]; assert.equal(await anhDt(f.db, nv(1), b.to, 'truoc', NAY), null); assert.doesNotMatch(JSON.stringify(await f.su(b.to, nv(1))), /Khách B|0002|Chủ/);
  const ngoai = nguoi('staff', { ...nv(1), posIds: [Q] } as Partial<SessionUser>) as SessionUser; assert.equal((await trangDienTu(f.db, ngoai, NAY)).ds.length, 0); assert.equal((await f.tao(A, ngoai)).ok, false);
  const doc = JSON.stringify((await trangDienTu(f.db, nv(1), NAY)).ds); assert.doesNotMatch(doc, /0900000001/, 'số điện thoại vẫn che như các trang khác');
  assert.equal((await timKhach(f.db, nv(1), 'Khách B', NAY)).body.khach.length, 0);
});

void test('Leader, Mentor: chỉ khách của team mình', async (t) => {
  const f = await dung(t), ld = nguoi('lead', { userId: 'u-ld', displayName: 'Leader', team: 'cskh', nguoiXem: ['cs1'] } as Partial<SessionUser>) as SessionUser;
  await f.tao(A); await f.tao(B);
  assert.deepEqual((await trangDienTu(f.db, ld, NAY)).ds.map((x) => x.khach), ['Khách A']);
});

void test('ảnh: đúng hình nền của loại, ghi lịch sử mở lại một lần cho hai mặt', async (t) => {
  const f = await dung(t), v = (await f.tao(A)).voucher!, sau = NAY + 10 * 60000;
  const a = await anhDt(f.db, chu, v.to, 'truoc', sau); assert.equal(a?.ma, v.ma); assert.equal(a?.ten, 'Khách A'); assert.ok(a?.nen.endsWith(TRUOC_AO)); await anhDt(f.db, chu, v.to, 'sau', sau + 1000);
  assert.equal((await f.su(v.to, chu, sau))!.filter((d) => d.viec === 'mo_anh').length, 1);
});

void test('tên dài rút gọn, không lấn sang mã', () => {
  assert.equal(tenGon('Trần Văn An', 16), 'Trần Văn An'); const d = tenGon('Công ty TNHH Chăn nuôi Hoàng Gia Phát Đạt Thịnh Vượng', 16); assert.ok(Array.from(d).length <= 28, d); assert.match(d, /^Công … .*Vượng$/);
  assert.match(tenGon('Nguyenvanmotcaitenratladaikhongcodaucach', 12), /…$/);
});

void test('tắt riêng voucher điện tử: không tạo mới, mã đã gửi vẫn kiểm và dùng được', async (t) => {
  const f = await dung(t), v = (await f.tao(A)).voucher!;
  f.raw.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES (?,'{\"on\":false}','x')").run(KHOA_DIEN_TU);
  assert.equal((await f.tao(C)).ok, false); assert.equal((await f.tao(A)).voucher?.ma, v.ma); assert.equal((await trangDienTu(f.db, chu, NAY)).tao, false);
  assert.equal((await f.dungMa(v.ma, A)).ok, true);
});

void test('loại voucher: chỉ chủ hệ thống; kiểm đủ tên, ngày, mức, hình; sửa giữ hình cũ và phần đầu mã', async (t) => {
  const f = await dung(t), v = (await f.tao(A)).voucher!;
  for (const r of ['director', 'lead', 'staff'] as const) assert.equal((await luuLoai(f.db, nguoi(r), {}, NAY)).status, 403);
  for (const [sai, x] of Object.entries({ dau: { dau: 'D-' }, trungDau: { dau: 'XX-Y1A-' }, trung: { dau: 'DT1-' }, ngay: { dau: 'DT2-', tu: '2027-02-30' }, nguoc: { dau: 'DT2-', tu: '2027-03-01', han: '2027-02-01' }, muc: { dau: 'DT2-', muc: [{ tu: 1, giam: -1 }] }, rong: { dau: 'DT2-', muc: [] }, hinh: { dau: 'DT2-', truoc: 'AAAA' } })) assert.equal((await f.loai(x)).ok, false, sai);
  assert.equal((await f.loai({ id: f.id, ten: 'Tên mới', han: '2027-02-10', dau: 'KHAC-', truoc: undefined, sau: undefined })).ok, true);
  const p = await trangDienTu(f.db, chu, NAY); assert.deepEqual([p.loai[0].ten, p.loai[0].han, p.loai[0].dau, p.loai[0].coForm], ['Tên mới', '2027-02-10', 'DT1-', true]); assert.equal(p.ds[0].ma, v.ma);
  const moi = await f.loai({ dau: 'DT2-', truoc: undefined, sau: undefined }); assert.equal(moi.ok, true); assert.equal((await f.tao(A, chu, NAY, moi.id!)).ok, false, 'chưa có hình thì chưa tạo');
});

void test('đường của voucher giấy không đụng được voucher điện tử', async (t) => {
  const f = await dung(t), v = (await f.tao(A)).voucher!;
  assert.equal((await phatTo(f.db, chu, { ma: v.ma, don: '1' }, NAY)).body.ok, false);
  await suaBo(f.db, chu, { action: 'doi_han', han: '2027-03-01' }, NAY); assert.equal((await trangDienTu(f.db, chu, NAY)).loai[0].han, '2027-01-31');
  const r = await f.dungMa(v.ma, A); assert.equal(r.ok, true); assert.equal((await goDinh(f.db, chu, v.to, NAY)).body.ok, true); assert.equal((await f.kiem(v.ma, A)).tieuDe, 'Đúng khách, chưa dùng');
});

void test('đường API: chưa đăng nhập 401, chưa tick trang 403, sai nguồn không ghi; Nhật ký không có mã', async (t) => {
  const f = await dung(t), goc = (env as { DB?: unknown }).DB; Object.assign(env as object, { DB: f.db }); t.after(() => { Object.assign(env as object, { DB: goc }); });
  f.raw.exec("UPDATE voucher_bo SET han='2099-12-31'");
  const gui = (d: string, body: unknown) => new Request(`http://local/api/voucher/dien-tu${d}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }), anh = () => anhRoute.GET(new Request('http://local/api/voucher/dien-tu/anh?to=3-1'));
  const moi = async () => Promise.all([dtRoute.GET(), dtRoute.POST(gui('', { sdt: A, pos: P })), huyRoute.POST(gui('/huy', { to: '3-1' })), loaiRoute.POST(gui('/loai', {})), anh()]).then((r) => r.map((x) => x.status));
  logout(); assert.deepEqual(await moi(), [401, 401, 401, 401, 401]);
  await loginAs(f.raw, 'staff', { views: ['cskh'] }); assert.deepEqual(await moi(), [403, 403, 403, 403, 403]);
  assert.equal(f.raw.prepare('SELECT COUNT(*) AS n FROM voucher_dien_tu').get()?.n, 0);
  await loginAs(f.raw, 'owner'); const h = await dtRoute.POST(gui('', { sdt: A, pos: P })), r = await h.json() as { ok: boolean; voucher: { ma: string } }; assert.equal(r.ok, true);
  const nhatKy = decodeURIComponent(JSON.stringify([...h.headers])); assert.match(nhatKy, /voucher\.dien-tu/); assert.ok(!nhatKy.includes(r.voucher.ma.slice(-6)) && !nhatKy.includes(A) && !nhatKy.includes('Khách A'));
});
