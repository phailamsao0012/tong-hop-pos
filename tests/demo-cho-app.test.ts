import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// S15 (plan sửa app iPhone lần 2, 16/12/2026): nút Demo của app lấy số ảo từ web qua /api/demo-app/*.
type Seen = { url: string; method: string; cookie: string | null; body?: string };

async function setup(opts: { soAo?: unknown; healthStatus?: number } = {}) {
  const mod = await import('../lib/auth/demo-account');
  const { env } = await import('cloudflare:workers');
  Object.assign(env as object, { THP_DEMO_UPSTREAM: 'http://127.0.0.1:8790', THP_DEMO_UPSTREAM_PASSWORD: 'mat-khau-demo-thu' });
  mod.resetDemoSession();
  const seen: Seen[] = [];
  const logins: string[] = [];
  const fake = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = input as string, h = new Headers(init?.headers);
    const body = typeof init?.body === 'string' ? init.body : init?.body instanceof ArrayBuffer ? new TextDecoder().decode(init.body) : undefined;
    seen.push({ url, method: init?.method ?? 'GET', cookie: h.get('cookie'), body });
    if (url.endsWith('/api/auth/login')) {
      const email = JSON.parse(body!).email as string;
      logins.push(email);
      return new Response('{"step":"done"}', { headers: { 'set-cookie': `thp_session=ao-${logins.length}; Path=/; HttpOnly` } });
    }
    if (url.endsWith('/api/demo/la-so-ao')) return Response.json({ soAo: 'soAo' in opts ? opts.soAo : true }, { status: opts.healthStatus ?? 200 });
    return new Response('{"so":"ao"}', { headers: { 'content-type': 'application/json', 'set-cookie': 'thp_session=khong-duoc-sang', 'cache-control': 'max-age=60' } });
  }) as typeof fetch;
  return { ...mod, seen, logins, fake };
}

const req = (path: string, init: RequestInit = {}) => new Request(`https://posmegatech.com${path}`, { ...init, headers: { cookie: 'thp_session=that-that', 'cf-connecting-ip': '10.0.0.1', ...(init.headers as Record<string, string> | undefined) } });

void test('S15 danh sách đường: chỉ đường app gọi; cài đặt, tài khoản, Zalo, giao việc, lương, webhook, nội bộ → null (404)', async () => {
  const { demoAppTarget } = await import('../lib/auth/demo-account');
  for (const [p, t] of [
    ['/api/demo-app/reports/overview', '/api/reports/overview'],
    ['/api/demo-app/reports/van-don-carriers', '/api/reports/van-don-carriers'],
    ['/api/demo-app/raw/orders', '/api/raw/orders'],
    ['/api/demo-app/raw/orders/detail', '/api/raw/orders/detail'],
    ['/api/demo-app/search', '/api/search'],
    ['/api/demo-app/targets', '/api/targets'],
    ['/api/demo-app/sat/hr/people', '/api/sat/hr/people'],
  ]) assert.equal(demoAppTarget(p), t, p);
  for (const p of ['/api/demo-app/users', '/api/demo-app/config', '/api/demo-app/auth/me', '/api/demo-app/zalo/webhook', '/api/demo-app/giao-viec/zalo',
    '/api/demo-app/luong', '/api/demo-app/hr/sync', '/api/demo-app/chat-noi-bo/gui', '/api/demo-app/telegram', '/api/demo-app/sat/hr/approvals',
    '/api/demo-app/staff-settings', '/api/demo-app/backup', '/api/demo-app/reportsx', '/api/demo-app/reports/../users', '/api/demo-app/reports//overview',
    '/api/demo-app/', '/api/demo-app/reports%2F..%2Fusers', '/api/reports/overview'])
    assert.equal(demoAppTarget(p), null, p);
});

void test('S15 chỉ đọc: GET/HEAD và POST gộp báo cáo; mọi ghi khác bị chặn', async () => {
  const { demoReadOnly } = await import('../lib/auth/demo-account');
  assert.equal(demoReadOnly('GET', '/api/reports/overview'), null);
  assert.equal(demoReadOnly('HEAD', '/api/targets'), null);
  assert.equal(demoReadOnly('POST', '/api/reports/batch'), null);
  for (const [m, p] of [['POST', '/api/targets'], ['PUT', '/api/reports/overview'], ['DELETE', '/api/raw/orders'], ['PATCH', '/api/employees'], ['POST', '/api/prefs/metrics']])
    assert.ok(demoReadOnly(m, p), `${m} ${p}`);
});

void test('S15 /api/demo-app: chuyển sang tiến trình số ảo đúng đường + đúng cấp, không gửi cookie thật, header số ảo + no-store', async () => {
  const { handleDemoApp, seen, logins, fake, SO_AO_HEADER } = await setup();
  const r = await handleDemoApp(req('/api/demo-app/reports/overview?pos=all&range=today&cap=leader-cskh'), fake);
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { so: 'ao' });
  assert.equal(r.headers.get(SO_AO_HEADER), '1');
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.equal(r.headers.get('set-cookie'), null);
  assert.deepEqual(logins, ['leader.cskh@demo.megatech.vn']);
  assert.equal(seen.at(-1)!.url, 'http://127.0.0.1:8790/api/reports/overview?pos=all&range=today', 'bỏ ?cap, giữ tham số API');
  assert.ok(seen.every((x) => !x.cookie?.includes('that-that')), 'cookie thật không sang');
  // Mặc định cấp Giám đốc; mỗi cấp một phiên riêng bên số ảo.
  await handleDemoApp(req('/api/demo-app/targets'), fake);
  assert.deepEqual(logins, ['leader.cskh@demo.megatech.vn', 'giamdoc@demo.megatech.vn']);
  await handleDemoApp(req('/api/demo-app/reports/calls?cap=leader-cskh'), fake);
  assert.equal(logins.length, 2, 'phiên được giữ lại');
  assert.equal((await handleDemoApp(req('/api/demo-app/targets?cap=chu'), fake)).status, 400, 'không có cấp chủ hệ thống');
});

void test('S15 /api/demo-app: đường ngoài danh sách 404, ghi 403, gộp báo cáo được — không gọi sang bên số ảo khi bị chặn', async () => {
  const { handleDemoApp, seen, fake, SO_AO_HEADER } = await setup();
  for (const p of ['/api/demo-app/users', '/api/demo-app/giao-viec/zalo', '/api/demo-app/luong/bang']) {
    const r = await handleDemoApp(req(p), fake);
    assert.equal(r.status, 404, p);
    assert.equal(r.headers.get(SO_AO_HEADER), '1');
    assert.equal(r.headers.get('cache-control'), 'no-store');
  }
  assert.equal((await handleDemoApp(req('/api/demo-app/targets', { method: 'POST', body: '{}' }), fake)).status, 403);
  assert.equal((await handleDemoApp(req('/api/demo-app/reports/overview', { method: 'DELETE' }), fake)).status, 403);
  assert.equal(seen.length, 0);
  const b = await handleDemoApp(req('/api/demo-app/reports/batch', { method: 'POST', body: JSON.stringify({ urls: ['/api/reports/overview'] }), headers: { 'content-type': 'application/json' } }), fake);
  assert.equal(b.status, 200);
  const sent = seen.at(-1)!;
  assert.equal(sent.url, 'http://127.0.0.1:8790/api/reports/batch');
  assert.equal(sent.method, 'POST');
  assert.deepEqual(JSON.parse(sent.body!), { urls: ['/api/reports/overview'] });
});

void test('S15 đầu kia không xác nhận là số ảo (sai, lỗi, web thật) → 503, không chuyển request', async () => {
  for (const o of [{ soAo: false }, { soAo: 'true' }, { soAo: true, healthStatus: 401 }, { soAo: undefined }]) {
    const { handleDemoApp, seen, fake, forwardToDemo } = await setup(o);
    const r = await handleDemoApp(req('/api/demo-app/reports/overview'), fake);
    assert.equal(r.status, 503, JSON.stringify(o));
    assert.ok(!seen.some((x) => x.url.includes('/api/reports/')), 'không gửi request số liệu');
    // Đường tài khoản is_demo cũng vậy.
    assert.equal((await forwardToDemo(req('/api/reports/overview'), fake)).status, 503);
    assert.ok(!seen.some((x) => x.url.includes('/api/reports/')));
  }
});

void test('S15 kiểm lại định kỳ: đầu kia đổi thành không phải số ảo thì ngừng chuyển', async () => {
  const mod = await import('../lib/auth/demo-account');
  const { env } = await import('cloudflare:workers');
  Object.assign(env as object, { THP_DEMO_UPSTREAM: 'http://127.0.0.1:8790', THP_DEMO_UPSTREAM_PASSWORD: 'x' });
  mod.resetDemoSession();
  let soAo = true, now = 1_000_000_000_000, data = 0;
  const realNow = Date.now;
  Date.now = () => now;
  try {
    const fake = (async (input: RequestInfo | URL) => {
      const url = input as string;
      if (url.endsWith('/api/auth/login')) return new Response('{}', { headers: { 'set-cookie': 'thp_session=ao; Path=/' } });
      if (url.endsWith('/api/demo/la-so-ao')) return Response.json({ soAo });
      data++;
      return Response.json({ ok: 1 });
    }) as typeof fetch;
    assert.equal((await mod.handleDemoApp(req('/api/demo-app/targets'), fake)).status, 200);
    soAo = false;
    now += 60_000;
    assert.equal((await mod.handleDemoApp(req('/api/demo-app/targets'), fake)).status, 200, 'trong 5 phút chưa kiểm lại');
    now += 5 * 60_000;
    assert.equal((await mod.handleDemoApp(req('/api/demo-app/targets'), fake)).status, 503, 'quá 5 phút: kiểm lại, đầu kia không còn số ảo');
    assert.equal(data, 2);
  } finally { Date.now = realNow; }
});

void test('S15 hạn mức: quá DEMO_APP_RATE_MAX lời / phút mỗi IP thì 429', async () => {
  const { demoAppRateLimited, resetDemoSession, DEMO_APP_RATE_MAX } = await import('../lib/auth/demo-account');
  resetDemoSession();
  const t = 5_000_000;
  for (let i = 0; i < DEMO_APP_RATE_MAX; i++) assert.equal(demoAppRateLimited('1.2.3.4', t), false);
  assert.equal(demoAppRateLimited('1.2.3.4', t), true);
  assert.equal(demoAppRateLimited('5.6.7.8', t), false, 'IP khác không ảnh hưởng');
  assert.equal(demoAppRateLimited('1.2.3.4', t + 60_001), false, 'sang phút mới');
});

void test('S15 worker: nhánh /api/demo-app đứng trước mọi đọc DB, kiểm phiên, phân quyền, cache; tài khoản is_demo chỉ đọc', () => {
  const src = readFileSync(new URL('../worker.ts', import.meta.url), 'utf8');
  const body = src.slice(src.indexOf('async fetch(request: Request, env: Cloudflare.Env'));
  const at = body.indexOf('if (pathname.startsWith(DEMO_APP_PREFIX))');
  assert.ok(at > 0);
  for (const later of ['await refreshTeamSource()', 'getSessionUserFromRequest(request)', 'scopeApi(user', 'cachedReport(', 'batchReports(request'])
    assert.ok(body.indexOf(later) > at, `${later} phải sau nhánh demo-app`);
  assert.ok(body.slice(0, at).indexOf('env.DB') < 0, 'không đọc DB trước nhánh demo-app');
  const demoUser = body.indexOf("if (user.demo && pathname !== '/api/chat/ve') {");
  assert.ok(demoUser > 0 && body.indexOf('demoReadOnly(request.method, pathname)', demoUser) - demoUser < 400);
});

void test('S15 tiến trình số ảo tự báo: web thật trả soAo false, bản DEMO_MODE=1 trả true', async () => {
  const { env } = await import('cloudflare:workers');
  const e = env as unknown as Record<string, unknown>;
  const { GET } = await import('../app/api/demo/la-so-ao/route');
  const old = e.DEMO_MODE;
  try {
    delete e.DEMO_MODE;
    assert.deepEqual(await GET().json(), { soAo: false });
    e.DEMO_MODE = '1';
    assert.deepEqual(await GET().json(), { soAo: true });
  } finally { if (old === undefined) delete e.DEMO_MODE; else e.DEMO_MODE = old; }
});
