// Số của từng người cho trang Cảnh báo (28/12/2026): lấy đúng báo cáo của trang tính ra số đó, không viết câu tính riêng, để cảnh báo và web luôn cùng một số.
import type { BoPhanCb, ChiSoCb, SoNguoi } from '@/lib/canh-bao/luat';
import { kpiActual } from '@/lib/kpi/kpi-pace';
import { listTargets } from '@/lib/kpi/targets';
import { mktTotal } from '@/lib/ops/ad-costs';
import { demCuocNhanh } from '@/lib/reports/calls-daily';
import { companyMetrics } from '@/lib/reports/metric-prefs';
import { cancelRateOf, closeRateBase, closeRateOf, returnRateOf } from '@/lib/reports/metrics';
import { mktAnalytics } from '@/lib/reports/mkt-analytics';
import { overviewReport } from '@/lib/reports/overview-report';
import { heavyQuery } from '@/lib/shared/heavy-query';
import { POS } from '@/lib/shared/report-model';
import { ngoaiPhamVi } from '@/lib/shared/seg-lens';
import { MARKETING_TEAMS_KEY, parseMarketingTeams } from '@/lib/teams/marketing-teams';
import { HIDDEN_STAFF_SQL } from '@/lib/teams/team';
import { WEB_TEAMS_KEY, parseWebTeams } from '@/lib/teams/web-teams';

export type TeamCb = { id: string; ten: string; boPhan: BoPhanCb; nguoi: string[] };
export async function docTeam(db: D1Database): Promise<TeamCb[]> {
  const r = await db.prepare('SELECT key,value FROM app_settings WHERE key IN (?,?)').bind(WEB_TEAMS_KEY, MARKETING_TEAMS_KEY).all<{ key: string; value: string }>();
  const gia = new Map(r.results.map((x) => [x.key, x.value]));
  return [...parseWebTeams(gia.get(WEB_TEAMS_KEY)).map((t) => ({ id: t.id, ten: t.name, boPhan: t.dept as BoPhanCb, nguoi: t.memberIds })),
    ...parseMarketingTeams(gia.get(MARKETING_TEAMS_KEY)).map((t) => ({ id: t.id, ten: t.name, boPhan: 'mkt' as const, nguoi: t.memberIds }))];
}

type Tho = { id: string; ten: string; v: number | null; mau: number | null };
async function doc(db: D1Database, chiSo: ChiSoCb, boPhan: BoPhanCb, posIds: string[], team: TeamCb[], today: string, now: number): Promise<Tho[]> {
  const dauThang = `${today.slice(0, 7)}-01`;
  if (chiSo === 'gia') {
    const qc = await mktAnalytics({ posIds, start: today, end: today });
    return qc.people.map((r) => { const t = mktTotal([r]); return { id: r.id, ten: r.name, v: t.costPerLead === null ? null : t.costPerLead / 1000, mau: t.covered.phones }; });
  }
  if (boPhan === 'mkt') return [];
  if (chiSo === 'goi') {
    // Người chưa ghi cuộc nào cũng phải có mặt, nên đi từ danh sách team CSKH chứ không từ các ghi chú.
    const ids = [...new Set(team.filter((t) => t.boPhan === 'cskh').flatMap((t) => t.nguoi))].filter((id) => /^[\w-]{1,64}$/.test(id));
    if (!ids.length) return [];
    const [dem, ten] = await Promise.all([
      demCuocNhanh(db, { posIds, start: today, end: today, authorSql: ` AND n.author_id IN (${ids.map((id) => `'${id}'`).join(',')})`, now }),
      db.prepare("SELECT user_id AS id, MAX(name) AS ten FROM pos_users WHERE name<>'' AND user_id IN (SELECT value FROM json_each(?)) GROUP BY user_id").bind(JSON.stringify(ids)).all<{ id: string; ten: string }>(),
    ]);
    const cuoc = new Map<string, number>();
    for (const r of dem) cuoc.set(r.authorId, (cuoc.get(r.authorId) ?? 0) + r.tong.cuoc);
    return ten.results.map((r) => ({ id: r.id, ten: r.ten, v: cuoc.get(r.id) ?? 0, mau: null }));
  }
  const [bao, ms, muc] = await Promise.all([
    overviewReport({ posIds, start: chiSo === 'chot' ? today : dauThang, end: today, team: boPhan, noCustomers: true }), companyMetrics(), chiSo === 'kpi' ? listTargets(today.slice(0, 7)) : [],
  ]);
  const soNgay = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 0)).getUTCDate();
  const kpi = new Map(muc.filter((t) => t.scope === 'employee').map((t) => [t.refId, t.revenue]));
  return bao.current.byEmployee.filter((r) => r.sellerId).map((r) => {
    const nguoi = { id: r.sellerId, ten: r.name };
    if (chiSo === 'chot') return { ...nguoi, v: closeRateOf(r, ms.rateBase), mau: closeRateBase(r, ms.rateBase) };
    if (chiSo === 'huy') return { ...nguoi, v: cancelRateOf(r), mau: r.orders };
    if (chiSo === 'hoan') {
      const v = returnRateOf(r, ms.returnBase), hoan = r.groups.returned.orders;
      return { ...nguoi, v, mau: ms.returnBase === 'shipped' ? r.groups.shipping.orders + r.groups.delivered.orders + hoan : ms.returnBase === 'closed' ? r.closedOrders : r.orders };
    }
    const denNay = kpiActual(kpi.get(r.sellerId), today.slice(0, 7), today, soNgay);
    return { ...nguoi, v: denNay ? r.closedNet / denNay * 100 : null, mau: null };
  });
}

const NHO_MS = 60_000;
const nho = new WeakMap<object, Map<string, { at: number; value: Promise<SoNguoi[]> }>>();
/** Số lúc này của mọi người trong bộ phận, trên các POS chọn (rỗng = mọi POS). Người đã nghỉ không có mặt. Nhớ 60 giây. */
export function soNguoi(db: D1Database, chiSo: ChiSoCb, boPhan: BoPhanCb, pos: readonly string[], today: string, now = Date.now()): Promise<SoNguoi[]> {
  const co = POS.map((p) => p.id as string), posIds = pos.length ? co.filter((p) => pos.includes(p)) : co, key = JSON.stringify([chiSo, boPhan, posIds, today]);
  let kho = nho.get(db);
  if (!kho) nho.set(db, kho = new Map());
  for (const [k, x] of kho) if (now - x.at > NHO_MS) kho.delete(k);
  const cu = kho.get(key);
  if (cu) return cu.value;
  const value = heavyQuery(() => ngoaiPhamVi(async () => {
    if (!posIds.length) return [];
    const team = await docTeam(db);
    const [tho, an] = await Promise.all([doc(db, chiSo, boPhan, posIds, team, today, now), db.prepare(HIDDEN_STAFF_SQL).all<{ user_id: string }>()]);
    const nghi = new Set(an.results.map((r) => r.user_id));
    return tho.filter((r): r is Tho & { v: number } => r.v !== null && !nghi.has(r.id) && !r.id.startsWith('sheet:'))
      .map((r) => ({ ...r, team: team.filter((t) => t.boPhan === boPhan && t.nguoi.includes(r.id)).map((t) => t.id) }));
  }));
  kho.set(key, { at: now, value });
  value.catch(() => kho.delete(key));
  return value;
}
