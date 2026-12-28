import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyDb } from './support/d1-sqlite';
import { loginAs, logout } from './support/session';
import { GET as huyHieu } from '../app/api/reports/cskh-badge/route';
import { GET as tongQuan } from '../app/api/reports/overview/route';
import { GET as lyDoHoan } from '../app/api/reports/returns/route';
import { GET as bacThangSale } from '../app/api/reports/sale-ladder/route';
import { GET as chatLuongSo } from '../app/api/reports/sale-quality/route';
import { GET as xuHuong } from '../app/api/reports/trend-cards/route';
import { scopeApi, type Access } from '../lib/auth/access';
import { marketingOverview } from '../lib/reports/marketing-overview';
import { POS } from '../lib/shared/report-model';
import { addDays, todayVn, vnDayStartUtc } from '../lib/shared/report-time';
import { withSegLens } from '../lib/shared/seg-lens';

// Số được nhớ vài phút trong máy chủ phải nhớ riêng theo phạm vi: người xem sau không bao giờ nhận số của phạm vi người xem trước. Số ảo.
const PID = POS[0].id, T1 = 'wt_00000000-0000-4000-8000-000000000001', T2 = 'wt_00000000-0000-4000-8000-000000000002';

void test('số nhớ sẵn không lẫn giữa Leader đã gán team, chủ hệ thống và bộ phận đang chọn ở thanh trên', async () => {
  const f = emptyDb(), nay = new Date(), dauNgay = Date.parse(`${vnDayStartUtc(todayVn(nay.getTime()))}Z`), luc = new Date(Math.max(nay.getTime() - 60_000, dauNgay)).toISOString().slice(0, 19), don = `${todayVn(nay.getTime())}T00:00:01`;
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
    // Tài khoản không có người nào trong phạm vi bị từ chối ngay ở cổng nên không tới được số nhớ sẵn.
    const khongAi: Access = { role: 'lead', views: ['calls', 'sale-quality'], posIds: null, team: 'all', teamScope: { ids: [], dept: 'all' } };
    assert.ok(scopeApi(khongAi, 'GET', new URL('https://x/api/reports/cskh-badge')).blocked);
    const ky = `start=${todayVn()}&end=${todayVn()}&posIds=${PID}`;
    for (const [ten, doc, thu] of [
      ['huy hiệu số cuộc trên menu', (a: Access, them = '') => goi<{ callsToday: number }>(a, `/api/reports/cskh-badge?posIds=${PID}${them}`, huyHieu).then((r) => r.callsToday),
        [[leader(T1, 'cskh'), '', 1], [chu, '', 2], [chu, '&seg=sale', 0], [chu, '', 2], [leader(T1, 'cskh'), '', 1]]],
      ['chất lượng số Sale', (a: Access, them = '') => goi<{ total: { customers: number } }>(a, `/api/reports/sale-quality?${ky}${them}`, chatLuongSo).then((r) => r.total.customers),
        [[leader(T2, 'sale'), '', 1], [chu, '', 2], [chu, '&seg=cskh', 0], [chu, '', 2]]],
      ['bậc thang mua lại bên Sale theo tháng', (a: Access, them = '') => goi<{ total: { t0: number } }>(a, `/api/reports/sale-ladder?posIds=${PID}${them}`, bacThangSale).then((r) => r.total.t0),
        [[leader(T2, 'sale'), '', 1], [chu, '', 2], [chu, '&staffId=t', 1], [leader(T2, 'sale'), '&staffId=t', 0], [chu, '&seg=cskh', 0], [chu, '', 2]]],
      ['bậc thang mua lại bên Sale theo nhóm', (a: Access, them = '') => goi<{ total: { t0: number }; other: number }>(a, `/api/reports/sale-ladder?by=group&${ky}${them}`, bacThangSale).then((r) => r.total.t0 + r.other),
        [[leader(T2, 'sale'), '', 1], [chu, '', 2], [chu, '&staffId=t', 1], [leader(T2, 'sale'), '&staffId=t', 0], [chu, '&seg=cskh', 0], [chu, '', 2]]],
    ] as [string, (a: Access, them?: string) => Promise<number>, [Access, string, number][]][])
      for (const [i, [a, them, dung]] of thu.entries()) assert.equal(await doc(a, them), dung, `${ten}: lượt ${i + 1}, ${a.role}${them}`);
  } finally { logout(); f.raw.close(); }
});

void test('Tổng quan khi lọc, Lý do hoàn và dự đoán theo giờ cũng không lẫn phạm vi người xem trước', async (t) => {
  // 12h trưa giờ VN một ngày cố định: phần dự đoán phụ thuộc giờ trong ngày.
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-19T05:00:00Z') });
  const nay = todayVn(), at = new Date().toISOString().slice(0, 19), luc = (ngay: string, gio: number) => new Date(Date.parse(`${vnDayStartUtc(ngay)}Z`) + gio * 3_600_000).toISOString().slice(0, 19);
  const chu: Access = { role: 'owner', views: [], posIds: null, team: 'all' };
  const leader: Access = { role: 'lead', views: ['overview', 'sale-overview', 'returns'], posIds: null, team: 'all', teamScope: { ids: [T2], dept: 'sale' } };
  const dung = async () => {
    const f = emptyDb();
    f.raw.exec(`INSERT INTO pos_shops(id,name,shop_id,enabled) VALUES ('${PID}','POS','1',1) ON CONFLICT(id) DO NOTHING;
      INSERT INTO pos_users(id,pos_id,user_id,name,is_active,fetched_at) VALUES ('${PID}:s','${PID}','s','Người S SALE',1,'${at}'),('${PID}:t','${PID}','t','Người T SALE',1,'${at}');
      INSERT INTO app_settings(key,value,updated_at) VALUES ('web_teams_v1','${JSON.stringify([{ id: T2, name: 'Team ảo Sale', dept: 'sale', memberIds: ['s'] }])}','${at}')`);
    const ghi = f.raw.prepare(`INSERT INTO raw_pos_orders(id,pos_id,shop_id,source_order_id,phone,seller_id,status_code,net_total,created_at,first_confirmed_at,first_closed_at,returned_at,fetched_at,tags_json) VALUES (?,'${PID}','1',?,?,?,?,?,?,?,?,?,'${at}','[]')`);
    let n = 0;
    const don = (nguoi: string, code: number, tien: number, tao: string, hoan: string | null = null) => { n++; ghi.run(`${PID}:d${n}`, `d${n}`, `09${10_000_000 + n}`, nguoi, code, tien, tao, tao, tao, hoan); };
    // Hôm nay: S một đơn 100k, T một đơn 900k; hoàn hôm nay: S một đơn, T hai đơn. 28 ngày trước: S chỉ bán buổi sáng, T chỉ bán buổi tối.
    don('s', 3, 100_000, luc(nay, 8)); don('t', 3, 900_000, luc(nay, 8));
    for (const nguoi of ['s', 't', 't']) don(nguoi, 5, 1, luc(addDays(nay, -40), 9), luc(nay, 9));
    for (let i = 1; i <= 28; i++) { don('s', 3, 100_000, luc(addDays(nay, -i), 8)); don('t', 3, 900_000, luc(addDays(nay, -i), 20)); }
    await loginAs(f.raw, 'owner', {});
    return f;
  };
  const goi = async <T>(a: Access, path: string, get: (r: Request) => Promise<Response>) => {
    const r = scopeApi(a, 'GET', new URL(`https://x${path}`));
    assert.equal(r.blocked, undefined, r.blocked);
    const res = await withSegLens(r.url, () => get(new Request(r.url)));
    assert.equal(res.status, 200, path);
    return await res.json() as T;
  };
  const ky = `start=${nay}&end=${nay}&posIds=${PID}&team=sale`, loc = encodeURIComponent(JSON.stringify([{ f: 'status', m: 'in', v: ['3'] }]));
  const cacSo = [
    ['Tổng quan khi lọc Bao gồm / Loại trừ', (a: Access, them = '') => goi<{ current: { total: { closedNet: number } } }>(a, `/api/reports/overview?${ky}&loc=${loc}${them}`, tongQuan).then((r) => r.current.total.closedNet), 100_000, 1_000_000],
    ['Lý do hoàn', (a: Access, them = '') => goi<{ total: number }>(a, `/api/reports/returns?${ky}${them}`, lyDoHoan).then((r) => r.total), 1, 3],
    // Leader: tới trưa S đã bán xong cả ngày. Chủ hệ thống: mới xong một phần mười.
    ['dự đoán cả ngày', (a: Access, them = '') => goi<{ cards: { sale: { forecast: number | null } } }>(a, `/api/reports/trend-cards?${ky}&depts=sale${them}`, xuHuong).then((r) => Math.round(r.cards.sale.forecast ?? 0)), 100_000, 10_000_000],
  ] as [string, (a: Access, them?: string) => Promise<number>, number, number][];
  try {
    for (const thuTu of [[leader, chu], [chu, leader]]) {
      const f = await dung();
      try {
        for (const [ten, doc, cuaLeader, cuaChu] of cacSo) {
          for (const a of thuTu) assert.equal(await doc(a), a === chu ? cuaChu : cuaLeader, `${ten}: ${thuTu.map((x) => x.role).join(' rồi ')}, lượt của ${a.role}`);
          assert.equal(await doc(chu, '&seg=cskh'), 0, `${ten}: đang chọn CSKH ở thanh trên`);
          assert.equal(await doc(chu), cuaChu, `${ten}: bỏ chọn CSKH`);
        }
      } finally { logout(); f.raw.close(); }
    }
  } finally { t.mock.timers.reset(); }
});

void test('số Marketing nhớ 60 giây: Leader đã gán team hỏi trước thì báo cáo gửi sếp vẫn là số cả công ty, và ngược lại', async () => {
  const f = emptyDb(), nay = todayVn(), at = new Date().toISOString().slice(0, 19), luc = `${vnDayStartUtc(nay).slice(0, 19)}`;
  try {
    f.raw.exec(`INSERT INTO pos_shops(id,name,shop_id,enabled) VALUES ('${PID}','POS','1',1) ON CONFLICT(id) DO NOTHING;
      INSERT INTO pos_users(id,pos_id,user_id,name,is_active,fetched_at) VALUES ('${PID}:s','${PID}','s','Người S SALE',1,'${at}'),('${PID}:t','${PID}','t','Người T SALE',1,'${at}'),('${PID}:m','${PID}','m','Người M MKT',1,'${at}');
      INSERT INTO app_settings(key,value,updated_at) VALUES ('web_teams_v1','${JSON.stringify([{ id: T2, name: 'Team ảo Sale', dept: 'sale', memberIds: ['s'] }])}','${at}');
      INSERT INTO raw_pos_orders(id,pos_id,shop_id,source_order_id,phone,seller_id,marketer_id,status_code,net_total,created_at,first_confirmed_at,first_closed_at,fetched_at,tags_json) VALUES ${['s', 't', 't'].map((u, i) => `('${PID}:d${i}','${PID}','1','d${i}','091000000${i}','${u}','m',3,100000,'${luc}','${luc}','${luc}','${at}','[]')`).join(',')}`);
    await loginAs(f.raw, 'owner', {});
    // Cùng lời gọi như báo cáo theo giờ (lib/zalo/boss-data.ts): lượt gửi chạy ở vai chủ hệ thống, không có bộ lọc nào.
    const tinh = () => marketingOverview({ role: 'owner' }, new URLSearchParams({ basis: 'created', stage: 'confirmed', team: 'all' }), [PID], nay, nay, null);
    const leader = () => withSegLens(new URL(`https://x/api/giao-viec/bot/so?wscope=${T2}`), tinh), soNew = async (x: ReturnType<typeof tinh>) => (await x)!.summary.newPhones;
    assert.deepEqual([await soNew(leader()), await soNew(tinh()), await soNew(leader()), await soNew(tinh())], [1, 3, 1, 3]);
    assert.equal(tinh(), tinh(), 'cùng phạm vi thì web và báo cáo vẫn dùng chung một lần tính');
  } finally { logout(); f.raw.close(); }
});
