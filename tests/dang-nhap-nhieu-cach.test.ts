// Đăng nhập nhiều cách cho app iOS (12/12/2026, plan app iOS S2–S7, hợp đồng mục 10). D1 giả, khoá ký thử tự tạo, tài khoản ảo.
// Không gọi mạng: fetch toàn cục được thay bằng bản giả (khoá công khai Apple / Google, gửi thư Brevo).
import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { emptyDb } from './support/d1-sqlite';
import { logout } from './support/session';
import { resetSignupLimits } from '../lib/auth/self-signup';
import { resetAppleKeyCache } from '../lib/auth/apple-id';
import { resetGoogleKeyCache } from '../lib/auth/google-id';

const { raw } = emptyDb({ AUTH_SECRET: 'bi-mat-thu', BREVO_API_KEY: 'gia', MAIL_FROM: 'gui@thu.vn', GOOGLE_CLIENT_ID: 'web-client-thu' });
const realFetch = globalThis.fetch;
const mails: { to: string; subject: string }[] = [];
let appleJwk: JsonWebKey, googleJwk: JsonWebKey, appleKey: CryptoKey, googleKey: CryptoKey;
const enc = new TextEncoder();
const b64u = (b: Uint8Array | string) => Buffer.from(typeof b === 'string' ? enc.encode(b) : b).toString('base64url');
const sha256hex = async (s: string) => Buffer.from(await crypto.subtle.digest('SHA-256', enc.encode(s))).toString('hex');
async function jwt(key: CryptoKey, kid: string, claims: Record<string, unknown>) {
  const input = `${b64u(JSON.stringify({ alg: 'RS256', kid }))}.${b64u(JSON.stringify(claims))}`;
  return `${input}.${b64u(new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(input))))}`;
}
const now = () => Math.floor(Date.now() / 1000);
let seq = 0;
const appleToken = async (o: { sub: string; email?: string; verified?: boolean; nonce?: string; aud?: string }) => {
  const nonce = o.nonce ?? `nonce-${++seq}`;
  return { nonce, token: await jwt(appleKey, 'apple-thu', { iss: 'https://appleid.apple.com', aud: o.aud ?? 'vn.megatech.tonghoppos', sub: o.sub, exp: now() + 600, iat: now(), nonce: await sha256hex(nonce), jti: seq, ...(o.email ? { email: o.email, email_verified: o.verified === false ? 'false' : 'true' } : {}) }) };
};

before(async () => {
  const gen = () => crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const a = await gen(), g = await gen();
  appleKey = a.privateKey; googleKey = g.privateKey;
  appleJwk = { ...(await crypto.subtle.exportKey('jwk', a.publicKey)), kid: 'apple-thu' } as JsonWebKey;
  googleJwk = { ...(await crypto.subtle.exportKey('jwk', g.publicKey)), kid: 'google-thu' } as JsonWebKey;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : input instanceof URL ? input.href : input;
    if (url === 'https://appleid.apple.com/auth/keys') return Response.json({ keys: [appleJwk] });
    if (url === 'https://www.googleapis.com/oauth2/v3/certs') return Response.json({ keys: [googleJwk] }, { headers: { 'cache-control': 'max-age=3600' } });
    if (url === 'https://api.brevo.com/v3/smtp/email') { const b = JSON.parse(init?.body as string) as { to: { email: string }[]; subject: string }; mails.push({ to: b.to[0].email, subject: b.subject }); return Response.json({}); }
    throw new Error(`mạng không được gọi trong test: ${url}`);
  }) as typeof fetch;
  resetAppleKeyCache(); resetGoogleKeyCache();
});
after(() => { globalThis.fetch = realFetch; logout(); });
beforeEach(() => resetSignupLimits());

const post = (url: string, body: unknown, cookie?: string) => new Request(`https://x${url}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': '10.0.0.1', ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });
const sessionOf = (r: Response) => /thp_session=([^;]+)/.exec(r.headers.get('set-cookie') ?? '')?.[1] ?? null;
const userRow = (email: string) => raw.prepare('SELECT id,status,signup_via,is_demo,role,password_hash FROM users WHERE email=?').get(email) as { id: string; status: string; signup_via: string; is_demo: number; role: string; password_hash: string } | undefined;
async function me(token: string) {
  (globalThis as { __testCookie?: string }).__testCookie = `thp_session=${token}`;
  const { GET } = await import('../app/api/auth/me/route');
  return (await GET()).json() as Promise<{ status: string; pages: string[]; hasPassword: boolean; providers: string[]; email: string }>;
}

void test('S2 tự tạo tài khoản: mã 6 số qua email → tài khoản Chờ duyệt + phiên; sai mã bị từ chối; quá 5 lần/giờ/IP bị chặn', async () => {
  const { POST: signup } = await import('../app/api/auth/signup/route');
  const { POST: verify } = await import('../app/api/auth/signup/verify/route');
  const r = await signup(post('/api/auth/signup', { name: 'Người Thử', email: 'moi@thu.vn', password: 'MatKhau-thu-2026!' }));
  const j = await r.json() as { step: string; challengeId: string; to: string; minutes: number };
  assert.equal(r.status, 200);
  assert.equal(j.step, 'otp');
  assert.equal(j.minutes, 10);
  assert.ok(!j.to.includes('moi@'), 'email trả về đã che');
  const code = /^(\d{6})/.exec(mails.at(-1)!.subject)![1];
  assert.equal(mails.at(-1)!.to, 'moi@thu.vn');
  assert.equal(userRow('moi@thu.vn'), undefined, 'chưa nhập mã thì chưa có tài khoản');
  assert.equal((await verify(post('/api/auth/signup/verify', { challengeId: j.challengeId, code: code === '000000' ? '111111' : '000000' }))).status, 401);
  const ok = await verify(post('/api/auth/signup/verify', { challengeId: j.challengeId, code }));
  assert.equal(ok.status, 200);
  const token = sessionOf(ok);
  assert.ok(token);
  assert.deepEqual({ status: userRow('moi@thu.vn')!.status, via: userRow('moi@thu.vn')!.signup_via, role: userRow('moi@thu.vn')!.role }, { status: 'cho_duyet', via: 'email', role: 'staff' });
  const m = await me(token);
  assert.deepEqual({ status: m.status, pages: m.pages, hasPassword: m.hasPassword, providers: m.providers }, { status: 'cho_duyet', pages: [], hasPassword: true, providers: [] });
  assert.equal((await verify(post('/api/auth/signup/verify', { challengeId: j.challengeId, code }))).status, 410, 'mã đã dùng');
  // Email đã có tài khoản: trả lời giống hệt (không lộ), thư gửi về chủ email, mã giả không tạo được gì.
  const again = await (await signup(post('/api/auth/signup', { name: 'Kẻ lạ', email: 'moi@thu.vn', password: 'MatKhau-khac-2026!' }))).json() as { step: string; challengeId: string };
  assert.equal(again.step, 'otp');
  assert.match(mails.at(-1)!.subject, /đã có tài khoản/);
  assert.equal((await verify(post('/api/auth/signup/verify', { challengeId: again.challengeId, code: '123456' }))).status, 410);
  resetSignupLimits();
  for (let i = 0; i < 5; i++) assert.equal((await signup(post('/api/auth/signup', { name: 'Spam', email: `spam${i}@thu.vn`, password: 'MatKhau-thu-2026!' }))).status, 200);
  assert.equal((await signup(post('/api/auth/signup', { name: 'Spam', email: 'spam9@thu.vn', password: 'MatKhau-thu-2026!' }))).status, 429);
});

void test('S3 Apple: token ký bằng khoá thử; nonce băm SHA-256; dùng lại token bị từ chối; sub đã liên kết vào thẳng; email đã xác minh mới liên kết tài khoản có sẵn', async () => {
  const { POST: apple } = await import('../app/api/auth/apple/route');
  // Tài khoản mới → Chờ duyệt.
  const t1 = await appleToken({ sub: 'apple-sub-1', email: 'an@privaterelay.appleid.com' });
  const r1 = await apple(post('/api/auth/apple', { identityToken: t1.token, nonce: t1.nonce, name: 'An Thử', remember: true }));
  assert.equal(r1.status, 200);
  assert.equal(((await r1.json()) as { step: string }).step, 'done');
  assert.equal(userRow('an@privaterelay.appleid.com')!.status, 'cho_duyet');
  assert.equal(userRow('an@privaterelay.appleid.com')!.signup_via, 'apple');
  const m = await me(sessionOf(r1)!);
  assert.equal(m.hasPassword, false);
  assert.deepEqual(m.providers, ['apple']);
  // Gửi lại đúng token đó: từ chối.
  assert.equal((await apple(post('/api/auth/apple', { identityToken: t1.token, nonce: t1.nonce }))).status, 401);
  // Lần sau Apple không gửi email: vào bằng sub đã liên kết.
  const t2 = await appleToken({ sub: 'apple-sub-1' });
  const r2 = await apple(post('/api/auth/apple', { identityToken: t2.token, nonce: t2.nonce }));
  assert.equal(r2.status, 200);
  assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM users WHERE signup_via=?').get('apple')!.n, 1, 'không tạo tài khoản thứ hai');
  // Nonce sai, aud sai: từ chối.
  const t3 = await appleToken({ sub: 'apple-sub-2', email: 'b@thu.vn' });
  assert.equal((await apple(post('/api/auth/apple', { identityToken: t3.token, nonce: 'nonce-khac' }))).status, 401);
  const t4 = await appleToken({ sub: 'apple-sub-2', email: 'b@thu.vn', aud: 'app.khac' });
  assert.equal((await apple(post('/api/auth/apple', { identityToken: t4.token, nonce: t4.nonce }))).status, 401);
  // Email trùng tài khoản có sẵn: chưa xác minh thì không liên kết; đã xác minh thì liên kết và vào đúng tài khoản cũ (vẫn hoat_dong).
  raw.prepare("INSERT INTO users (id,email,name,password_hash,role,disabled,created_at,updated_at) VALUES ('u-co-san','cosan@thu.vn','Có Sẵn','-','staff',0,'2026-12-01','2026-12-01')").run();
  const t5 = await appleToken({ sub: 'apple-sub-3', email: 'cosan@thu.vn', verified: false });
  assert.equal((await apple(post('/api/auth/apple', { identityToken: t5.token, nonce: t5.nonce }))).status, 409);
  const t6 = await appleToken({ sub: 'apple-sub-3', email: 'cosan@thu.vn' });
  const r6 = await apple(post('/api/auth/apple', { identityToken: t6.token, nonce: t6.nonce }));
  assert.equal(r6.status, 200);
  assert.equal(raw.prepare("SELECT user_id FROM auth_identities WHERE provider='apple' AND subject='apple-sub-3'").get()!.user_id, 'u-co-san');
  assert.equal((await me(sessionOf(r6)!)).status, 'hoat_dong');
  // Ai bật mã ứng dụng vẫn phải nhập mã.
  raw.prepare("INSERT INTO user_mfa (user_id,totp_secret,totp_enabled_at,updated_at) VALUES ('u-co-san','x','2026-12-01','2026-12-01')").run();
  const t7 = await appleToken({ sub: 'apple-sub-3' });
  const r7 = await (await apple(post('/api/auth/apple', { identityToken: t7.token, nonce: t7.nonce }))).json() as { step: string; challengeId: string };
  assert.equal(r7.step, 'totp');
  assert.equal(raw.prepare('SELECT secret FROM login_challenges WHERE id=?').get(r7.challengeId)!.secret, 'apple');
});

void test('S4 Google trên app: email lạ tạo tài khoản Chờ duyệt, trả megatech://login?code=…; đổi mã một lần, lần hai bị từ chối; mã quá 60 giây hết hạn', async () => {
  const { GET: start } = await import('../app/api/auth/google/app/route');
  const { POST: google } = await import('../app/api/auth/google/route');
  const { POST: exchange } = await import('../app/api/auth/app-exchange/route');
  const s = start(new Request('https://x/api/auth/google/app?remember=1'));
  assert.equal(s.status, 302);
  const cookie = /thp_google=([^;]+)/.exec(s.headers.get('set-cookie')!)![1];
  const [nonce, state, mark] = cookie.split('.');
  assert.equal(mark, '@app1');
  assert.match(s.headers.get('location')!, /^https:\/\/accounts\.google\.com\/o\/oauth2\/v2\/auth\?.*redirect_uri=https%3A%2F%2Fx%2Flogin/);
  const idToken = await jwt(googleKey, 'google-thu', { iss: 'https://accounts.google.com', aud: 'web-client-thu', sub: 'g-sub-1', email: 'gg@thu.vn', email_verified: true, name: 'Gờ Thử', exp: now() + 600, iat: now(), nonce });
  const r = await google(post('/api/auth/google', { credential: idToken, state }, `thp_google=${cookie}`));
  const j = await r.json() as { step: string; redirect: string };
  assert.equal(j.step, 'app');
  assert.equal(sessionOf(r), null, 'cửa sổ Google của app không nhận phiên');
  const code = new URL(j.redirect).searchParams.get('code')!;
  assert.match(j.redirect, /^megatech:\/\/login\?code=/);
  assert.equal(userRow('gg@thu.vn')!.status, 'cho_duyet');
  const e1 = await exchange(post('/api/auth/app-exchange', { code }));
  assert.equal(e1.status, 200);
  assert.ok(sessionOf(e1));
  assert.deepEqual((await me(sessionOf(e1)!)).providers, ['google']);
  assert.equal((await exchange(post('/api/auth/app-exchange', { code }))).status, 401, 'mã dùng lần hai bị từ chối');
  const { issueAppCode, redeemAppCode } = await import('../lib/auth/self-signup');
  const late = await issueAppCode(userRow('gg@thu.vn')!.id, true, 'google-app', new Date(Date.now() - 61000));
  assert.equal(await redeemAppCode(late), null, 'quá 60 giây');
  // Web vẫn giữ "không tạo tài khoản mới" cho email lạ.
  const w = start(new Request('https://x/api/auth/google/app?remember=0'));
  assert.match(w.headers.get('set-cookie')!, /@app0/);
  const { GET: webStart } = await import('../app/api/auth/google/route');
  const ws = await webStart(new Request('https://x/api/auth/google?next=/'));
  const wc = /thp_google=([^;]+)/.exec(ws.headers.get('set-cookie')!)![1];
  const [wn, wst] = wc.split('.');
  const wt = await jwt(googleKey, 'google-thu', { iss: 'https://accounts.google.com', aud: 'web-client-thu', sub: 'g-sub-2', email: 'la@thu.vn', email_verified: true, exp: now() + 600, iat: now(), nonce: wn });
  assert.equal((await google(post('/api/auth/google', { credential: wt, state: wst }, `thp_google=${wc}`))).status, 403);
  assert.equal(userRow('la@thu.vn'), undefined);
});

void test('S6 xoá tài khoản: cần gõ XOA + mật khẩu (hoặc Apple, hoặc Google vừa đăng nhập); xoá sạch, đăng nhập lại báo sai; chủ hệ thống cuối cùng không xoá được', async () => {
  const { POST: del } = await import('../app/api/auth/delete-account/route');
  const { POST: signup } = await import('../app/api/auth/signup/route');
  const { POST: verify } = await import('../app/api/auth/signup/verify/route');
  const { POST: login } = await import('../app/api/auth/login/route');
  const j = await (await signup(post('/api/auth/signup', { name: 'Sẽ Xoá', email: 'xoa@thu.vn', password: 'MatKhau-xoa-2026!' }))).json() as { challengeId: string };
  const code = /^(\d{6})/.exec(mails.at(-1)!.subject)![1];
  const token = sessionOf(await verify(post('/api/auth/signup/verify', { challengeId: j.challengeId, code })))!;
  const c = `thp_session=${token}`;
  const id = userRow('xoa@thu.vn')!.id;
  raw.prepare("INSERT INTO trusted_devices (id,user_id,created_at,expires_at) VALUES ('td-xoa',?, '2026-12-12','2099-01-01')").run(id);
  assert.equal((await del(post('/api/auth/delete-account', { password: 'MatKhau-xoa-2026!' }, c))).status, 400, 'thiếu XOA');
  assert.equal((await del(post('/api/auth/delete-account', { confirm: 'XOA', password: 'sai-mat-khau-1' }, c))).status, 401);
  assert.equal((await del(post('/api/auth/delete-account', { confirm: 'XOA' }, c))).status, 401, 'có mật khẩu thì phải nhập');
  const ok = await del(post('/api/auth/delete-account', { confirm: 'XOA', password: 'MatKhau-xoa-2026!' }, c));
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { ok: true });
  assert.match(ok.headers.get('set-cookie')!, /thp_session=;/);
  assert.equal(userRow('xoa@thu.vn'), undefined);
  for (const t of ['sessions', 'trusted_devices', 'auth_identities', 'login_challenges']) assert.equal(raw.prepare(`SELECT COUNT(*) AS n FROM ${t} WHERE user_id=?`).get(id)!.n, 0, t);
  const log = raw.prepare("SELECT email,name FROM audit_log WHERE action='account.delete' AND user_id=?").get(id) as { email: string; name: string | null };
  assert.ok(log && !log.email.includes('xoa@') && log.email.endsWith('@thu.vn'), 'nhật ký chỉ có email đã che');
  assert.equal((await login(post('/api/auth/login', { email: 'xoa@thu.vn', password: 'MatKhau-xoa-2026!' }))).status, 401, 'đăng nhập lại báo sai');
  // Chỉ Apple: xác nhận bằng identityToken mới của đúng Apple ID đó.
  const { POST: apple } = await import('../app/api/auth/apple/route');
  const ta = await appleToken({ sub: 'apple-xoa', email: 'apxoa@thu.vn' });
  const ca = `thp_session=${sessionOf(await apple(post('/api/auth/apple', { identityToken: ta.token, nonce: ta.nonce })))}`;
  assert.equal((await del(post('/api/auth/delete-account', { confirm: 'XOA' }, ca))).status, 401);
  const other = await appleToken({ sub: 'apple-khac', email: 'khac@thu.vn' });
  assert.equal((await del(post('/api/auth/delete-account', { confirm: 'XOA', identityToken: other.token, nonce: other.nonce }, ca))).status, 401, 'Apple ID khác');
  const tb = await appleToken({ sub: 'apple-xoa' });
  assert.equal((await del(post('/api/auth/delete-account', { confirm: 'XOA', identityToken: tb.token, nonce: tb.nonce }, ca))).status, 200);
  assert.equal(userRow('apxoa@thu.vn'), undefined);
  // Chỉ Google: phiên đăng nhập trong 10 phút thì xoá được, phiên cũ hơn thì phải đăng nhập lại.
  const gid = userRow('gg@thu.vn')!.id;
  const { issueAppCode } = await import('../lib/auth/self-signup');
  const { POST: exchange } = await import('../app/api/auth/app-exchange/route');
  const cg = `thp_session=${sessionOf(await exchange(post('/api/auth/app-exchange', { code: await issueAppCode(gid, true, 'google-app') })))}`;
  raw.prepare('UPDATE sessions SET created_at=? WHERE user_id=?').run(new Date(Date.now() - 11 * 60000).toISOString(), gid);
  const stale = await del(post('/api/auth/delete-account', { confirm: 'XOA' }, cg));
  assert.equal(stale.status, 401);
  assert.match(((await stale.json()) as { error: string }).error, /Đăng nhập lại bằng Google/);
  raw.prepare('UPDATE sessions SET created_at=? WHERE user_id=?').run(new Date().toISOString(), gid);
  assert.equal((await del(post('/api/auth/delete-account', { confirm: 'XOA' }, cg))).status, 200);
  // Chủ hệ thống cuối cùng.
  const { hashPassword } = await import('../lib/auth/auth');
  raw.prepare("INSERT INTO users (id,email,name,password_hash,role,disabled,created_at,updated_at) VALUES ('u-chu','chu@thu.vn','Chủ','" + await hashPassword('MatKhau-chu-2026!') + "','owner',0,'2026-01-01','2026-01-01')").run();
  raw.prepare("INSERT INTO users (id,email,name,password_hash,role,disabled,created_at,updated_at) VALUES ('u-chu-khoa','chu2@thu.vn','Chủ khoá','-','owner',1,'2026-01-02','2026-01-02')").run();
  const b64 = (x: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(x)));
  raw.prepare('INSERT INTO sessions (id,user_id,created_at,expires_at) VALUES (?,?,?,?)').run(b64(await crypto.subtle.digest('SHA-256', enc.encode('tok-chu'))), 'u-chu', new Date().toISOString(), '2099-01-01');
  const last = await del(post('/api/auth/delete-account', { confirm: 'XOA', password: 'MatKhau-chu-2026!' }, 'thp_session=tok-chu'));
  assert.equal(last.status, 403);
  assert.ok(userRow('chu@thu.vn'));
});

void test('S5 Chờ duyệt: chủ hệ thống thấy danh sách; duyệt phải chọn người bên nhân sự (trừ tài khoản dùng thử); từ chối = xoá hẳn', async () => {
  const { GET, POST } = await import('../app/api/users/pending/route');
  const { GET: listUsers } = await import('../app/api/users/route');
  (globalThis as { __testCookie?: string }).__testCookie = 'thp_session=tok-chu';
  const pending = await (await GET()).json() as { id: string; email: string; via: string }[];
  assert.ok(pending.some((p) => p.email === 'moi@thu.vn' && p.via === 'email'));
  assert.ok(pending.some((p) => p.email === 'an@privaterelay.appleid.com' && p.via === 'apple'));
  const all = await (await listUsers(new Request('https://x/api/users'))).json() as { email: string }[];
  assert.ok(!all.some((u) => u.email === 'moi@thu.vn'), 'bảng tài khoản chính không lẫn tài khoản chờ');
  const id = userRow('moi@thu.vn')!.id;
  const call = (body: unknown) => POST(post('/api/users/pending', body));
  assert.equal((await call({ id, action: 'approve', role: 'staff' })).status, 400, 'chưa chọn người bên nhân sự');
  assert.equal((await call({ id, action: 'approve', role: 'owner', demo: true })).status, 400, 'không cấp chủ hệ thống ở bước duyệt');
  raw.prepare("INSERT INTO hr_employees (id,code,full_name,status) VALUES ('nv-1','NV01','Người Thử','dang_lam')").run();
  const ok = await call({ id, action: 'approve', employeeId: 'nv-1', role: 'staff', views: ['overview'], posIds: [], team: 'all' });
  assert.equal(ok.status, 200);
  assert.equal(userRow('moi@thu.vn')!.status, 'hoat_dong');
  assert.equal(raw.prepare('SELECT value FROM app_settings WHERE key=?').get(`user_employee:${id}`)!.value, 'nv-1');
  assert.equal((await call({ id, action: 'approve', role: 'staff', demo: true })).status, 404, 'đã duyệt thì không còn trong danh sách chờ');
  const apple = userRow('an@privaterelay.appleid.com')!.id;
  assert.equal((await call({ id: apple, action: 'reject' })).status, 200);
  assert.equal(userRow('an@privaterelay.appleid.com'), undefined);
  assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM auth_identities WHERE user_id=?').get(apple)!.n, 0);
  // Không phải chủ hệ thống: bị chặn.
  const b64 = (x: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(x)));
  raw.prepare('INSERT INTO sessions (id,user_id,created_at,expires_at) VALUES (?,?,?,?)').run(b64(await crypto.subtle.digest('SHA-256', enc.encode('tok-nv'))), id, new Date().toISOString(), '2099-01-01');
  (globalThis as { __testCookie?: string }).__testCookie = 'thp_session=tok-nv';
  assert.equal((await GET()).status, 403);
});

void test('S7 tài khoản dùng thử: API số liệu chuyển sang tiến trình số ảo (đăng nhập ở đó, cookie thật không sang); chưa cấu hình thì 503, không rơi về dữ liệu thật', async () => {
  const { forwardToDemo, resetDemoSession } = await import('../lib/auth/demo-account');
  const { env } = await import('cloudflare:workers');
  const e = env as unknown as Record<string, unknown>;
  const req = () => new Request('https://posmegatech.com/api/reports/overview?pos=all', { headers: { cookie: 'thp_session=that-that; thp_device=may' } });
  delete e.THP_DEMO_UPSTREAM;
  assert.equal((await forwardToDemo(req())).status, 503);
  Object.assign(e, { THP_DEMO_UPSTREAM: 'http://127.0.0.1:8790/', THP_DEMO_UPSTREAM_PASSWORD: 'mat-khau-demo-thu' });
  resetDemoSession();
  const seen: { url: string; cookie: string | null; body?: string }[] = [];
  let logins = 0;
  const fake = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = input as string, h = new Headers(init?.headers);
    seen.push({ url, cookie: h.get('cookie'), body: typeof init?.body === 'string' ? init.body : undefined });
    if (url.endsWith('/api/auth/login')) { logins++; return new Response('{"step":"done"}', { headers: { 'set-cookie': `thp_session=demo-${logins}; Path=/; HttpOnly` } }); }
    if (url.endsWith('/api/demo/la-so-ao')) return Response.json({ soAo: true });
    if (h.get('cookie') === 'thp_session=demo-1' && logins === 1 && seen.filter((x) => x.url.includes('/api/reports/')).length === 2) return new Response('{}', { status: 401 });
    return new Response('{"so":"ao"}', { headers: { 'content-type': 'application/json', 'set-cookie': 'thp_session=khong-duoc-sang' } });
  }) as typeof fetch;
  const r = await forwardToDemo(req(), fake);
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { so: 'ao' });
  assert.equal(r.headers.get('set-cookie'), null);
  assert.equal(seen[0].url, 'http://127.0.0.1:8790/api/auth/login');
  assert.equal(JSON.parse(seen[0].body!).email, 'giamdoc@demo.megatech.vn');
  assert.equal(seen[1].url, 'http://127.0.0.1:8790/api/demo/la-so-ao', 'kiểm đầu kia là số ảo trước khi chuyển (S15)');
  assert.equal(seen[2].url, 'http://127.0.0.1:8790/api/reports/overview?pos=all');
  assert.equal(seen[2].cookie, 'thp_session=demo-1', 'cookie thật không gửi sang tiến trình số ảo');
  // Phiên bên số ảo hết hạn (401): đăng nhập lại một lần rồi gửi lại.
  const r2 = await forwardToDemo(req(), fake);
  assert.equal(r2.status, 200);
  assert.equal(logins, 2);
  assert.ok(seen.every((x) => !x.cookie?.includes('that-that')));
  // Tài khoản cờ demo: /api/auth/me trả trang theo Giám đốc demo, và cổng worker chuyển hướng trước phân quyền / cache.
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../worker.ts', import.meta.url), 'utf8');
  const at = src.indexOf("if (user.demo && pathname !== '/api/chat/ve') {");
  assert.ok(at > src.indexOf('const gate = sessionGate(user)') && at < src.indexOf("pathname === '/api/reports/batch'") && at < src.indexOf('cachedReport(scoped'));
});

void test('S6 thu hồi token Apple: client_secret ES256 ký bằng khoá .p8 thử, gửi đúng appleid.apple.com/auth/revoke', async () => {
  const { env } = await import('cloudflare:workers');
  const { revokeAppleToken, appleKeysConfigured } = await import('../lib/auth/apple-id');
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']) as CryptoKeyPair;
  const pem = `-----BEGIN PRIVATE KEY-----\n${Buffer.from(await crypto.subtle.exportKey('pkcs8', kp.privateKey)).toString('base64')}\n-----END PRIVATE KEY-----`;
  assert.equal(appleKeysConfigured(), false);
  assert.equal(await revokeAppleToken('rt'), false, 'chưa có khoá thì không gọi Apple');
  Object.assign(env as object, { APPLE_TEAM_ID: 'TEAMTHU01', APPLE_KEY_ID: 'KEYTHU01', APPLE_PRIVATE_KEY: pem });
  let sent: URLSearchParams | null = null, to = '';
  const ok = await revokeAppleToken('refresh-thu', 'refresh_token', (async (u: RequestInfo | URL, init?: RequestInit) => { to = u as string; sent = new URLSearchParams(init?.body as string); return new Response(''); }) as typeof fetch);
  assert.equal(ok, true);
  assert.equal(to, 'https://appleid.apple.com/auth/revoke');
  const p = sent!;
  assert.deepEqual([p.get('client_id'), p.get('token'), p.get('token_type_hint')], ['vn.megatech.tonghoppos', 'refresh-thu', 'refresh_token']);
  const [h, c, s] = p.get('client_secret')!.split('.');
  assert.deepEqual(JSON.parse(Buffer.from(h, 'base64url').toString()), { alg: 'ES256', kid: 'KEYTHU01' });
  const claims = JSON.parse(Buffer.from(c, 'base64url').toString()) as { iss: string; aud: string; sub: string };
  assert.deepEqual([claims.iss, claims.aud, claims.sub], ['TEAMTHU01', 'https://appleid.apple.com', 'vn.megatech.tonghoppos']);
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, kp.publicKey, Buffer.from(s, 'base64url'), enc.encode(`${h}.${c}`)));
  for (const k of ['APPLE_TEAM_ID', 'APPLE_KEY_ID', 'APPLE_PRIVATE_KEY']) delete (env as unknown as Record<string, unknown>)[k];
});

void test('Google trên app Android: lấy nonce dạng JSON, nhận thêm client ID đã khai; trình duyệt thì không nhận client đó', async () => {
  const { env } = await import('cloudflare:workers');
  const { GET: start } = await import('../app/api/auth/google/app/route');
  const { GET: webStart, POST: google } = await import('../app/api/auth/google/route');
  const e = env as { GOOGLE_ANDROID_CLIENT_IDS?: string }, lay = (r: Response) => /thp_google=([^;]+)/.exec(r.headers.get('set-cookie')!)![1];
  const token = (nonce: string, aud: string) => jwt(googleKey, 'google-thu', { iss: 'https://accounts.google.com', aud, sub: 'g-sub-android', email: 'gg@thu.vn', email_verified: true, exp: now() + 600, iat: now(), nonce });
  const s = start(new Request('https://x/api/auth/google/app?native=1')), cookie = lay(s), j = await s.json() as { clientId: string; nonce: string; state: string };
  assert.deepEqual([s.status, j.clientId, cookie.startsWith(`${j.nonce}.${j.state}.`)], [200, 'web-client-thu', true]);
  const gui = async (aud: string) => new URL((await (await google(post('/api/auth/google', { credential: await token(j.nonce, aud), state: j.state }, `thp_google=${cookie}`))).json() as { redirect: string }).redirect).searchParams;
  assert.ok((await gui('android-thu')).get('error'), 'chưa khai thì từ chối');
  try {
    e.GOOGLE_ANDROID_CLIENT_IDS = 'khac, android-thu';
    assert.ok((await gui('android-thu')).get('code'));
    assert.ok((await gui('web-client-thu')).get('code'));
    assert.ok((await gui('la')).get('error'));
    const w = lay(await webStart(new Request('https://x/api/auth/google?next=/'))), [nonce, state] = w.split('.');
    assert.equal((await google(post('/api/auth/google', { credential: await token(nonce, 'android-thu'), state }, `thp_google=${w}`))).status, 401);
  } finally { delete e.GOOGLE_ANDROID_CLIENT_IDS; }
});
