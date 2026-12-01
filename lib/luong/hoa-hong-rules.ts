// Luật tính hoa hồng theo cơ chế cho Sale và CSKH (mục Lương, anh Vũ duyệt 30/11/2026). Hàm thuần: không SQL, không React.
// Repo công khai: KHÔNG có số nào của cơ chế thật ở đây. Mọi mốc, phần trăm, thưởng là dữ liệu truyền vào (cài đặt luong_co_che_v1).
// Cách tính anh chốt:
//   - Hoa hồng = phần trăm của bậc đạt được × TOÀN BỘ doanh số (không luỹ tiến). Khoảng doanh số không có mức nào thì 0.
//   - Thưởng doanh số theo bậc cộng thẳng vào tổng: Tổng = Hoa hồng + Thưởng doanh số. Không có lương cơ bản, phụ cấp, công, phạt.
//   - Thử việc tháng 1, tháng 2 theo ngày vào làm: đạt mốc thử việc của tháng đó thì lấy phần trăm thử việc, không thưởng;
//     doanh số đủ vào bậc chính thức có phần trăm cao hơn thì theo bậc chính thức; chưa đạt mốc thì 0.

/** Bốn cơ chế anh chốt 30/11/2026. CSKH ngoài nhóm Gà và Mycos tính theo cơ chế CSKH Thái Nguyên. */
export const MA_CO_CHE = ['cskh-ga-mycos', 'cskh-tn', 'sale-tn', 'sale'] as const;
export type MaCoChe = (typeof MA_CO_CHE)[number];
export const TEN_CO_CHE: Record<MaCoChe, string> = {
  'cskh-ga-mycos': 'CSKH Gà và Mycos',
  'cskh-tn': 'CSKH Thái Nguyên',
  'sale-tn': 'Sale Thái Nguyên',
  sale: 'Sale',
};

/** Công thức tổng anh chốt 30/11/2026: thưởng doanh số cộng thẳng vào tổng. Hiện ở tiêu đề cột, dòng tổng, khung chi tiết, file Excel. */
export const TONG_CONG_THUC = 'Tổng = Hoa hồng + Thưởng doanh số';
export const TONG_COT = 'Tổng (= Hoa hồng + Thưởng doanh số)';

export type BoPhanLuong = 'sale' | 'cskh';
/** Bộ phận của từng cơ chế (cố định theo mã). */
export const BO_PHAN_CO_CHE: Record<MaCoChe, BoPhanLuong> = { 'cskh-ga-mycos': 'cskh', 'cskh-tn': 'cskh', 'sale-tn': 'sale', sale: 'sale' };

/** Một bậc: doanh số trong [tu, den) (den null = không giới hạn trên). tuLoaiTru: file ghi "trên X" nên đúng X chưa vào bậc. */
export type BacHoaHong = { tu: number; den: number | null; tuLoaiTru?: boolean; phanTram: number; thuong: number };

export type CoChe = {
  id: MaCoChe;
  ten: string;
  boPhan: BoPhanLuong;
  /** KPI doanh số tháng (để tính % đạt); 0 = chưa đặt. */
  kpi: number;
  /** Mốc doanh số thử việc tháng 1, tháng 2; null = cơ chế không có mức thử việc riêng (thử việc tính như chính thức). */
  thuViec: [number, number] | null;
  /** Phần trăm hoa hồng khi đạt mốc thử việc (vd 1.5 nghĩa là 1,5%). */
  phanTramThuViec: number;
  bac: BacHoaHong[];
};

export type GiaiDoan = 'thu-viec-1' | 'thu-viec-2' | 'chinh-thuc';
export const TEN_GIAI_DOAN: Record<GiaiDoan, string> = { 'thu-viec-1': 'Thử việc tháng 1', 'thu-viec-2': 'Thử việc tháng 2', 'chinh-thuc': 'Chính thức' };

export type KetQuaHoaHong = {
  /** Vị trí bậc chính thức đạt được (0 = bậc đầu); null khi không vào bậc nào (kể cả khi chỉ đạt mốc thử việc). */
  bac: number | null;
  /** Đang theo mức thử việc (đạt mốc thử việc, chưa vượt lên bậc chính thức cao hơn). */
  theoThuViec: boolean;
  phanTram: number;
  hoaHong: number;
  thuong: number;
  /** Tổng = Hoa hồng + Thưởng doanh số. */
  tong: number;
  /** Doanh số còn thiếu để lên mức tốt hơn (bậc kế, hoặc mốc thử việc); null khi đã ở mức cao nhất. */
  conThieuDeLenBac: number | null;
};

const vaoBac = (b: BacHoaHong, doanhSo: number) => (b.tuLoaiTru ? doanhSo > b.tu : doanhSo >= b.tu) && (b.den === null || doanhSo < b.den);
/** Số đồng nhỏ nhất để vào bậc (bậc "trên X" cần X + 1 đồng). */
const sanBac = (b: BacHoaHong) => (b.tuLoaiTru ? b.tu + 1 : b.tu);

/** Bậc chính thức chứa doanh số; không bậc nào khớp thì null. */
export function timBac(coChe: CoChe, doanhSo: number): number | null {
  const i = coChe.bac.findIndex((b) => vaoBac(b, doanhSo));
  return i < 0 ? null : i;
}

function mucApDung(coChe: CoChe, doanhSo: number, giaiDoan: GiaiDoan) {
  const i = timBac(coChe, doanhSo);
  const chinhThuc = i === null ? { bac: null, theoThuViec: false, phanTram: 0, thuong: 0 } : { bac: i, theoThuViec: false, phanTram: coChe.bac[i].phanTram, thuong: coChe.bac[i].thuong };
  if (giaiDoan === 'chinh-thuc' || !coChe.thuViec) return chinhThuc;
  const moc = coChe.thuViec[giaiDoan === 'thu-viec-1' ? 0 : 1];
  if (doanhSo < moc) return { bac: null, theoThuViec: false, phanTram: 0, thuong: 0 };
  if (chinhThuc.bac !== null && chinhThuc.phanTram > coChe.phanTramThuViec) return chinhThuc;
  return { bac: null, theoThuViec: true, phanTram: coChe.phanTramThuViec, thuong: 0 };
}

const hon = (a: { phanTram: number; thuong: number }, b: { phanTram: number; thuong: number }) => a.phanTram > b.phanTram || (a.phanTram === b.phanTram && a.thuong > b.thuong);

/** Hoa hồng một người trong một tháng. Doanh số âm (đơn trả) coi như 0. */
export function tinhHoaHong(coChe: CoChe, doanhSo: number, giaiDoan: GiaiDoan): KetQuaHoaHong {
  const ds = Math.max(0, Math.round(doanhSo));
  const muc = mucApDung(coChe, ds, giaiDoan);
  const hoaHong = Math.round((muc.phanTram * ds) / 100);
  // Còn thiếu: mốc gần nhất phía trên (đầu các bậc, mốc thử việc) mà tới đó thì phần trăm hoặc thưởng tốt hơn.
  const moc = [...coChe.bac.map(sanBac), ...(giaiDoan !== 'chinh-thuc' && coChe.thuViec ? [coChe.thuViec[giaiDoan === 'thu-viec-1' ? 0 : 1]] : [])]
    .filter((m) => m > ds).sort((a, b) => a - b);
  const len = moc.find((m) => hon(mucApDung(coChe, m, giaiDoan), muc));
  return { ...muc, hoaHong, tong: hoaHong + muc.thuong, conThieuDeLenBac: len === undefined ? null : len - ds };
}

const THANG = /^(\d{4})-(\d{2})$/, NGAY = /^(\d{4})-(\d{2})-\d{2}/;

/** Giai đoạn của người trong tháng (yyyy-mm): tháng lịch chứa ngày vào làm là thử việc 1, tháng kế là thử việc 2, sau đó chính thức.
 *  Không rõ ngày vào làm thì tính chính thức và gắn cờ. Tháng trước tháng vào làm (dữ liệu lệch) tính như thử việc 1. */
export function giaiDoanCuaThang(ngayVaoLam: string | null | undefined, thang: string): { giaiDoan: GiaiDoan; chuaRoNgayVao: boolean } {
  const t = THANG.exec(thang), v = NGAY.exec(ngayVaoLam ?? '');
  if (!t || !v) return { giaiDoan: 'chinh-thuc', chuaRoNgayVao: !v };
  const lech = (Number(t[1]) - Number(v[1])) * 12 + (Number(t[2]) - Number(v[2]));
  return { giaiDoan: lech <= 0 ? 'thu-viec-1' : lech === 1 ? 'thu-viec-2' : 'chinh-thuc', chuaRoNgayVao: false };
}

/** Người cần gợi ý cơ chế: bộ phận, văn phòng (tên, vd "Thái Nguyên"), POS chính trong tháng (doanh số đã nhận lớn nhất trên mọi POS),
 *  mã các team chia trên web tổng (Cài đặt → Chia team) người này thuộc. */
export type NguoiGoiY = { boPhan: BoPhanLuong; vanPhong: string | null; posChinh: string | null; teams: string[] };
/** Nhóm Gà và Mycos trong cài đặt: theo team web tổng (ưu tiên, anh Vũ 01/12/2026) hoặc theo POS chính (khi chưa chọn team nào). */
export type NhomGaMycos = { pos: string[]; team: string[] };

/** Vì sao gợi ý cơ chế đó: theo team web tổng, theo POS chính, theo văn phòng, hay mặc định (chưa rõ văn phòng / POS chính). */
export type LyDoGoiY = 'theo-team' | 'theo-pos' | 'theo-van-phong' | 'mac-dinh';
/** team = mã team nhóm Gà và Mycos người này thuộc (chỉ khi lyDo theo-team và vào cơ chế CSKH Gà và Mycos). */
export type GoiYCoChe = { ma: MaCoChe; lyDo: LyDoGoiY; team: string | null };

const laThaiNguyen = (vanPhong: string | null) => /th[aá]i\s*nguy[eê]n/iu.test((vanPhong ?? '').normalize('NFC'));

/** Sale ở văn phòng Thái Nguyên → Sale Thái Nguyên; Sale khác → Sale.
 *  CSKH, khi cài đặt đã chọn team nhóm Gà và Mycos (anh Vũ 01/12/2026 "theo team"): thuộc một trong các team đó → CSKH Gà và Mycos,
 *  không thuộc → CSKH Thái Nguyên; không xét POS. Chưa chọn team nào: giữ luật cũ, POS chính thuộc nhóm POS → CSKH Gà và Mycos
 *  (Đầu não 30/11/2026), còn lại → CSKH Thái Nguyên. Gán tay (ở báo cáo) vẫn thắng gợi ý. */
export function goiYCoCheLyDo(nguoi: NguoiGoiY, nhom: NhomGaMycos): GoiYCoChe {
  if (nguoi.boPhan === 'sale') return { ma: laThaiNguyen(nguoi.vanPhong) ? 'sale-tn' : 'sale', lyDo: nguoi.vanPhong ? 'theo-van-phong' : 'mac-dinh', team: null };
  if (nhom.team.length) {
    const team = nhom.team.find((t) => nguoi.teams.includes(t)) ?? null;
    return { ma: team ? 'cskh-ga-mycos' : 'cskh-tn', lyDo: 'theo-team', team };
  }
  if (nguoi.posChinh === null) return { ma: 'cskh-tn', lyDo: 'mac-dinh', team: null };
  return { ma: nhom.pos.includes(nguoi.posChinh) ? 'cskh-ga-mycos' : 'cskh-tn', lyDo: 'theo-pos', team: null };
}
/** Chỉ mã cơ chế gợi ý (xem goiYCoCheLyDo). */
export const goiYCoChe = (nguoi: NguoiGoiY, nhom: NhomGaMycos): MaCoChe => goiYCoCheLyDo(nguoi, nhom).ma;

/** % đạt KPI (1 chữ số thập phân); chưa đặt KPI thì null. */
export const phanTramDat = (doanhSo: number, kpi: number) => (kpi > 0 ? Math.round((doanhSo / kpi) * 1000) / 10 : null);
