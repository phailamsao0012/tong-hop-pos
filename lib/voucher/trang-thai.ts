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

/** Tờ được đính cho một khách (28/12/2026). `don` null = chờ đơn; `boQua` = đơn người đính đã thấy lúc đính mà không chọn. `luc` là giờ UTC. */
export type Dinh = { ma: string; pos: string; sdt: string; ten: string; don: string | null; tu: 'chon' | 'tu_dong' | null; boi: string | null; boiId: string | null; luc: string; ganLuc: string | null; boQua: string[] };

/** Mã điện tử đã cấp cho một khách (02/01/2027, lib/voucher/dien-tu.ts). Cấp rồi chưa phải là đã dùng. */
export type PhatDt = { ma: string; bo: number; pos: string; sdt: string; ten: string; lan: number; boi: string | null; boiId: string | null; luc: string };

export const LOAI_VIEC = ['doc_sai', 'hai_don', 'khong_ro', 'kem_hai', 'khach_khac', 'qua_han', 'chua_phat', 'chua_qua', 'doi_huy', 'go_qua', 'tinh_lai', 'da_bo', 'dinh_khac', 'cho_don', 'sai_khach'] as const;
export type LoaiViec = (typeof LOAI_VIEC)[number];
/** `chuaDoi` = việc 'khong_ro' hay 'kem_hai' vì ghi chú chỉ nói "không đổi", "chưa đổi". */
export type Viec = { loai: LoaiViec; ma: string; don: Don; donKhac: Don | null; chuaDoi?: true };
/** Nút đã bấm cho (mã, đơn, loại việc). */
export type TraQuyet = (ma: string, don: string, loai: LoaiViec) => string | undefined;
/** Đơn được giữ lúc bấm "Giữ đơn trước/sau" để bỏ đơn `don`. */
export type TraGiu = (ma: string, don: string) => string | null | undefined;

export const TINH_TRANG = ['chua', 'giu', 'doi', 'qua_han', 'bo'] as const;
export type TinhTrang = (typeof TINH_TRANG)[number];
export type KetQuaTo = { to: To; tt: TinhTrang; donPhat: Don | null; phatTu: 'trang' | 'ghi_chu' | null; donDoi: Don | null; viec: Viec[]; /** Đang đính cho khách (lib/voucher/dinh.ts). Tờ `doi` mà `donDoi` null = đã đính, chờ đơn. */ dinh?: Dinh | null; /** Bộ của tờ phát ngẫu nhiên: không ghi phát cho ai. */ ngauNhien?: true; /** Voucher điện tử: mã cấp cho khách này. */ dt?: PhatDt };

/** Đang hoàn, hoàn cả đơn, huỷ, xoá: khách không nhận hàng, nên không tính là đã phát hay đã đổi. Hoàn một phần (15) vẫn tính. */
export const DON_CHET = [4, 5, 6, 7];
export const conSong = (d: Don) => !DON_CHET.includes(d.status);
/** Đã giao cho đơn vị vận chuyển: gói hàng đi rồi, không sửa quà được nữa. */
export const DA_GUI = [2, 3, 15, 16];
export const daGui = (d: Don) => DA_GUI.includes(d.status);
export const chuaGui = (d: Don) => conSong(d) && !daGui(d);
/** Khách đã nhận hàng: không thể là gói đang đóng. */
export const daToi = (d: Don) => d.status === 3 || d.status === 16;

export const ms = (iso: string) => Date.parse(/Z$|[+-]\d\d:\d\d$/.test(iso) ? iso : `${iso}Z`);
/** Ngày giờ VN của một mốc UTC (Pancake trả không có đuôi Z). */
export const ngayVn = (iso: string) => new Date(ms(iso) + 7 * 3600000).toISOString().slice(0, 10);
export const soSdt = (s: string | null | undefined) => { const n = (s ?? '').replace(/\D/g, ''); return n.length === 11 && n.startsWith('84') ? `0${n.slice(2)}` : n; };

const theoTao = (a: Don, b: Don) => ms(a.tao) - ms(b.tao) || a.id.localeCompare(b.id);
const TU_CHOI: LoaiViec[] = ['hai_don', 'khach_khac', 'qua_han'];

/** Dấu của một câu hỏi: loại việc, đơn, đơn kia. Nút gửi kèm dấu này: màn hình để mở từ trước mà câu hỏi đã khác thì máy chủ không nhận. */
export const dauHoi = (v: Viec) => [v.loai, v.don.id, v.donKhac?.id ?? '', v.chuaDoi ? 'chua' : ''].join('|');
/** Việc này có đang hỏi câu `loai` cho đơn `don` không. Nút bấm từ màn hình cũ, khi việc đã có người xử lý, thì không. */
export function dangHoi(v: Viec, loai: string, don: string): boolean {
  if (loai === 'khong_ro') return v.loai === 'khong_ro' ? (v.donKhac ?? v.don).id === don : ['chua_phat', 'kem_hai'].includes(v.loai) && v.don.id === don;
  // "Trong gói có quà không" chỉ hỏi khi gói đã đi. Chưa gửi thì việc tự hết lúc nhân viên xoá mã khỏi ghi chú, không có nút nào bấm cho qua.
  if (loai === 'go_qua') return ['go_qua', 'tinh_lai'].includes(v.loai) && v.don.id === don && daGui(v.don);
  return v.loai === loai && (v.don.id === don || (loai === 'hai_don' && v.donKhac?.id === don));
}

/**
 * Trạng thái của một tờ.
 * `cac` = mọi đơn đang có mã này trong ghi chú; `phatTay` = đơn đã gắn ở trang Voucher (null khi chưa phát ở trang); `giu` = đơn được giữ khi bỏ một đơn.
 */
export function tinhTo(to: To, bo: Bo, cac: readonly DonCoMa[], phatTay: Don | null, quyet: TraQuyet, giu: TraGiu, homNay: string): KetQuaTo {
  // "Giữ đơn trước" chỉ có nghĩa khi đơn trước còn đó và còn giữ mã. Đơn được giữ huỷ, hoàn, bị "Không cho", hoặc hoá ra là lúc phát thì xét lại
  // đơn từng bị bỏ: quà có khi vẫn nằm trong đơn đó, không được để mã mở lại cho người khác. Gói đã gửi mà không có quà thì thôi.
  // Xét lại rồi anh bấm "Có quà" thì câu "không tính" cũ hết hẳn: đơn được giữ có sống lại cũng không âm thầm lấy lại mã.
  const don = new Map(cac.map((c) => [c.don.id, c.don])), kieuGhi = new Map(cac.map((c) => [c.don.id, c.kieu])), hoi = (d: string, l: LoaiViec) => (l === 'hai_don' && quyet(to.ma, d, 'tinh_lai') === 'co' ? undefined : quyet(to.ma, d, l));
  const laPhat = new Set<string>(), giuDuoc = (k: Don | undefined): k is Don => !!k && conSong(k) && !laPhat.has(k.id) && hoi(k.id, 'khach_khac') !== 'khong' && hoi(k.id, 'qua_han') !== 'khong' && (hoi(k.id, 'khong_ro') ?? kieuGhi.get(k.id)) !== 'phat';
  const hetNghia = (d: string): boolean => {
    const boDi = don.get(d), qua = new Set([d]);
    if (!boDi || !conSong(boDi) || hoi(d, 'go_qua') === 'xem') return false;
    // Đơn được giữ sau đó lại nhường cho đơn thứ ba thì đi tiếp tới đơn đang thật sự giữ mã.
    let k = don.get(giu(to.ma, d) ?? '');
    while (giuDuoc(k) && !qua.has(k.id)) {
      if (hoi(k.id, 'hai_don') !== 'khong') return false;
      qua.add(k.id); k = don.get(giu(to.ma, k.id) ?? '');
    }
    return true;
  };
  const tinhLai = () => tinh(to, bo, cac, phatTay, (_m, d, l) => { const q = hoi(d, l); return l === 'hai_don' && q === 'khong' && hetNghia(d) ? undefined : q; }, homNay, (d) => hoi(d, 'hai_don') === 'khong');
  // Tính ra đơn được giữ lại chính là đơn phát (ghi chú của nó vừa sửa từ "đổi" thành mã trơn): đơn bị bỏ phải xét lại, tính thêm lần nữa.
  let r = tinhLai();
  for (let p = r.donPhat?.id; p && !laPhat.has(p) && cac.some((c) => hoi(c.don.id, 'hai_don') === 'khong' && giu(to.ma, c.don.id) === p); p = r.donPhat?.id) { laPhat.add(p); r = tinhLai(); }
  return r;
}

/** `tungBo` = đơn này từng bị bỏ ở việc "Một mã ghi ở 2 đơn"; `quyet` đã bỏ những câu hết nghĩa. */
function tinh(to: To, bo: Bo, cac: readonly DonCoMa[], phatTay: Don | null, quyet: TraQuyet, homNay: string, tungBo: (don: string) => boolean): KetQuaTo {
  const viec: Viec[] = [], them = (loai: LoaiViec, don: Don, donKhac: Don | null = null, chuaDoi = false) => viec.push({ loai, ma: to.ma, don, donKhac, ...(chuaDoi ? { chuaDoi: true as const } : {}) });
  const biTuChoi = (d: Don) => TU_CHOI.some((l) => quyet(to.ma, d.id, l) === 'khong');
  /** Anh đã trả lời "đơn này là lúc phát hay là đổi quà" thì theo câu đó, không theo chữ trong ghi chú. */
  const traLoi = (d: Don) => quyet(to.ma, d.id, 'khong_ro') as 'phat' | 'doi' | undefined;
  const kieu = (c: DonCoMa): Kieu => traLoi(c.don) ?? c.kieu;
  // Luật 2: phát ở trang thắng, trừ khi anh đã trả lời đơn đó là đơn đổi quà. Luật 7: đơn phát đã hoàn hoặc huỷ thì tờ coi như chưa phát;
  // chính đơn đó không bao giờ tự thành đơn đổi quà.
  const tay = phatTay && conSong(phatTay) && traLoi(phatTay) !== 'doi' ? phatTay : null;
  const ds = cac.filter((c) => c.don.id !== to.donPhat || traLoi(c.don) === 'doi').sort((a, b) => theoTao(a.don, b.don));
  // Luật 2: chưa phát ở trang thì đơn đầu tiên ghi mã mà không nói "đổi" và chưa có quà là đơn phát. Đơn tạo sau đơn đã đổi quà không phải đơn phát.
  const con = ds.filter((c) => conSong(c.don) && !biTuChoi(c.don)), laDoi = (c: DonCoMa) => { const k = kieu(c); return k === 'doi' || (k === null && c.coQua); };
  const dauDoi = con.findIndex(laDoi);
  const ghi = tay ? null : con.find((c, i) => !laDoi(c) && (dauDoi < 0 || i < dauDoi || traLoi(c.don) === 'phat')) ?? null;
  const phat = tay ?? ghi?.don ?? null;

  let doi: Don | null = null;
  const huy: Don[] = [];
  for (const c of ds) {
    const { don } = c, k = kieu(c);
    if (don.id === phat?.id) continue;
    if (!conSong(don)) {
      // Luật 6: đơn đổi quà bị huỷ, xoá, hoàn cả đơn thì mã tự mở lại; chỉ báo cho biết.
      if ((k === 'doi' || (k !== 'phat' && k !== 'khong' && phat && theoTao(phat, don) < 0)) && !biTuChoi(don)) huy.push(don);
      continue;
    }
    if (traLoi(don) === 'phat') continue;
    // Đơn không được đổi mà còn ghi mã: chưa gửi thì nhắc gỡ quà tới khi ghi chú hết mã, đã gửi thì hỏi trong gói có quà không.
    if (biTuChoi(don)) { if (!quyet(to.ma, don.id, 'go_qua')) them('go_qua', don); continue; }
    if (to.boLuc) { if (quyet(to.ma, don.id, 'da_bo') !== 'xem') them('da_bo', don); continue; } // luật 12
    // Đơn khác cũng ghi "kèm" mã này (chép đơn, tách đơn, gõ nhầm): hỏi, không tự coi là khách đã đổi quà.
    if ((k === 'phat' || k === 'khong') && !doi) { them('kem_hai', don, phat, k === 'khong'); continue; }
    if (ngayVn(don.tao) > bo.han && quyet(to.ma, don.id, 'qua_han') !== 'cho') { them('qua_han', don); continue; } // luật 4
    if (doi) { them('hai_don', don, doi); continue; } // luật 5
    doi = don;
    // Đơn từng bị bỏ, giờ tính lại vì đơn được giữ không còn: có khi quà đã gỡ ra rồi, nên hỏi.
    if (tungBo(don.id) && !quyet(to.ma, don.id, 'go_qua')) them('tinh_lai', don);
    // Số lúc phát hoặc số đang ghi trên đơn phát (có thể đã sửa sau): trùng một trong hai là đúng khách.
    const sdtPhat = [tay ? to.sdt : null, phat?.sdt].map(soSdt).filter(Boolean), sdtDoi = soSdt(don.sdt);
    if (!phat) { if (quyet(to.ma, don.id, 'chua_phat') !== 'dung' && traLoi(don) !== 'doi') them('chua_phat', don); } // luật 10
    // Đơn trước chỉ ghi mã, không nói phát hay đổi: có thể đó mới là lần đổi quà, và đây là lần dùng thứ hai của cùng một mã. Hỏi trước câu "khách khác".
    else if (ghi && kieu(ghi) === null) them('khong_ro', don, phat);
    else if (sdtPhat.length && sdtDoi && !sdtPhat.includes(sdtDoi)) { if (quyet(to.ma, don.id, 'khach_khac') !== 'cho') them('khach_khac', don, phat); } // luật 8
    if (bo.tuKhoa.length && !c.coQua && chuaGui(don) && quyet(to.ma, don.id, 'chua_qua') !== 'xem') them('chua_qua', don); // luật 9
  }
  // Ghi chú chỉ nói "không đổi", "chưa đổi" mà tờ chưa ghi là đã phát: đọc lệch câu là một mã đổi được hai lần, nên hỏi, không tự coi là lúc phát.
  if (!to.boLuc && ghi && (kieu(ghi) === 'lan' || kieu(ghi) === 'khong')) them('khong_ro', ghi.don, null, kieu(ghi) === 'khong');
  // Phát ở trang cho đúng đơn mà ghi chú lại viết "đổi": có khi bấm phát nhầm vào đơn đổi quà.
  if (!to.boLuc && tay && !traLoi(tay) && cac.some((c) => c.don.id === tay.id && c.kieu === 'doi')) them('khong_ro', tay);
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
  const khach = new Set(ds.flatMap((x) => (x.tt !== 'doi' ? [] : x.donDoi ? [soSdt(x.donDoi.sdt) || x.donDoi.id] : x.dinh ? [x.dinh.sdt] : [])));
  return { tong: ds.length, chua: dem('chua'), giu, doi, quaHan, bo: dem('bo'), phat: giu + doi + quaHan, khachDoi: khach.size };
}
