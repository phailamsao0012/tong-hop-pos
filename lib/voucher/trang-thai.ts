// Mười hai luật của voucher giấy (plan docs/plans/2026-12-24-voucher-giay, mục 4). Hàm thuần: vào là tờ, các đơn đang ghi mã đó và những
// nút đã bấm; ra là trạng thái của tờ và danh sách việc "Cần xem". Trạng thái KHÔNG cất vào database: đơn huỷ hay sửa ghi chú là lần xem
// sau đổi theo, không có số cũ nằm lại.
import type { Kieu } from '@/lib/voucher/nhan-ma';

/** Một bộ = một loại quà. `han` = ngày cuối còn đổi được (YYYY-MM-DD, giờ VN). `tuKhoa` rỗng = không kiểm đơn đã ghi quà hay chưa. */
export type Bo = { id: number; ten: string; dau: string; tuKhoa: string[]; han: string };
/** Một tờ. `donPhat` chỉ có khi phát ở trang Voucher; phát bằng cách ghi mã vào ghi chú thì tính ra từ các đơn. */
export type To = { ma: string; bo: number; stt: number; donPhat: string | null; phatLuc: string | null; phatBoi: string | null; sdt: string | null; boLuc: string | null; boLyDo: string | null };
export type Don = {
  id: string; pos: string; so: string; status: number; tao: string; sdt: string; ten: string; net: number; nguoi: string; giaoLuc: string | null;
};
/** Đơn có ghi mã. `kieu` = ghi chú nói là đổi quà hay kèm gói; `coQua` = đơn đã ghi quà của bộ này (dòng món 0đ hoặc chữ trong ghi chú). */
export type DonCoMa = { don: Don; kieu: Kieu; coQua: boolean };

export const LOAI_VIEC = ['doc_sai', 'hai_don', 'khong_ro', 'khach_khac', 'qua_han', 'chua_phat', 'chua_qua', 'doi_huy', 'go_qua', 'da_bo'] as const;
export type LoaiViec = (typeof LOAI_VIEC)[number];
export type Viec = { loai: LoaiViec; ma: string; don: Don; donKhac: Don | null };
/** Nút đã bấm cho (mã, đơn, loại việc). */
export type TraQuyet = (ma: string, don: string, loai: LoaiViec) => string | undefined;

export const TINH_TRANG = ['chua', 'giu', 'doi', 'qua_han', 'bo'] as const;
export type TinhTrang = (typeof TINH_TRANG)[number];
export type KetQuaTo = { to: To; tt: TinhTrang; donPhat: Don | null; phatTu: 'trang' | 'ghi_chu' | null; donDoi: Don | null; viec: Viec[] };

/** Đang hoàn, hoàn cả đơn, huỷ, xoá: khách không nhận hàng, nên không tính là đã phát hay đã đổi. Hoàn một phần (15) vẫn tính. */
export const DON_CHET = [4, 5, 6, 7];
export const conSong = (d: Don) => !DON_CHET.includes(d.status);
/** Đã giao cho đơn vị vận chuyển: gói hàng đi rồi, không sửa quà được nữa. */
export const DA_GUI = [2, 3, 15, 16];
export const chuaGui = (d: Don) => conSong(d) && !DA_GUI.includes(d.status);

const ms = (iso: string) => Date.parse(/Z$|[+-]\d\d:\d\d$/.test(iso) ? iso : `${iso}Z`);
/** Ngày giờ VN của một mốc UTC (Pancake trả không có đuôi Z). */
export const ngayVn = (iso: string) => new Date(ms(iso) + 7 * 3600000).toISOString().slice(0, 10);
export const soSdt = (s: string | null | undefined) => { const n = (s ?? '').replace(/\D/g, ''); return n.length === 11 && n.startsWith('84') ? `0${n.slice(2)}` : n; };

const theoTao = (a: Don, b: Don) => ms(a.tao) - ms(b.tao) || a.id.localeCompare(b.id);
const TU_CHOI: LoaiViec[] = ['hai_don', 'khach_khac', 'qua_han'];

/**
 * Trạng thái của một tờ.
 * `cac` = mọi đơn đang có mã này trong ghi chú; `phatTay` = đơn đã gắn ở trang Voucher (null khi chưa phát ở trang).
 */
export function tinhTo(to: To, bo: Bo, cac: readonly DonCoMa[], phatTay: Don | null, quyet: TraQuyet, homNay: string): KetQuaTo {
  const viec: Viec[] = [], them = (loai: LoaiViec, don: Don, donKhac: Don | null = null) => viec.push({ loai, ma: to.ma, don, donKhac });
  const biTuChoi = (d: Don) => TU_CHOI.some((l) => quyet(to.ma, d.id, l) === 'khong');
  /** Anh đã trả lời "đơn này là lúc phát hay là đổi quà" thì theo câu đó, không theo chữ trong ghi chú. */
  const traLoi = (d: Don) => quyet(to.ma, d.id, 'khong_ro') as 'phat' | 'doi' | undefined;
  const kieu = (c: DonCoMa): Kieu => traLoi(c.don) ?? c.kieu;
  // Luật 7: đơn phát đã hoàn hoặc huỷ thì tờ coi như chưa phát. Chính đơn đó không bao giờ là đơn đổi quà.
  const ds = cac.filter((c) => c.don.id !== to.donPhat).sort((a, b) => theoTao(a.don, b.don));
  // Luật 2: phát ở trang thắng; không thì đơn đầu tiên ghi mã mà không nói "đổi" và chưa có quà là đơn phát.
  const tay = phatTay && conSong(phatTay) ? phatTay : null;
  const laPhat = (c: DonCoMa) => { const k = kieu(c); return k === 'phat' || k === 'lan' || (k === null && !c.coQua); };
  const ghi = tay ? null : ds.find((c) => conSong(c.don) && !biTuChoi(c.don) && laPhat(c)) ?? null;
  const phat = tay ?? ghi?.don ?? null;

  let doi: Don | null = null;
  const huy: Don[] = [];
  for (const c of ds) {
    const { don } = c;
    if (don.id === phat?.id) continue;
    if (!conSong(don)) {
      // Luật 6: đơn đổi quà bị huỷ, xoá, hoàn cả đơn thì mã tự mở lại; chỉ báo cho biết.
      if ((kieu(c) === 'doi' || (phat && theoTao(phat, don) < 0)) && !biTuChoi(don)) huy.push(don);
      continue;
    }
    if (biTuChoi(don)) { if (chuaGui(don) && quyet(to.ma, don.id, 'go_qua') !== 'xem') them('go_qua', don); continue; }
    if (to.boLuc) { if (quyet(to.ma, don.id, 'da_bo') !== 'xem') them('da_bo', don); continue; } // luật 12
    if (ngayVn(don.tao) > bo.han && quyet(to.ma, don.id, 'qua_han') !== 'cho') { them('qua_han', don); continue; } // luật 4
    if (doi) { them('hai_don', don, doi); continue; } // luật 5
    doi = don;
    // Số lúc phát hoặc số đang ghi trên đơn phát (có thể đã sửa sau): trùng một trong hai là đúng khách.
    const sdtPhat = [tay ? to.sdt : null, phat?.sdt].map(soSdt).filter(Boolean), sdtDoi = soSdt(don.sdt);
    if (!phat) { if (quyet(to.ma, don.id, 'chua_phat') !== 'dung' && traLoi(don) !== 'doi') them('chua_phat', don); } // luật 10
    else if (sdtPhat.length && sdtDoi && !sdtPhat.includes(sdtDoi)) { if (quyet(to.ma, don.id, 'khach_khac') !== 'cho') them('khach_khac', don, phat); } // luật 8
    // Đơn trước chỉ ghi mã, không nói phát hay đổi: có thể đó mới là lần đổi quà, và đây là lần dùng thứ hai của cùng một mã.
    else if (ghi && kieu(ghi) === null) them('khong_ro', don, phat);
    if (bo.tuKhoa.length && !c.coQua && chuaGui(don) && quyet(to.ma, don.id, 'chua_qua') !== 'xem') them('chua_qua', don); // luật 9
  }
  if (!to.boLuc && ghi && kieu(ghi) === 'lan') them('khong_ro', ghi.don);
  if (!doi && !to.boLuc) for (const d of huy) if (quyet(to.ma, d.id, 'doi_huy') !== 'xem') them('doi_huy', d);
  const tt: TinhTrang = to.boLuc ? 'bo' : doi ? 'doi' : !phat ? 'chua' : homNay > bo.han ? 'qua_han' : 'giu';
  // Đang hỏi giữ đơn nào thì chưa hỏi khách của đơn trước: "Giữ đơn sau" là câu đó hết cần. Việc "2 đơn" đã ghi sẵn tờ phát cho ai.
  const haiDon = viec.some((v) => v.loai === 'hai_don');
  return { to, tt, donPhat: phat, phatTu: phat ? (tay ? 'trang' : 'ghi_chu') : null, donDoi: to.boLuc ? null : doi, viec: haiDon ? viec.filter((v) => v.loai !== 'khach_khac') : viec };
}

export type Tong = { tong: number; chua: number; giu: number; doi: number; quaHan: number; bo: number; phat: number; khachDoi: number };
/** Số tổng của một nhóm tờ. Đã phát = khách đang giữ + đã đổi + quá hạn chưa dùng. */
export function tongTo(ds: readonly KetQuaTo[]): Tong {
  const dem = (t: TinhTrang) => ds.filter((x) => x.tt === t).length;
  const giu = dem('giu'), doi = dem('doi'), quaHan = dem('qua_han');
  const khach = new Set(ds.flatMap((x) => (x.tt === 'doi' && x.donDoi ? [soSdt(x.donDoi.sdt) || x.donDoi.id] : [])));
  return { tong: ds.length, chua: dem('chua'), giu, doi, quaHan, bo: dem('bo'), phat: giu + doi + quaHan, khachDoi: khach.size };
}
