// Số của trang Voucher (plan docs/plans/2026-12-24-voucher-giay). Một lần đọc cho cả 300 tờ: bốn bảng nhỏ + đúng những đơn có liên quan (tra theo
// khoá chính), rồi tính bằng hàm thuần ở trang-thai.ts. Không cất kết quả, nên đơn huỷ hay sửa ghi chú là lần mở sau đổi theo.
import type { SessionUser } from '@/lib/auth/auth';
import { allowedPos, isOwner } from '@/lib/auth/access';
import { NET } from '@/lib/reports/stats';
import { posShortName } from '@/lib/shared/pos-short';
import { addDays, daysBetween, todayVn } from '@/lib/shared/report-time';
import { phoneVariants } from '@/lib/shared/search-query';
import { shownPhone } from '@/lib/shared/tim-ban-ghi';
import { docBo, docDinh, docNgauNhien, docTo, khoTu, voucherBat, type DongDon, type DongQuyet } from '@/lib/voucher/bang';
import { docDt, type KhoDt } from '@/lib/voucher/dien-tu';
import { laDonCho, NGAY_CHO_DON, tinhToDinh } from '@/lib/voucher/dinh';
import { coTuKhoa, ghiKieu, maGan, quanhMa, type KhoMa } from '@/lib/voucher/nhan-ma';
import { conSong, daGui, dauHoi, DON_CHET, ms, ngayVn, soSdt, tongTo, type Bo, type Dinh, type Don, type DonCoMa, type KetQuaTo, type LoaiViec, type TinhTrang, type To, type Tong, type Viec } from '@/lib/voucher/trang-thai';

/** Người xem: đủ để biết được thấy gì. `userId` để đếm lượt thử mã sai. */
export type NguoiXem = Pick<SessionUser, 'role' | 'views' | 'posIds' | 'team' | 'teamScope'> & { displayName?: string; userId?: string };

/** Khách nhận gói đã chừng này ngày mà chưa mua lại thì vào "Nên gọi". */
export const NGAY_NEN_GOI = 14;
/** Từ ngày a tới ngày b là mấy ngày (hôm nay tới hôm nay = 0). */
export const cachNgay = (a: string, b: string) => daysBetween(a, b) - 1;
/** Mã và số đơn không bao giờ có dấu "|". */
const khoaQuyet = (ma: string, don: string, loai: string) => `${ma}|${don}|${loai}`;

/** Mọi thứ đã đọc và đã tính, chưa xét ai đang xem. */
export type Nap = {
  homNay: string; kho: KhoMa; bo: Map<number, Bo>; ket: KetQuaTo[]; theoMa: Map<string, KetQuaTo>;
  don: Map<string, Don>; quyet: Map<string, string>; dauDu: (to: Pick<To, 'ma' | 'bo'>) => string;
  /** Chữ ghi giống mã mà không có trong danh sách. */
  sai: { chu: string; don: Don; ghiChu: string }[];
  /** Ghi chú của đơn đang có mã, khoá "<mã>|<đơn>"; `chu` = mã như nhân viên đã ghi. */
  ghi: Map<string, { chu: string; ghiChu: string }>;
  /** Mọi đơn có ghi một mã bất kỳ. */
  donCoMa: Set<string>;
  /** Mọi tờ đã đính, kể cả tờ mà đơn gắn đã huỷ; tờ đang tính theo chỗ đính thì `KetQuaTo.dinh` có. */
  dinh: Map<string, Dinh>; ngauNhien: (bo: number) => boolean;
  /** Voucher điện tử: các loại và mã đã cấp. */
  dt: KhoDt;
  /** Các nút đã bấm, mới nhất trước. */
  nhatKy: DongQuyet[];
};

type DongDonHang = { id: string; pos_id: string; source_order_id: string; status_code: number | null; created_at: string; phone: string | null; customer_name: string | null; delivered_at: string | null; seller: string | null; net: number | null };
/** Đơn theo khoá chính "<POS>:<số đơn>". */
export async function docDon(db: D1Database, ids: Iterable<string>): Promise<Map<string, Don>> {
  const ds = [...new Set(ids)];
  if (!ds.length) return new Map();
  // Đơn thiếu ngày tạo thì lấy lần sửa cuối, rồi tới lúc web kéo về: một đơn thiếu ngày không được làm hỏng cả trang.
  const r = await db.prepare(`SELECT o.id,o.pos_id,o.source_order_id,o.status_code,COALESCE(NULLIF(o.created_at,''),NULLIF(o.updated_at,''),o.fetched_at) AS created_at,o.phone,o.customer_name,o.delivered_at,u.name AS seller,${NET} AS net
    FROM json_each(?) j CROSS JOIN raw_pos_orders o ON o.id=j.value LEFT JOIN pos_users u ON u.id=o.pos_id||':'||o.seller_id`).bind(JSON.stringify(ds)).all<DongDonHang>();
  return new Map(r.results.map((o) => [o.id, {
    id: o.id, pos: o.pos_id, so: o.source_order_id, status: Number(o.status_code ?? 0), tao: o.created_at, sdt: o.phone ?? '', ten: (o.customer_name ?? '').trim(),
    net: Number(o.net ?? 0), nguoi: (o.seller ?? '').trim(), giaoLuc: o.delivered_at,
  }]));
}

/** null = chưa nạp mã hoặc đang tắt. */
export async function napVoucher(db: D1Database, now = Date.now()): Promise<Nap | null> {
  if (!(await voucherBat(db))) return null;
  const [dsBo, dsTo, dinh, ngauNhien, dt, co, q] = await Promise.all([docBo(db), docTo(db), docDinh(db), docNgauNhien(db), docDt(db),
    db.prepare('SELECT ma,don,ghi_chu FROM voucher_don').all<DongDon>(), db.prepare('SELECT ma,don,loai,chon,giu,boi,luc FROM voucher_quyet ORDER BY luc DESC').all<DongQuyet>()]);
  if (!dsTo.length && !dt.loai.size) return null;
  const bo = new Map(dsBo.map((b) => [b.id, b])), kho = khoTu(dsBo, dsTo.map((t) => t.ma));
  const quyet = new Map(q.results.map((x) => [khoaQuyet(x.ma, x.don, x.loai), x.chon])), giu = new Map(q.results.flatMap((x) => (x.loai === 'hai_don' ? [[khoaQuyet(x.ma, x.don, ''), x.giu] as const] : [])));
  const don = await docDon(db, [...co.results.map((x) => x.don), ...dsTo.flatMap((t) => (t.donPhat ? [t.donPhat] : [])), ...[...dinh.values()].flatMap((d) => (d.don ? [d.don] : []))]);

  // Dòng quà của đơn (món 0đ hoặc món đánh dấu quà), chỉ đọc khi có bộ khai từ khoá quà.
  const mon = new Map<string, string[]>();
  if (dsBo.some((b) => b.tuKhoa.length) && co.results.length) {
    const r = await db.prepare('SELECT i.order_id,i.name FROM json_each(?) j CROSS JOIN raw_pos_order_items i ON i.order_id=j.value WHERE i.is_bonus=1 OR COALESCE(i.line_total,0)=0')
      .bind(JSON.stringify([...new Set(co.results.map((x) => x.don))])).all<{ order_id: string; name: string | null }>();
    for (const x of r.results) mon.set(x.order_id, [...(mon.get(x.order_id) ?? []), x.name ?? '']);
  }

  const boCua = new Map(dsTo.map((t) => [t.ma, t.bo])), cac = new Map<string, DonCoMa[]>(), sai: Nap['sai'] = [], ghi: Nap['ghi'] = new Map(), donCoMa = new Set<string>();
  for (const x of co.results) {
    const d = don.get(x.don);
    if (!d) continue; // đơn không còn trong web (POS đã gỡ): không kết luận gì
    donCoMa.add(d.id);
    // Chữ ghi sai mà anh đã chỉ đúng tờ thì tính như ghi đúng mã đó; "không phải voucher" thì bỏ qua.
    const chon = kho.ma.has(x.ma) ? null : quyet.get(khoaQuyet(x.ma, x.don, 'doc_sai'));
    const ma = kho.ma.has(x.ma) ? x.ma : chon?.startsWith('la:') && kho.ma.has(chon.slice(3)) ? chon.slice(3) : null;
    if (!ma) { if (chon !== 'bo' && conSong(d)) sai.push({ chu: x.ma, don: d, ghiChu: x.ghi_chu }); continue; }
    const b = bo.get(boCua.get(ma) ?? -1), tuKhoa = b?.tuKhoa ?? [];
    const coQua = !!tuKhoa.length && (coTuKhoa(x.ghi_chu, tuKhoa) || (mon.get(d.id) ?? []).some((ten) => coTuKhoa(ten, tuKhoa)));
    const ds = cac.get(ma) ?? [];
    if (!ds.some((c) => c.don.id === d.id)) { ds.push({ don: d, kieu: ghiKieu(x.ghi_chu, x.ma, kho), coQua }); ghi.set(`${ma}|${d.id}`, { chu: x.ma, ghiChu: x.ghi_chu }); }
    cac.set(ma, ds);
  }

  const homNay = todayVn(now), traQuyet = (ma: string, id: string, loai: LoaiViec) => quyet.get(khoaQuyet(ma, id, loai)), traGiu = (ma: string, id: string) => giu.get(khoaQuyet(ma, id, ''));
  const ket = dsTo.flatMap((t) => { const b = bo.get(t.bo); const d = dinh.get(t.ma) ?? null; return b ? [tinhToDinh(t, b, cac.get(t.ma) ?? [], t.donPhat ? don.get(t.donPhat) ?? null : null, traQuyet, traGiu, homNay, { ngauNhien: dt.loai.has(t.bo) || ngauNhien(t.bo), dt: dt.phat.get(t.ma), dinh: d, donDinh: d?.don ? don.get(d.don) ?? null : null, now })] : []; });
  return { homNay, kho, bo, ket, theoMa: new Map(ket.map((k) => [k.to.ma, k])), don, quyet, sai, ghi, donCoMa, dinh, ngauNhien, dt, nhatKy: q.results, dauDu: (t) => `${bo.get(t.bo)?.dau ?? ''}${t.ma}` };
}

// ----- Phần theo người xem -----

export type DonXem = { so: string; pos: string; ngay: string; khach: string; sdt: string; nguoi: string; link: string | null } | { an: true };
export type ToXem = { khoa: string; bo: number; stt: number; ma: string; tt: TinhTrang; phat: DonXem | null; tu: 'trang' | 'ghi_chu' | null; doi: DonXem | null; lyDo: string | null; huyDuoc: boolean; /** Nút "gói này không có quà, mở lại mã" của tờ đã đổi, chỉ cho người được quyết. */ moLai: GuiQuyet | null; /** Đang đính cho khách. */ dinh: DinhXem | null };
/** Chỗ đính của một tờ, theo người xem: không được xem thì khách, số, đơn, người đính là null. */
export type DinhXem = { khach: string | null; sdt: string | null; choDon: boolean; don: { so: string; pos: string; link: string | null } | null; ngay: string; gio: string; ai: string | null };
/** Một dòng ở danh sách "Đã đính". */
export type DongDinhXem = DinhXem & { to: string; ma: string; qua: string; goDuoc: boolean; goNhac: string | null };
/** Nội dung một nút: gửi nguyên lên POST /api/voucher/quyet. `hoi` = dấu của câu hỏi đang hiện (dauHoi). */
export type GuiQuyet = { don: string; loai: LoaiViec; chon: string; to?: string; chu?: string; hoi?: string };
export type ViecXem = { khoa: string; muc: 'do' | 'cam'; tieuDe: string; dong: string[]; nut: { nhan: string; phu?: boolean; gui: GuiQuyet }[]; mo: { nhan: string; link: string }[]; nhac: string | null };
/** Một nút đã bấm, để bấm nhầm thì hoàn tác được. Gửi lại `gui` với chon = null. */
export type DaQuyet = { khoa: string; nhan: string; dong: string; gui: Omit<GuiQuyet, 'chon'> };
export type NenGoi = { khoa: string; khach: string; sdt: string; qua: string; to: string[]; phat: DonXem; nhanNgay: string; conNgay: number; nguoi: string; daGoi: boolean; /** Đơn khách mua sau khi nhận tờ mà chưa ghi mã; `so` null = đơn ở cửa hàng người xem không được thấy. */ donMoi: { so: string | null; ngay: string; link: string | null } | null };
export type TrangVoucher = {
  bat: true; homNay: string; quyen: { quyet: boolean; sua: boolean; tien: boolean };
  /** Hạn chung của mọi bộ; null khi các bộ khác hạn. */
  han: string | null; conNgay: number | null;
  tong: Tong & { doanhThu: number | null; soDonDoi: number };
  bo: { id: number; ten: string; /** Phần đầu của mã ("XX-YY-"), để nút Quét biết QR nào là voucher. */ dau: string; han: string; tong: Tong; tuKhoa?: string[] }[];
  /** Mọi bộ đều phát ngẫu nhiên: trang ẩn chỗ phát và "Nên gọi". */
  ngauNhien: boolean; dinh: DongDinhXem[];
  can: ViecXem[]; daQuyet: DaQuyet[]; goi: NenGoi[]; to: ToXem[]; vua: string[];
};

/** Được bấm các nút ở "Cần xem", thấy đủ mã. */
export const duocQuyet = (u: NguoiXem) => u.role === 'owner' || u.role === 'director';
/** Tài khoản giới hạn theo bộ phận hoặc team: trang của họ lọc theo người, nên ở đây không cho thấy khách và tiền. */
export const hepTheoNguoi = (u: NguoiXem) => u.team !== 'all' || !!u.teamScope || u.role === 'mentor';
/** Cửa hàng này có thuộc phạm vi người xem không. */
export const thayPos = (u: NguoiXem): ((pos: string) => boolean) => { const co = new Set(allowedPos(u)); return (pos) => co.has(pos); };
export const thayDon = (u: NguoiXem): ((d: Don) => boolean) => { const thay = thayPos(u); return hepTheoNguoi(u) ? () => false : (d) => thay(d.pos); };
/** Cửa hàng của mã đơn "<POS>:<số đơn>". */
export const posCua = (don: string) => don.slice(0, Math.max(0, don.indexOf(':')));
export const khoaTo = (t: Pick<To, 'bo' | 'stt'>) => `${t.bo}-${t.stt}`;
export const toTheoKhoa = (nap: Nap, khoa: string) => nap.ket.find((k) => khoaTo(k.to) === khoa) ?? null;
export const ngayGon = (iso: string) => { const n = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : ngayVn(iso); return `${n.slice(8, 10)}/${n.slice(5, 7)}`; };
export const ngayDu = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
export const linkDon = (shop: ReadonlyMap<string, string>, pos: string, so: string) => { const s = shop.get(pos); return s ? `https://pos.pancake.vn/shop/${encodeURIComponent(s)}/orders?order_id=${encodeURIComponent(so)}` : null; };

export async function docShop(db: D1Database): Promise<Map<string, string>> {
  return new Map((await db.prepare("SELECT id,shop_id FROM pos_shops WHERE shop_id IS NOT NULL AND shop_id<>''").all<{ id: string; shop_id: string }>()).results.map((s) => [s.id, String(s.shop_id)]));
}
/** Mã hiện cho người xem: chủ hệ thống, giám đốc thấy đủ; vai khác thấy 3 ký tự cuối, để không ai lấy mã trên màn hình đi đổi quà. */
export const maXem = (nap: Nap, u: NguoiXem, t: Pick<To, 'ma' | 'bo'>) => (duocQuyet(u) ? nap.dauDu(t) : `${nap.bo.get(t.bo)?.dau ?? ''}•••${t.ma.slice(-3)}`);

const tenDon = (d: Don) => (laDonCho(d.id) ? `đính ngày ${ngayGon(d.tao)}, đang chờ đơn` : `đơn ${d.so} ngày ${ngayGon(d.tao)}`);
const phanKhach = (u: NguoiXem, d: Don) => [d.ten || 'Khách chưa có tên', shownPhone(d.sdt, u.role)].filter(Boolean).join(' · ');
const them = (...s: (string | null | undefined | false)[]) => s.filter(Boolean).join(' · ');

/** Chữ và nút của một việc "Cần xem". Nút chỉ có khi được quyết. */
function viecXem(nap: Nap, u: NguoiXem, k: KetQuaTo, v: Viec, shop: ReadonlyMap<string, string>): ViecXem {
  const { don, donKhac } = v, qua = nap.bo.get(k.to.bo)?.ten ?? '', ma = maXem(nap, u, k.to), to = khoaTo(k.to);
  const nut = (nhan: string, d: Don, loai: LoaiViec, chon: string, phu = false) => ({ nhan, phu, gui: { to, don: d.id, loai, chon, hoi: dauHoi(v) } });
  const dau = `${ma} · ${qua}`, nguoi = (d: Don) => d.nguoi || 'chưa rõ người lên đơn', guiChua = (d: Don) => (daGui(d) ? 'đã gửi' : 'chưa gửi');
  /** Hai cửa hàng trùng số đơn thì phải nói thêm tên cửa hàng. */
  const soDon = (d: Don) => (donKhac && donKhac.id !== don.id && donKhac.so === don.so ? `${d.so} ${posShortName(d.pos)}` : d.so);
  /** Nguyên văn đoạn ghi chú quanh mã, chỉ cho người được thấy đủ mã. */
  const vanGhi = (d: Don) => { const g = duocQuyet(u) ? nap.ghi.get(`${k.to.ma}|${d.id}`) : undefined; return g ? `Ghi chú: "${quanhMa(g.ghiChu, g.chu, nap.kho)}"` : ''; };
  const NOI: Record<Exclude<LoaiViec, 'doc_sai'>, () => Pick<ViecXem, 'muc' | 'tieuDe' | 'dong' | 'nut' | 'nhac'>> = {
    hai_don: () => {
      // Tờ phát cho ai thì nút chính là giữ đơn của người đó; không rõ thì giữ đơn trước.
      // Một gói đã đi rồi thì nút chính là giữ gói đó: quà đã ra khỏi kho, còn kịp chặn gói kia.
      const chu = k.donPhat, cung = (d: Don | null) => !!d && !!chu && !!soSdt(chu.sdt) && soSdt(d.sdt) === soSdt(chu.sdt), motDi = !!donKhac && daGui(don) !== daGui(donKhac);
      const giuSau = motDi ? daGui(don) : cung(don) && !cung(donKhac), giu = giuSau ? don : donKhac, sua = giuSau ? donKhac : don;
      return { muc: 'do', tieuDe: 'Một mã ghi ở 2 đơn', dong: [dau, ...(chu && thayDon(u)(chu) && !(cung(don) && cung(donKhac)) ? [`Phát cho: ${them(phanKhach(u, chu), tenDon(chu))}`] : []),
        ...(donKhac ? [`Trước: ${them(`đơn ${soDon(donKhac)} ngày ${ngayGon(donKhac.tao)}`, guiChua(donKhac), phanKhach(u, donKhac), nguoi(donKhac))}`] : []), `Sau: ${them(`đơn ${soDon(don)} ngày ${ngayGon(don.tao)}`, guiChua(don), phanKhach(u, don), nguoi(don))}`],
        nut: [nut('Giữ đơn trước', don, 'hai_don', 'khong', giuSau), ...(donKhac ? [nut('Giữ đơn sau', donKhac, 'hai_don', 'khong', !giuSau)] : [])],
        nhac: !giu || !sua ? null : daGui(sua) ? `Đơn ${soDon(giu)} và đơn ${soDon(sua)} cùng ghi một mã voucher, kiểm lại giúp em xem gói nào có quà.` : `Đơn ${soDon(sua)}: mã voucher này đã đổi ở đơn ${soDon(giu)}, kiểm lại giúp em trước khi gửi quà.` };
    },
    kem_hai: () => ({ muc: 'cam', tieuDe: 'Chưa rõ đơn này có đổi quà không', dong: [dau, ...(donKhac ? [`Phát cho: ${them(phanKhach(u, donKhac), tenDon(donKhac))}`] : []), them(`Đơn ${don.so} ngày ${ngayGon(don.tao)} cũng có mã này`, guiChua(don), phanKhach(u, don)), vanGhi(don) || `Ghi chú viết ${v.chuaDoi ? '"không" hoặc "chưa" cạnh chữ đổi' : '"kèm"'}.`],
      nut: [nut('Không phải đổi quà', don, 'khong_ro', 'phat', v.chuaDoi), nut('Là đổi quà', don, 'khong_ro', 'doi', true)], nhac: `Đơn ${don.so}: ghi chú có mã voucher đã phát cho đơn khác, kiểm lại giúp em xem ghi nhầm hay khách đổi quà.` }),
    khong_ro: () => {
      const d = donKhac ?? don;
      if (!donKhac && k.phatTu === 'trang') return { muc: 'cam', tieuDe: 'Đã phát cho đơn này mà ghi chú lại viết "đổi"', dong: [dau, them(tenDon(d), phanKhach(u, d), nguoi(d)), 'Có khi bấm phát nhầm vào đơn khách đang đổi quà.'],
        nut: [nut('Là lúc phát', d, 'khong_ro', 'phat'), nut('Là đổi quà', d, 'khong_ro', 'doi', true)], nhac: null };
      // Chữ "không", "chưa" có khi nói việc khác: hai nút ngang nhau, đọc ghi chú rồi chọn.
      return { muc: 'cam', tieuDe: donKhac ? 'Chưa rõ đơn trước là phát hay đổi quà' : v.chuaDoi ? 'Ghi chú viết "không" hoặc "chưa" cạnh chữ đổi' : 'Ghi chú có cả chữ kèm và chữ đổi',
        dong: [dau, donKhac ? `Đơn ${d.so} ngày ${ngayGon(d.tao)} chỉ ghi mã, không ghi "kèm" hay "đổi". Đơn ${don.so} ngày ${ngayGon(don.tao)} ghi lại mã này.` : them(tenDon(d), phanKhach(u, d), nguoi(d)), vanGhi(d)].filter(Boolean),
        nut: [nut(donKhac ? 'Đơn trước là lúc phát' : v.chuaDoi ? 'Không phải đổi quà' : 'Là lúc phát', d, 'khong_ro', 'phat', v.chuaDoi), nut(donKhac ? 'Đơn trước đã đổi quà' : 'Là đổi quà', d, 'khong_ro', 'doi', true)], nhac: null };
    },
    khach_khac: () => ({ muc: 'cam', tieuDe: 'Mã phát cho khách khác', dong: [dau, ...(donKhac ? [`Phát cho: ${them(phanKhach(u, donKhac), tenDon(donKhac))}`] : []), `Đang đổi: ${them(phanKhach(u, don), tenDon(don), nguoi(don))}`],
      nut: [nut('Cho đổi', don, 'khach_khac', 'cho'), nut('Không cho', don, 'khach_khac', 'khong', true)], nhac: null }),
    qua_han: () => ({ muc: 'cam', tieuDe: 'Đổi quà sau ngày hết hạn', dong: [dau, `Hạn đến hết ${ngayDu(nap.bo.get(k.to.bo)?.han ?? '')}, ${tenDon(don)}`, them(phanKhach(u, don), nguoi(don))],
      nut: [nut('Cho đổi', don, 'qua_han', 'cho'), nut('Không cho', don, 'qua_han', 'khong', true)], nhac: null }),
    chua_phat: () => ({ muc: 'cam', tieuDe: 'Tờ chưa ghi là đã phát mà đã đổi quà', dong: [dau, them(tenDon(don), phanKhach(u, don), nguoi(don))],
      nut: [nut('Đúng, khách có tờ này', don, 'chua_phat', 'dung'), nut('Đây là lúc phát', don, 'khong_ro', 'phat', true)], nhac: null }),
    chua_qua: () => ({ muc: 'cam', tieuDe: 'Có mã mà chưa thấy ghi quà trong đơn', dong: [dau, them(tenDon(don), nguoi(don)), 'Đơn chưa gửi đi, còn kịp thêm quà.'],
      nut: [nut('Đã xem', don, 'chua_qua', 'xem', true)], nhac: `Đơn ${don.so}: khách đổi voucher, nhớ thêm quà ${qua} trước khi gửi hàng.` }),
    doi_huy: () => ({ muc: 'cam', tieuDe: 'Đơn đổi quà đã huỷ hoặc hoàn', dong: [dau, them(tenDon(don), phanKhach(u, don)), 'Mã đã tự mở lại cho khách.'], nut: [nut('Đã xem', don, 'doi_huy', 'xem', true)], nhac: null }),
    go_qua: () => (daGui(don)
      ? { muc: 'cam', tieuDe: 'Gói đã gửi, trong gói có quà không?', dong: [dau, them(tenDon(don), phanKhach(u, don), nguoi(don)), 'Mã không được đổi ở đơn này mà đơn đã gửi đi. Hỏi kho rồi trả lời.'],
        nut: [nut('Không có quà', don, 'go_qua', 'xem', true), nut('Có quà', don, 'go_qua', 'co', true)], nhac: `Đơn ${don.so}: trong gói có bỏ quà ${qua} không, kiểm lại giúp em.` }
      : { muc: 'do', tieuDe: 'Nhớ gỡ quà khỏi đơn này', dong: [dau, them(tenDon(don), nguoi(don)), 'Mã không được đổi ở đơn này. Bỏ quà ra và xoá mã khỏi ghi chú đơn, khoảng 5 phút sau việc này tự hết.'],
        nut: [], nhac: `Đơn ${don.so}: mã voucher không dùng được ở đơn này, bỏ quà ${qua} ra và xoá mã khỏi ghi chú giúp em.` }),
    tinh_lai: () => ({ muc: 'cam', tieuDe: 'Đơn này có quà không?', dong: [dau, them(tenDon(don), guiChua(don), phanKhach(u, don), nguoi(don)), `Đơn được giữ lần trước không còn, nên web tính lại đơn này là đơn đổi quà.${daGui(don) ? '' : ' Không tặng nữa thì xoá mã khỏi ghi chú đơn.'}`],
      nut: [nut('Có quà, tính đơn này', don, 'tinh_lai', 'co'), ...(daGui(don) ? [nut('Không có quà', don, 'go_qua', 'xem', true)] : [])], nhac: `Đơn ${don.so}: khách đổi voucher ở đơn này, nhớ có quà ${qua}. Không tặng nữa thì xoá mã khỏi ghi chú giúp em.` }),
    da_bo: () => ({ muc: 'do', tieuDe: 'Tờ đã bỏ mà vẫn có người dùng', dong: [dau, them(tenDon(don), phanKhach(u, don), nguoi(don)), k.to.boLyDo ? `Lý do bỏ: ${k.to.boLyDo}` : ''].filter(Boolean),
      nut: [nut('Đã xem', don, 'da_bo', 'xem', true)], nhac: `Đơn ${don.so}: tờ voucher này đã bỏ, không tặng quà theo mã này nữa.` }),
    dinh_khac: () => ({ muc: 'do', tieuDe: 'Mã đã đính cho khách khác', dong: [dau, ...(donKhac ? [`Đã đính: ${them(phanKhach(u, donKhac), tenDon(donKhac), k.dinh?.boi)}`] : []), `Ghi chú có mã: ${them(phanKhach(u, don), tenDon(don), guiChua(don), nguoi(don))}`, vanGhi(don)].filter(Boolean),
      nut: [nut('Giữ khách đã đính', don, 'dinh_khac', 'khong'), nut(`Tính cho đơn ${don.so}`, don, 'dinh_khac', 'cho', true)], nhac: `Đơn ${don.so}: mã voucher này đã đính cho khách khác, kiểm lại giúp em trước khi gửi quà.` }),
    cho_don: () => ({ muc: 'cam', tieuDe: 'Đã đính mã mà chưa thấy đơn', dong: [dau, them(phanKhach(u, don), k.dinh?.boi), `Đính ngày ${ngayGon(don.tao)}, quá ${NGAY_CHO_DON} ngày chưa có đơn của số này.`],
      nut: [nut('Gỡ đính', don, 'cho_don', 'go'), nut('Đã xem', don, 'cho_don', 'xem', true)], nhac: null }),
    sai_khach: () => ({ muc: 'do', tieuDe: 'Voucher dùng sai khách', dong: [dau, `Cấp cho: ${them(k.dt?.ten || 'Khách chưa có tên', shownPhone(k.dt?.sdt ?? '', u.role), k.dt?.boi)}`, `Dùng ở: ${them(phanKhach(u, don), tenDon(don), guiChua(don), nguoi(don))}`],
      nut: [nut('Đã xem', don, 'sai_khach', 'xem', true)], nhac: `Đơn ${don.so}: mã voucher này cấp cho khách khác, kiểm lại giúp em.` }),
  };
  const n = NOI[v.loai as Exclude<LoaiViec, 'doc_sai'>](), quyet = duocQuyet(u);
  const mo = [donKhac, don].flatMap((d) => { const link = d && !laDonCho(d.id) && linkDon(shop, d.pos, d.so); return d && link ? [{ nhan: `Mở đơn ${d.so}`, link }] : []; });
  return { khoa: `${to}|${don.id}|${v.loai}`, ...n, dong: n.dong.map((d) => d.charAt(0).toUpperCase() + d.slice(1)), nut: quyet ? n.nut : [], mo };
}

function saiXem(nap: Nap, u: NguoiXem, s: Nap['sai'][number], thu: number, shop: ReadonlyMap<string, string>): ViecXem {
  // Vai chỉ thấy 3 ký tự cuối của mã thì chữ ghi sai cũng che như vậy: ghép chữ sai với mã gần giống là ra mã đủ.
  const quyet = duocQuyet(u), chu = quyet ? s.chu : `•••${s.chu.slice(-3)}`;
  const gan = maGan(s.chu, nap.kho).slice(0, 2).flatMap((m) => { const k = nap.theoMa.get(m); return k ? [k] : []; });
  const link = linkDon(shop, s.don.pos, s.don.so), gui = (chon: string): GuiQuyet => ({ chu: s.chu, don: s.don.id, loai: 'doc_sai', chon });
  return {
    khoa: `sai|${thu}|${s.don.id}`, muc: 'cam', tieuDe: 'Mã ghi sai, không có trong danh sách',
    dong: [`Ghi "${chu}" ở ${them(tenDon(s.don), s.don.nguoi)}`, !quyet ? 'Mở đơn, đọc lại mã trên tờ rồi sửa ghi chú.' : gan.length ? `Gần giống: ${gan.map((k) => `${nap.dauDu(k.to)} (${nap.bo.get(k.to.bo)?.ten ?? ''})`).join(', ')}` : 'Không gần giống mã nào.'],
    nut: quyet ? [...gan.map((k) => ({ nhan: `Là ${nap.dauDu(k.to)}`, gui: gui(`la:${k.to.ma}`) })), { nhan: 'Không phải voucher', phu: gan.length > 0, gui: gui('bo') }] : [],
    mo: link ? [{ nhan: `Mở đơn ${s.don.so}`, link }] : [],
    nhac: `Đơn ${s.don.so}: mã voucher ghi "${chu}" bị sai, đọc lại trên tờ rồi sửa ghi chú giúp em.`,
  };
}

export const CAU: Record<string, string> = {
  'hai_don=khong': 'Không tính đơn này', 'khong_ro=phat': 'Đơn này không phải đổi quà', 'khong_ro=doi': 'Đơn này là đổi quà', 'khach_khac=cho': 'Cho khách khác đổi', 'khach_khac=khong': 'Không cho khách khác đổi',
  'qua_han=cho': 'Cho đổi sau hạn', 'qua_han=khong': 'Không cho đổi sau hạn', 'chua_phat=dung': 'Đúng, khách có tờ này', 'chua_qua=xem': 'Đã xem: đơn chưa thấy ghi quà', 'doi_huy=xem': 'Đã xem: đơn đổi quà huỷ',
  'go_qua=xem': 'Gói đã gửi không có quà', 'go_qua=co': 'Gói đã gửi có quà', 'tinh_lai=co': 'Có quà, tính đơn này', 'da_bo=xem': 'Đã xem: tờ đã bỏ', 'doc_sai=bo': 'Không phải voucher',
  'dinh_khac=khong': 'Giữ khách đã đính', 'dinh_khac=cho': 'Tính cho đơn có ghi mã', 'cho_don=xem': 'Đã xem: chờ đơn quá lâu', 'sai_khach=xem': 'Đã xem: dùng sai khách', 'goi=roi': 'Đã gọi khách', 'doc_sai=la': 'Chữ ghi sai trong ghi chú đơn là tờ này',
};
/** Mọi câu "không tính", "không cho" luôn còn để sửa lại, dù bấm từ lâu; các câu khác chỉ giữ 20 câu gần nhất. */
const SO_DA_QUYET = 20, NHIEU_NHAT = 100;
function daQuyetXem(nap: Nap, u: NguoiXem): DaQuyet[] {
  // Bấm "Giữ đơn trước/sau" thì web tự ghi luôn đơn được giữ là đơn đổi quà: một lần bấm, một dòng, hoàn tác cả hai.
  const thay = thayPos(u), keo = new Set(nap.nhatKy.flatMap((x) => (x.loai === 'hai_don' && x.giu ? [`${x.ma}|${x.giu}|${x.luc}`] : [])));
  return nap.nhatKy.filter((x) => x.loai !== 'goi' && !(x.loai === 'khong_ro' && x.chon === 'doi' && keo.has(`${x.ma}|${x.don}|${x.luc}`)) && thay(posCua(x.don))).filter((x, i) => i < SO_DA_QUYET || x.chon === 'khong').slice(0, NHIEU_NHAT).map((x) => {
    const k = nap.theoMa.get(x.ma), la = x.chon.startsWith('la:') ? nap.theoMa.get(x.chon.slice(3)) : null, so = x.don.slice(x.don.indexOf(':') + 1);
    return { khoa: khoaQuyet(k ? khoaTo(k.to) : x.ma, x.don, x.loai), nhan: la ? `"${x.ma}" là ${nap.dauDu(la.to)}` : CAU[`${x.loai}=${x.chon}`] ?? x.chon,
      dong: them(k ? nap.dauDu(k.to) : `"${x.ma}"`, laDonCho(x.don) ? 'chờ đơn' : `đơn ${so}`, x.boi, `${ngayGon(x.luc)}`), gui: { ...(k ? { to: khoaTo(k.to) } : { chu: x.ma }), don: x.don, loai: x.loai as LoaiViec } };
  });
}

/** Đơn mới nhất của các khách trong danh sách gọi, tạo sau khi khách nhận tờ cuối (`cuoi`): khách đã mua lại mà đơn không ghi mã. */
async function donSauPhat(db: D1Database, nap: Nap, ds: { don: Don; cuoi: string }[]): Promise<Map<string, { so: string; pos: string; tao: string }>> {
  const ra = new Map<string, { so: string; pos: string; tao: string }>(), sdt = new Map(ds.flatMap((x) => { const s = soSdt(x.don.sdt); return s ? [[s, x.cuoi] as const] : []; }));
  if (!sdt.size) return ra;
  const r = await db.prepare(`SELECT o.id,o.pos_id,o.source_order_id,o.phone,o.created_at FROM pos_shops p CROSS JOIN json_each(?) s CROSS JOIN raw_pos_orders o ON o.pos_id=p.id AND o.phone=s.value
    WHERE o.status_code NOT IN (${DON_CHET.join(',')}) ORDER BY o.created_at DESC`).bind(JSON.stringify([...sdt.keys()].flatMap((s) => [...new Set([s, ...phoneVariants(s)])]))).all<{ id: string; pos_id: string; source_order_id: string; phone: string; created_at: string }>();
  const donPhat = new Set(nap.ket.flatMap((k) => (k.donPhat ? [k.donPhat.id] : [])));
  for (const o of r.results) {
    const s = soSdt(o.phone.replace(/^\+/, '')), cuoi = sdt.get(s);
    if (!cuoi || nap.donCoMa.has(o.id) || donPhat.has(o.id) || o.created_at <= cuoi || ra.has(s)) continue;
    ra.set(s, { so: o.source_order_id, pos: o.pos_id, tao: o.created_at });
  }
  return ra;
}

const DA_NHAN = [3, 15, 16];
/** Khách của một tờ đã phát: theo số điện thoại, đơn không có số thì theo đơn. */
export const khachCua = (d: Don) => soSdt(d.sdt) || d.id;
async function nenGoi(db: D1Database, nap: Nap, u: NguoiXem, shop: ReadonlyMap<string, string>, xem: (d: Don) => DonXem): Promise<NenGoi[]> {
  const nhom = new Map<string, { don: Don; to: KetQuaTo[]; nhan: string; cuoi: string }>(), thay = thayDon(u), thayShop = thayPos(u);
  // Gọi là gọi cho khách, không phải cho từng tờ: khách đổi xong một tờ thì dấu "Đã gọi" vẫn còn ở tờ kia.
  const daGoi = new Set(nap.ket.flatMap((k) => (k.donPhat && nap.quyet.get(khoaQuyet(k.to.ma, k.donPhat.id, 'goi')) === 'roi' ? [khachCua(k.donPhat)] : [])));
  for (const k of nap.ket) {
    const d = k.donPhat;
    if (k.dt || k.tt !== 'giu' || !d || !DA_NHAN.includes(d.status) || !thay(d)) continue;
    const nhan = ngayVn(d.giaoLuc ?? d.tao);
    if (cachNgay(nhan, nap.homNay) < NGAY_NEN_GOI) continue;
    const khoa = khachCua(d), co = nhom.get(khoa), luc = d.giaoLuc ?? d.tao;
    if (co) { co.to.push(k); if (luc > co.cuoi) co.cuoi = luc; } else nhom.set(khoa, { don: d, to: [k], nhan, cuoi: luc });
  }
  const sau = await donSauPhat(db, nap, [...nhom.values()]);
  return [...nhom.values()].map(({ don, to, nhan }) => {
    const moi = sau.get(soSdt(don.sdt)), han = to.map((k) => nap.bo.get(k.to.bo)?.han ?? '').sort()[0];
    return {
      khoa: khoaTo(to[0].to), khach: don.ten || 'Khách chưa có tên', sdt: shownPhone(don.sdt, u.role), qua: [...new Set(to.map((k) => nap.bo.get(k.to.bo)?.ten ?? ''))].join(', '),
      to: to.map((k) => maXem(nap, u, k.to)), phat: xem(don), nhanNgay: nhan, conNgay: cachNgay(nap.homNay, han), nguoi: don.nguoi,
      daGoi: daGoi.has(khachCua(don)),
      donMoi: moi ? { so: thayShop(moi.pos) ? moi.so : null, ngay: ngayVn(moi.tao), link: thayShop(moi.pos) ? linkDon(shop, moi.pos, moi.so) : null } : null,
    };
  }).sort((a, b) => Number(a.daGoi) - Number(b.daGoi) || a.conNgay - b.conNgay || a.nhanNgay.localeCompare(b.nhanNgay));
}

/** Vì sao người này không gỡ được tờ đã phát ở trang; null = gỡ được. Chủ hệ thống, giám đốc: lúc nào cũng được trong cửa hàng của mình. Người khác: trong ngày, đơn mình thấy hoặc tờ mình phát. */
export function goDuoc(nap: Nap, u: NguoiXem, k: KetQuaTo): 'pham_vi' | 'qua_ngay' | null {
  const cua = !!k.donPhat && (duocQuyet(u) ? thayPos(u)(k.donPhat.pos) : thayDon(u)(k.donPhat) || (!!k.to.phatBoi && k.to.phatBoi === u.displayName));
  if (!cua) return 'pham_vi';
  return duocQuyet(u) || (!!k.to.phatLuc && ngayVn(k.to.phatLuc) === nap.homNay) ? null : 'qua_ngay';
}

/** Vì sao người này không gỡ được chỗ đính; null = gỡ được. Chủ hệ thống, giám đốc: lúc nào cũng được trong cửa hàng của mình. Người đính: trong ngày. */
export function goDinhDuoc(nap: Nap, u: NguoiXem, d: Dinh): 'pham_vi' | 'qua_ngay' | null {
  if (duocQuyet(u)) return thayPos(u)(d.pos) ? null : 'pham_vi';
  if (!d.boiId || d.boiId !== u.userId) return 'pham_vi';
  return ngayVn(d.luc) === nap.homNay ? null : 'qua_ngay';
}
export const NHO_SEP = 'Nhờ chủ hệ thống hoặc giám đốc';
/** Người đính thấy khách mình vừa chọn, kể cả tài khoản lọc theo bộ phận; người khác theo đúng quyền xem đơn. */
export function dinhXem(u: NguoiXem, k: KetQuaTo, shop: ReadonlyMap<string, string>): DinhXem | null {
  const d = k.dinh;
  if (!d) return null;
  // Voucher điện tử: khách của team khác thì không lộ tên, số, người bấm.
  const cuaToi = !!d.boiId && d.boiId === u.userId, thay = cuaToi || (!(k.dt && !duocQuyet(u)) && !hepTheoNguoi(u) && thayPos(u)(d.pos)), o = k.donDoi;
  return { khach: thay ? d.ten || (thayDon(u)({ pos: d.pos } as Don) ? o?.ten : '') || 'Khách chưa có tên' : null, sdt: thay ? shownPhone(d.sdt, u.role) : null, choDon: !o && !d.don, don: thay && o ? { so: o.so, pos: posShortName(o.pos), link: hepTheoNguoi(u) ? null : linkDon(shop, o.pos, o.so) } : null,
    ngay: ngayVn(d.luc), gio: new Date(ms(d.luc) + 7 * 3600000).toISOString().slice(11, 16), ai: thay ? d.boi : null };
}

const DO_TRUOC = (v: ViecXem) => (v.muc === 'do' ? 0 : 1);
/** Mọi số của trang cho người đang xem. */
export async function trangVoucher(db: D1Database, u: NguoiXem, now = Date.now()): Promise<TrangVoucher | { bat: false }> {
  const [nap, shop] = await Promise.all([napVoucher(db, now), docShop(db)]);
  if (!nap) return { bat: false };
  // Số và danh sách ở đây là của voucher giấy. Voucher điện tử có danh sách riêng (dien-tu-viec.ts); hai bên chung phần Cần xem.
  const giay = nap.ket.filter((k) => !k.dt), boGiay = [...nap.bo.values()].filter((b) => !nap.dt.loai.has(b.id));
  const thay = thayDon(u), quyet = duocQuyet(u), hep = hepTheoNguoi(u), het = boGiay.every((b) => nap.ngauNhien(b.id));
  const xem = (d: Don): DonXem => (thay(d) ? { so: d.so, pos: posShortName(d.pos), ngay: ngayVn(d.tao), khach: d.ten || 'Khách chưa có tên', sdt: shownPhone(d.sdt, u.role), nguoi: d.nguoi, link: linkDon(shop, d.pos, d.so) } : { an: true });

  // Một đơn đổi hai mã chỉ cộng tiền một lần.
  const donDoi = new Map(giay.flatMap((k) => (k.tt === 'doi' && k.donDoi && thay(k.donDoi) ? [[k.donDoi.id, k.donDoi] as const] : [])));
  const can = [
    ...nap.ket.flatMap((k) => k.viec.filter((v) => (!k.dt || quyet) && thay(v.don) && (!v.donKhac || thay(v.donKhac))).map((v) => ({ luc: v.don.tao, x: viecXem(nap, u, k, v, shop) }))),
    ...nap.sai.filter((s) => thay(s.don)).map((s, i) => ({ luc: s.don.tao, x: saiXem(nap, u, s, i, shop) })),
  ].sort((a, b) => DO_TRUOC(a.x) - DO_TRUOC(b.x) || b.luc.localeCompare(a.luc)).map((x) => x.x);

  const han = [...new Set(boGiay.map((b) => b.han))], homQuaTu = `${addDays(nap.homNay, -2)}T17:00:00`; // 0 giờ hôm qua, giờ Việt Nam
  return {
    bat: true, homNay: nap.homNay, quyen: { quyet, sua: isOwner(u), tien: !hep },
    han: han.length === 1 ? han[0] : null, conNgay: han.length === 1 ? cachNgay(nap.homNay, han[0]) : null,
    tong: { ...tongTo(giay), doanhThu: hep ? null : [...donDoi.values()].reduce((s, d) => s + d.net, 0), soDonDoi: donDoi.size },
    bo: boGiay.map((b) => ({ id: b.id, ten: b.ten, dau: b.dau, han: b.han, tong: tongTo(giay.filter((k) => k.to.bo === b.id)), ...(isOwner(u) ? { tuKhoa: b.tuKhoa } : {}) })),
    ngauNhien: het, can, daQuyet: quyet ? daQuyetXem(nap, u) : [], goi: het ? [] : await nenGoi(db, nap, u, shop, xem),
    dinh: giay.flatMap((k) => { const x = dinhXem(u, k, shop); return x && k.dinh ? [{ luc: k.dinh.luc, x: { ...x, to: khoaTo(k.to), ma: maXem(nap, u, k.to), qua: nap.bo.get(k.to.bo)?.ten ?? '', goDuoc: goDinhDuoc(nap, u, k.dinh) === null, goNhac: goDinhDuoc(nap, u, k.dinh) ? NHO_SEP : null } }] : []; })
      .sort((a, b) => b.luc.localeCompare(a.luc)).map((x) => x.x),
    to: giay.map((k) => ({
      khoa: khoaTo(k.to), bo: k.to.bo, stt: k.to.stt, ma: maXem(nap, u, k.to), tt: k.tt, phat: k.donPhat ? xem(k.donPhat) : null, tu: k.phatTu, doi: k.donDoi ? xem(k.donDoi) : null, lyDo: k.to.boLyDo,
      huyDuoc: k.phatTu === 'trang' && k.tt !== 'doi' && k.tt !== 'bo' && goDuoc(nap, u, k) === null,
      dinh: dinhXem(u, k, shop),
      moLai: quyet && k.tt === 'doi' && !k.dinh && k.donDoi && daGui(k.donDoi) && thay(k.donDoi) ? { to: khoaTo(k.to), don: k.donDoi.id, loai: 'khong_ro', chon: 'phat' } : null,
    })),
    // Phát ở trang từ hôm qua tới giờ, mới nhất trước.
    vua: giay.filter((k) => k.phatTu === 'trang' && k.tt !== 'bo' && (k.to.phatLuc ?? '') >= homQuaTu).sort((a, b) => (b.to.phatLuc ?? '').localeCompare(a.to.phatLuc ?? '')).map((k) => khoaTo(k.to)),
  };
}

/**
 * Các loại quà và hạn dùng, cho app iPhone và nút Đổi hạn (26/12/2026): hai câu đọc nhỏ, không đọc đơn hay danh sách mã.
 * `sua` = chủ hệ thống, người đổi được hạn. `conNgay` âm = đã hết hạn.
 */
export type BoXem = { bat: false } | { bat: true; homNay: string; sua: boolean; bo: { id: number; ten: string; han: string; conNgay: number }[] };
export async function xemBo(db: D1Database, u: NguoiXem, now = Date.now()): Promise<BoXem> {
  if (!(await voucherBat(db))) return { bat: false };
  const { loai } = await docDt(db), bo = (await docBo(db)).filter((b) => !loai.has(b.id)), homNay = todayVn(now);
  if (!bo.length) return { bat: false };
  return { bat: true, homNay, sua: isOwner(u), bo: bo.map((b) => ({ id: b.id, ten: b.ten, han: b.han, conNgay: cachNgay(homNay, b.han) })) };
}
