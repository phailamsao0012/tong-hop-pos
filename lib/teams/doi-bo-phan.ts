// Bảng "Đổi bộ phận, dự án" (anh Vũ 28/12/2026): ghi người nào, từ ngày nào, thuộc bộ phận và dự án nào.
// CHỈ áp cho bảng "Chi tiết theo người" ở trang Vận đơn. Doanh số, KPI, lương, Top 1-2-3 vẫn theo đuôi tên trên Pancake.
// Một dòng app_settings giữ cả danh sách, lịch sử và bản để hoàn tác; mỗi lần lưu tăng `ban` để hai tab không ghi đè nhau.
import { DATE_RE } from '@/lib/shared/report-time';
import { POS } from '@/lib/shared/report-model';
import { nameSuffixDept } from '@/lib/teams/team';

export const DOI_KEY = 'doi_bo_phan_v1';
export type BoPhanDoi = 'sale' | 'cskh' | 'mkt';
export const TEN_BP_DOI: Record<BoPhanDoi, string> = { sale: 'Sale', cskh: 'CSKH', mkt: 'MKT' };
/** Một lần đổi: từ `tu` (ngày lên đơn, giờ VN) người này thuộc bộ phận và dự án chính ghi ở đây. duAn null = theo POS người đó có nhiều đơn nhất. */
export type DongDoi = { nguoi: string; tu: string; boPhan: BoPhanDoi; duAn: string | null };
export type SuaDoi = { luc: string; boi: string; chu: string };
export type KhoDoi = { ban: number; ds: DongDoi[]; lichSu: SuaDoi[]; lui: DongDoi[][] };
const TOI_DA = 500, GIU_LICH_SU = 50, GIU_LUI = 20;
const laObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const laNgay = (s: string) => { const t = DATE_RE.test(s) ? Date.parse(`${s}T00:00:00Z`) : NaN; return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === s; };
const xepDs = (ds: DongDoi[]) => [...ds].sort((a, b) => a.nguoi.localeCompare(b.nguoi) || a.tu.localeCompare(b.tu));
const ngayVn = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/** Kiểm danh sách gửi lên hoặc đọc từ kho; sai một dòng thì từ chối cả danh sách kèm câu báo lỗi. */
export function kiemDoi(v: unknown): { ds: DongDoi[]; loi?: undefined } | { ds?: undefined; loi: string } {
  if (!Array.isArray(v) || v.length > TOI_DA) return { loi: 'Danh sách không hợp lệ.' };
  const thay = new Set<string>(), ds: DongDoi[] = [];
  for (const x of v) {
    if (!laObj(x) || typeof x.nguoi !== 'string' || !/^[\w-]{1,80}$/.test(x.nguoi)) return { loi: 'Có dòng chưa chọn người.' };
    if (typeof x.tu !== 'string' || !laNgay(x.tu)) return { loi: 'Có dòng chưa chọn ngày.' };
    if (x.boPhan !== 'sale' && x.boPhan !== 'cskh' && x.boPhan !== 'mkt') return { loi: 'Có dòng chưa chọn bộ phận.' };
    const duAn = x.duAn === null || x.duAn === undefined || x.duAn === '' ? null : typeof x.duAn === 'string' ? x.duAn : '?';
    if (duAn !== null && !POS.some((p) => p.id === duAn)) return { loi: 'Có dòng chọn dự án không còn trên web.' };
    const k = `${x.nguoi}|${x.tu}`;
    if (thay.has(k)) return { loi: 'Một người có hai dòng cùng ngày.' };
    thay.add(k); ds.push({ nguoi: x.nguoi, tu: x.tu, boPhan: x.boPhan, duAn });
  }
  return { ds: xepDs(ds) };
}

export function docKhoDoi(value: string | null | undefined): KhoDoi {
  let v: unknown = null;
  try { v = JSON.parse(value ?? 'null'); } catch { console.error('doi bo phan: dòng cài đặt hỏng, coi như trống'); }
  if (!laObj(v)) return { ban: 0, ds: [], lichSu: [], lui: [] };
  return {
    ban: Number.isInteger(v.ban) ? Number(v.ban) : 0, ds: kiemDoi(v.ds).ds ?? [],
    lichSu: (Array.isArray(v.lichSu) ? v.lichSu : []).filter((x): x is SuaDoi => laObj(x) && [x.luc, x.boi, x.chu].every((c) => typeof c === 'string')),
    lui: (Array.isArray(v.lui) ? v.lui : []).flatMap((x) => { const k = kiemDoi(x).ds; return k ? [k] : []; }),
  };
}
export const docDoi = async (db: D1Database): Promise<KhoDoi> => docKhoDoi((await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(DOI_KEY).first<{ value: string }>())?.value);

export type NguoiDoi = { id: string; ten: string; boPhan: string | null };
/** Người có tên trên Pancake, kèm bộ phận theo đuôi tên, để chọn ở trang cài đặt. */
export const docNguoiDoi = async (db: D1Database): Promise<NguoiDoi[]> => (await db.prepare(`SELECT user_id AS id, MAX(name) AS ten, MAX(${nameSuffixDept()}) AS boPhan FROM pos_users WHERE TRIM(COALESCE(name,''))<>'' GROUP BY user_id ORDER BY 2`).all<NguoiDoi>()).results;

/** Ghi khi `ban` trong kho vẫn là bản đã đọc; người khác vừa lưu thì trả null. */
async function ghi(db: D1Database, cu: KhoDoi, moi: KhoDoi, luc: string): Promise<KhoDoi | null> {
  const r = await db.prepare(`INSERT INTO app_settings(key,value,updated_at) VALUES (?1,?2,?3) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at
    WHERE CASE WHEN json_valid(app_settings.value) THEN COALESCE(json_extract(app_settings.value,'$.ban'),0) ELSE 0 END=?4`).bind(DOI_KEY, JSON.stringify(moi), luc, cu.ban).run();
  return r.meta.changes ? moi : null;
}
export const luuDoi = (db: D1Database, cu: KhoDoi, ds: DongDoi[], chu: string, boi: string, luc: string) =>
  ghi(db, cu, { ban: cu.ban + 1, ds, lichSu: [{ luc, boi, chu }, ...cu.lichSu].slice(0, GIU_LICH_SU), lui: [cu.ds, ...cu.lui].slice(0, GIU_LUI) }, luc);
export const luiDoi = (db: D1Database, cu: KhoDoi, boi: string, luc: string): Promise<KhoDoi | null> =>
  cu.lui.length ? ghi(db, cu, { ban: cu.ban + 1, ds: cu.lui[0], lichSu: [{ luc, boi, chu: 'Hoàn tác lần sửa trước' }, ...cu.lichSu].slice(0, GIU_LICH_SU), lui: cu.lui.slice(1) }, luc) : Promise.resolve(null);

/** Câu ghi lịch sử: thêm, bỏ dòng nào. Sửa một dòng ghi thành bỏ dòng cũ, thêm dòng mới. */
export function moTaDoi(cu: readonly DongDoi[], moi: readonly DongDoi[], ten: (ma: string) => string): string[] {
  const cau = (d: DongDoi) => `${ten(d.nguoi)} từ ${ngayVn(d.tu)} là ${TEN_BP_DOI[d.boPhan]}${d.duAn ? `, dự án ${POS.find((p) => p.id === d.duAn)?.name ?? d.duAn}` : ''}`;
  const a = new Set(cu.map(cau)), b = new Set(moi.map(cau));
  return [...[...b].filter((x) => !a.has(x)).map((x) => `Thêm: ${x}`), ...[...a].filter((x) => !b.has(x)).map((x) => `Bỏ: ${x}`)];
}

export type Doan = { /** null: chưa tới ngày đổi đầu tiên, theo đuôi tên như cũ. */ dong: DongDoi | null; nhan: string };
/** Người này ở ngày lên đơn đó thuộc dòng nào; null = không có dòng nào trong bảng. */
export function traDoi(ds: readonly DongDoi[]): (nguoi: string | null, ngay: string | null | undefined) => Doan | null {
  const theo = new Map<string, DongDoi[]>();
  for (const d of xepDs([...ds])) { const l = theo.get(d.nguoi); if (l) l.push(d); else theo.set(d.nguoi, [d]); }
  return (nguoi, ngay) => {
    const l = nguoi ? theo.get(nguoi) : undefined;
    if (!l) return null;
    const dong = ngay ? l.findLast((d) => d.tu <= ngay) ?? null : null;
    return dong ? { dong, nhan: `từ ${ngayVn(dong.tu)}` } : { dong: null, nhan: `trước ${ngayVn(l[0].tu)}` };
  };
}
