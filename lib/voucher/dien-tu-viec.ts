// Việc của voucher điện tử: danh sách, tạo và gắn cho khách, huỷ, đặt loại (docs/plans/2027-01-02-voucher-dien-tu). Không gọi Pancake, không nhắn Zalo.
// `ghi` = câu vào Nhật ký: chỉ có số thứ tự, không bao giờ có mã, mức giảm hay khách.
import { isOwner } from '@/lib/auth/access';
import type { SessionUser } from '@/lib/auth/auth';
import { canAccessCustomer } from '@/lib/reports/customer-find';
import { posShortName } from '@/lib/shared/pos-short';
import { addDays, todayVn } from '@/lib/shared/report-time';
import { shownPhone } from '@/lib/shared/tim-ban-ghi';
import { quenKho, voucherBat } from '@/lib/voucher/bang';
import { chuanDau } from '@/lib/voucher/nhan-ma';
import { coForm, dienTuBat, maMoi, taoBangDt } from '@/lib/voucher/dien-tu';
import { locKhach, moKhach, tenKhach, xemDuocDt } from '@/lib/voucher/dien-tu-kiem';
import { dungSaiKhach } from '@/lib/voucher/dinh';
import { capNhatLichSu, cauSu, cuaAi, damBao, ghiSu, gioVn, mocGio } from '@/lib/voucher/lich-su';
import { CAO, RONG } from '@/lib/voucher/khuon-anh';
import { docMuc, type MucGiam } from '@/lib/voucher/muc-giam';
import { docShop, duocQuyet, khoaTo, linkDon, napVoucher, ngayDu, thayPos, toTheoKhoa, type Nap, type NguoiXem } from '@/lib/voucher/so-lieu';
import { chuoi, type Loi, type TraLoi } from '@/lib/voucher/thao-tac';
import { ngayVn, type KetQuaTo } from '@/lib/voucher/trang-thai';

export type TinhTrangDt = 'chua_toi' | 'chua_dung' | 'da_dung' | 'qua_han' | 'huy';
export type VoucherDt = {
  to: string; bo: number; loai: string; ma: string; tt: TinhTrangDt; tu: string; han: string; khach: string; sdt: string; tenPos: string; ai: string | null; ngay: string; gio: string;
  saiKhach: boolean; /** Đơn đã dùng mã; null = chưa dùng, đang chờ đơn, hoặc đơn của khách người này không được xem. */ don: { so: string; pos: string; link: string | null } | null;
  choDon: boolean; huyDuoc: boolean; goDuoc: boolean; /** Có đủ hình hai mặt để mở ảnh. */ coAnh: boolean;
};
export type LoaiXem = { id: number; ten: string; dau: string; tu: string; han: string; muc: MucGiam[]; qua: string; coForm: boolean; tt: 'chua_toi' | 'dang' | 'het' };
export type TrangDienTu = { bat: boolean; homNay: string; /** Công tắc tạo mới đang bật. */ tao: boolean; sua: boolean; loai: LoaiXem[]; tong: { tao: number; chuaDung: number; daDung: number; saiKhach: number; quaHan: number; huy: number }; ds: VoucherDt[] };
export type KetQuaTao = Loi & { ok: boolean; /** false = khách đã có voucher loại này, trả lại voucher cũ. */ moi: boolean; voucher: VoucherDt | null };

const ttDt = (nap: Nap, k: KetQuaTo): TinhTrangDt => k.tt === 'bo' ? 'huy' : k.tt === 'doi' ? 'da_dung' : nap.homNay > (nap.bo.get(k.to.bo)?.han ?? '') ? 'qua_han' : nap.homNay < (nap.dt.loai.get(k.to.bo)?.tu ?? '') ? 'chua_toi' : 'chua_dung';
const laCuaToi = (u: NguoiXem, id: string | null | undefined) => !!id && id === u.userId;
function xemVoucher(nap: Nap, u: NguoiXem, k: KetQuaTo, shop: ReadonlyMap<string, string>, form: ReadonlySet<number>): VoucherDt {
  const d = k.dt!, bo = nap.bo.get(k.to.bo)!, tt = ttDt(nap, k), o = k.donDoi, sai = dungSaiKhach(k), quyet = duocQuyet(u);
  const xemDon = !!o && (quyet ? thayPos(u)(o.pos) : !sai || laCuaToi(u, k.dinh?.boiId));
  return { to: khoaTo(k.to), bo: bo.id, loai: bo.ten, ma: nap.dauDu(k.to), tt, tu: nap.dt.loai.get(bo.id)?.tu ?? '', han: bo.han, khach: d.ten || 'Khách chưa có tên', sdt: shownPhone(d.sdt, u.role), tenPos: posShortName(d.pos), ai: d.boi, ngay: ngayVn(d.luc), gio: gioVn(d.luc),
    saiKhach: sai, don: xemDon ? { so: o.so, pos: posShortName(o.pos), link: quyet ? linkDon(shop, o.pos, o.so) : null } : null, choDon: tt === 'da_dung' && !o && !k.dinh?.don, huyDuoc: tt !== 'huy' && tt !== 'da_dung' && (quyet || laCuaToi(u, d.boiId)),
    goDuoc: !!k.dinh && (quyet ? thayPos(u)(k.dinh.pos) : laCuaToi(u, k.dinh.boiId) && ngayVn(k.dinh.luc) === nap.homNay), coAnh: form.has(bo.id) };
}
const loaiXem = (nap: Nap, form: ReadonlySet<number>): LoaiXem[] => [...nap.dt.loai.values()].flatMap((l) => { const b = nap.bo.get(l.bo); return b ? [{ id: b.id, ten: b.ten, dau: b.dau, tu: l.tu, han: b.han, muc: l.muc, qua: l.qua, coForm: form.has(b.id), tt: nap.homNay > b.han ? 'het' as const : nap.homNay < l.tu ? 'chua_toi' as const : 'dang' as const }] : []; }).sort((a, b) => b.id - a.id);

const NHIEU = 1000;
/** Voucher của khách người này được xem và voucher người này tạo, mới nhất trước. */
export async function trangDienTu(db: D1Database, u: SessionUser, now = Date.now()): Promise<TrangDienTu> {
  const [nap, tao, form, shop] = await Promise.all([napVoucher(db, now), dienTuBat(db), coForm(db), docShop(db)]), rong = { tao: 0, chuaDung: 0, daDung: 0, saiKhach: 0, quaHan: 0, huy: 0 };
  if (!nap) return { bat: await voucherBat(db), homNay: todayVn(now), tao, sua: isOwner(u), loai: [], tong: rong, ds: [] };
  const tat = nap.ket.filter((k) => k.dt), thay = await locKhach(db, u, tat.map((k) => k.dt!));
  const ds = tat.filter((k) => thay(k.dt!.pos, k.dt!.sdt) || (laCuaToi(u, k.dt!.boiId) && thayPos(u)(k.dt!.pos))).sort((a, b) => b.dt!.luc.localeCompare(a.dt!.luc) || b.to.stt - a.to.stt).map((k) => xemVoucher(nap, u, k, shop, form));
  const dem = (...t: TinhTrangDt[]) => ds.filter((x) => t.includes(x.tt)).length;
  return { bat: true, homNay: nap.homNay, tao, sua: isOwner(u), loai: loaiXem(nap, form), tong: { tao: ds.length, chuaDung: dem('chua_toi', 'chua_dung'), daDung: dem('da_dung'), saiKhach: ds.filter((x) => x.saiKhach).length, quaHan: dem('qua_han'), huy: dem('huy') }, ds: ds.slice(0, NHIEU) };
}

/** Tạo mã và gắn cho khách. Khách đã có voucher loại này thì trả lại voucher cũ để gửi lại. Hai người cùng tạo cho một khách thì cùng nhận một mã. */
export async function taoDt(db: D1Database, u: SessionUser, vao: { bo?: unknown; ref?: string; sdt?: string; pos?: string }, now = Date.now(), lan = 1): Promise<TraLoi<KetQuaTao>> {
  const tra = (mau: Loi['mau'], tieuDe: string, dong: string[], ghi: string, x: Partial<KetQuaTao> = {}): TraLoi<KetQuaTao> => ({ body: { ok: false, mau, tieuDe, dong, moi: false, voucher: null, ...x }, ghi: `Tạo voucher điện tử: ${ghi}` });
  const [nap, bat, form, shop] = await Promise.all([napVoucher(db, now), dienTuBat(db), coForm(db), docShop(db)]);
  const mot = nap?.dt.loai.size === 1 ? [...nap.dt.loai.keys()][0] : null, l = nap?.dt.loai.get(vao.bo === undefined || vao.bo === null || vao.bo === '' ? mot ?? -1 : Number(vao.bo)), bo = l && nap?.bo.get(l.bo);
  if (!nap || !l || !bo) return tra('luu_y', nap?.dt.loai.size ? 'Chọn loại voucher' : 'Chưa có loại voucher điện tử', [], 'chưa chọn loại');
  const ds = await moKhach(u, vao);
  if (!ds.length) return tra('luu_y', 'Chọn khách trước khi tạo', [], 'chưa có khách');
  // Hồ sơ khách gộp nhiều cửa hàng: lấy cửa hàng đầu tiên có khách này mà người tạo được xem.
  let k: (typeof ds)[number] | null = null, ten: string | null = null;
  for (const x of ds) { if (!(await canAccessCustomer(db, u, x.pos, x.phone))) continue; const t = await tenKhach(db, x); if (t !== null) { k = x; ten = t; break; } }
  if (!k) return tra('xau', 'Khách này không thuộc phạm vi của bạn', ['Chỉ tạo voucher cho khách bạn hoặc team bạn đang cầm.'], 'khách ngoài phạm vi');
  const { sdt, pos } = k, cu = nap.ket.filter((x) => x.dt?.bo === bo.id && x.dt.sdt === sdt).sort((a, b) => b.dt!.lan - a.dt!.lan)[0];
  if (cu && cu.tt !== 'bo') {
    // Cùng số điện thoại mà người khác tạo ở cửa hàng khác: chỉ mở ra khi được xem.
    if (!(await xemDuocDt(db, u, cu))) return tra('luu_y', 'Khách đã có voucher này', ['Nhờ người đã tạo hoặc quản lý gửi lại.'], 'khách đã có voucher, ngoài phạm vi');
    const v = xemVoucher(nap, u, cu, shop, form);
    return tra(v.tt === 'da_dung' ? 'luu_y' : 'tot', v.tt === 'da_dung' ? 'Khách đã dùng voucher này' : 'Khách đã có voucher này', v.tt === 'da_dung' ? [] : ['Gửi lại ảnh bên dưới. Muốn mã mới thì huỷ mã cũ.'], `mở lại số ${v.to}`, { ok: true, voucher: v });
  }
  if (!bat) return tra('luu_y', 'Đang tạm ngừng tạo voucher mới', ['Mã đã gửi vẫn dùng bình thường.'], 'đang tắt');
  if (nap.homNay > bo.han) return tra('xau', `Voucher này hết hạn ngày ${ngayDu(bo.han)}`, [], 'loại đã hết hạn');
  if (!form.has(bo.id)) return tra('luu_y', 'Loại voucher này chưa có hình', ['Nhờ chủ hệ thống thêm hình hai mặt.'], 'loại chưa có hình');
  await damBao(db, now); await taoBangDt(db);
  const ma = maMoi(nap.kho.ma), ai = cuaAi(u), luc = mocGio(now);
  try {
    await db.batch([
      db.prepare('INSERT INTO voucher_dien_tu (ma,bo,pos,sdt,ten,lan,boi,boi_id,luc) VALUES (?,?,?,?,?,?,?,?,?)').bind(ma, bo.id, pos, sdt, ten ?? '', (cu?.dt?.lan ?? 0) + 1, ai.boi, ai.boiId, luc),
      db.prepare('INSERT INTO voucher_ma (ma,bo,stt) SELECT ?,?,COALESCE(MAX(stt),0)+1 FROM voucher_ma WHERE bo=?').bind(ma, bo.id, bo.id),
      cauSu(db, { ma, viec: 'tao', ...ai, pos, sdt, ten }, now),
    ]);
  } catch (error) {
    // Vừa có người tạo cho chính khách này (hoặc trùng mã, rất hiếm): đọc lại từ đầu.
    if (!/UNIQUE|PRIMARY/i.test(String(error)) || lan >= 4) throw error;
    return taoDt(db, u, vao, now, lan + 1);
  }
  quenKho(db);
  const sau = await napVoucher(db, now), s = sau?.theoMa.get(ma);
  if (!sau || !s?.dt) throw new Error('voucher điện tử: ghi xong đọc lại không thấy');
  const v = xemVoucher(sau, u, s, shop, form);
  return tra('tot', `Đã tạo cho ${v.khach}`, [], `xong, số ${v.to} (${posShortName(pos)})`, { ok: true, moi: true, voucher: v });
}

/** Huỷ mã chưa dùng: người tạo, chủ hệ thống, giám đốc. Huỷ xong không mở lại; cần thì tạo mã mới. */
export async function huyDt(db: D1Database, u: SessionUser, khoa: string, now = Date.now()): Promise<TraLoi<Loi & { ok: boolean }>> {
  const nap = await napVoucher(db, now), k = nap && toTheoKhoa(nap, khoa), d = k?.dt;
  const tra = (ok: boolean, mau: Loi['mau'], tieuDe: string, dong: string[], ghi: string, ma?: number): TraLoi<Loi & { ok: boolean }> => ({ ma, body: { ok, mau, tieuDe, dong }, ghi: `Huỷ voucher điện tử số ${d ? khoa : '?'}: ${ghi}` });
  if (!nap || !k || !d || !(await xemDuocDt(db, u, k))) return tra(false, 'xau', 'Không thấy voucher này', [], 'không có', 404);
  if (!duocQuyet(u) && !laCuaToi(u, d.boiId)) return tra(false, 'xau', 'Voucher do người khác tạo', ['Nhờ người tạo, chủ hệ thống hoặc giám đốc huỷ.'], 'không phải người tạo', 403);
  if (k.tt === 'bo') return tra(true, 'luu_y', 'Voucher này đã huỷ từ trước', [], 'đã huỷ từ trước');
  if (k.tt === 'doi') return tra(false, 'xau', 'Voucher đã dùng, không huỷ được', [], 'đã dùng');
  // Vừa có người bấm Dùng thì chỗ dùng đó khác lần mình vừa đọc: không huỷ.
  const luc = mocGio(now), cu = nap.dinh.get(d.ma)?.luc ?? '';
  await damBao(db, now);
  const r = await db.batch([
    db.prepare("UPDATE voucher_ma SET bo_luc=?,bo_ly_do='Huỷ',bo_boi=? WHERE ma=? AND bo_luc IS NULL AND NOT EXISTS (SELECT 1 FROM voucher_dinh WHERE ma=? AND luc<>?)").bind(luc, u.displayName ?? null, d.ma, d.ma, cu),
    cauSu(db, { ma: d.ma, viec: 'huy', ...cuaAi(u), pos: d.pos, sdt: d.sdt, ten: d.ten }, now, ['EXISTS (SELECT 1 FROM voucher_ma WHERE ma=? AND bo_luc=?)', d.ma, luc]),
  ]);
  if (!Number(r[0].meta.changes)) return tra(false, 'luu_y', 'Voucher vừa có người dùng hoặc huỷ', ['Tải lại để xem.'], 'vừa có người sửa');
  await capNhatLichSu(db, now, d.ma);
  return tra(true, 'tot', 'Đã huỷ voucher', ['Tạo lại được mã mới cho khách.'], 'xong');
}

// ----- Ảnh -----

const MO_LAI_MS = 2 * 60000;
/** Hình nền và chữ của một mặt. null = không có, hoặc không được xem. Mỗi lần mở ghi một dòng lịch sử; hai mặt mở cùng lúc là một lần. */
export async function anhDt(db: D1Database, u: SessionUser, khoa: string, mat: 'truoc' | 'sau', now = Date.now()): Promise<{ nen: string; ma: string; ten: string } | null> {
  const nap = await napVoucher(db, now), k = nap && toTheoKhoa(nap, khoa), d = k?.dt;
  if (!nap || !k || !d || !(await xemDuocDt(db, u, k))) return null;
  const f = await db.prepare('SELECT loai,anh FROM voucher_dt_form WHERE bo=? AND mat=?').bind(d.bo, mat).first<{ loai: string; anh: string }>();
  if (!f) return null;
  const gan = await db.prepare("SELECT 1 AS co FROM voucher_su WHERE ma=? AND boi_id IS ? AND viec IN ('tao','mo_anh') AND luc>=? LIMIT 1").bind(d.ma, u.userId, mocGio(now - MO_LAI_MS)).first();
  if (!gan) await ghiSu(db, [{ ma: d.ma, viec: 'mo_anh', ...cuaAi(u), pos: d.pos, sdt: d.sdt, ten: d.ten }], now);
  return { nen: `data:${f.loai};base64,${f.anh}`, ma: nap.dauDu(k.to), ten: d.ten };
}

// ----- Chủ hệ thống: loại voucher -----

const DAI_ANH = 6_000_000;
/** Đúng hình PNG 1080 x 1720 thì trả phần base64. */
function docAnh(x: unknown): string | null {
  const s = typeof x === 'string' ? x.replace(/^data:image\/png;base64,/, '') : '';
  if (!s || s.length > DAI_ANH || !/^[A-Za-z0-9+/]+=*$/.test(s)) return null;
  const b = Buffer.from(s.slice(0, 64), 'base64');
  return b.length >= 24 && b.readUInt32BE(0) === 0x89504e47 && b.readUInt32BE(16) === RONG && b.readUInt32BE(20) === CAO ? s : null;
}
const ngayDung = (s: string) => /^20\d{2}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && addDays(s, 0) === s;
export type VaoLoai = { id?: unknown; ten?: unknown; dau?: unknown; tu?: unknown; han?: unknown; muc?: unknown; qua?: unknown; truoc?: unknown; sau?: unknown };
/** Thêm loại mới (không gửi `id`) hoặc sửa. Hình mặt nào không gửi thì giữ hình cũ. `thu` = chỉ kiểm, không ghi. */
export async function luuLoai(db: D1Database, u: NguoiXem, vao: VaoLoai, now = Date.now(), thu = false): Promise<TraLoi<{ ok: boolean; error?: string; id?: number }>> {
  const loi = (error: string, status: number) => ({ status, body: { ok: false, error }, ghi: `Loại voucher điện tử: ${error}` });
  if (!isOwner(u)) return loi('Chỉ chủ hệ thống làm được việc này.', 403);
  if (!(await voucherBat(db))) return loi('Phần voucher đang tắt hoặc chưa nạp mã.', 404);
  const nap = await napVoucher(db, now), moi = vao.id === undefined || vao.id === null, cu = moi ? null : nap?.dt.loai.get(Number(vao.id)), boCu = cu ? nap?.bo.get(cu.bo) : null;
  if (!moi && (!cu || !boCu)) return loi('Không thấy loại voucher này.', 404);
  const ten = chuoi(vao.ten, 60), dau = boCu ? boCu.dau : chuoi(vao.dau, 16).toUpperCase(), tu = chuoi(vao.tu), han = chuoi(vao.han), muc = docMuc(vao.muc ?? []), qua = chuoi(vao.qua, 80);
  if (!ten) return loi('Thiếu tên voucher.', 400);
  if (!/^[A-Z0-9]{2,6}-(?:[A-Z0-9]{1,6}-)?$/.test(dau)) return loi('Phần đầu mã chưa đúng, ví dụ AB12-.', 400);
  // Phần đầu này nằm trong phần đầu kia thì đọc mã trong ghi chú đơn sẽ lẫn.
  const gon = chuanDau(dau);
  if (!boCu && [...(nap?.bo.values() ?? [])].some((b) => { const g = chuanDau(b.dau); return g.startsWith(gon) || gon.startsWith(g); })) return loi('Phần đầu mã trùng với một loại đã có.', 409);
  if (!ngayDung(tu) || !ngayDung(han) || tu > han) return loi('Ngày bắt đầu hoặc ngày hết hạn chưa đúng.', 400);
  if (!muc) return loi('Mức giảm chưa đúng: số tiền là số nguyên, các mức không chồng nhau.', 400);
  if (!muc.length && !qua) return loi('Điền mức giảm hoặc tên quà.', 400);
  const hinh = (['truoc', 'sau'] as const).flatMap((mat) => (vao[mat] === undefined || vao[mat] === null ? [] : [{ mat, anh: docAnh(vao[mat]) }]));
  if (hinh.some((h) => !h.anh)) return loi(`Hình phải là PNG khổ ${RONG} x ${CAO}.`, 400);
  if (thu) return { body: { ok: true, ...(cu ? { id: cu.bo } : {}) }, ghi: 'Loại voucher điện tử: chạy thử' };
  await damBao(db, now); await taoBangDt(db);
  const luc = new Date(now).toISOString().slice(0, 19), id = cu?.bo ?? Number((await db.prepare('SELECT COALESCE(MAX(id),0)+1 AS n FROM voucher_bo').first<{ n: number }>())?.n);
  await db.batch([
    cu ? db.prepare('UPDATE voucher_bo SET ten=?,han=? WHERE id=?').bind(ten, han, id) : db.prepare("INSERT INTO voucher_bo (id,ten,dau,tu_khoa,han,tao_luc) VALUES (?,?,?,'[]',?,?)").bind(id, ten, dau, han, luc),
    db.prepare('INSERT INTO voucher_dt_bo (bo,tu,muc,qua) VALUES (?,?,?,?) ON CONFLICT(bo) DO UPDATE SET tu=excluded.tu,muc=excluded.muc,qua=excluded.qua').bind(id, tu, JSON.stringify(muc), qua),
    ...hinh.map((h) => db.prepare("INSERT INTO voucher_dt_form (bo,mat,loai,anh,luc) VALUES (?,?,'image/png',?,?) ON CONFLICT(bo,mat) DO UPDATE SET anh=excluded.anh,luc=excluded.luc").bind(id, h.mat, h.anh, luc)),
    cauSu(db, { ma: '', bo: id, viec: 'sua_loai', ...cuaAi(u), chu: `Áp dụng ${ngayDu(tu)} đến hết ${ngayDu(han)}` }, now),
  ]);
  quenKho(db);
  await capNhatLichSu(db, now);
  return { body: { ok: true, id }, ghi: `${cu ? 'Sửa' : 'Thêm'} loại voucher điện tử ${id}, hạn ${han}` };
}
