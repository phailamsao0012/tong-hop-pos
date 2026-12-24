import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyDb } from './support/d1-sqlite';
import { loginAs, logout } from './support/session';
import { GET as lichSuApp } from '../app/api/app/cuoc-goi-nv/route';
import { GET as bang } from '../app/api/reports/calls/route';
import { GET as lichSu } from '../app/api/reports/calls/history/route';
import { scopeApi, type Access } from '../lib/auth/access';
import { getSessionUser } from '../lib/auth/auth';
import { POS } from '../lib/shared/report-model';
import { withSegLens } from '../lib/shared/seg-lens';

// Khung Lịch sử chỉ mở được người có thể nằm trong bảng Cuộc gọi của chính tài khoản đang xem. Số ảo, tên ảo.
const D = '2026-11-10', PID = POS[0].id, T1 = 'wt_00000000-0000-4000-8000-000000000001';

void test('lịch sử cuộc gọi theo đúng phạm vi của bảng: Leader, Mentor đã gán team; bộ phận của tài khoản; chủ hệ thống không giới hạn', async () => {
  const f = emptyDb();
  try {
    f.raw.exec(`INSERT INTO pos_shops(id,name,shop_id,enabled) VALUES ('${PID}','POS','1',1) ON CONFLICT(id) DO NOTHING;
      INSERT INTO pos_users(id,pos_id,user_id,name,is_active,fetched_at) VALUES ${[['a', 'Người A CSKH'], ['b', 'Người B CSKH'], ['s', 'Người S SALE']].map(([u, n]) => `('${PID}:${u}','${PID}','${u}','${n}',1,'${D}')`).join(',')};
      INSERT INTO app_settings(key,value,updated_at) VALUES ('web_teams_v1','${JSON.stringify([{ id: T1, name: 'Team ảo', dept: 'cskh', memberIds: ['a'] }])}','${D}');
      INSERT INTO customer_notes(id,pos_id,customer_id,author_id,message,created_at,fetched_at) VALUES ${['a', 'b', 's'].map((u) => `('n${u}','${PID}','k${u}','${u}','gọi','${D}T03:00:00','${D}')`).join(',')}`);
    await loginAs(f.raw, 'lead', { views: ['calls'] });
    const goi = async (a: Access, path: string, get: (r: Request) => Promise<Response>) => {
      const r = scopeApi(a, 'GET', new URL(`https://x${path}`));
      assert.equal(r.blocked, undefined);
      return withSegLens(r.url, () => get(new Request(r.url)));
    };
    const ky = `start=${D}&end=${D}&posIds=${PID}`;
    const team = { ids: [T1], dept: 'cskh' as const };
    for (const [ten, a, duoc] of [
      ['Leader đã gán team', { role: 'lead', views: [], posIds: null, team: 'all', teamScope: team }, ['a']],
      ['Mentor đã gán team', { role: 'mentor', views: [], posIds: null, team: 'all', teamScope: team }, ['a']],
      ['gán vào không team nào', { role: 'lead', views: [], posIds: null, team: 'all', teamScope: { ids: [], dept: 'cskh' } }, []],
      ['tài khoản bộ phận CSKH, chưa gán team', { role: 'lead', views: ['calls'], posIds: null, team: 'cskh' }, ['a', 'b']],
      ['chủ hệ thống', { role: 'owner', views: [], posIds: null, team: 'all' }, ['a', 'b', 's']],
    ] as [string, Access, string[]][]) {
      const b = await (await goi(a, `/api/reports/calls?${ky}`, bang)).json() as { staff: { authorId: string }[] };
      assert.deepEqual(b.staff.map((s) => s.authorId).sort(), duoc, `${ten}: bảng`);
      for (const u of ['a', 'b', 's']) {
        const res = await goi(a, `/api/reports/calls/history?${ky}&authorId=${u}&wscope=${T1}`, lichSu);
        assert.equal(res.status, duoc.includes(u) ? 200 : 403, `${ten}: lịch sử của ${u}`);
        const body = await res.json() as { items?: unknown[]; error?: string };
        if (duoc.includes(u)) assert.equal(body.items!.length, 1); else assert.deepEqual(Object.keys(body), ['error']);
      }
    }
  } finally { logout(); f.raw.close(); }
});

void test('lịch sử cuộc gọi trong app iPhone và trên web cùng một phạm vi, theo đúng phiên đăng nhập', async () => {
  const f = emptyDb();
  try {
    f.raw.exec(`INSERT INTO pos_shops(id,name,shop_id,enabled) VALUES ('${PID}','POS','1',1) ON CONFLICT(id) DO NOTHING;
      INSERT INTO pos_users(id,pos_id,user_id,name,is_active,fetched_at) VALUES ${[['a', 'Người A CSKH'], ['b', 'Người B CSKH'], ['s', 'Người S SALE'], ['m', 'Người M MKT']].map(([u, n]) => `('${PID}:${u}','${PID}','${u}','${n}',1,'${D}')`).join(',')};
      INSERT INTO app_settings(key,value,updated_at) VALUES ('web_teams_v1','[]','${D}');
      INSERT INTO customer_notes(id,pos_id,customer_id,author_id,message,created_at,fetched_at) VALUES ${['a', 'b', 's', 'm'].map((u) => `('n${u}','${PID}','k${u}','${u}','gọi','${D}T03:00:00','${D}')`).join(',')}`);
    const hoi = async (duong: string, get: (r: Request) => Promise<Response>) => {
      const r = scopeApi((await getSessionUser())!, 'GET', new URL(`https://x${duong}${duong.includes('?') ? '&' : '?'}start=${D}&end=${D}&posIds=${PID}`));
      assert.equal(r.blocked, undefined);
      return withSegLens(r.url, () => get(new Request(r.url)));
    };
    const tatCa = ['a', 'b', 's', 'm'];
    for (const [ten, role, team, gan, duoc] of [
      ['Leader đã gán team', 'lead', 'all', 'leaderUserId', ['a']],
      ['Leader bộ phận CSKH, chưa gán team', 'lead', 'cskh', null, ['a', 'b']],
      ['Leader chưa gán bộ phận', 'lead', 'all', null, tatCa],
      ['giám đốc chỉ xem CSKH', 'director', 'cskh', null, ['a', 'b']],
      ['giám đốc', 'director', 'all', null, tatCa],
      ['chủ hệ thống', 'owner', 'all', null, tatCa],
    ] as const) {
      const id = await loginAs(f.raw, role, { views: ['calls'], team });
      f.raw.prepare("UPDATE app_settings SET value=? WHERE key='web_teams_v1'").run(JSON.stringify([{ id: T1, name: 'Team ảo', dept: 'cskh', memberIds: ['a'], ...(gan ? { [gan]: id } : {}) }]));
      const b = await (await hoi('/api/reports/calls', bang)).json() as { staff: { authorId: string }[] };
      assert.deepEqual(b.staff.map((x) => x.authorId).sort(), [...duoc].sort(), `${ten}: bảng trên web`);
      for (const u of tatCa) {
        const dung = (duoc as readonly string[]).includes(u) ? 200 : 403;
        assert.equal((await hoi(`/api/reports/calls/history?authorId=${u}`, lichSu)).status, dung, `${ten}: web, lịch sử của ${u}`);
        assert.equal((await hoi(`/api/app/cuoc-goi-nv?authorId=${u}`, lichSuApp)).status, dung, `${ten}: app, lịch sử của ${u}`);
      }
      assert.equal((await hoi(`/api/app/cuoc-goi-nv?authorId=${id}`, lichSuApp)).status, 200, `${ten}: app, của chính mình`);
    }
    // Không được cấp trang Cuộc gọi: web chặn ngay ở cổng, trong app cũng chỉ mở được của chính mình.
    for (const [ten, role, sale] of [['Leader', 'lead', false], ['Leader đã gán team Sale', 'lead', true], ['giám đốc', 'director', false]] as const) {
      const id = await loginAs(f.raw, role, { views: ['marketing'], team: 'all' });
      f.raw.prepare("UPDATE app_settings SET value=? WHERE key='web_teams_v1'").run(JSON.stringify(sale ? [{ id: T1, name: 'Team ảo', dept: 'sale', memberIds: ['s'], leaderUserId: id }] : []));
      assert.ok(scopeApi((await getSessionUser())!, 'GET', new URL(`https://x/api/reports/calls/history?authorId=s&start=${D}&end=${D}`)).blocked, `${ten}: web chặn ở cổng`);
      for (const u of [...tatCa, id]) {
        const r = await hoi(`/api/app/cuoc-goi-nv?authorId=${u}`, lichSuApp);
        assert.equal(r.status, u === id ? 200 : 403, `${ten} không có trang Cuộc gọi: app, lịch sử của ${u}`);
        if (u !== id) assert.deepEqual(await r.json(), { error: 'Tài khoản của bạn không được cấp quyền xem phần này.' });
      }
    }
  } finally { logout(); f.raw.close(); }
});
