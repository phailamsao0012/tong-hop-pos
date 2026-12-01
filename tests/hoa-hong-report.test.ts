// Bảng hoa hồng theo cơ chế (lib/luong/hoa-hong-report.ts) và API mục Lương. Cơ chế ẢO (lib/demo/luong-ao.ts), người và số ảo.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { demoWorld, emptyDb } from './support/d1-sqlite';
import { loginAs, logout } from './support/session';
import { hoaHongReport } from '../lib/luong/hoa-hong-report';
import { LUONG_CO_CHE_KEY, LUONG_GAN_KEY, docCaiDat, kiemCaiDat, saveLuongSettings } from '../lib/luong/cai-dat';
import { WEB_TEAMS_KEY } from '../lib/teams/web-teams';
import { LUONG_AO } from '../lib/demo/luong-ao';
import { SEGMENT_READY_KEY, SEGMENT_READY_VALUE, resetSegmentReadyMemo } from '../lib/reports/stats';
import { overviewReport } from '../lib/reports/overview-report';
import { OWNER_VIEWS, canView, parseAccess, scopeApi } from '../lib/auth/access';
import { PEOPLE_META_KEY } from '../lib/reports/growth';

after(logout);
const TR = 1_000_000, THANG = '2026-11', TODAY = '2026-11-30', NOW = '2026-11-30T03:00:00Z';
// Mã team web tổng ảo (đúng dạng wt_<uuid>): team nhóm Gà và Mycos, một team CSKH khác, một mã team đã xoá.
const TEAM_GA = 'wt_00000000-0000-4000-a000-0000000000a1', TEAM_KHAC = 'wt_00000000-0000-4000-a000-0000000000a2', TEAM_XOA = 'wt_00000000-0000-4000-a000-0000000000a9';

/** D1 giả: 5 người (1 người không hậu tố), số theo ngày ở 3 POS, một dòng tháng trước. */
function world() {
  resetSegmentReadyMemo();
  const { raw, db } = emptyDb();
  const run = (sql: string, ...a: (string | number | null)[]) => raw.prepare(sql).run(...a);
  for (const p of ['thuy-san', 'bio-nano', 'megaroot']) run('INSERT INTO pos_shops (id,name,status,last_sync_at) VALUES (?,?,?,?)', p, p, 'connected', p === 'bio-nano' ? '2026-11-30T02:55:00Z' : '2026-11-30T03:00:00Z');
  const user = (pos: string, id: string, name: string) => run('INSERT INTO pos_users (id,pos_id,user_id,name,is_active,fetched_at) VALUES (?,?,?,?,1,?)', `${pos}:${id}`, pos, id, name, NOW);
  user('bio-nano', 'u-an', 'An SALE'); user('megaroot', 'u-an', 'An SALE');
  user('bio-nano', 'u-binh', 'Bình SALE TN');
  user('thuy-san', 'u-cuc', 'Cúc CSKH');
  user('bio-nano', 'u-dung', 'Dũng CSKH');
  user('bio-nano', 'u-em', 'Em Kho');
  const stat = (pos: string, day: string, seller: string, net: number, orders: number) =>
    run('INSERT INTO stats_daily (id,pos_id,day,seller_id,received_net,received_orders,closed_net,orders,updated_at) VALUES (?,?,?,?,?,?,?,?,?)', `${pos}:${day}:${seller}`, pos, day, seller, net, orders, net, orders, NOW);
  stat('bio-nano', '2026-11-01', 'u-an', 60 * TR, 6); stat('megaroot', '2026-11-30', 'u-an', 40 * TR, 4); // An: 100tr, 2 POS
  stat('bio-nano', '2026-10-31', 'u-an', 500 * TR, 50); // tháng trước: không tính
  stat('bio-nano', '2026-11-15', 'u-binh', 70 * TR, 7);
  stat('thuy-san', '2026-11-10', 'u-cuc', 120 * TR, 12);
  stat('bio-nano', '2026-11-12', 'u-dung', 85 * TR, 9);
  stat('bio-nano', '2026-11-12', 'u-em', 99 * TR, 9); // không hậu tố: không tính
  run('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?)', SEGMENT_READY_KEY, SEGMENT_READY_VALUE, NOW);
  return { raw, db };
}

/** Chia team ảo trên web tổng: Dũng ở team Gà (ảo), Cúc ở một team CSKH khác, An ở một team Sale. */
function chiaTeam(raw: ReturnType<typeof world>['raw']) {
  raw.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?)').run(WEB_TEAMS_KEY, JSON.stringify([
    { id: TEAM_GA, name: 'CSKH Gà (ảo)', dept: 'cskh', office: null, memberIds: ['u-dung'] },
    { id: TEAM_KHAC, name: 'CSKH Khác (ảo)', dept: 'cskh', office: null, memberIds: ['u-cuc'] },
    { id: 'wt_00000000-0000-4000-a000-0000000000b1', name: 'Sale (ảo)', dept: 'sale', office: null, memberIds: ['u-an'] },
  ]), NOW);
}

void test('cơ chế ảo hợp lệ theo bộ kiểm cài đặt', () => {
  assert.ok(kiemCaiDat(LUONG_AO).caiDat);
  assert.equal(kiemCaiDat({ ...LUONG_AO, coChe: [{ ...LUONG_AO.coChe[0], bac: [{ tu: 10, den: 30, phanTram: 1, thuong: 0 }, { tu: 20, den: null, phanTram: 2, thuong: 0 }] }] }).caiDat, undefined, 'bậc chồng nhau');
  assert.equal(kiemCaiDat({ ...LUONG_AO, posNhomGaMycos: ['khong-co'] }).caiDat, undefined, 'POS lạ');
  assert.equal(kiemCaiDat({ ...LUONG_AO, coChe: [{ ...LUONG_AO.coChe[0], id: 'la' }] }).caiDat, undefined, 'mã cơ chế lạ');
});

void test('team nhóm Gà và Mycos: bản lưu cũ không có trường này vẫn đọc được; mã team sai dạng bị từ chối; mã đã xoá bị bỏ khi lưu', () => {
  const cu = { coChe: LUONG_AO.coChe, posNhomGaMycos: LUONG_AO.posNhomGaMycos };
  assert.deepEqual(kiemCaiDat(cu).caiDat?.teamNhomGaMycos, [], 'bản trước 01/12/2026');
  const doc = docCaiDat(JSON.stringify({ ...cu, capNhat: { luc: NOW, boi: 'test' } }));
  assert.equal(doc.coChe.length, 4, 'bản lưu cũ trên web thật vẫn đọc đủ cơ chế');
  assert.deepEqual([doc.posNhomGaMycos, doc.teamNhomGaMycos], [LUONG_AO.posNhomGaMycos, []]);
  assert.equal(kiemCaiDat({ ...LUONG_AO, teamNhomGaMycos: ['khong-phai-ma-team'] }).caiDat, undefined, 'mã team sai dạng');
  assert.equal(kiemCaiDat({ ...LUONG_AO, teamNhomGaMycos: TEAM_GA }).caiDat, undefined, 'không phải danh sách');
  assert.deepEqual(kiemCaiDat({ ...LUONG_AO, teamNhomGaMycos: [TEAM_GA, TEAM_XOA, TEAM_GA] }, [TEAM_GA, TEAM_KHAC]).caiDat?.teamNhomGaMycos, [TEAM_GA], 'bỏ mã đã xoá, bỏ trùng');
  assert.deepEqual(kiemCaiDat({ ...LUONG_AO, teamNhomGaMycos: [TEAM_GA, TEAM_XOA] }).caiDat?.teamNhomGaMycos, [TEAM_GA, TEAM_XOA], 'đọc bản đã lưu: giữ nguyên để Cài đặt báo team đã xoá');
});

void test('chưa có cài đặt: không tính gì, báo chưa nhập bậc', async () => {
  const { raw, db } = world();
  try {
    const r = await hoaHongReport(db, THANG, [], TODAY);
    assert.equal(r.chuaCaiDat, true);
    assert.deepEqual(r.rows, []);
    assert.equal(r.tong.tong, 0);
  } finally { raw.close(); }
});

void test('bảng tháng: người không hậu tố bị loại, gợi ý đúng cơ chế, tổng = hoa hồng + thưởng', async () => {
  const { raw, db } = world();
  try {
    await saveLuongSettings(db, { caiDat: LUONG_AO }, 'test', NOW);
    const r = await hoaHongReport(db, THANG, [], TODAY);
    assert.equal(r.chuaCaiDat, false);
    const by = new Map(r.rows.map((x) => [x.id, x]));
    assert.equal(by.has('u-em'), false, 'không hậu tố SALE / CSKH');
    assert.deepEqual([...by.keys()].sort(), ['u-an', 'u-binh', 'u-cuc', 'u-dung']);
    assert.equal(by.get('u-an')!.doanhSo, 100 * TR, 'cộng 2 POS, không lấy tháng trước');
    assert.deepEqual(by.get('u-an')!.theoPos.map((p) => p.posId), ['bio-nano', 'megaroot']);
    assert.deepEqual([by.get('u-an')!.coChe, by.get('u-binh')!.coChe, by.get('u-cuc')!.coChe, by.get('u-dung')!.coChe], ['sale', 'sale-tn', 'cskh-ga-mycos', 'cskh-tn']);
    assert.equal(by.get('u-binh')!.vanPhongNguon, 'ten');
    // An: cơ chế Sale ảo [80tr,150tr) 1,5% → 1,5tr, không thưởng. Cúc: CSKH Gà và Mycos ảo ≥100tr 3% + 1tr.
    assert.deepEqual([by.get('u-an')!.hoaHong, by.get('u-an')!.thuong, by.get('u-an')!.tong], [1_500_000, 0, 1_500_000]);
    assert.deepEqual([by.get('u-cuc')!.hoaHong, by.get('u-cuc')!.thuong, by.get('u-cuc')!.tong], [3_600_000, TR, 4_600_000]);
    // Dũng: CSKH TN ảo "trên 80tr" 3% + 500k.
    assert.equal(by.get('u-dung')!.tong, Math.round(85 * TR * 0.03) + 500_000);
    for (const x of r.rows) assert.equal(x.tong, x.hoaHong + x.thuong);
    assert.equal(r.tong.doanhSo, 375 * TR);
    assert.equal(r.tong.tong, r.rows.reduce((s, x) => s + x.tong, 0));
    assert.equal(r.tong.tong, r.tong.hoaHong + r.tong.thuong);
    assert.equal(r.tinhDenLuc, '2026-11-30T02:55:00Z', 'giờ đồng bộ cũ nhất');
    assert.equal(r.theoCoChe.reduce((s, x) => s + x.nguoi, 0), 4);
  } finally { raw.close(); }
});

void test('POS là lớp lọc đầu tiên: chỉ cộng POS đang chọn, gợi ý cơ chế theo POS đó', async () => {
  const { raw, db } = world();
  try {
    await saveLuongSettings(db, { caiDat: LUONG_AO }, 'test', NOW);
    const r = await hoaHongReport(db, THANG, ['megaroot'], TODAY);
    assert.deepEqual(r.posIds, ['megaroot']);
    assert.deepEqual(r.rows.map((x) => [x.id, x.doanhSo]), [['u-an', 40 * TR]]);
    const ts = await hoaHongReport(db, THANG, ['thuy-san', 'pos-la'], TODAY);
    assert.deepEqual(ts.posIds, ['thuy-san'], 'POS lạ bị bỏ');
    assert.deepEqual(ts.rows.map((x) => x.id), ['u-cuc']);
  } finally { raw.close(); }
});

void test('gán tay ghi đè gợi ý; thử việc theo ngày vào làm sửa tay; cơ chế chưa có bậc thì 0', async () => {
  const { raw, db } = world();
  try {
    await saveLuongSettings(db, { caiDat: { ...LUONG_AO, coChe: LUONG_AO.coChe.filter((c) => c.id !== 'cskh-tn') }, gan: { 'u-an': 'sale-tn' } }, 'test', NOW);
    raw.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?)').run(PEOPLE_META_KEY, JSON.stringify({ 'u-binh': { joinedAt: '2026-11-05' } }), NOW);
    const r = await hoaHongReport(db, THANG, [], TODAY);
    const by = new Map(r.rows.map((x) => [x.id, x]));
    assert.deepEqual([by.get('u-an')!.coChe, by.get('u-an')!.goiY, by.get('u-an')!.ganTay], ['sale-tn', 'sale', true]);
    // Bình vào làm 05/11: tháng 11 là thử việc tháng 1; 70tr đạt mốc thử việc ảo 30tr (1%), nhưng đủ bậc chính thức 1,5% cao hơn nên theo bậc.
    assert.equal(by.get('u-binh')!.giaiDoan, 'thu-viec-1');
    assert.equal(by.get('u-binh')!.chuaRoNgayVao, false);
    assert.equal(by.get('u-binh')!.phanTram, 1.5);
    assert.equal(by.get('u-an')!.chuaRoNgayVao, true);
    assert.equal(by.get('u-an')!.giaiDoan, 'chinh-thuc');
    assert.deepEqual([by.get('u-dung')!.coCaiDat, by.get('u-dung')!.tong], [false, 0]);
  } finally { raw.close(); }
});

void test('bảng tính sẵn chưa dựng xong theo ngày tạo đơn: không đọc đơn gốc, báo chưa sẵn sàng', async () => {
  const { raw, db } = world();
  try {
    await saveLuongSettings(db, { caiDat: LUONG_AO }, 'test', NOW);
    raw.prepare('DELETE FROM app_settings WHERE key=?').run(SEGMENT_READY_KEY);
    resetSegmentReadyMemo();
    const r = await hoaHongReport(db, THANG, [], TODAY);
    assert.equal(r.chuaSanSang, true);
    assert.deepEqual(r.rows, []);
  } finally { resetSegmentReadyMemo(); raw.close(); }
});

void test('quyền: chỉ chủ hệ thống; người khác nhận 403 ở cả hai API, cổng scopeApi cũng chặn', async () => {
  const { raw } = world();
  const hoaHong = await import('../app/api/luong/hoa-hong/route');
  const caiDat = await import('../app/api/luong/cai-dat/route');
  const put = (body: unknown) => caiDat.PUT(new Request('https://x/api/luong/cai-dat', { method: 'PUT', body: JSON.stringify(body) }));
  try {
    for (const role of ['director', 'lead', 'staff'] as const) {
      await loginAs(raw, role, { views: ['overview', 'sale-overview', 'cskh-overview'] });
      assert.equal((await hoaHong.GET(new Request(`https://x/api/luong/hoa-hong?month=${THANG}`))).status, 403, role);
      assert.equal((await caiDat.GET()).status, 403, role);
      assert.equal((await put({ caiDat: LUONG_AO })).status, 403, role);
      const a = parseAccess({ role, views_json: JSON.stringify(['overview']) });
      assert.ok(scopeApi(a, 'GET', new URL('https://x/api/luong/hoa-hong')).blocked, `${role} bị chặn ở cổng`);
    }
    assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM app_settings WHERE key IN (?,?)').get(LUONG_CO_CHE_KEY, LUONG_GAN_KEY)!.n, 0, 'người khác không ghi được');
    logout();
    assert.equal((await hoaHong.GET(new Request('https://x/api/luong/hoa-hong'))).status, 401);
    await loginAs(raw, 'owner');
    assert.equal(scopeApi(parseAccess({ role: 'owner' }), 'GET', new URL('https://x/api/luong/hoa-hong')).blocked, undefined);
    const empty = await (await hoaHong.GET(new Request(`https://x/api/luong/hoa-hong?month=${THANG}`))).json() as { chuaCaiDat: boolean };
    assert.equal(empty.chuaCaiDat, true);
    assert.equal((await hoaHong.GET(new Request('https://x/api/luong/hoa-hong?month=2026-13'))).status, 400);
    assert.equal((await put({ caiDat: { ...LUONG_AO, coChe: [{ ...LUONG_AO.coChe[0], boPhan: 'mkt' }] } })).status, 400);
    assert.equal((await put({})).status, 400);
    const ok = await put({ caiDat: LUONG_AO, gan: { 'u-an': 'sale-tn', 'u-cuc': null } });
    assert.equal(ok.status, 200);
    assert.ok(!decodeURIComponent(ok.headers.get('x-audit') ?? '').match(/\d{4,}/), 'nhật ký không ghi tiền, bậc');
    const saved = await (await caiDat.GET()).json() as { caiDat: { coChe: unknown[]; capNhat: { boi: string } | null }; gan: Record<string, string> };
    assert.equal(saved.caiDat.coChe.length, 4);
    assert.ok(saved.caiDat.capNhat?.boi, 'ghi ai sửa');
    assert.deepEqual(saved.gan, { 'u-an': 'sale-tn' });
    const full = await (await hoaHong.GET(new Request(`https://x/api/luong/hoa-hong?month=${THANG}`))).json() as { rows: { id: string }[] };
    assert.equal(full.rows.length, 4);
  } finally { logout(); raw.close(); }
});

void test('mục Lương trên menu chỉ chủ hệ thống thấy, kể cả khi cấp tay cho vai trò khác', () => {
  assert.ok(OWNER_VIEWS.includes('luong'));
  assert.equal(canView(parseAccess({ role: 'owner' }), 'luong'), true);
  for (const role of ['director', 'lead', 'staff', 'mentor'] as const) assert.equal(canView(parseAccess({ role, views_json: JSON.stringify(['luong', 'overview']) }), 'luong'), false, role);
});

void test('đối chiếu Tổng quan: doanh số người đang làm = DT đã nhận của Sale + CSKH cùng tháng, cùng POS (thế giới demo 8 ngày)', async () => {
  resetSegmentReadyMemo();
  // 8 ngày đơn, "bây giờ" là 4 ngày sau ngày cuối: đủ thời gian để có đơn Đã nhận (2 ngày như trước thì chưa đơn nào giao xong).
  const days = Array.from({ length: 8 }, (_, i) => `2026-10-${String(i + 1).padStart(2, '0')}`);
  const { raw, db } = await demoWorld(days, Date.parse('2026-10-12T05:00:00Z'));
  try {
    raw.prepare('INSERT INTO app_settings(key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(SEGMENT_READY_KEY, SEGMENT_READY_VALUE, NOW);
    resetSegmentReadyMemo();
    await saveLuongSettings(db, { caiDat: LUONG_AO }, 'test', NOW);
    for (const pos of [[], ['thuy-san']]) {
      const r = await hoaHongReport(db, '2026-10', pos, '2026-10-12');
      const [sale, cskh] = await Promise.all((['sale', 'cskh'] as const).map((team) => overviewReport({ posIds: pos, start: '2026-10-01', end: '2026-10-31', team })));
      const label = `POS ${pos.join(',') || 'tất cả'}`;
      assert.ok(r.tong.doanhSo > 0, `có doanh số · ${label}`);
      // Tổng quan bỏ người đã nghỉ; bảng Lương giữ họ (còn nợ hoa hồng) và gắn "đã nghỉ": so phần người đang làm, phần còn lại là người đã nghỉ.
      const dangLam = r.rows.filter((x) => !x.daNghi).reduce((s, x) => s + x.doanhSo, 0);
      assert.equal(dangLam, sale.current.total.receivedNet + cskh.current.total.receivedNet, label);
      assert.equal(r.tong.doanhSo, dangLam + r.rows.filter((x) => x.daNghi).reduce((s, x) => s + x.doanhSo, 0));
    }
  } finally { resetSegmentReadyMemo(); raw.close(); }
});

void test('CSKH gợi ý theo POS chính (doanh số đã nhận lớn nhất trên mọi POS, không theo bộ lọc POS)', async () => {
  const { raw, db } = world();
  try {
    await saveLuongSettings(db, { caiDat: LUONG_AO }, 'test', NOW);
    const run = (sql: string, ...a: (string | number)[]) => raw.prepare(sql).run(...a);
    // Gia: có số ở POS nhóm Gà và Mycos ảo (thuy-san) nhưng POS chính là bio-nano → CSKH Thái Nguyên.
    for (const p of ['thuy-san', 'bio-nano']) run('INSERT INTO pos_users (id,pos_id,user_id,name,is_active,fetched_at) VALUES (?,?,?,?,1,?)', `${p}:u-gia`, p, 'u-gia', 'Gia CSKH', NOW);
    run('INSERT INTO stats_daily (id,pos_id,day,seller_id,received_net,received_orders,orders,updated_at) VALUES (?,?,?,?,?,?,?,?)', 'ts:gia', 'thuy-san', '2026-11-03', 'u-gia', 10 * TR, 1, 1, NOW);
    run('INSERT INTO stats_daily (id,pos_id,day,seller_id,received_net,received_orders,orders,updated_at) VALUES (?,?,?,?,?,?,?,?)', 'bn:gia', 'bio-nano', '2026-11-03', 'u-gia', 50 * TR, 5, 5, NOW);
    // Hạnh: bằng doanh số hai POS, thuy-san nhiều đơn đã nhận hơn → POS chính thuy-san → CSKH Gà và Mycos.
    for (const p of ['thuy-san', 'bio-nano']) run('INSERT INTO pos_users (id,pos_id,user_id,name,is_active,fetched_at) VALUES (?,?,?,?,1,?)', `${p}:u-hanh`, p, 'u-hanh', 'Hạnh CSKH', NOW);
    run('INSERT INTO stats_daily (id,pos_id,day,seller_id,received_net,received_orders,orders,updated_at) VALUES (?,?,?,?,?,?,?,?)', 'ts:hanh', 'thuy-san', '2026-11-04', 'u-hanh', 20 * TR, 4, 4, NOW);
    run('INSERT INTO stats_daily (id,pos_id,day,seller_id,received_net,received_orders,orders,updated_at) VALUES (?,?,?,?,?,?,?,?)', 'bn:hanh', 'bio-nano', '2026-11-04', 'u-hanh', 20 * TR, 2, 2, NOW);
    const all = new Map((await hoaHongReport(db, THANG, [], TODAY)).rows.map((x) => [x.id, x]));
    assert.deepEqual([all.get('u-gia')!.posChinh, all.get('u-gia')!.goiY], ['bio-nano', 'cskh-tn']);
    assert.deepEqual([all.get('u-hanh')!.posChinh, all.get('u-hanh')!.goiY], ['thuy-san', 'cskh-ga-mycos']);
    assert.deepEqual([all.get('u-cuc')!.posChinh, all.get('u-cuc')!.goiY], ['thuy-san', 'cskh-ga-mycos']);
    // Lọc riêng thuy-san: Gia vẫn theo POS chính bio-nano, doanh số chỉ cộng thuy-san.
    const ts = new Map((await hoaHongReport(db, THANG, ['thuy-san'], TODAY)).rows.map((x) => [x.id, x]));
    assert.deepEqual([ts.get('u-gia')!.posChinh, ts.get('u-gia')!.coChe, ts.get('u-gia')!.doanhSo], ['bio-nano', 'cskh-tn', 10 * TR]);
    // Gán tay vẫn ghi đè.
    await saveLuongSettings(db, { gan: { 'u-gia': 'cskh-ga-mycos' } }, 'test', NOW);
    const g = (await hoaHongReport(db, THANG, [], TODAY)).rows.find((x) => x.id === 'u-gia')!;
    assert.deepEqual([g.coChe, g.goiY, g.ganTay], ['cskh-ga-mycos', 'cskh-tn', true]);
  } finally { raw.close(); }
});

void test('người đã nghỉ trong tháng: còn doanh số đã nhận thì vẫn có dòng, gắn đã nghỉ; không có thì không hiện', async () => {
  const { raw, db } = world();
  try {
    await saveLuongSettings(db, { caiDat: LUONG_AO }, 'test', NOW);
    const run = (sql: string, ...a: (string | number | null)[]) => raw.prepare(sql).run(...a);
    const nghi = (id: string, name: string, team: string, net: number) => {
      run('INSERT INTO pos_users (id,pos_id,user_id,name,is_active,fetched_at) VALUES (?,?,?,?,1,?)', `bio-nano:${id}`, 'bio-nano', id, name, NOW);
      run('INSERT INTO hr_pos_team (pos_user_id,employee_id,employee_name,team,status) VALUES (?,?,?,?,?)', id, `e-${id}`, name, team, 'da_nghi');
      run('INSERT INTO stats_daily (id,pos_id,day,seller_id,received_net,received_orders,orders,updated_at) VALUES (?,?,?,?,?,?,?,?)', `bn:${id}`, 'bio-nano', '2026-11-05', id, net, net ? 3 : 0, 3, NOW);
    };
    nghi('u-hoa', 'Hoa SALE', 'sale', 90 * TR); // đã nghỉ, còn doanh số → có dòng
    nghi('u-ich', 'Ích CSKH', 'cskh', 0); // đã nghỉ, không có đơn đã nhận → không hiện
    nghi('u-kho', 'Khoa Kho', 'kho', 50 * TR); // đã nghỉ, không thuộc Sale / CSKH, không hậu tố → không hiện
    const r = await hoaHongReport(db, THANG, [], TODAY);
    const by = new Map(r.rows.map((x) => [x.id, x]));
    assert.deepEqual([by.get('u-hoa')?.daNghi, by.get('u-hoa')?.boPhan, by.get('u-hoa')?.doanhSo], [true, 'sale', 90 * TR]);
    assert.equal(by.get('u-hoa')!.tong, by.get('u-hoa')!.hoaHong + by.get('u-hoa')!.thuong);
    assert.ok(by.get('u-hoa')!.tong > 0, 'vẫn có hoa hồng');
    assert.equal(by.has('u-ich'), false);
    assert.equal(by.has('u-kho'), false);
    assert.equal(by.get('u-an')!.daNghi, false);
  } finally { raw.close(); }
});

void test('CSKH theo team: trong team nhóm Gà và Mycos thì Gà và Mycos dù POS chính ngoài nhóm; ngoài team thì Thái Nguyên dù POS chính trong nhóm', async () => {
  const { raw, db } = world();
  try {
    chiaTeam(raw);
    await saveLuongSettings(db, { caiDat: { ...LUONG_AO, teamNhomGaMycos: [TEAM_GA] } }, 'test', NOW);
    const r = await hoaHongReport(db, THANG, [], TODAY);
    const by = new Map(r.rows.map((x) => [x.id, x]));
    assert.deepEqual(r.teamNhomGaMycos, [TEAM_GA]);
    // Dũng: team Gà (ảo), POS chính bio-nano (ngoài nhóm POS ảo) → CSKH Gà và Mycos. 85tr ở bậc ảo [50tr,100tr) 2%, không thưởng.
    const d = by.get('u-dung')!;
    assert.deepEqual([d.posChinh, d.coChe, d.goiY, d.lyDoGoiY, d.teamCskh, d.ganTay], ['bio-nano', 'cskh-ga-mycos', 'cskh-ga-mycos', 'theo-team', 'CSKH Gà (ảo)', false]);
    assert.equal(d.tong, Math.round(85 * TR * 0.02));
    // Cúc: team khác, POS chính thuy-san (trong nhóm POS ảo) → CSKH Thái Nguyên. 120tr "trên 80tr" 3% + 500k.
    const c = by.get('u-cuc')!;
    assert.deepEqual([c.posChinh, c.coChe, c.lyDoGoiY, c.teamCskh], ['thuy-san', 'cskh-tn', 'theo-team', 'CSKH Khác (ảo)']);
    assert.equal(c.tong, Math.round(120 * TR * 0.03) + 500_000);
    // Sale không đổi: vẫn theo văn phòng (An không rõ văn phòng → mặc định Sale).
    assert.deepEqual([by.get('u-an')!.coChe, by.get('u-an')!.lyDoGoiY, by.get('u-an')!.teamCskh], ['sale', 'mac-dinh', null]);
    assert.deepEqual([by.get('u-binh')!.coChe, by.get('u-binh')!.lyDoGoiY], ['sale-tn', 'theo-van-phong']);
    assert.equal(r.tong.doanhSo, 375 * TR, 'đổi cách xếp cơ chế không đổi tổng doanh số');
    assert.match(r.definitions.coChe, /team nhóm Gà và Mycos/);
    // Gán tay vẫn thắng gợi ý theo team.
    await saveLuongSettings(db, { gan: { 'u-cuc': 'cskh-ga-mycos', 'u-dung': 'cskh-tn' } }, 'test', NOW);
    const g = new Map((await hoaHongReport(db, THANG, [], TODAY)).rows.map((x) => [x.id, x]));
    assert.deepEqual([g.get('u-cuc')!.coChe, g.get('u-cuc')!.goiY, g.get('u-cuc')!.ganTay], ['cskh-ga-mycos', 'cskh-tn', true]);
    assert.deepEqual([g.get('u-dung')!.coChe, g.get('u-dung')!.goiY, g.get('u-dung')!.ganTay], ['cskh-tn', 'cskh-ga-mycos', true]);
  } finally { raw.close(); }
});

void test('CSKH theo team: chưa chọn team, hoặc chỉ còn mã team đã xoá, thì giữ luật POS chính như cũ', async () => {
  const { raw, db } = world();
  try {
    chiaTeam(raw);
    for (const teamNhomGaMycos of [[], [TEAM_XOA]]) {
      await saveLuongSettings(db, { caiDat: { ...LUONG_AO, teamNhomGaMycos } }, 'test', NOW);
      const r = await hoaHongReport(db, THANG, [], TODAY);
      const by = new Map(r.rows.map((x) => [x.id, x]));
      const label = teamNhomGaMycos.join(',') || 'rỗng';
      assert.deepEqual(r.teamNhomGaMycos, [], label);
      assert.deepEqual([by.get('u-cuc')!.coChe, by.get('u-cuc')!.lyDoGoiY], ['cskh-ga-mycos', 'theo-pos'], label);
      assert.deepEqual([by.get('u-dung')!.coChe, by.get('u-dung')!.lyDoGoiY], ['cskh-tn', 'theo-pos'], label);
      assert.doesNotMatch(r.definitions.coChe, /team nhóm/, label);
    }
  } finally { raw.close(); }
});

void test('API cài đặt: trả danh sách team CSKH, lưu team nhóm Gà và Mycos và bỏ mã team đã xoá', async () => {
  const { raw } = world();
  const caiDat = await import('../app/api/luong/cai-dat/route');
  const put = (body: unknown) => caiDat.PUT(new Request('https://x/api/luong/cai-dat', { method: 'PUT', body: JSON.stringify(body) }));
  try {
    chiaTeam(raw);
    await loginAs(raw, 'owner');
    assert.equal((await put({ caiDat: { ...LUONG_AO, teamNhomGaMycos: ['sai-dang'] } })).status, 400);
    assert.equal((await put({ caiDat: { ...LUONG_AO, teamNhomGaMycos: [TEAM_GA, TEAM_XOA] } })).status, 200);
    const saved = await (await caiDat.GET()).json() as { caiDat: { teamNhomGaMycos: string[] }; teamCskh: { id: string; ten: string }[] };
    assert.deepEqual(saved.caiDat.teamNhomGaMycos, [TEAM_GA]);
    assert.deepEqual(saved.teamCskh, [{ id: TEAM_GA, ten: 'CSKH Gà (ảo)' }, { id: TEAM_KHAC, ten: 'CSKH Khác (ảo)' }], 'chỉ team CSKH');
  } finally { logout(); raw.close(); }
});
