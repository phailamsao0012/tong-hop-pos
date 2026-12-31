// Top 1-2-3 từng bộ phận (anh Vũ 28/12/2026: "mỗi bộ phận đều phải có phần xếp hạng 1-2-3 theo doanh thu các thứ, nói chung vẫn do mình set").
// Phần thuần: chỉ số nào xếp được ở bộ phận nào, đọc cài đặt, xếp hạng, và cắt bảng theo người xem.
export type BoPhanTop = 'sale' | 'cskh' | 'mkt';
export type ChiSoTop = 'doanh_thu' | 'so_don' | 'gia_tri_don' | 'ti_le_chot' | 'so_ve';
export const TOP_KEY = 'top_bo_phan_v1';
export const BO_PHAN_TOP: readonly BoPhanTop[] = ['sale', 'cskh', 'mkt'];
export const TEN_BO_PHAN: Record<BoPhanTop, string> = { sale: 'Sale', cskh: 'CSKH', mkt: 'MKT' };
/** Trang tính ra số của từng bộ phận: mở được trang này mới xem được Top của bộ phận đó. */
export const TRANG_TOP: Record<BoPhanTop, string> = { sale: 'sale-overview', cskh: 'cskh-overview', mkt: 'marketing' };

type MoTa = { ten: string; donVi: 'tien' | 'don' | 'phan_tram' | 'so'; cach: string };
const NGAY_TAO = 'theo ngày tạo đơn';
/** CSKH không có tỉ lệ chốt (anh Vũ 31/10/2026: CSKH không xem tỉ lệ chốt). */
export const CHI_SO: Record<BoPhanTop, Partial<Record<ChiSoTop, MoTa>>> = {
  sale: {
    doanh_thu: { ten: 'Doanh thu', donVi: 'tien', cach: `Tiền đơn chốt sau giảm giá, ${NGAY_TAO}, theo người bán trên đơn` },
    so_don: { ten: 'Đơn chốt', donVi: 'don', cach: `Số đơn chốt ${NGAY_TAO}, theo người bán trên đơn` },
    gia_tri_don: { ten: 'AOV', donVi: 'tien', cach: 'Doanh thu ÷ đơn chốt' },
    ti_le_chot: { ten: 'Tỉ lệ chốt', donVi: 'phan_tram', cach: 'Đơn đã chốt ÷ đơn lên hoặc đơn được chia, theo cách tính mặc định của công ty' },
  },
  cskh: {
    doanh_thu: { ten: 'Doanh thu', donVi: 'tien', cach: `Tiền đơn chốt sau giảm giá, ${NGAY_TAO}, theo người bán trên đơn` },
    so_don: { ten: 'Đơn chốt', donVi: 'don', cach: `Số đơn chốt ${NGAY_TAO}, theo người bán trên đơn` },
    gia_tri_don: { ten: 'AOV', donVi: 'tien', cach: 'Doanh thu ÷ đơn chốt' },
  },
  mkt: {
    doanh_thu: { ten: 'DT New', donVi: 'tien', cach: `Tiền đơn New đã chốt (người bán Sale), ${NGAY_TAO}, theo marketer trên đơn` },
    so_don: { ten: 'Đơn New', donVi: 'don', cach: `Số đơn New đã chốt ${NGAY_TAO}, theo marketer trên đơn` },
    so_ve: { ten: 'Số về', donVi: 'so', cach: 'SĐT trên đơn chia cho Sale, không tính đơn chia cho CSKH' },
    ti_le_chot: { ten: 'Tỉ lệ chốt', donVi: 'phan_tram', cach: 'Đơn New đã chốt ÷ số về' },
  },
};
export type CaiDatMot = { chiSo: ChiSoTop; /** Mẫu số ít hơn mức này thì chưa xếp theo tỉ lệ, AOV (1 số chốt 1 đơn không phải Top 1). */ toiThieu: number };
export type CaiDatTop = Record<BoPhanTop, CaiDatMot>;
const MAC_DINH: CaiDatMot = { chiSo: 'doanh_thu', toiThieu: 10 };
const laObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const motHopLe = (dept: BoPhanTop, v: unknown): CaiDatMot | null => laObj(v) && typeof v.chiSo === 'string' && Object.hasOwn(CHI_SO[dept], v.chiSo) && Number.isInteger(v.toiThieu) && Number(v.toiThieu) >= 1 && Number(v.toiThieu) <= 1000
  ? { chiSo: v.chiSo as ChiSoTop, toiThieu: Number(v.toiThieu) } : null;

/** Cài đặt đã lưu; chưa đặt hoặc hỏng thì bộ phận đó xếp theo doanh thu. */
export function docCaiDatTop(value: string | null | undefined): CaiDatTop {
  let v: unknown = null;
  try { v = JSON.parse(value ?? 'null'); } catch { /* hỏng thì dùng mặc định */ }
  const mot = (d: BoPhanTop) => (laObj(v) ? motHopLe(d, v[d]) : null) ?? { ...MAC_DINH };
  return { sale: mot('sale'), cskh: mot('cskh'), mkt: mot('mkt') };
}
/** Kiểm nội dung gửi lên lúc lưu: phải đủ ba bộ phận và đúng chỉ số của từng bộ phận. */
export function kiemCaiDatTop(v: unknown): CaiDatTop | null {
  if (!laObj(v)) return null;
  const [sale, cskh, mkt] = BO_PHAN_TOP.map((d) => motHopLe(d, v[d]));
  return sale && cskh && mkt ? { sale, cskh, mkt } : null;
}

export type SoTop = { doanhThu: number; don: number; giaTriDon: number | null; /** % */ tiLeChot: number | null; soVe: number | null };
/** mauTiLe: mẫu số của tỉ lệ chốt, chỉ dùng ở máy chủ để xét mức tối thiểu. */
export type NguoiTop = { id: string; ten: string; so: SoTop; mauTiLe: number };
const giaTri = (s: SoTop, c: ChiSoTop): number | null => ({ doanh_thu: s.doanhThu, so_don: s.don, gia_tri_don: s.giaTriDon, ti_le_chot: s.tiLeChot, so_ve: s.soVe })[c];

type LyDo = 'chua_co_so' | 'chua_du_mau';
export type DongXep = NguoiTop & { hang: number | null; lyDo: LyDo | null };
/** Xếp theo chỉ số, bằng nhau thì doanh thu, số đơn rồi tên. Người chưa có số hoặc chưa đủ mẫu đứng cuối, không có hạng. */
export function xepTop(list: readonly NguoiTop[], c: CaiDatMot): DongXep[] {
  const lyDo = (n: NguoiTop): LyDo | null => {
    if (!((giaTri(n.so, c.chiSo) ?? 0) > 0)) return 'chua_co_so';
    const mau = c.chiSo === 'ti_le_chot' ? n.mauTiLe : c.chiSo === 'gia_tri_don' ? n.so.don : Infinity;
    return mau < c.toiThieu ? 'chua_du_mau' : null;
  };
  let hang = 0;
  return list.map((n) => ({ n, ly: lyDo(n), v: giaTri(n.so, c.chiSo) ?? 0 }))
    .sort((a, b) => Number(!!a.ly) - Number(!!b.ly) || b.v - a.v || b.n.so.doanhThu - a.n.so.doanhThu || b.n.so.don - a.n.so.don || a.n.ten.localeCompare(b.n.ten, 'vi'))
    .map(({ n, ly }) => ({ ...n, hang: ly ? null : ++hang, lyDo: ly }));
}

export type DongTop = { hang: number | null; ten: string; /** Chỉ có khi người xem được mở chi tiết người này. */ id?: string; minh: boolean; so: SoTop; lyDo?: LyDo };
export type BangTop = { dong: DongTop[]; /** Dòng của chính người xem; null = tài khoản không phải người của bảng này. */ minh: DongTop | null; soNguoi: number };
/** Cắt theo người xem. Nhân viên: đúng ba dòng đầu và dòng của mình. Leader, Mentor, giám đốc, chủ hệ thống: cả bảng. Người ngoài team phải được bỏ trước khi xếp. */
export function catTop(xep: readonly DongXep[], p: { caBang: boolean; minh: readonly string[]; /** null = mở được mọi người. */ xemDuoc: readonly string[] | null }): BangTop {
  const dong = (r: DongXep): DongTop => ({
    hang: r.hang, ten: r.ten, ...(!p.xemDuoc || p.xemDuoc.includes(r.id) ? { id: r.id } : {}), minh: p.minh.includes(r.id), so: r.so, ...(r.lyDo ? { lyDo: r.lyDo } : {}),
  });
  const cuaMinh = xep.find((r) => p.minh.includes(r.id));
  return { dong: (p.caBang ? xep : xep.filter((r) => r.hang !== null && r.hang <= 3)).map(dong), minh: cuaMinh ? dong(cuaMinh) : null, soNguoi: xep.filter((r) => r.hang !== null).length };
}
/** Trả lời của GET /api/top. */
export type TraLoiTop = BangTop & { boPhan: BoPhanTop; caBang: boolean; chiSo: ChiSoTop; ten: string; donVi: MoTa['donVi']; cach: string; toiThieu: number; start: string; end: string; /** true: chỉ xếp người trong team của người xem (anh Vũ 31/12/2026: không ai được xem số của team khác). */ trongTeam: boolean };
export const moTaChiSo = (dept: BoPhanTop, c: ChiSoTop): MoTa => CHI_SO[dept][c] ?? CHI_SO[dept].doanh_thu!;
