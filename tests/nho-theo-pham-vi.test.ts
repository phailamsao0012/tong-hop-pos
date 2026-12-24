import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyDb } from './support/d1-sqlite';
import { loginAs, logout } from './support/session';
import { GET as huyHieu } from '../app/api/reports/cskh-badge/route';
import { GET as bacThangSale } from '../app/api/reports/sale-ladder/route';
import { GET as chatLuongSo } from '../app/api/reports/sale-quality/route';
import { scopeApi, type Access } from '../lib/auth/access';
import { POS } from '../lib/shared/report-model';
import { todayVn } from '../lib/shared/report-time';
import { withSegLens } from '../lib/shared/seg-lens';

// Số được nhớ vài phút trong máy chủ phải nhớ riêng theo phạm vi: người xem sau không bao giờ nhận số của phạm vi người xem trước. Số ảo.
const PID = POS[0].id, T1 = 'wt_00000000-0000-4000-8000-000000000001', T2 = 'wt_00000000-0000-4000-8000-000000000002';

void test('số nhớ sẵn không lẫn giữa Leader đã gán team, chủ hệ thống và bộ phận đang chọn ở thanh trên', async () => {
  const f = emptyDb(), nay = new Date(), luc = new Date(nay.getTime() - 60_000).toISOString().slice(0, 19), don = `${todayVn(nay.getTime())}T00:00:01`;
  try {
    f.raw.exec(`INSERT INTO pos_shops(id,name,shop_id,enabled) VALUES ('${PID}','POS','1',1) ON CONFLICT(id) DO NOTHING;
      INSERT INTO pos_users(id,pos_id,user_id,name,is_active,fetched_at) VALUES ${[['a', 'Người A CSKH'], ['b', 'Người B CSKH'], ['s', 'Người S SALE'], ['t', 'Người T SALE']].map(([u, n]) => `('${PID}:${u}','${PID}','${u}','${n}',1,'${luc}')`).join(',')};
      INSERT INTO app_settings(key,value,updated_at) VALUES ('web_teams_v1','${JSON.stringify([{ id: T1, name: 'Team ảo', dept: 'cskh', memberIds: ['a'] }, { id: T2, name: 'Team ảo Sale', dept: 'sale', memberIds: ['s'] }])}','${luc}');
      INSERT INTO customer_notes(id,pos_id,customer_id,author_id,message,created_at,fetched_at) VALUES ${['a', 'b'].map((u) => `('n${u}','${PID}','k${u}','${u}','gọi','${luc}','${luc}')`).join(',')};
      INSERT INTO raw_pos_orders(id,pos_id,shop_id,source_order_id,phone,seller_id,status_code,net_total,created_at,first_confirmed_at,fetched_at,tags_json) VALUES ${['s', 't'].map((u, i) => `('${PID}:d${u}','${PID}','1','d${u}','091000000${i}','${u}',3,100000,'${don}','${don}','${luc}','[]')`).join(',')}`);
    await loginAs(f.raw, 'owner', {});
    const goi = async <T>(a: Access, path: string, get: (r: Request) => Promise<Response>) => {
      const r = scopeApi(a, 'GET', new URL(`https://x${path}`));
      assert.equal(r.blocked, undefined, r.blocked);
      const res = await withSegLens(r.url, () => get(new Request(r.url)));
      assert.equal(res.status, 200, path);
      return await res.json() as T;
    };
    const chu: Access = { role: 'owner', views: [], posIds: null, team: 'all' };
    const leader = (id: string, dept: 'cskh' | 'sale'): Access => ({ role: 'lead', views: dept === 'sale' ? ['sale-quality'] : [], posIds: null, team: 'all', teamScope: { ids: [id], dept } });
    const khongAi: Access = { role: 'lead', views: ['calls', 'sale-quality'], posIds: null, team: 'all', teamScope: { ids: [], dept: 'all' } };
    const ky = `start=${todayVn()}&end=${todayVn()}&posIds=${PID}`;
    for (const [ten, doc, thu] of [
      ['huy hiệu số cuộc trên menu', (a: Access, them = '') => goi<{ callsToday: number }>(a, `/api/reports/cskh-badge?posIds=${PID}${them}`, huyHieu).then((r) => r.callsToday),
        [[leader(T1, 'cskh'), '', 1], [chu, '', 2], [khongAi, '', 0], [chu, '&seg=sale', 0], [chu, '', 2], [leader(T1, 'cskh'), '', 1]]],
      ['chất lượng số Sale', (a: Access, them = '') => goi<{ total: { customers: number } }>(a, `/api/reports/sale-quality?${ky}${them}`, chatLuongSo).then((r) => r.total.customers),
        [[leader(T2, 'sale'), '', 1], [chu, '', 2], [khongAi, '', 0], [chu, '&seg=cskh', 0], [chu, '', 2]]],
      ['bậc thang mua lại bên Sale theo tháng', (a: Access, them = '') => goi<{ total: { t0: number } }>(a, `/api/reports/sale-ladder?posIds=${PID}${them}`, bacThangSale).then((r) => r.total.t0),
        [[leader(T2, 'sale'), '', 1], [chu, '', 2], [chu, '&staffId=t', 1], [leader(T2, 'sale'), '&staffId=t', 0], [chu, '&seg=cskh', 0], [chu, '', 2]]],
      ['bậc thang mua lại bên Sale theo nhóm', (a: Access, them = '') => goi<{ total: { t0: number }; other: number }>(a, `/api/reports/sale-ladder?by=group&${ky}${them}`, bacThangSale).then((r) => r.total.t0 + r.other),
        [[leader(T2, 'sale'), '', 1], [chu, '', 2], [chu, '&staffId=t', 1], [leader(T2, 'sale'), '&staffId=t', 0], [chu, '&seg=cskh', 0], [chu, '', 2]]],
    ] as [string, (a: Access, them?: string) => Promise<number>, [Access, string, number][]][])
      for (const [i, [a, them, dung]] of thu.entries()) assert.equal(await doc(a, them), dung, `${ten}: lượt ${i + 1}, ${a.role}${them}`);
  } finally { logout(); f.raw.close(); }
});
