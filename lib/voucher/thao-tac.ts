// Việc làm trên trang Voucher: kiểm một mã, phát một tờ, bấm nút ở "Cần xem", bỏ tờ, sửa bộ. Không ghi gì lên Pancake.
// Mỗi hàm trả `ghi` = câu vào Nhật ký: chỉ có số thứ tự tờ, không bao giờ có mã (route đặt vào auditHeaders).
import { allowedPos, isOwner } from '@/lib/auth/access';
import { posShortName } from '@/lib/shared/pos-short';
import { addDays } from '@/lib/shared/report-time';
import { orderKeys, phoneVariants } from '@/lib/shared/search-query';
import { shownPhone } from '@/lib/shared/tim-ban-ghi';
import { DAI_MA, docMa, maGan, type KhoMa } from '@/lib/voucher/nhan-ma';
import { docDon, duocQuyet, khoaTo, napVoucher, ngayDu, ngayGon, thayDon, toTheoKhoa, type Nap, type NguoiXem } from '@/lib/voucher/so-lieu';
import { conSong, ngayVn, soSdt, type Don, type KetQuaTo } from '@/lib/voucher/trang-thai';

export type Mau = 'tot' | 'luu_y' | 'xau' | 'thuong';
type Loi = { mau: Mau; tieuDe: string; dong: string[] };
/** Dạng trả về của GET /api/voucher/kiem (app iPhone đọc cùng dạng này, đừng đổi tên trường). */
export type KetQuaKiem = Loi & { ma: string | null; ghiChu: string | null; phatDuoc: boolean };
/** Dạng trả về của POST /api/voucher/phat. */
export type KetQuaPhat = Loi & { ok: boolean; chonPos: { pos: string; ten: string; khach: string }[] | null; to: string | null };
export type TraLoi<T> = { status?: number; body: T; ghi: string };

const CHUA_BAT: Loi = { mau: 'thuong', tieuDe: 'Chưa có mã voucher nào', dong: ['Phần voucher đang tắt hoặc chưa nạp mã.'] };
const khach = (u: NguoiXem, d: Don) => [d.ten || 'Khách chưa có tên', shownPhone(d.sdt, u.role)].filter(Boolean).join(' · ');
const coDon = (u: NguoiXem, d: Don | null): d is Don => !!d && thayDon(u)(d);

/** Ký tự không có trong mã nào: đọc thẳng từ danh sách đã nạp. Ít mã quá thì không đủ chắc để nói. */
function kyTuKhongCo(kho: KhoMa): string | null {
  if (kho.ma.size < 100) return null;
  const co = new Set([...kho.ma].flatMap((m) => m.split(''))), ds = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').filter((c) => !co.has(c));
  return ds.length ? `Mã không bao giờ có: ${ds.join(' ')}.` : null;
}
/** Đúng một mã có thật trong chữ gõ hoặc quét được. */
function timTo(nap: Nap, chu: string): KetQuaTo | null {
  const co = docMa(chu.slice(0, 200), nap.kho).filter((x) => x.dung);
  return co.length === 1 ? nap.theoMa.get(co[0].ma) ?? null : null;
}
const saiMa = (nap: Nap, chu: string): Loi => {
  const cum = chu.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(-DAI_MA);
  const gan = cum.length === DAI_MA && maGan(cum, nap.kho).length > 0;
  return { mau: 'xau', tieuDe: `Không có mã này trong ${nap.ket.length} tờ`, dong: [gan ? 'Gần giống một mã có thật: nhờ khách đọc lại từng ký tự.' : 'Xem lại 6 ký tự cuối in trên tờ.', kyTuKhongCo(nap.kho)].filter((x): x is string => !!x) };
};

// ----- Kiểm mã -----

function kiemTo(nap: Nap, u: NguoiXem, k: KetQuaTo): KetQuaKiem {
  const bo = nap.bo.get(k.to.bo)!, ma = nap.dauDu(k.to), tang = `Tặng ${bo.ten}`, han = `Hạn đến hết ${ngayDu(bo.han)}`;
  const thay = coDon(u, k.donPhat), ghiChu = `ĐỔI ${ma}, tặng ${bo.ten}`, chung = { ma, ghiChu: null, phatDuoc: false };
  if (k.tt === 'bo') return { mau: 'xau', tieuDe: 'Tờ này đã bỏ, không dùng được', dong: [k.to.boLyDo ? `Lý do: ${k.to.boLyDo}` : '', 'Đừng tặng quà theo mã này.'].filter(Boolean), ...chung };
  if (k.tt === 'doi' && k.donDoi) return { mau: 'xau', tieuDe: coDon(u, k.donDoi) ? `Mã đã đổi ở đơn ${k.donDoi.so}` : 'Mã đã đổi ở một đơn khác',
    dong: [[`Ngày ${ngayGon(k.donDoi.tao)}`, coDon(u, k.donDoi) ? k.donDoi.nguoi : ''].filter(Boolean).join(' · '), 'Đơn khác thì đừng tặng quà theo mã này nữa.'], ...chung };
  if (k.tt === 'qua_han' || nap.homNay > bo.han) return { mau: 'xau', tieuDe: `Hết hạn từ ngày ${ngayDu(addDays(bo.han, 1))}`, dong: [tang, 'Muốn cho đổi thì hỏi sếp trước khi hứa với khách.'], ...chung };
  if (k.tt === 'chua') return { mau: 'luu_y', tieuDe: 'Mã thật nhưng chưa ghi là đã phát', dong: [tang, han, 'Đang đóng gói thì bấm phát. Khách đọc mã thì hỏi khách nhận tờ này từ gói hàng nào.'], ma, ghiChu, phatDuoc: true };
  return { mau: 'tot', tieuDe: 'Dùng được', dong: [tang, ...(thay && k.donPhat ? [`Phát cho ${khach(u, k.donPhat)}`] : []), han], ma, ghiChu, phatDuoc: false };
}

const UU_TIEN = ['giu', 'doi', 'qua_han', 'chua', 'bo'];
/** Khách làm mất tờ: tra bằng số điện thoại đủ số, chỉ trong các đơn người này được xem. */
function kiemSdt(nap: Nap, u: NguoiXem, sdt: string): KetQuaKiem {
  const ds = nap.ket.filter((k) => coDon(u, k.donPhat) && (soSdt(k.donPhat.sdt) === sdt || (k.phatTu === 'trang' && soSdt(k.to.sdt) === sdt))).sort((a, b) => UU_TIEN.indexOf(a.tt) - UU_TIEN.indexOf(b.tt));
  if (!ds.length) return { mau: 'thuong', tieuDe: 'Chưa thấy tờ nào phát cho số này', dong: ['Có thể lúc gói hàng chưa ghi mã. Nhờ khách đọc mã trên tờ.'], ma: null, ghiChu: null, phatDuoc: false };
  const [dau, ...con] = ds, r = kiemTo(nap, u, dau), giu = con.filter((k) => k.tt === 'giu');
  return { ...r, dong: [...r.dong, `Mã: ${nap.dauDu(dau.to)}`, ...(giu.length ? [`Khách còn giữ: ${giu.map((k) => `${nap.dauDu(k.to)} (${nap.bo.get(k.to.bo)?.ten ?? ''})`).join(', ')}`] : [])] };
}

export const laSdt = (q: string) => phoneVariants(q).length > 0;
/** Tra một mã (gõ, quét) hoặc một số điện thoại. */
export async function kiemMa(db: D1Database, u: NguoiXem, q: string, now = Date.now()): Promise<KetQuaKiem> {
  const rong = { ma: null, ghiChu: null, phatDuoc: false }, chu = q.trim().slice(0, 200), nap = await napVoucher(db, now);
  if (!nap) return { ...CHUA_BAT, ...rong };
  if (!chu) return { mau: 'thuong', tieuDe: 'Gõ 6 ký tự cuối của mã', dong: ['Hoặc gõ đủ số điện thoại của khách.'], ...rong };
  const to = timTo(nap, chu);
  if (to) return kiemTo(nap, u, to);
  if (laSdt(chu)) return kiemSdt(nap, u, soSdt(phoneVariants(chu)[0]));
  if (/^[\d\s.+-]+$/.test(chu)) return { mau: 'thuong', tieuDe: 'Gõ đủ số điện thoại', dong: ['Mã trên tờ luôn có cả chữ lẫn số, 6 ký tự.'], ...rong };
  if (chu.replace(/[^\p{L}\p{N}]/gu, '').length < DAI_MA - 1) return { mau: 'thuong', tieuDe: 'Gõ đủ 6 ký tự cuối của mã', dong: [], ...rong };
  return { ...saiMa(nap, chu), ...rong };
}

// ----- Phát một tờ -----

const NGAY_DON_GOI = 30;
/** Số đơn từ chữ gõ, mã vạch, hoặc đường dẫn đơn Pancake. */
const soDon = (s: string) => /[?&]order_id=([A-Za-z0-9]+)/.exec(s)?.[1] ?? s.trim().replace(/^#/, '');

/** Gắn tờ với đơn của gói hàng. Hai người bấm cùng lúc thì chỉ một người được (câu UPDATE kiểm lại trạng thái cũ). */
export async function phatTo(db: D1Database, u: NguoiXem, vao: { ma: string; don: string; pos?: string }, now = Date.now()): Promise<TraLoi<KetQuaPhat>> {
  const nap = await napVoucher(db, now), tra = (l: Loi, to: string | null, ghi: string, chonPos: KetQuaPhat['chonPos'] = null, ok = false): TraLoi<KetQuaPhat> => ({ body: { ok, ...l, chonPos, to }, ghi });
  if (!nap) return tra(CHUA_BAT, null, 'Phát voucher: chưa nạp mã');
  const k = timTo(nap, vao.ma);
  if (!k) return tra(saiMa(nap, vao.ma), null, 'Phát voucher: mã không có trong danh sách');
  const to = khoaTo(k.to), ma = nap.dauDu(k.to), bo = nap.bo.get(k.to.bo)!, so = soDon(vao.don), xem = `Phát tờ số ${to}`;
  if (!so) return tra({ mau: 'luu_y', tieuDe: 'Thiếu số đơn', dong: ['Gõ số đơn Pancake của gói hàng này.'] }, to, `${xem}: thiếu số đơn`);

  const keys = orderKeys(so, vao.pos ? allowedPos(u).filter((p) => p === vao.pos) : allowedPos(u)), dsDon = keys.length ? [...(await docDon(db, keys)).values()] : [];
  if (k.tt !== 'chua') {
    const cung = k.donPhat && dsDon.some((d) => d.id === k.donPhat?.id);
    if (k.tt === 'giu' && cung) return tra({ mau: 'tot', tieuDe: `Tờ ${ma} đã ghi cho đơn ${so} rồi`, dong: ['Không cần làm gì nữa.'] }, to, `${xem}: đã phát cho chính đơn ${so}`, null, true);
    const r = kiemTo(nap, u, k);
    if (k.tt === 'giu') return tra({ mau: 'xau', tieuDe: `Tờ ${ma} đã phát rồi`, dong: [coDon(u, k.donPhat) ? `Phát cho ${khach(u, k.donPhat)}, đơn ${k.donPhat.so} ngày ${ngayGon(k.to.phatLuc ?? k.donPhat.tao)}.` : '', 'Lấy tờ khác.'].filter(Boolean) }, to, `${xem}: đã phát từ trước`);
    return tra({ mau: 'xau', tieuDe: r.tieuDe, dong: ['Lấy tờ khác.'] }, to, `${xem}: tờ không phát được (${k.tt})`);
  }
  if (nap.homNay > bo.han) return tra({ mau: 'xau', tieuDe: `Tờ này hết hạn ngày ${ngayDu(bo.han)}`, dong: ['Đừng phát tờ hết hạn cho khách.'] }, to, `${xem}: hết hạn`);
  if (!dsDon.length) return tra({ mau: 'luu_y', tieuDe: `Chưa thấy đơn ${so.slice(0, 20)}`, dong: ['Đơn mới tạo thì đợi khoảng 5 phút rồi bấm lại. Hoặc xem lại số đơn.'] }, to, `${xem}: không thấy đơn`);
  const song = dsDon.filter(conSong);
  if (!song.length) return tra({ mau: 'xau', tieuDe: `Đơn ${so} đã huỷ hoặc hoàn`, dong: ['Không bỏ voucher vào gói này.'] }, to, `${xem}: đơn ${so} đã huỷ hoặc hoàn`);
  // Hai cửa hàng trùng số đơn: đơn cũ quá 30 ngày thì bỏ qua; vẫn còn hơn một thì hỏi.
  const moi = song.filter((d) => ngayVn(d.tao) >= addDays(nap.homNay, -NGAY_DON_GOI)), hop = moi.length ? moi : song;
  if (hop.length > 1) return tra({ mau: 'luu_y', tieuDe: `Có ${hop.length} đơn cùng số ${so}`, dong: ['Chọn đúng cửa hàng của gói này.'] }, to, `${xem}: hỏi cửa hàng của đơn ${so}`,
    hop.map((d) => ({ pos: d.pos, ten: posShortName(d.pos), khach: [`Đơn ngày ${ngayGon(d.tao)}`, coDon(u, d) && khach(u, d)].filter(Boolean).join(' · ') })));
  const don = hop[0], coRoi = nap.ket.find((x) => x.donPhat?.id === don.id), TRUNG: Loi = { mau: 'luu_y', tieuDe: `Đơn ${so} đã có một tờ`, dong: ['Mỗi gói hàng bỏ một tờ.'] };
  if (coRoi) return tra({ ...TRUNG, dong: [`Tờ đã ghi: ${khoaTo(coRoi.to) === to ? ma : `${nap.bo.get(coRoi.to.bo)?.ten ?? ''} số ${coRoi.to.stt}`}.`, ...TRUNG.dong] }, to, `${xem}: đơn ${so} đã có tờ khác`);
  let doi = 0;
  try {
    doi = Number((await db.prepare('UPDATE voucher_ma SET don_phat=?,phat_luc=?,phat_boi=?,sdt=? WHERE ma=? AND bo_luc IS NULL AND don_phat IS ?')
      .bind(don.id, new Date(now).toISOString().slice(0, 19), u.displayName ?? null, soSdt(don.sdt) || null, k.to.ma, k.to.donPhat).run()).meta.changes);
  } catch (error) { if (!/UNIQUE/i.test(String(error))) throw error; return tra(TRUNG, to, `${xem}: đơn ${so} vừa có tờ khác`); }
  if (!doi) return tra({ mau: 'luu_y', tieuDe: 'Tờ này vừa có người phát', dong: ['Bấm kiểm lại mã để xem.'] }, to, `${xem}: vừa có người phát`);
  const con = nap.ket.filter((x) => x.to.bo === k.to.bo && x.tt === 'chua').length - 1;
  return tra({ mau: 'tot', tieuDe: `Đã phát ${ma}`, dong: [[`Đơn ${so}`, posShortName(don.pos), coDon(u, don) ? khach(u, don) : ''].filter(Boolean).join(' · '), `Còn ${con} tờ ${bo.ten} chưa phát.`] }, to, `${xem} cho đơn ${so} (${posShortName(don.pos)})`, null, true);
}

/** Bỏ gắn một tờ phát nhầm: người có trang làm được trong ngày, chủ hệ thống và giám đốc lúc nào cũng được. Đã đổi quà thì thôi. */
export async function huyPhat(db: D1Database, u: NguoiXem, khoa: string, now = Date.now()): Promise<TraLoi<KetQuaPhat>> {
  const nap = await napVoucher(db, now), k = nap && toTheoKhoa(nap, khoa), tra = (ok: boolean, mau: Mau, tieuDe: string, dong: string[], ghi: string, status?: number): TraLoi<KetQuaPhat> => ({ status, body: { ok, mau, tieuDe, dong, chonPos: null, to: k ? khoa : null }, ghi: `Hoàn tác phát tờ số ${k ? khoa : '?'}: ${ghi}` });
  if (!nap || !k) return tra(false, 'xau', 'Không thấy tờ này', [], 'không có tờ', 404);
  if (k.phatTu !== 'trang' || !k.to.donPhat) return tra(false, 'luu_y', 'Tờ này không phát ở trang Voucher', ['Phát bằng ghi chú đơn thì xoá mã khỏi ghi chú trên Pancake.'], 'không phát ở trang');
  if (k.tt === 'doi') return tra(false, 'xau', 'Khách đã đổi quà bằng tờ này', ['Không gỡ được nữa.'], 'đã đổi quà');
  if (!duocQuyet(u) && ngayVn(k.to.phatLuc ?? '1970-01-01T00:00:00') !== nap.homNay) return tra(false, 'xau', 'Chỉ sửa được tờ phát trong hôm nay', ['Tờ cũ hơn thì nhờ chủ hệ thống hoặc giám đốc.'], 'quá ngày');
  const r = await db.prepare('UPDATE voucher_ma SET don_phat=NULL,phat_luc=NULL,phat_boi=NULL,sdt=NULL WHERE ma=? AND don_phat=?').bind(k.to.ma, k.to.donPhat).run();
  return Number(r.meta.changes) ? tra(true, 'tot', `Đã gỡ tờ số ${k.to.stt}`, ['Tờ về lại số chưa phát.'], 'xong') : tra(false, 'luu_y', 'Tờ này vừa có người sửa', ['Tải lại trang để xem.'], 'vừa có người sửa');
}

// ----- Nút ở "Cần xem" và "Nên gọi" -----

/** Các câu trả lời hợp lệ của từng loại việc. */
const CHON: Record<string, readonly string[]> = {
  hai_don: ['khong'], khong_ro: ['phat', 'doi'], khach_khac: ['cho', 'khong'], qua_han: ['cho', 'khong'], chua_phat: ['dung'], chua_qua: ['xem'], doi_huy: ['xem'], go_qua: ['xem'], da_bo: ['xem'], goi: ['roi'],
};
export type VaoQuyet = { to?: unknown; chu?: unknown; don?: unknown; loai?: unknown; chon?: unknown };
const chuoi = (x: unknown, dai = 80) => (typeof x === 'string' ? x.trim().slice(0, dai) : '');

/** Ghi một câu trả lời; `chon` rỗng (null) = hoàn tác câu đã bấm. */
export async function quyetViec(db: D1Database, u: NguoiXem, vao: VaoQuyet, now = Date.now()): Promise<TraLoi<{ ok: boolean; error?: string }>> {
  const loai = chuoi(vao.loai), don = chuoi(vao.don), chon = vao.chon === null ? null : chuoi(vao.chon), khoa = chuoi(vao.to), chu = chuoi(vao.chu, 12);
  const loi = (error: string, status: number): TraLoi<{ ok: boolean; error?: string }> => ({ status, body: { ok: false, error }, ghi: `Voucher, ${loai || 'việc lạ'}: ${error}` });
  if (loai !== 'goi' && !duocQuyet(u)) return loi('Chỉ chủ hệ thống và giám đốc bấm được nút này.', 403);
  const nap = await napVoucher(db, now);
  if (!nap) return loi('Chưa có mã voucher nào.', 404);
  let ma: string, idDon = don, ten: string;
  if (loai === 'doc_sai') {
    if (!chu || (chon !== null && chon !== 'bo' && !(chon.startsWith('la:') && nap.kho.ma.has(chon.slice(3))))) return loi('Lựa chọn không hợp lệ.', 400);
    if (chon !== null && !nap.sai.some((s) => s.chu === chu && s.don.id === don)) return loi('Việc này vừa có người xử lý hoặc ghi chú đã sửa. Tải lại trang.', 409);
    ma = chu; ten = 'mã ghi sai';
  } else {
    const k = toTheoKhoa(nap, khoa);
    if (!k) return loi('Không thấy tờ này.', 404);
    if (!Object.hasOwn(CHON, loai) || (chon !== null && !CHON[loai].includes(chon))) return loi('Lựa chọn không hợp lệ.', 400);
    if (loai === 'goi') { if (!coDon(u, k.donPhat)) return loi('Tờ này không thuộc phạm vi của bạn.', 403); idDon = k.donPhat.id; }
    else if (chon !== null && !k.viec.some((v) => v.don.id === don || v.donKhac?.id === don)) return loi('Việc này vừa có người xử lý hoặc đơn đã đổi. Tải lại trang.', 409);
    ma = k.to.ma; ten = `tờ số ${khoa}`;
  }
  const so = idDon.slice(idDon.indexOf(':') + 1), cau = `Voucher ${ten}, đơn ${so}: ${loai}`;
  if (chon === null) {
    await db.prepare('DELETE FROM voucher_quyet WHERE ma=? AND don=? AND loai=?').bind(ma, idDon, loai).run();
    return { body: { ok: true }, ghi: `${cau}, hoàn tác` };
  }
  await db.prepare('INSERT INTO voucher_quyet (ma,don,loai,chon,boi,luc) VALUES (?,?,?,?,?,?) ON CONFLICT(ma,don,loai) DO UPDATE SET chon=excluded.chon,boi=excluded.boi,luc=excluded.luc')
    .bind(ma, idDon, loai, chon, u.displayName ?? null, new Date(now).toISOString().slice(0, 19)).run();
  const la = chon.startsWith('la:') ? nap.theoMa.get(chon.slice(3)) : null;
  return { body: { ok: true }, ghi: `${cau} = ${la ? `là tờ số ${khoaTo(la.to)}` : chon}` };
}

// ----- Chủ hệ thống: bỏ tờ, sửa bộ -----

export type VaoBo = { action?: unknown; to?: unknown; lyDo?: unknown; bo?: unknown; ten?: unknown; han?: unknown; tuKhoa?: unknown };
export async function suaBo(db: D1Database, u: NguoiXem, vao: VaoBo, now = Date.now()): Promise<TraLoi<{ ok: boolean; error?: string }>> {
  const viec = chuoi(vao.action), loi = (error: string, status: number): TraLoi<{ ok: boolean; error?: string }> => ({ status, body: { ok: false, error }, ghi: `Voucher, ${viec || 'việc lạ'}: ${error}` });
  if (!isOwner(u)) return loi('Chỉ chủ hệ thống làm được việc này.', 403);
  const nap = await napVoucher(db, now);
  if (!nap) return loi('Chưa có mã voucher nào.', 404);
  if (viec === 'bo_to' || viec === 'mo_to') {
    const khoa = chuoi(vao.to), k = toTheoKhoa(nap, khoa);
    if (!k) return loi('Không thấy tờ này.', 404);
    if (viec === 'bo_to' && k.tt === 'doi') return loi('Khách đã đổi quà bằng tờ này, không bỏ được.', 409);
    const lyDo = chuoi(vao.lyDo, 120) || 'Mất hoặc in hỏng';
    if (viec === 'bo_to') await db.prepare('UPDATE voucher_ma SET bo_luc=?,bo_ly_do=?,bo_boi=? WHERE ma=?').bind(new Date(now).toISOString().slice(0, 19), lyDo, u.displayName ?? null, k.to.ma).run();
    else await db.prepare('UPDATE voucher_ma SET bo_luc=NULL,bo_ly_do=NULL,bo_boi=NULL WHERE ma=?').bind(k.to.ma).run();
    return { body: { ok: true }, ghi: viec === 'bo_to' ? `Bỏ tờ voucher số ${khoa}: ${lyDo}` : `Mở lại tờ voucher số ${khoa}` };
  }
  if (viec !== 'sua') return loi('Việc không hợp lệ.', 400);
  const b = nap.bo.get(Number(vao.bo)), ten = chuoi(vao.ten), han = chuoi(vao.han), tuKhoa = Array.isArray(vao.tuKhoa) ? [...new Set(vao.tuKhoa.map((x) => chuoi(x, 40)).filter((x) => x.length > 1))].slice(0, 10) : null;
  if (!b) return loi('Không thấy loại quà này.', 404);
  if (!ten || !tuKhoa || !/^20\d{2}-\d{2}-\d{2}$/.test(han) || addDays(han, 0) !== han) return loi('Thiếu tên quà hoặc ngày hết hạn chưa đúng.', 400);
  await db.prepare('UPDATE voucher_bo SET ten=?,han=?,tu_khoa=? WHERE id=?').bind(ten, han, JSON.stringify(tuKhoa), b.id).run();
  return { body: { ok: true }, ghi: `Sửa loại quà voucher ${b.id}: "${b.ten}", hạn ${b.han} thành "${ten}", hạn ${han}` };
}
