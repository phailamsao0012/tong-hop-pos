// Số của bảng Top từng bộ phận (28/12/2026): lấy đúng báo cáo của trang bộ phận đó (Tổng quan Sale, CSKH: người bán; Tổng quan MKT: marketer),
// không viết câu tính riêng, để Top và trang luôn cùng một số. Tính một lần cho cả bộ phận; route bỏ người ngoài team trước khi xếp hạng.
import { marketingOverview } from '@/lib/reports/marketing-overview';
import { companyMetrics } from '@/lib/reports/metric-prefs';
import { closeRateBase, closeRateOf } from '@/lib/reports/metrics';
import { overviewReport } from '@/lib/reports/overview-report';
import { TOP_KEY, docCaiDatTop, type BoPhanTop, type CaiDatTop, type NguoiTop } from '@/lib/reports/top-xep';
import { heavyQuery } from '@/lib/shared/heavy-query';
import { ngoaiPhamVi } from '@/lib/shared/seg-lens';
import { MARKETING_TEAMS_KEY, parseMarketingTeams } from '@/lib/teams/marketing-teams';
import { HIDDEN_STAFF_SQL } from '@/lib/teams/team';
import { WEB_TEAMS_KEY, parseWebTeams } from '@/lib/teams/web-teams';

async function docNguoi(db: D1Database, dept: BoPhanTop, posIds: string[], start: string, end: string): Promise<NguoiTop[]> {
  if (dept !== 'mkt') {
    const [report, ms] = await Promise.all([overviewReport({ posIds, start, end, team: dept, noCustomers: true }), companyMetrics()]);
    return report.current.byEmployee.filter((r) => r.sellerId).map((r) => ({
      id: r.sellerId, ten: r.name, mauTiLe: closeRateBase(r, ms.rateBase),
      so: { doanhThu: r.closedNet, don: r.closedOrders, giaTriDon: r.averageOrder, tiLeChot: dept === 'sale' ? closeRateOf(r, ms.rateBase) : null, soVe: null },
    }));
  }
  const p = new URLSearchParams({ basis: 'created', stage: 'confirmed' });
  const [report, an, coPos] = await Promise.all([
    marketingOverview({ role: 'owner' }, p, posIds, start, end, null),
    db.prepare(HIDDEN_STAFF_SQL).all<{ user_id: string }>(),
    db.prepare(`SELECT DISTINCT user_id FROM pos_users WHERE pos_id IN (${posIds.map(() => '?').join(',')})`).bind(...posIds).all<{ user_id: string }>(),
  ]);
  // Người đã nghỉ và người không có tài khoản trên POS đang chọn không vào bảng xếp hạng, như bảng Xếp hạng marketer.
  const nghi = new Set(an.results.map((r) => r.user_id)), co = new Set(coPos.results.map((r) => r.user_id));
  return (report?.byMarketer ?? []).filter((r) => co.has(r.marketerId) && !nghi.has(r.marketerId)).map((r) => ({
    id: r.marketerId, ten: r.marketerName, mauTiLe: r.createdNewPhones,
    so: { doanhThu: r.newNet, don: r.newConfirmed, giaTriDon: r.newConfirmed ? r.newNet / r.newConfirmed : null, tiLeChot: r.createdNewPhones ? Math.min(100, r.newConfirmed / r.createdNewPhones * 100) : null, soVe: r.createdNewPhones },
  }));
}

const NHO_MS = 60_000;
const nho = new WeakMap<object, Map<string, { at: number; value: Promise<NguoiTop[]> }>>();
/** Cả bộ phận, nhớ 60 giây dùng chung cho mọi người xem: sáng ra cả phòng mở trang cùng lúc chỉ tính một lần. */
export function nguoiTop(db: D1Database, dept: BoPhanTop, posIds: string[], start: string, end: string): Promise<NguoiTop[]> {
  const key = JSON.stringify([dept, [...posIds].sort(), start, end]), now = Date.now();
  let kho = nho.get(db);
  if (!kho) nho.set(db, kho = new Map());
  for (const [k, v] of kho) if (now - v.at > NHO_MS) kho.delete(k);
  const co = kho.get(key);
  if (co) return co.value;
  const value = heavyQuery(() => ngoaiPhamVi(() => docNguoi(db, dept, posIds, start, end)));
  kho.set(key, { at: now, value });
  value.catch(() => kho.delete(key));
  return value;
}

/** Người cùng team với các tài khoản POS này, gồm chính họ. Chưa vào team nào thì chỉ có chính họ. */
export async function nguoiCungTeam(db: D1Database, dept: BoPhanTop, minh: readonly string[]): Promise<string[]> {
  const v = (await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(dept === 'mkt' ? MARKETING_TEAMS_KEY : WEB_TEAMS_KEY).first<{ value: string }>())?.value;
  const team: { memberIds: string[] }[] = dept === 'mkt' ? parseMarketingTeams(v) : parseWebTeams(v).filter((t) => t.dept === dept);
  return [...new Set([...minh, ...team.filter((t) => t.memberIds.some((id) => minh.includes(id))).flatMap((t) => t.memberIds)])];
}

export const caiDatTop = async (db: D1Database): Promise<CaiDatTop> => docCaiDatTop((await db.prepare('SELECT value FROM app_settings WHERE key=?').bind(TOP_KEY).first<{ value: string }>())?.value);
export const luuCaiDatTop = (db: D1Database, v: CaiDatTop) => db.prepare('INSERT INTO app_settings(key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at').bind(TOP_KEY, JSON.stringify(v), new Date().toISOString()).run();
