// Cài đặt cơ chế hoa hồng (mục Lương, anh Vũ duyệt 30/11/2026). Lưu ở app_settings, KHÔNG ghi vào repo:
//   luong_co_che_v1     = { coChe: CoChe[], posNhomGaMycos: string[], teamNhomGaMycos: string[], capNhat: { luc, boi } | null }
//     teamNhomGaMycos (01/12/2026): mã team CSKH chia trên web tổng (web_teams_v1) tính cơ chế CSKH Gà và Mycos; rỗng = theo POS chính
//     (posNhomGaMycos). Bản lưu trước 01/12/2026 không có trường này vẫn đọc được (coi như rỗng).
//   luong_gan_co_che_v1 = { [mã người POS]: mã cơ chế } (gán tay, ghi đè gợi ý)
// Chỉ chủ hệ thống đọc / sửa (route app/api/luong/cai-dat). Mỗi lần lưu ghi ai sửa, lúc nào vào chính bản cài đặt và nhật ký audit_log.
import { POS } from '@/lib/shared/report-model';
import { WEB_TEAMS_KEY, WEB_TEAM_ID, parseWebTeams } from '@/lib/teams/web-teams';
import { BO_PHAN_CO_CHE, MA_CO_CHE, type BacHoaHong, type CoChe, type MaCoChe } from '@/lib/luong/hoa-hong-rules';

export const LUONG_CO_CHE_KEY = 'luong_co_che_v1';
export const LUONG_GAN_KEY = 'luong_gan_co_che_v1';

export type CaiDatLuong = { coChe: CoChe[]; posNhomGaMycos: string[]; teamNhomGaMycos: string[]; capNhat: { luc: string; boi: string } | null };
/** Team CSKH chia trên web tổng (để chọn team nhóm Gà và Mycos ở Cài đặt). */
export type TeamCskh = { id: string; ten: string };
export type GanCoChe = Record<string, MaCoChe>;

export const CAI_DAT_TRONG: CaiDatLuong = { coChe: [], posNhomGaMycos: [], teamNhomGaMycos: [], capNhat: null };

const MAX_BAC = 20, MAX_GAN = 2000, MAX_TIEN = 1e13, MAX_TEAM = 60;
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

/** Kiểm dữ liệu gửi lên từ trang Cài đặt. Trả bản đã làm sạch (chưa có capNhat) hoặc câu lỗi tiếng Việt.
 *  teamCoThat: mã các team CSKH đang có ở Chia team; truyền vào (lúc lưu) thì mã team không còn tồn tại bị bỏ. Không truyền (lúc đọc bản đã lưu)
 *  thì giữ nguyên, báo cáo tự bỏ qua mã đã xoá và Cài đặt hiện "team đã xoá". */
export function kiemCaiDat(input: unknown, teamCoThat?: readonly string[]): { caiDat?: Omit<CaiDatLuong, 'capNhat'>; loi?: string } {
  const r = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  if (!Array.isArray(r.coChe) || r.coChe.length > MA_CO_CHE.length) return { loi: 'Danh sách cơ chế không hợp lệ.' };
  const coChe: CoChe[] = [], da = new Set<string>();
  for (const x of r.coChe) {
    const c = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
    const rawId = c.id, id = laMa(rawId) ? rawId : null;
    if (!id || da.has(id)) return { loi: 'Mã cơ chế không hợp lệ.' };
    const tenCoChe = ten(c.ten);
    if (!tenCoChe) return { loi: 'Tên cơ chế không hợp lệ.' };
    const rawBoPhan = c.boPhan, boPhan = rawBoPhan === 'sale' || rawBoPhan === 'cskh' ? rawBoPhan : null;
    if (!boPhan || boPhan !== BO_PHAN_CO_CHE[id]) return { loi: `${tenCoChe}: bộ phận không khớp cơ chế (cơ chế này cho ${BO_PHAN_CO_CHE[id] === 'sale' ? 'Sale' : 'CSKH'}).` };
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
    da.add(id);
    coChe.push({ id, ten: tenCoChe, boPhan, kpi, thuViec, phanTramThuViec: ptThuViec, bac: b.bac });
  }
  const posAll = POS.map((p) => p.id) as string[];
  if (!Array.isArray(r.posNhomGaMycos) || r.posNhomGaMycos.some((p) => typeof p !== 'string' || !posAll.includes(p))) return { loi: 'Danh sách POS nhóm Gà và Mycos không hợp lệ.' };
  // Bản lưu trước 01/12/2026 không có teamNhomGaMycos: coi như chưa chọn team (theo POS chính như cũ).
  const rawTeam = r.teamNhomGaMycos ?? [];
  if (!Array.isArray(rawTeam) || rawTeam.length > MAX_TEAM || rawTeam.some((t) => typeof t !== 'string' || !WEB_TEAM_ID.test(t))) return { loi: 'Danh sách team nhóm Gà và Mycos không hợp lệ.' };
  const teamNhomGaMycos = [...new Set(rawTeam as string[])].filter((t) => !teamCoThat || teamCoThat.includes(t));
  return { caiDat: { coChe, posNhomGaMycos: [...new Set(r.posNhomGaMycos as string[])], teamNhomGaMycos } };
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
    const k = kiemCaiDat(v);
    if (!k.caiDat) return CAI_DAT_TRONG;
    const cn = v.capNhat as { luc?: unknown; boi?: unknown } | null | undefined;
    return { ...k.caiDat, capNhat: cn && typeof cn.luc === 'string' && typeof cn.boi === 'string' ? { luc: cn.luc, boi: cn.boi } : null };
  } catch { return CAI_DAT_TRONG; }
}
export function docGan(value: string | null | undefined): GanCoChe {
  if (!value) return {};
  try { return kiemGan(JSON.parse(value)).gan ?? {}; } catch { return {}; }
}

/** Team CSKH chia trên web tổng từ giá trị web_teams_v1 (mã, tên). */
export const teamCskhTu = (value: string | null | undefined): TeamCskh[] => parseWebTeams(value).filter((t) => t.dept === 'cskh').map((t) => ({ id: t.id, ten: t.name }));

/** Cài đặt + gán tay + danh sách team CSKH (Chia team) trong một lượt đọc (ba dòng app_settings theo khoá chính). */
export async function readLuongSettings(db: D1Database): Promise<{ caiDat: CaiDatLuong; gan: GanCoChe; teamCskh: TeamCskh[] }> {
  const rows = await db.prepare('SELECT key, value FROM app_settings WHERE key IN (?,?,?)').bind(LUONG_CO_CHE_KEY, LUONG_GAN_KEY, WEB_TEAMS_KEY).all<{ key: string; value: string }>();
  const get = (k: string) => rows.results.find((r) => r.key === k)?.value;
  return { caiDat: docCaiDat(get(LUONG_CO_CHE_KEY)), gan: docGan(get(LUONG_GAN_KEY)), teamCskh: teamCskhTu(get(WEB_TEAMS_KEY)) };
}

/** Lưu cài đặt và gán tay (phần nào truyền thì lưu phần đó), kèm ai sửa, lúc nào. */
export async function saveLuongSettings(db: D1Database, input: { caiDat?: Omit<CaiDatLuong, 'capNhat'>; gan?: GanCoChe }, boi: string, luc: string) {
  const up = 'INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at';
  const stmts: D1PreparedStatement[] = [];
  if (input.caiDat) stmts.push(db.prepare(up).bind(LUONG_CO_CHE_KEY, JSON.stringify({ ...input.caiDat, capNhat: { luc, boi } }), luc));
  if (input.gan) stmts.push(db.prepare(up).bind(LUONG_GAN_KEY, JSON.stringify(input.gan), luc));
  if (stmts.length) await db.batch(stmts);
}
