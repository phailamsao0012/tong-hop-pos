// Mức lương từng nhóm và từng người (mục Lương kiểu "Bảng sửa ngay", anh Vũ chọn 28/12/2026). Hàm thuần: không SQL, không React.
//   - Hoa hồng đặt bằng MỐC: chỉ có "từ doanh số", mốc sau bắt đầu thì mốc trước hết. Khoảng hở giữa hai bậc cũ là mốc 0%.
//   - Mỗi người theo mức chung của nhóm (8 cơ chế); số nào đặt riêng thì thay số của nhóm.
//   - Lương cơ bản theo KPI: đạt từ X% KPI thì nhận Y% lương cơ bản; chưa có KPI thì nhận đủ.
//   - Lương cơ bản theo mốc tiền (30/12/2026): doanh số của từng người từ X đồng thì nhận Y% hoặc Z đồng. Từ tháng 12/2026 xét doanh số đã nhận, tháng trước đó xét doanh số chốt (01/01/2027).
//   - Mức sàn (31/12/2026): đạt sàn nhận đủ, dưới sàn đạt bao nhiêu % sàn thì nhận bấy nhiêu % lương cơ bản, có thể đặt mức tối thiểu.
//   - Lương cơ bản và mốc của nó lấy riêng từng phần: riêng người, team, văn phòng, nhóm.
// Repo công khai: không ghi số lương, mốc thật ở đây.
import { WEB_TEAM_ID } from '@/lib/teams/web-teams';
import {
  BO_PHAN_CO_CHE, DU_AN, KPI_XET, MA_CO_CHE, TEN_CO_CHE, TEN_DU_AN, TEN_VAN_PHONG, VAN_PHONG,
  type BacHoaHong, type BoPhanLuong, type CoChe, type KpiLuong, type KpiXet, type MaCoChe, type MaVanPhong, type MocKpi, type MucTeam, type MucVanPhong, type PosDuAn,
} from '@/lib/luong/hoa-hong-rules';

/** Một mốc hoa hồng: doanh số từ `tu` trở lên (tới mốc kế) ăn `phanTram` % trên toàn bộ doanh số, thưởng thêm `thuong`. */
export type Moc = { tu: number; phanTram: number; thuong: number };
/** Phần đặt riêng của một người; trường nào không có thì theo nhóm. phanTram = một % cho mọi doanh số (kiểu "tỉ lệ riêng" 09/12/2026). */
export type RiengNguoi = { coChe?: MaCoChe; /** Văn phòng chọn tay, chỉ dùng khi hệ thống không biết người này ở đâu. */ vanPhong?: MaVanPhong; luongCoBan?: number; phanTram?: number; moc?: Moc[]; kpi?: KpiLuong };
export type NguoiRieng = Record<string, RiengNguoi>;
/** Nội dung cài đặt của một bản (một khoảng tháng). */
export type NoiDungLuong = { coChe: CoChe[]; posDuAn: PosDuAn; nguoi: NguoiRieng; /** Mức theo team (mã team web); không có = chưa đặt team nào. */ team?: TeamMuc };
export type TeamMuc = Record<string, MucTeam>;

export const KPI_KHONG_XET: KpiLuong = { xet: 'khong', moc: [{ tu: 0, nhan: 100 }] };
/** Mức sàn: nhận theo tỷ lệ đạt, ít nhất `toiThieu` đồng (không có thì bỏ trống). */
export const kpiSan = (san: number, toiThieu?: number): KpiLuong => ({ xet: 'tien', moc: [{ tu: 0, nhan: 0 }, { tu: san, nhan: 100 }], tyLe: true, ...(toiThieu ? { toiThieu } : {}) });
/** Doanh số sàn; không phải kiểu mức sàn thì null. */
export const sanCua = (k: KpiLuong | null | undefined): number | null => (k?.xet === 'tien' && k.tyLe ? k.moc[k.moc.length - 1].tu : null);
export const MAX_MOC = 45, MAX_NGUOI = 2000, MAX_TEAM = 200;
const MAX_TIEN = 1e13;

/** Bậc cũ (từ / đến dưới, "trên X") → mốc liền nhau từ 0 đồng, tiền không đổi: khoảng không có bậc thành mốc 0%. */
export function mocTuBac(bac: BacHoaHong[]): Moc[] {
  const out: Moc[] = [];
  let toi: number | null = 0;
  for (const b of [...bac].sort((x, y) => x.tu - y.tu)) {
    const tu = b.tuLoaiTru ? b.tu + 1 : b.tu;
    // "đến dưới X" rồi "trên X": đúng X đồng thuộc mốc dưới, không tạo mốc 0% dài 1 đồng.
    const hoMotDong = b.tuLoaiTru && toi === b.tu && out.length > 0;
    if (toi !== null && toi < tu && !hoMotDong) out.push({ tu: toi, phanTram: 0, thuong: 0 });
    out.push({ tu, phanTram: b.phanTram, thuong: b.thuong });
    toi = b.den;
  }
  if (toi !== null) out.push({ tu: toi, phanTram: 0, thuong: 0 });
  // Hai mốc liền nhau cùng mức thì gộp (khoảng hở cạnh bậc 0%).
  return out.filter((m, i) => !i || m.phanTram !== out[i - 1].phanTram || m.thuong !== out[i - 1].thuong);
}
/** Mốc → bậc liền nhau để tính (tinhHoaHong). */
export const bacTuMoc = (moc: Moc[]): BacHoaHong[] => moc.map((m, i) => ({ tu: m.tu, den: moc[i + 1]?.tu ?? null, phanTram: m.phanTram, thuong: m.thuong }));

const coCheTrong = (id: MaCoChe): CoChe => ({ id, ten: TEN_CO_CHE[id], boPhan: BO_PHAN_CO_CHE[id], kpi: 0, thuViec: null, phanTramThuViec: 0, bac: [] });

/** Mức đang áp cho một người: phần riêng, rồi (lương cơ bản, mức KPI) mức của `team`, văn phòng `vp`, mức chung của nhóm `ma`. */
export function mucCuaNguoi(nd: Pick<NoiDungLuong, 'coChe'>, ma: MaCoChe | null, rieng: RiengNguoi | undefined, vp: MaVanPhong | null = null, team?: MucTeam | null) {
  const nhom = ma ? nd.coChe.find((c) => c.id === ma) ?? null : null;
  const noi = vp ? nhom?.vanPhong?.[vp] : undefined;
  const moc = rieng?.moc ?? mocTuBac(nhom?.bac ?? []);
  const coChe: CoChe | null = ma && (nhom || rieng?.moc || rieng?.phanTram !== undefined) ? { ...(nhom ?? coCheTrong(ma)), bac: bacTuMoc(moc) } : null;
  return {
    coChe, moc,
    luongCoBan: rieng?.luongCoBan ?? team?.luongCoBan ?? noi?.luongCoBan ?? nhom?.luongCoBan ?? 0,
    kpi: rieng?.kpi ?? team?.kpiLuong ?? noi?.kpiLuong ?? nhom?.kpiLuong ?? KPI_KHONG_XET,
    phanTram: coChe ? rieng?.phanTram ?? null : null,
  };
}
/** Có số nào đặt riêng không (chọn nhóm bằng tay không tính là "riêng"). */
export const coRieng = (r: RiengNguoi | null | undefined) => !!r && (r.luongCoBan !== undefined || r.phanTram !== undefined || !!r.moc || !!r.kpi);

/** Vị trí mốc chứa doanh số; chưa tới mốc đầu thì null. */
export function mocDat(moc: Moc[], doanhSo: number): number | null {
  let at: number | null = null;
  moc.forEach((m, i) => { if (Math.max(0, doanhSo) >= m.tu) at = i; });
  return at;
}

/** Số KPI của một người đúng như trang KPI: đã đạt, KPI cả tháng, KPI phải có đến hôm nay (tháng đã xong thì bằng KPI tháng). */
export type SoKpi = { thucTe: number; mucTieu: number; denNay: number };
export type KetQuaCoBan = {
  /** Lương cơ bản đủ, phần trăm được nhận, tiền được nhận. */
  du: number; nhan: number; tien: number;
  xet: KpiXet;
  /** Xét KPI nhưng người này chưa có KPI (hoặc không có số ở trang KPI): nhận đủ, gắn dấu nhắc. */
  thieuKpi: boolean;
  /** % đạt KPI (1 số lẻ, làm tròn xuống); tháng đang chạy tính theo tiến độ ngày. */
  dat: number | null; so: SoKpi | null; moc: number | null; ke: MocKpi | null;
  /** Mốc tiền: còn thiếu bao nhiêu doanh số lên mốc kế (tháng đang chạy: tính tới phần phải có hôm nay). */ thieu?: number;
  /** Người tick "không tính KPI": nhận đủ, không xét mốc tiền. */ mien?: boolean;
  /** Mức sàn: sàn cả tháng, phần phải có đến hôm nay, doanh số chốt, % đạt (1 số lẻ, làm tròn xuống, vượt thì trên 100); toiThieu: đang nhận mức tối thiểu vì tỷ lệ ra thấp hơn. */ san?: { muc: number; can: number; chot: number; dat: number; toiThieu: boolean };
  /** Mốc tiền: doanh số đang xét, và mốc nhận đủ lương (cả tháng, phần phải có đến hôm nay). */ mocDu?: { so: number; muc: number; can: number };
};
/** Tháng đầu tiên xét mốc tiền bằng doanh số đã nhận (sếp, anh Vũ duyệt 01/01/2027); các tháng trước giữ cách xét bằng doanh số chốt. */
export const THANG_XET_DA_NHAN = '2026-12';
export const xetDaNhan = (thang: string) => thang >= THANG_XET_DA_NHAN;
/** Đơn cần khoảng 7 đến 10 ngày mới giao xong: trước ngày 10 tháng sau, lương tháng `thang` còn đổi. */
export function conDonDangGiao(thang: string, today: string): boolean {
  const sau = new Date(Date.UTC(Number(thang.slice(0, 4)), Number(thang.slice(5, 7)), 10)).toISOString().slice(0, 10);
  return xetDaNhan(thang) && today < sau;
}
/** Doanh số thấp nhất để nhận đủ 100% lương cơ bản; null = không đặt mốc tiền, hoặc không mốc nào trả đủ. */
export function mocDuLuong(du: number, kpi: KpiLuong): number | null {
  if (kpi.xet !== 'tien') return null;
  const m = kpi.moc.find((x) => x.tu > 0 && (x.tien === undefined ? x.nhan >= 100 : du > 0 && x.tien >= du));
  return m?.tu ?? null;
}
/** Doanh số của một người (đã nhận hoặc chốt, theo xetDaNhan) và phần tháng đã qua (tính cả hôm nay), để xét mốc tiền. */
export type SoChot = { chot: number; ngay: number; soNgay: number };
/** Tiền nhận ở một mốc tiền. */
export const tienMoc = (du: number, m: MocKpi) => (m.tien === undefined ? Math.round((du * m.nhan) / 100) : Math.min(m.tien, du));
/** Lương cơ bản được nhận theo mốc tiền: mốc cao nhất đã đạt, đúng bằng mốc là đạt. so null = không xét người này, nhận đủ. */
export function tinhMocTien(du: number, kpi: KpiLuong, so: SoChot | null): KetQuaCoBan {
  const day = { du, nhan: 100, tien: du, xet: kpi.xet, thieuKpi: false, dat: null, so: null, moc: null, ke: null };
  if (!kpi.moc.length) return day;
  if (!so || !(so.ngay > 0)) return { ...day, mien: true };
  const duTu = mocDuLuong(du, kpi), mocDu = duTu ? { mocDu: { so: so.chot, muc: duTu, can: Math.ceil((duTu * so.ngay) / so.soNgay) } } : {};
  const san = sanCua(kpi);
  if (san) {
    // So hai số nguyên: chốt × số ngày của tháng với sàn × số ngày đã qua.
    const co = Math.max(0, so.chot) * so.soNgay, can = san * so.ngay, du100 = co >= can, pct = Math.floor((co * 1000) / can) / 10;
    const theoTyLe = du100 ? du : Math.round(du * (co / can)), tien = Math.min(du, Math.max(theoTyLe, kpi.toiThieu ?? 0)), toiThieu = tien > theoTyLe;
    return { ...day, ...mocDu, nhan: tien === du ? 100 : toiThieu ? Math.round((tien / du) * 1000) / 10 : pct, tien, moc: du100 ? 1 : 0, ke: du100 ? null : kpi.moc[1], ...(du100 ? {} : { thieu: Math.ceil(can / so.soNgay - so.chot) }), san: { muc: san, can: Math.ceil(can / so.soNgay), chot: so.chot, dat: pct, toiThieu } };
  }
  // Nhân chéo số nguyên để đúng mốc là đạt, không lệch vì phép chia.
  const dat = (tu: number) => so.chot * so.soNgay >= tu * so.ngay;
  let i = 0;
  kpi.moc.forEach((m, j) => { if (dat(m.tu)) i = j; });
  const tien = tienMoc(du, kpi.moc[i]), ke = kpi.moc[i + 1] ?? null;
  return { ...day, ...mocDu, nhan: du ? Math.round((tien / du) * 1000) / 10 : 100, tien, moc: i, ke, ...(ke ? { thieu: Math.ceil((ke.tu * so.ngay) / so.soNgay - so.chot) } : {}) };
}
/** Lương cơ bản được nhận sau khi xét KPI. */
export function tinhLuongCoBan(du: number, kpi: KpiLuong, so: SoKpi | null): KetQuaCoBan {
  const day = { du, nhan: 100, tien: du, xet: kpi.xet, thieuKpi: false, dat: null, so: null, moc: null, ke: null };
  if (kpi.xet === 'khong' || kpi.xet === 'tien' || !kpi.moc.length) return day;
  if (!so || !(so.denNay > 0)) return { ...day, thieuKpi: true };
  const dat = Math.max(0, Math.floor((so.thucTe / so.denNay) * 1000 + 1e-6) / 10);
  let i = 0;
  kpi.moc.forEach((m, j) => { if (dat >= m.tu) i = j; });
  const nhan = kpi.moc[i].nhan;
  return { du, nhan, tien: Math.round((du * nhan) / 100), xet: kpi.xet, thieuKpi: false, dat, so, moc: i, ke: kpi.moc[i + 1] ?? null };
}

// ---- Kiểm số gửi lên ----
const tien = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= MAX_TIEN ? Math.round(v) : null);
const phan = (v: unknown, max = 100) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? Math.round(v * 1000) / 1000 : null);
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null);
const laVp = (v: unknown): v is MaVanPhong => (VAN_PHONG as readonly unknown[]).includes(v);
const laMa = (v: unknown): v is MaCoChe => typeof v === 'string' && (MA_CO_CHE as readonly string[]).includes(v);

/** Mốc hợp lệ: mỗi mốc một số "từ" khác nhau, tự xếp tăng dần; doanh số dưới mốc đầu là 0% (thêm mốc 0 nếu thiếu). */
export function kiemMoc(input: unknown): Moc[] | null {
  if (!Array.isArray(input) || input.length > MAX_MOC) return null;
  const out: Moc[] = [];
  for (const x of input) {
    const r = obj(x), tu = tien(r?.tu), pt = phan(r?.phanTram), th = tien(r?.thuong ?? 0);
    if (tu === null || pt === null || th === null || out.some((m) => m.tu === tu)) return null;
    out.push({ tu, phanTram: pt, thuong: th });
  }
  out.sort((a, b) => a.tu - b.tu);
  return out[0]?.tu === 0 ? out : [{ tu: 0, phanTram: 0, thuong: 0 }, ...out];
}
/** Mốc KPI hợp lệ: mốc đầu luôn từ 0%, tự xếp tăng dần. */
export function kiemKpi(input: unknown): KpiLuong | null {
  const r = obj(input);
  if (r?.xet === 'tien') {
    const k = kiemMocTien(r.moc);
    if (r.tyLe !== true) return k;
    // Mức sàn chỉ có đúng một mốc; mọi phần khác không được gửi kèm.
    const it = r.toiThieu === undefined || r.toiThieu === null ? undefined : tien(r.toiThieu);
    return k && it !== null && k.moc.length === 2 && JSON.stringify(k.moc) === JSON.stringify(kpiSan(k.moc[1].tu).moc) ? kpiSan(k.moc[1].tu, it) : null;
  }
  if (!r || !(KPI_XET as readonly unknown[]).includes(r.xet) || !Array.isArray(r.moc) || !r.moc.length || r.moc.length > MAX_MOC) return null;
  const moc: MocKpi[] = [];
  for (const x of r.moc) {
    const m = obj(x), tu = phan(m?.tu, 1000), nhan = phan(m?.nhan);
    if (tu === null || nhan === null || moc.some((y) => y.tu === tu)) return null;
    moc.push({ tu, nhan });
  }
  moc.sort((a, b) => a.tu - b.tu);
  return moc[0].tu === 0 ? { xet: r.xet as KpiXet, moc } : null;
}
/** Mốc doanh số bằng tiền: mốc thấp nhất luôn từ 0 đồng; mỗi mốc nhận một % hoặc một số tiền. */
function kiemMocTien(input: unknown): KpiLuong | null {
  if (!Array.isArray(input) || !input.length || input.length > MAX_MOC) return null;
  const moc: MocKpi[] = [];
  for (const x of input) {
    const m = obj(x), tu = tien(m?.tu), nhan = phan(m?.nhan), dong = m?.tien === undefined ? undefined : tien(m.tien);
    if (tu === null || nhan === null || dong === null || moc.some((y) => y.tu === tu)) return null;
    moc.push(dong === undefined ? { tu, nhan } : { tu, nhan: 0, tien: dong });
  }
  moc.sort((a, b) => a.tu - b.tu);
  return moc[0].tu === 0 ? { xet: 'tien', moc } : null;
}
/** Lương cơ bản và mốc của một nơi (văn phòng, team); chỗ hỏng thì null. */
function kiemMucNoi(v: unknown): MucVanPhong | null {
  const m = obj(v), cb = m?.luongCoBan === undefined ? undefined : tien(m.luongCoBan), kpi = m?.kpiLuong === undefined ? undefined : kiemKpi(m.kpiLuong);
  return !m || cb === null || kpi === null ? null : { ...(cb === undefined ? {} : { luongCoBan: cb }), ...(kpi ? { kpiLuong: kpi } : {}) };
}
/** Mức theo văn phòng của một nhóm; chỗ hỏng thì null, không có mức nào thì undefined. */
export function kiemMucVanPhong(input: unknown): CoChe['vanPhong'] | null {
  if (input === undefined || input === null) return undefined;
  const r = obj(input), out: NonNullable<CoChe['vanPhong']> = {};
  if (!r) return null;
  for (const [k, v] of Object.entries(r)) {
    const m = kiemMucNoi(v);
    if (!laVp(k) || !m) return null;
    if (Object.keys(m).length) out[k] = m;
  }
  return Object.keys(out).length ? out : undefined;
}
const maNguoiDung = (id: string) => !!id && id.length <= 100 && !Array.from(id).some((ch) => ch.charCodeAt(0) < 32) && id !== '__proto__';

/** Mức theo team đọc từ bản lưu; team hỏng thì bỏ team đó, không có team nào thì undefined. */
export function docTeam(input: unknown): TeamMuc | undefined {
  const out: TeamMuc = {};
  for (const [id, v] of Object.entries(obj(input) ?? {}).slice(0, MAX_TEAM)) {
    const m = kiemMucNoi(v), ten = obj(v)?.ten;
    if (m && Object.keys(m).length && WEB_TEAM_ID.test(id)) out[id] = { ...m, ...(typeof ten === 'string' && ten ? { ten: ten.slice(0, 80) } : {}) };
  }
  return Object.keys(out).length ? out : undefined;
}

/** Phần riêng của mọi người đọc từ bản lưu; trường hỏng thì bỏ trường đó. */
export function docNguoi(input: unknown): NguoiRieng {
  const out: NguoiRieng = {};
  for (const [id, v] of Object.entries(obj(input) ?? {}).slice(0, MAX_NGUOI)) {
    const r = obj(v);
    if (!r || !maNguoiDung(id)) continue;
    const cb = tien(r.luongCoBan), pt = phan(r.phanTram), moc = r.moc === undefined ? null : kiemMoc(r.moc), kpi = kiemKpi(r.kpi);
    const n: RiengNguoi = { ...(laMa(r.coChe) ? { coChe: r.coChe } : {}), ...(laVp(r.vanPhong) ? { vanPhong: r.vanPhong } : {}), ...(cb === null ? {} : { luongCoBan: cb }), ...(pt === null ? {} : { phanTram: pt }), ...(moc ? { moc } : {}), ...(kpi ? { kpi } : {}) };
    if (Object.keys(n).length) out[id] = n;
  }
  return out;
}

// ---- Một lần sửa ----
/** null = bỏ số riêng, về mức chung của nhóm (coChe null = theo gợi ý). */
export type DatNguoi = { coChe?: MaCoChe | null; vanPhong?: MaVanPhong | null; luongCoBan?: number | null; phanTram?: number | null; moc?: Moc[] | null; kpi?: KpiLuong | null };
export type DatNhom = { luongCoBan?: number; moc?: Moc[]; kpi?: KpiLuong; thuViec?: [number, number] | null; phanTramThuViec?: number };
/** Mức của một văn phòng trong nhóm; null = bỏ, về mức chung của nhóm. */
export type DatVanPhong = { luongCoBan?: number | null; kpi?: KpiLuong | null };
export type SuaLuong =
  | { loai: 'nguoi'; id: string; dat: DatNguoi }
  | { loai: 've-chung'; id: string }
  | { loai: 'nhom'; ma: MaCoChe; dat: DatNhom }
  | { loai: 'van-phong'; ma: MaCoChe; vp: MaVanPhong; dat: DatVanPhong }
  /** Đặt một lần cho một hay nhiều team; phần không gửi thì từng team giữ nguyên, null = về mức chung. ten: tên team, máy chủ điền. */
  | { loai: 'team'; ids: string[]; dat: DatVanPhong; ten: Record<string, string> }
  | { loai: 'pos'; pos: string; duAn: (typeof DU_AN)[number] | null };

/** Kiểm một lần sửa gửi lên. `posIds`: mã POS có thật; `teams`: team đang có trên web. */
export function kiemSua(input: unknown, posIds: readonly string[], teams: readonly { id: string; name: string }[] = []): { sua?: SuaLuong; loi?: string } {
  const r = obj(input), loi = (t: string) => ({ loi: t });
  if (!r) return loi('Không có gì để lưu.');
  if (r.loai === 'pos') {
    if (typeof r.pos !== 'string' || !posIds.includes(r.pos)) return loi('POS không hợp lệ.');
    const duAn = r.duAn === null ? null : DU_AN.find((d) => d === r.duAn);
    return duAn === undefined ? loi('Dự án không hợp lệ.') : { sua: { loai: 'pos', pos: r.pos, duAn } };
  }
  if (r.loai === 'team') {
    const d = obj(r.dat), ids = Array.isArray(r.ids) ? [...new Set(r.ids)] : [];
    if (!d || !Object.keys(d).length || Object.keys(d).some((k) => k !== 'luongCoBan' && k !== 'kpi')) return loi('Không có gì để lưu.');
    const boHet = Object.values(d).every((v) => v === null), ten = Object.fromEntries(teams.map((t) => [t.id, t.name]));
    // Team đã xoá chỉ được bỏ mức cũ, không đặt mức mới.
    if (!ids.length || ids.length > MAX_TEAM || !ids.every((x): x is string => typeof x === 'string' && WEB_TEAM_ID.test(x) && (boHet || Object.hasOwn(ten, x)))) return loi('Team không hợp lệ.');
    const cb = d.luongCoBan === undefined || d.luongCoBan === null ? d.luongCoBan : tien(d.luongCoBan), kpi = d.kpi === undefined || d.kpi === null ? d.kpi : kiemKpi(d.kpi);
    if (d.luongCoBan !== null && cb === null) return loi('Lương cơ bản không hợp lệ.');
    if (d.kpi !== null && kpi === null) return loi('Mốc không hợp lệ: mỗi mốc một số khác nhau, phần trăm từ 0 tới 100.');
    return { sua: { loai: 'team', ids, dat: { ...(cb === undefined ? {} : { luongCoBan: cb }), ...(kpi === undefined ? {} : { kpi }) }, ten: Object.fromEntries(ids.filter((i) => Object.hasOwn(ten, i)).map((i) => [i, ten[i]])) } };
  }
  if (r.loai === 'nguoi' || r.loai === 've-chung') {
    if (typeof r.id !== 'string' || !maNguoiDung(r.id)) return loi('Mã người không hợp lệ.');
    if (r.loai === 've-chung') return { sua: { loai: 've-chung', id: r.id } };
  } else if ((r.loai !== 'nhom' && r.loai !== 'van-phong') || !laMa(r.ma)) return loi('Nhóm không hợp lệ.');
  if (r.loai === 'van-phong' && !laVp(r.vp)) return loi('Văn phòng không hợp lệ.');
  const d = obj(r.dat);
  if (!d || !Object.keys(d).length) return loi('Không có gì để lưu.');
  const dat: Record<string, unknown> = {}, boDuoc = r.loai === 'nguoi', noi = r.loai === 'van-phong';
  for (const [k, v] of Object.entries(d)) {
    if (noi && k !== 'luongCoBan' && k !== 'kpi') return loi('Phần sửa không hợp lệ.');
    if (v === null && (boDuoc || noi || k === 'thuViec')) { dat[k] = null; continue; }
    if (k === 'luongCoBan') { const n = tien(v); if (n === null) return loi('Lương cơ bản không hợp lệ.'); dat[k] = n; }
    else if (k === 'moc') { const m = kiemMoc(v); if (!m) return loi('Mốc không hợp lệ: mỗi mốc một số khác nhau, phần trăm từ 0 tới 100.'); dat[k] = m; }
    else if (k === 'kpi') { const m = kiemKpi(v); if (!m) return loi('Mức KPI không hợp lệ: mức đầu từ 0%, mỗi mức một số khác nhau.'); dat[k] = m; }
    else if (k === 'phanTram' && boDuoc) { const n = phan(v); if (n === null) return loi('Phần trăm phải từ 0 tới 100.'); dat[k] = n; }
    else if (k === 'coChe' && boDuoc) { if (!laMa(v)) return loi('Nhóm không hợp lệ.'); dat[k] = v; }
    else if (k === 'vanPhong' && boDuoc) { if (!laVp(v)) return loi('Văn phòng không hợp lệ.'); dat[k] = v; }
    else if (k === 'phanTramThuViec' && !boDuoc) { const n = phan(v); if (n === null) return loi('Phần trăm thử việc phải từ 0 tới 100.'); dat[k] = n; }
    else if (k === 'thuViec' && !boDuoc) {
      const a = Array.isArray(v) ? tien(v[0]) : null, b = Array.isArray(v) ? tien(v[1]) : null;
      if (a === null || b === null) return loi('Mốc thử việc không hợp lệ.');
      dat[k] = [a, b];
    } else return loi('Phần sửa không hợp lệ.');
  }
  if (noi) return { sua: { loai: 'van-phong', ma: r.ma as MaCoChe, vp: r.vp as MaVanPhong, dat: dat as DatVanPhong } };
  return { sua: r.loai === 'nguoi' ? { loai: 'nguoi', id: r.id as string, dat: dat as DatNguoi } : { loai: 'nhom', ma: r.ma as MaCoChe, dat: dat as DatNhom } };
}

/** Đổi phần được gửi của một nơi; null = bỏ phần đó. */
function doiMucNoi<T extends MucTeam>(cu: T | undefined, { luongCoBan, kpi }: DatVanPhong): MucTeam {
  const muc: MucTeam = { ...cu };
  if (luongCoBan === null) delete muc.luongCoBan; else if (luongCoBan !== undefined) muc.luongCoBan = luongCoBan;
  if (kpi === null) delete muc.kpiLuong; else if (kpi) muc.kpiLuong = kpi;
  return muc;
}
/** Áp một lần sửa vào nội dung một bản; không đổi bản gốc truyền vào. */
export function apSua(nd: NoiDungLuong, sua: SuaLuong): NoiDungLuong {
  if (sua.loai === 'pos') {
    const posDuAn = Object.fromEntries(DU_AN.map((d) => [d, nd.posDuAn[d].filter((p) => p !== sua.pos)])) as PosDuAn;
    if (sua.duAn) posDuAn[sua.duAn].push(sua.pos);
    return { ...nd, posDuAn };
  }
  if (sua.loai === 'team') {
    const team: TeamMuc = { ...nd.team };
    for (const id of sua.ids) {
      const { ten: _ten, ...muc } = doiMucNoi(team[id], sua.dat);
      delete team[id];
      if (Object.keys(muc).length) team[id] = { ...muc, ...(sua.ten[id] ?? nd.team?.[id]?.ten ? { ten: sua.ten[id] ?? nd.team?.[id]?.ten } : {}) };
    }
    const { team: _cu, ...con } = nd;
    return Object.keys(team).length ? { ...con, team } : con;
  }
  const thayNhom = (moi: CoChe): NoiDungLuong => ({ ...nd, coChe: [...nd.coChe.filter((c) => c.id !== moi.id), moi].sort((a, b) => MA_CO_CHE.indexOf(a.id) - MA_CO_CHE.indexOf(b.id)) });
  if (sua.loai === 'van-phong') {
    const { vanPhong, ...nhom } = nd.coChe.find((c) => c.id === sua.ma) ?? coCheTrong(sua.ma), muc = doiMucNoi(vanPhong?.[sua.vp], sua.dat);
    const moi = kiemMucVanPhong({ ...vanPhong, [sua.vp]: muc });
    return thayNhom(moi ? { ...nhom, vanPhong: moi } : nhom);
  }
  if (sua.loai === 'nhom') {
    const cu = nd.coChe.find((c) => c.id === sua.ma) ?? coCheTrong(sua.ma), { moc, kpi, ...con } = sua.dat;
    const moi: CoChe = { ...cu, ...con, ...(moc ? { bac: bacTuMoc(moc) } : {}), ...(kpi ? { kpiLuong: kpi } : {}) };
    return thayNhom(moi);
  }
  const cu = nd.nguoi[sua.id] ?? {}, nguoi = { ...nd.nguoi };
  let moi: RiengNguoi;
  if (sua.loai === 've-chung') moi = { ...(cu.coChe ? { coChe: cu.coChe } : {}), ...(cu.vanPhong ? { vanPhong: cu.vanPhong } : {}) };
  else {
    const gop: Record<string, unknown> = { ...cu, ...sua.dat };
    // Mốc riêng và "một % cho mọi doanh số" thay nhau, không để cả hai.
    if (sua.dat.moc) delete gop.phanTram;
    if (typeof sua.dat.phanTram === 'number') delete gop.moc;
    moi = Object.fromEntries(Object.entries(gop).filter(([, v]) => v !== null && v !== undefined)) as RiengNguoi;
  }
  if (Object.keys(moi).length) nguoi[sua.id] = moi; else delete nguoi[sua.id];
  return { ...nd, nguoi };
}

// ---- Câu lịch sử: từ số nào sang số nào ----
const so = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 3 });
const pt = (n: number) => `${so(n)}%`;
export const TEN_KPI = (xet: KpiXet, boPhan: BoPhanLuong) => ({ 'doanh-so': 'doanh số', 'ti-le': boPhan === 'cskh' ? 'tỉ lệ tự upsell' : 'tỉ lệ chốt', 'so-don': 'số đơn chốt', tien: 'mốc doanh số', khong: 'không xét' })[xet];

/** So hai danh sách theo khoá "từ": đổi mốc, đổi số, thêm, xoá. */
function soMoc<T extends { tu: number }>(cu: T[], moi: T[], tenTu: (n: number) => string, doi: (a: T, b: T) => string[], ta: (m: T) => string): string[] {
  const mat = cu.filter((a) => !moi.some((b) => b.tu === a.tu)), them = moi.filter((b) => !cu.some((a) => a.tu === b.tu));
  if (mat.length === 1 && them.length === 1) return [`mốc từ ${tenTu(mat[0].tu)} thành từ ${tenTu(them[0].tu)}`, ...doi(mat[0], them[0])];
  return [...mat.map((m) => `xoá mốc từ ${tenTu(m.tu)} (${ta(m)})`), ...them.map((m) => `thêm mốc từ ${tenTu(m.tu)} (${ta(m)})`),
    ...cu.flatMap((a) => { const b = moi.find((x) => x.tu === a.tu); return b ? doi(a, b) : []; })];
}
const soMocHoaHong = (a: Moc[], b: Moc[]) => soMoc(a, b, so, (x, y) => [
  ...(x.phanTram === y.phanTram ? [] : [`từ ${so(y.tu)} ăn ${pt(x.phanTram)} thành ${pt(y.phanTram)}`]),
  ...(x.thuong === y.thuong ? [] : [`thưởng mốc từ ${so(y.tu)}: ${so(x.thuong)} thành ${so(y.thuong)}`]),
], (m) => `ăn ${pt(m.phanTram)}${m.thuong ? `, thưởng ${so(m.thuong)}` : ''}`);
/** Mốc tiền thành chữ: "từ 80 triệu nhận 80%, dưới 80 triệu nhận 3.000.000"; mức sàn: "đủ lương từ 80 triệu, dưới đó theo tỷ lệ đạt". */
export const chuMocTien = (k: KpiLuong) => sanCua(k) ? `đủ lương từ ${so(sanCua(k)! / 1e6)} triệu, dưới đó theo tỷ lệ đạt${k.toiThieu ? `, tối thiểu ${so(k.toiThieu)}` : ''}` : [...k.moc].reverse().map((m, i, l) => `${m.tu ? `từ ${so(m.tu / 1e6)} triệu` : l[i - 1] ? `dưới ${so(l[i - 1].tu / 1e6)} triệu` : 'mọi doanh số'} nhận ${m.tien === undefined ? pt(m.nhan) : so(m.tien)}`).join(', ');
const taKpi = (k: KpiLuong, bp: BoPhanLuong | null) => (k.xet === 'tien' ? chuMocTien(k) : k.xet === 'khong' ? 'luôn nhận đủ' : `theo KPI ${bp ? TEN_KPI(k.xet, bp) : 'cũ'}`);
const soKpi = (a: KpiLuong, b: KpiLuong, bp: BoPhanLuong) => a.xet === 'tien' || b.xet === 'tien' ? (taKpi(a, bp) === taKpi(b, bp) ? [] : [`mốc lương cơ bản: ${taKpi(a, bp)} thành ${taKpi(b, bp)}`]) : [
  ...(a.xet === b.xet ? [] : [`KPI để xét lương cơ bản: ${TEN_KPI(a.xet, bp)} thành ${TEN_KPI(b.xet, bp)}`]),
  ...soMoc(a.moc, b.moc, (n) => `${pt(n)} KPI`, (x, y) => (x.nhan === y.nhan ? [] : [`đạt từ ${pt(y.tu)} KPI nhận ${pt(x.nhan)} thành ${pt(y.nhan)} lương cơ bản`]), (m) => `nhận ${pt(m.nhan)} lương cơ bản`),
];

/** Câu ghi lịch sử của một lần sửa (chỉ chủ hệ thống xem). `nhomCua`, `vpCua`: nhóm và văn phòng đang áp của người đó; không đổi gì thì chuỗi rỗng. */
export function cauLichSu(nd: NoiDungLuong, sua: SuaLuong, ten: { nguoi: (id: string) => string; pos: (id: string) => string }, nhomCua: MaCoChe | null, vpCua: MaVanPhong | null = null, teamCua: string | null = null): string {
  const tenNhom = (m: MaCoChe) => nd.coChe.find((c) => c.id === m)?.ten ?? TEN_CO_CHE[m];
  const sau = apSua(nd, sua), kq: string[] = [];
  if (sua.loai === 'pos') {
    const cu = DU_AN.find((d) => nd.posDuAn[d].includes(sua.pos)) ?? null, t = (d: typeof cu) => (d ? TEN_DU_AN[d] : 'không dự án nào');
    return cu === sua.duAn ? '' : `POS ${ten.pos(sua.pos)}: ${t(cu)} thành ${t(sua.duAn)}`;
  }
  if (sua.loai === 'team') return sua.ids.map((id) => {
    const a = nd.team?.[id], b = sau.team?.[id], doi: string[] = [], chung = 'theo mức chung';
    const cb = (m: MucTeam | undefined) => (m?.luongCoBan === undefined ? chung : so(m.luongCoBan)), moc = (m: MucTeam | undefined) => (m?.kpiLuong ? taKpi(m.kpiLuong, null) : chung);
    if (cb(a) !== cb(b)) doi.push(`lương cơ bản ${cb(a)} thành ${cb(b)}`);
    if (JSON.stringify(a?.kpiLuong) !== JSON.stringify(b?.kpiLuong)) doi.push(`mốc: ${moc(a)} thành ${moc(b)}`);
    return doi.length ? `${sua.ten[id] ?? a?.ten ?? 'Team đã xoá'}: ${doi.join('; ')}` : '';
  }).filter(Boolean).join('. ');
  if (sua.loai === 'nhom') {
    const a = nd.coChe.find((c) => c.id === sua.ma) ?? coCheTrong(sua.ma), b = sau.coChe.find((c) => c.id === sua.ma)!;
    if ((a.luongCoBan ?? 0) !== (b.luongCoBan ?? 0)) kq.push(`lương cơ bản ${so(a.luongCoBan ?? 0)} thành ${so(b.luongCoBan ?? 0)}`);
    kq.push(...soKpi(a.kpiLuong ?? KPI_KHONG_XET, b.kpiLuong ?? KPI_KHONG_XET, a.boPhan), ...soMocHoaHong(mocTuBac(a.bac), mocTuBac(b.bac)));
    const tv = (c: CoChe) => (c.thuViec ? `${so(c.thuViec[0])} và ${so(c.thuViec[1])}` : 'không có');
    if (tv(a) !== tv(b)) kq.push(`mốc thử việc ${tv(a)} thành ${tv(b)}`);
    if (a.phanTramThuViec !== b.phanTramThuViec) kq.push(`thử việc ăn ${pt(a.phanTramThuViec)} thành ${pt(b.phanTramThuViec)}`);
    return kq.length ? `Nhóm ${tenNhom(sua.ma)}: ${kq.join('; ')}` : '';
  }
  if (sua.loai === 'van-phong') {
    const nhom = (n: NoiDungLuong) => n.coChe.find((c) => c.id === sua.ma) ?? coCheTrong(sua.ma), a = nhom(nd), b = nhom(sau), x = a.vanPhong?.[sua.vp], y = b.vanPhong?.[sua.vp];
    const chung = ' (theo mức chung của nhóm)', cb = (v: number | undefined, c: CoChe) => (v === undefined ? `${so(c.luongCoBan ?? 0)}${chung}` : so(v));
    if (x?.luongCoBan !== y?.luongCoBan) kq.push(`lương cơ bản ${cb(x?.luongCoBan, a)} thành ${cb(y?.luongCoBan, b)}`);
    kq.push(...soKpi(x?.kpiLuong ?? a.kpiLuong ?? KPI_KHONG_XET, y?.kpiLuong ?? b.kpiLuong ?? KPI_KHONG_XET, a.boPhan));
    if (!!x?.kpiLuong !== !!y?.kpiLuong) kq.push(y?.kpiLuong ? 'đặt mức theo KPI riêng cho văn phòng' : 'mức theo KPI về mức chung của nhóm');
    return kq.length ? `Nhóm ${tenNhom(sua.ma)}, văn phòng ${TEN_VAN_PHONG[sua.vp]}: ${kq.join('; ')}` : '';
  }
  const ra = nd.nguoi[sua.id], rb = sau.nguoi[sua.id];
  if (sua.loai === 've-chung') return coRieng(ra) ? `${ten.nguoi(sua.id)}: về mức chung của nhóm` : '';
  if (ra?.coChe !== rb?.coChe) kq.push(`nhóm ${ra?.coChe ? tenNhom(ra.coChe) : 'theo gợi ý'} thành ${rb?.coChe ? tenNhom(rb.coChe) : 'theo gợi ý'}`);
  const noi = (v: MaVanPhong | undefined) => (v ? TEN_VAN_PHONG[v] : 'chưa rõ');
  if (ra?.vanPhong !== rb?.vanPhong) kq.push(`văn phòng ${noi(ra?.vanPhong)} thành ${noi(rb?.vanPhong)}`);
  const tm = teamCua ? nd.team?.[teamCua] : undefined, a = mucCuaNguoi(nd, nhomCua, ra, vpCua, tm), b = mucCuaNguoi(sau, nhomCua, rb, vpCua, tm), bp = nhomCua ? BO_PHAN_CO_CHE[nhomCua] : 'sale';
  if (a.luongCoBan !== b.luongCoBan) kq.push(`lương cơ bản ${so(a.luongCoBan)} thành ${so(b.luongCoBan)}`);
  kq.push(...soKpi(a.kpi, b.kpi, bp));
  const pa = ra?.phanTram, pb = rb?.phanTram;
  if (pa !== pb) kq.push(`một mức cho mọi doanh số ${pa === undefined ? 'không có' : pt(pa)} thành ${pb === undefined ? 'theo mốc' : pt(pb)}`);
  kq.push(...soMocHoaHong(a.moc, b.moc));
  return kq.length ? `${ten.nguoi(sua.id)}: ${kq.join('; ')}` : '';
}
