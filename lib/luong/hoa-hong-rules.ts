// Luật tính hoa hồng theo cơ chế cho Sale và CSKH (mục Lương, anh Vũ duyệt 30/11/2026). Hàm thuần: không SQL, không React.
// Repo công khai: KHÔNG có số nào của cơ chế thật ở đây. Mọi mốc, phần trăm, thưởng là dữ liệu truyền vào (cài đặt luong_co_che_v1).
// Cách tính anh chốt:
//   - Hoa hồng = phần trăm của bậc đạt được × TOÀN BỘ doanh số (không luỹ tiến). Khoảng doanh số không có mức nào thì 0.
//   - Thưởng doanh số theo bậc cộng thẳng vào tổng: Tổng = Hoa hồng + Thưởng doanh số. Không có lương cơ bản, phụ cấp, công, phạt.
//   - Thử việc tháng 1, tháng 2 theo ngày vào làm: đạt mốc thử việc của tháng đó thì lấy phần trăm thử việc, không thưởng;
//     doanh số đủ vào bậc chính thức có phần trăm cao hơn thì theo bậc chính thức; chưa đạt mốc thì 0.

/** Bốn dự án (sếp 05/12/2026, anh Vũ 06/12/2026). POS thuộc dự án nào chọn ở Cài đặt (luong_co_che_v1.posDuAn), không ghi trong code. */
export const DU_AN = ['mycos', 'ga', 'lon', 'thuy-san'] as const;
export type DuAn = (typeof DU_AN)[number];
export const TEN_DU_AN: Record<DuAn, string> = { mycos: 'Mycos', ga: 'Gà', lon: 'Lợn', 'thuy-san': 'Thủy sản' };

/** Tám cơ chế = 4 dự án × 2 bộ phận, áp từ tháng 11/2026 (thay 4 cơ chế theo vùng ngày 30/11/2026). Thứ tự hiện đúng như sếp ghi. */
export const MA_CO_CHE = ['sale-mycos', 'cskh-mycos', 'sale-ga', 'cskh-ga', 'sale-lon', 'cskh-lon', 'sale-thuy-san', 'cskh-thuy-san'] as const;
export type MaCoChe = (typeof MA_CO_CHE)[number];
export type BoPhanLuong = 'sale' | 'cskh';
/** Mã cơ chế của một bộ phận trong một dự án. */
export const maCoChe = (boPhan: BoPhanLuong, duAn: DuAn): MaCoChe => `${boPhan}-${duAn}`;
/** Bộ phận của từng cơ chế (cố định theo mã). */
export const BO_PHAN_CO_CHE = Object.fromEntries(MA_CO_CHE.map((m) => [m, m.startsWith('sale-') ? 'sale' : 'cskh'])) as Record<MaCoChe, BoPhanLuong>;
/** Dự án của từng cơ chế. */
export const DU_AN_CO_CHE = Object.fromEntries(MA_CO_CHE.map((m) => [m, m.replace(/^(sale|cskh)-/, '')])) as Record<MaCoChe, DuAn>;
export const TEN_BO_PHAN: Record<BoPhanLuong, string> = { sale: 'Sale', cskh: 'CSKH' };
export const TEN_CO_CHE = Object.fromEntries(MA_CO_CHE.map((m) => [m, `${TEN_BO_PHAN[BO_PHAN_CO_CHE[m]]} ${TEN_DU_AN[DU_AN_CO_CHE[m]]}`])) as Record<MaCoChe, string>;

/** Công thức tổng anh chốt 30/11/2026: thưởng doanh số cộng thẳng vào tổng. Hiện ở tiêu đề cột, dòng tổng, khung chi tiết, file Excel. */
export const TONG_CONG_THUC = 'Tổng = Hoa hồng + Thưởng doanh số';
export const TONG_COT = 'Tổng (= Hoa hồng + Thưởng doanh số)';

export const TONG_LUONG_CONG_THUC = 'Tổng lương = Lương cơ bản (sau khi xét KPI) + Hoa hồng + Thưởng doanh số';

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
  /** Lương cơ bản một tháng của nhóm (28/12/2026); chưa đặt thì không có. */
  luongCoBan?: number;
  /** Lương cơ bản theo KPI của nhóm; không có = không xét KPI, nhận đủ. */
  kpiLuong?: KpiLuong;
  /** Mức riêng của từng văn phòng (29/12/2026: hai nơi lương cơ bản khác nhau); phần nào không có thì dùng mức chung của nhóm ở trên. */
  vanPhong?: Partial<Record<MaVanPhong, MucVanPhong>>;
};
export const VAN_PHONG = ['hn', 'tn'] as const;
export type MaVanPhong = (typeof VAN_PHONG)[number];
export const TEN_VAN_PHONG: Record<MaVanPhong, string> = { hn: 'Hà Nội', tn: 'Thái Nguyên' };
export type MucVanPhong = { luongCoBan?: number; kpiLuong?: KpiLuong };
/** Mức riêng của một team Sale, CSKH chia trên web (30/12/2026). ten: tên lúc đặt, để nhắc khi team đã bị xoá. */
export type MucTeam = MucVanPhong & { ten?: string };
/** Tên văn phòng (team web, web nhân sự) → mã; tên khác hai nơi này thì null. */
export function maVanPhong(ten: string | null | undefined): MaVanPhong | null {
  const t = (ten ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), hn = /ha noi|\bhn\b/.test(t), tn = /thai nguyen|\btn\b/.test(t);
  return hn === tn ? null : hn ? 'hn' : 'tn';
}

/** KPI dùng để xét lương cơ bản (số lấy đúng như trang KPI): doanh số chốt, tỉ lệ (Sale: tỉ lệ chốt, CSKH: tỉ lệ tự upsell), số đơn chốt, không xét. */
export const KPI_XET = ['doanh-so', 'ti-le', 'so-don', 'khong'] as const;
/** 'tien' (30/12/2026): mốc doanh số bằng tiền, không cần đặt KPI. */
export type KpiXet = (typeof KPI_XET)[number] | 'tien';
/** Đạt từ `tu` % KPI ('tien': từ `tu` đồng doanh số chốt) thì nhận `nhan` % lương cơ bản; có `tien` thì nhận đúng số tiền đó, không vượt lương cơ bản. */
export type MocKpi = { tu: number; nhan: number; tien?: number };
/** tyLe (chỉ với 'tien', 31/12/2026): mức sàn. Đạt sàn (mốc cao) thì nhận đủ, dưới sàn đạt bao nhiêu % thì nhận bấy nhiêu %, không theo bậc.
 *  toiThieu (chỉ với tyLe): tiền ít nhất được nhận, không vượt lương cơ bản của người đó. */
export type KpiLuong = { xet: KpiXet; moc: MocKpi[]; tyLe?: true; toiThieu?: number };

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

/** Doanh số giao thành công của người trong tháng theo từng POS (mọi POS, không theo bộ lọc). */
export type DoanhSoPos = { posId: string; doanhSo: number; don: number; donTao: number };
/** POS của từng dự án (Cài đặt → Cơ chế hoa hồng). Một POS chỉ thuộc một dự án. */
export type PosDuAn = Record<DuAn, string[]>;
export const POS_DU_AN_TRONG: PosDuAn = { mycos: [], ga: [], lon: [], 'thuy-san': [] };

/** Vì sao xếp cơ chế đó: dự án có doanh số lớn nhất tháng, hay chưa xếp được (POS chính ngoài 4 dự án / chưa có doanh số). */
export type LyDoGoiY = 'du-an-lon-nhat' | 'chua-xep';
export type GoiYCoChe = { ma: MaCoChe | null; duAn: DuAn | null; lyDo: LyDoGoiY; theoDuAn: { duAn: DuAn; doanhSo: number }[] };

/** Dự án của một POS theo cài đặt; POS chưa gắn dự án nào thì null. */
export const duAnCuaPos = (posDuAn: PosDuAn, posId: string): DuAn | null => DU_AN.find((d) => posDuAn[d].includes(posId)) ?? null;

/** POS chính trong tháng: POS có doanh số giao thành công lớn nhất. Bằng nhau thì POS nhiều đơn đã nhận hơn, rồi nhiều đơn tạo hơn,
 *  rồi theo thứ tự `thuTuPos`. Không có dòng nào thì null. */
export function posChinhTu(list: DoanhSoPos[], thuTuPos: readonly string[] = []): string | null {
  const order = (id: string) => { const i = thuTuPos.indexOf(id); return i < 0 ? 999 : i; };
  return [...list].sort((a, b) => b.doanhSo - a.doanhSo || b.don - a.don || b.donTao - a.donTao || order(a.posId) - order(b.posId))[0]?.posId ?? null;
}

/** Xếp cơ chế (sếp 05/12/2026, plan 06/12/2026): bộ phận như cũ + dự án = dự án có doanh số giao thành công lớn nhất của người trong tháng
 *  (cộng mọi POS của dự án). Toàn bộ doanh số của người tính theo bậc cơ chế đó. POS chính (POS lớn nhất) không thuộc dự án nào, hoặc
 *  không có doanh số ở dự án nào: chưa xếp, không tự đoán. Bằng nhau thì dự án nhiều đơn đã nhận hơn, rồi theo thứ tự DU_AN.
 *  Gán tay (ở báo cáo) vẫn thắng. */
export function goiYCoCheLyDo(boPhan: BoPhanLuong, theoPos: DoanhSoPos[], posDuAn: PosDuAn, thuTuPos: readonly string[] = []): GoiYCoChe {
  const tong = DU_AN.map((duAn) => ({ duAn, doanhSo: 0, don: 0 }));
  for (const p of theoPos) {
    const d = duAnCuaPos(posDuAn, p.posId);
    if (!d) continue;
    const t = tong[DU_AN.indexOf(d)];
    t.doanhSo += p.doanhSo; t.don += p.don;
  }
  const theoDuAn = tong.filter((t) => t.doanhSo !== 0 || t.don > 0).map(({ duAn, doanhSo }) => ({ duAn, doanhSo }));
  const chinh = posChinhTu(theoPos.filter((p) => p.doanhSo > 0 || p.don > 0), thuTuPos);
  const best = [...tong].filter((t) => t.doanhSo > 0).sort((a, b) => b.doanhSo - a.doanhSo || b.don - a.don)[0];
  if (!chinh || !duAnCuaPos(posDuAn, chinh) || !best) return { ma: null, duAn: null, lyDo: 'chua-xep', theoDuAn };
  return { ma: maCoChe(boPhan, best.duAn), duAn: best.duAn, lyDo: 'du-an-lon-nhat', theoDuAn };
}
/** Chỉ mã cơ chế gợi ý (xem goiYCoCheLyDo); null = chưa xếp dự án. */
export const goiYCoChe = (boPhan: BoPhanLuong, theoPos: DoanhSoPos[], posDuAn: PosDuAn): MaCoChe | null => goiYCoCheLyDo(boPhan, theoPos, posDuAn).ma;

/** % đạt KPI (1 chữ số thập phân); chưa đặt KPI thì null. */
export const phanTramDat = (doanhSo: number, kpi: number) => (kpi > 0 ? Math.round((doanhSo / kpi) * 1000) / 10 : null);

/** Tỉ lệ riêng của một người (anh Vũ duyệt plan 14 việc 09/12/2026, việc 1): % riêng thay % của bậc / mức thử việc, tính trên toàn bộ
 *  doanh số (kể cả khi chưa vào bậc nào); thưởng doanh số của bậc giữ nguyên. */
export function apTiLeRieng(kq: KetQuaHoaHong, doanhSo: number, phanTram: number): KetQuaHoaHong {
  const ds = Math.max(0, Math.round(doanhSo));
  const hoaHong = Math.round((phanTram * ds) / 100);
  return { ...kq, phanTram, hoaHong, tong: hoaHong + kq.thuong };
}
