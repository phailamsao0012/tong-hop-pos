// Mức lương từng nhóm và từng người (mục Lương kiểu "Bảng sửa ngay", anh Vũ chọn 28/12/2026). Hàm thuần: không SQL, không React.
//   - Hoa hồng đặt bằng MỐC: chỉ có "từ doanh số", mốc sau bắt đầu thì mốc trước hết. Khoảng hở giữa hai bậc cũ là mốc 0%.
//   - Mỗi người theo mức chung của nhóm (8 cơ chế); số nào đặt riêng thì thay số của nhóm.
//   - Lương cơ bản theo KPI: đạt từ X% KPI thì nhận Y% lương cơ bản; chưa có KPI thì nhận đủ.
// Repo công khai: không ghi số lương, mốc thật ở đây.
import {
  BO_PHAN_CO_CHE, DU_AN, KPI_XET, MA_CO_CHE, TEN_CO_CHE, TEN_DU_AN, TEN_VAN_PHONG, VAN_PHONG,
  type BacHoaHong, type BoPhanLuong, type CoChe, type KpiLuong, type KpiXet, type MaCoChe, type MaVanPhong, type MocKpi, type MucVanPhong, type PosDuAn,
} from '@/lib/luong/hoa-hong-rules';

/** Một mốc hoa hồng: doanh số từ `tu` trở lên (tới mốc kế) ăn `phanTram` % trên toàn bộ doanh số, thưởng thêm `thuong`. */
export type Moc = { tu: number; phanTram: number; thuong: number };
/** Phần đặt riêng của một người; trường nào không có thì theo nhóm. phanTram = một % cho mọi doanh số (kiểu "tỉ lệ riêng" 09/12/2026). */
export type RiengNguoi = { coChe?: MaCoChe; /** Văn phòng chọn tay, chỉ dùng khi hệ thống không biết người này ở đâu. */ vanPhong?: MaVanPhong; luongCoBan?: number; phanTram?: number; moc?: Moc[]; kpi?: KpiLuong };
export type NguoiRieng = Record<string, RiengNguoi>;
/** Nội dung cài đặt của một bản (một khoảng tháng). */
export type NoiDungLuong = { coChe: CoChe[]; posDuAn: PosDuAn; nguoi: NguoiRieng };

export const KPI_KHONG_XET: KpiLuong = { xet: 'khong', moc: [{ tu: 0, nhan: 100 }] };
export const MAX_MOC = 45, MAX_NGUOI = 2000;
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

/** Mức đang áp cho một người: phần riêng, rồi (lương cơ bản, mức KPI) mức của văn phòng `vp`, rồi mức chung của nhóm `ma`. */
export function mucCuaNguoi(nd: Pick<NoiDungLuong, 'coChe'>, ma: MaCoChe | null, rieng: RiengNguoi | undefined, vp: MaVanPhong | null = null) {
  const nhom = ma ? nd.coChe.find((c) => c.id === ma) ?? null : null;
  const noi = vp ? nhom?.vanPhong?.[vp] : undefined;
  const moc = rieng?.moc ?? mocTuBac(nhom?.bac ?? []);
  const coChe: CoChe | null = ma && (nhom || rieng?.moc || rieng?.phanTram !== undefined) ? { ...(nhom ?? coCheTrong(ma)), bac: bacTuMoc(moc) } : null;
  return {
    coChe, moc,
    luongCoBan: rieng?.luongCoBan ?? noi?.luongCoBan ?? nhom?.luongCoBan ?? 0,
    kpi: rieng?.kpi ?? noi?.kpiLuong ?? nhom?.kpiLuong ?? KPI_KHONG_XET,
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
};
/** Lương cơ bản được nhận sau khi xét KPI. */
export function tinhLuongCoBan(du: number, kpi: KpiLuong, so: SoKpi | null): KetQuaCoBan {
  const day = { du, nhan: 100, tien: du, xet: kpi.xet, thieuKpi: false, dat: null, so: null, moc: null, ke: null };
  if (kpi.xet === 'khong' || !kpi.moc.length) return day;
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
/** Mức theo văn phòng của một nhóm; chỗ hỏng thì null, không có mức nào thì undefined. */
export function kiemMucVanPhong(input: unknown): CoChe['vanPhong'] | null {
  if (input === undefined || input === null) return undefined;
  const r = obj(input), out: NonNullable<CoChe['vanPhong']> = {};
  if (!r) return null;
  for (const [k, v] of Object.entries(r)) {
    const m = obj(v), cb = m?.luongCoBan === undefined ? undefined : tien(m.luongCoBan), kpi = m?.kpiLuong === undefined ? undefined : kiemKpi(m.kpiLuong);
    if (!laVp(k) || !m || cb === null || kpi === null) return null;
    if (cb !== undefined || kpi) out[k] = { ...(cb === undefined ? {} : { luongCoBan: cb }), ...(kpi ? { kpiLuong: kpi } : {}) };
  }
  return Object.keys(out).length ? out : undefined;
}
const maNguoiDung = (id: string) => !!id && id.length <= 100 && !Array.from(id).some((ch) => ch.charCodeAt(0) < 32) && id !== '__proto__';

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
  | { loai: 'pos'; pos: string; duAn: (typeof DU_AN)[number] | null };

/** Kiểm một lần sửa gửi lên. `posIds`: mã POS có thật. */
export function kiemSua(input: unknown, posIds: readonly string[]): { sua?: SuaLuong; loi?: string } {
  const r = obj(input), loi = (t: string) => ({ loi: t });
  if (!r) return loi('Không có gì để lưu.');
  if (r.loai === 'pos') {
    if (typeof r.pos !== 'string' || !posIds.includes(r.pos)) return loi('POS không hợp lệ.');
    const duAn = r.duAn === null ? null : DU_AN.find((d) => d === r.duAn);
    return duAn === undefined ? loi('Dự án không hợp lệ.') : { sua: { loai: 'pos', pos: r.pos, duAn } };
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

/** Áp một lần sửa vào nội dung một bản; không đổi bản gốc truyền vào. */
export function apSua(nd: NoiDungLuong, sua: SuaLuong): NoiDungLuong {
  if (sua.loai === 'pos') {
    const posDuAn = Object.fromEntries(DU_AN.map((d) => [d, nd.posDuAn[d].filter((p) => p !== sua.pos)])) as PosDuAn;
    if (sua.duAn) posDuAn[sua.duAn].push(sua.pos);
    return { ...nd, posDuAn };
  }
  const thayNhom = (moi: CoChe): NoiDungLuong => ({ ...nd, coChe: [...nd.coChe.filter((c) => c.id !== moi.id), moi].sort((a, b) => MA_CO_CHE.indexOf(a.id) - MA_CO_CHE.indexOf(b.id)) });
  if (sua.loai === 'van-phong') {
    const { vanPhong, ...nhom } = nd.coChe.find((c) => c.id === sua.ma) ?? coCheTrong(sua.ma), muc: MucVanPhong = { ...vanPhong?.[sua.vp] }, { luongCoBan, kpi } = sua.dat;
    if (luongCoBan === null) delete muc.luongCoBan; else if (luongCoBan !== undefined) muc.luongCoBan = luongCoBan;
    if (kpi === null) delete muc.kpiLuong; else if (kpi) muc.kpiLuong = kpi;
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
export const TEN_KPI = (xet: KpiXet, boPhan: BoPhanLuong) => ({ 'doanh-so': 'doanh số', 'ti-le': boPhan === 'cskh' ? 'tỉ lệ tự upsell' : 'tỉ lệ chốt', 'so-don': 'số đơn chốt', khong: 'không xét' })[xet];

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
const soKpi = (a: KpiLuong, b: KpiLuong, bp: BoPhanLuong) => [
  ...(a.xet === b.xet ? [] : [`KPI để xét lương cơ bản: ${TEN_KPI(a.xet, bp)} thành ${TEN_KPI(b.xet, bp)}`]),
  ...soMoc(a.moc, b.moc, (n) => `${pt(n)} KPI`, (x, y) => (x.nhan === y.nhan ? [] : [`đạt từ ${pt(y.tu)} KPI nhận ${pt(x.nhan)} thành ${pt(y.nhan)} lương cơ bản`]), (m) => `nhận ${pt(m.nhan)} lương cơ bản`),
];

/** Câu ghi lịch sử của một lần sửa (chỉ chủ hệ thống xem). `nhomCua`, `vpCua`: nhóm và văn phòng đang áp của người đó; không đổi gì thì chuỗi rỗng. */
export function cauLichSu(nd: NoiDungLuong, sua: SuaLuong, ten: { nguoi: (id: string) => string; pos: (id: string) => string }, nhomCua: MaCoChe | null, vpCua: MaVanPhong | null = null): string {
  const tenNhom = (m: MaCoChe) => nd.coChe.find((c) => c.id === m)?.ten ?? TEN_CO_CHE[m];
  const sau = apSua(nd, sua), kq: string[] = [];
  if (sua.loai === 'pos') {
    const cu = DU_AN.find((d) => nd.posDuAn[d].includes(sua.pos)) ?? null, t = (d: typeof cu) => (d ? TEN_DU_AN[d] : 'không dự án nào');
    return cu === sua.duAn ? '' : `POS ${ten.pos(sua.pos)}: ${t(cu)} thành ${t(sua.duAn)}`;
  }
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
  const a = mucCuaNguoi(nd, nhomCua, ra, vpCua), b = mucCuaNguoi(sau, nhomCua, rb, vpCua), bp = nhomCua ? BO_PHAN_CO_CHE[nhomCua] : 'sale';
  if (a.luongCoBan !== b.luongCoBan) kq.push(`lương cơ bản ${so(a.luongCoBan)} thành ${so(b.luongCoBan)}`);
  kq.push(...soKpi(a.kpi, b.kpi, bp));
  const pa = ra?.phanTram, pb = rb?.phanTram;
  if (pa !== pb) kq.push(`một mức cho mọi doanh số ${pa === undefined ? 'không có' : pt(pa)} thành ${pb === undefined ? 'theo mốc' : pt(pb)}`);
  kq.push(...soMocHoaHong(a.moc, b.moc));
  return kq.length ? `${ten.nguoi(sua.id)}: ${kq.join('; ')}` : '';
}
