import { logReviewError, maybeReviewTick } from '@/lib/kpi/forecast-review';
import handler from 'vinext/server/fetch-handler';
import { deviceRoute } from '@/lib/auth/device-pair';
import { maybeDailySummary } from '@/lib/ai/ai-summary';
import { maybeForecastTick } from '@/lib/kpi/forecast-run';
import { maybeDailyTrendNotes } from '@/lib/ai/ai-trends';
import { SyncScheduler } from '@/lib/ops/scheduler';
import { cleanApiPath, cleanPos, cleanTeam, flushViewLog, logView, periodOfParams } from '@/lib/ops/view-log';
import { getSessionUserFromRequest } from '@/lib/auth/auth';
import { locTheoTeam } from '@/lib/auth/loc-team';
import { cacheScopeFor, scopeApi } from '@/lib/auth/access';
import { khoaNguong, napNguong } from '@/lib/canh-bao/kho';
import { DUONG_CHE_SDT, privateResponse, seesFullPhone } from '@/lib/auth/phone-privacy';
import { isCanonicalPath } from '@/lib/auth/path-guard';
import { DOI_KEY } from '@/lib/teams/doi-bo-phan';
import { KPI_CT_KEY } from '@/lib/kpi/kpi-cong-ty';
import { sessionGate } from '@/lib/auth/mfa-gate';
import { DEMO_APP_PREFIX, demoReadOnly, forwardToDemo, handleDemoApp } from '@/lib/auth/demo-account';
import { AUDIT_HEADER, AUDIT_STATUS_HEADER, audit, classifyApi, scrubSearch, summarizeBody } from '@/lib/ops/audit';
import type { SessionUser } from '@/lib/auth/auth';
import { maybeNightlyHr } from '@/lib/teams/hr-sync';
import { COUNTED_STAFF_KEY, usingHrTeams } from '@/lib/teams/team';
import { SENT_AT_READY_KEY } from '@/lib/reports/stats';
import { CHO_KEY } from '@/lib/reports/cho-xac-nhan';
import { refreshTeamSource } from '@/lib/teams/team-source';
import { withSegLens } from '@/lib/shared/seg-lens';
import { maybeNightlyBackup } from '@/lib/ops/backup';
import { demoBlocked, installDemo, isDemo } from '@/lib/demo/mode';
import { isReadOnly, readOnlyBlocked } from '@/lib/ops/read-only';
import { checkScheduler } from '@/lib/bot/watch';
import { WARM_PATHS, WARM_ROUTE_PATHS, recentKey, warmBody, warmExpired, warmRound, warmSessionOk, type RecentReport } from '@/lib/reports/report-warm';
import { withPeriodVersion } from '@/lib/reports/period-share';
import { warmRun } from '@/lib/shared/warm-run';
import { marketingSeeds, seedBody } from '@/lib/reports/lam-nong-khoi-dong';
import { webOrigin } from '@/lib/notify/origin';
import { heavyQuery } from '@/lib/shared/heavy-query';
import { heavyRoute, isHeavyRoute } from '@/lib/shared/heavy-route';
import { choKyDaiChoApp, isLongPending } from '@/lib/ops/long-response';
import { laAppIos } from '@/lib/shared/app-ios';
import { readDataVersion } from '@/lib/ops/data-version';
import { onPc } from '@/lib/shared/pc-runtime';

export { SyncScheduler };
// Bản demo (Worker riêng, DEMO_MODE=1): nối Pancake POS giả (người và số ảo); ở web thật lệnh này không làm gì.
installDemo();

// Cache cho API báo cáo, hai tầng: bộ nhớ isolate (90 giây) và Cache API dùng chung mọi isolate cùng trạm Cloudflare (5 phút).
// Khóa luôn kèm "phiên bản dữ liệu" (lần đồng bộ Pancake có ghi dữ liệu mới nhất, danh sách "Vẫn tính doanh số", ghi chú nguyên nhân):
// đồng bộ có dữ liệu mới là khóa đổi, người mở sau tính lại từ D1 nên số luôn mới bằng lần đồng bộ gần nhất (anh Vũ 10/10/2026: "tôi cần
// dữ liệu realtime"). Mục đích: nhiều người/nhiều thẻ mở cùng một báo cáo không bắt D1 tính lại từng lần (D1 chạy tuần tự từng câu;
// test tải 10/10/2026: quá ~10 lời gọi/giây là D1 báo "overloaded").
// Vá nóng 09/11/2026 (D1 quá tải): khóa đã kèm phiên bản dữ liệu nên giữ lâu hơn không làm số cũ đi; đồng bộ có dữ liệu mới là khóa đổi.
const REPORT_CACHE_TTL_MS = 15 * 60000;
const SHARED_CACHE_TTL_S = 15 * 60;
const REPORT_CACHE_MAX_BYTES = 3_000_000;
const REPORT_CACHE_MAX_ENTRIES = 80;
type CachedResponse = { at: number; status: number; headers: [string, string][]; body: ArrayBuffer };
const reportCache = new Map<string, CachedResponse>();
// Bản mới nhất của từng báo cáo, không kèm phiên bản: chỉ dùng khi tính lại bị lỗi vì D1 quá tải (thay vì báo lỗi cho người xem).
// Số trong bản này có giờ đồng bộ của nó (syncedAt), cũ nhất STALE_MAX_MS.
const STALE_MAX_MS = 15 * 60000;
const staleCache = new Map<string, CachedResponse>();
// Cùng một báo cáo đang được tính trong isolate này: người đến sau chờ kết quả đó, không gửi thêm câu giống hệt vào D1.
const inflight = new Map<string, Promise<{ entry: CachedResponse; tag: string } | null>>();
const cacheable = (pathname: string) => pathname.startsWith('/api/reports/') || pathname === '/api/employees' || pathname === '/api/sync/pos';

// Bật cờ Vận đơn theo ngày gửi (van_don_sent_ready) cũng đổi phiên bản, để số theo cách tính mới hiện ngay (QA 10/10/2026).
// Phiên bản dữ liệu: nhớ 5 giây trong isolate (mỗi lời gọi API không phải hỏi D1 thêm một câu). Lệnh ghi (POST/PUT/...) xoá
// bản nhớ để bấm "Vẫn tính" / ghi nguyên nhân xong thấy số mới ngay.
// D1 bận không hỏi được phiên bản: dùng phiên bản hỏi được gần nhất (tối đa 10 phút) thay vì bỏ qua cache. Test tải 10/10/2026: bỏ qua
// cache lúc D1 bận làm mọi lượt dồn hết vào D1, quá tải nặng thêm.
const VERSION_MEMO_MS = 5000;
const VERSION_FALLBACK_MS = 10 * 60000;
// Phiên bản chỉ đổi khi dữ liệu thật sự đổi (lib/ops/data-version.ts): lượt đồng bộ 5 phút không có gì mới thì cache báo cáo giữ nguyên
// (trước 05/11/2026 khóa đổi mỗi lượt vì lấy theo giờ đồng bộ). Trang trạng thái đồng bộ (/api/sync/pos) vẫn đổi mỗi lượt (thêm `s`).
type Version = { v: string; s: string };
let versionMemo: { at: number; value: Promise<Version> } | null = null;
let lastVersion: { at: number; value: Version } | null = null;
const VERSION_SETTING_KEYS = [COUNTED_STAFF_KEY, 'uncounted_notes', SENT_AT_READY_KEY, CHO_KEY, DOI_KEY, KPI_CT_KEY];
function dataVersion(env: Cloudflare.Env, fresh = false) {
  if (!fresh && versionMemo && Date.now() - versionMemo.at < VERSION_MEMO_MS) return versionMemo.value;
  const value = readDataVersion(env.DB, VERSION_SETTING_KEYS)
    .then((v) => {
      lastVersion = { at: Date.now(), value: v };
      return v;
    }).catch((error) => {
      if (lastVersion && Date.now() - lastVersion.at < VERSION_FALLBACK_MS) return lastVersion.value;
      throw error;
    });
  const memo = { at: Date.now(), value };
  versionMemo = memo;
  value.catch(() => { if (versionMemo === memo) versionMemo = null; });
  return value;
}
const forgetVersion = () => { versionMemo = null; };
// Người vừa ghi (ghi nguyên nhân, bấm "Vẫn tính"...) thấy ngay số mới dù lượt đọc sau rơi vào isolate khác còn nhớ phiên bản cũ
// (tới VERSION_MEMO_MS): lệnh ghi gắn cookie ngắn hạn, lượt đọc có cookie này hỏi lại phiên bản thẳng từ D1.
const WRITE_COOKIE = 'thp_w';
const WRITE_FRESH_MS = 15000;
const recentWrite = (request: Request) => {
  const m = (request.headers.get('cookie') ?? '').match(/(?:^|;\s*)thp_w=(\d+)/);
  return !!m && Date.now() - Number(m[1]) < WRITE_FRESH_MS;
};

const replay = (entry: CachedResponse, tag: string) =>
  new Response(entry.body.slice(0), { status: entry.status, headers: [...entry.headers, ['x-thp-cache', tag]] });
function remember(key: string, staleKey: string, entry: CachedResponse) {
  if (reportCache.size >= REPORT_CACHE_MAX_ENTRIES) reportCache.delete(reportCache.keys().next().value!);
  reportCache.set(key, { ...entry, at: Date.now() });
  staleCache.delete(staleKey);
  if (staleCache.size >= REPORT_CACHE_MAX_ENTRIES) staleCache.delete(staleCache.keys().next().value!);
  staleCache.set(staleKey, entry);
}
async function capture(response: Response): Promise<CachedResponse | null> {
  // Báo cáo kỳ dài đang tính nền (202, lib/ops/long-response.ts): không nhớ vào tầng nào, lần hỏi sau phải chạy lại route.
  if (isLongPending(response)) return null;
  // Số cũ đang được tính lại ở nền (lib/shared/heavy-query.ts giuSan): không nhớ, lần hỏi sau lấy số mới.
  if (response.headers.get('x-thp-cu') === '1') return null;
  if (!response.ok || !(response.headers.get('content-type') ?? '').includes('application/json')) return null;
  const body = await response.clone().arrayBuffer();
  if (body.byteLength > REPORT_CACHE_MAX_BYTES) return null;
  const headers = [...response.headers.entries()].filter(([k]) => k !== 'set-cookie' && k !== 'x-thp-cache');
  return { at: Date.now(), status: response.status, headers, body };
}

// Cache API (bộ nhớ đệm riêng tên "thp-reports", không phải cache CDN): khóa là URL cùng tên miền, đường dẫn băm từ khóa báo cáo.
// Không ai mở được từ ngoài: mọi request vào tên miền đều qua Worker, Worker không đọc đường dẫn này từ cache cho trình duyệt.
const sharedUrl = async (origin: string, key: string) => {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
  return `${origin}/__thp_report_cache/${[...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
};
async function sharedGet(origin: string, key: string): Promise<CachedResponse | null> {
  const res = await (await caches.open('thp-reports')).match(await sharedUrl(origin, key));
  if (!res) return null;
  const meta = JSON.parse(decodeURIComponent(res.headers.get('x-thp-meta') ?? 'null')) as { status: number; headers: [string, string][]; at?: number } | null;
  if (!meta) return null;
  return { at: meta.at ?? Date.now(), status: meta.status, headers: meta.headers, body: await res.arrayBuffer() };
}
async function sharedPut(origin: string, key: string, entry: CachedResponse, ttl = SHARED_CACHE_TTL_S) {
  const headers = new Headers({ 'content-type': 'application/octet-stream', 'cache-control': `max-age=${ttl}`, 'x-thp-meta': encodeURIComponent(JSON.stringify({ status: entry.status, headers: entry.headers, at: entry.at })) });
  await (await caches.open('thp-reports')).put(await sharedUrl(origin, key), new Response(entry.body.slice(0), { headers }));
}
async function staleFallback(origin: string, staleKey: string) {
  const local = staleCache.get(staleKey);
  if (local && Date.now() - local.at < STALE_MAX_MS) return local;
  return sharedGet(origin, staleKey).catch(() => null);
}

// Sau mỗi lần đồng bộ, khóa của mọi báo cáo đổi cùng lúc: người mở đầu tiên của từng báo cáo đều phải chờ D1 tính lại, test tải
// 10/10/2026 thấy lỗi dồn thành cụm ngay sau mỗi lần đồng bộ. Bật THP_SWR="1" (hiện chỉ bản demo): khi chưa có bản của phiên bản mới,
// trả ngay bản gần nhất (kèm giờ đồng bộ của chính nó, x-thp-data-at) và chỉ MỘT lượt tính lại ngầm. "Một lượt" nhờ khóa trong Cache API
// sống 30 giây: khóa này theo trạm Cloudflare và không nguyên tử, nên chỉ bớt tính trùng chứ không chắc chắn một (QA 10/10/2026).
// Lượt tính ngầm lỗi thì khóa tự hết hạn sau 30 giây, lượt đọc sau đó tính lại. Người vừa ghi (cookie thp_w) luôn tính thẳng.
const SWR_LOCK_TTL_S = 30;
// 09/11/2026 anh Vũ duyệt bật tạm trên web thật vì D1 quá tải (lỗi 500): bật mặc định, đặt THP_SWR="0" để tắt.
const swrOn = (env: Cloudflare.Env) => env.THP_SWR !== '0';
const revalidating = new Set<string>();
async function takeLock(origin: string, key: string) {
  const cache = await caches.open('thp-reports');
  const url = (await sharedUrl(origin, `lock|${key}`)).replace('/__thp_report_cache/', '/__thp_report_lock/');
  if (await cache.match(url)) return false;
  await cache.put(url, new Response('1', { headers: { 'cache-control': `max-age=${SWR_LOCK_TTL_S}` } }));
  return true;
}

// pii-4 (05/11/2026): che SĐT theo vai trò ở máy chủ, bản lưu trước đó không còn được trả.
const CACHE_GEN = 'pii-5';
// Khóa dùng chung cho lượt đọc và lượt làm nóng (warmRecentReports), để hai bên không bao giờ lệch nhau.
// `scope`: phạm vi người xem (lib/auth/access.ts cacheScopeFor) cho báo cáo có nội dung theo trang được cấp của từng tài khoản.
const cacheKeys = (role: string, version: string, url: string, scope = '') => {
  const source = usingHrTeams() ? 'hr' : 'pc';
  const who = scope ? `${role}~${scope}` : role;
  return { key: `${CACHE_GEN}|${who}|${source}|${version}|${url}`, staleKey: `stale|${CACHE_GEN}|${who}|${source}|${url}` };
};
/** Route có câu nặng (lib/shared/heavy-route.ts, đợt E 09/12/2026): chạy trên luồng nặng, quá giờ trả 503, cùng người cùng URL tính một lần. */
function heavyRun(request: Request, pathname: string, user: SessionUser | null, run: () => Promise<Response>) {
  if (!user || !isHeavyRoute(request.method, pathname, new URL(request.url).searchParams)) return run();
  return heavyRoute(`${user.userId}>${user.actingAs?.ownerId ?? ''}|${request.url}`, run);
}
/** Nhân viên thấy SĐT đã che ở mọi đường số liệu (28/12/2026), kể cả đường mới viết quên che. */
const cheSdt = async (user: SessionUser | null, pathname: string, res: Response) => user && !seesFullPhone(user.role) && DUONG_CHE_SDT.test(pathname) ? privateResponse(user.role, res) : res;
/** Phần theo từng người xem, chạy sau bộ nhớ đệm: bỏ dòng ngoài team của Leader, Mentor (lib/auth/loc-team.ts) rồi che SĐT. */
const theoNguoiXem = async (env: Cloudflare.Env, user: SessionUser | null, method: string, url: URL, res: Response) => cheSdt(user, url.pathname, await locTheoTeam(env.DB, user, method, url, res));
async function cachedReport(request: Request, env: Cloudflare.Env, ctx: ExecutionContext, pathname: string, run: () => Promise<Response>, user: SessionUser | null = null) {
  if (request.method !== 'GET' || !cacheable(pathname) || !user) return run();
  const wrote = recentWrite(request);
  let version = '';
  try {
    const v = await dataVersion(env, wrote);
    version = pathname === '/api/sync/pos' ? `${v.v}|${v.s}` : v.v + khoaNguong();
  } catch { return run(); }
  // Khóa gồm cả vai trò và nguồn team (Pancake / web nhân sự): một số báo cáo che bớt số theo vai trò (vd. đơn chia CSKH chỉ chủ hệ thống / giám đốc thấy).
  // URL đã được phân quyền thu hẹp (POS/nhóm của tài khoản) trước khi tới đây.
  // CACHE_GEN: đổi khi đổi dạng / phạm vi dữ liệu trả về (vd. che SĐT 11/10/2026) để bản lưu từ trước khi lên bản không còn được trả (QA L5).
  const scope = cacheScopeFor(user, pathname);
  const { key, staleKey } = cacheKeys(user.role, version, request.url, scope);
  const { origin } = new URL(request.url);
  // Tính chung một kỳ (lib/reports/period-share.ts, 26/12/2026): phần tính bên trong biết phiên bản dữ liệu của bản lưu này.
  // Người vừa ghi (wrote) đã đọc lại phiên bản ở trên, nên dùng chung theo đúng phiên bản đó vẫn thấy thứ vừa ghi.
  const tinh = run;
  run = () => withPeriodVersion(version, tinh);
  if (WARM_PATHS.has(pathname)) rememberRecent(request, user.role, scope, pathname);
  const hit = reportCache.get(key);
  if (hit && Date.now() - hit.at < REPORT_CACHE_TTL_MS) return replay(hit, 'hit');
  const waiting = inflight.get(key);
  if (waiting) {
    const got = await waiting.catch(() => null);
    return got ? replay(got.entry, got.tag === 'stale' || got.tag === 'swr' ? got.tag : 'wait') : run();
  }
  const own: { response?: Response } = {};
  // Tính từ D1, nhớ vào cả hai tầng (khóa theo phiên bản và bản gần nhất).
  const compute = async (keep: boolean) => {
    let response: Response | null = null;
    try { response = await run(); } catch (error) { console.error('report failed', pathname, error); }
    if (!response || response.status >= 500) return { response, entry: null };
    if (keep) own.response = response;
    const entry = await capture(response);
    if (entry) {
      remember(key, staleKey, entry);
      ctx.waitUntil(Promise.all([sharedPut(origin, key, entry), sharedPut(origin, staleKey, entry, STALE_MAX_MS / 1000)])
        .catch((error) => console.error('report cache put failed', error)));
    }
    return { response, entry };
  };
  const job = (async () => {
    const shared = await sharedGet(origin, key).catch(() => null);
    if (shared) { remember(key, staleKey, shared); return { entry: shared, tag: 'shared' }; }
    if (swrOn(env) && !wrote) {
      const prev = await staleFallback(origin, staleKey);
      if (prev) {
        if (!revalidating.has(key) && await takeLock(origin, key).catch(() => false)) {
          revalidating.add(key);
          ctx.waitUntil(compute(false).catch((error) => console.error('report revalidate failed', pathname, error))
            .finally(() => revalidating.delete(key)));
        }
        return { entry: prev, tag: 'swr' };
      }
    }
    const { response, entry } = await compute(true);
    if (!response || response.status >= 500) {
      const stale = await staleFallback(origin, staleKey);
      if (stale) return { entry: stale, tag: 'stale' };
      if (!response) throw new Error(`report failed: ${pathname}`);
      own.response = response;
    }
    return entry ? { entry, tag: 'db' } : null;
  })();
  inflight.set(key, job);
  try {
    const got = await job;
    if (own.response) return own.response;
    const out = replay(got!.entry, got!.tag);
    if (got!.tag === 'swr' || got!.tag === 'stale') out.headers.set('x-thp-data-at', new Date(got!.entry.at).toISOString());
    return out;
  } finally { inflight.delete(key); }
}

// Làm nóng sau đồng bộ (lib/reports/report-warm.ts): nhớ URL ba báo cáo nặng vừa có người xem (theo vai trò, vì khóa cache có vai trò);
// cron mỗi phút thấy phiên bản dữ liệu đổi thì tính trước và nhớ vào cả hai tầng cache, người mở sau trúng cache thay vì chờ D1.
// Trên PC (một tiến trình) hiệu quả trọn vẹn; trên Cloudflare chỉ giúp khi cron chạy cùng trạm với người xem.
const RECENT_MAX = 100;
const recentReports = new Map<string, RecentReport>();
// Báo cáo làm nóng bằng route (WARM_ROUTE_PATHS, A2 09/12/2026): giữ cookie phiên của lượt xem gần nhất, chỉ trong bộ nhớ tiến trình,
// xoá cùng mục khi mục hết lượt làm nóng (warmExpired), bị đẩy ra, hoặc phiên không còn đúng vai trò và phạm vi. Lượt có ghi nhật ký (xuất, xem toàn bộ) không làm nóng.
const recentCookies = new Map<string, string>();
function rememberRecent(request: Request, role: string, scope: string, pathname: string) {
  const url = request.url;
  const key = recentKey(role, scope, url);
  recentReports.delete(key);
  if (recentReports.size >= RECENT_MAX) { const old = recentReports.keys().next().value!; recentReports.delete(old); recentCookies.delete(old); }
  recentReports.set(key, { key, url, role, scope, at: Date.now() });
  const cookie = request.headers.get('cookie');
  if (WARM_ROUTE_PATHS.has(pathname) && cookie && !classifyApi('GET', pathname, new URL(url).searchParams)) recentCookies.set(key, cookie);
  else recentCookies.delete(key);
}
/** Tính lại một báo cáo bằng đúng route, với phiên người vừa xem, trên luồng đọc nặng của PC. Không phải 200 thì bỏ.
 *  Gọi trong warmRun (lib/shared/warm-run.ts): lượt này không tính là một lần dùng của phiên. */
async function warmByRoute(env: Cloudflare.Env, ctx: ExecutionContext, e: RecentReport): Promise<CachedResponse | null> {
  const cookie = recentCookies.get(e.key);
  if (!cookie) return null;
  const req = new Request(e.url, { method: 'GET', headers: { cookie, accept: 'application/json' } });
  // Bản lưu khoá theo vai trò và phạm vi lúc người đó xem. Mục giờ được nhớ tới 3 giờ nên kiểm lại phiên trước khi tính: không còn đúng
  // vai trò hoặc phạm vi đó thì bỏ mục, không lưu gì.
  const user = await getSessionUserFromRequest(req).catch(() => null);
  if (!warmSessionOk(user ? { role: user.role, scope: cacheScopeFor(user, new URL(e.url).pathname) } : null, e)) {
    recentCookies.delete(e.key);
    recentReports.delete(e.key);
    return null;
  }
  const res = await heavyQuery(() => withSegLens(new URL(e.url), () => handler.fetch(req, env, ctx)));
  if (res.status !== 200 || isLongPending(res)) { if (res.status === 401 || res.status === 403) recentCookies.delete(e.key); return null; }
  return capture(res);
}
// Mỗi lúc một lượt: lượt trước chưa xong (máy đang đứng, câu nặng chờ luồng) thì nhịp này bỏ qua, không chồng thêm việc. Lượt treo quá
// WARM_STUCK_MS coi như hỏng, cho lượt mới chạy.
const WARM_STUCK_MS = 5 * 60000;
let warmingSince = 0;
// Một lần sau khi web khởi động lại: đưa Marketing vào danh sách, vì danh sách vừa mất theo tiến trình cũ (lib/reports/lam-nong-khoi-dong.ts).
let seeded = false;
async function seedAfterStart(env: Cloudflare.Env) {
  if (seeded) return;
  seeded = true;
  for (const e of await marketingSeeds(env.DB, webOrigin())) if (!recentReports.has(e.key)) recentReports.set(e.key, e);
}
async function warmRecentReports(env: Cloudflare.Env, ctx: ExecutionContext) {
  if (onPc()) await seedAfterStart(env).catch((error) => console.error('seed reports failed', error));
  if (!recentReports.size) return;
  if (warmingSince && Date.now() - warmingSince < WARM_STUCK_MS) return;
  const mine = (warmingSince = Date.now());
  try {
    await warmOnce(env, ctx);
  } finally { if (warmingSince === mine) warmingSince = 0; }
}
async function warmOnce(env: Cloudflare.Env, ctx: ExecutionContext) {
  // Web vừa mở mà chưa ai gọi API thì nguồn team còn là giá trị mặc định: đọc trước, không thì bản làm nóng nằm dưới khoá không ai dùng (29/12/2026).
  await refreshTeamSource();
  await napNguong(env.DB);
  const version = (await dataVersion(env, true)).v + khoaNguong();
  const started = Date.now();
  // Bỏ mục hết lượt làm nóng (quá 3 giờ, hoặc qua 30 phút mà kỳ dài) cùng cookie, trước khi chọn.
  for (const [k, e] of recentReports) if (warmExpired(e, started)) { recentReports.delete(k); recentCookies.delete(k); }
  // lib/reports/report-warm.ts warmDue / warmRound (26/12/2026): mục nào chưa có bản của phiên bản dữ liệu này, hoặc bản đang giữ đã cũ
  // 10 phút, thì tính; mục vừa xem làm trước, mục xem đã lâu có ngân sách riêng nhỏ hơn.
  const keys = (e: RecentReport) => cacheKeys(e.role, version, e.url, e.scope);
  const done = await warmRound([...recentReports.values()], version, {
    copy: (e) => { const { key, staleKey } = keys(e); return { current: reportCache.has(key), at: staleCache.get(staleKey)?.at }; },
    busy: (e) => inflight.has(keys(e).key),
    compute: async (e) => {
      const { key, staleKey } = keys(e);
      const body = e.seed ? await withPeriodVersion(version, () => seedBody(e)) : await withPeriodVersion(version, () => warmBody(new URL(e.url)));
      const entry: CachedResponse | null = body
        ? { at: Date.now(), status: 200, headers: [['content-type', 'application/json'], ['cache-control', 'private, no-store']], body: new TextEncoder().encode(body).buffer as ArrayBuffer }
        : await withPeriodVersion(version, () => warmRun(() => warmByRoute(env, ctx, e)));
      if (!entry) return false;
      remember(key, staleKey, entry);
      ctx.waitUntil(Promise.all([sharedPut(new URL(e.url).origin, key, entry), sharedPut(new URL(e.url).origin, staleKey, entry, STALE_MAX_MS / 1000)]).catch((error) => console.error('warm cache put failed', error)));
      return true;
    },
  });
  if (done) console.log(`warmed ${done} report(s) in ${Date.now() - started}ms`);
}

/** API báo cáo ghi vào sổ lượt xem: báo cáo, Marketing, cuộc gọi. */
const VIEW_LOG_API = /^\/api\/(reports\/|marketing\/|calls(\/|$))/;
const BATCH_MAX = 12;
const batchable = (path: string) => (path.startsWith('/api/reports/') && path !== '/api/reports/batch') || path === '/api/sync/pos' || path === '/api/employees';
async function batchReports(request: Request, env: Cloudflare.Env, ctx: ExecutionContext, user: SessionUser) {
  let body: { urls?: unknown };
  try { body = await request.json(); } catch { return Response.json({ error: 'JSON không hợp lệ.' }, { status: 400 }); }
  const urls = Array.isArray(body.urls) ? body.urls.filter((u): u is string => typeof u === 'string' && u.startsWith('/api/')).slice(0, BATCH_MAX) : [];
  if (!urls.length) return Response.json({ error: 'Thiếu danh sách URL.' }, { status: 400 });
  const results = await Promise.all(urls.map(async (u) => {
    const subUrl = new URL(u, request.url);
    if (!isCanonicalPath(subUrl.pathname) || !batchable(subUrl.pathname)) return { url: u, status: 400, body: JSON.stringify({ error: 'URL không được gộp.' }) };
    const r = scopeApi(user, 'GET', subUrl);
    if (r.blocked) {
      // Lượt bị chặn trong gộp báo cáo cũng vào nhật ký như gọi riêng (QA 11/10/2026, L6).
      const kind = classifyApi('GET', subUrl.pathname, subUrl.searchParams);
      if (kind) ctx.waitUntil(audit({ ...kind, userId: user.userId, email: user.email, name: user.displayName, detail: `Bị chặn: ${r.blocked}`, status: 403, request }));
      return { url: u, status: 403, body: JSON.stringify({ error: r.blocked }) };
    }
    // Chỉ chuyển cookie/accept: giữ nguyên header của POST (content-type, content-length) cho một GET làm handler chờ body mãi.
    const h = new Headers(); const ck = request.headers.get('cookie'); if (ck) h.set('cookie', ck); h.set('accept', 'application/json');
    const sub = new Request(r.url.toString(), { method: 'GET', headers: h });
    const subStarted = Date.now();
    try {
      const res = await theoNguoiXem(env, user, 'GET', r.url, await cachedReport(sub, env, ctx, subUrl.pathname, () => heavyRun(sub, subUrl.pathname, user, () => withSegLens(r.url, () => handler.fetch(sub, env, ctx))), user));
      // Sổ lượt xem cho từng URL con (Đợt C 09/12/2026: trước đây lượt đi qua gộp báo cáo không vào sổ, vd. /api/reports/care).
      if (VIEW_LOG_API.test(subUrl.pathname)) {
        const sp = r.url.searchParams;
        ctx.waitUntil(logView(env.DB, { at: new Date().toISOString(), userId: user.userId, kind: 'api', view: cleanApiPath(subUrl.pathname), period: periodOfParams(sp), pos: cleanPos(sp.get('posIds') ?? ''), team: cleanTeam(sp.get('team') ?? ''), dept: '', metric: '', ms: Date.now() - subStarted }));
      }
      // Lượt xuất / mở hồ sơ đi qua gộp báo cáo cũng phải vào nhật ký như gọi riêng.
      const kind = classifyApi('GET', subUrl.pathname, subUrl.searchParams);
      if (kind) ctx.waitUntil(audit({ ...kind, userId: user.userId, email: user.email, name: user.displayName, detail: scrubSearch(subUrl.search), status: res.status, request }));
      return { url: u, status: res.status, body: await res.text(), ...(isLongPending(res) ? { long: true } : {}) };
    } catch (error) {
      console.error('batch item failed', u, error);
      return { url: u, status: 500, body: JSON.stringify({ error: 'Lỗi máy chủ.' }) };
    }
  }));
  return Response.json({ results }, { headers: { 'Cache-Control': 'private, no-store' } });
}

function withHsts(r: Response) {
  if (r.headers.has('Strict-Transport-Security')) return r;
  const out = new Response(r.body, r);
  out.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  // Header bảo vệ cơ bản (Đợt 0, A4a): không cho trang khác nhúng web vào khung (chống bấm lừa), không đoán kiểu file, không gửi đường dẫn đầy đủ ra ngoài.
  // Chưa bật CSP (cần chạy chế độ chỉ báo trước). Repo không có chỗ nào nhúng web tổng bằng iframe.
  if (!out.headers.has('X-Frame-Options')) out.headers.set('X-Frame-Options', 'DENY');
  out.headers.set('X-Content-Type-Options', 'nosniff');
  if (!out.headers.has('Referrer-Policy')) out.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  return out;
}
const scheduler = (env: Cloudflare.Env) => env.SYNC_SCHEDULER.get(env.SYNC_SCHEDULER.idFromName('main'));

// Worker entry: vinext phục vụ web + API; đồng bộ Pancake chạy nền bằng DO alarm
// (và cả Cron Trigger nếu Cloudflare gọi).
export default {
  async fetch(request: Request, env: Cloudflare.Env, ctx: ExecutionContext) {
    const url = new URL(request.url);
    const { pathname } = url;
    // Đường dẫn không ở dạng chuẩn (lib/auth/path-guard.ts): trả 404 trước mọi bước kiểm quyền.
    if (!isCanonicalPath(pathname)) return new Response('Not Found', { status: 404 });
    // Mở bằng http:// (gõ tay trên điện thoại): cookie đăng nhập chỉ đi qua https nên sẽ không đăng nhập được, và trình duyệt
    // báo "Không bảo mật" → chuyển hẳn sang https (trừ máy thử nghiệm localhost).
    // wrangler dev gán hostname của route thật vào request.url và Host, nên máy thử tự khai bằng biến LOCAL_DEV
    // (chạy: wrangler dev --var LOCAL_DEV:1); trên Cloudflare không có biến này.
    const local = !!env.LOCAL_DEV || url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname.endsWith('.localhost');
    if (url.protocol === 'http:' && !local) {
      url.protocol = 'https:';
      return Response.redirect(url.toString(), 301);
    }
    // Mở bằng www.: Google chỉ cho quay về https://tonghopposmegatech.io.vn/login (08/10/2026 anh Vũ gặp "redirect_uri_mismatch"),
    // cookie đăng nhập cũng theo từng tên miền → chuyển trang (và nút Google) về tên miền chính. API khác giữ nguyên cho tab đang mở.
    if (url.hostname.startsWith('www.') && !local && (request.method === 'GET' || request.method === 'HEAD') && (!pathname.startsWith('/api/') || pathname === '/api/auth/google')) {
      url.hostname = url.hostname.slice(4);
      return Response.redirect(url.toString(), 301);
    }
    // Chỉ "đánh thức" bộ hẹn giờ khi mở trang chính, không phải mỗi lời gọi API (bớt RPC vào Durable Object).
    if (pathname === '/')
      ctx.waitUntil(scheduler(env).ensure().catch((error) => console.error('scheduler ensure failed', error)));
    const started = Date.now();
    // Nút Demo của app iPhone (16/12/2026, S15): không cần đăng nhập, không đọc phiên hay DB thật, chuyển thẳng sang tiến trình số ảo.
    // Đứng trước mọi đọc DB (nguồn team), kiểm phiên, phân quyền, cache. Chính tiến trình số ảo thì không mở đường này (tránh tự chuyển cho mình).
    if (pathname.startsWith(DEMO_APP_PREFIX)) return isDemo() ? Response.json({ error: 'Không có.' }, { status: 404 }) : handleDemoApp(request);
    if (isDemo() && pathname.startsWith('/api/')) {
      const blocked = demoBlocked(request.method, pathname);
      if (blocked) return Response.json({ error: blocked }, { status: 403 });
    }
    // Bản PC chạy song song (THP_READ_ONLY=1, chỉ đặt ở PC): chặn mọi lệnh sửa và webhook, chỉ cho đăng nhập + xem.
    if (isReadOnly()) {
      const blocked = readOnlyBlocked(request.method, pathname);
      if (blocked) return Response.json({ error: blocked }, { status: 403 });
    }
    // Nguồn team cho báo cáo (Pancake hay web nhân sự): đọc lại tối đa mỗi phút.
    if (pathname.startsWith('/api/')) await refreshTeamSource();
    // Ngưỡng đỏ chung (Cài đặt › Cảnh báo, 28/12/2026): đọc lại tối đa mỗi phút.
    if (pathname.startsWith('/api/')) await napNguong(env.DB);
    // Phân quyền tập trung: mọi API (trừ đăng nhập/webhook) được thu hẹp theo POS/nhóm của tài khoản, phần không được cấp thì chặn.
    let scoped = request;
    // Nhật ký hoạt động: mọi API thay đổi dữ liệu (POST/PUT/PATCH/DELETE) và các lần xuất/xem toàn bộ được ghi lại kèm người dùng.
    let auditUser: SessionUser | null = null;
    let sessionUser: SessionUser | null = null;
    let auditKind: { action: string; target: string } | null = null;
    let auditBody = '';
    // /api/hr/* do web nhân sự gọi bằng bí mật HR_SHARED_SECRET, không có phiên đăng nhập. Riêng handoff là trình duyệt mở:
    // tự kiểm tra phiên và chuyển sang trang đăng nhập khi chưa đăng nhập (không trả JSON 401 ở đây).
    // /api/chat-noi-bo/* do máy chủ chat gọi bằng khoá CHAT_SHARED_SECRET (12/12/2026, plan nhắn tin), cũng không có phiên.
    // /api/dao-tao/* do web đào tạo gọi bằng chữ ký HMAC DAO_TAO_KEY (17/12/2026, plan đào tạo), không qua cổng phiên.
    const hrInternal = pathname.startsWith('/api/hr/') || pathname.startsWith('/api/chat-noi-bo/') || pathname.startsWith('/api/dao-tao/');
    if (pathname.startsWith('/api/') && !pathname.startsWith('/api/auth/') && pathname !== '/api/telegram/webhook' && pathname !== '/api/zalo/webhook' && !pathname.startsWith('/api/zalo/anh/') && pathname !== '/api/recruit/webhook' && pathname !== '/api/marketing/sheet-webhook' && !hrInternal && !deviceRoute(request.method, pathname, request.headers.get('Authorization'))) {
      let user: SessionUser | null;
      try { user = await getSessionUserFromRequest(request); }
      catch (error) {
        // D1 bận / lỗi tạm thời: không được hiểu nhầm thành "chưa đăng nhập" (trước đây trả 401, trang báo sai).
        console.error('session lookup failed', error);
        return Response.json({ error: 'Máy chủ dữ liệu đang bận, thử lại sau vài giây.' }, { status: 503, headers: { 'Retry-After': '3' } });
      }
      if (!user) return Response.json({ error: 'Đăng nhập để tiếp tục.' }, { status: 401 });
      // MFA bắt buộc mà chưa bật: chặn mọi API dữ liệu (phần /api/auth/* để bật MFA không đi qua đây).
      // Tài khoản Chờ duyệt (12/12/2026): không API dữ liệu nào, kể cả trang "mọi người đăng nhập đều gọi được".
      const gate = sessionGate(user);
      if (gate) return Response.json(gate.body, { status: gate.status });
      // Tài khoản dùng thử cho người duyệt Apple (12/12/2026, plan app iOS S7): mọi API số liệu sang tiến trình số ảo, trước phân quyền,
      // gộp báo cáo và cache báo cáo (để số ảo không lẫn vào cache của web thật và ngược lại).
      // Riêng vé nhắn tin: tài khoản dùng thử lấy vé ở web thật (vé demo:true, máy chủ chat cho vào không gian thử riêng).
      if (user.demo && pathname !== '/api/chat/ve') {
        // Bản Demo chỉ xem (16/12/2026, S15): ghi gì cũng 403, kể cả bên số ảo.
        const ro = demoReadOnly(request.method, pathname);
        return ro ? Response.json({ error: ro }, { status: 403, headers: { 'cache-control': 'no-store', 'x-thp-so-ao': '1' } }) : forwardToDemo(request);
      }
      sessionUser = user;
      // Gộp nhiều API báo cáo trong một request (trình duyệt gom các lời gọi song song lại): giảm số vòng đi–về trên mạng chậm.
      // Từng URL con vẫn qua đúng phân quyền và cache như gọi riêng.
      if (pathname === '/api/reports/batch' && request.method === 'POST') return batchReports(request, env, ctx, user);
      const url = new URL(request.url);
      auditKind = pathname === '/api/activity' ? null : classifyApi(request.method, pathname, url.searchParams);
      if (auditKind) {
        auditUser = user;
        // Mã voucher đổi được quà: nội dung và từ khoá của /api/voucher không bao giờ vào nhật ký, kể cả khi route hỏng giữa chừng. Route tự viết câu ghi.
        if (pathname.startsWith('/api/voucher')) auditBody = '';
        else if (request.method !== 'GET') auditBody = await request.clone().text().catch(() => '');
        else auditBody = scrubSearch(url.search);
      }
      const r = scopeApi(user, request.method, url);
      if (r.blocked) {
        if (auditKind) ctx.waitUntil(audit({ ...auditKind, userId: user.userId, email: user.email, name: user.displayName, detail: `Bị chặn: ${r.blocked}`, status: 403, request }));
        // App khoá màn Voucher chỉ khi tài khoản không có trang, nên câu 403 nói rõ (28/12/2026).
        return Response.json({ error: r.blocked, ...(pathname.startsWith('/api/voucher') ? { loai403: 'trang' } : {}) }, { status: 403 });
      }
      if (r.url.toString() !== request.url) scoped = new Request(r.url.toString(), request);
    }
    try {
      const goi = () => cachedReport(scoped, env, ctx, pathname, () => heavyRun(scoped, pathname, sessionUser, () => withSegLens(new URL(scoped.url), () => handler.fetch(scoped, env, ctx))), sessionUser);
      const dau = await goi();
      const upstream = await theoNguoiXem(env, sessionUser, request.method, new URL(scoped.url), request.method === 'GET' && isLongPending(dau) && laAppIos(request) ? await choKyDaiChoApp(dau, goi) : dau);
      // HSTS: trình duyệt nhớ 1 năm là chỉ dùng https với tên miền này (kể cả gõ http lần sau).
      let response = local ? upstream : withHsts(upstream);
      if (request.method !== 'GET' && request.method !== 'HEAD' && pathname.startsWith('/api/') && response.status < 400) {
        response = new Response(response.body, response);
        response.headers.append('Set-Cookie', `${WRITE_COOKIE}=${Date.now()}; Path=/; Max-Age=${WRITE_FRESH_MS / 1000}; SameSite=Lax; HttpOnly${local ? '' : '; Secure'}`);
      }
      if (auditKind && auditUser) {
        const declared = response.headers.get(AUDIT_HEADER);
        let action = auditKind.action, detail = request.method === 'GET' ? auditBody : summarizeBody(auditBody);
        if (declared) { const d = decodeURIComponent(declared); const i = d.indexOf('|'); if (i > 0) { action = d.slice(0, i); detail = d.slice(i + 1); } else detail = d; }
        ctx.waitUntil(audit({ action, target: auditKind.target, userId: auditUser.userId, email: auditUser.email, name: auditUser.actingAs ? `${auditUser.displayName} (do ${auditUser.actingAs.ownerName} xem như)` : auditUser.displayName, detail, status: Number(response.headers.get(AUDIT_STATUS_HEADER)) || response.status, request }));
      }
      return response;
    } finally {
      if (request.method !== 'GET' && request.method !== 'HEAD' && pathname.startsWith('/api/')) forgetVersion();
      // Ghi lại request chậm (kèm đường dẫn) để tra trong Workers Logs khi web "treo".
      const ms = Date.now() - started;
      if (ms > 3000) console.warn(`slow ${new Date().toISOString()} ${request.method} ${pathname} ${ms}ms`);
      // Sổ lượt xem (sổ đêm bước 2, 06/12/2026): báo cáo nào, kỳ nào, POS nào, mất bao lâu; ghi gom, không làm chậm trả lời.
      if (sessionUser && request.method === 'GET' && VIEW_LOG_API.test(pathname)) {
        const sp = new URL(request.url).searchParams;
        ctx.waitUntil(logView(env.DB, { at: new Date().toISOString(), userId: sessionUser.userId, kind: 'api', view: cleanApiPath(pathname), period: periodOfParams(sp), pos: cleanPos(sp.get('posIds') ?? ''), team: cleanTeam(sp.get('team') ?? ''), dept: '', metric: '', ms }));
      }
    }
  },
  // Cron Trigger chỉ "đánh thức" bộ hẹn giờ DO; DO là nơi duy nhất chạy đồng bộ (không chạy chồng hai lượt lên D1).
  // Cron chạy mỗi phút cho báo đơn kẹt; các việc cũ vẫn giữ nhịp 5 phút. Chia số đã bỏ 21/10/2026 (dữ liệu cũ giữ nguyên).
  async scheduled(controller: ScheduledController, env: Cloudflare.Env, ctx: ExecutionContext) {
    // Đẩy sổ lượt xem còn trong hàng chờ (trang không ai mở thêm thì hàng chờ không tự đẩy).
    ctx.waitUntil(flushViewLog(env.DB));
    // Làm nóng sau đồng bộ (A2, anh Vũ duyệt 09/12/2026 "ok plan nhanh như pancake"): chạy trên PC và bản chỉ xem. Trên Cloudflare
    // vẫn tắt (vá nóng 09/11/2026, bớt tải D1). Mỗi phút đọc mốc phiên bản dữ liệu; tính khi đồng bộ vừa đổi dữ liệu hoặc khi bản đang
    // giữ đã cũ 10 phút (lib/reports/report-warm.ts warmDue, 26/12/2026).
    if (isReadOnly() || onPc()) ctx.waitUntil(warmRecentReports(env, ctx).catch((error) => console.error('warm reports failed', error)));
    // Màn Vận đơn của app: đọc sẵn tên hãng, đủ rồi thì 3 phút tính sẵn một lần, để lần mở đầu sau khi web khởi động lại không phải chờ (23/12/2026).
    if (onPc()) ctx.waitUntil(import('@/lib/reports/app-s2-s3').then((m) => m.hamVanDonS3(env.DB)).catch((error) => console.error('warm carriers failed', error)));
    // Bản PC chỉ xem: chỉ đồng bộ Pancake, kéo web nhân sự và làm nóng báo cáo. Nhắn tin, AI, sao lưu R2 để web chính làm (tránh trùng).
    if (isReadOnly()) {
      if (new Date(controller.scheduledTime).getUTCMinutes() % 5 !== 0) return;
      await refreshTeamSource();
      ctx.waitUntil(scheduler(env).kick().catch((error) => console.error('scheduler kick failed', error)));
      // Web nhân sự: một lần mỗi đêm 02:00–02:30 (11/12/2026; trước đây mỗi 5 phút). Web nhân sự đổi gì thì vẫn tự báo sang (/api/hr/changed).
      if (env.HR_SHARED_SECRET) ctx.waitUntil(maybeNightlyHr(controller.scheduledTime));
      return;
    }
    ctx.waitUntil(import('@/lib/zalo/zalo-poll').then((m) => m.maybeZaloPoll()).catch(() => console.error('zalo poll failed')));
    // Ảnh, thẻ báo cáo và cảnh báo cùng tô đỏ theo ngưỡng đang đặt.
    await napNguong(env.DB);
    ctx.waitUntil(import('@/lib/zalo/zalo-tick').then((m) => m.maybeZaloTick(controller.scheduledTime)).catch(() => console.error('zalo tick failed')));
    // Cảnh báo đặt tay (28/12/2026): gửi vào app theo giờ đã chọn ở Cài đặt › Cảnh báo; chưa bật cảnh báo nào thì chỉ đọc cấu hình.
    ctx.waitUntil(import('@/lib/canh-bao/gui').then((m) => m.luotCanhBao(env.DB, controller.scheduledTime)).catch((error) => console.error('canh bao failed', error)));
    // Dynamic Island trên app iPhone: số mọi POS mỗi 15 phút 7h–23h (giao diện 2.0 đợt 5).
    ctx.waitUntil(import('@/lib/chat/dao').then((m) => m.maybeIslandTick(controller.scheduledTime)).catch(() => console.error('island tick failed')));
    ctx.waitUntil(import('@/lib/bot/stuck-alert').then((m) => m.maybeStuckAlert(controller.scheduledTime)).catch((error) => console.error('stuck alert failed', error)));
    // Vá nóng 09/11/2026: tắt làm nóng báo cáo trên web chính (cron mỗi phút) để bớt tải D1; người mở báo cáo vẫn tính đúng số mới nhất.
    if (new Date(controller.scheduledTime).getUTCMinutes() % 5 !== 0) return;
    // Canh gác lớp 2: bộ hẹn giờ im quá 15 phút (hoặc gọi không được) thì Worker tự gửi Telegram, không nhờ DO hay alarm.
    ctx.waitUntil(checkScheduler(env, () => scheduler(env).status()).catch((error) => console.error('watch sched failed', error)));
    await refreshTeamSource();
    ctx.waitUntil(scheduler(env).kick().catch((error) => console.error('scheduler kick failed', error)));
    // Tóm tắt sáng bằng AI (nguồn cắm được, lib/ai/ai-provider.ts): một lần mỗi ngày từ 6h giờ VN, theo lịch tính nặng (lib/ops/lich-nang.ts).
    ctx.waitUntil(maybeDailySummary(new Date(controller.scheduledTime)).catch((error) => console.error('ai summary failed', error)));
    ctx.waitUntil(maybeReviewTick(new Date(controller.scheduledTime)).catch(logReviewError));
    ctx.waitUntil(maybeForecastTick(new Date(controller.scheduledTime)).catch(() => console.error('forecast tick failed')));
    // Nhận xét xu hướng theo bộ phận: cũng một lần mỗi ngày từ 6h, theo lịch tính nặng.
    ctx.waitUntil(maybeDailyTrendNotes(new Date(controller.scheduledTime)).catch((error) => console.error('ai trend notes failed', error)));
    // Sao lưu đêm nhóm bảng không lấy lại được ra R2: một lần mỗi ngày từ 02:00 giờ VN (chưa gắn kho R2 thì chỉ ghi "chưa cấu hình").
    ctx.waitUntil(maybeNightlyBackup(new Date(controller.scheduledTime)).catch((error) => console.error('backup failed', error)));
    // Bản sao web nhân sự (anh Vũ 11/12/2026): trước đây kéo mỗi lượt Cron; nay một lần mỗi đêm 02:00–02:30 giờ VN.
    // Web nhân sự đổi gì thì vẫn tự báo sang (/api/hr/changed, kéo ngay); cần gấp bấm "Đồng bộ nhân sự ngay" ở Cài đặt.
    if (env.HR_SHARED_SECRET || isDemo()) ctx.waitUntil(maybeNightlyHr(controller.scheduledTime));
  },
} satisfies ExportedHandler<Cloudflare.Env>;
