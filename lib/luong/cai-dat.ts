// Cài đặt cơ chế hoa hồng (mục Lương, anh Vũ duyệt 30/11/2026; theo dự án từ 06/12/2026). Lưu ở app_settings, KHÔNG ghi vào repo:
//   luong_co_che_v1     = { coChe: CoChe[] (8 mã theo dự án), posDuAn: { mycos, ga, lon, thuy-san: mã POS[] }, chepTu?: { mã: tên cũ }, capNhat: { luc, boi } | null }
//   luong_gan_co_che_v1 = { [mã người POS]: mã cơ chế } (gán tay kiểu cũ; chỉ đọc khi bản lưu chưa có `nguoi`)
// Từ 28/12/2026 (Lương kiểu "Bảng sửa ngay") mỗi bản lưu gồm thêm luongCoBan, kpiLuong của nhóm và `nguoi` (phần riêng từng người, gồm cả
// nhóm gán tay), nên mọi số của một tháng nằm trọn trong bản của tháng đó. Sửa từng việc qua suaLuong; lịch sử ở luong_lich_su_v1.
// Bản lưu cũ (4 cơ chế theo vùng, posNhomGaMycos, teamNhomGaMycos) chuyển lúc đọc (chuyenBanCu), chỉ ghi lại khi chủ hệ thống bấm Lưu.
// Chỉ chủ hệ thống đọc / sửa (route app/api/luong/cai-dat). Mỗi lần lưu ghi ai sửa, lúc nào vào chính bản cài đặt và nhật ký audit_log.
import { POS } from '@/lib/shared/report-model';
import { WEB_TEAMS_KEY, parseWebTeams, type WebTeam } from '@/lib/teams/web-teams';
import { LUONG_THANG_KEY, banChoThang, docPhienBan, lichSuHien, luuBan, veBanTruoc, type LichSuSua, type PhienBanLuu, type TiLeRieng } from '@/lib/luong/phien-ban';
import { LUONG_LICH_SU_KEY, docLichSu, lichSuChu, luiLanCuoi, themLichSu, xepBan, type Ban, type DongLichSu } from '@/lib/luong/lich-su';
import { apSua, cauLichSu, docNguoi, docTeam, kiemKpi, kiemMucVanPhong, type NguoiRieng, type NoiDungLuong, type SuaLuong, type TeamMuc } from '@/lib/luong/muc-luong';
import { BO_PHAN_CO_CHE, DU_AN, MA_CO_CHE, POS_DU_AN_TRONG, TEN_CO_CHE, TEN_DU_AN, type BacHoaHong, type BoPhanLuong, type CoChe, type KpiLuong, type MaCoChe, type MaVanPhong, type PosDuAn } from '@/lib/luong/hoa-hong-rules';

export const LUONG_CO_CHE_KEY = 'luong_co_che_v1';
export const LUONG_GAN_KEY = 'luong_gan_co_che_v1';

/** Phần được lưu. */
export type CaiDatLuu = { coChe: CoChe[]; posDuAn: PosDuAn };
/** Phần đọc ra: thêm nhãn chuyển từ bản cũ (giữ qua lần Lưu tới khi sửa số của chính cơ chế đó, giuNhanChep) và ai sửa lần cuối.
 *  chepTu: cơ chế mới chép bậc từ cơ chế cũ nào (tên cũ). posGaMycosCu: POS nhóm Gà và Mycos cũ chưa tách được sang Gà hay Mycos. */
export type CaiDatLuong = CaiDatLuu & { chepTu: Partial<Record<MaCoChe, string>>; posGaMycosCu: string[]; capNhat: { luc: string; boi: string } | null;
  /** Phần riêng từng người trong bản lưu; null = bản lưu trước 28/12/2026 (lấy từ tỉ lệ riêng và gán tay cũ). */ nguoi: NguoiRieng | null;
  /** Mức theo team (30/12/2026); không có = chưa đặt. */ team?: TeamMuc };
export type GanCoChe = Record<string, MaCoChe>;

export const CAI_DAT_TRONG: CaiDatLuong = { coChe: [], posDuAn: POS_DU_AN_TRONG, chepTu: {}, posGaMycosCu: [], capNhat: null, nguoi: null };

const MAX_BAC = 50, MAX_GAN = 2000, MAX_TIEN = 1e13;
const laMa = (v: unknown): v is MaCoChe => typeof v === 'string' && (MA_CO_CHE as readonly string[]).includes(v);
const tien = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= MAX_TIEN ? Math.round(v) : null;
const phanTram = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100 ? Math.round(v * 1000) / 1000 : null;
const ten = (v: unknown) => typeof v === 'string' && v.trim() && v.trim().length <= 80 ? v.trim() : null;

function kiemBac(input: unknown, tenCoChe: string): { bac?: BacHoaHong[]; loi?: string } {
  if (!Array.isArray(input) || input.length > MAX_BAC) return { loi: `${tenCoChe}: tối đa ${MAX_BAC} bậc.` };
  const bac: BacHoaHong[] = [];
  for (const [i, x] of input.entries()) {
    const r = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
    const khongCoDen = r.den === null || r.den === undefined || r.den === '';
    const tu = tien(r.tu), den = khongCoDen ? null : tien(r.den);
    const pt = phanTram(r.phanTram), th = tien(r.thuong ?? 0);
    if (tu === null || (!khongCoDen && den === null) || pt === null || th === null) return { loi: `${tenCoChe}, bậc ${i + 1}: số không hợp lệ.` };
    if (den !== null && den <= tu) return { loi: `${tenCoChe}, bậc ${i + 1}: mốc "đến" phải lớn hơn mốc "từ".` };
    bac.push({ tu, den, ...(r.tuLoaiTru === true ? { tuLoaiTru: true } : {}), phanTram: pt, thuong: th });
  }
  bac.sort((a, b) => a.tu - b.tu);
  for (let i = 1; i < bac.length; i++) {
    const truoc = bac[i - 1];
    if (truoc.den === null || bac[i].tu < truoc.den) return { loi: `${tenCoChe}: bậc ${i} và bậc ${i + 1} chồng nhau.` };
  }
  return { bac };
}

type MotCoChe<M extends string> = { id: M; ten: string; boPhan: BoPhanLuong; kpi: number; thuViec: [number, number] | null; phanTramThuViec: number; bac: BacHoaHong[]; luongCoBan?: number; kpiLuong?: KpiLuong; vanPhong?: CoChe['vanPhong'] };
/** Kiểm một cơ chế (dùng chung cho bản mới và bản cũ khi chuyển). */
function kiemMotCoChe<M extends string>(x: unknown, boPhanCua: Record<M, BoPhanLuong>): { c?: MotCoChe<M>; loi?: string } {
  const c = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  const rawId = c.id, id = typeof rawId === 'string' && Object.hasOwn(boPhanCua, rawId) ? (rawId as M) : null;
  if (!id) return { loi: 'Mã cơ chế không hợp lệ.' };
  const tenCoChe = ten(c.ten);
  if (!tenCoChe) return { loi: 'Tên cơ chế không hợp lệ.' };
  const rawBoPhan = c.boPhan, boPhan = rawBoPhan === 'sale' || rawBoPhan === 'cskh' ? rawBoPhan : null;
  if (!boPhan || boPhan !== boPhanCua[id]) return { loi: `${tenCoChe}: bộ phận không khớp cơ chế (cơ chế này cho ${boPhanCua[id] === 'sale' ? 'Sale' : 'CSKH'}).` };
  const kpi = tien(c.kpi ?? 0), ptThuViec = phanTram(c.phanTramThuViec ?? 0);
  if (kpi === null || ptThuViec === null) return { loi: `${tenCoChe}: KPI hoặc phần trăm thử việc không hợp lệ.` };
  let thuViec: [number, number] | null = null;
  if (c.thuViec !== null && c.thuViec !== undefined) {
    const m1 = Array.isArray(c.thuViec) ? tien(c.thuViec[0]) : null, m2 = Array.isArray(c.thuViec) ? tien(c.thuViec[1]) : null;
    if (m1 === null || m2 === null) return { loi: `${tenCoChe}: mốc thử việc không hợp lệ.` };
    thuViec = [m1, m2];
  }
  const b = kiemBac(c.bac, tenCoChe);
  if (!b.bac) return { loi: b.loi };
  const luongCoBan = c.luongCoBan === undefined ? undefined : tien(c.luongCoBan), kpiLuong = c.kpiLuong === undefined ? undefined : kiemKpi(c.kpiLuong);
  if (luongCoBan === null || kpiLuong === null) return { loi: `${tenCoChe}: lương cơ bản hoặc mức KPI không hợp lệ.` };
  const vanPhong = kiemMucVanPhong(c.vanPhong);
  if (vanPhong === null) return { loi: `${tenCoChe}: mức theo văn phòng không hợp lệ.` };
  return { c: { id, ten: tenCoChe, boPhan, kpi, thuViec, phanTramThuViec: ptThuViec, bac: b.bac, ...(luongCoBan === undefined ? {} : { luongCoBan }), ...(kpiLuong ? { kpiLuong } : {}), ...(vanPhong ? { vanPhong } : {}) } };
}

const posTen = (id: string) => POS.find((p) => p.id === id)?.name ?? id;

/** POS theo dự án: mỗi dự án một danh sách mã POS có thật; một POS chỉ thuộc một dự án. */
function kiemPosDuAn(input: unknown): { posDuAn?: PosDuAn; loi?: string } {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { loi: 'POS theo dự án không hợp lệ.' };
  const r = input as Record<string, unknown>, posAll = POS.map((p) => p.id) as string[];
  const out: PosDuAn = { ...POS_DU_AN_TRONG }, cua = new Map<string, string>();
  for (const d of DU_AN) {
    const list = r[d] ?? [];
    if (!Array.isArray(list) || list.some((p) => typeof p !== 'string' || !posAll.includes(p))) return { loi: `POS của dự án ${TEN_DU_AN[d]} không hợp lệ.` };
    const uniq = [...new Set(list as string[])];
    for (const p of uniq) {
      const da = cua.get(p);
      if (da) return { loi: `POS ${posTen(p)} đang ở cả dự án ${da} và ${TEN_DU_AN[d]}; một POS chỉ thuộc một dự án.` };
      cua.set(p, TEN_DU_AN[d]);
    }
    out[d] = uniq;
  }
  return { posDuAn: out };
}

/** Kiểm dữ liệu gửi lên từ trang Cài đặt (bản 8 cơ chế theo dự án). Trả bản đã làm sạch hoặc câu lỗi tiếng Việt. */
export function kiemCaiDat(input: unknown): { caiDat?: CaiDatLuu; loi?: string } {
  const r = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  if (!Array.isArray(r.coChe) || r.coChe.length > MA_CO_CHE.length) return { loi: 'Danh sách cơ chế không hợp lệ.' };
  const coChe: CoChe[] = [], da = new Set<string>();
  for (const x of r.coChe) {
    const k = kiemMotCoChe<MaCoChe>(x, BO_PHAN_CO_CHE);
    if (!k.c) return { loi: k.loi };
    if (da.has(k.c.id)) return { loi: 'Mã cơ chế không hợp lệ.' };
    da.add(k.c.id);
    coChe.push(k.c);
  }
  coChe.sort((a, b) => MA_CO_CHE.indexOf(a.id) - MA_CO_CHE.indexOf(b.id));
  const p = kiemPosDuAn(r.posDuAn);
  if (!p.posDuAn) return { loi: p.loi };
  return { caiDat: { coChe, posDuAn: p.posDuAn } };
}

/** Bốn cơ chế cũ (30/11/2026 tới 06/12/2026), chỉ để chuyển bản lưu cũ. */
const BO_PHAN_CU = { 'cskh-ga-mycos': 'cskh', 'cskh-tn': 'cskh', 'sale-tn': 'sale', sale: 'sale' } as const satisfies Record<string, BoPhanLuong>;
type MaCu = keyof typeof BO_PHAN_CU;
/** Bậc ban đầu của 8 cơ chế mới chép từ cơ chế cũ nào (plan 06/12/2026 mục 5). Sale Thái Nguyên cũ bỏ. */
const CHEP_TU: Record<MaCoChe, MaCu> = {
  'sale-mycos': 'sale', 'cskh-mycos': 'cskh-ga-mycos', 'sale-ga': 'sale', 'cskh-ga': 'cskh-ga-mycos',
  'sale-lon': 'sale', 'cskh-lon': 'cskh-tn', 'sale-thuy-san': 'sale', 'cskh-thuy-san': 'cskh-tn',
};

/** Bản lưu cũ → 8 cơ chế: chép bậc theo CHEP_TU, gắn nhãn "chép từ". POS nhóm Gà và Mycos cũ không tách được sang Gà hay Mycos
 *  (không đoán theo tên POS): để chủ hệ thống chọn, Cài đặt đánh dấu các POS đó. Bản cũ hỏng thì null. */
export function chuyenBanCu(v: Record<string, unknown>): Omit<CaiDatLuong, 'capNhat' | 'nguoi' | 'team'> | null {
  if (!Array.isArray(v.coChe)) return null;
  const cu = new Map<MaCu, MotCoChe<MaCu>>();
  for (const x of v.coChe) {
    const k = kiemMotCoChe<MaCu>(x, BO_PHAN_CU);
    if (!k.c) return null;
    cu.set(k.c.id, k.c);
  }
  const coChe: CoChe[] = [], chepTu: Partial<Record<MaCoChe, string>> = {};
  for (const id of MA_CO_CHE) {
    const goc = cu.get(CHEP_TU[id]);
    if (!goc) continue;
    coChe.push({ ...goc, id, ten: TEN_CO_CHE[id], boPhan: BO_PHAN_CO_CHE[id], bac: goc.bac.map((b) => ({ ...b })), thuViec: goc.thuViec ? [goc.thuViec[0], goc.thuViec[1]] : null });
    chepTu[id] = goc.ten;
  }
  const posAll = POS.map((p) => p.id) as string[];
  const posGaMycosCu = Array.isArray(v.posNhomGaMycos) ? [...new Set(v.posNhomGaMycos.filter((p): p is string => typeof p === 'string' && posAll.includes(p)))] : [];
  return { coChe, posDuAn: POS_DU_AN_TRONG, chepTu, posGaMycosCu };
}

/** Gán tay: { mã người POS: mã cơ chế }. Giá trị rỗng / null = bỏ gán (theo gợi ý). */
export function kiemGan(input: unknown): { gan?: GanCoChe; loi?: string } {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { loi: 'Danh sách gán cơ chế không hợp lệ.' };
  const entries = Object.entries(input as Record<string, unknown>);
  if (entries.length > MAX_GAN) return { loi: `Tối đa ${MAX_GAN} người.` };
  const gan: GanCoChe = {};
  for (const [id, v] of entries) {
    if (!id || id.length > 100 || Array.from(id).some((ch) => ch.charCodeAt(0) < 32)) return { loi: 'Mã người không hợp lệ.' };
    if (v === null || v === '') continue;
    if (!laMa(v)) return { loi: 'Mã cơ chế không hợp lệ.' };
    gan[id] = v;
  }
  return { gan };
}

/** Đọc bản đã lưu; hỏng hoặc chưa có thì trả bản trống (trang hiện "Chưa nhập bậc hoa hồng"). */
export function docCaiDat(value: string | null | undefined): CaiDatLuong {
  if (!value) return CAI_DAT_TRONG;
  try {
    const v = JSON.parse(value) as Record<string, unknown>;
    const cn = v.capNhat as { luc?: unknown; boi?: unknown } | null | undefined;
    const capNhat = cn && typeof cn.luc === 'string' && typeof cn.boi === 'string' ? { luc: cn.luc, boi: cn.boi } : null;
    // Bản lưu trước 06/12/2026 không có posDuAn: chuyển lúc đọc, không ghi lại.
    if (v.posDuAn === undefined) { const c = chuyenBanCu(v); return c ? { ...c, capNhat, nguoi: null } : CAI_DAT_TRONG; }
    const k = kiemCaiDat(v);
    if (!k.caiDat) return CAI_DAT_TRONG;
    const team = docTeam(v.team);
    return { ...k.caiDat, ...(team ? { team } : {}), chepTu: docChepTu(v.chepTu), posGaMycosCu: [], capNhat, nguoi: v.nguoi === undefined ? null : docNguoi(v.nguoi) };
  } catch { return CAI_DAT_TRONG; }
}
export function docGan(value: string | null | undefined): GanCoChe {
  if (!value) return {};
  try {
    // Gán tay cũ theo mã cơ chế đã bỏ (06/12/2026): bỏ qua, người đó quay về gợi ý tự động.
    const v = JSON.parse(value) as unknown;
    const con = v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).filter(([, m]) => laMa(m))) : v;
    return kiemGan(con).gan ?? {};
  } catch { return {}; }
}

/** Nhãn "chép từ" đã lưu: chỉ mã cơ chế hợp lệ, tên ngắn. */
function docChepTu(v: unknown): CaiDatLuong['chepTu'] {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  return Object.fromEntries(Object.entries(v).filter(([id, t]) => laMa(id) && ten(t) !== null).map(([id, t]) => [id, ten(t)!]));
}

const cungSo = (a: CoChe, b: CoChe) => a.kpi === b.kpi && JSON.stringify(a.thuViec) === JSON.stringify(b.thuViec) && JSON.stringify(a.bac) === JSON.stringify(b.bac);
/** Nhãn "chép từ" giữ qua lần Lưu (Đầu não 06/12/2026): cơ chế nào bậc, KPI, mốc thử việc vẫn y như lúc chép thì giữ nhãn;
 *  sửa số của chính cơ chế đó rồi Lưu mới mất nhãn. Lưu chỉ để chọn POS dự án không làm mất nhãn. */
export function giuNhanChep(truoc: CaiDatLuong, moi: CaiDatLuu): CaiDatLuong['chepTu'] {
  const cu = new Map(truoc.coChe.map((c) => [c.id, c]));
  const giu: CaiDatLuong['chepTu'] = {};
  for (const c of moi.coChe) {
    const nhan = truoc.chepTu[c.id], goc = cu.get(c.id);
    if (nhan && goc && cungSo(goc, c)) giu[c.id] = nhan;
  }
  return giu;
}

/** Phần đọc ra theo tháng (việc 1 plan 14 việc 09/12/2026): bản áp cho tháng, tỉ lệ riêng, bản đó áp từ tháng nào, lịch sử sửa. */
export type LuongTheoThang = { caiDat: CaiDatLuong; nguoi: NguoiRieng; gan: GanCoChe; rieng: TiLeRieng; apTu: string | null; lichSu: LichSuSua[]; coBanTruoc: boolean };

/** Bản lưu trước 28/12/2026: phần riêng = tỉ lệ riêng của bản đó + gán tay (chung mọi tháng). */
function nguoiTuBanCu(rieng: TiLeRieng, gan: GanCoChe): NguoiRieng {
  const out: NguoiRieng = {};
  for (const [id, coChe] of Object.entries(gan)) out[id] = { coChe };
  for (const [id, phanTram] of Object.entries(rieng)) out[id] = { ...out[id], phanTram };
  return out;
}

/** Cài đặt + gán tay trong một lượt đọc (ba dòng app_settings theo khoá chính). `thang` (yyyy-mm): bản áp cho tháng đó; không có = bản gốc. */
export async function readLuongSettings(db: D1Database, thang: string | null = null): Promise<LuongTheoThang> {
  const rows = await db.prepare('SELECT key, value FROM app_settings WHERE key IN (?,?,?)').bind(LUONG_CO_CHE_KEY, LUONG_GAN_KEY, LUONG_THANG_KEY).all<{ key: string; value: string }>();
  const get = (k: string) => rows.results.find((r) => r.key === k)?.value;
  const pb = docPhienBan(get(LUONG_THANG_KEY));
  const ban = banChoThang(pb, get(LUONG_CO_CHE_KEY) ?? null, thang);
  const caiDat = docCaiDat(ban.value), gan = docGan(get(LUONG_GAN_KEY));
  return { caiDat, nguoi: caiDat.nguoi ?? nguoiTuBanCu(ban.rieng, gan), gan, rieng: ban.rieng, apTu: ban.tu, lichSu: lichSuHien(pb), coBanTruoc: pb.lichSu.length > 0 };
}

/** Team Sale, CSKH đang có ở Chia team (để kiểm mức theo team gửi lên). */
export async function teamCuaLuong(db: D1Database): Promise<WebTeam[]> {
  return parseWebTeams((await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(WEB_TEAMS_KEY).first<{ value: string }>())?.value);
}

const UP = 'INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at';

/** Lịch sử sửa để hiện: từ số nào sang số nào; các lần lưu kiểu cũ (trước 28/12/2026) chỉ có ai, lúc nào. */
export async function readLichSuLuong(db: D1Database): Promise<{ lichSu: DongLichSu[]; coLui: boolean }> {
  const rows = await db.prepare('SELECT key, value FROM app_settings WHERE key IN (?,?)').bind(LUONG_LICH_SU_KEY, LUONG_THANG_KEY).all<{ key: string; value: string }>();
  const get = (k: string) => rows.results.find((r) => r.key === k)?.value;
  const moi = docLichSu(get(LUONG_LICH_SU_KEY));
  const cu = lichSuHien(docPhienBan(get(LUONG_THANG_KEY))).map((l) => ({ ...l, chu: 'Lưu cả bản cơ chế (cách lưu cũ, không ghi từng số)' }));
  return { lichSu: [...lichSuChu(moi), ...cu], coLui: moi.some((l) => l.lui) };
}

/** Lưu MỘT lần sửa (đường lưu duy nhất của trang Lương). Sửa tháng đang chạy: áp từ tháng đó trở đi. Sửa tháng đã qua: chỉ tháng đó đổi
 *  (tháng kế được chép giữ số cũ). caThangTruoc: áp đúng phần sửa này cho mọi bản tới tháng đó. Trả câu lịch sử, rỗng = không đổi gì. */
export async function suaLuong(db: D1Database, input: { sua: SuaLuong; thang: string; thangNay: string; caThangTruoc: boolean; nhomCua: MaCoChe | null; vpCua?: MaVanPhong | null; /** Team đang áp của người đó. */ teamCua?: string | null }, boi: string, luc: string): Promise<string> {
  const id = input.sua.loai === 'nguoi' || input.sua.loai === 've-chung' ? input.sua.id : '';
  const [cai, ten] = await db.batch([
    db.prepare('SELECT key, value FROM app_settings WHERE key IN (?,?,?,?)').bind(LUONG_CO_CHE_KEY, LUONG_GAN_KEY, LUONG_THANG_KEY, LUONG_LICH_SU_KEY),
    db.prepare('SELECT MAX(name) AS name FROM pos_users WHERE user_id=?').bind(id),
  ]);
  const get = (k: string) => (cai.results as { key: string; value: string }[]).find((r) => r.key === k)?.value ?? null;
  const pb = docPhienBan(get(LUONG_THANG_KEY)), goc = get(LUONG_CO_CHE_KEY), gan = docGan(get(LUONG_GAN_KEY));
  const doc = (b: Ban) => {
    const caiDat = docCaiDat(b.value);
    return { caiDat, nd: { coChe: caiDat.coChe, posDuAn: caiDat.posDuAn, nguoi: caiDat.nguoi ?? nguoiTuBanCu(b.rieng, gan), ...(caiDat.team ? { team: caiDat.team } : {}) } satisfies NoiDungLuong };
  };
  const ghi = (b: Ban): Ban => {
    const { caiDat, nd } = doc(b), moi = apSua(nd, input.sua), chepTu = giuNhanChep(caiDat, moi);
    const value = JSON.stringify({ coChe: moi.coChe, posDuAn: moi.posDuAn, nguoi: moi.nguoi, ...(moi.team ? { team: moi.team } : {}), ...(Object.keys(chepTu).length ? { chepTu } : {}), capNhat: { luc, boi } });
    // Đọc lại được đúng bản vừa ghi mới cho lưu: bản hỏng sẽ bị coi là chưa cài đặt.
    const docLai = docCaiDat(value);
    if (docLai.coChe.length !== moi.coChe.length || Object.keys(docLai.team ?? {}).length !== Object.keys(moi.team ?? {}).length) throw new Error('Số vừa sửa không hợp lệ, chưa lưu.');
    return { tu: b.tu, value, rieng: Object.fromEntries(Object.entries(moi.nguoi).filter(([, r]) => r.phanTram !== undefined).map(([k, r]) => [k, r.phanTram!])) };
  };
  const dangXem = banChoThang(pb, goc, input.thang);
  const tenNguoi = String((ten.results[0] as { name: string | null } | undefined)?.name ?? '').trim();
  const chu = cauLichSu(doc(dangXem).nd, input.sua, { nguoi: () => tenNguoi || 'Một nhân viên', pos: posTen }, input.nhomCua, input.vpCua ?? null, input.teamCua ?? null);
  if (!chu && !input.caThangTruoc) return '';
  const { bans, lui } = xepBan({ goc, pb }, { thang: input.thang, thangNay: input.thangNay, caThangTruoc: input.caThangTruoc }, ghi);
  const ls = themLichSu(docLichSu(get(LUONG_LICH_SU_KEY)), { luc, boi, thang: input.thang, chiThangNay: !input.caThangTruoc && input.thang < input.thangNay, caThangTruoc: input.caThangTruoc, chu: chu || 'Áp cho cả các tháng trước', lui });
  await ghiBan(db, pb, bans, JSON.stringify(ls), luc);
  return chu || 'Áp cho cả các tháng trước';
}

/** Ghi các bản (bản gốc và theo tháng) cùng lịch sử trong một lần. */
async function ghiBan(db: D1Database, pb: PhienBanLuu, bans: Ban[], lichSu: string, luc: string) {
  const goc = bans.find((b) => b.tu === null);
  const phienBan = bans.flatMap((b) => (b.tu !== null && b.value !== null ? [{ tu: b.tu, value: b.value, rieng: b.rieng }] : []));
  await db.batch([
    goc?.value == null ? db.prepare('DELETE FROM app_settings WHERE key=?').bind(LUONG_CO_CHE_KEY) : db.prepare(UP).bind(LUONG_CO_CHE_KEY, goc.value, luc),
    db.prepare(UP).bind(LUONG_THANG_KEY, JSON.stringify({ phienBan, riengGoc: goc?.rieng ?? {}, lichSu: pb.lichSu } satisfies PhienBanLuu), luc),
    db.prepare(UP).bind(LUONG_LICH_SU_KEY, lichSu, luc),
  ]);
}

/** Hoàn tác lần sửa gần nhất còn hoàn tác được; không còn thì null. */
export async function hoanTacLuong(db: D1Database, boi: string, luc: string): Promise<string | null> {
  const rows = await db.prepare('SELECT key, value FROM app_settings WHERE key IN (?,?,?)').bind(LUONG_CO_CHE_KEY, LUONG_THANG_KEY, LUONG_LICH_SU_KEY).all<{ key: string; value: string }>();
  const get = (k: string) => rows.results.find((r) => r.key === k)?.value ?? null;
  const pb = docPhienBan(get(LUONG_THANG_KEY));
  const v = luiLanCuoi({ goc: get(LUONG_CO_CHE_KEY), pb }, docLichSu(get(LUONG_LICH_SU_KEY)), boi, luc);
  if (!v) return null;
  await ghiBan(db, pb, v.bans, JSON.stringify(v.lichSu), luc);
  return v.chu;
}

/** Nạp cả bản một lần (bản demo, bài kiểm). Trang Lương không dùng đường này. */
/** Lưu cài đặt, tỉ lệ riêng và gán tay (phần nào truyền thì lưu phần đó), kèm ai sửa, lúc nào. Bản lưu gồm coChe, posDuAn, capNhat
 *  và chepTu (nhãn "chép từ" của cơ chế chưa sửa số, giuNhanChep). Cài đặt / tỉ lệ riêng: `thang` = áp từ tháng đó trở đi (tháng trước
 *  giữ), `caThangTruoc` hoặc không có tháng = áp mọi tháng (như trước 09/12/2026). Bản cũ chụp lại để "Về bản trước". */
export async function saveLuongSettings(db: D1Database, input: { caiDat?: CaiDatLuu; rieng?: TiLeRieng; gan?: GanCoChe; thang?: string | null; caThangTruoc?: boolean }, boi: string, luc: string) {
  const stmts: D1PreparedStatement[] = [];
  if (input.caiDat || input.rieng) {
    const rows = await db.prepare('SELECT key, value FROM app_settings WHERE key IN (?,?)').bind(LUONG_CO_CHE_KEY, LUONG_THANG_KEY).all<{ key: string; value: string }>();
    const get = (k: string) => rows.results.find((r) => r.key === k)?.value ?? null;
    const pb = docPhienBan(get(LUONG_THANG_KEY)), goc = get(LUONG_CO_CHE_KEY);
    const thang = input.thang ?? null;
    const hienTai = banChoThang(pb, goc, thang);
    const truoc = docCaiDat(hienTai.value);
    const caiDat = input.caiDat ?? { coChe: truoc.coChe, posDuAn: truoc.posDuAn };
    const chepTu = giuNhanChep(truoc, caiDat);
    const value = JSON.stringify({ coChe: caiDat.coChe, posDuAn: caiDat.posDuAn, ...(Object.keys(chepTu).length ? { chepTu } : {}), capNhat: { luc, boi } });
    const moi = luuBan(pb, goc, { value, rieng: input.rieng ?? hienTai.rieng, thang, caThangTruoc: !!input.caThangTruoc, boi, luc });
    if (moi.goc !== null && moi.goc !== goc) stmts.push(db.prepare(UP).bind(LUONG_CO_CHE_KEY, moi.goc, luc));
    stmts.push(db.prepare(UP).bind(LUONG_THANG_KEY, JSON.stringify(moi.s), luc));
  }
  if (input.gan) stmts.push(db.prepare(UP).bind(LUONG_GAN_KEY, JSON.stringify(input.gan), luc));
  if (stmts.length) await db.batch(stmts);
}

/** Về bản trước lần lưu cơ chế gần nhất. Trả lần lưu vừa bỏ (để ghi nhật ký) hoặc null khi không còn bản nào. */
export async function revertLuongSettings(db: D1Database, luc: string): Promise<LichSuSua | null> {
  const rows = await db.prepare('SELECT key, value FROM app_settings WHERE key IN (?,?)').bind(LUONG_CO_CHE_KEY, LUONG_THANG_KEY).all<{ key: string; value: string }>();
  const get = (k: string) => rows.results.find((r) => r.key === k)?.value ?? null;
  const v = veBanTruoc(docPhienBan(get(LUONG_THANG_KEY)));
  if (!v) return null;
  await db.batch([
    v.goc === null ? db.prepare('DELETE FROM app_settings WHERE key=?').bind(LUONG_CO_CHE_KEY) : db.prepare(UP).bind(LUONG_CO_CHE_KEY, v.goc, luc),
    db.prepare(UP).bind(LUONG_THANG_KEY, JSON.stringify(v.s), luc),
  ]);
  return v.boLan;
}
