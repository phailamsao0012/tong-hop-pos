// Báo cáo Lý do không chốt (plan 2026-12-30-ly-do-sale-khong-chot). Số ảo, ghi chú tự viết, không người thật.
import assert from 'node:assert/strict';
import test from 'node:test';
import { GET } from '../app/api/reports/ly-do-chot/route';
import { scopeApi, type Access } from '../lib/auth/access';
import { withSegLens } from '../lib/shared/seg-lens';
import { KHONG_MARKETER, NHOM, NHO_TOI_DA, lyDoOrders, lyDoReport, xepTheoLo } from '../lib/reports/ly-do-report';
import { xepLyDo } from '../lib/reports/ly-do-chot';
import { LECH_DANG_KE, lechTyTrong } from '../lib/reports/ly-do-lech';
import { NO_TEAM } from '../lib/reports/sale-nguon';
import { POS } from '../lib/shared/report-model';
import { emptyDb } from './support/d1-sqlite';
import { loginAs, logout } from './support/session';

const P1 = POS[0].id, P2 = POS[1].id, T = 'wt_00000000-0000-4000-8000-000000000002', TEAMS = [{ id: 'mA', name: 'Team MKT A', memberIds: ['ma1'] }];
type Don = { pos?: string; seller: string | null; mk?: string; code?: number; note?: string | null; at: string; chot?: string };
function nen(don: Don[]) {
  const f = emptyDb(), at = '2026-12-10T00:00:00';
  f.raw.exec(`INSERT INTO pos_shops(id,name,shop_id,enabled) VALUES ('${P1}','A','1',1),('${P2}','B','2',1) ON CONFLICT(id) DO NOTHING;
    INSERT INTO pos_users(id,pos_id,user_id,name,is_active,fetched_at) VALUES ${[['s', 'Người S SALE'], ['t', 'Người T SALE'], ['c', 'Người C CSKH'], ['ma1', 'Người M MKT']].flatMap(([u, n]) => [P1, P2].map((p) => `('${p}:${u}','${p}','${u}','${n}',1,'${at}')`)).join(',')};
    INSERT INTO app_settings(key,value,updated_at) VALUES ('web_teams_v1','${JSON.stringify([{ id: T, name: 'Team ảo Sale', dept: 'sale', memberIds: ['s'] }])}','${at}')`);
  const g = f.raw.prepare('INSERT INTO raw_pos_orders(id,pos_id,shop_id,source_order_id,phone,seller_id,marketer_id,status_code,note,net_total,created_at,first_closed_at,fetched_at,tags_json) VALUES (?,?,?,?,?,?,?,?,?,1,?,?,?,?)');
  don.forEach((d, i) => g.run(`${d.pos ?? P1}:d${i}`, d.pos ?? P1, '1', `d${i}`, `09${10_000_000 + i}`, d.seller, d.mk ?? null, d.code ?? 0, d.note ?? null, d.at, d.chot ?? null, at, '[]'));
  return f;
}
const N = '2026-12-10T03:00:00', TRUOC = '2026-12-09T03:00:00', KY = { posIds: [P1, P2], start: '2026-12-10', end: '2026-12-10', teams: TEAMS };
const MAU: Don[] = [
  { seller: 's', mk: 'ma1', note: 'khách chê đắt', at: N }, { seller: 's', mk: 'ma1', note: 'khach che dat', code: 6, at: N },
  { seller: 't', mk: 'la', note: 'knm lần 2', at: N }, { seller: 't', note: null, at: N, pos: P2 },
  { seller: 's', note: 'chê đắt, để hỏi vợ đã', at: N, pos: P2 },
  // Không tính: đã chốt rồi hủy, đã xoá, đã xác nhận, của CSKH, chưa giao ai, ngoài kỳ.
  { seller: 's', note: 'chê đắt', code: 6, chot: N, at: N }, { seller: 's', note: 'chê đắt', code: 7, at: N }, { seller: 's', note: 'chê đắt', code: 1, at: N },
  { seller: 'c', note: 'chê đắt', at: N }, { seller: null, note: 'chê đắt', at: N }, { seller: 's', note: 'chê đắt', at: '2026-12-10T17:00:00' },
  { seller: 's', note: 'trùng số', at: TRUOC }, { seller: 't', note: 'chê đắt', at: TRUOC },
];

void test('chỉ đếm đơn giao cho Sale chưa từng chốt trong kỳ, tổng các nhóm bằng số đơn ở mọi bảng', async () => {
  const f = nen(MAU);
  try {
    const r = await lyDoReport(f.db, KY), nhom = Object.fromEntries(r.nhom.map((g) => [g.id, [g.n, g.prev]]));
    assert.deepEqual([r.total, r.prevTotal], [5, 2]);
    // Mẫu số: thêm đơn đã chốt rồi hủy và đơn đã xác nhận; không tính đơn xoá, của CSKH, chưa giao, ngoài kỳ.
    assert.equal(r.chia, 7);
    assert.deepEqual([nhom.gia_cao, nhom.khong_lien_he, nhom.trung, nhom.chua_ro], [[3, 1], [1, 0], [0, 1], [1, 0]]);
    const cong = (a: number[]) => a.reduce((x, y) => x + y, 0);
    assert.equal(cong(r.nhom.map((g) => g.n)), r.total); assert.equal(cong(r.nhom.map((g) => g.prev)), r.prevTotal);
    for (const ds of [r.sale, r.mkt, r.pos]) {
      assert.equal(cong(ds.map((d) => d.total)), r.total);
      for (const d of ds) assert.equal(cong(d.n), d.total);
    }
    assert.deepEqual(r.sale.map((d) => [d.name, d.total]), [['Người S SALE', 3], ['Người T SALE', 2]]);
    assert.deepEqual(new Map(r.mkt.map((d) => [d.id, d.total])), new Map([['mA', 2], [KHONG_MARKETER, 2], [NO_TEAM, 1]]));
    assert.deepEqual(new Map(r.pos.map((d) => [d.id, d.total])), new Map([[P1, 3], [P2, 2]]));
    assert.deepEqual(r.cmp, { start: '2026-12-09', end: '2026-12-09' });
  } finally { f.raw.close(); }
});

void test('số bấm vào bằng số đơn mở ra, có lý do phụ và ghi chú gốc', async () => {
  const f = nen(MAU);
  try {
    const r = await lyDoReport(f.db, KY);
    for (const [i, id] of NHOM.entries()) {
      assert.equal((await lyDoOrders(f.db, { ...KY, loc: { nhom: id } })).tong, r.nhom[i].n);
      for (const d of r.sale) assert.equal((await lyDoOrders(f.db, { ...KY, loc: { nhom: id, sellerId: d.id } })).tong, d.n[i]);
      for (const d of r.mkt) assert.equal((await lyDoOrders(f.db, { ...KY, loc: { nhom: id, mktTeam: d.id } })).tong, d.n[i]);
      for (const d of r.pos) assert.equal((await lyDoOrders(f.db, { ...KY, posIds: [d.id], loc: { nhom: id } })).tong, d.n[i]);
    }
    const hai = (await lyDoOrders(f.db, { ...KY, posIds: [P2], loc: { nhom: 'gia_cao' } })).orders;
    assert.deepEqual(hai.map((d) => [d.id, d.seller, d.note, d.phu]), [['d4', 'Người S SALE', 'chê đắt, để hỏi vợ đã', ['hoi_nguoi_quyet']]]);
    const it = await lyDoOrders(f.db, { ...KY, max: 2 });
    assert.deepEqual([it.tong, it.orders.length], [5, 2]);
  } finally { f.raw.close(); }
});

void test('so kỳ trước theo tỷ trọng, không theo số đơn', () => {
  // Kỳ trước ít đơn: số đơn gấp mười nhưng tỷ trọng không đổi thì lệch 0.
  assert.equal(lechTyTrong({ n: 200, prev: 20 }, { total: 1000, prevTotal: 100 }), 0);
  assert.ok(Math.abs(lechTyTrong({ n: 300, prev: 20 }, { total: 1000, prevTotal: 100 })! - 10) < 1e-9);
  assert.ok(lechTyTrong({ n: 100, prev: 20 }, { total: 1000, prevTotal: 100 })! < -LECH_DANG_KE);
  assert.equal(lechTyTrong({ n: 5, prev: 0 }, { total: 10, prevTotal: 0 }), null);
});

void test('kỳ không có đơn thì mọi nhóm bằng 0', async () => {
  const f = nen([]);
  try {
    const r = await lyDoReport(f.db, KY);
    assert.deepEqual([r.chia, r.total, r.prevTotal, r.sale, r.nhom.length], [0, 0, 0, [], 13]);
    assert.ok(r.nhom.every((g) => !g.n && !g.prev));
  } finally { f.raw.close(); }
});

void test('quyền: Leader Sale chỉ thấy team mình, tài khoản một POS chỉ thấy POS đó, CSKH và nhân viên không mở được', async () => {
  const f = nen(MAU), duong = '/api/reports/ly-do-chot?start=2026-12-10&end=2026-12-10';
  try {
    await loginAs(f.raw, 'owner', {});
    const goi = async (a: Access, them = '') => {
      const r = scopeApi(a, 'GET', new URL(`https://x${duong}${them}`));
      if (r.blocked !== undefined) return 'chặn';
      const res = await withSegLens(r.url, () => GET(new Request(r.url)));
      if (res.status !== 200) return res.status;
      const d = await res.json() as { total?: number; tong?: number };
      return d.total ?? d.tong;
    };
    const co = (x: Partial<Access>): Access => ({ role: 'owner', views: [], posIds: null, team: 'all', ...x });
    const leader = co({ role: 'lead', views: ['ly-do-chot'], teamScope: { ids: [T], dept: 'sale' } });
    assert.equal(await goi(co({})), 5);
    assert.equal(await goi(co({}), '&list=1&nhom=gia_cao'), 3);
    assert.equal(await goi(leader), 3);
    assert.equal(await goi(leader, '&list=1&sellerId=t'), 0, 'Leader gõ mã người team khác cũng không ra đơn nào');
    assert.equal(await goi(co({ role: 'staff', views: ['ly-do-chot'], posIds: [P2] })), 2);
    assert.equal(await goi(co({ role: 'staff', views: ['calls'] })), 'chặn');
    assert.equal(await goi(co({}), '&team=cskh'), 403);
    assert.equal(await goi(co({}), '&list=1&nhom=bay'), 400);
    assert.equal(await goi(co({}), '&posIds=khong-co'), 400);
  } finally { logout(); f.raw.close(); }
});

// Bộ mẫu lớn, mỗi ghi chú một khác để không lấy lại từ chỗ nhớ.
const CAU = ['khách chê đắt', 'khach che dat', 'knm lần 2', 'chê đắt, để hỏi vợ đã', 'nuôi ít, lấy 1 gói', 'đã mua chỗ khác', 'hẹn chiều mai gọi lại', 'trùng số', 'tham khảo thôi', 'gà ho hen', 'xn knm\nkhông có tiền', '350k thì mua', ''];
const boLon = (n: number, dau: string) => Array.from({ length: n }, (_, i) => ({ id: i, note: i % 50 ? `${CAU[i % CAU.length]} ${dau}${i}` : null }));

void test('xếp theo lô ra đúng kết quả của từng ghi chú, đủ và đúng thứ tự, cả khi lấy từ chỗ nhớ', async () => {
  const ds = boLon(3000, 'm'), mong = ds.map((r) => { const k = xepLyDo(r.note); return [r.id, k.chinh, k.phu]; });
  for (let lan = 0; lan < 2; lan++) {
    const ra: unknown[] = [];
    await xepTheoLo(ds, (r, k) => ra.push([r.id, k.chinh, k.phu]));
    assert.deepEqual(ra, mong);
  }
  assert.ok(NHO_TOI_DA <= 200_000);
});

void test('đang xếp nhiều ghi chú vẫn nhường luồng cho việc khác', async () => {
  let xong = false, nhip = 0;
  const dem = (async () => { while (!xong) { await new Promise((ok) => setTimeout(ok, 0)); nhip++; } })();
  const tu = performance.now();
  await xepTheoLo(boLon(20_000, 'n'), () => {});
  const ms = performance.now() - tu;
  xong = true; await dem;
  // Mỗi lô 20 ms; để dư rộng cho máy chậm, chỉ bắt trường hợp chạy một mạch.
  assert.ok(nhip >= ms / 200, `${nhip} nhịp trong ${Math.round(ms)} ms`);
});

void test('cùng bộ lọc mở cùng lúc chỉ đọc đơn một lượt; khác phạm vi xem thì tính riêng', async () => {
  const f = nen(MAU);
  let cau = 0;
  const db = new Proxy(f.db, { get: (t, k) => k === 'prepare' ? (sql: string) => { if (sql.includes('marketer_id,note')) cau++; return t.prepare(sql); } : Reflect.get(t, k) });
  try {
    const [a, b] = await Promise.all([lyDoReport(db, KY), lyDoReport(db, KY)]);
    assert.equal(cau, 1); assert.deepEqual(a, b); assert.equal(a.total, 5);
    const url = new URL(`https://x/api/reports/ly-do-chot?start=2026-12-10&end=2026-12-10`);
    const leader = scopeApi({ role: 'lead', views: ['ly-do-chot'], posIds: null, team: 'all', teamScope: { ids: [T], dept: 'sale' } }, 'GET', url);
    assert.equal(leader.blocked, undefined);
    cau = 0;
    const [het, team] = await Promise.all([lyDoReport(db, KY), withSegLens((leader as { url: URL }).url, () => lyDoReport(db, KY))]);
    assert.deepEqual([cau, het.total, team.total], [2, 5, 3]);
    await lyDoReport(db, KY);
    assert.equal(cau, 3, 'tính xong thì lượt sau đọc lại số mới');
  } finally { f.raw.close(); }
});
