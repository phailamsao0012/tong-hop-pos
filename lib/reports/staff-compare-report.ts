// Tách khỏi app/api/reports/staff-compare/route.ts (cải tổ B4, 05/11/2026): chỉ dời chỗ, câu SQL và số liệu giữ nguyên.
import { parseStatus, statusSql } from '@/lib/pancake/order-status';
import { VN_OFFSET_HOURS, addDays, compareWindow, daysBetween, todayVn, vnDayStartUtc, vnRangeUtc } from '@/lib/shared/report-time';
import { CLOSED, revenueDate, revenueStatsReady } from '@/lib/reports/stats';
import { teamFilter, type HrUnit, type Team } from '@/lib/teams/team';
import { buildCompareChart } from '@/lib/reports/compare-chart';
import { hourlyThrough } from '@/lib/reports/so-theo-gio';

// So cùng kỳ cho bảng Từng nhân viên ở Tổng quan Sale / CSKH (anh Vũ 12/10/2026: "biểu đồ mini để xem so với cùng kì… tôi muốn có tùy chọn").
// ?mode=previous|weekday|monthday|year (lib/report-time.ts shiftPeriod) &step=1.. hoặc ?mode=custom&cstart=&cend=.
// Cùng phạm vi đơn với /api/reports/product-groups (bộ phận, team, NV chăm sóc, trạng thái, thẻ đơn) để số khớp bảng.
// Kỳ đang xem kết thúc hôm nay thì kỳ so cắt ở cùng giờ (compareWindow). Kỳ một ngày: chuỗi theo giờ; dài hơn: theo ngày thứ mấy của kỳ.
const NET = 'COALESCE(o.net_total,COALESCE(o.current_total,0)-COALESCE(o.total_discount,0))';

/** Thân JSON (chuỗi) cho một bộ lọc đã kiểm; `db` theo lens MKT nếu có. Route giữ phần nhớ 3 phút. */
export async function staffCompareBody(p: URLSearchParams, start: string, end: string, modeParam: string, range: { start: string; end: string }, posIds: string[], db: D1Database, team: Team, unit: HrUnit | null) {
  const status = parseStatus(p.get('status'));
  const cdate = revenueDate('o.'); // theo ngày tạo đơn (27/11/2026), mọi trạng thái lọc
  const cwhere = status.isDefault ? `o.${CLOSED}` : statusSql(status, 'o.status_code');
  const staffCol = p.get('by') === 'care' ? "COALESCE(NULLIF(o.care_id,''),o.seller_id)" : 'o.seller_id';
  const tag = (p.get('tag') ?? '').trim().slice(0, 120);
  const staffIds = (p.get('staffIds') ?? '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 200);
  const ph = posIds.map(() => '?').join(',');
  const scope = `o.pos_id IN (${ph})${teamFilter(staffCol, team, true, unit)}${tag ? ' AND instr(o.tags_json, ?)>0' : ''}${staffIds.length ? ` AND ${staffCol} IN (${staffIds.map(() => '?').join(',')})` : ''}`;
  const scopeBinds = [...posIds, ...(tag ? [`"name":${JSON.stringify(tag)}`] : []), ...staffIds];

  const cur = vnRangeUtc(start, end);
  const cmp = compareWindow(end, range);
  // Hai kỳ đều một ngày: so theo giờ (hôm nay tới giờ này so hôm qua tới cùng giờ); còn lại theo ngày thứ mấy của kỳ.
  const hourly = start === end && range.start === range.end;
  const bucketOf = (col: string) => { const local = `datetime(${col},'+${VN_OFFSET_HOURS} hours')`; return hourly ? `CAST(strftime('%H',${local}) AS INTEGER)` : `date(${local})`; };

  // Mỗi kỳ hai lượt: đơn chốt theo (người, ngày/giờ chốt) và số chia theo (người, ngày/giờ tạo). Tổng và chuỗi của cả đội cộng từ đây.
  const rawPair = (from: string, to: string) => [
    db.prepare(`SELECT ${staffCol} AS s, ${bucketOf(cdate)} AS b, COUNT(*) AS n, COALESCE(SUM(${NET}),0) AS net FROM raw_pos_orders o WHERE ${scope} AND ${cdate}>=? AND ${cdate}<? AND ${cwhere} GROUP BY 1,2`).bind(...scopeBinds, from, to),
    db.prepare(`SELECT ${staffCol} AS s, ${bucketOf('o.created_at')} AS b, COUNT(*) AS n, SUM(CASE WHEN o.${CLOSED} THEN 1 ELSE 0 END) AS c FROM raw_pos_orders o WHERE ${scope} AND o.created_at>=? AND o.created_at<? AND o.status_code<>7 GROUP BY 1,2`).bind(...scopeBinds, from, to),
  ];
  // Sổ đêm (06/12/2026): theo người bán, trạng thái mặc định, không lọc thẻ, theo ngày thì các ngày đã trọn đọc stats_daily
  // (đơn chốt = closed_*, số chia = orders, đã chốt = closed_orders, cùng ngày tạo đơn và cùng CLOSED); hôm nay và ngày cắt giờ của kỳ so
  // vẫn đọc đơn gốc. Bộ lọc khác (theo NV chăm sóc, thẻ, trạng thái, so theo giờ) quét đơn gốc như trước.
  const statsOk = !hourly && status.isDefault && staffCol === 'o.seller_id' && !tag && await revenueStatsReady(db);
  const yesterday = addDays(todayVn(), -1);
  const statsPair = (fromDay: string, toDay: string) => [
    db.prepare(`SELECT o.seller_id AS s, o.day AS b, SUM(o.closed_orders) AS n, COALESCE(SUM(o.closed_net),0) AS net FROM stats_daily o WHERE ${scope} AND o.day>=? AND o.day<=? GROUP BY 1,2 HAVING SUM(o.closed_orders)>0`).bind(...scopeBinds, fromDay, toDay),
    db.prepare(`SELECT o.seller_id AS s, o.day AS b, SUM(o.orders) AS n, SUM(o.closed_orders) AS c FROM stats_daily o WHERE ${scope} AND o.day>=? AND o.day<=? GROUP BY 1,2 HAVING SUM(o.orders)>0`).bind(...scopeBinds, fromDay, toDay),
  ];
  // Sổ đêm theo giờ (06/12/2026, lib/reports/so-theo-gio.ts): so theo giờ, cùng bộ lọc như trên (không lens MKT: lens lọc đơn gốc theo
  // Marketer ngay trong câu FROM raw_pos_orders), một ngày TRỌN đã qua đọc stats_hourly (closed_* và created_orders theo giờ tạo đơn,
  // cùng CLOSED / status_code<>7). Hôm nay và ngày kỳ so bị cắt giờ vẫn đọc đơn gốc.
  const lensOn = !!p.get('mktTeam') && p.get('mktTeam') !== '__all';
  const through = hourly && status.isDefault && staffCol === 'o.seller_id' && !tag && !lensOn ? await hourlyThrough(db) : null;
  const hourPair = (day: string) => [
    db.prepare(`SELECT o.seller_id AS s, o.hour AS b, SUM(o.closed_orders) AS n, COALESCE(SUM(o.closed_net),0) AS net FROM stats_hourly o WHERE ${scope} AND o.day=? GROUP BY 1,2 HAVING SUM(o.closed_orders)>0`).bind(...scopeBinds, day),
    db.prepare(`SELECT o.seller_id AS s, o.hour AS b, SUM(o.created_orders) AS n, SUM(o.closed_orders) AS c FROM stats_hourly o WHERE ${scope} AND o.day=? GROUP BY 1,2 HAVING SUM(o.created_orders)>0`).bind(...scopeBinds, day),
  ];
  /** Một kỳ (ngày VN fromDay..toDay, kết thúc thật ở toUtc): [câu đơn chốt…], [câu số chia…]. */
  const period = (fromDay: string, toDay: string, fromUtc: string, toUtc: string) => {
    if (through !== null && fromDay === toDay && toDay <= yesterday && toDay <= through && fromUtc === vnDayStartUtc(fromDay) && toUtc === vnDayStartUtc(addDays(toDay, 1))) {
      const [a, b] = hourPair(fromDay); return { closed: [a], created: [b] };
    }
    if (!statsOk) { const [a, b] = rawPair(fromUtc, toUtc); return { closed: [a], created: [b] }; }
    const lastFull = toUtc === vnDayStartUtc(addDays(toDay, 1)) ? toDay : addDays(toDay, -1);
    const fullEnd = lastFull < yesterday ? lastFull : yesterday;
    const out = { closed: [] as D1PreparedStatement[], created: [] as D1PreparedStatement[] };
    if (fullEnd >= fromDay) { const [a, b] = statsPair(fromDay, fullEnd); out.closed.push(a); out.created.push(b); }
    const restFrom = fullEnd >= fromDay ? vnDayStartUtc(addDays(fullEnd, 1)) : fromUtc;
    if (restFrom < toUtc) { const [a, b] = rawPair(restFrom, toUtc); out.closed.push(a); out.created.push(b); }
    return out;
  };
  const parts = [period(start, end, cur.startUtc, cur.endUtc), period(range.start, range.end, cmp.startUtc, cmp.endUtc)];
  const order = parts.flatMap((x) => [x.closed, x.created]);
  const flat = await db.batch(order.flat());
  // Gộp lại đúng 4 nhóm dòng như trước: [chốt kỳ này, chia kỳ này, chốt kỳ so, chia kỳ so].
  let k = 0;
  const res = order.map((group) => ({ results: group.flatMap(() => flat[k++].results) }));

  type Cell = { closed: number; closedNet: number; created: number; createdClosed: number };
  const blank = (): Cell => ({ closed: 0, closedNet: 0, created: 0, createdClosed: 0 });
  // Chuỗi từng người cho ô "lên xuống" ở bảng: gộp tối đa SERIES_MAX điểm (kỳ dài thì mỗi điểm vài ngày).
  const SERIES_MAX = 31;
  const side = (offset: number, from: string, length: number) => {
    const idx = (b: number | string | null) => hourly ? Number(b) : b ? daysBetween(from, String(b)) - 1 : -1;
    const points = Array.from({ length }, (_, i) => ({ i, ...blank() }));
    const staff = new Map<string, { total: Cell; series: Cell[] }>();
    const at = (s: string) => { let x = staff.get(s); if (!x) { x = { total: blank(), series: Array.from({ length }, blank) }; staff.set(s, x); } return x; };
    for (const r of res[offset].results as { s: string | null; b: number | string | null; n: number; net: number }[]) {
      const i = idx(r.b); if (!r.s || i < 0 || i >= length) continue;
      const x = at(r.s); for (const c of [x.total, x.series[i], points[i]]) { c.closed += Number(r.n); c.closedNet += Number(r.net); }
    }
    for (const r of res[offset + 1].results as { s: string | null; b: number | string | null; n: number; c: number }[]) {
      const i = idx(r.b); if (!r.s || i < 0 || i >= length) continue;
      const x = at(r.s); for (const c of [x.total, x.series[i], points[i]]) { c.created += Number(r.n); c.createdClosed += Number(r.c ?? 0); }
    }
    const total = [...staff.values()].reduce((a, x) => ({ closed: a.closed + x.total.closed, closedNet: a.closedNet + x.total.closedNet, created: a.created + x.total.created, createdClosed: a.createdClosed + x.total.createdClosed }), blank());
    return { points, staff, total };
  };
  const length = (a: string, b: string) => hourly ? 24 : daysBetween(a, b);
  const now = side(0, start, length(start, end)), before = side(2, range.start, length(range.start, range.end));
  const rate = (c: Pick<Cell, 'created' | 'createdClosed'>) => c.created ? Math.min(c.created, c.createdClosed) / c.created * 100 : null;
  const ids = new Set([...now.staff.keys(), ...before.staff.keys()]);
  // Gộp chuỗi về tối đa SERIES_MAX điểm, mỗi điểm [đơn chốt, doanh thu, số chia, số chia đã chốt].
  const group = hourly ? 1 : Math.max(1, Math.ceil(Math.max(length(start, end), length(range.start, range.end)) / SERIES_MAX));
  const pack = (series: Cell[] | undefined, len: number) => {
    const out: number[][] = [];
    for (let i = 0; i < len; i += group) {
      const c = blank(); for (let j = i; j < Math.min(len, i + group); j++) { const x = series?.[j]; if (x) { c.closed += x.closed; c.closedNet += x.closedNet; c.created += x.created; c.createdClosed += x.createdClosed; } }
      out.push([c.closed, c.closedNet, c.created, c.createdClosed]);
    }
    return out;
  };
  const seriesRate = (series: number[][]) => series.map((t) => rate({ created: t[2], createdClosed: t[3] }));
  const chartOptions = { bucket: hourly ? 'hour' as const : 'day' as const, group, cutoff: cmp.cutoff };
  const tupleCell = (t: number[]): Cell => ({ closed: t[0], closedNet: t[1], created: t[2], createdClosed: t[3] });
  const staff = [...ids].map((id) => {
    const a = now.staff.get(id), b = before.staff.get(id);
    const series = { current: pack(a?.series, now.points.length), previous: pack(b?.series, before.points.length) };
    return { sellerId: id, current: { ...(a?.total ?? blank()), closeRate: rate(a?.total ?? blank()) }, previous: { ...(b?.total ?? blank()), closeRate: rate(b?.total ?? blank()) },
      series, seriesRate: { current: seriesRate(series.current), previous: seriesRate(series.previous) },
      chart: buildCompareChart(series.current.map(tupleCell), series.previous.map(tupleCell), { ...chartOptions, group: 1 }) };
  });
  // Dòng Tổng chỉ cộng người có số trong kỳ đang xem, như bảng product-groups.
  // Người chỉ có số kỳ so vẫn ở staff[], nhưng không thuộc dòng Tổng của bảng.
  const rows = staff.filter((s) => now.staff.has(s.sellerId));
  const rowsSide = (key: 'current' | 'previous') => {
    const total = blank(), series: number[][] = [];
    for (const s of rows) {
      for (const field of ['closed', 'closedNet', 'created', 'createdClosed'] as const) total[field] += s[key][field];
      s.series[key].forEach((t, i) => {
        series[i] = (series[i] ?? [0, 0, 0, 0]).map((v, j) => v + t[j]);
      });
    }
    return { total: { ...total, closeRate: rate(total) }, series, seriesRate: seriesRate(series) };
  };
  const rowsCurrent = rowsSide('current'), rowsPrevious = rowsSide('previous');
  const body = JSON.stringify({
    mode: modeParam, step: Number(p.get('step') ?? 1) || 1, bucket: hourly ? 'hour' : 'day', group,
    period: { start, end }, compare: { start: cmp.start, end: cmp.end, cutoff: cmp.cutoff },
    current: { total: { ...now.total, closeRate: rate(now.total) }, points: now.points },
    previous: { total: { ...before.total, closeRate: rate(before.total) }, points: before.points },
    staff,
    chart: buildCompareChart(now.points, before.points, chartOptions),
    rowsTotal: { current: rowsCurrent.total, previous: rowsPrevious.total,
      series: { current: rowsCurrent.series, previous: rowsPrevious.series },
      seriesRate: { current: rowsCurrent.seriesRate, previous: rowsPrevious.seriesRate } },
  });
  return body;
}
