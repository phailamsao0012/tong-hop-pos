// Làm nóng buổi sáng (07/12/2026, việc Điều hành mở nhanh): 06h05–06h30 giờ VN, một lần mỗi ngày, sau sao lưu và sổ đêm, tính trước
// hai lời gọi Tổng quan mà trang Điều hành mở đầu tiên (Hôm qua so kỳ trước; 30 ngày tới hôm nay cho Xu hướng / dự báo) cho các phạm vi
// sếp hay xem nhất theo sổ lượt xem (view_log 7 ngày). Chỉ ĐỌC, không ghi gì, không đổi số: để trang và đĩa đã nạp sẵn dữ liệu khi người
// đầu tiên mở trang, thay vì chịu lượt đọc lạnh 35–48 giây (số đo web thật sáng 07/12).
import { VN_OFFSET_HOURS, addDays } from '@/lib/shared/report-time';
import { POS } from '@/lib/shared/report-model';
import { parseTeam, type Team } from '@/lib/teams/team';

export const LAM_NONG_FROM = '06:05';
export const LAM_NONG_TO = '06:30';
/** Số phạm vi (POS × team) tối đa mỗi sáng, kể cả "tất cả POS, team tất cả" luôn có. */
export const LAM_NONG_MAX_SCOPES = 3;
const VIEW_DAYS = 7;

export type WarmScope = { posIds: string[]; team: Team };

/** Phạm vi hay xem nhất của Tổng quan trong 7 ngày (sổ lượt xem, dòng API). Luôn có tất cả POS / team tất cả đứng đầu;
 *  bỏ phạm vi team con (sale:<mã>) vì cần quyền theo người. */
export async function warmScopes(db: D1Database, now = new Date(), max = LAM_NONG_MAX_SCOPES): Promise<WarmScope[]> {
  const out: WarmScope[] = [{ posIds: POS.map((p) => p.id), team: 'all' }];
  const seen = new Set([JSON.stringify(['', 'all'])]);
  let rows: { pos: string; team: string }[] = [];
  try {
    rows = (await db.prepare("SELECT pos, team, COUNT(*) AS n FROM view_log WHERE kind='api' AND view='/api/reports/overview' AND at>=? GROUP BY pos, team ORDER BY n DESC LIMIT 20")
      .bind(new Date(now.getTime() - VIEW_DAYS * 86400000).toISOString()).all<{ pos: string; team: string }>()).results;
  } catch { rows = []; /* chưa có sổ lượt xem: chỉ làm phạm vi mặc định */ }
  for (const r of rows) {
    if (out.length >= max) break;
    if (r.team.includes(':')) continue;
    const team = parseTeam(r.team || 'all');
    const posIds = r.pos ? r.pos.split(',').filter((id) => POS.some((p) => p.id === id)) : [];
    const key = JSON.stringify([posIds.length === POS.length ? '' : posIds.join(','), team]);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ posIds: posIds.length ? posIds : POS.map((p) => p.id), team });
  }
  return out;
}

let warmedDay = '';
/** Gọi trong bộ hẹn giờ. `warm` tính một lời gọi Tổng quan (mặc định overviewReport). Trả số lời gọi đã chạy. */
export async function lamNongSang(db: D1Database, now = new Date(), warm?: (o: { posIds: string[]; team: Team; start: string; end: string; compare: 'previous' | 'none' }) => Promise<unknown>) {
  const vn = new Date(now.getTime() + VN_OFFSET_HOURS * 3600000).toISOString();
  const today = vn.slice(0, 10), hm = vn.slice(11, 16);
  if (hm < LAM_NONG_FROM || hm >= LAM_NONG_TO || warmedDay === today) return 0;
  warmedDay = today;
  const run = warm ?? (async (o) => {
    const [{ overviewReport }, { parseOrderFilters }] = await Promise.all([import('@/lib/reports/overview-report'), import('@/lib/pancake/order-segments')]);
    // Lời gọi 30 ngày của Điều hành không đếm số khách (?customers=0), làm nóng y như vậy.
    return overviewReport({ posIds: o.posIds, start: o.start, end: o.end, groupBy: 'day', employeeIds: [], compare: o.compare, team: o.team, unit: null, filters: parseOrderFilters(new URLSearchParams(), o.team), noCustomers: o.compare === 'none' });
  });
  const yesterday = addDays(today, -1);
  let n = 0;
  for (const s of await warmScopes(db, now)) {
    for (const call of [{ start: yesterday, end: yesterday, compare: 'previous' as const }, { start: addDays(today, -29), end: today, compare: 'none' as const }]) {
      try { await run({ ...s, ...call }); n++; } catch (error) { console.error('làm nóng sáng lỗi', error); }
    }
  }
  return n;
}
/** Cho test: quên ngày đã làm. */
export function resetLamNongSang() { warmedDay = ''; }
