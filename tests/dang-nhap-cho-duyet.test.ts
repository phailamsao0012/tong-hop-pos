// Tài khoản Chờ duyệt (12/12/2026, plan app iOS S1): tự tạo trên app, chưa được chủ hệ thống duyệt thì không thấy số liệu nào.
// D1 giả, tài khoản ảo.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { emptyDb } from './support/d1-sqlite';
import { logout } from './support/session';

const { raw } = emptyDb({ AUTH_SECRET: 'bi-mat-thu' });
after(logout);
const b64 = (bytes: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
async function addWithSession(id: string, extra: { status?: string; role?: string; views?: string[] } = {}) {
  const now = new Date().toISOString();
  if (extra.status) raw.prepare('INSERT INTO users (id,email,name,password_hash,role,disabled,created_at,updated_at,views_json,status) VALUES (?,?,?,?,?,0,?,?,?,?)')
    .run(id, `${id}@thu.vn`, id, '-', extra.role ?? 'staff', now, now, JSON.stringify(extra.views ?? []), extra.status);
  // Tài khoản cũ: không ghi cột status → mặc định 'hoat_dong'.
  else raw.prepare('INSERT INTO users (id,email,name,password_hash,role,disabled,created_at,updated_at,views_json) VALUES (?,?,?,?,?,0,?,?,?)')
    .run(id, `${id}@thu.vn`, id, '-', extra.role ?? 'staff', now, now, JSON.stringify(extra.views ?? []));
  const token = `tok-${id}`;
  raw.prepare('INSERT INTO sessions (id,user_id,created_at,expires_at) VALUES (?,?,?,?)').run(b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))), id, now, new Date(Date.now() + 86400000).toISOString());
  (globalThis as { __testCookie?: string }).__testCookie = `thp_session=${token}`;
}

void test('tài khoản cũ mặc định hoat_dong, /api/auth/me có danh sách trang', async () => {
  await addWithSession('cu', { role: 'director', views: ['overview', 'calls'] });
  const { GET } = await import('../app/api/auth/me/route');
  const me = await (await GET()).json() as { status: string; pages: string[]; demo: boolean };
  assert.equal(me.status, 'hoat_dong');
  assert.equal(me.demo, false);
  assert.ok(me.pages.includes('overview') && me.pages.includes('calls'));
  assert.ok(!me.pages.includes('config'), 'giám đốc không có trang chủ hệ thống');
});

void test('tài khoản cho_duyet: /api/auth/me trả status cho_duyet, pages [] và không POS nào; cổng API chặn 403 mọi route số liệu', async () => {
  // Cả khi lỡ ghi sẵn trang (hay vai trò cao) thì Chờ duyệt vẫn không thấy gì.
  await addWithSession('moi', { status: 'cho_duyet', role: 'director', views: ['overview', 'customers'] });
  const { GET } = await import('../app/api/auth/me/route');
  const me = await (await GET()).json() as { status: string; pages: string[]; role: string; views: string[]; posIds: string[]; mfaRequired: boolean };
  assert.equal(me.status, 'cho_duyet');
  assert.deepEqual(me.pages, []);
  assert.equal(me.role, 'staff');
  assert.deepEqual(me.views, []);
  assert.deepEqual(me.posIds, ['__none__']);
  assert.equal(me.mfaRequired, false);
  const { getSessionUser } = await import('../lib/auth/auth');
  const { sessionGate } = await import('../lib/auth/mfa-gate');
  const { scopeApi } = await import('../lib/auth/access');
  const user = (await getSessionUser())!;
  for (const path of ['/api/reports/overview', '/api/reports/customers?group=all', '/api/reports/calls', '/api/reports/batch', '/api/targets', '/api/activity']) {
    const g = sessionGate(user);
    assert.equal(g?.status, 403, path);
    assert.equal(g?.body.status, 'cho_duyet', path);
    // Lớp thứ hai: có lọt qua cổng thì phân quyền theo trang vẫn không mở trang nào.
    if (path.startsWith('/api/reports/') && path !== '/api/reports/batch') assert.ok(scopeApi(user, 'GET', new URL(`https://x${path}`)).blocked || scopeApi(user, 'GET', new URL(`https://x${path}`)).url.searchParams.get('pos') === '__none__', path);
  }
});

void test('worker.ts: cổng sessionGate đứng trước gộp báo cáo, phân quyền và cache; /api/auth/* không qua cổng (để xem mình, đăng xuất, xoá tài khoản)', () => {
  const full = readFileSync(new URL('../worker.ts', import.meta.url), 'utf8');
  const src = full.slice(full.indexOf('async fetch(request'));
  const gate = src.indexOf('const gate = sessionGate(user)');
  assert.ok(gate > 0);
  assert.ok(gate < src.indexOf("pathname === '/api/reports/batch'") && gate < src.indexOf('const r = scopeApi(user') && gate < src.indexOf('cachedReport(scoped'));
  assert.ok(src.lastIndexOf("!pathname.startsWith('/api/auth/')", gate) > 0);
});
