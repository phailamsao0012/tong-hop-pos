// Sổ lượt xem ẢO cho bản demo (sổ đêm bước 2, 06/12/2026): 30 ngày lượt mở trang, đổi bộ lọc, thông số bấm / nhìn lâu, báo cáo chậm,
// để trang Thói quen xem có số khi chạy thử. Sinh tất định (không ngẫu nhiên), không người thật.
import { POS } from '@/lib/shared/report-model';
import { ensureViewLogTable, insertViewLogRows, type ViewLogRow } from '@/lib/ops/view-log';

const PAGES: { view: string; dept: string; w: number; ms: number; metrics: string[]; api: string }[] = [
  { view: 'center', dept: '', w: 9, ms: 1800, metrics: ['doanh-so', 'don-new', 'ti-le-chot'], api: '/api/reports/center' },
  { view: 'marketing', dept: 'mkt', w: 6, ms: 5200, metrics: ['so-ve', 'chi-phi', 'roas'], api: '/api/marketing/overview' },
  { view: 'sale-overview', dept: 'sale', w: 5, ms: 2600, metrics: ['ti-le-chot', 'doanh-so'], api: '/api/reports/sale-overview' },
  { view: 'cskh-kpi', dept: 'cskh', w: 4, ms: 3100, metrics: ['kpi', 'can-ngay'], api: '/api/reports/cskh-kpi' },
  { view: 'van-don', dept: 'van-don', w: 3, ms: 1400, metrics: ['don-chuyen-di'], api: '/api/reports/van-don' },
  { view: 'calls', dept: 'cskh', w: 2, ms: 7800, metrics: ['cuoc-goi'], api: '/api/calls' },
  { view: 'monthly', dept: '', w: 2, ms: 9400, metrics: ['doanh-so-thang'], api: '/api/reports/monthly' },
];
/** Tên tiếng Việt của mã thông số ảo (như chữ trên thẻ). */
const NAMES: Record<string, string> = { 'doanh-so': 'Doanh số', 'don-new': 'Đơn New', 'ti-le-chot': 'Tỷ lệ chốt', 'so-ve': 'Số về', 'chi-phi': 'Chi phí quảng cáo', roas: 'ROAS', kpi: 'KPI tháng', 'can-ngay': 'Cần/ngày', 'don-chuyen-di': 'Đơn chuyển đi', 'cuoc-goi': 'Cuộc gọi', 'doanh-so-thang': 'Doanh số tháng' };
const PERIODS = ['today', 'month', 'yesterday', 'week', 'lastMonth'];
const TEAMS = ['all', 'sale', 'cskh'];
const HOURS = [8, 9, 10, 12, 14, 17, 21, 22];

/** Dòng sổ ảo cho các người dùng đã cho, trong 30 ngày trước `now`. Thuần, có test. */
export function demoViewLogRows(userIds: string[], now: number): ViewLogRow[] {
  const rows: ViewLogRow[] = [];
  const posSets = ['', POS.slice(0, 2).map((p) => p.id).join(','), POS[0].id];
  const day0 = Math.floor(now / 86400000) * 86400000;
  userIds.forEach((userId, u) => {
    for (let d = 1; d <= 30; d++) {
      const opens = u === 0 ? 6 : 2; // người đầu (giám đốc ảo) xem nhiều nhất
      for (let k = 0; k < opens; k++) {
        const seed = d * 7 + k * 13 + u * 31;
        const pick = PAGES.flatMap((p) => Array.from({ length: p.w }, () => p))[seed % 31];
        const hour = HOURS[(seed + u) % HOURS.length];
        const t = day0 - d * 86400000 + (hour - 7) * 3600000 + ((seed * 7) % 50) * 60000;
        if (t >= now) continue;
        const at = (dt: number) => new Date(t + dt).toISOString();
        const period = PERIODS[(seed >> 1) % PERIODS.length], pos = posSets[seed % posSets.length], team = TEAMS[(seed >> 2) % TEAMS.length];
        const ms = pick.ms + ((seed * 37) % 900);
        rows.push({ at: at(0), userId, kind: 'open', view: pick.view, period, pos, team, dept: pick.dept, metric: '', ms });
        rows.push({ at: at(200), userId, kind: 'api', view: pick.api, period, pos, team, dept: '', metric: '', ms: Math.round(ms * 0.8) });
        if (seed % 3 === 0) rows.push({ at: at(20000), userId, kind: 'filter', view: pick.view, period: PERIODS[(seed + 1) % PERIODS.length], pos, team, dept: pick.dept, metric: '', ms: null });
        pick.metrics.forEach((m, i) => {
          if ((seed + i) % 2 === 0) rows.push({ at: at(8000), userId, kind: 'metric', view: pick.view, period, pos, team, dept: pick.dept, metric: `${m}#seen`, ms: null, label: NAMES[m] ?? '' });
          if ((seed + i) % 5 === 0) rows.push({ at: at(12000), userId, kind: 'metric', view: pick.view, period, pos, team, dept: pick.dept, metric: `${m}#click`, ms: null, label: NAMES[m] ?? '' });
        });
      }
    }
  });
  return rows;
}

/** Nạp sổ ảo khi bảng còn trống (bản demo). */
export async function seedViewLog(db: D1Database, now = Date.now()) {
  await ensureViewLogTable(db);
  const has = await db.prepare('SELECT 1 AS x FROM view_log LIMIT 1').first<{ x: number }>();
  if (has) return;
  const users = await db.prepare("SELECT id FROM users WHERE disabled=0 ORDER BY CASE role WHEN 'director' THEN 0 WHEN 'owner' THEN 1 ELSE 2 END, created_at LIMIT 4").all<{ id: string }>();
  const ids = users.results.map((r) => r.id);
  if (ids.length) await insertViewLogRows(db, demoViewLogRows(ids, now));
}
