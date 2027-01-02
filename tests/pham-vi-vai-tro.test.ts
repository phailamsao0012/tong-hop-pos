// Quyền xem theo vai trò, Đợt 2 (28/12/2026): mỗi vai trò gọi từng đường số liệu bằng số ảo, không được lấy ra người ngoài phạm vi.
// Đường số liệu mới chưa khai phạm vi ở lib/auth/staff-paths.ts thì đóng với tài khoản xem theo phạm vi, và phép kiểm đầu tiên báo đỏ để người viết phải chọn.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { demoWorld } from './support/d1-sqlite';
import { markRevenueReady } from './support/revenue-ready';
import { resetSegmentReadyMemo } from '../lib/reports/stats';
import { loginAs, logout } from './support/session';
import { POS_SCOPE_ROUTES } from './support/pos-scope-routes';
import { getSessionUser } from '../lib/auth/auth';
import { ALL_VIEWS, canView, pagesFor, scopeApi, trangMoThem, type Access } from '../lib/auth/access';
import { locTheoTeam } from '../lib/auth/loc-team';
import { CA_CONG_TY, LEADER_GET, MKT_GET, NHAN_VIEN_GET, STAFF_OPEN, TICK_THEM, TRANG_SO_CHUNG } from '../lib/auth/staff-paths';
import { POS } from '../lib/shared/report-model';
import { buildCustomerStatsMonth } from '../lib/reports/customer-stats';
import { buildKhach360Dem } from '../lib/reports/khach-360-dem';
import { countedFilter } from '../lib/teams/team';
import { withSegLens } from '../lib/shared/seg-lens';

const files = readdirSync('app/api', { recursive: true, encoding: 'utf8' }).map((f) => f.replaceAll('\\', '/')).filter((f) => f.endsWith('/route.ts'));
const gets = files.filter((f) => /export (?:async function|const) GET\b/.test(readFileSync(`app/api/${f}`, 'utf8'))).map((f) => `/api/${f.slice(0, -'/route.ts'.length)}`);
const SO_LIEU = /^\/api\/(reports|marketing|raw|data|search|targets|kpi2|voucher|teams|marketing-teams|employees|staff-|top$|app\/(khach|don|cuoc|cskh|van))/;
/** Số cả công ty hoặc trang chỉ chủ hệ thống, giám đốc: đóng với nhân viên; Leader, Mentor chỉ mở khi trang chứa nó được tick thêm. */
const DONG = new Set([...CA_CONG_TY, '/api/app/van-don-s3', '/api/data', '/api/marketing-teams', '/api/marketing/analytics', '/api/marketing/cross', '/api/marketing/roas', '/api/marketing/sheet', '/api/marketing/sheet-check',
  '/api/marketing/trend', '/api/reports/delivered-products', '/api/reports/exec', '/api/reports/growth', '/api/reports/live', '/api/reports/marketing/cskh', '/api/reports/pipeline', '/api/reports/products', '/api/reports/sections',
  '/api/reports/shipping-lines', '/api/reports/staff-profile', '/api/reports/trends', '/api/reports/uncounted', '/api/reports/van-don', '/api/reports/van-don/chi-tiet', '/api/reports/van-don/cho']);
const MO = new Set([...LEADER_GET, ...MKT_GET, ...Object.values(NHAN_VIEN_GET).flat(), ...STAFF_OPEN.GET]);

/** Số chỉ có tổng cả công ty: Leader, Mentor không mở được dù tick mọi trang (31/12/2026). */
const CHI_CONG_TY = ['/api/reports/kpi-day', '/api/reports/pancake-ref', '/api/reports/trends', '/api/reports/data-moi', '/api/marketing/trend'];
/** Đường của nút "Xuất theo ngày" (29/12/2026): phạm vi phải y như trang. */
const XUAT_FILE = { xuatNgayBanHang: '/api/reports/overview?start={S}&end={E}&posIds={P}&theoNgay=1', xuatNgayMkt: '/api/reports/marketing?start={S}&end={E}&posIds={P}&stage=confirmed&moc=confirmed&theoNgay=1' };
const T1 = 'wt_00000000-0000-4000-8000-000000000001';
const pham = (role: Access['role'], dept: 'sale' | 'cskh' | 'mkt', ids: string[], nguoiXem: string[]) => ({ role, views: ALL_VIEWS, posIds: null, team: 'all', teamScope: { ids, dept }, nguoiXem, userId: 'u' }) as Access & { userId: string };
const chan = (a: Access, path: string) => scopeApi(a, 'GET', new URL(`https://x${path}`)).blocked;

void test('mọi đường số liệu đều đã khai: mở theo phạm vi hoặc đóng', () => {
  assert.deepEqual(gets.filter((p) => SO_LIEU.test(p) && !MO.has(p) && !DONG.has(p) && !p.endsWith('/sheet-webhook')), [], 'khai ở lib/auth/staff-paths.ts, hoặc thêm vào DONG nếu là số cả công ty');
  assert.deepEqual([...DONG].filter((p) => MO.has(p) || !gets.includes(p)), []);
});

void test('đường số chung: nhân viên không mở được dù tick mọi trang; Leader, Mentor không tick trang ngoài bộ phận thì đóng', () => {
  for (const dept of ['sale', 'cskh', 'mkt'] as const) {
    for (const p of DONG) assert.ok(chan(pham('staff', dept, [T1], ['a']), p), `staff ${dept} ${p}`);
    for (const role of ['lead', 'mentor'] as const) {
      const du = pham(role, dept, [T1], ['a']);
      for (const views of [[], ALL_VIEWS.filter((v) => !trangMoThem(du, v))]) for (const p of DONG) assert.ok(chan({ ...du, views }, p), `${role} ${dept} ${views.length} ${p}`);
    }
  }
});

void test('Leader, Mentor giữ trang đang tick; bỏ tick thì trang và số chung của trang đó đóng lại', () => {
  for (const role of ['lead', 'mentor'] as const) {
    const a = (views: string[]) => ({ ...pham(role, 'cskh', [T1], ['a']), views }) as Access & { userId: string };
    const co = (v: string[], trang: string[], duong: string[]) => {
      for (const t of trang) { assert.ok(canView(a(v), t), `${role} ${t}`); assert.ok(trangMoThem(a(v), t), t); assert.equal(canView(a([]), t), false, t); }
      for (const p of duong) { assert.equal(chan(a(v), p), undefined, `${role} ${v.join()} ${p}`); assert.ok(chan(a([]), p), p); assert.ok(chan({ ...a(v), role: 'staff' }, p), `staff ${p}`); }
    };
    co(['overview'], ['overview', 'sale-overview', 'products'], ['/api/reports/sections', '/api/reports/chuyen-hom-nay', '/api/reports/products', '/api/reports/delivered-products']);
    co(['van-don'], ['van-don'], ['/api/reports/van-don', '/api/reports/van-don/cho', '/api/reports/van-don/chi-tiet', '/api/reports/van-don-carriers', '/api/reports/chuyen-hom-nay', '/api/app/van-don-s3', '/api/app/van-don-s3?carrier=VTP']);
    co(['pipeline'], ['pipeline', 'van-don'], ['/api/reports/pipeline', '/api/reports/shipping-lines']);
    co(['marketing'], ['marketing'], ['/api/reports/marketing', '/api/reports/marketing/products', '/api/reports/marketing/cskh']);
    co(['center'], ['center'], ['/api/reports/exec']);
    // 31/12/2026: đường chỉ gồm số từng người, từng đơn của cả công ty đóng hẳn dù tick mọi trang; số tổng thì không cho tách riêng một người, một team.
    for (const p of ['/api/reports/uncounted', '/api/reports/advisor', '/api/data', '/api/ai/summary', ...CHI_CONG_TY, '/api/marketing/roas', '/api/marketing/analytics', '/api/marketing/sheet', '/api/marketing/sheet-check', '/api/marketing/cross', '/api/marketing/costs', '/api/marketing/orders', '/api/marketing/marketer-detail', '/api/reports/marketing/don']) assert.ok(chan(a(ALL_VIEWS), p), `${role} ${p}`);
    for (const t of ['uncounted', 'custom', 'mkt-roas']) assert.equal(canView(a(ALL_VIEWS), t), false, t);
    for (const q of ['marketing?marketerId=m', 'marketing?marketingTeamId=x', 'marketing/cskh?row=m:x', 'sections?mktTeam=x', `sections?hrTeam=${T1.slice(0, -1)}9`, `products?loc=${encodeURIComponent('[{"f":"marketer","m":"out","v":["m"]}]')}`, 'trend-cards?detail=mkt'])
      assert.ok(chan(a(ALL_VIEWS), `/api/reports/${q}`), `${role} ${q}`);
    assert.equal(chan(a(ALL_VIEWS), `/api/reports/sections?mktTeam=__all&hrTeam=${T1}`), undefined);
    // Chỉ tick trang của bộ phận mình thì khối số chung trên trang đó vẫn đóng.
    for (const p of ['/api/reports/advisor', '/api/reports/pancake-ref', '/api/reports/kpi-day']) assert.ok(chan(a(['cskh-overview', 'calls']), p), p);
    // Đường chia được theo team vẫn mang phạm vi và vẫn chặn mã người ngoài team, kể cả gọi từ trang tick thêm.
    const r = scopeApi(a(['overview']), 'GET', new URL('https://x/api/reports/overview?wscope=ng_b'));
    assert.deepEqual([r.blocked, r.url.searchParams.get('wscope'), r.url.searchParams.get('team')], [undefined, T1, 'cskh']);
    assert.ok(chan(a(['overview']), '/api/reports/staff-detail?staffIds=b'));
    // Trang chỉ chủ hệ thống, giám đốc không mở bằng tick; tài khoản chưa gán team vẫn không thấy gì.
    for (const t of ['config', 'luong', 'ho-so', 'recruit', 'people', 'sale-kpi']) assert.equal(canView(a([...ALL_VIEWS, t]), t), false, t);
    assert.deepEqual(pagesFor({ ...a(ALL_VIEWS), teamScope: { ids: [], dept: 'cskh' } }), []);
  }
  // Leader MKT tick đúng trang MKT: chỉ số của team; Chi phí & ROAS cả công ty phải tick riêng.
  const mk = (views: string[]) => ({ ...pham('lead', 'mkt', ['ng_a'], ['a']), views });
  assert.deepEqual([canView(mk(['marketing']), 'mkt-roas'), !!chan(mk(['marketing']), '/api/marketing/analytics')], [false, true]);
  assert.deepEqual([canView(mk(['mkt-roas']), 'mkt-roas'), chan(mk(['mkt-roas']), '/api/marketing/analytics')], [true, undefined]);
  // Tick mọi trang, Leader MKT vẫn không mở được trang và đường toàn số từng người Sale, CSKH.
  for (const t of ['calls', 'care', 'customers', 'raw-orders', 'shift', 'sale-overview', 'cskh-overview', 'uncounted']) assert.equal(canView(mk(ALL_VIEWS), t), false, t);
  for (const p of ['/api/reports/calls', '/api/reports/customers', '/api/raw/orders', ...CHI_CONG_TY, '/api/reports/shift', '/api/reports/staff-detail', '/api/search', '/api/reports/sale-analytics', '/api/reports/trend-cards?detail=sale', '/api/reports/overview?sellerId=b']) assert.ok(chan(mk(ALL_VIEWS), p), p);
  for (const [p, trang] of Object.entries(TRANG_SO_CHUNG)) { assert.ok(gets.includes(p), p); for (const v of trang) assert.ok(ALL_VIEWS.includes(v), v); }
});

void test('chưa có phạm vi thì mọi đường số liệu đều từ chối', () => {
  for (const dept of ['sale', 'cskh', 'mkt'] as const) for (const role of ['staff', 'lead', 'mentor'] as const)
    for (const p of gets.filter((x) => SO_LIEU.test(x) && !(role === 'staff' && x.startsWith('/api/voucher')))) assert.ok(chan(pham(role, dept, [], []), p), `${role} ${dept} ${p}`);
});

void test('mã người, mã team ngoài phạm vi gửi lên thì từ chối', () => {
  const nv = pham('staff', 'cskh', ['ng_a'], ['a']), ld = pham('lead', 'sale', [T1], ['a', 'b']), mk = pham('lead', 'mkt', ['ng_m'], ['m']);
  assert.equal(chan(nv, '/api/reports/overview?sellerId=a'), undefined);
  assert.ok(chan(nv, '/api/reports/overview?sellerId=b'));
  assert.ok(chan(nv, '/api/reports/staff-detail?staffIds=a,b'));
  assert.ok(chan(nv, '/api/reports/care?assigned=__none'));
  assert.equal(chan(ld, '/api/reports/overview?sellerId=b'), undefined);
  assert.ok(chan(ld, '/api/reports/overview?sellerId=c'));
  assert.ok(chan(ld, '/api/reports/overview?hrTeam=wt_00000000-0000-4000-8000-000000000009'));
  assert.equal(chan(mk, '/api/reports/marketing?marketerId=m'), undefined);
  assert.ok(chan(mk, '/api/reports/marketing?marketerId=n'));
  assert.ok(chan(mk, '/api/reports/marketing/don?cell=ve&row=m:n'));
  // Phạm vi tự gửi lên từ trình duyệt bị thay bằng phạm vi của phiên.
  const r = scopeApi(nv, 'GET', new URL('https://x/api/reports/overview?wscope=ng_b&mscope=ng_b&team=all')).url.searchParams;
  assert.deepEqual([r.get('wscope'), r.get('mscope'), r.get('team')], ['ng_a', null, 'cskh']);
});

/** Đường không có trong POS_SCOPE_ROUTES mà Leader, Mentor có thể gọi được. */
const THEM = { shiftCaNgay: '/api/reports/shift?posIds={P}&team=all&date={T}&shift=day', mktTeams: '/api/marketing-teams', appVanDon: '/api/app/van-don-s3?start={S}&end={E}&posIds={P}', appCskh: '/api/app/cskh-s2?start={S}&end={E}&posIds={P}', nhanVien: '/api/employees', team: '/api/teams',
  mucTieu: '/api/targets?month={M}', kpi: '/api/kpi2?month={M}', trangThai: '/api/staff-status', thamNien: '/api/staff-tenure', caiDat: '/api/staff-settings', sheet: '/api/marketing/sheet', tomTat: '/api/ai/summary',
  vdThe: '/api/reports/van-don?start={S}&end={E}&posIds={P}&card=sent', vdDs: '/api/reports/van-don/cho?start={S}&end={E}&posIds={P}&ds=xong', vdNgoai: '/api/reports/van-don?start={S}&end={E}&posIds={P}&card=closed&hrTeam={T2}',
  nguoiNgoai: '/api/reports/overview?start={S}&end={E}&posIds={P}&sellerId={NGOAI}', donNgoai: '/api/raw/orders?start={S}&end={E}&posIds={P}&sellerId={NGOAI}', khachNgoai: '/api/reports/customers?posIds={P}&q=&page=1&size=50&sort=spend&assigned={NGOAI}',
  xuHuongMkt: '/api/reports/trend-cards?start={S}&end={E}&posIds={P}&detail=mkt', xuHuongVd: '/api/reports/trend-cards?start={S}&end={E}&posIds={P}&detail=vandon',
  don: '/api/raw/orders/detail?id={DON}', donLa: '/api/raw/orders/detail?id={DONLA}', appDon: '/api/app/don-chi-tiet?id={DON}', appDonLa: '/api/app/don-chi-tiet?id={DONLA}', appDonThe: '/api/app/don-the?id={DON}', appDonTheLa: '/api/app/don-the?id={DONLA}',
  khach: '/api/reports/customers/detail?posId={DONPOS}&phone={PHONE}', khachLa: '/api/reports/customers/detail?posId={LAPOS}&phone={LASDT}', khachDongLa: '/api/reports/customer-detail?posIds={P}&phone={LASDT}', appKhach: '/api/app/khach-chi-tiet?posId={DONPOS}&phone={PHONE}', appKhachLa: '/api/app/khach-chi-tiet?posId={LAPOS}&phone={LASDT}',
  appTim: '/api/app/khach-tim?q={PHONE}', appTimLa: '/api/app/khach-tim?q={LASDT}', tim: '/api/search?q={PHONE}', timLa: '/api/search?q={LASDT}', timNguoi: '/api/search?q={TENLA}', ghiChu: '/api/reports/care/notes?posId={DONPOS}&customerId={KH}', ghiChuLa: '/api/reports/care/notes?posId={LAPOS}&customerId={KHLA}',
  goiNv: '/api/app/cuoc-goi-nv?start={S}&end={E}&authorId={CARE}', goiNvLa: '/api/app/cuoc-goi-nv?start={S}&end={E}&authorId={NGOAI}', khach360: '/api/reports/customer360?posIds={P}', voucher: '/api/voucher', voucherBo: '/api/voucher/bo', voucherDt: '/api/voucher/dien-tu', caNhan: '/api/app/ca-nhan?thang={M}' };
/** Tên người bộ phận khác được hiện: chỉ trên đơn của chính team (marketer, người xác nhận, người bán khi xem theo MKT), ghi đúng từng ô. */
const DUOC_HIEN: [RegExp, RegExp][] = [
  [/loc-options$/, /^\.marketer\[\]\.(value|label)$/], [/reports\/origin$/, /^\.staff\[\]\.marketers\[\]\.marketer(Id|Name)$/], [/reports\/overview$/, /^\.origins\[\]\.marketer(Id|Name)$/],
  [/raw\/orders$/, /^\.marketers\[\]\.marketer(Id|Name)$/], [/(raw\/orders|staff-detail|customers\/detail|khach-chi-tiet|khach-tim)$/, /^\.orders\[\]\.(marketerId|marketerName|closerName|sellerName)$/],
  [/(raw\/orders\/detail|don-chi-tiet|don-the)$/, /^\.(closerName|creatorName|marketerName|sellerName|history\[\]\.by)$/],
  [/(reports\/marketing|marketing\/don|marketing\/orders)$/, /^\.(recentOrders|orders|phones)\[\]\.(seller|care)$/], [/khach-tim$/, /^\.customers\[\]\.assignedName$/],
];
/** Đường mở cho Leader, Mentor nhưng không gọi trong bài soi JSON, kèm lý do. */
const KHONG_GOI: Record<string, string> = { '/api/voucher/kiem': 'tra đúng một mã voucher', '/api/voucher/dien-tu/anh': 'ảnh PNG của một voucher, quyền soi ở voucher-dien-tu.test', '/api/app/khach-goi': 'cần mã tham chiếu khách, cùng luật với khach-chi-tiet', '/api/app/khach-the': 'cần mã tham chiếu khách, cùng luật với khach-chi-tiet' };

void test('số ảo: Leader, Mentor tick mọi trang, soi thẳng JSON từng đường, không có người, team, đơn, khách ngoài team', { timeout: 300000 }, async (t) => {
  const { raw } = await demoWorld(['2026-12-06', '2026-12-07', '2026-12-08'], Date.parse('2026-12-08T09:00:00.000Z'));
  try {
    const { env } = await import('cloudflare:workers') as unknown as { env: { DB: D1Database } };
    Object.assign(env as object, { AUTH_SECRET: 'khoa-thu-pham-vi-chi-dung-cho-bai-kiem' });
    const nguoi = (hau: string, cot: string) => raw.prepare(`SELECT u.user_id AS id, COUNT(*) AS n FROM pos_users u JOIN raw_pos_orders o ON o.${cot}=u.user_id AND o.pos_id=u.pos_id WHERE u.name LIKE '% ${hau}' GROUP BY 1 ORDER BY n DESC, 1`).all().map((r) => String(r.id));
    const C = nguoi('CSKH', 'seller_id'), S = nguoi('SALE', 'seller_id'), M = nguoi('MKT', 'marketer_id');
    // Dữ liệu thật không sạch: tài khoản thứ hai trùng tên người trong team, người không tên, mã không có trong danh bạ, khách của team do người ngoài giữ, JSON hỏng.
    for (const p of POS) await buildCustomerStatsMonth(env.DB, p.id, '2026-12');
    const LA = 'ma-la-khong-danh-ba', TRUNG = 'tai-khoan-hai', TRONG = 'nguoi-khong-ten';
    for (const p of POS) {
      raw.prepare('INSERT INTO pos_users (id,pos_id,user_id,name,email,fetched_at) VALUES (?,?,?,?,?,?),(?,?,?,?,?,?)').run(`${p.id}:${TRUNG}`, p.id, TRUNG, String(raw.prepare('SELECT name FROM pos_users WHERE user_id=?').get(C[1])?.name), '', '2026-12-08', `${p.id}:${TRONG}`, p.id, TRONG, '', '', '2026-12-08');
      const ds = raw.prepare("SELECT id, phone FROM raw_pos_orders WHERE pos_id=? AND seller_id IN (SELECT value FROM json_each(?)) ORDER BY id").all(p.id, JSON.stringify([...C.slice(0, 3), ...S.slice(0, 3)])).map((x) => ({ id: String(x.id), phone: String(x.phone) }));
      ds.forEach((o, i) => {
        raw.prepare('UPDATE raw_pos_orders SET first_confirmed_by=? WHERE id=?').run([LA, TRUNG, TRONG, C[4], S[4], C[0]][i % 6], o.id);
        if (i % 5 === 0) raw.prepare('UPDATE pos_customers SET assigned_user_id=? WHERE pos_id=? AND phone=?').run([C[4], S[4], LA][i % 3], p.id, o.phone);
        if (i % 5 < 2) raw.prepare('UPDATE customer_stats SET seller_id=? WHERE id=?').run([C[4], S[4], LA][i % 3], `${p.id}:${o.phone}`);
        if (i % 7 === 0) raw.prepare('UPDATE raw_pos_order_json SET raw_json=? WHERE id=?').run('{hỏng', o.id);
      });
    }
    raw.exec("UPDATE customer_stats SET success_orders=2, first_success_at=strftime('%Y-%m-%dT03:00:00','now','-39 days'), last_success_at=strftime('%Y-%m-%dT03:00:00','now','-20 days'), last_order_at=strftime('%Y-%m-%dT03:00:00','now','-20 days')");
    await buildKhach360Dem(env.DB, POS.map((p) => p.id));
    const giuTk = raw.prepare('SELECT seller_id AS id, phone FROM customer_stats').all().map((r) => ({ id: String(r.id), phone: String(r.phone) }));
    const moi = raw.prepare('SELECT user_id AS id, MAX(name) AS ten FROM pos_users GROUP BY 1').all().map((r) => ({ id: String(r.id), ten: String(r.ten) }));
    const don = raw.prepare('SELECT id, pos_id AS pos, source_order_id AS ma, seller_id AS ban, marketer_id AS mkt, phone FROM raw_pos_orders').all().map((r) => ({ ...r })) as Record<'id' | 'pos' | 'ma' | 'ban' | 'mkt' | 'phone', string | null>[];
    const cham = raw.prepare('SELECT assigned_user_id AS id, phone, pos_id AS pos, customer_id AS kh FROM pos_customers').all().map((r) => ({ id: String(r.id), phone: String(r.phone), pos: String(r.pos), kh: String(r.kh) }));
    const luu = (key: string, v: unknown) => raw.prepare('INSERT INTO app_settings(key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key, JSON.stringify(v), '2026-12-08');
    const T2 = 'wt_00000000-0000-4000-8000-000000000002', dem: Record<string, number> = {}, daGoi = new Set<string>();
    let toiHan = 0;
    for (const [role, dept, thay] of [['lead', 'cskh', C.slice(0, 2)], ['mentor', 'cskh', C.slice(1, 3)], ['lead', 'sale', S.slice(0, 2)], ['mentor', 'sale', S.slice(1, 3)], ['lead', 'mkt', M.slice(0, 2)], ['mentor', 'mkt', M.slice(1, 3)], ['lead', 'hai', [...C.slice(0, 2), ...S.slice(0, 2)]], ['mentor', 'hai', [...C.slice(1, 3), ...S.slice(1, 3)]], ['lead', 'chua', []], ['mentor', 'chua', []]] as const) {
      const id = await loginAs(raw, role, { views: ALL_VIEWS, team: dept === 'sale' || dept === 'cskh' ? dept : 'all' });
      // Mỗi vai một mã team riêng: vài số nhớ sẵn trong phút khoá theo mã team.
      const T0 = `${T1.slice(0, -2)}${role === 'lead' ? '1' : '2'}${dept === 'sale' ? '1' : '3'}`, cam = role === 'lead' ? { leaderUserId: id, mentorUserId: null } : { leaderUserId: null, mentorUserId: id };
      luu('web_teams_v1', [{ id: T2, name: 'Doi Ngoai Pham Vi', dept: dept === 'sale' ? 'sale' : 'cskh', office: null, memberIds: (dept === 'sale' ? S : C).slice(3, 5), leaderUserId: null, mentorUserId: null }, ...(dept === 'sale' || dept === 'cskh' ? [{ id: T0, name: 'Team ảo', dept, office: null, memberIds: thay, ...cam }] : dept === 'hai' ? [{ id: `${T0.slice(0, -1)}7`, name: 'Team ảo C', dept: 'cskh', office: null, memberIds: thay.slice(0, 2), ...cam }, { id: `${T0.slice(0, -1)}8`, name: 'Team ảo S', dept: 'sale', office: null, memberIds: thay.slice(2), ...cam }] : [])]);
      luu('marketing_teams_v1', [{ id: 'mkt_ngoai', name: 'Mkt Ngoai Pham Vi', memberIds: M.slice(3, 5) }, ...(dept === 'mkt' ? [{ id: 'mkt_ao', name: 'MKT ảo', memberIds: thay, ...cam }] : [])]);
      const user = (await getSessionUser())!, cua = new Set<string>(user.nguoiXem ?? thay), k = `${role} ${dept}`;
      // Khách của team: có đơn của team, hoặc team đang cầm. Đơn và số điện thoại của mọi khách khác không được có trong JSON.
      const soMinh = new Set([...don.filter((o) => cua.has((dept === 'mkt' ? o.mkt : o.ban) ?? '')).map((o) => o.phone), ...[...cham, ...giuTk].filter((x) => dept !== 'mkt' && cua.has(x.id)).map((x) => x.phone)]);
      const cuaMinh = (o: typeof don[number]) => soMinh.has(o.phone) || cua.has((dept === 'mkt' ? o.mkt : o.ban) ?? '');
      const maMinh = new Set(don.filter(cuaMinh).map((o) => o.ma));
      const kin = new Set(don.filter((o) => !cuaMinh(o)).flatMap((o) => [o.id, o.phone, maMinh.has(o.ma) || String(o.ma ?? '').length < 6 ? null : o.ma]).filter((x): x is string => !!x).map(String));
      const ngoai = moi.filter((x) => !cua.has(x.id)), maNgoai = new Set([LA, ...ngoai.map((x) => x.id)]), tenNgoai = new Set(ngoai.map((x) => x.ten).filter((x) => x && !moi.some((y) => cua.has(y.id) && y.ten === x)));
      const minh = don.find((o) => cua.has((dept === 'mkt' ? o.mkt : o.ban) ?? '')), la = don.find((o) => !cuaMinh(o) && o.phone && o.ban)!, khCua = (o?: typeof don[number]) => cham.find((x) => x.phone === o?.phone && x.pos === o?.pos)?.kh ?? 'x';
      const cho = thay[0] ?? C[0], bien: Record<string, string> = { S: '2026-12-06', E: '2026-12-08', T: '2026-12-08', M: '2026-12', P: POS.map((p) => p.id).join(','), T2, SELLER: cho, CARE: cho, MKT: cho, NGOAI: dept === 'mkt' ? M[3] : dept === 'sale' ? S[3] : C[3], PHONE: String(minh?.phone ?? ''), DON: minh?.id ?? '', DONPOS: minh?.pos ?? '', DONLA: la.id ?? '', LAPOS: la.pos ?? '', LASDT: la.phone ?? '', KH: khCua(minh), KHLA: khCua(la), TENLA: ngoai.find((x) => x.ten && x.id === (dept === 'sale' ? S[4] : C[4]))?.ten ?? '' };
      for (const [ten, mau] of Object.entries({ ...POS_SCOPE_ROUTES, ...XUAT_FILE, ...THEM })) {
        const r = scopeApi(user, 'GET', new URL(`https://x${mau.replace(/\{(\w+)\}/g, (_, b: string) => encodeURIComponent(bien[b]))}`));
        // Chưa gán team: Leader bị từ chối mọi đường số liệu; Mentor chỉ còn trang Team của tôi theo web nhân sự, chưa có team thì không ra người nào.
        if (dept === 'chua' && role === 'lead' && SO_LIEU.test(r.url.pathname)) assert.ok(r.blocked, `${k} ${ten}`);
        if (r.blocked) continue;
        const { GET } = await import(`../app${r.url.pathname}/route.ts`) as { GET: (q: Request) => Promise<Response> };
        const res = await locTheoTeam(env.DB, user, 'GET', r.url, await withSegLens(r.url, () => GET(new Request(r.url))));
        assert.ok(res.status < 500, `${k} ${ten} ${res.status}`);
        daGoi.add(r.url.pathname);
        if (res.status !== 200) continue;
        if (ten === 'khach360') { const x = await res.clone().json() as { due?: unknown[] }; if (x.due) toiHan += x.due.length; }
        const thay2: string[] = [];
        const soi = (v: unknown, duong: string): void => {
          if (typeof v === 'string') {
            if (kin.has(v)) thay2.push(`${duong}: đơn hoặc khách ngoài team`);
            else if (/Ngoai Pham Vi/.test(v) || v === T2 || v === 'mkt_ngoai') thay2.push(`${duong}: team khác`);
            else if ((maNgoai.has(v) || tenNgoai.has(v)) && !DUOC_HIEN.some(([p, o]) => p.test(r.url.pathname) && o.test(duong) && (dept === 'mkt' || !/seller|care|assigned/.test(duong)))) thay2.push(`${duong}: người ngoài team`);
          } else if (Array.isArray(v)) v.forEach((x) => soi(x, `${duong}[]`));
          else if (v && typeof v === 'object') for (const [b, x] of Object.entries(v)) { if (maNgoai.has(b) || b === T2) thay2.push(`${duong}{}: mã ngoài team`); soi(x, `${duong}.${b}`); }
        };
        soi(await res.json(), '');
        assert.deepEqual([...new Set(thay2)], [], `${k} ${ten}`);
        dem[k] = (dem[k] ?? 0) + 1;
      }
      logout();
    }
    assert.ok(toiHan > 10, 'danh sách khách tới hạn phải có dòng mới soi được');
    assert.deepEqual([...new Set([...LEADER_GET, ...MKT_GET, ...Object.values(TICK_THEM).flat()])].filter((p) => !daGoi.has(p) && !KHONG_GOI[p]), [], 'đường mở cho Leader, Mentor mà chưa được soi');
    t.diagnostic(JSON.stringify(dem));
    assert.ok(['cskh', 'sale', 'mkt', 'hai'].every((b) => ['lead', 'mentor'].every((v) => dem[`${v} ${b}`] > 25)), JSON.stringify(dem));
  } finally { raw.close(); }
});

void test('trang Vận đơn của Leader chỉ cộng đơn của team; đường tick thêm mới chưa khai thì đóng', async () => {
  const { raw } = await demoWorld(['2026-12-06', '2026-12-07', '2026-12-08'], Date.parse('2026-12-08T09:00:00.000Z'));
  try {
    const ai = raw.prepare("SELECT seller_id AS id FROM raw_pos_orders o JOIN pos_users u ON u.user_id=o.seller_id AND u.pos_id=o.pos_id WHERE u.name LIKE '% SALE' GROUP BY 1 ORDER BY COUNT(*) DESC LIMIT 2").all().map((r) => String(r.id));
    const id = await loginAs(raw, 'lead', { views: ['van-don'], team: 'sale' });
    raw.prepare('INSERT INTO app_settings(key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run('web_teams_v1', JSON.stringify([{ id: T1, name: 'Team ảo', dept: 'sale', office: null, memberIds: ai, leaderUserId: id, mentorUserId: null }]), '2026-12-08');
    const user = (await getSessionUser())!;
    const goi = async (u: string) => { const r = scopeApi(user, 'GET', new URL(`https://x${u}`)); assert.equal(r.blocked, undefined); const { GET } = await import(`../app${r.url.pathname}/route.ts`) as { GET: (q: Request) => Promise<Response> }; return (await GET(new Request(r.url))).json() as Promise<{ total: { closed: number } }>; };
    const n = raw.prepare("SELECT COUNT(*) AS n FROM raw_pos_orders WHERE seller_id IN (?,?) AND first_closed_at>='2026-12-05T17:00:00' AND first_closed_at<'2026-12-08T17:00:00' AND status_code NOT IN (0,7)").get(...ai)?.n;
    const het = raw.prepare("SELECT COUNT(*) AS n FROM raw_pos_orders WHERE first_closed_at>='2026-12-05T17:00:00' AND first_closed_at<'2026-12-08T17:00:00' AND status_code NOT IN (0,7)").get()?.n;
    assert.ok(Number(n) > 0 && Number(n) < Number(het));
    assert.equal((await goi('/api/reports/van-don?start=2026-12-06&end=2026-12-08')).total.closed, n);
  } finally { raw.close(); }
  for (const ds of Object.values(TICK_THEM)) for (const p of ds) assert.ok(existsSync(`app${p}/route.ts`), p);
});

void test('số ảo: nhân viên và Leader gọi từng đường báo cáo, không thấy người ngoài phạm vi', { timeout: 300000 }, async (t) => {
  const { raw } = await demoWorld(['2026-12-06', '2026-12-07', '2026-12-08'], Date.parse('2026-12-08T09:00:00.000Z'));
  try {
    const nguoi = (hau: string, cot: string) => raw.prepare(`SELECT u.user_id AS id, COUNT(*) AS n FROM pos_users u JOIN raw_pos_orders o ON o.${cot}=u.user_id AND o.pos_id=u.pos_id WHERE u.name LIKE '% ${hau}' GROUP BY 1 ORDER BY n DESC, 1`).all().map((r) => String(r.id));
    const C = nguoi('CSKH', 'seller_id'), S = nguoi('SALE', 'seller_id'), M = nguoi('MKT', 'marketer_id');
    assert.ok(C.length > 3 && S.length > 3 && M.length > 3);
    const noiBo = [...C, ...S];
    const team = (id: string, dept: string, memberIds: string[], leaderUserId: string) => ({ id, name: 'Team ảo', dept, office: null, memberIds, leaderUserId, mentorUserId: null });
    const luu = (key: string, v: unknown) => raw.prepare('INSERT INTO app_settings(key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key, JSON.stringify(v), '2026-12-08');
    let soLuot = 0, goi = 0, xuat = 0;
    for (const [role, dept, thay, la] of [
      ['staff', 'cskh', [C[0]], noiBo], ['staff', 'sale', [S[0]], noiBo], ['staff', 'mkt', [M[0]], M],
      ['lead', 'cskh', C.slice(0, 2), noiBo], ['lead', 'sale', S.slice(0, 2), noiBo], ['lead', 'mkt', M.slice(0, 2), M],
    ] as const) {
      const id = await loginAs(raw, role, { views: ALL_VIEWS, team: dept });
      raw.prepare("UPDATE pos_users SET email='' WHERE email=(SELECT email FROM users WHERE id=?)").run(id);
      raw.prepare('UPDATE pos_users SET email=(SELECT email FROM users WHERE id=?) WHERE user_id=?').run(id, thay[0]);
      luu('web_teams_v1', role === 'lead' && dept !== 'mkt' ? [team(T1, dept, [...thay], id)] : []);
      luu('marketing_teams_v1', role === 'lead' && dept === 'mkt' ? [{ id: 'mkt_ao', name: 'Team ảo', memberIds: [...thay], leaderUserId: id, mentorUserId: null }] : []);
      const user = await getSessionUser();
      assert.ok(user?.teamScope?.ids.length, `${role} ${dept} chưa có phạm vi`);
      const cam = la.filter((x) => !(thay as readonly string[]).includes(x));
      const bien: Record<string, string> = { S: '2026-12-06', E: '2026-12-08', T: '2026-12-08', M: '2026-12', P: POS.map((p) => p.id).join(','), SELLER: thay[0], CARE: thay[0], MKT: thay[0], PHONE: String(raw.prepare('SELECT phone FROM raw_pos_orders WHERE seller_id=? OR marketer_id=? LIMIT 1').get(thay[0], thay[0])?.phone ?? '') };
      for (const [ten, mau] of Object.entries({ ...POS_SCOPE_ROUTES, ...XUAT_FILE })) {
        const r = scopeApi(user, 'GET', new URL(`https://x${mau.replace(/\{(\w+)\}/g, (_, k: string) => encodeURIComponent(bien[k]))}`));
        if (r.blocked) continue;
        // Leader tick thêm trang ngoài bộ phận: đường số chung là số cả công ty, không kiểm ở đây.
        if (role === 'lead' && !(dept === 'mkt' ? MKT_GET : LEADER_GET).includes(r.url.pathname)) continue;
        const file = `../app${r.url.pathname}/route.ts`;
        assert.ok(existsSync(`tests/${file}`), file);
        const { GET } = await import(file) as { GET: (q: Request) => Promise<Response> };
        const res = await withSegLens(r.url, () => GET(new Request(r.url)));
        const chu = await res.text();
        assert.ok(res.status < 500, `${role} ${dept} ${ten} ${res.status} ${chu.slice(0, 200)}`);
        assert.deepEqual(cam.filter((x) => chu.includes(x)), [], `${role} ${dept} ${ten}: có người ngoài phạm vi`);
        if (res.status === 200 && r.url.pathname === '/api/reports/calls') { const c = (JSON.parse(chu) as { coverage: { notes: number; customers: number; rieng?: boolean } }).coverage; assert.deepEqual([c.notes, c.customers, c.rieng], [0, 0, true], 'không gửi số ghi chú của cả công ty'); goi++; }
        if (res.status === 200 && ten.startsWith('xuatNgay')) { xuat++; assert.ok((JSON.parse(chu) as { rows: unknown[] }).rows.length, `${role} ${dept} ${ten} rỗng`); }
        if (res.status === 200) soLuot++;
      }
      logout();
    }
    t.diagnostic(`${soLuot} lượt gọi`);
    assert.ok(soLuot > 60 && goi > 0 && xuat >= 6);
  } finally { raw.close(); }
});

void test('Leader MKT tick Tổng quan, Chi phí & ROAS, Vận hành đơn: số tổng đúng bằng đơn của marketer trong team', async () => {
  const { raw } = await demoWorld(['2026-12-06', '2026-12-07', '2026-12-08'], Date.parse('2026-12-08T09:00:00.000Z'));
  try {
    const M = raw.prepare("SELECT marketer_id AS id FROM raw_pos_orders o JOIN pos_users u ON u.user_id=o.marketer_id AND u.pos_id=o.pos_id WHERE u.name LIKE '% MKT' GROUP BY 1 ORDER BY COUNT(*) DESC LIMIT 2").all().map((r) => String(r.id));
    const id = await loginAs(raw, 'lead', { views: ALL_VIEWS, team: 'all' });
    raw.prepare('INSERT INTO app_settings(key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run('marketing_teams_v1', JSON.stringify([{ id: 'mkt_ao', name: 'MKT ảo', memberIds: M, leaderUserId: id, mentorUserId: null }]), '2026-12-08');
    const user = (await getSessionUser())!;
    type So = { rows: { marketerId: string; net: number }[]; daily: { amount: number }[]; total: { net: number; cost: number; closed: { orders: number } }; current: { net: number; cost: number; total: { orders: number } }; mkt: { net: number } };
    const goi = async (u: string): Promise<So> => { const r = scopeApi(user, 'GET', new URL(`https://x${u}${u.includes('?') ? '&' : '?'}start=2026-12-06&end=2026-12-08`)); assert.equal(r.blocked, undefined, u); const { GET } = await import(`../app${r.url.pathname}/route.ts`) as { GET: (q: Request) => Promise<Response> }; return (await withSegLens(r.url, () => GET(new Request(r.url)))).json() as Promise<So>; };
    const dem = (dk: string, chi = true) => Number(raw.prepare(`SELECT COUNT(*) AS n FROM raw_pos_orders WHERE status_code<>7 AND ${dk}${chi ? ` AND marketer_id IN ('${M.join("','")}')` : ''}`).get()?.n);
    const tao = "created_at>='2026-12-05T17:00:00' AND created_at<'2026-12-08T17:00:00'", chot = "first_closed_at>='2026-12-05T17:00:00' AND first_closed_at<'2026-12-08T17:00:00' AND status_code<>0";
    assert.ok(dem(tao) > 0 && dem(tao) < dem(tao, false));
    // Tổng quan chỉ đếm đơn có người bán được tính doanh số (tên có hậu tố).
    const tinh = countedFilter('seller_id');
    assert.equal((await goi('/api/reports/overview')).current.total.orders, dem(tao + tinh));
    assert.equal((await goi('/api/reports/pipeline?basis=confirmed')).total.closed.orders, dem(chot));
    const roas = await goi('/api/marketing/roas'), tich = await goi('/api/marketing/analytics'), muc = await goi('/api/reports/sections');
    assert.deepEqual(roas.rows.map((r) => r.marketerId).sort(), [...M].sort());
    assert.equal(roas.total.net, roas.rows.reduce((t, r) => t + r.net, 0));
    assert.deepEqual([tich.current.net, tich.current.cost, muc.mkt.net], [roas.total.net, roas.total.cost, roas.total.net]);
    assert.equal(roas.daily.reduce((t, d) => t + d.amount, 0), roas.total.cost);
    logout();
  } finally { raw.close(); }
});

void test('Vận đơn: Leader mở được danh sách đơn của người trong team, không mở được của người khác', () => {
  const a = pham('lead', 'sale', [T1], ['a']);
  assert.equal(chan(a, '/api/reports/van-don/chi-tiet?cot=chuyenDi&bp=sale&nguoi=a'), undefined);
  assert.ok(chan(a, '/api/reports/van-don/chi-tiet?cot=chuyenDi&bp=sale&nguoi=b'));
  assert.ok(chan(a, '/api/reports/van-don/cho?nguoi=a'));
});

void test('số ảo: xoá hết đơn, chi phí, bảng tính sẵn không dính tới team thì Leader, Mentor vẫn thấy đúng số cũ ở mọi đường', { timeout: 300000 }, async (t) => {
  const dem: Record<string, number> = {}, lech: string[] = [];
  for (const [role, dept] of [['lead', 'sale'], ['mentor', 'sale'], ['lead', 'cskh'], ['mentor', 'cskh'], ['lead', 'mkt'], ['mentor', 'mkt']] as const) {
    const { raw } = await demoWorld(['2026-12-06', '2026-12-07', '2026-12-08'], Date.parse('2026-12-08T09:00:00.000Z'));
    try {
      const { env } = await import('cloudflare:workers') as unknown as { env: { DB: D1Database } };
      const cot = dept === 'mkt' ? 'marketer_id' : 'seller_id';
      const ds = raw.prepare(`SELECT u.user_id AS id FROM pos_users u JOIN raw_pos_orders o ON o.${cot}=u.user_id AND o.pos_id=u.pos_id WHERE u.name LIKE '% ${dept.toUpperCase()}' GROUP BY 1 ORDER BY COUNT(*) DESC, 1`).all().map((r) => String(r.id));
      const thay = role === 'lead' ? ds.slice(0, 2) : ds.slice(1, 3);
      const id = await loginAs(raw, role, { views: ALL_VIEWS, team: dept === 'mkt' ? 'all' : dept }), cam = role === 'lead' ? { leaderUserId: id, mentorUserId: null } : { leaderUserId: null, mentorUserId: id };
      raw.prepare('INSERT INTO app_settings(key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(dept === 'mkt' ? 'marketing_teams_v1' : 'web_teams_v1', JSON.stringify([dept === 'mkt' ? { id: 'mkt_ao', name: 'MKT ảo', memberIds: thay, ...cam } : { id: T1, name: 'Team ảo', dept, office: null, memberIds: thay, ...cam }]), '2026-12-08');
      // Leader đọc bảng tính sẵn, Mentor đọc đơn gốc (bảng đang dựng lại): hai đường đều phải ra đúng số của team.
      if (role === 'lead') markRevenueReady(raw); else resetSegmentReadyMemo();
      raw.exec("INSERT INTO ad_costs(id,day,marketer_id,amount,created_at,updated_at) SELECT 'cp_'||marketer_id,'2026-12-07',marketer_id,1000000,'2026-12-07','2026-12-07' FROM raw_pos_orders WHERE COALESCE(marketer_id,'')<>'' GROUP BY marketer_id");
      const user = (await getSessionUser())!, trong = `('${(user.nguoiXem ?? thay).join("','")}')`;
      const bien: Record<string, string> = { S: '2026-12-06', E: '2026-12-08', T: '2026-12-08', M: '2026-12', P: POS.map((p) => p.id).join(','), SELLER: thay[0], CARE: thay[0], MKT: thay[0], PHONE: String(raw.prepare(`SELECT phone FROM raw_pos_orders WHERE ${cot}=? LIMIT 1`).get(thay[0])?.phone ?? '') };
      const goi = async (lan: string) => {
        const ra = new Map<string, string>();
        for (const [ten, mau] of Object.entries({ ...POS_SCOPE_ROUTES, ...XUAT_FILE, appVanDon: THEM.appVanDon, appHang: `${THEM.appVanDon}&carrier=VTP`, vdThe: THEM.vdThe, vdDs: THEM.vdDs, xuHuongVd: THEM.xuHuongVd, sectionsNhom: '/api/reports/sections?start={S}&end={E}&posIds={P}&productSegment=gentadox', sectionsTruoc: '/api/reports/sections?start=2026-12-06&end=2026-12-07&posIds={P}', execTruoc: '/api/reports/exec?posIds={P}&month=2026-11' })) {
          const r = scopeApi(user, 'GET', new URL(`https://x${mau.replace(/\{(\w+)\}/g, (_, b: string) => encodeURIComponent(bien[b]))}&_lan=${lan}`));
          if (r.blocked) continue;
          const { GET } = await import(`../app${r.url.pathname}/route.ts`) as { GET: (q: Request) => Promise<Response> };
          const res = await locTheoTeam(env.DB, user, 'GET', r.url, await withSegLens(r.url, () => GET(new Request(r.url))));
          assert.ok(res.status < 500, `${role} ${dept} ${ten} ${res.status}`);
          if (res.status === 200) ra.set(ten, JSON.stringify(await res.json(), (k, v: unknown) => ['luc', 'computedAt', 'generatedAt', 'syncedAt', 'until', 'prevCutoff'].includes(k) ? undefined : v));
        }
        return ra;
      };
      const truoc = await goi('1');
      // Khách của team: có đơn của team. Đơn của khách khác, và mọi dòng tính sẵn của người khác, bị xoá sạch.
      const giu = `phone IN (SELECT phone FROM raw_pos_orders WHERE ${cot} IN ${trong})`;
      const n = Number(raw.prepare(`SELECT COUNT(*) AS n FROM raw_pos_orders WHERE NOT (${giu})`).get()?.n);
      assert.ok(n > 100);
      raw.exec(`DELETE FROM raw_pos_orders WHERE NOT (${giu}); DELETE FROM raw_pos_order_items WHERE order_id NOT IN (SELECT id FROM raw_pos_orders); DELETE FROM stats_daily_product; DELETE FROM ad_costs WHERE marketer_id NOT IN ${dept === 'mkt' ? trong : "('')"};`);
      for (const b of ['stats_daily', 'stats_daily_seller_product', 'stats_daily_mkt', 'stats_daily_segment']) raw.exec(`DELETE FROM ${b} WHERE COALESCE(${dept === 'mkt' && !['stats_daily', 'stats_daily_seller_product'].includes(b) ? 'marketer_id' : dept === 'mkt' ? 'NULL' : 'seller_id'},'') NOT IN ${trong}`);
      const sau = await goi('2');
      for (const [ten, js] of truoc) if (sau.get(ten) !== js) {
        const khac: string[] = [];
        const so = (a: unknown, b: unknown, d: string): void => { if (JSON.stringify(a) === JSON.stringify(b)) return; if (a && b && typeof a === 'object' && typeof b === 'object') for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) so((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], `${d}.${k}`); else if (!(d.includes('.dangCho') && typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= 2)) khac.push(d); }; // số phút đang chờ chạy theo đồng hồ
        so(JSON.parse(js), JSON.parse(sau.get(ten) ?? 'null'), '');
        if (khac.length) lech.push(`${role} ${dept} ${ten}: ${khac.slice(0, 4).join(' ')}`);
      }
      dem[`${role} ${dept}`] = truoc.size;
      logout();
    } finally { resetSegmentReadyMemo(); raw.close(); }
  }
  t.diagnostic(JSON.stringify(dem));
  assert.deepEqual(lech, []);
  assert.ok(Object.values(dem).every((x) => x > 20), JSON.stringify(dem));
});
