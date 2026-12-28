// Luật đếm cuộc gọi CSKH từ ghi chú Pancake (anh Vũ duyệt 30/11/2026, docs/plans/2026-11-30-luot-goi/ket-qua.md).
// Hàm thuần: không SQL, không React. Mọi nơi hiện "số cuộc gọi" phải đi qua đây để số khớp nhau.
// Web không có nhật ký cuộc gọi (nhân viên gọi bằng sim riêng, Zalo): mọi số ở đây đếm theo ghi chú trên hồ sơ khách.

/** Giờ làm (phút trong ngày, giờ VN): 8h00–12h00 và 13h30–17h30. Một chỗ duy nhất. */
export const GIO_LAM: readonly { from: number; to: number }[] = [{ from: 8 * 60, to: 12 * 60 }, { from: 13 * 60 + 30, to: 17 * 60 + 30 }];
/** Các giờ làm tính "Giờ có ghi" (x/9); 12h là nghỉ trưa. */
export const GIO_CO_GHI: readonly number[] = [8, 9, 10, 11, 13, 14, 15, 16, 17];
/** Dải giờ 11 ô: 7h … 17h. */
export const DAI_GIO_TU = 7, DAI_GIO_SO_O = 11;
/** Hai ghi chú cùng khách cách nhau DƯỚI 30 phút thì cùng một cuộc; đúng 30 phút trở lên là cuộc mới. */
export const GOP_MS = 30 * 60000;
/** Quãng trống: vàng từ 60 phút, đỏ từ 120 phút. */
export const TRONG_VANG = 60, TRONG_DO = 120;
/** Hai ghi chú của hai khách khác nhau cách nhau dưới 60 giây: cần soi. */
export const SAT_NHAU_MS = 60000;
/** Ngoài giờ: trước 7h hoặc từ 18h. */
export const NGOAI_GIO_TRUOC = 7 * 60, NGOAI_GIO_TU = 18 * 60;
/** Ghi chú hồ sơ khách về web chậm: xem hôm nay thì chỉ tính quãng trống tới "bây giờ trừ 3 giờ". */
export const TRE_HOM_NAY_PHUT = 180;
/** Nhãn "không nghe máy N lần" chặn tối đa 5. */
export const KNM_LAN_TOI_DA = 5;

const VN_MS = 7 * 3600000, DAY_MS = 86400000;

/**
 * "Không nghe máy": nội dung CHỈ là `knm` hoặc `knm x N` / `knmxN` (không phân biệt hoa thường, khoảng trắng tuỳ ý,
 * dấu câu ở cuối tuỳ ý), có thể có ngày ở đầu như `31/10 `, `31.10 `, `6-31/10 `, `27/11/2026 `.
 * Trả số lần N (mặc định 1, chặn tối đa 5) chỉ để hiện nhãn; không dùng để nhân số cuộc. Không thuộc nhóm thì trả null
 * (ví dụ "gọi knm", "knm hẹn chiều gọi lại" là gọi được).
 */
export function khongNgheMayLan(text: string | null | undefined): number | null {
  const s = (text ?? '').normalize('NFC').trim().toLowerCase();
  const m = /^(?:\d{1,2}(?:\s*[-–]\s*\d{1,2})?\s*[/.]\s*\d{1,2}(?:\s*[/.]\s*\d{2,4})?\s*[:,-]?\s*)?knm(?:\s*[x×*]\s*(\d{1,3})?)?\s*[.!,;…]*$/u.exec(s);
  if (!m) return null;
  const n = m[1] ? Number(m[1]) : 1;
  return Math.min(KNM_LAN_TOI_DA, Math.max(1, n));
}

/** Chuẩn hoá nội dung để so trùng: bỏ khoảng trắng hai đầu, gộp khoảng trắng, chữ thường. */
export const chuanHoaNoiDung = (text: string | null | undefined) => (text ?? '').normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ');
/** So trùng chỉ dùng 80 ký tự đầu (sau chuẩn hoá): báo cáo bảng chỉ giữ chừng đó mỗi ghi chú cho nhẹ, khung Lịch sử so cùng cách. */
export const NOI_DUNG_SO_KY_TU = 80;
/** Báo cáo đọc tối đa ngần này ký tự thô mỗi ghi chú (đủ dư cho khoảng trắng thừa trước khi cắt còn 80). */
export const NOI_DUNG_DOC_KY_TU = 200;
/** Rút gọn ngay lúc đọc: chỉ giữ phần đủ để nhận knm và so trùng. */
export const rutGonNoiDung = (text: string | null | undefined) => chuanHoaNoiDung(text).slice(0, NOI_DUNG_SO_KY_TU);

/** Thời điểm (ms) của created_at trong DB (UTC, có thể thiếu Z). */
export function msOf(at: string) {
  return Date.parse(/(?:Z|[+-]\d\d:?\d\d)$/.test(at) ? at : `${at}Z`);
}
/** Ngày VN (yyyy-mm-dd) của một created_at. */
export const ngayVn = (at: string) => new Date(msOf(at) + VN_MS).toISOString().slice(0, 10);
/** Phút trong ngày (giờ VN, có phần lẻ) của một created_at. */
export const phutVn = (at: string) => ((msOf(at) + VN_MS) % DAY_MS) / 60000;

export type NhanSoi = 'trung' | 'sat-nhau' | 'ngoai-gio';
export const NHAN_SOI_TEN: Record<NhanSoi, string> = { trung: 'trùng nội dung', 'sat-nhau': 'sát nhau dưới 1 phút', 'ngoai-gio': 'ngoài giờ' };

/** Một ghi chú của MỘT nhân viên. khach = pos:customer_id (thiếu thì pos:SĐT chuẩn hoá); null khi không rõ khách. */
export type GhiChu = { id: string; at: string; khach: string | null; text: string };
export type DongCuoc = {
  id: string;
  /** id ghi chú đầu của cuộc; chính nó thì bằng id. */
  cuocDau: string;
  /** id ghi chú đầu của cuộc khi dòng này bị gộp vào cuộc đã có; dòng đầu cuộc thì null. */
  gopVao: string | null;
  /** Số lần không nghe máy (1…5) khi nội dung chỉ là knm; null là có nội dung. */
  khongNgheMayLan: number | null;
  nhan: NhanSoi[];
  /** Giờ VN (0–23) của ghi chú. */
  gio: number;
};
export type TongNgay = {
  ghiChu: number;
  /** Số cuộc sau gộp (gồm cả không nghe máy). Chỉ tiêu "N cuộc/ngày" dùng số này. */
  cuoc: number;
  /** Số cuộc mà mọi ghi chú trong cuộc đều chỉ là knm. */
  khongNgheMay: number;
  /** cuoc − khongNgheMay. */
  goiDuoc: number;
  /** 11 ô 7h…17h: số cuộc BẮT ĐẦU trong giờ đó. */
  theoGio: number[];
  /** Số giờ làm (trên 9) có ít nhất một cuộc. */
  gioCoGhi: number;
  /** Quãng dài nhất trong giờ làm không có ghi chú (phút, trừ nghỉ trưa); null khi không có ghi chú hoặc chưa tới giờ làm. */
  quangTrongPhut: number | null;
  /** Số ghi chú có ít nhất một nhãn cần soi. */
  canSoi: number;
};

/** Hết ca để tính quãng trống: ngày đã qua = 17h30; hôm nay = bây giờ trừ 3 giờ (không quá 17h30); ngày tương lai = null. */
export function hetCaPhut(day: string, now = Date.now()): number | null {
  const today = new Date(now + VN_MS).toISOString().slice(0, 10);
  const end = GIO_LAM[GIO_LAM.length - 1].to;
  if (day < today) return end;
  if (day > today) return null;
  return Math.min(end, ((now + VN_MS) % DAY_MS) / 60000 - TRE_HOM_NAY_PHUT);
}

/** Phút giờ làm tính từ 8h tới mốc t (phút trong ngày), không tính nghỉ trưa. */
function phutLam(t: number) {
  let s = 0;
  for (const g of GIO_LAM) s += Math.max(0, Math.min(t, g.to) - g.from);
  return s;
}

/** Quãng trống dài nhất trong giờ làm (phút). times: phút trong ngày của các ghi chú; hetCa: mốc cuối được tính. */
export function quangTrongDaiNhat(times: number[], hetCa: number | null): number | null {
  if (!times.length || hetCa === null || hetCa <= GIO_LAM[0].from) return null;
  const wEnd = phutLam(hetCa);
  const pts = times.map((t) => Math.min(phutLam(t), wEnd)).sort((a, b) => a - b);
  let prev = 0, max = 0;
  for (const p of [...pts, wEnd]) { max = Math.max(max, p - prev); prev = p; }
  return Math.round(max);
}

/** Mức tô quãng trống: 'do' từ 120 phút, 'vang' từ 60 phút. */
export const mucTrong = (phut: number | null | undefined): 'do' | 'vang' | null => phut == null ? null : phut >= TRONG_DO ? 'do' : phut >= TRONG_VANG ? 'vang' : null;

/**
 * Luật cho ghi chú của MỘT nhân viên trong MỘT ngày VN (thứ tự đầu vào tuỳ ý, hàm tự xếp theo giờ tăng dần).
 * coNguoiViet=false (ghi chú không rõ người viết, gom chung một nhóm): mỗi ghi chú là một cuộc, không gắn nhãn trùng / sát nhau.
 */
export function luatNgay(notes: GhiChu[], opts: { hetCa?: number | null; coNguoiViet?: boolean } = {}): { dong: DongCuoc[]; tong: TongNgay } {
  const coNguoiViet = opts.coNguoiViet ?? true;
  const list = notes.map((n) => ({ n, ms: msOf(n.at), phut: phutVn(n.at), day: ngayVn(n.at) })).sort((a, b) => a.ms - b.ms || a.n.id.localeCompare(b.n.id));
  const dong: DongCuoc[] = [];
  const theoGio = Array.from({ length: DAI_GIO_SO_O }, () => 0);
  const seen = new Set<string>();
  let cuoc = 0, khongNgheMay = 0;
  let head: { id: string; allKnm: boolean } | null = null;
  const closeCall = () => { if (head?.allKnm) khongNgheMay++; };
  for (let i = 0; i < list.length; i++) {
    const { n, ms, phut, day } = list[i];
    const p = i > 0 ? list[i - 1] : null;
    const knm = khongNgheMayLan(n.text);
    const nhan: NhanSoi[] = [];
    const gio = Math.floor(phut / 60);
    const merge = coNguoiViet && !!p && !!head && n.khach !== null && p.n.khach === n.khach && p.day === day && ms - p.ms < GOP_MS;
    if (merge) { head!.allKnm = head!.allKnm && knm !== null; }
    else {
      closeCall();
      head = { id: n.id, allKnm: knm !== null };
      cuoc++;
      if (gio >= DAI_GIO_TU && gio < DAI_GIO_TU + DAI_GIO_SO_O) theoGio[gio - DAI_GIO_TU]++;
    }
    if (coNguoiViet) {
      const key = rutGonNoiDung(n.text);
      if (knm === null && key) { if (seen.has(key)) nhan.push('trung'); else seen.add(key); }
      if (p && (p.n.khach === null || p.n.khach !== n.khach) && ms - p.ms < SAT_NHAU_MS) {
        nhan.push('sat-nhau');
        const prevRow = dong[i - 1];
        if (!prevRow.nhan.includes('sat-nhau')) prevRow.nhan.push('sat-nhau');
      }
    }
    if (phut < NGOAI_GIO_TRUOC || phut >= NGOAI_GIO_TU) nhan.push('ngoai-gio');
    dong.push({ id: n.id, cuocDau: head!.id, gopVao: merge ? head!.id : null, khongNgheMayLan: knm, nhan, gio });
  }
  closeCall();
  return {
    dong,
    tong: {
      ghiChu: list.length, cuoc, khongNgheMay, goiDuoc: cuoc - khongNgheMay, theoGio,
      gioCoGhi: GIO_CO_GHI.filter((h) => theoGio[h - DAI_GIO_TU] > 0).length,
      quangTrongPhut: quangTrongDaiNhat(list.map((x) => x.phut), opts.hetCa === undefined ? GIO_LAM[GIO_LAM.length - 1].to : opts.hetCa),
      canSoi: dong.filter((d) => d.nhan.length > 0).length,
    },
  };
}

/** Khoá "cùng khách": pos:customer_id, thiếu thì pos:SĐT (chỉ giữ chữ số), không có cả hai thì null. */
export function khoaKhach(posId: string, customerId: string | null | undefined, phone: string | null | undefined): string | null {
  if (customerId) return `${posId}:${customerId}`;
  const digits = (phone ?? '').replace(/\D/g, '');
  return digits ? `${posId}:tel:${digits}` : null;
}

/** Tỷ lệ nghe máy (gọi được ÷ tổng cuộc), null khi chưa có cuộc nào. */
export const tiLeNgheMay = (goiDuoc: number, cuoc: number) => cuoc > 0 ? goiDuoc / cuoc : null;

export type TongKy = {
  cuoc: number; khongNgheMay: number; goiDuoc: number; canSoi: number;
  /** Tổng cuộc theo giờ của cả kỳ (11 ô 7h…17h). */
  theoGio: number[];
  /** Trung bình "Giờ có ghi" trên các ngày người đó có ghi chú (null khi không có ngày nào). */
  gioCoGhiTB: number | null;
  /** Quãng trống dài nhất của ngày tệ nhất (trong các ngày có ghi chú) và ngày đó. */
  quangTrongPhut: number | null; quangTrongNgay: string | null;
  /** Số ngày có quãng trống đỏ (từ 120 phút). */
  ngayDo: number;
};
export const tongKyRong = (): TongKy => ({ cuoc: 0, khongNgheMay: 0, goiDuoc: 0, canSoi: 0, theoGio: Array.from({ length: DAI_GIO_SO_O }, () => 0), gioCoGhiTB: null, quangTrongPhut: null, quangTrongNgay: null, ngayDo: 0 });

/** Gộp kết quả từng ngày (của một người) thành số cả kỳ. Ngày không có ghi chú không có mặt trong danh sách nên không kéo trung bình. */
export function gopKy(days: { day: string; tong: TongNgay }[]): TongKy {
  const k = tongKyRong();
  let gioSum = 0, gioDays = 0;
  for (const { day, tong: t } of days) {
    if (!t.ghiChu) continue;
    k.cuoc += t.cuoc; k.khongNgheMay += t.khongNgheMay; k.goiDuoc += t.goiDuoc; k.canSoi += t.canSoi;
    t.theoGio.forEach((n, i) => { k.theoGio[i] += n; });
    gioSum += t.gioCoGhi; gioDays++;
    if (t.quangTrongPhut !== null && (k.quangTrongPhut === null || t.quangTrongPhut > k.quangTrongPhut)) { k.quangTrongPhut = t.quangTrongPhut; k.quangTrongNgay = day; }
    if (mucTrong(t.quangTrongPhut) === 'do') k.ngayDo++;
  }
  k.gioCoGhiTB = gioDays ? gioSum / gioDays : null;
  return k;
}
