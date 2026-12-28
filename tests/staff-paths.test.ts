// Tài khoản Nhân viên: đường API chưa khai phạm vi thì đóng (28/12/2026, plan quyền xem theo vai trò, Đợt 1). Không có dữ liệu thật.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ALL_VIEWS, parseAccess, scopeApi, trangCuaDuong } from '../lib/auth/access';
import { STAFF_OPEN } from '../lib/auth/staff-paths';

const VIEWS = JSON.stringify(ALL_VIEWS);
const as = (role: string, team = 'cskh', views = VIEWS) => parseAccess({ role, views_json: views, team });
const blocked = (role: string, method: string, path: string, views = VIEWS) => scopeApi(as(role, 'cskh', views), method, new URL(`https://x${path}`)).blocked;

const files = readdirSync('app/api', { recursive: true, encoding: 'utf8' }).map((f) => f.replaceAll('\\', '/')).filter((f) => f.endsWith('/route.ts'));
const routes = files.map((f) => ({ path: `/api/${f.slice(0, -'/route.ts'.length)}`, methods: [...readFileSync(`app/api/${f}`, 'utf8').matchAll(/export (?:async function|const) (GET|POST|PUT|PATCH|DELETE)\b/g)].map((m) => m[1]) }));

// Không qua cổng phân quyền: đăng nhập, webhook, máy chủ khác gọi bằng khoá riêng.
const NO_SESSION = /^\/api\/(auth\/|hr\/|chat-noi-bo\/|dao-tao\/|telegram\/webhook$|zalo\/(webhook$|anh\/)|recruit\/webhook$|marketing\/sheet-webhook$)/;

void test('nhân viên tick mọi trang: chỉ gọi được đường gắn với trang hoặc đường khai trong STAFF_OPEN', () => {
  assert.ok(routes.length > 100);
  for (const { path, methods } of routes) {
    if (NO_SESSION.test(path) || trangCuaDuong(path).length) continue;
    for (const m of methods) {
      const open = (STAFF_OPEN[m] ?? []).includes(path);
      assert.equal(!blocked('staff', m, path), open, `${m} ${path}`);
    }
  }
});

void test('nhân viên không được tick trang nào: đường gắn với trang đều đóng', () => {
  for (const { path, methods } of routes) if (trangCuaDuong(path).length) for (const m of methods) assert.ok(blocked('staff', m, path, '[]'), `${m} ${path}`);
});

void test('đường khai trong STAFF_OPEN đều có thật', () => {
  for (const [m, list] of Object.entries(STAFF_OPEN)) for (const p of list) assert.ok(routes.some((r) => r.path === p && r.methods.includes(m)), `${m} ${p}`);
});

void test('giờ đồng bộ: nhân viên chỉ đọc bản rút gọn', () => {
  assert.equal(blocked('staff', 'GET', '/api/sync/pos?lite=1'), undefined);
  assert.ok(blocked('staff', 'GET', '/api/sync/pos'));
  assert.ok(blocked('staff', 'POST', '/api/sync/pos?lite=1'));
});

void test('Giám đốc và Trưởng nhóm giữ nguyên như trước ở Đợt 1', () => {
  for (const role of ['director', 'lead']) for (const p of ['/api/employees', '/api/reports/kpi-day', '/api/reports/loc-options', '/api/search']) assert.equal(blocked(role, 'GET', p), undefined, `${role} ${p}`);
});
