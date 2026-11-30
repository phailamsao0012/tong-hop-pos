// Bảng hoa hồng theo cơ chế (lib/luong/hoa-hong-report.ts) và API mục Lương. Cơ chế ẢO (lib/demo/luong-ao.ts), người và số ảo.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { demoWorld, emptyDb } from './support/d1-sqlite';
import { loginAs, logout } from './support/session';
import { hoaHongReport } from '../lib/luong/hoa-hong-report';
import { LUONG_CO_CHE_KEY, LUONG_GAN_KEY, kiemCaiDat, saveLuongSettings } from '../lib/luong/cai-dat';
import { LUONG_AO } from '../lib/demo/luong-ao';
import { SEGMENT_READY_KEY, SEGMENT_READY_VALUE, resetSegmentReadyMemo } from '../lib/reports/stats';
import { overviewReport } from '../lib/reports/overview-report';
import { OWNER_VIEWS, canView, parseAccess, scopeApi } from '../lib/auth/access';
import { PEOPLE_META_KEY } from '../lib/reports/growth';

after(logout);
const TR = 1_000_000, THANG = '2026-11', TODAY = '2026-11-30', NOW = '2026-11-30T03:00:00Z';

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

void test('cơ chế ảo hợp lệ theo bộ kiểm cài đặt', () => {
  assert.ok(kiemCaiDat(LUONG_AO).caiDat);
  assert.equal(kiemCaiDat({ ...LUONG_AO, coChe: [{ ...LUONG_AO.coChe[0], bac: [{ tu: 10, den: 30, phanTram: 1, thuong: 0 }, { tu: 20, den: null, phanTram: 2, thuong: 0 }] }] }).caiDat, undefined, 'bậc chồng nhau');
  assert.equal(kiemCaiDat({ ...LUONG_AO, posNhomGaMycos: ['khong-co'] }).caiDat, undefined, 'POS lạ');
  assert.equal(kiemCaiDat({ ...LUONG_AO, coChe: [{ ...LUONG_AO.coChe[0], id: 'la' }] }).caiDat, undefined, 'mã cơ chế lạ');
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
