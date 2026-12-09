// KPI tháng hiện tại theo bộ phận × POS, chia ngày (anh Vũ 12/11/2026). Dùng ở Tổng quan (khối Sale / CSKH / MKT).
// Đã đạt:
// - Sale / CSKH: doanh thu đơn do người bán thuộc bộ phận chốt (chờ xác nhận trở đi), theo NGÀY TẠO đơn (27/11/2026), cùng cách khối Sale / CSKH Tổng quan,
//   nhưng KHÔNG trừ đơn hủy / hoàn về sau ("đã chốt là chốt"); chỉ bỏ đơn xoá.
// - MKT: DT New = đơn có Marketer được tính, người bán thuộc Sale, đã xác nhận, theo ngày tạo đơn (27/11/2026); không trừ hủy / hoàn.
// Chỉ tính các POS đang chọn (quy tắc POS là lớp tính đầu tiên).
import { env } from 'cloudflare:workers';
import { MKT_STAFF, teamSubquery } from '@/lib/teams/team';
import { addDays, todayVn, vnRangeUtc } from '@/lib/shared/report-time';
import { kpiStatsReady, revenueDate } from '@/lib/reports/stats';
import { kpiDay, type KpiDay } from '@/lib/kpi/kpi-day';
import { DEPT_POS_DEPTS, type DeptPosDept } from '@/lib/kpi/targets';

const NET = 'COALESCE(o.net_total,COALESCE(o.current_total,0)-COALESCE(o.total_discount,0))';
/** Đơn đã từng chốt của người bán thuộc bộ phận (kể cả hủy / hoàn về sau, bỏ đơn xoá) = cột KPI_COLUMNS của stats_daily. */
const everClosed = (team: 'sale' | 'cskh') => `o.first_closed_at IS NOT NULL AND o.status_code<>7 AND o.seller_id IN ${teamSubquery(team)}`;
/** Cùng số đọc từ stats_daily cho các ngày VN fromDay..toDay (cột today = 0). */
export function everClosedStats(db: D1Database, posIds: string[], fromDay: string, toDay: string, team: 'sale' | 'cskh') {
  return db.prepare(`SELECT pos_id AS pos, SUM(ever_closed_net) AS net, 0 AS today FROM stats_daily WHERE pos_id IN (${posIds.map(() => '?').join(',')})
    AND day>=? AND day<=? AND seller_id IN ${teamSubquery(team)} GROUP BY 1 HAVING SUM(ever_closed_orders)>0`).bind(...posIds, fromDay, toDay);
}
/** Cộng hai kết quả theo POS (sổ tới hôm qua + đơn gốc hôm nay). */
function mergePos(a: D1Result, b: D1Result) {
  const m = new Map<string, { pos: string; net: number; today: number }>();
  for (const r of [...a.results, ...b.results] as { pos: string; net: number; today: number }[]) {
    const c = m.get(r.pos) ?? { pos: r.pos, net: 0, today: 0 };
    c.net += Number(r.net ?? 0); c.today += Number(r.today ?? 0); m.set(r.pos, c);
  }
  return { results: [...m.values()] };
}

export type KpiDayDept = { dept: DeptPosDept; kpi: KpiDay | null; byPos: { posId: string; goal: number; achieved: number; achievedToday: number }[] };
export type KpiDayReport = { month: string; today: string; depts: Record<DeptPosDept, KpiDayDept> };

export async function kpiDayReport(posIds: string[]): Promise<KpiDayReport> {
  const today = todayVn();
  const month = today.slice(0, 7);
  const { startUtc: monthStart, endUtc } = vnRangeUtc(`${month}-01`, today);
  const { startUtc: todayStart } = vnRangeUtc(today, today);
  const ph = posIds.map(() => '?').join(',');
  const sumBy = (where: string, at: string) => env.DB.prepare(`SELECT o.pos_id AS pos, COALESCE(SUM(${NET}),0) AS net, COALESCE(SUM(CASE WHEN ${at}>=? THEN ${NET} ELSE 0 END),0) AS today
    FROM raw_pos_orders o WHERE o.pos_id IN (${ph}) AND ${at}>=? AND ${at}<? AND ${where} GROUP BY 1`).bind(todayStart, ...posIds, monthStart, endUtc);
  // Hôm nay: chỉ đơn tạo hôm nay (net = today) để cộng với số sổ tới hôm qua.
  const sumToday = (where: string) => env.DB.prepare(`SELECT o.pos_id AS pos, COALESCE(SUM(${NET}),0) AS net, COALESCE(SUM(${NET}),0) AS today
    FROM raw_pos_orders o WHERE o.pos_id IN (${ph}) AND ${revenueDate('o.')}>=? AND ${revenueDate('o.')}<? AND ${where} GROUP BY 1`).bind(...posIds, todayStart, endUtc);
  const statsOk = await kpiStatsReady(env.DB);
  const results = await env.DB.batch([
    env.DB.prepare("SELECT ref_id, revenue FROM targets WHERE month=? AND scope='dept_pos'").bind(month),
    ...(statsOk ? [
      // Sổ đêm (06/12/2026): đầu tháng tới hôm qua đọc cột KPI của stats_daily (cùng điều kiện, cùng ngày tạo đơn); hôm nay đọc đơn gốc.
      everClosedStats(env.DB, posIds, `${month}-01`, addDays(today, -1), 'sale'), sumToday(everClosed('sale')),
      everClosedStats(env.DB, posIds, `${month}-01`, addDays(today, -1), 'cskh'), sumToday(everClosed('cskh')),
    ] : [sumBy(everClosed('sale'), revenueDate('o.')), sumBy(everClosed('cskh'), revenueDate('o.'))]),
    sumBy(`o.first_confirmed_at IS NOT NULL AND o.status_code NOT IN (0,17,7) AND NULLIF(TRIM(o.marketer_id),'') IS NOT NULL AND o.marketer_id IN ${MKT_STAFF} AND o.seller_id IN ${teamSubquery('sale')}`, revenueDate('o.')),
    env.DB.prepare('SELECT value FROM app_settings WHERE key=?').bind(`target_emp_pos:${month}`),
    env.DB.prepare("SELECT pos_user_id AS id, team FROM hr_pos_team WHERE team IN ('sale','cskh')"),
  ]);
  const [goals, ...rest] = results;
  const [sale, cskh] = statsOk ? [mergePos(rest[0], rest[1]), mergePos(rest[2], rest[3])] : [rest[0], rest[1]];
  const [mkt, empPos, hrTeam] = rest.slice(statsOk ? 4 : 2);
  // KPI đặt theo từng người × POS (anh Vũ 12/11/2026): KPI bộ phận ở một POS = cộng KPI của người thuộc bộ phận đó ở POS đó; có thì dùng thay dept_pos.
  const deptOf = new Map((hrTeam.results as { id: string; team: string }[]).map((r) => [r.id, r.team]));
  const fromPeople = new Map<string, number>();
  try {
    const raw = JSON.parse((empPos.results as { value: string }[])[0]?.value ?? 'null') as Record<string, Record<string, number>> | null;
    for (const [id, m] of Object.entries(raw ?? {})) {
      const d = deptOf.get(id);
      if (!d) continue;
      for (const [pos, v] of Object.entries(m)) fromPeople.set(`${d}:${pos}`, (fromPeople.get(`${d}:${pos}`) ?? 0) + (Number(v) || 0));
    }
  } catch { /* JSON hỏng: dùng dept_pos */ }
  const goalMap = new Map((goals.results as { ref_id: string; revenue: number }[]).map((r) => [r.ref_id, Number(r.revenue)]));
  for (const [k, v] of fromPeople) goalMap.set(k, v);
  const actual = { sale, cskh, mkt };
  const depts = Object.fromEntries(DEPT_POS_DEPTS.map((dept) => {
    const rows = new Map((actual[dept].results as { pos: string; net: number; today: number }[]).map((r) => [r.pos, r]));
    const byPos = posIds.map((posId) => ({ posId, goal: goalMap.get(`${dept}:${posId}`) ?? 0, achieved: Number(rows.get(posId)?.net ?? 0), achievedToday: Number(rows.get(posId)?.today ?? 0) }));
    const goal = byPos.reduce((a, r) => a + r.goal, 0);
    // Chỉ cộng đã đạt của POS có đặt KPI, để % và thiếu/dư so đúng phạm vi KPI.
    const withGoal = byPos.filter((r) => r.goal > 0);
    const achieved = withGoal.reduce((a, r) => a + r.achieved, 0), achievedToday = withGoal.reduce((a, r) => a + r.achievedToday, 0);
    return [dept, { dept, kpi: kpiDay({ goal, today, achieved, achievedToday }), byPos }];
  })) as Record<DeptPosDept, KpiDayDept>;
  return { month, today, depts };
}
