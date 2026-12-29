// Làm nóng Marketing sau khi web khởi động lại (29/12/2026). Danh sách "vừa có người xem" (lib/reports/report-warm.ts) chỉ nằm trong bộ nhớ
// tiến trình, nên sau mỗi lần đổi bản người mở Marketing đầu tiên chờ 4 đến 9 giây. Nhịp phút đầu tiên sau khởi động đưa vào chính danh sách
// đó: kỳ mặc định của trang (tháng này, mọi POS) và những kỳ có người xem trong 3 giờ qua theo sổ lượt xem. Từ đó đi đúng lượt làm nóng đang
// có (cùng ngân sách, cùng luồng nặng, cùng lúc hết hạn). Chỉ đọc, không ghi, không đổi số.
import { env } from 'cloudflare:workers';
import { POS } from '@/lib/shared/report-model';
import { DATE_RE, VN_OFFSET_HOURS } from '@/lib/shared/report-time';
import { heavyQuery } from '@/lib/shared/heavy-query';
import { withSegLens } from '@/lib/shared/seg-lens';
import { resolveMktLens } from '@/lib/shared/scope-filter';
import { isLongRange } from '@/lib/ops/long-job';
import { marketingOverview } from '@/lib/reports/marketing-overview';
import { WARM_FRESH_MS, WARM_RECENT_MS, recentKey, warmExpired, type RecentReport } from '@/lib/reports/report-warm';

const PATH = '/api/reports/marketing';
/** Kỳ mặc định và tối đa hai kỳ vừa xem. */
export const MKT_SEED_MAX = 3;
/** Hai vai trò này xem trang như nhau và không bị thu hẹp theo team, nên thân trả lời chỉ phụ thuộc URL và vai trò. */
type SeedRole = 'owner' | 'director';
const ROLES: SeedRole[] = ['owner', 'director'];

/** Đúng URL trang Marketing gửi khi chưa chọn bộ lọc nào (app/marketing-view.tsx), để trúng khoá bản lưu. */
const urlMkt = (origin: string, start: string, end: string, posIds: string[], team: string) => {
  const p = new URLSearchParams({ start, end, posIds: posIds.join(','), basis: 'created', stage: 'confirmed', marketingTeamId: '__all' });
  if (team && team !== 'all') p.set('team', team);
  return `${origin}${PATH}?${p}`;
};

/** Mục đưa vào danh sách làm nóng ngay sau khởi động. Kỳ mặc định chỉ được giữ thêm WARM_FRESH_MS nếu không ai mở trang. */
export async function marketingSeeds(db: D1Database, origin: string, now = Date.now()): Promise<RecentReport[]> {
  const today = new Date(now + VN_OFFSET_HOURS * 3600000).toISOString().slice(0, 10), all = POS.map((p) => p.id);
  const out: RecentReport[] = [];
  const them = (role: SeedRole, url: string, at: number) => {
    const key = recentKey(role, '', url);
    const cu = out.find((e) => e.key === key);
    if (cu) cu.at = Math.max(cu.at, at);
    else if (out.length < MKT_SEED_MAX) out.push({ key, url, role, scope: '', at, seed: true });
  };
  them('owner', urlMkt(origin, `${today.slice(0, 7)}-01`, today, all, ''), now - WARM_RECENT_MS + WARM_FRESH_MS);
  type Row = { period: string; pos: string; team: string; role: string; at: string };
  let rows: Row[] = [];
  try {
    rows = (await db.prepare(`SELECT v.period, v.pos, v.team, u.role, MAX(v.at) AS at FROM view_log v JOIN users u ON u.id=v.user_id
      WHERE v.kind='api' AND v.view=? AND v.at>=? AND u.role IN ('owner','director') GROUP BY v.period, v.pos, v.team, u.role ORDER BY at DESC LIMIT 20`)
      .bind(PATH, new Date(now - WARM_RECENT_MS).toISOString()).all<Row>()).results;
  } catch { rows = []; /* chưa có sổ lượt xem: chỉ kỳ mặc định */ }
  for (const r of rows) {
    const [start, end] = r.period.split('..'), role = ROLES.find((x) => x === r.role);
    if (!role || !DATE_RE.test(start ?? '') || !DATE_RE.test(end ?? '') || r.team.includes(':')) continue;
    const at = Date.parse(r.at), url = urlMkt(origin, start, end, r.pos ? r.pos.split(',') : all, r.team);
    // Kỳ dài chạy thành việc nền riêng theo từng người, không làm nóng được.
    if (!isLongRange(start, end) && !warmExpired({ url, at }, now)) them(role, url, at);
  }
  return out;
}

/** Thân JSON như route Marketing trả cho mục seed; null thì bỏ qua. */
export function seedBody(e: Pick<RecentReport, 'url' | 'role'>): Promise<string | null> {
  const url = new URL(e.url), p = url.searchParams, role = ROLES.find((x) => x === e.role);
  if (url.pathname !== PATH || !role) return Promise.resolve(null);
  return heavyQuery(() => withSegLens(url, async () => {
    const lens = await resolveMktLens(env.DB, p);
    if (lens instanceof Response) return null;
    const body = await marketingOverview({ role }, p, (p.get('posIds') ?? '').split(',').filter(Boolean), p.get('start') ?? '', p.get('end') ?? '', lens);
    return body ? JSON.stringify(body) : null;
  }));
}
