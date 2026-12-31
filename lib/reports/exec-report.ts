// Tách khỏi app/api/reports/exec/route.ts (cải tổ B4, 05/11/2026): chỉ dời chỗ, câu SQL và số liệu giữ nguyên.
import { env } from 'cloudflare:workers';
import { addDays, compareWindow, todayVn, vnDayStartUtc, vnRangeUtc } from '@/lib/shared/report-time';
import { CLOSED, NET, revenueDate } from '@/lib/reports/stats';
import { MKT_STAFF, countedFilter, scopeSet, teamFilter } from '@/lib/teams/team';
import { mktClosedStatus } from '@/lib/reports/mkt-closed';
import { parseScope } from '@/lib/shared/seg-lens';
import { coPhamViTeam, mscopeSql, teamDatabase } from '@/lib/shared/scope-filter';
import { statsDailySource } from '@/lib/pancake/order-segments';
import { mktStatsReady } from '@/lib/reports/stats-mkt';

// Màn Điều hành (kế hoạch quản trị, giai đoạn 2b · 26/09/2026): tiến độ tháng và ba bộ phận.
// - daily: doanh thu đơn chốt từng ngày từ đầu tháng tới hôm nay (để vẽ cộng dồn so mục tiêu và dự báo cuối tháng).
// - teams: doanh thu đơn chốt từ đầu tháng của Sale, CSKH (theo người bán thuộc bộ phận) và đơn có Marketer (số MKT đưa về),
//   so với cùng số ngày đầu tháng trước. Đơn chốt = từ Chờ xác nhận trở đi, theo ngày tạo đơn (27/11/2026).
// `asked` = ?month=YYYY-MM của kỳ đang chọn.
export async function execReport(posIds: string[], asked: string, p: URLSearchParams = new URLSearchParams()) {
  // Leader, Mentor (31/12/2026): chỉ số của team. Sale / CSKH lọc theo người bán ngay trên bảng tính sẵn; team MKT lọc theo Marketer nên đọc đơn gốc.
  const chiTeam = coPhamViTeam(p), wscope = parseScope(p.get('wscope')), theoMkt = p.has('mscope'), db = chiTeam ? teamDatabase(env.DB, p) : env.DB;
  const TEAM = wscope ? ` AND seller_id IN ${scopeSet(wscope)}` : '';
  // ?month=YYYY-MM: theo tháng của kỳ đang chọn (anh Vũ 04/11/2026 "chọn tháng trước rồi mà xu hướng vẫn tháng 11").
  // Tháng đã qua thì tính trọn tháng; tháng này hoặc sai dạng thì như cũ (tới hôm nay).
  const now = todayVn();
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(asked) && asked < now.slice(0, 7) ? asked : now.slice(0, 7);
  const monthStart = `${month}-01`;
  const daysInMonth = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
  const today = month === now.slice(0, 7) ? now : `${month}-${String(daysInMonth).padStart(2, '0')}`;
  const day = Number(today.slice(8, 10));
  const prevStart = (() => { const d = new Date(`${monthStart}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 10); })();
  const prevDays = new Date(Date.UTC(Number(prevStart.slice(0, 4)), Number(prevStart.slice(5, 7)), 0)).getUTCDate();
  const prevEnd = addDays(prevStart, Math.min(day, prevDays) - 1);
  // Tháng trước lấy tới cùng giờ hiện tại của ngày tương ứng (yêu cầu 30/09/2026).
  const cur = vnRangeUtc(monthStart, today), prev = compareWindow(today, { start: prevStart, end: prevEnd });
  const ph = posIds.map(() => '?').join(',');
  // Ngày đủ đọc bảng tính sẵn theo ngày tạo đơn (stats_daily: tổng, Sale, CSKH lọc theo người bán; stats_daily_mkt: Số MKT, như Xu hướng).
  // Đơn gốc chỉ còn ngày cuối của tháng trước khi bị cắt tới cùng giờ hiện tại (07/12/2026, Điều hành mở nhanh đợt 2: trước đây 6 câu quét
  // đơn gốc cả kỳ làm màn chờ 28 giây khi DB lạnh). Số không đổi: cùng điều kiện CLOSED / người được tính / team, cùng ngày tạo đơn giờ VN.
  // Chỉ người được tính doanh số (tên có hậu tố MKT / CSKH / SALE, lib/team.ts).
  const statsWhere = `pos_id IN (${ph}) AND day>=? AND day<=?${countedFilter('seller_id')}${TEAM}`;
  // Bảng đang dựng lại theo ngày tạo đơn thì đọc bảng ảo từ đơn gốc (statsDailySource), không trộn hai cách tính.
  const prevFullEnd = prev.cutoff ? addDays(prevEnd, -1) : prevEnd;
  const [src, prevSrc, mktReady] = await Promise.all([
    statsDailySource(db, posIds, monthStart, today, theoMkt),
    statsDailySource(db, posIds, prevStart, prevFullEnd, theoMkt),
    mktStatsReady(env.DB),
  ]);
  const stat = (extra: string, from: string, to: string, s = src) =>
    db.prepare(`${s.sql}SELECT COALESCE(SUM(closed_orders),0) AS n, COALESCE(SUM(closed_net),0) AS net FROM stats_daily WHERE ${statsWhere}${extra}`).bind(...s.binds, ...posIds, from, to);
  // Tổng chỉ người bán được tính; Sale / CSKH đã lọc trong teamFilter, Số MKT lọc theo Marketer (không theo người bán) như các màn khác.
  // Doanh thu theo ngày tạo đơn (revenueDate, 27/11/2026), cùng bảng stats_daily.
  const base = `pos_id IN (${ph}) AND ${CLOSED} AND ${revenueDate()}>=? AND ${revenueDate()}<?`;
  const SELLER = countedFilter('seller_id');
  // Phần ngày cuối bị cắt giờ của tháng trước (không có thì câu rỗng).
  const tail = prev.cutoff ? { startUtc: vnDayStartUtc(prevEnd), endUtc: prev.endUtc } : null;
  const raw = (extra: string, r: { startUtc: string; endUtc: string } | null) => r
    ? db.prepare(`SELECT COUNT(*) AS n, COALESCE(SUM(${NET}),0) AS net FROM raw_pos_orders WHERE ${base}${extra}`).bind(...posIds, r.startUtc, r.endUtc)
    : db.prepare('SELECT 0 AS n, 0 AS net');
  const MKT = ` AND NULLIF(TRIM(marketer_id),'') IS NOT NULL AND marketer_id IN ${MKT_STAFF}`;
  // Số MKT: đơn đã xác nhận (không tính Chờ xác nhận), theo ngày tạo đơn (27/11/2026), cùng cách Tổng quan POS / Marketing.
  const mktRaw = (r: { startUtc: string; endUtc: string } | null) => r
    ? db.prepare(`SELECT COUNT(*) AS n, COALESCE(SUM(${NET}),0) AS net FROM raw_pos_orders WHERE pos_id IN (${ph}) AND created_at>=? AND created_at<? AND first_confirmed_at IS NOT NULL AND ${mktClosedStatus('status_code')}${MKT}`).bind(...posIds, r.startUtc, r.endUtc)
    : db.prepare('SELECT 0 AS n, 0 AS net');
  // Bảng Số MKT chưa điền đủ lịch sử thì quét đơn gốc cả kỳ như trước.
  const mktStat = (from: string, to: string) =>
    db.prepare(`SELECT COALESCE(SUM(orders),0) AS n, COALESCE(SUM(net),0) AS net FROM stats_daily_mkt WHERE pos_id IN (${ph}) AND day>=? AND day<=? AND marketer_id IN ${MKT_STAFF}${mscopeSql(p, 'marketer_id')}`).bind(...posIds, from, to);
  const mktCur = mktReady ? [mktStat(monthStart, today)] : [mktRaw(cur)];
  const mktPrev = mktReady ? [mktStat(prevStart, prevFullEnd), mktRaw(tail)] : [mktRaw(prev)];
  // Mỗi phần: các câu cộng lại thành một số (ngày đủ + phần cắt giờ).
  const prevOf = (extra: string) => [stat(extra, prevStart, prevFullEnd, prevSrc), raw(extra, tail)];
  const saleF = teamFilter('seller_id', 'sale'), cskhF = teamFilter('seller_id', 'cskh');
  const parts = [
    { key: 'sale', label: 'Sale', cur: [stat(saleF, monthStart, today)], prev: prevOf(saleF) },
    { key: 'cskh', label: 'CSKH', cur: [stat(cskhF, monthStart, today)], prev: prevOf(cskhF) },
    { key: 'mkt', label: 'Số MKT đưa về', cur: mktCur, prev: mktPrev },
  ].filter((t) => !chiTeam || theoMkt === (t.key === 'mkt'));
  const groups = [[stat('', monthStart, today)], prevOf(SELLER), ...parts.flatMap((t) => [t.cur, t.prev])];
  const [daily, ...flat] = await db.batch([
    db.prepare(`${src.sql}SELECT day, COALESCE(SUM(closed_orders),0) AS n, COALESCE(SUM(closed_net),0) AS net FROM stats_daily WHERE ${statsWhere} GROUP BY day ORDER BY day`).bind(...src.binds, ...posIds, monthStart, today),
    ...groups.flat(),
  ]);
  let at = 0;
  const sums = groups.map((g) => flat.slice(at, (at += g.length)));
  const one = (rs: D1Result[]) => rs.reduce((a, r) => { const x = (r.results[0] ?? {}) as { n?: number; net?: number }; return { orders: a.orders + Number(x.n ?? 0), net: a.net + Number(x.net ?? 0) }; }, { orders: 0, net: 0 });
  return {
    month, today, day, daysInMonth, prevStart, prevEnd, prevCutoff: prev.cutoff,
    daily: (daily.results as { day: string; n: number; net: number }[]).map((r) => ({ day: r.day, orders: Number(r.n), net: Number(r.net) })),
    total: one(sums[0]), prevTotal: one(sums[1]),
    teams: parts.map((t, i) => ({ key: t.key, label: t.label, current: one(sums[2 + i * 2]), previous: one(sums[3 + i * 2]) })),
    definitions: {
      teams: 'Sale = đơn của người bán thuộc bộ phận Sale; CSKH = đơn của người bán thuộc bộ phận CSKH; Số MKT = đơn đã xác nhận có Marketer được tính doanh số (tên có hậu tố MKT…), theo ngày tạo đơn. Chỉ tính người có hậu tố MKT, CSKH, SALE trong tên Pancake. Một đơn có thể vừa là số MKT vừa thuộc Sale / CSKH, nên ba thanh không cộng thành tổng.',
      pace: 'So cùng số ngày đầu tháng trước, ngày cuối tính tới cùng giờ hiện tại. Dự báo cuối tháng = doanh thu trung bình mỗi ngày đã qua × số ngày của tháng.',
    },
  };
}
