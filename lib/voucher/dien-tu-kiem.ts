// Kiểm một mã voucher điện tử với khách đang mua (docs/plans/2027-01-02-voucher-dien-tu). Sai khách, quá hạn, chưa tới ngày: báo đỏ nhưng vẫn cho dùng.
// Đã dùng, đã huỷ: không dùng được. Câu báo không nói mã của ai với người không được xem khách đó.
import { allowedPos, NO_POS } from '@/lib/auth/access';
import type { SessionUser } from '@/lib/auth/auth';
import { openPhoneRef } from '@/lib/auth/phone-privacy';
import { canAccessCustomer } from '@/lib/reports/customer-find';
import { addDays } from '@/lib/shared/report-time';
import { phoneVariants } from '@/lib/shared/search-query';
import { shownPhone } from '@/lib/shared/tim-ban-ghi';
import { nguoiTrongPhamVi } from '@/lib/teams/staff-scope';
import { dungSaiKhach } from '@/lib/voucher/dinh';
import { cauGiam, timMuc, type MucGiam } from '@/lib/voucher/muc-giam';
import { duocQuyet, ngayDu, ngayGon, thayPos, type Nap, type NguoiXem } from '@/lib/voucher/so-lieu';
import type { Loi } from '@/lib/voucher/thao-tac';
import { soSdt, type KetQuaTo } from '@/lib/voucher/trang-thai';

/** Khách đang mua. `sdt` đã chuẩn hoá, `phone` như trong mã tham chiếu. */
export type KhachMua = { pos: string; sdt: string; phone: string };
export type CanhBao = 'sai_khach' | 'qua_han' | 'chua_toi';
/** Phần thêm của câu trả lời kiểm mã khi là voucher điện tử. App đọc cùng dạng này. */
export type KemDienTu = {
  /** null = chưa chọn khách. */
  khachDung: boolean | null; canhBao: CanhBao[];
  /** Bấm Dùng được; có `canhBao` thì nút là "Vẫn dùng" và phải gửi kèm vanDung. */
  dungDuoc: boolean;
  loai: string; qua: string; tu: string; han: string; muc: MucGiam[];
  /** Theo giá trị đơn đã gửi; null khi chưa gửi hoặc chưa đủ mức. */
  giam: number | null; cauGiam: string | null;
  /** Khách được cấp mã, chỉ cho người được xem khách đó. */
  capCho: { ten: string; sdt: string } | null;
};

/** Khách từ mã tham chiếu (có thể nhiều cửa hàng) hoặc số + cửa hàng. Chỉ trả cửa hàng người này được xem. */
export async function moKhach(u: NguoiXem, vao: { ref?: string; sdt?: string; pos?: string }): Promise<KhachMua[]> {
  const mo = vao.ref ? await openPhoneRef(vao.ref) : vao.sdt && vao.pos ? { posId: vao.pos, phone: phoneVariants(vao.sdt)[0] ?? '' } : null, sdt = soSdt(mo?.phone), co = allowedPos(u).filter((p) => p !== NO_POS);
  return mo && sdt ? mo.posId.split(',').filter((p) => co.includes(p)).map((pos) => ({ pos, sdt, phone: mo.phone })) : [];
}
/** Tên khách đang có trên web. Nơi gọi phải kiểm quyền xem khách trước. */
export async function tenKhach(db: D1Database, k: KhachMua): Promise<string | null> {
  const so = JSON.stringify([...new Set([k.phone, k.sdt, ...phoneVariants(k.sdt)])]);
  const r = await db.prepare("SELECT name FROM pos_customers WHERE pos_id=? AND phone IN (SELECT value FROM json_each(?)) ORDER BY COALESCE(name,'')='' LIMIT 1").bind(k.pos, so).first<{ name: string | null }>()
    ?? await db.prepare('SELECT customer_name AS name FROM raw_pos_orders INDEXED BY idx_raw_orders_phone WHERE pos_id=? AND phone IN (SELECT value FROM json_each(?)) ORDER BY created_at DESC LIMIT 1').bind(k.pos, so).first<{ name: string | null }>();
  return r ? (r.name ?? '').trim() : null;
}

/** Trong các khách này, khách nào người này được xem: theo đúng luật canAccessCustomer, đọc một câu cho cả danh sách. */
export async function locKhach(db: D1Database, u: NguoiXem, ds: readonly { pos: string; sdt: string }[]): Promise<(pos: string, sdt: string) => boolean> {
  const thay = thayPos(u);
  if (duocQuyet(u)) return thay;
  if (!u.userId) return () => false;
  const ai = await nguoiTrongPhamVi(db, u as SessionUser), so = [...new Map(ds.filter((d) => thay(d.pos)).flatMap((d) => [...new Set([d.sdt, ...phoneVariants(d.sdt)])].map((s) => [`${d.pos}|${s}`, [d.pos, s, d.sdt]] as const))).values()];
  if (!ai.length || !so.length) return () => false;
  const trong = (c: string) => `${c} IN (SELECT value FROM json_each(?2))`;
  const r = await db.prepare(`SELECT json_extract(s.value,'$[0]') AS pos, json_extract(s.value,'$[2]') AS sdt FROM json_each(?1) s WHERE
    EXISTS (SELECT 1 FROM pos_customers INDEXED BY idx_pos_customers_phone WHERE pos_id=json_extract(s.value,'$[0]') AND phone=json_extract(s.value,'$[1]') AND ${trong('+assigned_user_id')})
    OR EXISTS (SELECT 1 FROM raw_pos_orders INDEXED BY idx_raw_orders_phone WHERE pos_id=json_extract(s.value,'$[0]') AND phone=json_extract(s.value,'$[1]') AND (${['+seller_id', '+care_id', '+creator_id', '+first_confirmed_by'].map(trong).join(' OR ')}))`)
    .bind(JSON.stringify(so), JSON.stringify(ai)).all<{ pos: string; sdt: string }>();
  const co = new Set(r.results.map((x) => `${x.pos}|${x.sdt}`));
  return (pos, sdt) => co.has(`${pos}|${sdt}`);
}
/** Được mở voucher này: người tạo, người được xem khách đó, chủ hệ thống, giám đốc. */
export async function xemDuocDt(db: D1Database, u: NguoiXem, k: KetQuaTo): Promise<boolean> {
  const d = k.dt;
  if (!d || !thayPos(u)(d.pos)) return false;
  return duocQuyet(u) || (!!d.boiId && d.boiId === u.userId) || (await locKhach(db, u, [d]))(d.pos, d.sdt) || (!!u.userId && canAccessCustomer(db, u as SessionUser, d.pos, d.sdt));
}

const CAU: Record<CanhBao, (tu: string, han: string) => string> = {
  sai_khach: () => 'Thông tin khách hàng không đúng', qua_han: (_t, han) => `Voucher quá hạn từ ngày ${ngayDu(addDays(han, 1))}`, chua_toi: () => 'Chưa tới ngày áp dụng',
};
/** `thay` = người xem được xem khách được cấp mã. */
export function xetDt(nap: Nap, u: NguoiXem, k: KetQuaTo, x: { mua: readonly KhachMua[]; giaTri: number | null; thay: boolean }): Loi & { kem: KemDienTu } {
  const d = k.dt!, bo = nap.bo.get(k.to.bo)!, l = nap.dt.loai.get(k.to.bo), tu = l?.tu ?? '', muc = l?.muc ?? [], khachDung = x.mua.length ? x.mua.some((m) => m.sdt === d.sdt) : null;
  const canhBao: CanhBao[] = [...(khachDung === false ? ['sai_khach' as const] : []), ...(nap.homNay > bo.han ? ['qua_han' as const] : []), ...(nap.homNay < tu ? ['chua_toi' as const] : [])];
  const cau = x.giaTri !== null && muc.length ? cauGiam(muc, x.giaTri) : null, capCho = x.thay ? { ten: d.ten || 'Khách chưa có tên', sdt: shownPhone(d.sdt, u.role) } : null;
  const kem: KemDienTu = { khachDung, canhBao: [], dungDuoc: false, loai: bo.ten, qua: l?.qua ?? '', tu, han: bo.han, muc, giam: x.giaTri !== null ? timMuc(muc, x.giaTri)?.giam ?? null : null, cauGiam: cau, capCho };
  const ra = (mau: Loi['mau'], tieuDe: string, dong: (string | null | false | undefined)[], them: Partial<KemDienTu> = {}) => ({ mau, tieuDe, dong: dong.filter((s): s is string => !!s), kem: { ...kem, ...them } });
  const cap = capCho && `Cấp cho ${capCho.ten} · ${capCho.sdt}`;
  if (k.tt === 'bo') return ra('xau', 'Voucher đã huỷ', [k.to.boLuc && `Huỷ ngày ${ngayGon(k.to.boLuc)}`, cap]);
  if (k.tt === 'doi') {
    // Dùng ở khách khác thì số đơn đó là của khách khác: chỉ người bấm dùng, chủ hệ thống, giám đốc thấy.
    const o = k.donDoi, xem = duocQuyet(u) ? !o || thayPos(u)(o.pos) : (!!k.dinh?.boiId && k.dinh.boiId === u.userId) || (x.thay && !dungSaiKhach(k)), ngay = ngayGon(o?.tao ?? k.dinh?.luc ?? '');
    return ra('xau', o ? (xem ? `Đã dùng ở đơn ${o.so}, ngày ${ngay}` : `Đã dùng ở đơn khác, ngày ${ngay}`) : `Đã dùng ngày ${ngay}, đang chờ đơn`, [cap, xem && dungSaiKhach(k) && 'Dùng cho khách khác người được cấp']);
  }
  if (k.viec.some((v) => v.loai === 'khong_ro' || v.loai === 'kem_hai')) return ra('luu_y', 'Mã này đang có một việc chưa rõ', [duocQuyet(u) ? 'Trả lời ở phần Cần xem trước.' : 'Hỏi chủ hệ thống hoặc giám đốc.', cap]);
  const chung = [`${bo.ten}${l?.qua ? ` · ${l.qua}` : ''}`, `Áp dụng ${tu ? `${ngayDu(tu)} đến hết ` : 'đến hết '}${ngayDu(bo.han)}`, cau, cap];
  if (canhBao.length) { const [dau, ...con] = canhBao.map((c) => CAU[c](tu, bo.han)); return ra('xau', dau, [...con, ...chung], { canhBao, dungDuoc: true }); }
  return khachDung === null ? ra('luu_y', 'Mã thật, chưa dùng', ['Chọn khách đang mua để kiểm.', ...chung], { dungDuoc: true }) : ra('tot', 'Đúng khách, chưa dùng', chung, { dungDuoc: true });
}
/** Chữ ngắn của các cảnh báo, vào lịch sử. */
export const chuCanhBao = (ds: readonly CanhBao[]) => ds.map((c) => ({ sai_khach: 'Sai khách', qua_han: 'Quá hạn', chua_toi: 'Chưa tới ngày' })[c]).join(', ');
/** Giá trị đơn gửi lên: số đồng nguyên, hoặc không có. */
export const docGiaTri = (x: unknown): number | null => { const n = typeof x === 'string' && x.trim() ? Number(x) : x; return typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1e10 ? Math.round(n) : null; };
