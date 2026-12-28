import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyDb } from './support/d1-sqlite';
import { loginAs, logout } from './support/session';
import { GET as lichSuApp } from '../app/api/app/cuoc-goi-nv/route';
import { GET as bang } from '../app/api/reports/calls/route';
import { GET as lichSu } from '../app/api/reports/calls/history/route';
import { GET as bangKhach } from '../app/api/reports/care/route';
import { GET as bacThang } from '../app/api/reports/care/ladder/route';
import { GET as ghiChuKhach } from '../app/api/reports/care/notes/route';
import { scopeApi, type Access } from '../lib/auth/access';
import { getSessionUser } from '../lib/auth/auth';
import { POS } from '../lib/shared/report-model';
import { withSegLens } from '../lib/shared/seg-lens';

// Khung Lịch sử chỉ mở được người có thể nằm trong bảng Cuộc gọi của chính tài khoản đang xem. Số ảo, tên ảo.
const D = '2026-11-10', PID = POS[0].id, PID2 = POS[1].id, T1 = 'wt_00000000-0000-4000-8000-000000000001', T2 = 'wt_00000000-0000-4000-8000-000000000002';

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
      if (r.blocked) return Response.json({ error: r.blocked }, { status: 403 });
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
      const b = await (await goi(a, `/api/reports/calls?${ky}`, bang)).json() as { staff?: { authorId: string }[] };
      assert.deepEqual((b.staff ?? []).map((s) => s.authorId).sort(), duoc, `${ten}: bảng`);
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
      if (r.blocked) return Response.json({ error: r.blocked }, { status: 403 });
      return withSegLens(r.url, () => get(new Request(r.url)));
    };
    const tatCa = ['a', 'b', 's', 'm'];
    for (const [ten, role, team, gan, duoc] of [
      ['Leader đã gán team', 'lead', 'all', 'leaderUserId', ['a']],
      // 28/12/2026: chưa gán team thì chưa thấy số của ai, kể cả khi tài khoản có ghi bộ phận.
      ['Leader bộ phận CSKH, chưa gán team', 'lead', 'cskh', null, []],
      ['Leader chưa gán bộ phận', 'lead', 'all', null, []],
      ['giám đốc chỉ xem CSKH', 'director', 'cskh', null, ['a', 'b']],
      ['giám đốc', 'director', 'all', null, tatCa],
      ['chủ hệ thống', 'owner', 'all', null, tatCa],
    ] as const) {
      const id = await loginAs(f.raw, role, { views: ['calls'], team });
      f.raw.prepare("UPDATE app_settings SET value=? WHERE key='web_teams_v1'").run(JSON.stringify([{ id: T1, name: 'Team ảo', dept: 'cskh', memberIds: ['a'], ...(gan ? { [gan]: id } : {}) }]));
      const b = await (await hoi('/api/reports/calls', bang)).json() as { staff?: { authorId: string }[] };
      assert.deepEqual((b.staff ?? []).map((x) => x.authorId).sort(), [...duoc].sort(), `${ten}: bảng trên web`);
      for (const u of tatCa) {
        const dung = (duoc as readonly string[]).includes(u) ? 200 : 403;
        assert.equal((await hoi(`/api/reports/calls/history?authorId=${u}`, lichSu)).status, dung, `${ten}: web, lịch sử của ${u}`);
        assert.equal((await hoi(`/api/app/cuoc-goi-nv?authorId=${u}`, lichSuApp)).status, dung, `${ten}: app, lịch sử của ${u}`);
      }
      assert.equal((await hoi(`/api/app/cuoc-goi-nv?authorId=${id}`, lichSuApp)).status, role === 'lead' && !gan ? 403 : 200, `${ten}: app, của chính mình`);
    }
    // Không được cấp trang Cuộc gọi: web chặn ngay ở cổng, trong app cũng chỉ mở được của chính mình.
    for (const [ten, role, sale] of [['Leader', 'lead', false], ['Leader đã gán team Sale', 'lead', true], ['giám đốc', 'director', false]] as const) {
      const id = await loginAs(f.raw, role, { views: ['marketing'], team: 'all' });
      f.raw.prepare("UPDATE app_settings SET value=? WHERE key='web_teams_v1'").run(JSON.stringify(sale ? [{ id: T1, name: 'Team ảo', dept: 'sale', memberIds: ['s'], leaderUserId: id }] : []));
      assert.ok(scopeApi((await getSessionUser())!, 'GET', new URL(`https://x/api/reports/calls/history?authorId=s&start=${D}&end=${D}`)).blocked, `${ten}: web chặn ở cổng`);
      for (const u of [...tatCa, id]) {
        const r = await hoi(`/api/app/cuoc-goi-nv?authorId=${u}`, lichSuApp);
        assert.equal(r.status, u === id && ten !== 'Leader' ? 200 : 403, `${ten} không có trang Cuộc gọi: app, lịch sử của ${u}`);
        if (r.status === 403) assert.deepEqual(Object.keys(await r.json() as object), ['error']);
      }
    }
  } finally { logout(); f.raw.close(); }
});

void test('Khách theo nhân viên: Mentor, Leader đã gán team chỉ đọc được ghi chú và bậc thang của khách, của người trong phạm vi; tài khoản khác như trước', async () => {
  const f = emptyDb();
  try {
    f.raw.exec(`INSERT INTO pos_shops(id,name,shop_id,enabled) VALUES ('${PID}','POS','1',1) ON CONFLICT(id) DO NOTHING;
      INSERT INTO pos_users(id,pos_id,user_id,name,is_active,fetched_at) VALUES ${[['a', 'Người A CSKH'], ['b', 'Người B CSKH'], ['s', 'Người S SALE']].map(([u, n]) => `('${PID}:${u}','${PID}','${u}','${n}',1,'${D}')`).join(',')};
      INSERT INTO app_settings(key,value,updated_at) VALUES ('web_teams_v1','${JSON.stringify([{ id: T1, name: 'Team ảo', dept: 'cskh', memberIds: ['a'] }])}','${D}');
      INSERT INTO pos_customers(id,pos_id,customer_id,name,phone,assigned_user_id,fetched_at) VALUES ${[['ka', "'a'"], ['kb', "'b'"], ['ks', "'s'"], ['k0', 'NULL']].map(([k, u], i) => `('${PID}:${k}','${PID}','${k}','Khách ${k}','090000000${i}',${u},'${D}')`).join(',')};
      INSERT INTO customer_notes(id,pos_id,customer_id,author_id,message,created_at,fetched_at) VALUES ${['ka', 'kb', 'ks', 'k0', 'la'].map((k) => `('n${k}','${PID}','${k}','b','lời riêng ${k}','${D}T03:00:00','${D}')`).join(',')}`);
    await loginAs(f.raw, 'lead', { views: ['care'] });
    const goi = async (a: Access, path: string, get: (r: Request) => Promise<Response>) => {
      const r = scopeApi(a, 'GET', new URL(`https://x${path}`));
      if (r.blocked) return Response.json({ error: r.blocked }, { status: 403 });
      return withSegLens(r.url, () => get(new Request(r.url)));
    };
    const cskh = { ids: [T1], dept: 'cskh' as const }, moi = ['ka', 'kb', 'ks', 'k0', 'la'];
    for (const [ten, a, khach, nguoi] of [
      ['Leader đã gán team', { role: 'lead', views: ['care'], posIds: null, team: 'all', teamScope: cskh }, ['ka', 'k0'], ['a']],
      ['Mentor đã gán team', { role: 'mentor', views: ['care'], posIds: null, team: 'all', teamScope: cskh }, ['ka', 'k0'], ['a']],
      ['gán vào không team nào', { role: 'lead', views: ['care'], posIds: null, team: 'all', teamScope: { ids: [], dept: 'cskh' } }, [], []],
      ['Leader chưa gán team', { role: 'lead', views: ['care'], posIds: null, team: 'all' }, moi, ['a', 'b', 's']],
      ['chủ hệ thống', { role: 'owner', views: [], posIds: null, team: 'all' }, moi, ['a', 'b', 's']],
    ] as [string, Access, string[], string[]][]) {
      if (a.teamScope) {
        // Bảng và khung ghi chú phải cùng một phạm vi: khách nào bảng hiện thì mở được, khách khác thì không.
        const hien = new Set<string>();
        for (const assigned of ['all', '__none']) for (const r of (await (await goi(a, `/api/reports/care?posIds=${PID}&assigned=${assigned}`, bangKhach)).json() as { rows?: { customerId: string }[] }).rows ?? []) hien.add(r.customerId);
        assert.deepEqual([...hien].sort(), [...khach].sort(), `${ten}: bảng`);
      }
      for (const k of moi) {
        const res = await goi(a, `/api/reports/care/notes?posId=${PID}&customerId=${k}&wscope=${T2}`, ghiChuKhach), chu = await res.text();
        assert.equal(res.status, khach.includes(k) ? 200 : 403, `${ten}: ghi chú của ${k}`);
        assert.equal(chu.includes(`lời riêng ${k}`), khach.includes(k), `${ten}: chữ của ${k}`);
      }
      for (const u of ['a', 'b', 's']) assert.equal((await goi(a, `/api/reports/care/ladder?posIds=${PID}&assigned=${u}`, bacThang)).status, nguoi.includes(u) ? 200 : 403, `${ten}: bậc thang của ${u}`);
    }
    // Khách theo nhân viên là mục của CSKH: Leader bên Sale tick thì mở, nhưng chỉ người trong team mình; bỏ tick thì đóng (28/12/2026).
    f.raw.prepare("UPDATE app_settings SET value=? WHERE key='web_teams_v1'").run(JSON.stringify([{ id: T1, name: 'Team ảo', dept: 'cskh', memberIds: ['a'] }, { id: T2, name: 'Team ảo Sale', dept: 'sale', memberIds: ['s'] }]));
    const benSale: Access = { role: 'lead', views: ['care'], posIds: null, team: 'all', teamScope: { ids: [T2], dept: 'sale' } };
    for (const [u, dung] of [['s', 200], ['a', 403], ['b', 403]] as const) {
      assert.equal((await goi(benSale, `/api/reports/care/ladder?posIds=${PID}&assigned=${u}`, bacThang)).status, dung, `Leader bên Sale: bậc thang của ${u}`);
      assert.equal((await goi({ ...benSale, views: [] }, `/api/reports/care/ladder?posIds=${PID}&assigned=${u}`, bacThang)).status, 403, `không tick: ${u}`);
    }
    // Hai POS có khách trùng mã: khách trong phạm vi ở POS này không mở đường sang khách cùng mã ở POS kia.
    f.raw.exec(`INSERT INTO pos_shops(id,name,shop_id,enabled) VALUES ('${PID2}','POS 2','2',1) ON CONFLICT(id) DO NOTHING;
      INSERT INTO pos_users(id,pos_id,user_id,name,is_active,fetched_at) VALUES ('${PID2}:b','${PID2}','b','Người B CSKH',1,'${D}');
      INSERT INTO pos_customers(id,pos_id,customer_id,name,phone,assigned_user_id,fetched_at) VALUES ('${PID2}:ka','${PID2}','ka','Khách khác','0900000099','b','${D}');
      INSERT INTO customer_notes(id,pos_id,customer_id,author_id,message,created_at,fetched_at) VALUES ('n2ka','${PID2}','ka','b','lời riêng POS 2','${D}T03:00:00','${D}')`);
    const leader: Access = { role: 'lead', views: ['care'], posIds: null, team: 'all', teamScope: cskh };
    for (const [pos, dung] of [[PID, 200], [PID2, 403]] as const) {
      const res = await goi(leader, `/api/reports/care/notes?posId=${pos}&customerId=ka`, ghiChuKhach), chu = await res.text();
      assert.equal(res.status, dung, `khách trùng mã ở ${pos}`);
      assert.ok(!chu.includes('lời riêng POS 2'), 'ghi chú của khách cùng mã ở POS kia');
    }
    // Số của mọi người trong một POS, số cả công ty cho phần AI: không trang nào gọi nữa, chỉ chủ hệ thống.
    for (const a of [{ role: 'lead', views: ['shift', 'center'], posIds: null, team: 'all' }, { role: 'lead', views: [], posIds: null, team: 'all', teamScope: cskh }, { role: 'director', views: ['center'], posIds: null, team: 'cskh' }] as Access[])
      for (const p of ['/api/reports/live', '/api/ai/trends']) assert.ok(scopeApi(a, 'GET', new URL(`https://x${p}?start=${D}&end=${D}`)).blocked, p);
    for (const p of ['/api/reports/live', '/api/ai/trends']) assert.equal(scopeApi({ role: 'owner', views: null, posIds: null, team: 'all' }, 'GET', new URL(`https://x${p}?start=${D}&end=${D}`)).blocked, undefined, p);
  } finally { logout(); f.raw.close(); }
});
