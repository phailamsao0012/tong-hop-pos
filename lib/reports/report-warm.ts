// Làm nóng cache báo cáo nặng (worker.ts, cachedReport): sau mỗi lượt đồng bộ, khóa cache đổi theo phiên bản dữ liệu nên người mở
// đầu tiên của từng báo cáo phải chờ D1 tính lại (thử tải trên PC 01/11/2026: Xu hướng 20 s, Cuộc gọi 13 s, Chăm sóc 12 s lần đầu).
// Cron mỗi phút gọi tính trước các URL vừa có người xem, cùng hàm đọc bộ lọc với route nên thân JSON giống từng byte.
import { withSegLens } from '@/lib/shared/seg-lens';
import { parseTrendsParams, trendsBody } from '@/lib/reports/trends-report';
import { callsReport, parseCallsParams } from '@/lib/reports/calls-report';
import { careReport, parseCareParams } from '@/lib/reports/care-report';
import { heavyQuery } from '@/lib/shared/heavy-query';

/** Ba báo cáo tính lại bằng hàm riêng (warmBody, không cần phiên người xem). */
export const WARM_BODY_PATHS = new Set(['/api/reports/trends', '/api/reports/calls', '/api/reports/care']);
/** Nhanh như Pancake A2 (anh Vũ duyệt 09/12/2026): thêm các trang hay mở. Tính lại bằng đúng route với phiên của người vừa xem
 *  (giữ trong bộ nhớ tiến trình, chỉ trong WARM_RECENT_MS), nên thân JSON và phân quyền y như lượt người đó tự mở.
 *  Tổng quan, Điều hành, Marketing, Khách hàng, các khối của Tổng quan Sale / CSKH. /api/marketing/* chưa nằm trong cache báo cáo
 *  (worker.ts cacheable) nên chưa làm nóng được. */
export const WARM_ROUTE_PATHS = new Set(['/api/reports/overview', '/api/reports/exec', '/api/reports/marketing', '/api/reports/customers',
  '/api/reports/sections', '/api/reports/product-groups', '/api/reports/trend-cards', '/api/reports/cskh-badge']);
export const WARM_PATHS = new Set([...WARM_BODY_PATHS, ...WARM_ROUTE_PATHS]);
/** Chỉ làm nóng URL có người xem trong khoảng này. Từ 26/12/2026 là 3 giờ (trước là 30 phút): web ít người dùng cùng lúc, ai quay lại
 *  trang sau quãng nghỉ dài hơn 45 phút là gặp lượt tính từ đầu (sổ lượt xem 24–26/12: Tổng quan CSKH cứ 10 lượt mở có 1 lượt chờ hơn
 *  13 giây). 3 giờ phủ được quãng nghỉ trưa; đêm không ai xem thì danh sách tự trống.
 *  Lượt mở trang gần như luôn mang dấu "vừa ghi" (trang ghi sổ lượt xem ngay lúc mở, worker.ts thp_w) nên không được trả bản cũ: trang
 *  chỉ ra ngay khi đã có sẵn bản của đúng phiên bản dữ liệu hiện tại. Vì vậy mục xem đã lâu cũng tính lại mỗi khi dữ liệu đổi (đồng bộ
 *  5 phút một lượt), chỉ khác mục vừa xem ở ngân sách và ở kỳ được giữ. */
export const WARM_RECENT_MS = 180 * 60000;
/** Mức "vừa xem" (đúng mức trước 26/12/2026): ưu tiên trước, ngân sách WARM_BUDGET_MS, kỳ nào cũng làm. */
export const WARM_FRESH_MS = 30 * 60000;
/** Bản đang giữ cũ chừng này thì tính lại, kể cả khi dữ liệu không đổi: bản lưu chỉ được dùng 15 phút (worker.ts REPORT_CACHE_TTL_MS),
 *  lúc vắng đồng bộ không tính lại thì trang nguội. Cũng là quãng chờ trước khi thử lại một mục không lưu được. */
export const WARM_REFRESH_MS = 10 * 60000;
/** Mỗi lượt tối đa chừng này URL, trong ngân sách thời gian (chạy trên luồng đọc nặng của PC). */
export const WARM_MAX = 24;
export const WARM_BUDGET_MS = 40000;
/** Mục xem đã lâu chỉ được làm trong chừng này đầu mỗi lượt: phần thêm của 26/12/2026 không chiếm quá một phần tư thời gian của một luồng. */
export const WARM_OLD_BUDGET_MS = 15000;
/** Mục xem đã lâu chỉ giữ sẵn khi kỳ xem không quá chừng này ngày. Kỳ dài tính nặng, quá 62 ngày còn chạy thành việc nền riêng
 *  (lib/ops/long-job.ts) mà ngân sách ở trên không đo được: không tính lại định kỳ. */
export const WARM_OLD_MAX_DAYS = 31;

/** key: vai trò + phạm vi người xem + URL (cùng thành phần với khoá cache). `tried` / `triedV`: lần thử làm nóng gần nhất và phiên bản
 *  dữ liệu lúc đó (worker.ts ghi), để mục không lưu được (đang tính nền, lỗi, quá lớn) không bị thử lại mỗi phút. */
export type RecentReport = { key: string; url: string; role: string; scope: string; at: number; tried?: number; triedV?: string;
  /** Đưa vào lúc web vừa khởi động lại (lib/reports/lam-nong-khoi-dong.ts), chưa có phiên người xem. */ seed?: boolean };
export const recentKey = (role: string, scope: string, url: string) => `${role}|${scope}|${url}`;

/** Phiên dùng để làm nóng còn đúng vai trò và phạm vi của mục đang nhớ không. Bản lưu khoá theo hai thứ này lúc người đó xem; mục được
 *  nhớ tới WARM_RECENT_MS nên lượt làm nóng kiểm lại trước khi tính, khác thì bỏ mục (không lưu gì dưới khoá cũ). */
export const warmSessionOk = (now: { role: string; scope: string } | null, e: Pick<RecentReport, 'role' | 'scope'>) =>
  !!now && now.role === e.role && now.scope === e.scope;

/** URL cần làm nóng: vừa có người xem, không phải Mentor (Mentor thấy bản riêng), mới xem trước, tối đa WARM_MAX. */
export function pickWarm(entries: RecentReport[], now: number, max = WARM_MAX, recent = WARM_RECENT_MS): RecentReport[] {
  return entries.filter((e) => e.role !== 'mentor' && now - e.at < recent).sort((a, b) => b.at - a.at).slice(0, max);
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
/** Mục xem đã lâu có được tính lại định kỳ không: mọi kỳ ghi trong URL (kỳ xem, kỳ so sánh tự chọn) phải đọc được và không quá
 *  WARM_OLD_MAX_DAYS; URL chọn kỳ bằng tên (preset) thì không. URL không có kỳ (huy hiệu, danh sách chăm sóc, tháng của Điều hành) thì được. */
export function warmOldOk(url: string): boolean {
  const p = new URL(url).searchParams;
  if (p.has('preset') || p.has('period')) return false;
  for (const [a, b] of [['start', 'end'], ['cstart', 'cend'], ['from', 'to']]) {
    const s = p.get(a), e = p.get(b);
    if (s === null && e === null) continue;
    if (!DATE_RE.test(s ?? '') || !DATE_RE.test(e ?? '')) return false;
    const days = (Date.parse(e!) - Date.parse(s!)) / 86400000 + 1;
    if (!(days >= 1 && days <= WARM_OLD_MAX_DAYS)) return false;
  }
  return true;
}

/** Mục không còn được làm nóng nữa: quá WARM_RECENT_MS, hoặc đã qua mức "vừa xem" mà kỳ dài (warmOldOk). worker.ts bỏ mục này khỏi
 *  danh sách cùng cookie phiên đang nhớ, không giữ thêm cho tới hết 3 giờ. */
export const warmExpired = (e: Pick<RecentReport, 'url' | 'at'>, now: number) =>
  now - e.at >= WARM_RECENT_MS || (now - e.at >= WARM_FRESH_MS && !warmOldOk(e.url));

/** Bản đang giữ của một mục: `current` = đã có bản của phiên bản dữ liệu hiện tại; `at` = giờ tính bản gần nhất (chưa có thì bỏ trống). */
export type WarmCopy = { current: boolean; at?: number };

/** Mục cần tính ở lượt này, mới xem trước, tối đa WARM_MAX. Áp cho mọi mục còn trong danh sách (warmExpired):
 *  - chưa có bản của phiên bản dữ liệu này: tính, mỗi phiên bản thử một lần (như trước 26/12/2026);
 *  - bản đang giữ hoặc lần thử gần nhất đã cũ WARM_REFRESH_MS, hay chưa có bản nào: tính. */
export function warmDue(entries: RecentReport[], now: number, version: string, copy: (e: RecentReport) => WarmCopy, max = WARM_MAX): RecentReport[] {
  return pickWarm(entries, now, entries.length).filter((e) => {
    if (warmExpired(e, now)) return false;
    const c = copy(e);
    if (now - Math.max(c.at ?? 0, e.tried ?? 0) >= WARM_REFRESH_MS) return true;
    return !c.current && e.triedV !== version;
  }).slice(0, max);
}

/** Một lượt làm nóng: tính lần lượt các mục tới lượt (warmDue) và ghi lần thử vào từng mục. `compute` trả true khi đã lưu được bản mới;
 *  `busy` = mục đang có người tính dở. Mục vừa xem được làm trong WARM_BUDGET_MS; mục xem đã lâu chỉ trong WARM_OLD_BUDGET_MS đầu của
 *  lượt (danh sách xếp mới xem trước nên mục xem đã lâu nằm cuối). Trả số mục đã lưu. */
export async function warmRound(entries: RecentReport[], version: string, deps: {
  copy: (e: RecentReport) => WarmCopy; busy: (e: RecentReport) => boolean; compute: (e: RecentReport) => Promise<boolean>; now?: () => number;
}): Promise<number> {
  const now = deps.now ?? Date.now, started = now();
  let done = 0;
  for (const e of warmDue(entries, started, version, deps.copy)) {
    if (now() - started > (started - e.at < WARM_FRESH_MS ? WARM_BUDGET_MS : WARM_OLD_BUDGET_MS)) break;
    if (deps.busy(e)) continue;
    e.tried = now();
    e.triedV = version;
    try {
      if (await deps.compute(e)) done += 1;
    } catch (error) { console.error('warm report failed', new URL(e.url).pathname, error); }
  }
  return done;
}

/** Thân JSON đúng như route trả cho URL này (null nếu bộ lọc sai hoặc không phải báo cáo làm nóng được). */
export async function warmBody(url: URL): Promise<string | null> {
  if (!WARM_BODY_PATHS.has(url.pathname)) return null;
  const p = url.searchParams;
  // Đợt C (09/12/2026): lượt làm nóng chạy trên luồng đọc nặng của PC như lượt làm nóng bằng route, không chiếm luồng thường
  // (PC đo 9h28: lượt làm nóng xu hướng/cuộc gọi 9–19 s chiếm r3–r6, ô nhẹ phải chờ).
  return heavyQuery(() => withSegLens(url, async () => {
    if (url.pathname === '/api/reports/trends') {
      const opts = parseTrendsParams(p);
      return 'error' in opts ? null : JSON.stringify(await trendsBody(opts));
    }
    if (url.pathname === '/api/reports/calls') {
      const opts = await parseCallsParams(p);
      return opts instanceof Response ? null : JSON.stringify(await callsReport(opts));
    }
    const opts = parseCareParams(p);
    // Tìm kiếm theo tên/SĐT là mỗi người một kiểu, không làm nóng.
    return 'error' in opts || opts.q ? null : JSON.stringify(await careReport(opts));
  }));
}
