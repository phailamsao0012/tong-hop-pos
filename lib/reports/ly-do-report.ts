// Báo cáo "Lý do không chốt" của Sale (anh Vũ duyệt 30/12/2026, plan 2026-12-30-ly-do-sale-khong-chot). Chỉ đọc, không ghi gì.
// Đơn tính: đơn giao cho Sale, tạo trong kỳ, còn Mới (0) hoặc đã Hủy (6) khi chưa từng chốt. Đơn đã xoá (7) và đơn chốt rồi mới hủy không tính.
// Mỗi đơn đếm đúng một lần theo lý do chính nên tổng các nhóm luôn bằng số đơn.
import { NHOM_LY_DO, xepLyDo, type LyDo } from '@/lib/reports/ly-do-chot';
import { NO_TEAM, NO_TEAM_NAME, marketerTeams, sellerNames, type MktTeamRef } from '@/lib/reports/sale-nguon';
import { addDays, comparePeriod, vnDayStartUtc } from '@/lib/shared/report-time';
import { compareWindow } from '@/lib/shared/report-time';
import { singleFlight } from '@/lib/shared/heavy-query';
import { teamFilter, type HrUnit } from '@/lib/teams/team';

export const KHONG_MARKETER = '__trong';
export const NHOM = Object.keys(NHOM_LY_DO) as LyDo[];
type Dong = { id: string; pos_id: string; seller_id: string; marketer_id: string | null; note: string | null; created_at: string; status_code: number };
export type DongLyDo = { id: string; name: string; total: number; /** Số đơn theo từng nhóm, cùng thứ tự với `nhom`. */ n: number[] };
export type LyDoReport = { /** Đơn đã giao cho Sale tạo trong kỳ, trừ đơn xoá: mẫu số của % đơn không chốt. */ chia: number; total: number; prevTotal: number; nhom: { id: LyDo; ten: string; n: number; prev: number }[]; sale: DongLyDo[]; mkt: DongLyDo[]; pos: DongLyDo[]; cmp: { start: string; end: string } };
export type DonLyDo = { id: string; posId: string; seller: string; marketer: string; at: string; status: number; note: string; chinh: LyDo; phu: LyDo[] };
export type LocDon = { nhom?: LyDo; sellerId?: string; mktTeam?: string };

type Xep = { chinh: LyDo; phu: LyDo[] };
/** Nhớ kết quả xếp theo nguyên văn ghi chú: kỳ trước, đổi bộ lọc hay mở lại khỏi xếp lại. Quá NHO_TOI_DA thì bỏ mục cũ nhất. */
export const NHO_TOI_DA = 150_000;
const nho = new Map<string, Xep>();
function xep(note: string | null): Xep {
  const k = note ?? '';
  let v = nho.get(k);
  if (!v) {
    const { chinh, phu } = xepLyDo(k);
    v = { chinh, phu };
    if (nho.size >= NHO_TOI_DA) nho.delete(nho.keys().next().value!);
    nho.set(k, v);
  }
  return v;
}

/** Web chạy một luồng: xếp vài chục nghìn ghi chú một mạch thì mọi trang khác đứng theo. Cứ LO_MS thì nhường luồng một nhịp. */
const LO_MS = 20;
export async function xepTheoLo<T extends { note: string | null }>(rows: T[], nhan: (r: T, k: Xep) => void) {
  let tu = performance.now();
  for (const r of rows) {
    nhan(r, xep(r.note));
    if (performance.now() - tu >= LO_MS) { await new Promise((ok) => setTimeout(ok, 0)); tu = performance.now(); }
  }
}

export const cauLyDo = (pos: number, unit: HrUnit | null, cot: string) => `SELECT ${cot} FROM raw_pos_orders
  WHERE pos_id IN (${Array(pos).fill('?').join(',')}) AND created_at>=? AND created_at<? AND status_code IN (0,6) AND (status_code=0 OR first_closed_at IS NULL)${teamFilter('seller_id', 'sale', true, unit)}`;

/** Mẫu số: mọi đơn giao cho Sale tạo trong kỳ, trừ đơn xoá. Cùng cột ngày, cùng người với số đơn không chốt nên tỷ lệ không vượt 100%. */
const demChia = async (db: D1Database, posIds: string[], tuUtc: string, denUtc: string, unit: HrUnit | null) => posIds.length ? (await db.prepare(`SELECT COUNT(*) AS n FROM raw_pos_orders
  WHERE pos_id IN (${Array(posIds.length).fill('?').join(',')}) AND created_at>=? AND created_at<? AND status_code<>7${teamFilter('seller_id', 'sale', true, unit)}`).bind(...posIds, tuUtc, denUtc).first<{ n: number }>())?.n ?? 0 : 0;

async function docDon(db: D1Database, posIds: string[], tuUtc: string, denUtc: string, unit: HrUnit | null, cot = 'id,pos_id,seller_id,marketer_id,note') {
  if (!posIds.length) return [];
  return (await db.prepare(cauLyDo(posIds.length, unit, cot)).bind(...posIds, tuUtc, denUtc).all<Dong>()).results;
}

type HoiLyDo = { posIds: string[]; start: string; end: string; unit?: HrUnit | null; teams: MktTeamRef[] };
const dangTinh = new WeakMap<D1Database, ReturnType<typeof singleFlight<LyDoReport>>>();
/** Cùng bộ lọc đang tính thì chờ chung. Khoá có cả câu SQL vì phạm vi xem của tài khoản nằm trong câu: khác phạm vi thì không dùng chung. */
export function lyDoReport(db: D1Database, o: HoiLyDo): Promise<LyDoReport> {
  let f = dangTinh.get(db);
  if (!f) dangTinh.set(db, f = singleFlight<LyDoReport>());
  return f.run(JSON.stringify([o.posIds, o.start, o.end, cauLyDo(o.posIds.length, o.unit ?? null, 'id'), o.teams]), () => tinhLyDo(db, o));
}

async function tinhLyDo(db: D1Database, o: HoiLyDo): Promise<LyDoReport> {
  const cw = compareWindow(o.end, comparePeriod(o.start, o.end, 'previous')), unit = o.unit ?? null;
  const [nay, truoc, chia] = await Promise.all([
    docDon(db, o.posIds, vnDayStartUtc(o.start), vnDayStartUtc(addDays(o.end, 1)), unit),
    docDon(db, o.posIds, vnDayStartUtc(cw.start), cw.endUtc, unit, 'note'),
    demChia(db, o.posIds, vnDayStartUtc(o.start), vnDayStartUtc(addDays(o.end, 1)), unit),
  ]);
  const teamOf = marketerTeams(o.teams), stt = new Map(NHOM.map((k, i) => [k, i]));
  const n = NHOM.map(() => 0), prev = NHOM.map(() => 0);
  const gom = { sale: new Map<string, DongLyDo>(), mkt: new Map<string, DongLyDo>(), pos: new Map<string, DongLyDo>() };
  const them = (m: Map<string, DongLyDo>, id: string, name: string, i: number) => {
    const d = m.get(id) ?? { id, name, total: 0, n: NHOM.map(() => 0) };
    d.total++; d.n[i]++; m.set(id, d);
  };
  await xepTheoLo(nay, (r, k) => {
    const i = stt.get(k.chinh)!, mk = nguonCua(r.marketer_id, teamOf);
    n[i]++;
    them(gom.sale, r.seller_id, '', i); them(gom.mkt, mk.id, mk.name, i); them(gom.pos, r.pos_id, '', i);
  });
  await xepTheoLo(truoc, (_, k) => { prev[stt.get(k.chinh)!]++; });
  const ten = await sellerNames(db, [...gom.sale.keys()]);
  const ds = (m: Map<string, DongLyDo>) => [...m.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, 'vi'));
  for (const d of gom.sale.values()) d.name = ten.get(d.id) ?? 'Chưa rõ tên';
  return {
    chia, total: nay.length, prevTotal: truoc.length, cmp: { start: cw.start, end: cw.end },
    nhom: NHOM.map((id, i) => ({ id, ten: NHOM_LY_DO[id], n: n[i], prev: prev[i] })),
    sale: ds(gom.sale), mkt: ds(gom.mkt), pos: ds(gom.pos),
  };
}
const nguonCua = (marketer: string | null, teamOf: ReturnType<typeof marketerTeams>) => {
  const m = String(marketer ?? '').trim();
  return m ? teamOf.get(m) ?? { id: NO_TEAM, name: NO_TEAM_NAME } : { id: KHONG_MARKETER, name: 'Không ghi Marketer' };
};

/** Danh sách đơn của một ô, mới nhất trước, có ghi chú gốc và lý do phụ. `tong` là số đơn thật của ô, bằng số vừa bấm. */
export async function lyDoOrders(db: D1Database, o: { posIds: string[]; start: string; end: string; unit?: HrUnit | null; teams: MktTeamRef[]; loc?: LocDon; max?: number }) {
  const teamOf = marketerTeams(o.teams), loc = o.loc ?? {};
  let rows = (await docDon(db, o.posIds, vnDayStartUtc(o.start), vnDayStartUtc(addDays(o.end, 1)), o.unit ?? null, 'id,pos_id,source_order_id,seller_id,marketer_id,note,created_at,status_code') as (Dong & { source_order_id: string | null })[])
    .filter((r) => (!loc.sellerId || r.seller_id === loc.sellerId) && (!loc.mktTeam || nguonCua(r.marketer_id, teamOf).id === loc.mktTeam));
  if (loc.nhom) {
    const giu: typeof rows = [];
    await xepTheoLo(rows, (r, k) => { if (k.chinh === loc.nhom) giu.push(r); });
    rows = giu;
  }
  rows.sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0));
  const lay = rows.slice(0, o.max ?? 500);
  const ten = await sellerNames(db, [...new Set(lay.flatMap((r) => [r.seller_id, String(r.marketer_id ?? '').trim()]).filter(Boolean))]);
  const orders: DonLyDo[] = [];
  await xepTheoLo(lay, (r, k) => {
    const m = String(r.marketer_id ?? '').trim();
    orders.push({ id: r.source_order_id ?? r.id, posId: r.pos_id, seller: ten.get(r.seller_id) ?? 'Chưa rõ tên', marketer: m ? ten.get(m) ?? 'Chưa rõ tên' : '', at: r.created_at, status: r.status_code, note: r.note ?? '', chinh: k.chinh, phu: k.phu });
  });
  return { tong: rows.length, orders };
}
