// Tài khoản dùng thử cho người duyệt Apple (12/12/2026, plan app iOS S7). users.is_demo = 1 thì MỌI API số liệu của tài khoản này
// (mọi /api/* trừ /api/auth/*) được chuyển nguyên sang tiến trình số ảo chạy riêng trên PC (DEMO_MODE=1, DB ảo riêng, cổng THP_DEMO_UPSTREAM),
// đăng nhập ở đó bằng một tài khoản demo (mặc định Giám đốc demo). Máy chủ thật không đọc dữ liệu thật cho tài khoản này, không dùng cache báo cáo,
// cookie thật không gửi sang. Chưa cấu hình tiến trình số ảo thì trả 503, không bao giờ rơi về dữ liệu thật.
import { env } from 'cloudflare:workers';

export const DEMO_UNAVAILABLE = 'Bản dùng thử đang tắt. Thử lại sau.';
const DEFAULT_EMAIL = 'giamdoc@demo.megatech.vn';
const HOP = new Set(['cookie', 'host', 'authorization', 'connection', 'content-length', 'accept-encoding', 'cf-connecting-ip', 'x-forwarded-for', 'x-forwarded-proto', 'x-forwarded-host', 'x-real-ip']);
export const demoUpstream = () => (env.THP_DEMO_UPSTREAM ?? '').trim().replace(/\/+$/, '');

let session: { cookie: string; at: number } | null = null;
export const resetDemoSession = () => { session = null; };

async function login(base: string, fetcher: typeof fetch): Promise<string | null> {
  const r = await fetcher(`${base}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: env.THP_DEMO_UPSTREAM_EMAIL?.trim() || DEFAULT_EMAIL, password: env.THP_DEMO_UPSTREAM_PASSWORD ?? '', remember: true }), signal: AbortSignal.timeout(15000) });
  if (!r.ok) return null;
  const all = (r.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie?.() ?? [r.headers.get('set-cookie') ?? ''];
  const pair = all.map((c) => c.split(';')[0].trim()).find((c) => c.startsWith('thp_session=') && c.length > 'thp_session='.length);
  return pair ?? null;
}

/** Chuyển request API của tài khoản dùng thử sang tiến trình số ảo. Trả lời không mang Set-Cookie của bên đó. */
export async function forwardToDemo(request: Request, fetcher: typeof fetch = fetch): Promise<Response> {
  const base = demoUpstream();
  if (!base) return Response.json({ error: DEMO_UNAVAILABLE }, { status: 503 });
  const url = new URL(request.url);
  const body = request.method === 'GET' || request.method === 'HEAD' ? undefined : await request.arrayBuffer();
  const headers = new Headers();
  for (const [k, v] of request.headers) if (!HOP.has(k.toLowerCase())) headers.set(k, v);
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      if (!session) { const cookie = await login(base, fetcher); if (!cookie) return Response.json({ error: DEMO_UNAVAILABLE }, { status: 503 }); session = { cookie, at: Date.now() }; }
      headers.set('cookie', session.cookie);
      const r = await fetcher(`${base}${url.pathname}${url.search}`, { method: request.method, headers, body, redirect: 'manual', signal: AbortSignal.timeout(120000) });
      if (r.status === 401 && attempt === 0) { session = null; continue; }
      const out = new Headers();
      for (const [k, v] of r.headers) if (!['set-cookie', 'content-length', 'content-encoding', 'transfer-encoding', 'connection'].includes(k.toLowerCase())) out.set(k, v);
      out.set('cache-control', 'no-store');
      return new Response(r.body, { status: r.status, headers: out });
    } catch (e) {
      console.error('demo forward', e);
      return Response.json({ error: DEMO_UNAVAILABLE }, { status: 503 });
    }
  }
  return Response.json({ error: DEMO_UNAVAILABLE }, { status: 503 });
}
