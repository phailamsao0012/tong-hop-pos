// Tài khoản dùng thử cho người duyệt Apple (12/12/2026, plan app iOS S7). users.is_demo = 1 thì MỌI API số liệu của tài khoản này
// (mọi /api/* trừ /api/auth/*) được chuyển nguyên sang tiến trình số ảo chạy riêng trên PC (DEMO_MODE=1, DB ảo riêng, cổng THP_DEMO_UPSTREAM),
// đăng nhập ở đó bằng một tài khoản demo (mặc định Giám đốc demo). Máy chủ thật không đọc dữ liệu thật cho tài khoản này, không dùng cache báo cáo,
// cookie thật không gửi sang. Chưa cấu hình tiến trình số ảo thì trả 503, không bao giờ rơi về dữ liệu thật.
// Chế độ Demo của app iPhone (16/12/2026, plan sửa app iPhone lần 2, S15, anh chốt cách A): nút Demo của app gọi /api/demo-app/<đường>
// không cần đăng nhập, cùng đường chuyển này. Chỉ đọc, chỉ các đường app thật sự gọi (DEMO_APP_PREFIXES), đầu kia phải tự xác nhận
// là tiến trình số ảo (/api/demo/la-so-ao) thì mới chuyển, câu trả lời mang header x-thp-so-ao: 1 và no-store.
import { env } from 'cloudflare:workers';

export const DEMO_UNAVAILABLE = 'Bản dùng thử đang tắt. Thử lại sau.';
export const DEMO_READ_ONLY = 'Bản Demo chỉ xem, không sửa được.';
export const SO_AO_HEADER = 'x-thp-so-ao';
/** Đường tiến trình số ảo tự báo DEMO_MODE (app/api/demo/la-so-ao). */
export const SO_AO_CHECK_PATH = '/api/demo/la-so-ao';
/** Kiểm lại đầu kia là số ảo tối đa mỗi 5 phút (và mỗi lần đăng nhập lại). */
const CHECK_EVERY_MS = 5 * 60000;
const DEFAULT_EMAIL = 'giamdoc@demo.megatech.vn';
/** Cấp tài khoản demo cho app (?cap=): các tài khoản có sẵn trong DEMO_ACCOUNTS của tiến trình số ảo (lib/demo/mode.ts), không tạo mới. */
export const DEMO_CAP: Record<string, string> = {
  gd: DEFAULT_EMAIL,
  tp: 'truongphong@demo.megatech.vn',
  'leader-sale': 'leader.sale@demo.megatech.vn',
  'leader-cskh': 'leader.cskh@demo.megatech.vn',
  nv: 'nhanvien@demo.megatech.vn',
};
const HOP = new Set(['cookie', 'host', 'authorization', 'connection', 'content-length', 'accept-encoding', 'cf-connecting-ip', 'x-forwarded-for', 'x-forwarded-proto', 'x-forwarded-host', 'x-real-ip']);
export const demoUpstream = () => (env.THP_DEMO_UPSTREAM ?? '').trim().replace(/\/+$/, '');

/** Tiền tố /api/demo-app: phần sau nó là đường API sẵn có (vd /api/demo-app/reports/overview → /api/reports/overview). */
export const DEMO_APP_PREFIX = '/api/demo-app/';
/** Đường app iPhone thật sự gọi (đọc trong ios/Megatech, 16/12/2026). Chỉ các đường này qua /api/demo-app; cài đặt, tài khoản, Zalo,
 *  giao việc, lương, webhook, nội bộ… không có ở đây nên trả 404. Thêm đường mới phải sửa ở đây (có test). */
export const DEMO_APP_PREFIXES = [
  '/api/reports', // mọi báo cáo (Tổng quan, Sale, CSKH, Marketing, Vận đơn, cuộc gọi, khách…)
  '/api/raw/orders', // danh sách đơn nguồn + chi tiết đơn
  '/api/search', // tìm khách, đơn
  '/api/employees',
  '/api/teams',
  '/api/marketing-teams',
  '/api/marketing/analytics',
  '/api/marketing/trend',
  '/api/marketing/cross',
  '/api/targets', // KPI tháng
  '/api/kpi2',
  '/api/sync/pos', // GET: danh sách POS + lần đồng bộ
  '/api/app/modules',
  '/api/app/khach-tim',
  '/api/app/khach-the',
  '/api/app/khach-chi-tiet',
  '/api/app/don-the',
  '/api/app/don-chi-tiet',
  '/api/app/khach-goi',
  '/api/app/goi-quyen',
  '/api/app/van-don-s3',
  '/api/app/cskh-s2',
  '/api/app/cuoc-goi-nv',
  '/api/app/ca-nhan',
  '/api/sat/hr/overview', // nhân sự (bản giả bên số ảo)
  '/api/sat/hr/org',
  '/api/sat/hr/people',
  '/api/sat/hr/person',
] as const;

const underPrefix = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

/** /api/demo-app/<x> → /api/<x> khi <x> nằm trong danh sách; ngược lại null (trả 404). Đường lạ (.., //, %) cũng null. */
export function demoAppTarget(pathname: string): string | null {
  if (!pathname.startsWith(DEMO_APP_PREFIX)) return null;
  const rest = pathname.slice(DEMO_APP_PREFIX.length);
  if (!rest || !/^[a-z0-9/_-]+$/i.test(rest) || rest.includes('//') || rest.split('/').some((s) => s === '' || s === '.' || s === '..')) return null;
  const target = `/api/${rest}`;
  return DEMO_APP_PREFIXES.some((p) => underPrefix(target, p)) ? target : null;
}

/** Bản Demo chỉ đọc: GET/HEAD, và POST gộp báo cáo (chỉ đọc). null = cho phép. */
export function demoReadOnly(method: string, path: string): string | null {
  const m = method.toUpperCase();
  if (m === 'GET' || m === 'HEAD') return null;
  if (m === 'POST' && path === '/api/reports/batch') return null;
  return DEMO_READ_ONLY;
}

/** Hạn mức cho đường không đăng nhập: tối đa 240 lời / phút mỗi IP (trong tiến trình; một màn app gọi 10–20 API cùng lúc). */
export const DEMO_APP_RATE_MAX = 240;
const hits = new Map<string, { n: number; until: number }>();
export function demoAppRateLimited(ip: string, now = Date.now()): boolean {
  if (hits.size > 5000) for (const [k, v] of hits) if (v.until <= now) hits.delete(k);
  const h = hits.get(ip);
  if (!h || h.until <= now) { hits.set(ip, { n: 1, until: now + 60000 }); return false; }
  h.n++;
  return h.n > DEMO_APP_RATE_MAX;
}

type DemoSession = { cookie: string; at: number; checkedAt: number };
const sessions = new Map<string, DemoSession>();
export const resetDemoSession = () => { sessions.clear(); hits.clear(); };

async function login(base: string, email: string, fetcher: typeof fetch): Promise<string | null> {
  const r = await fetcher(`${base}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: env.THP_DEMO_UPSTREAM_PASSWORD ?? '', remember: true }), signal: AbortSignal.timeout(15000) });
  if (!r.ok) return null;
  const all = (r.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie?.() ?? [r.headers.get('set-cookie') ?? ''];
  const pair = all.map((c) => c.split(';')[0].trim()).find((c) => c.startsWith('thp_session=') && c.length > 'thp_session='.length);
  return pair ?? null;
}

/** Đầu kia tự báo là tiến trình số ảo (DEMO_MODE=1): đúng 200 và { soAo: true }. Mọi trường hợp khác coi như KHÔNG phải. */
async function upstreamIsDemo(base: string, cookie: string, fetcher: typeof fetch): Promise<boolean> {
  try {
    const r = await fetcher(`${base}${SO_AO_CHECK_PATH}`, { headers: { cookie }, redirect: 'manual', signal: AbortSignal.timeout(15000) });
    if (r.status !== 200) return false;
    const body = await r.json().catch(() => null) as { soAo?: unknown } | null;
    return body?.soAo === true;
  } catch { return false; }
}

const unavailable = () => Response.json({ error: DEMO_UNAVAILABLE }, { status: 503, headers: { 'cache-control': 'no-store', [SO_AO_HEADER]: '1' } });

/** Chuyển request API sang tiến trình số ảo. Trả lời không mang Set-Cookie của bên đó, luôn có x-thp-so-ao: 1 và no-store.
 *  opts.path: đường gửi sang (mặc định đường của request); opts.email: tài khoản demo bên đó (mặc định THP_DEMO_UPSTREAM_EMAIL hoặc Giám đốc demo). */
export async function forwardToDemo(request: Request, fetcher: typeof fetch = fetch, opts: { path?: string; email?: string } = {}): Promise<Response> {
  const base = demoUpstream();
  if (!base) return unavailable();
  const url = new URL(request.url);
  const path = opts.path ?? url.pathname;
  const email = opts.email ?? (env.THP_DEMO_UPSTREAM_EMAIL?.trim() || DEFAULT_EMAIL);
  const body = request.method === 'GET' || request.method === 'HEAD' ? undefined : await request.arrayBuffer();
  const headers = new Headers();
  for (const [k, v] of request.headers) if (!HOP.has(k.toLowerCase())) headers.set(k, v);
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      let s = sessions.get(email);
      if (!s) {
        const cookie = await login(base, email, fetcher);
        if (!cookie) return unavailable();
        s = { cookie, at: Date.now(), checkedAt: 0 };
        sessions.set(email, s);
      }
      if (Date.now() - s.checkedAt >= CHECK_EVERY_MS) {
        if (!(await upstreamIsDemo(base, s.cookie, fetcher))) {
          sessions.delete(email);
          console.error('demo forward: đầu kia không xác nhận là tiến trình số ảo, không chuyển');
          return unavailable();
        }
        s.checkedAt = Date.now();
      }
      headers.set('cookie', s.cookie);
      const r = await fetcher(`${base}${path}${url.search}`, { method: request.method, headers, body, redirect: 'manual', signal: AbortSignal.timeout(120000) });
      if (r.status === 401 && attempt === 0) { sessions.delete(email); continue; }
      const out = new Headers();
      for (const [k, v] of r.headers) if (!['set-cookie', 'content-length', 'content-encoding', 'transfer-encoding', 'connection'].includes(k.toLowerCase())) out.set(k, v);
      out.set('cache-control', 'no-store');
      out.set(SO_AO_HEADER, '1');
      return new Response(r.body, { status: r.status, headers: out });
    } catch (e) {
      console.error('demo forward', e);
      return unavailable();
    }
  }
  return unavailable();
}

/** /api/demo-app/*: nút Demo của app, không cần đăng nhập. Chỉ đọc, chỉ đường trong danh sách, hạn mức theo IP. */
export async function handleDemoApp(request: Request, fetcher: typeof fetch = fetch): Promise<Response> {
  const url = new URL(request.url);
  const target = demoAppTarget(url.pathname);
  const noStore = { 'cache-control': 'no-store', [SO_AO_HEADER]: '1' };
  if (!target && !(url.pathname === `${DEMO_APP_PREFIX}reports/batch`)) return Response.json({ error: 'Không có đường này ở bản Demo.' }, { status: 404, headers: noStore });
  const path = target ?? '/api/reports/batch';
  const ro = demoReadOnly(request.method, path);
  if (ro) return Response.json({ error: ro }, { status: 403, headers: noStore });
  const ip = request.headers.get('cf-connecting-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'khong-ro';
  if (demoAppRateLimited(ip)) return Response.json({ error: 'Gọi quá nhanh, thử lại sau ít giây.' }, { status: 429, headers: { ...noStore, 'retry-after': '10' } });
  const cap = url.searchParams.get('cap') ?? 'gd';
  const email = DEMO_CAP[cap];
  if (!email) return Response.json({ error: 'Cấp Demo không hợp lệ.' }, { status: 400, headers: noStore });
  // Bỏ ?cap khỏi URL gửi sang (đó là tham số của đường này, không phải của API).
  url.searchParams.delete('cap');
  const body = request.method === 'GET' || request.method === 'HEAD' ? undefined : await request.arrayBuffer();
  const fwd = new Request(url.toString(), { method: request.method, headers: request.headers, body });
  return forwardToDemo(fwd, fetcher, { path, email });
}
