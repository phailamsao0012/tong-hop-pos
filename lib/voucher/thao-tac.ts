// Việc làm trên trang Voucher: kiểm một mã, phát một tờ, bấm nút ở "Cần xem", bỏ tờ, sửa bộ. Không ghi gì lên Pancake.
// Mỗi hàm trả `ghi` = câu vào Nhật ký: chỉ có số thứ tự tờ, không bao giờ có mã (route đặt vào auditHeaders).
import { allowedPos, isOwner } from '@/lib/auth/access';
import { ORDER_STATUS } from '@/lib/pancake/pancake';
import { posShortName } from '@/lib/shared/pos-short';
import { addDays } from '@/lib/shared/report-time';
import { orderKeys, phoneVariants } from '@/lib/shared/search-query';
import { shownPhone } from '@/lib/shared/tim-ban-ghi';
import { chuCanhBao, locKhach, tenKhach, xemDuocDt, xetDt, type KemDienTu, type KhachMua } from '@/lib/voucher/dien-tu-kiem';
import { ghiSai, phaiCho, type SoDem } from '@/lib/voucher/han-thu';
import { laDonCho } from '@/lib/voucher/dinh';
import { capNhatLichSu, cuaAi, ghiSu, type DongSu } from '@/lib/voucher/lich-su';
import { boPhanDau, DAI_MA, docMa, maGan, type KhoMa } from '@/lib/voucher/nhan-ma';
import { dinhXem, docDon, docShop, duocQuyet, goDinhDuoc, goDuoc, hepTheoNguoi, khachCua, khoaTo, napVoucher, NHO_SEP, ngayDu, ngayGon, posCua, thayDon, thayPos, toTheoKhoa, type DinhXem, type Nap, type NguoiXem } from '@/lib/voucher/so-lieu';
import { conSong, daGui, dangHoi, dauHoi, daToi, ngayVn, soSdt, type Bo, type Don, type KetQuaTo, type Viec } from '@/lib/voucher/trang-thai';

export type Mau = 'tot' | 'luu_y' | 'xau' | 'thuong';
export type Loi = { mau: Mau; tieuDe: string; dong: string[] };
/** Dạng trả về của GET /api/voucher/kiem (app iPhone đọc cùng dạng này, đừng đổi tên trường). */
export type KetQuaKiem = Loi & { ma: string | null; ghiChu: string | null; phatDuoc: boolean } & Partial<KemDinh> & { /** Chỉ có khi mã là voucher điện tử. */ dienTu?: KemDienTu };
/** Phần thêm từ 28/12/2026 cho việc đính mã. `to` = khoá tờ, không phải mã. `goNhac` = chữ thay nút Gỡ khi người này không gỡ được. */
export type KemDinh = { ketQua: 'chua_dung' | 'da_dung' | 'het_han' | 'da_bo' | 'khong_co' | 'cho' | 'chua_ro' | 'khac'; to: string | null; dinhDuoc: boolean; goDuoc: boolean; goNhac: string | null; dinh: DinhXem | null };
/** Dạng trả về của POST /api/voucher/phat. `canSua` = ô phải gõ lại: tờ này không phát được, hay số đơn không đúng. */
export type KetQuaPhat = Loi & { ok: boolean; chonPos: { pos: string; ten: string; khach: string }[] | null; to: string | null; canSua?: 'ma' | 'don' | null };
/** `ma`: mã ghi vào Nhật ký khi khác mã trả về (bị chặn nhưng vẫn trả 200 kèm câu giải thích). */
export type TraLoi<T> = { status?: number; ma?: number; body: T; ghi: string };

export const CHUA_BAT: Loi = { mau: 'thuong', tieuDe: 'Chưa có mã voucher nào', dong: ['Phần voucher đang tắt hoặc chưa nạp mã.'] };
const khach = (u: NguoiXem, d: Don) => [d.ten || 'Khách chưa có tên', shownPhone(d.sdt, u.role)].filter(Boolean).join(' · ');
const coDon = (u: NguoiXem, d: Don | null): d is Don => !!d && thayDon(u)(d);

/** Ký tự không có trong mã nào: đọc thẳng từ danh sách đã nạp. Ít mã quá thì không đủ chắc để nói. */
function kyTuKhongCo(kho: KhoMa): string | null {
  if (kho.ma.size < 100) return null;
  const co = new Set([...kho.ma].flatMap((m) => m.split(''))), ds = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').filter((c) => !co.has(c));
  return ds.length ? `Mã không bao giờ có: ${ds.join(' ')}.` : null;
}
/** Dài nhất: câu ghi chú "ĐỔI + mã, tặng + tên quà". Dán cả đoạn thì không phải tra mã. */
const DAI_TRA = 80;
const donPhatXem = (k: KetQuaTo, d: Don) => `đơn ${d.so} ngày ${ngayGon(k.phatTu === 'trang' ? k.to.phatLuc ?? d.tao : d.tao)}`;
/** Chữ của câu ghi chú mẫu "ĐỔI + mã, tặng + tên quà". */
const CHU_MAU = ['ĐỔI', 'DOI', 'KÈM', 'KEM', 'TẶNG', 'TANG', 'VOUCHER', 'MÃ', 'MA'];
const tachChu = (s: string) => s.normalize('NFKC').toUpperCase().match(/[\p{L}\p{N}]+/gu) ?? [];
/** Số chữ có dấu: mỗi dấu là một phím không rõ gõ ở đâu, nên một chữ có dấu là thử được nhiều mã cùng lúc. */
const soDau = (s: string) => (s.normalize('NFD').match(/[\p{M}Đđ]/gu) ?? []).length;
/**
 * Người không được thấy đủ mã thì mỗi câu chỉ tra được MỘT mã. Dán một mã thật kèm mấy mã đoán mà cũng tra thì câu trả lời khác đi khi có mã đoán
 * trúng, và không lượt nào bị đếm. Câu có hơn một cụm (sau khi bỏ chữ của câu ghi chú mẫu và tên quà) thì trả null: không tra, câu trả lời
 * giống hệt nhau dù bên trong có mã thật hay không.
 */
export function motCum(nap: Nap, u: NguoiXem, chu: string): string | null {
  if (duocQuyet(u)) return chu;
  const mau = new Set([...CHU_MAU, ...[...nap.bo.values()].flatMap((b) => tachChu(b.ten))]), vua = (s: string) => boPhanDau(s, nap.kho).length <= DAI_MA + 1;
  const boDau = tachChu(chu).filter((t) => !(soDau(t) && mau.has(t))).join(' '); // chữ có dấu của câu mẫu không bao giờ là mã
  if (vua(boDau)) return boDau;
  const gon = tachChu(chu).filter((t) => !mau.has(t)).join(' ');
  return vua(gon) ? gon : null;
}
export const MOT_MA: Loi = { mau: 'luu_y', tieuDe: 'Mỗi lần chỉ kiểm một mã', dong: ['Gõ 6 ký tự cuối của mã, không thêm chữ khác.'] };
/** Đúng một mã có thật trong chữ gõ hoặc quét được. */
export function timTo(nap: Nap, chu: string): KetQuaTo | null {
  const co = docMa(chu.slice(0, DAI_TRA), nap.kho).filter((x) => x.dung);
  return co.length === 1 ? nap.theoMa.get(co[0].ma) ?? null : null;
}
/** Một cụm thử được mấy mã: 7 ký tự là hai mã (6 đầu, 6 cuối), mỗi dấu thêm một lượt. */
const luotThu = (nap: Nap, chu: string) => Math.max(1, boPhanDau(chu, nap.kho).length - DAI_MA + 1) + soDau(chu);
/** Không có mã này. Đếm lượt sai của người không được thấy đủ mã, và không nói cho họ biết chữ gõ gần giống mã thật: câu đó giúp dò mã. */
export function saiMa(nap: Nap, u: NguoiXem, chu: string, now: number): Loi {
  const cum = chu.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(-DAI_MA), quyet = duocQuyet(u);
  if (!quyet && u.userId) ghiSai(u.userId, luotThu(nap, chu), now);
  const gan = quyet && cum.length === DAI_MA && maGan(cum, nap.kho).length > 0;
  return { mau: 'xau', tieuDe: nap.dt.phat.size ? 'Không có mã này' : `Không có mã này trong ${nap.ket.length} tờ`, dong: [soDau(chu) ? 'Chữ đang có dấu: tắt bộ gõ tiếng Việt rồi gõ lại.' : gan ? 'Gần giống một mã có thật: nhờ khách đọc lại từng ký tự.' : 'Xem lại từng ký tự, 6 ký tự cuối in ở mặt trước của tờ.', kyTuKhongCo(nap.kho)].filter((x): x is string => !!x) };
}
/** Sai nhiều lần quá thì phải chờ, kể cả khi lần này gõ đúng. null = kiểm được. */
export function dangCho(u: NguoiXem, now: number, so: SoDem = 'ma'): Loi | null {
  const phut = duocQuyet(u) || !u.userId ? 0 : phaiCho(u.userId, now, so);
  return phut ? { mau: 'luu_y', tieuDe: so === 'ma' ? 'Thử sai nhiều lần quá' : 'Tra nhiều số không có tờ nào', dong: [`Chờ ${phut > 90 ? `${Math.ceil(phut / 60)} giờ` : `${phut} phút`} rồi kiểm lại.`, 'Cần gấp thì nhờ chủ hệ thống hoặc giám đốc kiểm hộ.'] } : null;
}

// ----- Kiểm mã -----

/** Đính được: bộ phát ngẫu nhiên, còn hạn, chưa dùng, và không có việc nào đang hỏi "đơn kia đã đổi quà chưa". */
export const dinhDuoc = (nap: Nap, k: KetQuaTo) => !!k.ngauNhien && k.tt === 'giu' && nap.homNay <= (nap.bo.get(k.to.bo)?.han ?? '') && !k.viec.some((v) => v.loai === 'khong_ro' || v.loai === 'kem_hai');
export function kemDinh(nap: Nap, u: NguoiXem, k: KetQuaTo, shop: ReadonlyMap<string, string>): KemDinh {
  const go = k.dinh ? goDinhDuoc(nap, u, k.dinh) : null, dung = dinhDuoc(nap, k);
  return { ketQua: k.tt === 'bo' ? 'da_bo' : k.tt === 'doi' ? 'da_dung' : k.tt === 'qua_han' || nap.homNay > (nap.bo.get(k.to.bo)?.han ?? '') ? 'het_han' : k.viec.some((v) => v.loai === 'khong_ro' || v.loai === 'kem_hai') ? 'chua_ro' : 'chua_dung',
    to: khoaTo(k.to), dinhDuoc: dung, goDuoc: !!k.dinh && !go, goNhac: go ? NHO_SEP : null, dinh: dinhXem(u, k, shop) };
}
const KHONG_TO = { to: null, dinhDuoc: false, goDuoc: false, goNhac: null, dinh: null };
/** "Khách A · 098•••321, đơn 1234" của chỗ đính, theo quyền. */
export const cauDinh = (x: DinhXem) => [x.khach && [x.khach, x.sdt].filter(Boolean).join(' · '), `Đính ${x.gio} ngày ${ngayGon(x.ngay)}${x.ai ? `, ${x.ai}` : ''}`, x.don ? `Đơn ${x.don.so}` : x.choDon ? 'Đang chờ đơn: đơn về web thì tự gắn' : ''].filter((s): s is string => !!s);

function kiemTo(nap: Nap, u: NguoiXem, k: KetQuaTo): KetQuaKiem {
  const bo = nap.bo.get(k.to.bo)!, ma = nap.dauDu(k.to), tang = `Tặng ${bo.ten}`, han = `Hạn đến hết ${ngayDu(bo.han)}`;
  const ghiChu = `ĐỔI ${ma}, tặng ${bo.ten}`, chung = { ma, ghiChu: null, phatDuoc: false };
  if (k.tt === 'bo') return { mau: 'xau', tieuDe: 'Tờ này đã bỏ, không dùng được', dong: [k.to.boLyDo ? `Lý do: ${k.to.boLyDo}` : '', 'Đừng tặng quà theo mã này.'].filter(Boolean), ...chung };
  const dinh = dinhXem(u, k, new Map());
  if (dinh) return { mau: 'xau', tieuDe: dinh.khach ? 'Mã đã dùng, đã đính cho khách' : 'Mã đã dùng, đã đính cho một khách khác', dong: [...cauDinh(dinh), 'Khách khác thì đừng tặng quà theo mã này nữa.'], ...chung };
  if (k.tt === 'doi' && k.donDoi) return { mau: 'xau', tieuDe: coDon(u, k.donDoi) ? `Mã đã đổi ở đơn ${k.donDoi.so}` : 'Mã đã đổi ở một đơn khác',
    dong: [...(k.ngauNhien && coDon(u, k.donDoi) ? [khach(u, k.donDoi)] : []), [`Ngày ${ngayGon(k.donDoi.tao)}`, coDon(u, k.donDoi) ? k.donDoi.nguoi : ''].filter(Boolean).join(' · '), 'Đơn khác thì đừng tặng quà theo mã này nữa.'], ...chung };
  if (k.tt === 'qua_han' || nap.homNay > bo.han) return { mau: 'xau', tieuDe: `Hết hạn từ ngày ${ngayDu(addDays(bo.han, 1))}`, dong: [tang, 'Muốn cho đổi thì hỏi sếp trước khi hứa với khách.'], ...chung };
  if (k.tt === 'chua') return { mau: 'luu_y', tieuDe: 'Mã thật, chưa ghi là đã phát', dong: [tang, han, 'Đang đóng gói: bấm phát cho gói này.', 'Khách đọc mã để đổi quà: đừng bấm phát, ghi ĐỔI + mã vào đơn mới.'], ma, ghiChu, phatDuoc: true };
  const phat = coDon(u, k.donPhat) ? `Phát cho ${khach(u, k.donPhat)}, ${donPhatXem(k, k.donPhat)}` : '';
  // Đang có câu hỏi "đơn kia là phát hay đã đổi quà" thì chưa chắc mã còn dùng được.
  if (k.viec.some((v) => v.loai === 'khong_ro' || v.loai === 'kem_hai')) return { mau: 'luu_y', tieuDe: 'Mã này đang có một việc chưa rõ',
    dong: [duocQuyet(u) ? 'Trả lời việc đó ở phần Cần xem trước khi hứa với khách.' : 'Hỏi chủ hệ thống hoặc giám đốc trước khi hứa với khách.', tang, phat, han].filter(Boolean), ...chung };
  // Phát ngẫu nhiên: không có chuyện "đang đóng gói thì lấy tờ khác", chỉ còn chưa dùng hay đã dùng.
  if (k.ngauNhien) return { mau: 'tot', tieuDe: 'Chưa dùng, đính được cho khách', dong: [tang, phat, han].filter(Boolean), ma, ghiChu, phatDuoc: false };
  // Câu này cho cả hai người: người nghe khách đọc mã, và người đang đóng gói cầm nhầm tờ đã phát.
  return { mau: 'tot', tieuDe: 'Dùng được để đổi quà', dong: [tang, phat, han, 'Đang đóng gói thì lấy tờ khác, tờ này đã phát rồi.'].filter(Boolean), ma, ghiChu, phatDuoc: false };
}

const UU_TIEN = ['giu', 'doi', 'qua_han', 'chua', 'bo'];
/** Khách làm mất tờ: tra bằng số điện thoại đủ số, chỉ trong các đơn người này được xem. */
function kiemSdt(nap: Nap, u: NguoiXem, sdt: string): { r: KetQuaKiem; to: KetQuaTo[] } {
  const rong = { ma: null, ghiChu: null, phatDuoc: false };
  if (hepTheoNguoi(u)) return { to: [], r: { mau: 'thuong', tieuDe: 'Tài khoản này không tra được theo số điện thoại', dong: ['Nhờ khách đọc 6 ký tự cuối in trên tờ.'], ...rong } };
  const ds = nap.ket.filter((k) => !k.dt && coDon(u, k.donPhat) && (soSdt(k.donPhat.sdt) === sdt || (k.phatTu === 'trang' && soSdt(k.to.sdt) === sdt))).sort((a, b) => UU_TIEN.indexOf(a.tt) - UU_TIEN.indexOf(b.tt));
  if (!ds.length) return { to: [], r: { mau: 'thuong', tieuDe: `Chưa thấy tờ nào phát cho số này${u.posIds ? ' ở các cửa hàng bạn xem được' : ''}`, dong: ['Có thể lúc gói hàng chưa ghi mã. Nhờ khách đọc mã trên tờ.'], ...rong } };
  const [dau, ...con] = ds, r = kiemTo(nap, u, dau), giu = con.filter((k) => k.tt === 'giu');
  return { to: ds, r: { ...r, dong: [...r.dong, `Mã: ${nap.dauDu(dau.to)}`, ...(giu.length ? [`Khách còn giữ: ${giu.map((k) => `${nap.dauDu(k.to)} (${nap.bo.get(k.to.bo)?.ten ?? ''})`).join(', ')}`] : [])] } };
}

export const laSdt = (q: string) => phoneVariants(q).length > 0;
const TT: Record<KetQuaTo['tt'], string> = { chua: 'chưa phát', giu: 'khách đang giữ', doi: 'đã đổi quà', qua_han: 'quá hạn', bo: 'đã bỏ' };
/** Tra một mã (gõ, quét) hoặc một số điện thoại. `ghi` = câu vào Nhật ký, không có mã và không có đủ số điện thoại. */
export async function kiemGhi(db: D1Database, u: NguoiXem, q: string, now = Date.now(), x: { mua?: KhachMua[]; giaTri?: number | null } = {}): Promise<TraLoi<KetQuaKiem>> {
  const nap = await napVoucher(db, now);
  let chu = q.trim();
  const tra = (l: Loi, ghi: string, ketQua: KemDinh['ketQua'] = 'khac'): TraLoi<KetQuaKiem> => ({ body: { ...l, ma: null, ghiChu: null, phatDuoc: false, ketQua, ...KHONG_TO }, ghi: `Kiểm voucher: ${ghi}` });
  const su = (k: KetQuaTo, chu: string): DongSu => ({ ma: k.to.ma, viec: 'kiem', ...cuaAi(u), chu });
  if (!nap) return tra(CHUA_BAT, 'chưa nạp mã');
  if (!chu) return tra({ mau: 'thuong', tieuDe: 'Gõ 6 ký tự cuối của mã', dong: ['Hoặc gõ đủ số điện thoại của khách.'] }, 'chưa gõ gì');
  if (chu.length > DAI_TRA) return tra({ mau: 'thuong', tieuDe: 'Chữ dài quá', dong: ['Chỉ gõ 6 ký tự cuối của mã, hoặc số điện thoại của khách.'] }, 'chữ dài quá');
  if (laSdt(chu) && !docMa(chu, nap.kho).length) {
    const choSo = dangCho(u, now, 'sdt');
    if (choSo) return tra(choSo, 'tra nhiều số không có tờ nào, đang phải chờ', 'cho');
    const { r, to } = kiemSdt(nap, u, soSdt(phoneVariants(chu)[0]));
    if (!to.length && u.userId && !duocQuyet(u) && !hepTheoNguoi(u)) ghiSai(u.userId, 1, now, 'sdt');
    await ghiSu(db, to.map((k) => su(k, 'Tra theo số điện thoại')), now);
    return { body: { ...r, ...(to[0] ? kemDinh(nap, u, to[0], await docShop(db)) : { ketQua: 'khac' as const, ...KHONG_TO }) }, ghi: `Tìm voucher theo số điện thoại •••${chu.replace(/\D/g, '').slice(-3)}: ${to.length ? `tờ số ${to.map((k) => khoaTo(k.to)).join(', ')}` : 'không có tờ nào'}` };
  }
  const cho = dangCho(u, now);
  if (cho) return tra(cho, 'sai nhiều lần, đang phải chờ', 'cho');
  const cum = motCum(nap, u, chu);
  if (cum === null) return tra(MOT_MA, 'có hơn một cụm chữ');
  chu = cum;
  const to = timTo(nap, chu);
  if (to?.dt) {
    const mua = x.mua ?? [], thay = await xemDuocDt(db, u, to), { kem, ...r } = xetDt(nap, u, to, { mua, giaTri: x.giaTri ?? null, thay }), m = mua.find((y) => y.sdt === to.dt!.sdt) ?? mua[0];
    // Tên khách đang mua chỉ vào lịch sử khi người kiểm được xem khách đó.
    const ten = m && (await locKhach(db, u, [m]))(m.pos, m.sdt) ? await tenKhach(db, m) : null;
    await ghiSu(db, [{ ma: to.to.ma, viec: kem.canhBao.length ? 'kiem_sai' : 'kiem', ...cuaAi(u), pos: m?.pos, sdt: m?.sdt, ten, chu: kem.canhBao.length ? chuCanhBao(kem.canhBao) : r.tieuDe }], now);
    const k = kemDinh(nap, u, to, await docShop(db));
    return { body: { ...r, ma: nap.dauDu(to.to), ghiChu: null, phatDuoc: false, ...k, dinhDuoc: kem.dungDuoc && !kem.canhBao.length, dienTu: kem }, ghi: `Kiểm voucher điện tử số ${khoaTo(to.to)}: ${chuCanhBao(kem.canhBao) || TT[to.tt]}` };
  }
  if (to) {
    const r = kiemTo(nap, u, to);
    await ghiSu(db, [su(to, r.tieuDe)], now);
    return { body: { ...r, ...kemDinh(nap, u, to, await docShop(db)) }, ghi: `Kiểm voucher tờ số ${khoaTo(to.to)}: ${to.ngauNhien && to.tt === 'giu' ? 'chưa dùng' : TT[to.tt]}` };
  }
  if (/^[\d\s.+-]+$/.test(chu)) return tra({ mau: 'thuong', tieuDe: 'Gõ đủ số điện thoại', dong: ['Mã trên tờ luôn có cả chữ lẫn số, 6 ký tự.'] }, 'chưa đủ số điện thoại');
  if (boPhanDau(chu, nap.kho).length < DAI_MA - 1) {
    // Chữ ngắn mà có dấu thì đã được thử là mã bị bộ gõ gộp phím: không ra mã nào thì cũng là một lượt sai.
    if (soDau(chu) && u.userId && !duocQuyet(u)) ghiSai(u.userId, luotThu(nap, chu), now);
    return tra({ mau: 'thuong', tieuDe: 'Gõ đủ 6 ký tự cuối của mã', dong: [] }, 'chưa đủ ký tự');
  }
  return tra(saiMa(nap, u, chu, now), 'không có mã này', 'khong_co');
}
export const kiemMaTo = kiemTo;
export const kiemMa = async (...vao: Parameters<typeof kiemGhi>): Promise<KetQuaKiem> => (await kiemGhi(...vao)).body;

// ----- Phát một tờ -----

const NGAY_DON_GOI = 30;
/** Số đơn từ chữ gõ, mã vạch, hoặc đường dẫn đơn Pancake. */
const soDon = (s: string) => /[?&]order_id=([A-Za-z0-9]+)/.exec(s)?.[1] ?? s.trim().replace(/^#/, '');

/** Gắn tờ với đơn của gói hàng. Hai người bấm cùng lúc thì chỉ một người được (câu UPDATE kiểm lại trạng thái cũ). */
export async function phatTo(db: D1Database, u: NguoiXem, vao: { ma: string; don: string; pos?: string }, now = Date.now()): Promise<TraLoi<KetQuaPhat>> {
  const nap = await napVoucher(db, now), tra = (l: Loi, to: string | null, ghi: string, canSua: KetQuaPhat['canSua'] = null, chonPos: KetQuaPhat['chonPos'] = null, ok = false): TraLoi<KetQuaPhat> => ({ body: { ok, ...l, chonPos, to, canSua }, ghi });
  if (!nap) return tra(CHUA_BAT, null, 'Phát voucher: chưa nạp mã');
  const cho = dangCho(u, now), cum = motCum(nap, u, vao.ma), k = cho || cum === null ? null : timTo(nap, cum);
  if (cho) return tra(cho, null, 'Phát voucher: sai nhiều lần, đang phải chờ');
  if (cum === null) return tra({ ...MOT_MA, tieuDe: 'Mỗi lần chỉ phát một tờ' }, null, 'Phát voucher: có hơn một cụm chữ', 'ma');
  if (!k) return tra(saiMa(nap, u, cum, now), null, 'Phát voucher: mã không có trong danh sách', 'ma');
  const cuaDon = (d: Don) => [`Đơn ${d.so}`, posShortName(d.pos), coDon(u, d) ? khach(u, d) : ''].filter(Boolean).join(' · ');
  const to = khoaTo(k.to), ma = nap.dauDu(k.to), bo = nap.bo.get(k.to.bo)!, so = soDon(vao.don), xem = `Phát tờ số ${to}`;
  if (k.dt) return tra({ mau: 'luu_y', tieuDe: 'Đây là voucher điện tử', dong: ['Không bỏ vào gói hàng. Lấy tờ giấy khác.'] }, to, `${xem}: voucher điện tử`, 'ma');
  if (k.ngauNhien && k.tt === 'giu' && !k.donPhat) return tra({ mau: 'luu_y', tieuDe: 'Voucher đang phát ngẫu nhiên', dong: ['Cứ bỏ tờ vào gói, không phải ghi phát cho đơn nào.'] }, to, `${xem}: bộ phát ngẫu nhiên`, 'ma');
  if (!so) return tra({ mau: 'luu_y', tieuDe: 'Thiếu số đơn', dong: ['Gõ số đơn Pancake của gói hàng này.'] }, to, `${xem}: thiếu số đơn`, 'don');

  const keys = orderKeys(so, vao.pos ? allowedPos(u).filter((p) => p === vao.pos) : allowedPos(u)), dsDon = keys.length ? [...(await docDon(db, keys)).values()] : [];
  if (k.tt !== 'chua') {
    const cung = k.donPhat && dsDon.some((d) => d.id === k.donPhat?.id);
    if (k.tt === 'giu' && k.donPhat && cung) return tra({ mau: 'tot', tieuDe: `Tờ ${ma} đã ghi cho đơn ${so} rồi`, dong: [cuaDon(k.donPhat), dsDon.filter(conSong).length > 1 ? 'Gói của cửa hàng khác thì lấy tờ khác.' : 'Không cần làm gì nữa.'] }, to, `${xem}: đã phát cho chính đơn ${so}`, null, null, true);
    const r = kiemTo(nap, u, k);
    if (k.tt === 'giu') return tra({ mau: 'xau', tieuDe: `Tờ ${ma} đã phát rồi`, dong: [coDon(u, k.donPhat) ? `Phát cho ${khach(u, k.donPhat)}, ${donPhatXem(k, k.donPhat)}.` : '', 'Lấy tờ khác.'].filter(Boolean) }, to, `${xem}: đã phát từ trước`, 'ma');
    return tra({ mau: 'xau', tieuDe: r.tieuDe, dong: ['Lấy tờ khác.'] }, to, `${xem}: tờ không phát được (${k.tt})`, 'ma');
  }
  if (nap.homNay > bo.han) return tra({ mau: 'xau', tieuDe: `Tờ này hết hạn ngày ${ngayDu(bo.han)}`, dong: ['Đừng phát tờ hết hạn cho khách.'] }, to, `${xem}: hết hạn`, 'ma');
  if (!dsDon.length) return tra({ mau: 'luu_y', tieuDe: `Chưa thấy đơn ${so.slice(0, 20)}`, dong: ['Đơn mới tạo thì đợi khoảng 5 phút rồi bấm lại. Hoặc xem lại số đơn.'] }, to, `${xem}: không thấy đơn`, 'don');
  const song = dsDon.filter(conSong);
  if (!song.length) return tra({ mau: 'xau', tieuDe: `Đơn ${so} đã huỷ hoặc hoàn`, dong: ['Không bỏ voucher vào gói này.'] }, to, `${xem}: đơn ${so} đã huỷ hoặc hoàn`, 'don');
  // Hai cửa hàng trùng số đơn: đơn cũ quá 30 ngày hoặc khách đã nhận hàng thì bỏ qua; vẫn còn hơn một thì hỏi. Chỉ có đơn cũ thì cũng hỏi: đơn mới của gói này có khi chưa về
  // web, tự ghi vào đơn cũ là phát nhầm khách mà không ai biết.
  const moi = song.filter((d) => ngayVn(d.tao) >= addDays(nap.homNay, -NGAY_DON_GOI) && !daToi(d)), cu = !moi.length, hop = cu ? song : moi;
  if (hop.length > 1 || (cu && !vao.pos)) return tra(cu ? { mau: 'luu_y', tieuDe: `Đơn ${so} là đơn cũ hoặc đã giao, đúng gói này không?`, dong: ['Đơn mới tạo thì đợi khoảng 5 phút rồi bấm lại.', 'Đúng đơn đó thì chọn bên dưới.'] } : { mau: 'luu_y', tieuDe: `Có ${hop.length} đơn cùng số ${so}`, dong: ['Chọn đúng cửa hàng của gói này.'] },
    to, `${xem}: hỏi lại đơn ${so}`, null, hop.map((d) => ({ pos: d.pos, ten: posShortName(d.pos), khach: [`Đơn ngày ${cu ? ngayDu(ngayVn(d.tao)) : ngayGon(d.tao)}`, ORDER_STATUS[d.status], coDon(u, d) && khach(u, d)].filter(Boolean).join(' · ') })));
  const don = hop[0], coRoi = nap.ket.find((x) => x.tt !== 'bo' && x.donPhat?.id === don.id), TRUNG: Loi = { mau: 'luu_y', tieuDe: `Đơn ${so} đã có một tờ`, dong: ['Mỗi gói hàng bỏ một tờ.'] };
  if (coRoi) return tra({ ...TRUNG, dong: [`Tờ đã ghi: ${khoaTo(coRoi.to) === to ? ma : `${nap.bo.get(coRoi.to.bo)?.ten ?? ''} số ${coRoi.to.stt}`}.`, ...TRUNG.dong] }, to, `${xem}: đơn ${so} đã có tờ khác`, 'don');
  let doi = 0;
  try {
    doi = Number((await db.prepare('UPDATE voucher_ma SET don_phat=?,phat_luc=?,phat_boi=?,sdt=? WHERE ma=? AND bo_luc IS NULL AND don_phat IS ?')
      .bind(don.id, new Date(now).toISOString().slice(0, 19), u.displayName ?? null, soSdt(don.sdt) || null, k.to.ma, k.to.donPhat).run()).meta.changes);
  } catch (error) { if (!/UNIQUE/i.test(String(error))) throw error; return tra(TRUNG, to, `${xem}: đơn ${so} vừa có tờ khác`, 'don'); }
  if (!doi) return tra({ mau: 'luu_y', tieuDe: 'Tờ này vừa có người phát', dong: ['Bấm kiểm lại mã để xem.'] }, to, `${xem}: vừa có người phát`, 'ma');
  await ghiSu(db, [{ ma: k.to.ma, viec: 'phat', ...cuaAi(u), don: don.id }], now);
  await capNhatLichSu(db, now, k.to.ma);
  const con = nap.ket.filter((x) => x.to.bo === k.to.bo && x.tt === 'chua').length - 1;
  return tra({ mau: 'tot', tieuDe: `Đã phát ${ma}`, dong: [cuaDon(don), `Còn ${con} tờ ${bo.ten} chưa phát.`] }, to, `${xem} cho đơn ${so} (${posShortName(don.pos)})`, null, null, true);
}

/** Bỏ gắn một tờ phát nhầm (ai gỡ được: goDuoc ở so-lieu.ts). Đã đổi quà thì thôi. Không gỡ được vẫn trả 200 kèm câu giải thích: trả 403 thì app iPhone coi là cả trang
 *  Voucher bị khoá, web thì chỉ hiện "Lỗi máy chủ (403)". */
export async function huyPhat(db: D1Database, u: NguoiXem, khoa: string, now = Date.now()): Promise<TraLoi<KetQuaPhat>> {
  const nap = await napVoucher(db, now), k = nap && toTheoKhoa(nap, khoa), tra = (ok: boolean, mau: Mau, tieuDe: string, dong: string[], ghi: string, ma?: number): TraLoi<KetQuaPhat> => ({ ma, body: { ok, mau, tieuDe, dong, chonPos: null, to: k ? khoa : null }, ghi: `Hoàn tác phát tờ số ${k ? khoa : '?'}: ${ghi}` });
  if (!nap || !k) return tra(false, 'xau', 'Không thấy tờ này', [], 'không có tờ', 404);
  // Bấm đúp nút Hoàn tác: lần hai tờ đã về số chưa phát rồi, đúng ý người bấm.
  if (k.tt === 'chua') return tra(true, 'luu_y', `Tờ số ${k.to.stt} đang chưa phát`, ['Không phải gỡ nữa.'], 'đang chưa phát');
  if (k.phatTu !== 'trang' || !k.to.donPhat) return tra(false, 'luu_y', 'Tờ này không phát ở trang Voucher', ['Phát bằng ghi chú đơn thì xoá mã khỏi ghi chú trên Pancake.'], 'không phát ở trang');
  if (k.tt === 'doi') return tra(false, 'xau', 'Khách đã đổi quà bằng tờ này', ['Không gỡ được nữa.'], 'đã đổi quà');
  const vi = goDuoc(nap, u, k);
  if (vi === 'pham_vi') return tra(false, 'xau', 'Tờ này không thuộc phạm vi của bạn', ['Nhờ người đã phát, chủ hệ thống hoặc giám đốc gỡ.'], 'ngoài phạm vi', 403);
  if (vi) return tra(false, 'xau', 'Chỉ sửa được tờ phát trong hôm nay', ['Tờ cũ hơn thì nhờ chủ hệ thống hoặc giám đốc.'], 'quá ngày');
  const conGhi = await db.prepare('SELECT 1 AS co FROM voucher_don WHERE ma=? AND don=?').bind(k.to.ma, k.to.donPhat).first();
  const r = await db.prepare('UPDATE voucher_ma SET don_phat=NULL,phat_luc=NULL,phat_boi=NULL,sdt=NULL WHERE ma=? AND don_phat=?').bind(k.to.ma, k.to.donPhat).run();
  const so = k.to.donPhat.slice(k.to.donPhat.indexOf(':') + 1);
  if (Number(r.meta.changes)) { await ghiSu(db, [{ ma: k.to.ma, viec: 'go_phat', ...cuaAi(u), don: k.to.donPhat }], now); await capNhatLichSu(db, now, k.to.ma); }
  return Number(r.meta.changes) ? tra(true, conGhi ? 'luu_y' : 'tot', `Đã gỡ tờ số ${k.to.stt}`, [conGhi ? `Ghi chú đơn ${so} vẫn còn mã này: xoá mã ở Pancake nữa thì tờ mới về số chưa phát.` : 'Tờ về lại số chưa phát.'], 'xong') : tra(false, 'luu_y', 'Tờ này vừa có người sửa', ['Tải lại trang để xem.'], 'vừa có người sửa');
}

// ----- Nút ở "Cần xem" và "Nên gọi" -----

/** Các câu trả lời hợp lệ của từng loại việc. */
const CHON: Record<string, readonly string[]> = {
  hai_don: ['khong'], khong_ro: ['phat', 'doi'], khach_khac: ['cho', 'khong'], qua_han: ['cho', 'khong'], chua_phat: ['dung'], chua_qua: ['xem'], doi_huy: ['xem'], go_qua: ['xem', 'co'], tinh_lai: ['co'], da_bo: ['xem'], goi: ['roi'], dinh_khac: ['khong', 'cho'], cho_don: ['xem'], sai_khach: ['xem'],
};
export type VaoQuyet = { to?: unknown; chu?: unknown; don?: unknown; loai?: unknown; chon?: unknown; hoi?: unknown };
/** Cắt theo ký tự, không cắt đôi một biểu tượng: nửa biểu tượng làm hỏng câu ghi Nhật ký. */
export const chuoi = (x: unknown, dai = 80) => (typeof x === 'string' ? Array.from(x.trim().replace(/[\uD800-\uDFFF]/gu, '')).slice(0, dai).join('') : '');

/** Ghi một câu trả lời; `chon` rỗng (null) = hoàn tác câu đã bấm. */
export async function quyetViec(db: D1Database, u: NguoiXem, vao: VaoQuyet, now = Date.now()): Promise<TraLoi<{ ok: boolean; error?: string; loai403?: 'nut' }>> {
  const loai = chuoi(vao.loai), don = chuoi(vao.don), chon = vao.chon === null ? null : chuoi(vao.chon), khoa = chuoi(vao.to), chu = chuoi(vao.chu, 12), hoi = chuoi(vao.hoi, 240);
  /** Đúng câu hỏi đang hiện lúc bấm. Ghi chú đổi từ "chưa đổi" thành "ĐỔI" thì câu hỏi đã khác, nút cũ không còn nghĩa. */
  const dung = (v: Viec) => (!hoi || dauHoi(v) === hoi) && dangHoi(v, loai, don);
  const loi = (error: string, status: number): TraLoi<{ ok: boolean; error?: string; loai403?: 'nut' }> => ({ status, body: { ok: false, error, ...(status === 403 ? { loai403: 'nut' as const } : {}) }, ghi: `Voucher, ${loai || 'việc lạ'}: ${error}` });
  if (loai !== 'goi' && !duocQuyet(u)) return loi('Chỉ chủ hệ thống và giám đốc bấm được nút này.', 403);
  const nap = await napVoucher(db, now);
  if (!nap) return loi('Chưa có mã voucher nào.', 404);
  const thay = thayDon(u);
  let ma: string, idDon = don, ten: string, k: KetQuaTo | null = null;
  if (loai !== 'goi' && !thayPos(u)(posCua(don))) return loi('Đơn này không thuộc phạm vi của bạn.', 403);
  if (loai === 'doc_sai') {
    if (!chu || (chon !== null && chon !== 'bo' && !(chon.startsWith('la:') && nap.kho.ma.has(chon.slice(3))))) return loi('Lựa chọn không hợp lệ.', 400);
    if (chon !== null && !nap.sai.some((s) => s.chu === chu && s.don.id === don)) return loi('Việc này vừa có người xử lý hoặc ghi chú đã sửa. Tải lại trang.', 409);
    ma = chu; ten = 'mã ghi sai';
  } else {
    k = toTheoKhoa(nap, khoa);
    if (!k) return loi('Không thấy tờ này.', 404);
    if (!Object.hasOwn(CHON, loai) || (chon !== null && !CHON[loai].includes(chon))) return loi('Lựa chọn không hợp lệ.', 400);
    if (loai === 'goi') { if (!coDon(u, k.donPhat)) return loi('Tờ này không thuộc phạm vi của bạn.', 403); idDon = k.donPhat.id; }
    // "Gói này không có quà, mở lại mã": sửa tay một tờ đang ghi là đã đổi. Đơn chưa gửi thì xoá mã khỏi ghi chú là mã tự mở lại.
    else if (chon !== null && !(loai === 'khong_ro' && chon === 'phat' && k.tt === 'doi' && k.donDoi?.id === don && daGui(k.donDoi) && thay(k.donDoi))
      && !k.viec.some((v) => dung(v) && thay(v.don) && (!v.donKhac || thay(v.donKhac)))) return loi('Việc này vừa có người xử lý hoặc đơn đã đổi. Tải lại trang.', 409);
    ma = k.to.ma; ten = `tờ số ${khoa}`;
  }
  const so = idDon.slice(idDon.indexOf(':') + 1), cau = `Voucher ${ten}, ${laDonCho(idDon) ? 'chờ đơn' : `đơn ${so}`}: ${loai}`;
  /** Dòng lịch sử nằm ở tờ có thật; chữ ghi sai thì nằm ở tờ được chỉ. */
  const su = (viec: DongSu['viec'], maTo: string, cho: string, chu: string): DongSu[] => (nap.kho.ma.has(maTo) ? [{ ma: maTo, viec, ...cuaAi(u), don: laDonCho(cho) ? null : cho, pos: posCua(cho), chu }] : []);
  if (chon === null) {
    // "Đã gọi" tính cho cả khách, nên hoàn tác thì bỏ dấu ở mọi tờ của khách đó.
    const ai = loai === 'goi' && k?.donPhat ? khachCua(k.donPhat) : null;
    const cu = nap.quyet.get(`${ma}|${idDon}|${loai}`), ds = ai ? nap.ket.flatMap((x) => (coDon(u, x.donPhat) && khachCua(x.donPhat) === ai ? [[x.to.ma, x.donPhat.id]] : [])) : [[ma, idDon]];
    await db.batch([
      // Hoàn tác "Giữ đơn trước/sau" thì bỏ luôn câu "là đơn đổi quà" web tự ghi cho đơn được giữ trong cùng lần bấm đó.
      ...(loai === 'hai_don' ? [db.prepare("DELETE FROM voucher_quyet WHERE ma=? AND loai='khong_ro' AND chon='doi' AND EXISTS (SELECT 1 FROM voucher_quyet h WHERE h.ma=voucher_quyet.ma AND h.don=? AND h.loai='hai_don' AND h.giu=voucher_quyet.don AND h.luc=voucher_quyet.luc)").bind(ma, idDon)] : []),
      ...ds.map(([m, d]) => db.prepare('DELETE FROM voucher_quyet WHERE ma=? AND don=? AND loai=?').bind(m, d, loai)),
    ]);
    if (cu) { const maTo = cu.startsWith('la:') ? cu.slice(3) : ma; await ghiSu(db, su('hoan_tac', maTo, idDon, `${loai}=${cu.startsWith('la:') ? 'la' : cu}`), now); await capNhatLichSu(db, now, maTo); }
    return { body: { ok: true }, ghi: `${cau}, hoàn tác` };
  }
  // Đơn này là đơn đổi quà mà tờ lại đang ghi là phát cho chính nó: gỡ luôn chỗ phát nhầm.
  const goPhat = loai === 'khong_ro' && chon === 'doi' && k?.to.donPhat === idDon;
  // Bỏ một đơn là giữ đơn kia: ghi lại đơn được giữ, và xoá câu "không tính" cũ của chính nó, không thì hai đơn cùng bị bỏ.
  const hai = loai === 'hai_don' ? k?.viec.find(dung) : undefined, giu = hai ? (hai.don.id === idDon ? hai.donKhac : hai.don)?.id ?? null : null;
  const luc = new Date(now).toISOString().slice(0, 19), boi = u.displayName ?? null;
  await db.batch([
    db.prepare('INSERT INTO voucher_quyet (ma,don,loai,chon,giu,boi,luc) VALUES (?,?,?,?,?,?,?) ON CONFLICT(ma,don,loai) DO UPDATE SET chon=excluded.chon,giu=excluded.giu,boi=excluded.boi,luc=excluded.luc')
      .bind(ma, idDon, loai, chon, giu, boi, luc),
    // Đơn được giữ là đơn đổi quà, dù ghi chú viết "kèm" hay chỉ có mã: không ghi lại thì web có thể coi nó là lúc phát và mở lại mã.
    ...(giu ? [db.prepare("DELETE FROM voucher_quyet WHERE ma=? AND don=? AND loai='hai_don'").bind(ma, giu),
      db.prepare("INSERT INTO voucher_quyet (ma,don,loai,chon,boi,luc) VALUES (?,?,'khong_ro','doi',?,?) ON CONFLICT(ma,don,loai) DO UPDATE SET chon=excluded.chon,boi=excluded.boi,luc=excluded.luc WHERE chon<>excluded.chon").bind(ma, giu, boi, luc)] : []),
    // Lại bỏ một đơn mà lần trước đã tính lại: câu "có quà, tính đơn này" của lần trước hết nghĩa.
    ...(loai === 'hai_don' ? [db.prepare("DELETE FROM voucher_quyet WHERE ma=? AND don=? AND loai='tinh_lai'").bind(ma, idDon)] : []),
    ...(goPhat ? [db.prepare('UPDATE voucher_ma SET don_phat=NULL,phat_luc=NULL,phat_boi=NULL,sdt=NULL WHERE ma=? AND don_phat=?').bind(ma, idDon)] : []),
  ]);
  const maTo = chon.startsWith('la:') ? chon.slice(3) : ma;
  await ghiSu(db, su('tra_loi', maTo, idDon, `${loai}=${chon.startsWith('la:') ? 'la' : chon}`), now);
  await capNhatLichSu(db, now, maTo);
  const la = chon.startsWith('la:') ? nap.theoMa.get(chon.slice(3)) : null;
  return { body: { ok: true }, ghi: `${cau} = ${la ? `là tờ số ${khoaTo(la.to)}` : chon}${goPhat ? ', gỡ chỗ phát nhầm' : ''}` };
}

// ----- Chủ hệ thống: bỏ tờ, sửa bộ -----

export type VaoBo = { action?: unknown; to?: unknown; lyDo?: unknown; bo?: unknown; ten?: unknown; han?: unknown; tuKhoa?: unknown };
/** Ngày hết hạn đúng dạng YYYY-MM-DD và là ngày có thật. */
const hanDung = (han: string) => /^20\d{2}-\d{2}-\d{2}$/.test(han) && !Number.isNaN(Date.parse(han)) && addDays(han, 0) === han;
type TraBo = TraLoi<{ ok: boolean; error?: string; loai403?: 'nut'; han?: string; soBo?: number }>;
export async function suaBo(db: D1Database, u: NguoiXem, vao: VaoBo, now = Date.now()): Promise<TraBo> {
  const viec = chuoi(vao.action), loi = (error: string, status: number): TraBo => ({ status, body: { ok: false, error, ...(status === 403 ? { loai403: 'nut' as const } : {}) }, ghi: `Voucher, ${viec || 'việc lạ'}: ${error}` });
  if (!isOwner(u)) return loi('Chỉ chủ hệ thống làm được việc này.', 403);
  const nap = await napVoucher(db, now);
  if (!nap) return loi('Chưa có mã voucher nào.', 404);
  /** Loại voucher điện tử có ngày bắt đầu và mức giảm riêng, sửa ở luuLoai (dien-tu-viec.ts). */
  const giay = new Map([...nap.bo].filter(([id]) => !nap.dt.loai.has(id)));
  /** Đổi hạn là việc của cả bộ: một dòng, hiện ở lịch sử mọi tờ của bộ. */
  const suHan = async (ds: Bo[], moi: string) => { await ghiSu(db, ds.map((b) => ({ ma: '', bo: b.id, viec: 'doi_han' as const, ...cuaAi(u), chu: `${ngayDu(b.han)} thành ${ngayDu(moi)}` })), now); await capNhatLichSu(db, now); };
  if (viec === 'bo_to' || viec === 'mo_to') {
    const khoa = chuoi(vao.to), k = toTheoKhoa(nap, khoa);
    if (!k) return loi('Không thấy tờ này.', 404);
    if (k.dt) return loi('Voucher điện tử: bấm Huỷ ở danh sách.', 409);
    if (viec === 'bo_to' && k.tt === 'doi') return loi('Khách đã đổi quà bằng tờ này, không bỏ được.', 409);
    const lyDo = chuoi(vao.lyDo, 120) || 'Mất hoặc in hỏng';
    if (viec === 'bo_to') await db.prepare('UPDATE voucher_ma SET bo_luc=?,bo_ly_do=?,bo_boi=? WHERE ma=?').bind(new Date(now).toISOString().slice(0, 19), lyDo, u.displayName ?? null, k.to.ma).run();
    else {
      try { await db.prepare('UPDATE voucher_ma SET bo_luc=NULL,bo_ly_do=NULL,bo_boi=NULL WHERE ma=?').bind(k.to.ma).run(); }
      catch (error) { if (!/UNIQUE/i.test(String(error))) throw error; return loi('Đơn của tờ này đã có tờ thay. Gỡ tờ thay trước rồi mở lại.', 409); }
    }
    await ghiSu(db, [{ ma: k.to.ma, viec: viec === 'bo_to' ? 'bo' : 'mo_to', ...cuaAi(u), chu: viec === 'bo_to' ? lyDo : '' }], now);
    await capNhatLichSu(db, now, k.to.ma);
    return { body: { ok: true }, ghi: viec === 'bo_to' ? `Bỏ tờ voucher số ${khoa}: ${lyDo}` : `Mở lại tờ voucher số ${khoa}` };
  }
  if (viec === 'doi_han') {
    // Đổi hạn dùng (anh Vũ 26/12/2026): không gửi `bo` là đổi mọi loại quà. Hạn mới tính ngay cho tờ chưa đổi quà; chữ in trên tờ không đổi theo.
    const han = chuoi(vao.han), mot = vao.bo === undefined || vao.bo === null ? null : giay.get(Number(vao.bo));
    if (mot === undefined) return loi('Không thấy loại quà này.', 404);
    if (!hanDung(han)) return loi('Ngày hết hạn chưa đúng.', 400);
    const ds = mot ? [mot] : [...giay.values()], cu = [...new Set(ds.map((b) => b.han))].join(', ');
    await (mot ? db.prepare('UPDATE voucher_bo SET han=? WHERE id=?').bind(han, mot.id) : db.prepare('UPDATE voucher_bo SET han=? WHERE id IN (SELECT value FROM json_each(?))').bind(han, JSON.stringify([...giay.keys()]))).run();
    await suHan(ds.filter((b) => b.han !== han), han);
    return { body: { ok: true, han, soBo: ds.length }, ghi: `Đổi hạn dùng voucher, ${mot ? `loại quà ${mot.id}` : `cả ${ds.length} loại quà`}: ${cu} thành ${han}` };
  }
  if (viec !== 'sua') return loi('Việc không hợp lệ.', 400);
  const b = giay.get(Number(vao.bo)), ten = chuoi(vao.ten), han = chuoi(vao.han), tuKhoa = Array.isArray(vao.tuKhoa) ? [...new Set(vao.tuKhoa.map((x) => chuoi(x, 40)).filter((x) => x.length > 1))].slice(0, 10) : null;
  if (!b) return loi('Không thấy loại quà này.', 404);
  if (!ten || !tuKhoa || !hanDung(han)) return loi('Thiếu tên quà hoặc ngày hết hạn chưa đúng.', 400);
  await db.prepare('UPDATE voucher_bo SET ten=?,han=?,tu_khoa=? WHERE id=?').bind(ten, han, JSON.stringify(tuKhoa), b.id).run();
  if (b.han !== han) await suHan([b], han);
  return { body: { ok: true }, ghi: `Sửa loại quà voucher ${b.id}: "${b.ten}", hạn ${b.han} thành "${ten}", hạn ${han}` };
}
