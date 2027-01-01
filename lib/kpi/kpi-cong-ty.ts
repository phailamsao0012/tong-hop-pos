// Kho "KPI công ty" và lịch sử đặt KPI (anh Vũ 29/12/2026). Chỉ chủ hệ thống ghi. Một dòng app_settings giữ mọi tháng; mỗi lần lưu tăng `ban`
// để hai người sửa cùng lúc không ghi đè nhau. Không migration, không gọi Pancake.
// Mỗi tháng có bản riêng: KPI công ty, nhóm chọn tay, người "Không tính KPI" và nhóm của từng người (chốt một lần, giữ cả tháng).
// Tháng chưa có bản riêng dùng KPI công ty của tháng gần nhất trước đó, nên đặt một lần là các tháng sau tự theo.
import { MA_CO_CHE, BO_PHAN_CO_CHE, DU_AN_CO_CHE, TEN_CO_CHE, goiYCoCheLyDo, maCoChe, type BoPhanLuong, type MaCoChe, type PosDuAn } from '@/lib/luong/hoa-hong-rules';
import { readLuongSettings } from '@/lib/luong/cai-dat';
import { prevMonthNet, prevMonthOf } from '@/lib/kpi/goal-share';
import { docMocLuong } from '@/lib/luong/muc-nguoi';
import { xetDaNhan } from '@/lib/luong/muc-luong';
import { MA_NGUOI, coKpiCongTy, laNhom, mucCua, nguoiCua, nhomCua, type MucKpi, type NhomThang, type SuaKpiCongTy, type ThangKpi } from '@/lib/kpi/kpi-ap-dung';
import { vnRangeUtc } from '@/lib/shared/report-time';
import { PRESENT_ON_POS, WORKING, nameSuffixDept } from '@/lib/teams/team';

export const KPI_CT_KEY = 'kpi_cong_ty_v1';
export const KPI_LICH_SU_KEY = 'kpi_lich_su_v1';
const GIU_LICH_SU = 300, GIU_LUI = 20;
type Dat = { muc: MucKpi[]; tay: Record<string, MaCoChe>; khong: string[] };
type BanThang = Dat & { /** null = chưa chốt nhóm của tháng này. */ chot: NhomThang | null };
type KhoKpi = { ban: number; thang: Record<string, BanThang>; /** Trước mỗi lần lưu: phần đặt của các tháng lần lưu đó đổi. */ lui: { luc: string; boi: string; thang: Record<string, Dat> }[] };
const TRONG: Dat = { muc: [], tay: {}, khong: [] };
const THANG = /^\d{4}-(0[1-9]|1[0-2])$/;
export const thangSau = (m: string) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 1)).toISOString().slice(0, 7);

const laObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const docNhom = (v: unknown) => Object.fromEntries(Object.entries(laObj(v) ? v : {}).filter((x): x is [string, MaCoChe] => MA_NGUOI.test(x[0]) && laNhom(x[1])));
const docDat = (v: Record<string, unknown>): Dat => ({
  muc: (Array.isArray(v.muc) ? v.muc : []).filter((m): m is MucKpi => laObj(m) && laNhom(`${String(m.boPhan)}-${String(m.duAn)}`) && typeof m.doanhThu === 'number').map((m) => ({ boPhan: m.boPhan, duAn: m.duAn, cap: typeof m.cap === 'string' ? m.cap : null, doanhThu: m.doanhThu, tiLeChot: typeof m.tiLeChot === 'number' ? m.tiLeChot : null })),
  tay: docNhom(v.tay), khong: (Array.isArray(v.khong) ? v.khong : []).filter((x): x is string => typeof x === 'string' && MA_NGUOI.test(x)),
});
export function docKhoKpi(value: string | null | undefined): KhoKpi {
  let v: unknown = null;
  try { v = JSON.parse(value ?? 'null'); } catch { console.error('kpi cong ty: dòng cài đặt hỏng, coi như trống'); }
  if (!laObj(v)) return { ban: 0, thang: {}, lui: [] };
  const thang: KhoKpi['thang'] = {};
  for (const [m, x] of Object.entries(laObj(v.thang) ? v.thang : {})) if (THANG.test(m) && laObj(x)) {
    const c = laObj(x.chot) ? x.chot : null;
    thang[m] = { ...docDat(x), chot: c ? { nhom: docNhom(c.nhom), phu: Object.fromEntries(Object.entries(laObj(c.phu) ? c.phu : {}).filter((p): p is [string, string] => typeof p[1] === 'string')) } : null };
  }
  const lui = (Array.isArray(v.lui) ? v.lui : []).filter((x): x is Record<string, unknown> => laObj(x) && laObj(x.thang))
    .map((x) => ({ luc: String(x.luc), boi: String(x.boi), thang: Object.fromEntries(Object.entries(x.thang as object).filter(([m, d]) => THANG.test(m) && laObj(d)).map(([m, d]) => [m, docDat(d as Record<string, unknown>)])) }));
  return { ban: Number.isInteger(v.ban) ? Number(v.ban) : 0, thang, lui };
}
const docDong = (db: D1Database, key: string) => db.prepare('SELECT value FROM app_settings WHERE key=?').bind(key).first<{ value: string }>();
export const docKho = async (db: D1Database) => docKhoKpi((await docDong(db, KPI_CT_KEY))?.value);
/** Phần đặt áp cho tháng: bản của chính tháng đó, không có thì bản gần nhất trước đó. */
export const datCuaThang = (k: KhoKpi, thang: string): Dat => {
  const m = Object.keys(k.thang).filter((x) => x <= thang).sort().at(-1);
  return m ? { muc: k.thang[m].muc, tay: k.thang[m].tay, khong: k.thang[m].khong } : TRONG;
};

export type NguoiKpi = { id: string; ten: string; boPhan: BoPhanLuong; nguoi: string | null };
/** Người Sale, CSKH (theo đuôi tên trên Pancake) còn làm, kèm hồ sơ nhân sự để nhận ra tài khoản của cùng một người. */
export const docNguoiKpi = async (db: D1Database): Promise<NguoiKpi[]> => (await db.prepare(`SELECT p.user_id AS id, MAX(p.name) AS ten, MAX(${nameSuffixDept(['sale', 'cskh'])}) AS boPhan,
    (SELECT MAX(t.employee_id) FROM hr_pos_team t WHERE t.pos_user_id=p.user_id AND COALESCE(t.employee_id,'')<>'') AS nguoi
  FROM pos_users p WHERE TRIM(COALESCE(p.name,''))<>'' AND ${WORKING.replace('user_id', 'p.user_id')} GROUP BY p.user_id
  HAVING boPhan IS NOT NULL AND SUM(CASE WHEN ${PRESENT_ON_POS} THEN 1 ELSE 0 END)>0 ORDER BY 2`).all<NguoiKpi>()).results;

/** Xếp nhóm: bộ phận theo đuôi tên, dự án = dự án có doanh số lớn nhất THÁNG TRƯỚC, cộng mọi tài khoản của người đó. Không có doanh số thì không đoán. */
export function xepNhom(nguoi: readonly NguoiKpi[], ban: readonly { s: string; pos: string; net: number }[], posDuAn: PosDuAn): NhomThang {
  const cua = new Map<string, { pos: string; net: number }[]>(), gop = new Map<string, NguoiKpi[]>();
  for (const b of ban) { const l = cua.get(b.s); if (l) l.push(b); else cua.set(b.s, [b]); }
  const tong = (id: string) => (cua.get(id) ?? []).reduce((a, x) => a + (Number(x.net) || 0), 0);
  for (const n of nguoi) { const k = n.nguoi ? `hr:${n.nguoi}` : n.id, l = gop.get(k); if (l) l.push(n); else gop.set(k, [n]); }
  const ra: NhomThang = { nhom: {}, phu: {} };
  for (const l of gop.values()) {
    const chinh = [...l].sort((a, b) => tong(b.id) - tong(a.id) || (a.id < b.id ? -1 : 1))[0], theoPos = new Map<string, number>();
    for (const n of l) { if (n !== chinh) ra.phu[n.id] = chinh.id; for (const x of cua.get(n.id) ?? []) theoPos.set(x.pos, (theoPos.get(x.pos) ?? 0) + (Number(x.net) || 0)); }
    const { ma } = goiYCoCheLyDo(chinh.boPhan, [...theoPos].map(([posId, doanhSo]) => ({ posId, doanhSo, don: 0, donTao: 0 })), posDuAn);
    if (ma) ra.nhom[chinh.id] = ma;
  }
  return ra;
}
async function tinhNhom(db: D1Database, thang: string, nguoi?: NguoiKpi[]): Promise<NhomThang> {
  const truoc = prevMonthOf(thang), cuoi = new Date(Date.UTC(Number(thang.slice(0, 4)), Number(thang.slice(5, 7)) - 1, 0)).toISOString().slice(0, 10), { startUtc, endUtc } = vnRangeUtc(`${truoc}-01`, cuoi);
  const [ng, ban, luong] = await Promise.all([nguoi ?? docNguoiKpi(db), prevMonthNet(db, truoc, startUtc, endUtc), readLuongSettings(db, thang)]);
  return xepNhom(ng, ban.results, luong.caiDat.posDuAn);
}
/** Bản áp dụng của tháng; null = chưa đặt gì cho tháng này (KPI như trước, không đọc thêm gì). */
export async function docThangKpi(db: D1Database, thang: string, kho?: KhoKpi): Promise<ThangKpi | null> {
  const k = kho ?? await docKho(db), dat = datCuaThang(k, thang);
  const moc = xetDaNhan(thang) ? await docMocLuong(db, thang) : null;
  if (!moc && !coKpiCongTy({ ...dat, nhom: {}, phu: {} })) return null;
  const nhom = k.thang[thang]?.chot ?? await tinhNhom(db, thang), t: ThangKpi = { ...dat, ...nhom };
  if (!moc) return t;
  const rieng = moc.ids.flatMap((id) => { const v = moc.cua(id, nhomCua(t, id)); return v && nguoiCua(t, id) === id ? [[id, v] as const] : []; });
  return { ...t, rieng: Object.fromEntries(rieng) };
}
/** Nhóm (bộ phận × dự án chính) của từng tài khoản, để trang KPI chia khối theo dự án; tài khoản phụ theo tài khoản chính. */
export async function docNhomNguoi(db: D1Database, thang: string): Promise<Record<string, MaCoChe>> {
  const k = await docKho(db), t: ThangKpi = { ...datCuaThang(k, thang), ...(k.thang[thang]?.chot ?? await tinhNhom(db, thang)) };
  return Object.fromEntries([...new Set([...Object.keys(t.nhom), ...Object.keys(t.tay), ...Object.keys(t.phu)])].flatMap((id) => { const ma = nhomCua(t, id); return ma ? [[id, ma]] : []; }));
}

async function ghi(db: D1Database, cu: KhoKpi, moi: KhoKpi, luc: string): Promise<KhoKpi | null> {
  const r = await db.prepare(`INSERT INTO app_settings(key,value,updated_at) VALUES (?1,?2,?3) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at
    WHERE CASE WHEN json_valid(app_settings.value) THEN COALESCE(json_extract(app_settings.value,'$.ban'),0) ELSE 0 END=?4`).bind(KPI_CT_KEY, JSON.stringify(moi), luc, cu.ban).run();
  return r.meta.changes ? moi : null;
}
/** Chốt nhóm của tháng khi đã có KPI công ty mà chưa chốt: gọi mỗi đêm (lib/ops/scheduler.ts). Trả số dòng ghi. */
export async function chotNhomThang(db: D1Database, thang: string, luc: string): Promise<number> {
  const k = await docKho(db), dat = datCuaThang(k, thang);
  if (k.thang[thang]?.chot || !coKpiCongTy({ ...dat, nhom: {}, phu: {} })) return 0;
  const moi = await ghi(db, k, { ...k, ban: k.ban + 1, thang: { ...k.thang, [thang]: { ...dat, chot: await tinhNhom(db, thang) } } }, luc);
  return moi ? 1 : 0;
}

const tien = (n: number | null | undefined) => (n ? `${new Intl.NumberFormat('vi-VN').format(n)} đ` : 'trống');
const chot = (n: number | null | undefined) => (n ? `${String(n).replace('.', ',')}%` : 'trống');
export const cauSo = (nhan: string, cu: number | null | undefined, moi: number | null | undefined) => `${nhan}: ${tien(cu)} → ${tien(moi)}`;
export const cauChot = (nhan: string, cu: number | null | undefined, moi: number | null | undefined) => `${nhan}, tỉ lệ chốt: ${chot(cu)} → ${chot(moi)}`;

/** Lưu các ô vừa đổi cho một tháng. Tháng đã qua: giữ nguyên các tháng sau. Trả null khi có người vừa lưu trước. */
export async function luuKpiCongTy(db: D1Database, k: KhoKpi, thang: string, thangNay: string, sua: SuaKpiCongTy, ten: (id: string) => string, boi: string, luc: string): Promise<{ kho: KhoKpi; chu: string[] } | null> {
  const cu = datCuaThang(k, thang), chu: string[] = [], nhom = k.thang[thang]?.chot ?? await tinhNhom(db, thang);
  // Bấm ở dòng tài khoản phụ thì tính cho tài khoản chính của người đó.
  const cuaNguoi = <T>(m: Record<string, T> | undefined) => Object.entries(m ?? {}).map(([id, v]) => [nguoiCua(nhom, id), v] as const);
  const moi: Dat = { muc: [...cu.muc], tay: { ...cu.tay }, khong: [...cu.khong] };
  for (const ma of MA_CO_CHE) {
    const s = sua.muc?.[ma], c = mucCua(cu.muc, ma);
    if (!s) continue;
    if ((c?.doanhThu ?? 0) !== s.doanhThu) chu.push(cauSo(`KPI công ty ${TEN_CO_CHE[ma]}`, c?.doanhThu, s.doanhThu));
    if ((c?.tiLeChot ?? null) !== s.tiLeChot) chu.push(cauChot(`KPI công ty ${TEN_CO_CHE[ma]}`, c?.tiLeChot, s.tiLeChot));
    moi.muc = moi.muc.filter((m) => m.cap !== null || maCoChe(m.boPhan, m.duAn) !== ma);
    if (s.doanhThu || s.tiLeChot) moi.muc.push({ boPhan: BO_PHAN_CO_CHE[ma], duAn: DU_AN_CO_CHE[ma], cap: null, ...s });
  }
  for (const [id, ma] of cuaNguoi(sua.tay)) if ((cu.tay[id] ?? null) !== ma) {
    chu.push(`${ten(id)}, nhóm KPI: ${cu.tay[id] ? TEN_CO_CHE[cu.tay[id]] : 'tự xếp'} → ${ma ? TEN_CO_CHE[ma] : 'tự xếp'}`);
    if (ma) moi.tay[id] = ma; else delete moi.tay[id];
  }
  for (const [id, co] of cuaNguoi(sua.khong)) if (cu.khong.includes(id) !== co) {
    chu.push(`${ten(id)}: ${co ? 'không tính KPI' : 'tính KPI trở lại'}`);
    moi.khong = co ? [...moi.khong, id] : moi.khong.filter((x) => x !== id);
  }
  if (!chu.length) return { kho: k, chu };
  const ghiDe: KhoKpi['thang'] = { [thang]: { ...moi, chot: k.thang[thang]?.chot ?? (thang <= thangNay ? nhom : null) } };
  const sau = thangSau(thang);
  if (thang < thangNay && !k.thang[sau]) ghiDe[sau] = { ...cu, chot: null };
  const kho = await ghi(db, k, { ban: k.ban + 1, thang: { ...k.thang, ...ghiDe }, lui: [{ luc, boi, thang: { [thang]: cu } }, ...k.lui].slice(0, GIU_LUI) }, luc);
  return kho && { kho, chu };
}
/** Hoàn tác lần lưu KPI công ty gần nhất: trả phần đặt về như trước, nhóm đã chốt giữ nguyên. */
export async function luiKpiCongTy(db: D1Database, k: KhoKpi, luc: string): Promise<{ kho: KhoKpi; thang: string[]; boi: string; luc: string } | null> {
  const l = k.lui[0];
  if (!l) return null;
  const thang = { ...k.thang };
  for (const [m, d] of Object.entries(l.thang)) thang[m] = { ...d, chot: thang[m]?.chot ?? null };
  const kho = await ghi(db, k, { ban: k.ban + 1, thang, lui: k.lui.slice(1) }, luc);
  return kho && { kho, thang: Object.keys(l.thang), boi: l.boi, luc: l.luc };
}

/** Lịch sử đặt KPI: ai, lúc nào, của ai, số cũ, số mới. Chỉ chủ hệ thống xem. */
export type DongLichSuKpi = { luc: string; boi: string; thang: string; chu: string[] };
export async function docLichSuKpi(db: D1Database): Promise<DongLichSuKpi[]> {
  try { const v: unknown = JSON.parse((await docDong(db, KPI_LICH_SU_KEY))?.value ?? '[]'); return Array.isArray(v) ? v.filter((x): x is DongLichSuKpi => laObj(x) && Array.isArray(x.chu)) : []; } catch { return []; }
}
/** Ghi thêm một dòng bằng đúng một câu lệnh, để hai lần lưu cùng lúc không mất dòng của nhau. */
export async function ghiLichSuKpi(db: D1Database, d: DongLichSuKpi) {
  if (!d.chu.length) return;
  const mot = JSON.stringify({ ...d, chu: d.chu.slice(0, 300) });
  await db.prepare(`INSERT INTO app_settings(key,value,updated_at) VALUES (?1,json_array(json(?2)),?3) ON CONFLICT(key) DO UPDATE SET updated_at=excluded.updated_at, value=
    (SELECT json_group_array(json(v)) FROM (SELECT ?2 AS v, -1 AS k UNION ALL SELECT j.value, j.key FROM json_each(CASE WHEN json_valid(app_settings.value) THEN app_settings.value ELSE '[]' END) j ORDER BY k LIMIT ${GIU_LICH_SU}))`)
    .bind(KPI_LICH_SU_KEY, mot, d.luc).run();
}
export const tenNguoi = async (db: D1Database, ids: string[]) => new Map((await db.prepare("SELECT user_id AS id, MAX(name) AS ten FROM pos_users WHERE user_id IN (SELECT value FROM json_each(?)) AND name<>'' GROUP BY user_id").bind(JSON.stringify(ids)).all<{ id: string; ten: string }>()).results.map((r) => [r.id, r.ten]));

/** Dữ liệu cho khối "KPI công ty" ở trang KPI. */
export async function trangKpiCongTy(db: D1Database, thang: string, kho?: KhoKpi) {
  const [k, nguoi, lichSu] = await Promise.all([kho ?? docKho(db), docNguoiKpi(db), docLichSuKpi(db)]);
  const dat = datCuaThang(k, thang), nhom = k.thang[thang]?.chot ?? await tinhNhom(db, thang, nguoi);
  const co = new Set(nguoi.map((n) => n.id));
  return {
    thang, ban: k.ban, muc: dat.muc, khong: dat.khong, coLui: k.lui[0] ? { luc: k.lui[0].luc, boi: k.lui[0].boi } : null, lichSu: lichSu.slice(0, 60),
    // Mỗi người một dòng (tài khoản phụ ẩn). Người vào sau khi chốt nhóm nằm ở "Chưa có nhóm" cho tới khi chọn tay hoặc sang tháng sau.
    nguoi: nguoi.filter((n) => !nhom.phu[n.id] || !co.has(nguoiCua(nhom, n.id))).map((n) => ({ id: n.id, ten: n.ten, boPhan: n.boPhan, nhom: dat.tay[n.id] ?? nhom.nhom[n.id] ?? null, tay: !!dat.tay[n.id] })),
  };
}
export type TrangKpiCongTy = Awaited<ReturnType<typeof trangKpiCongTy>>;
