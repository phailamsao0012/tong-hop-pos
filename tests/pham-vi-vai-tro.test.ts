// Quyền xem theo vai trò, Đợt 2 (28/12/2026): mỗi vai trò gọi từng đường số liệu bằng số ảo, không được lấy ra người ngoài phạm vi.
// Đường số liệu mới chưa khai phạm vi ở lib/auth/staff-paths.ts thì đóng với tài khoản xem theo phạm vi, và phép kiểm đầu tiên báo đỏ để người viết phải chọn.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { demoWorld } from './support/d1-sqlite';
import { loginAs, logout } from './support/session';
import { POS_SCOPE_ROUTES } from './support/pos-scope-routes';
import { getSessionUser } from '../lib/auth/auth';
import { ALL_VIEWS, canView, pagesFor, scopeApi, trangMoThem, type Access } from '../lib/auth/access';
import { CA_CONG_TY, LEADER_GET, MKT_GET, NHAN_VIEN_GET, STAFF_OPEN, TRANG_SO_CHUNG } from '../lib/auth/staff-paths';
import { POS } from '../lib/shared/report-model';
import { withSegLens } from '../lib/shared/seg-lens';

const files = readdirSync('app/api', { recursive: true, encoding: 'utf8' }).map((f) => f.replaceAll('\\', '/')).filter((f) => f.endsWith('/route.ts'));
const gets = files.filter((f) => /export (?:async function|const) GET\b/.test(readFileSync(`app/api/${f}`, 'utf8'))).map((f) => `/api/${f.slice(0, -'/route.ts'.length)}`);
const SO_LIEU = /^\/api\/(reports|marketing|raw|data|search|targets|kpi2|voucher|teams|marketing-teams|employees|staff-|top$|app\/(khach|don|cuoc|cskh|van))/;
/** Số cả công ty hoặc trang chỉ chủ hệ thống, giám đốc: đóng với nhân viên; Leader, Mentor chỉ mở khi trang chứa nó được tick thêm. */
const DONG = new Set([...CA_CONG_TY, '/api/app/van-don-s3', '/api/data', '/api/marketing-teams', '/api/marketing/analytics', '/api/marketing/cross', '/api/marketing/roas', '/api/marketing/sheet', '/api/marketing/sheet-check',
  '/api/marketing/trend', '/api/reports/delivered-products', '/api/reports/exec', '/api/reports/growth', '/api/reports/live', '/api/reports/marketing/cskh', '/api/reports/pipeline', '/api/reports/products', '/api/reports/sections',
  '/api/reports/shipping-lines', '/api/reports/staff-profile', '/api/reports/trends', '/api/reports/uncounted', '/api/reports/van-don', '/api/reports/van-don/chi-tiet', '/api/reports/van-don/cho']);
const MO = new Set([...LEADER_GET, ...MKT_GET, ...Object.values(NHAN_VIEN_GET).flat(), ...STAFF_OPEN.GET]);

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
    co(['overview'], ['overview', 'sale-overview', 'products', 'uncounted'], ['/api/reports/sections', '/api/reports/trends', '/api/reports/kpi-day', '/api/reports/chuyen-hom-nay', '/api/reports/pancake-ref', '/api/reports/advisor', '/api/reports/data-moi', '/api/reports/products']);
    co(['van-don'], ['van-don'], ['/api/reports/van-don', '/api/reports/van-don/cho', '/api/reports/van-don/chi-tiet', '/api/reports/van-don-carriers', '/api/reports/chuyen-hom-nay', '/api/app/van-don-s3']);
    co(['pipeline'], ['pipeline', 'van-don'], ['/api/reports/pipeline', '/api/reports/shipping-lines']);
    co(['marketing'], ['marketing', 'mkt-roas'], ['/api/reports/marketing', '/api/marketing/roas', '/api/marketing/analytics', '/api/marketing/sheet-check']);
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
