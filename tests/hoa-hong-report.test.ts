// Bảng hoa hồng theo cơ chế dự án (lib/luong/hoa-hong-report.ts), cài đặt (lib/luong/cai-dat.ts) và API mục Lương.
// Cơ chế ẢO, cách chia POS theo dự án ẢO (lib/demo/luong-ao.ts), người và số ảo.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { demoWorld, emptyDb } from './support/d1-sqlite';
import { loginAs, logout } from './support/session';
import { hoaHongReport } from '../lib/luong/hoa-hong-report';
import { LUONG_CO_CHE_KEY, LUONG_GAN_KEY, docCaiDat, docGan, kiemCaiDat, kiemGan, saveLuongSettings } from '../lib/luong/cai-dat';
import { LUONG_AO, LUONG_AO_BAN_CU } from '../lib/demo/luong-ao';
import { MA_CO_CHE } from '../lib/luong/hoa-hong-rules';
import { SEGMENT_READY_KEY, SEGMENT_READY_VALUE, resetSegmentReadyMemo } from '../lib/reports/stats';
import { overviewReport } from '../lib/reports/overview-report';
import { OWNER_VIEWS, canView, parseAccess, scopeApi } from '../lib/auth/access';
import { PEOPLE_META_KEY } from '../lib/reports/growth';

after(logout);
const TR = 1_000_000, THANG = '2026-11', TODAY = '2026-11-30', NOW = '2026-11-30T03:00:00Z';

/** D1 giả: 6 người (1 người không hậu tố), số theo ngày ở 3 POS, một dòng tháng trước.
 *  Theo cách chia ảo: bio-nano thuộc Gà, thuy-san thuộc Thủy sản, megaroot không thuộc dự án nào. */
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
  user('megaroot', 'u-giang', 'Giang SALE');
  user('bio-nano', 'u-em', 'Em Kho');
  const stat = (pos: string, day: string, seller: string, net: number, orders: number) =>
    run('INSERT INTO stats_daily (id,pos_id,day,seller_id,received_net,received_orders,closed_net,orders,updated_at) VALUES (?,?,?,?,?,?,?,?,?)', `${pos}:${day}:${seller}`, pos, day, seller, net, orders, net, orders, NOW);
  stat('bio-nano', '2026-11-01', 'u-an', 60 * TR, 6); stat('megaroot', '2026-11-30', 'u-an', 40 * TR, 4); // An: 100tr, 2 POS
  stat('bio-nano', '2026-10-31', 'u-an', 500 * TR, 50); // tháng trước: không tính
  stat('bio-nano', '2026-11-15', 'u-binh', 70 * TR, 7);
  stat('thuy-san', '2026-11-10', 'u-cuc', 120 * TR, 12);
  stat('bio-nano', '2026-11-12', 'u-dung', 85 * TR, 9);
  stat('megaroot', '2026-11-12', 'u-giang', 50 * TR, 5); // POS chính ngoài 4 dự án: chưa xếp
  stat('bio-nano', '2026-11-12', 'u-em', 99 * TR, 9); // không hậu tố: không tính
  run('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?)', SEGMENT_READY_KEY, SEGMENT_READY_VALUE, NOW);
  return { raw, db };
}

void test('cơ chế ảo hợp lệ theo bộ kiểm cài đặt; một POS chỉ thuộc một dự án', () => {
  assert.equal(kiemCaiDat(LUONG_AO).caiDat?.coChe.length, 8);
  assert.equal(kiemCaiDat({ ...LUONG_AO, coChe: [{ ...LUONG_AO.coChe[0], bac: [{ tu: 10, den: 30, phanTram: 1, thuong: 0 }, { tu: 20, den: null, phanTram: 2, thuong: 0 }] }] }).caiDat, undefined, 'bậc chồng nhau');
  assert.equal(kiemCaiDat({ ...LUONG_AO, posDuAn: { ...LUONG_AO.posDuAn, lon: ['khong-co'] } }).caiDat, undefined, 'POS lạ');
  assert.equal(kiemCaiDat({ ...LUONG_AO, coChe: [{ ...LUONG_AO.coChe[0], id: 'cskh-tn' }] }).caiDat, undefined, 'mã cơ chế cũ không còn nhận');
  assert.equal(kiemCaiDat({ ...LUONG_AO, coChe: [{ ...LUONG_AO.coChe[0], boPhan: 'cskh' }] }).caiDat, undefined, 'Sale Mycos phải là Sale');
  assert.equal(kiemCaiDat({ coChe: LUONG_AO.coChe }).caiDat, undefined, 'thiếu POS theo dự án');
  const trung = kiemCaiDat({ ...LUONG_AO, posDuAn: { ...LUONG_AO.posDuAn, lon: ['bio-nano'] } });
  assert.equal(trung.caiDat, undefined);
  assert.match(trung.loi ?? '', /một POS chỉ thuộc một dự án/);
  assert.deepEqual(kiemCaiDat({ ...LUONG_AO, posDuAn: { ga: ['bio-nano', 'bio-nano'] } }).caiDat?.posDuAn, { mycos: [], ga: ['bio-nano'], lon: [], 'thuy-san': [] }, 'bỏ trùng, dự án thiếu coi như rỗng');
  // Thứ tự cơ chế lưu theo MA_CO_CHE dù gửi lộn.
  assert.deepEqual(kiemCaiDat({ ...LUONG_AO, coChe: [...LUONG_AO.coChe].reverse() }).caiDat?.coChe.map((c) => c.id), [...MA_CO_CHE]);
});

void test('chuyển bản lưu cũ lúc đọc: 4 cơ chế → 8 theo mục 5, nhãn "chép từ", POS nhóm Gà và Mycos cũ để chọn, không đoán', () => {
  const c = docCaiDat(JSON.stringify({ ...LUONG_AO_BAN_CU, capNhat: { luc: NOW, boi: 'test' } }));
  assert.deepEqual(c.coChe.map((x) => x.id), [...MA_CO_CHE]);
  const by = new Map(c.coChe.map((x) => [x.id, x]));
  const cu = new Map(LUONG_AO_BAN_CU.coChe.map((x) => [x.id, x]));
  for (const id of ['cskh-mycos', 'cskh-ga'] as const) assert.deepEqual(by.get(id)!.bac, cu.get('cskh-ga-mycos')!.bac, id);
  for (const id of ['cskh-lon', 'cskh-thuy-san'] as const) assert.deepEqual(by.get(id)!.bac, cu.get('cskh-tn')!.bac, id);
  for (const id of ['sale-mycos', 'sale-ga', 'sale-lon', 'sale-thuy-san'] as const) {
    assert.deepEqual([by.get(id)!.bac, by.get(id)!.kpi, by.get(id)!.thuViec], [cu.get('sale')!.bac, cu.get('sale')!.kpi, cu.get('sale')!.thuViec], `${id} chép từ Sale, không từ Sale Thái Nguyên`);
  }
  assert.equal(by.get('sale-lon')!.ten, 'Sale Lợn', 'tên theo cơ chế mới');
  assert.deepEqual(c.chepTu, {
    'sale-mycos': 'Sale', 'cskh-mycos': 'CSKH Gà và Mycos', 'sale-ga': 'Sale', 'cskh-ga': 'CSKH Gà và Mycos',
    'sale-lon': 'Sale', 'cskh-lon': 'CSKH Thái Nguyên', 'sale-thuy-san': 'Sale', 'cskh-thuy-san': 'CSKH Thái Nguyên',
  });
  assert.deepEqual(c.posDuAn, { mycos: [], ga: [], lon: [], 'thuy-san': [] }, 'không tự chia POS cũ sang Gà hay Mycos');
  assert.deepEqual(c.posGaMycosCu, LUONG_AO_BAN_CU.posNhomGaMycos);
  assert.deepEqual(c.capNhat, { luc: NOW, boi: 'test' });
  // Bản cũ thiếu cơ chế nào thì cơ chế mới chép từ nó cũng thiếu (bảng ghi chưa nhập bậc), không lấy cơ chế khác bù.
  const thieu = docCaiDat(JSON.stringify({ ...LUONG_AO_BAN_CU, coChe: LUONG_AO_BAN_CU.coChe.filter((x) => x.id !== 'cskh-tn') }));
  assert.deepEqual(thieu.coChe.map((x) => x.id), ['sale-mycos', 'cskh-mycos', 'sale-ga', 'cskh-ga', 'sale-lon', 'sale-thuy-san']);
  // Bản mới: không còn nhãn chép; bản hỏng: trống.
  const moi = docCaiDat(JSON.stringify({ ...LUONG_AO, capNhat: null }));
  assert.deepEqual([moi.coChe.length, moi.chepTu, moi.posGaMycosCu], [8, {}, []]);
  assert.equal(docCaiDat('{"coChe":[{"id":"sale"}]}').coChe.length, 0);
  assert.equal(docCaiDat('không phải json').coChe.length, 0);
});

void test('gán tay cũ: mã cơ chế đã bỏ thì bỏ qua (người đó theo gợi ý), mã mới giữ; lưu vẫn từ chối mã cũ', () => {
  assert.deepEqual(docGan(JSON.stringify({ 'u-a': 'sale-tn', 'u-b': 'cskh-ga', 'u-c': 'cskh-ga-mycos' })), { 'u-b': 'cskh-ga' });
  assert.equal(kiemGan({ 'u-a': 'sale-tn' }).gan, undefined);
});

void test('nhãn "chép từ" giữ qua lần Lưu chọn POS, chỉ mất ở cơ chế bị sửa bậc / KPI', async () => {
  const { raw, db } = world();
  try {
    raw.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?)').run(LUONG_CO_CHE_KEY, JSON.stringify(LUONG_AO_BAN_CU), NOW);
    const truoc = docCaiDat(JSON.stringify(LUONG_AO_BAN_CU));
    assert.equal(Object.keys(truoc.chepTu).length, 8);
    // Lần Lưu đầu chỉ để chọn POS dự án: số y nguyên nên giữ đủ 8 nhãn.
    await saveLuongSettings(db, { caiDat: { coChe: truoc.coChe, posDuAn: LUONG_AO.posDuAn } }, 'test', NOW);
    const sau1 = (await hoaHongReport(db, THANG, TODAY)).chepTu;
    assert.deepEqual(sau1, truoc.chepTu);
    // Sửa KPI của CSKH Gà, sửa bậc của Sale Lợn: chỉ hai cơ chế đó mất nhãn.
    const coChe = truoc.coChe.map((c) => c.id === 'cskh-ga' ? { ...c, kpi: c.kpi + 1_000_000 } : c.id === 'sale-lon' ? { ...c, bac: c.bac.slice(0, -1) } : c);
    await saveLuongSettings(db, { caiDat: { coChe, posDuAn: LUONG_AO.posDuAn } }, 'test', NOW);
    const sau2 = (await hoaHongReport(db, THANG, TODAY)).chepTu;
    assert.deepEqual(Object.keys(sau2).sort(), Object.keys(truoc.chepTu).filter((k) => k !== 'cskh-ga' && k !== 'sale-lon').sort());
    // Đã mất thì không quay lại dù số trùng lại bản chép.
    await saveLuongSettings(db, { caiDat: { coChe: truoc.coChe, posDuAn: LUONG_AO.posDuAn } }, 'test', NOW);
    assert.equal((await hoaHongReport(db, THANG, TODAY)).chepTu['cskh-ga'], undefined);
  } finally { raw.close(); }
});

void test('lưu xong thì bản lưu là dạng mới, chỉ còn nhãn "chép từ" ở cơ chế chưa đổi số', async () => {
  const { raw, db } = world();
  try {
    raw.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?)').run(LUONG_CO_CHE_KEY, JSON.stringify(LUONG_AO_BAN_CU), NOW);
    const truoc = await hoaHongReport(db, THANG, TODAY);
    assert.equal(Object.keys(truoc.chepTu).length, 8);
    // Chưa chọn POS cho dự án nào: mọi người chưa xếp, không ai được tính hoa hồng theo đoán.
    assert.ok(truoc.rows.every((r) => r.coChe === null && r.tong === 0));
    assert.equal(truoc.chuaXep.nguoi, truoc.rows.length);
    assert.equal(JSON.parse(raw.prepare('SELECT value FROM app_settings WHERE key=?').get(LUONG_CO_CHE_KEY)!.value as string).posDuAn, undefined, 'đọc không ghi lại');
    await saveLuongSettings(db, { caiDat: LUONG_AO }, 'test', NOW);
    const saved = JSON.parse(raw.prepare('SELECT value FROM app_settings WHERE key=?').get(LUONG_CO_CHE_KEY)!.value as string) as Record<string, unknown>;
    assert.deepEqual(Object.keys(saved).sort(), ['capNhat', 'chepTu', 'coChe', 'posDuAn']);
    // LUONG_AO giữ nguyên số bản chép ở Sale Mycos, CSKH Mycos, CSKH Gà, CSKH Lợn; các cơ chế còn lại đã đổi số nên mất nhãn.
    assert.deepEqual(Object.keys((await hoaHongReport(db, THANG, TODAY)).chepTu).sort(), ['cskh-ga', 'cskh-lon', 'cskh-mycos', 'sale-mycos']);
  } finally { raw.close(); }
});

void test('chưa có cài đặt: không tính gì, báo chưa nhập bậc', async () => {
  const { raw, db } = world();
  try {
    const r = await hoaHongReport(db, THANG, TODAY);
    assert.equal(r.chuaCaiDat, true);
    assert.deepEqual(r.rows, []);
    assert.equal(r.tong.tong, 0);
    assert.equal(r.theoCoChe.length, 8);
  } finally { raw.close(); }
});

void test('bảng tháng: xếp theo dự án có doanh số lớn nhất, người chưa xếp ghi chưa tính, tổng = hoa hồng + thưởng, tổng theo cơ chế', async () => {
  const { raw, db } = world();
  try {
    await saveLuongSettings(db, { caiDat: LUONG_AO }, 'test', NOW);
    const r = await hoaHongReport(db, THANG, TODAY);
    assert.equal(r.chuaCaiDat, false);
    const by = new Map(r.rows.map((x) => [x.id, x]));
    assert.equal(by.has('u-em'), false, 'không hậu tố SALE / CSKH');
    assert.deepEqual([...by.keys()].sort(), ['u-an', 'u-binh', 'u-cuc', 'u-dung', 'u-giang']);
    assert.equal(by.get('u-an')!.doanhSo, 100 * TR, 'cộng 2 POS, không lấy tháng trước');
    assert.deepEqual(by.get('u-an')!.theoPos.map((p) => p.posId), ['bio-nano', 'megaroot']);
    // Bỏ luật văn phòng: Bình (Sale TN) cũng theo dự án như mọi người.
    assert.deepEqual(['u-an', 'u-binh', 'u-cuc', 'u-dung', 'u-giang'].map((id) => by.get(id)!.coChe), ['sale-ga', 'sale-ga', 'cskh-thuy-san', 'cskh-ga', null]);
    assert.deepEqual([by.get('u-an')!.lyDoGoiY, by.get('u-an')!.duAnGoiY], ['du-an-lon-nhat', 'ga']);
    assert.deepEqual(by.get('u-an')!.theoDuAn, [{ duAn: 'ga', doanhSo: 60 * TR }], 'megaroot không thuộc dự án nào');
    // An: toàn bộ 100tr (cả phần megaroot) theo bậc Sale Gà ảo [80tr,150tr) 1,5%.
    assert.deepEqual([by.get('u-an')!.hoaHong, by.get('u-an')!.thuong, by.get('u-an')!.tong], [1_500_000, 0, 1_500_000]);
    // Cúc: CSKH Thủy sản ảo "trên 80tr" 2,5% + 500k. Dũng: CSKH Gà ảo [50tr,100tr) 2%.
    assert.deepEqual([by.get('u-cuc')!.hoaHong, by.get('u-cuc')!.thuong, by.get('u-cuc')!.tong], [3_000_000, 500_000, 3_500_000]);
    assert.equal(by.get('u-dung')!.tong, Math.round(85 * TR * 0.02));
    // Giang: POS chính megaroot ngoài 4 dự án → chưa xếp, chưa tính.
    const g = by.get('u-giang')!;
    assert.deepEqual([g.coChe, g.goiY, g.lyDoGoiY, g.coCaiDat, g.tong, g.posChinh], [null, null, 'chua-xep', false, 0, 'megaroot']);
    for (const x of r.rows) assert.equal(x.tong, x.hoaHong + x.thuong);
    assert.equal(r.tong.doanhSo, 425 * TR);
    assert.equal(r.tong.tong, r.rows.reduce((s, x) => s + x.tong, 0));
    assert.equal(r.tong.tong, r.tong.hoaHong + r.tong.thuong);
    assert.equal(r.tinhDenLuc, '2026-11-30T02:55:00Z', 'giờ đồng bộ cũ nhất');
    assert.deepEqual(r.theoCoChe.map((c) => c.id), [...MA_CO_CHE]);
    const saleGa = r.theoCoChe.find((c) => c.id === 'sale-ga')!;
    assert.deepEqual([saleGa.ten, saleGa.nguoi, saleGa.doanhSo, saleGa.tong], ['Sale Gà', 2, 170 * TR, by.get('u-an')!.tong + by.get('u-binh')!.tong]);
    assert.deepEqual([r.chuaXep.nguoi, r.chuaXep.doanhSo, r.chuaXep.tong], [1, 50 * TR, 0]);
    assert.equal(r.theoCoChe.reduce((s, x) => s + x.nguoi, 0) + r.chuaXep.nguoi, r.rows.length);
    assert.equal(r.theoCoChe.reduce((s, x) => s + x.tong, 0), r.tong.tong);
  } finally { raw.close(); }
});

void test('lương một tháng luôn cộng mọi POS: API không nhận bộ lọc POS', async () => {
  const { raw, db } = world();
  const route = await import('../app/api/luong/hoa-hong/route');
  try {
    await saveLuongSettings(db, { caiDat: LUONG_AO }, 'test', NOW);
    await loginAs(raw, 'owner');
    const goi = async (q: string) => (await (await route.GET(new Request(`https://x/api/luong/hoa-hong?month=${THANG}${q}`))).json() as { tong: unknown; rows: unknown[] });
    const [du, motPos] = [await goi(''), await goi('&posIds=megaroot')];
    assert.deepEqual(motPos.tong, du.tong);
    assert.deepEqual(motPos.rows, du.rows);
  } finally { logout(); raw.close(); }
});

void test('gán tay ghi đè gợi ý (kể cả người chưa xếp); thử việc theo ngày vào làm sửa tay; cơ chế chưa có bậc thì 0', async () => {
  const { raw, db } = world();
  try {
    await saveLuongSettings(db, { caiDat: { ...LUONG_AO, coChe: LUONG_AO.coChe.filter((c) => c.id !== 'cskh-ga') }, gan: { 'u-an': 'sale-lon', 'u-giang': 'sale-mycos' } }, 'test', NOW);
    raw.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?)').run(PEOPLE_META_KEY, JSON.stringify({ 'u-binh': { joinedAt: '2026-11-05' } }), NOW);
    const r = await hoaHongReport(db, THANG, TODAY);
    const by = new Map(r.rows.map((x) => [x.id, x]));
    assert.deepEqual([by.get('u-an')!.coChe, by.get('u-an')!.goiY, by.get('u-an')!.ganTay], ['sale-lon', 'sale-ga', true]);
    // Giang chưa xếp nhưng gán tay Sale Mycos: 50tr dưới bậc đầu ảo 80tr → 0, nhưng đã có cơ chế.
    assert.deepEqual([by.get('u-giang')!.coChe, by.get('u-giang')!.goiY, by.get('u-giang')!.coCaiDat], ['sale-mycos', null, true]);
    assert.equal(r.chuaXep.nguoi, 0);
    // Bình vào làm 05/11: thử việc tháng 1; 70tr đạt mốc thử việc ảo 40tr (1%), chưa đủ bậc chính thức 80tr.
    assert.deepEqual([by.get('u-binh')!.giaiDoan, by.get('u-binh')!.chuaRoNgayVao, by.get('u-binh')!.theoThuViec, by.get('u-binh')!.phanTram], ['thu-viec-1', false, true, 1]);
    assert.deepEqual([by.get('u-an')!.chuaRoNgayVao, by.get('u-an')!.giaiDoan], [true, 'chinh-thuc']);
    assert.deepEqual([by.get('u-dung')!.coCaiDat, by.get('u-dung')!.tong], [false, 0]);
  } finally { raw.close(); }
});

void test('dự án có doanh số lớn nhất (cộng nhiều POS của dự án), xét mọi POS', async () => {
  const { raw, db } = world();
  try {
    await saveLuongSettings(db, { caiDat: { ...LUONG_AO, posDuAn: { ...LUONG_AO.posDuAn, lon: ['megaroot', 'sieu-vo-gao'] } } }, 'test', NOW);
    const run = (sql: string, ...a: (string | number)[]) => raw.prepare(sql).run(...a);
    // Hạnh: Thủy sản 30tr ở một POS; Lợn 20tr + 20tr ở hai POS → Lợn (40tr) dù POS lớn nhất thuộc Thủy sản.
    for (const p of ['thuy-san', 'megaroot']) run('INSERT INTO pos_users (id,pos_id,user_id,name,is_active,fetched_at) VALUES (?,?,?,?,1,?)', `${p}:u-hanh`, p, 'u-hanh', 'Hạnh CSKH', NOW);
    run('INSERT INTO stats_daily (id,pos_id,day,seller_id,received_net,received_orders,orders,updated_at) VALUES (?,?,?,?,?,?,?,?)', 'ts:hanh', 'thuy-san', '2026-11-04', 'u-hanh', 30 * TR, 3, 3, NOW);
    run('INSERT INTO stats_daily (id,pos_id,day,seller_id,received_net,received_orders,orders,updated_at) VALUES (?,?,?,?,?,?,?,?)', 'mr:hanh', 'megaroot', '2026-11-04', 'u-hanh', 20 * TR, 2, 2, NOW);
    run('INSERT INTO pos_users (id,pos_id,user_id,name,is_active,fetched_at) VALUES (?,?,?,?,1,?)', 'sieu-vo-gao:u-hanh', 'sieu-vo-gao', 'u-hanh', 'Hạnh CSKH', NOW);
    run('INSERT INTO stats_daily (id,pos_id,day,seller_id,received_net,received_orders,orders,updated_at) VALUES (?,?,?,?,?,?,?,?)', 'sv:hanh', 'sieu-vo-gao', '2026-11-05', 'u-hanh', 20 * TR, 2, 2, NOW);
    const h = (await hoaHongReport(db, THANG, TODAY)).rows.find((x) => x.id === 'u-hanh')!;
    assert.deepEqual([h.posChinh, h.coChe, h.doanhSo], ['thuy-san', 'cskh-lon', 70 * TR]);
    assert.deepEqual(h.theoDuAn, [{ duAn: 'lon', doanhSo: 40 * TR }, { duAn: 'thuy-san', doanhSo: 30 * TR }]);
  } finally { raw.close(); }
});

void test('bảng tính sẵn chưa dựng xong theo ngày tạo đơn: không đọc đơn gốc, báo chưa sẵn sàng', async () => {
  const { raw, db } = world();
  try {
    await saveLuongSettings(db, { caiDat: LUONG_AO }, 'test', NOW);
    raw.prepare('DELETE FROM app_settings WHERE key=?').run(SEGMENT_READY_KEY);
    resetSegmentReadyMemo();
    const r = await hoaHongReport(db, THANG, TODAY);
    assert.equal(r.chuaSanSang, true);
    assert.deepEqual(r.rows, []);
  } finally { resetSegmentReadyMemo(); raw.close(); }
});

void test('quyền: chỉ chủ hệ thống; người khác nhận 403 ở cả hai API, cổng scopeApi cũng chặn', async () => {
  const { raw, db } = world();
  const hoaHong = await import('../app/api/luong/hoa-hong/route');
  const caiDat = await import('../app/api/luong/cai-dat/route');
  const put = (body: unknown) => caiDat.PUT(new Request('https://x/api/luong/cai-dat', { method: 'PUT', body: JSON.stringify(body) }));
  try {
    for (const role of ['director', 'lead', 'staff'] as const) {
      await loginAs(raw, role, { views: ['overview', 'sale-overview', 'cskh-overview'] });
      assert.equal((await hoaHong.GET(new Request(`https://x/api/luong/hoa-hong?month=${THANG}`))).status, 403, role);
      assert.equal((await caiDat.GET()).status, 403, role);
      assert.equal((await put({ sua: { loai: 'nguoi', id: 'u-an', dat: { luongCoBan: 1 } }, thang: THANG })).status, 403, role);
      assert.equal((await caiDat.POST(new Request('https://x/api/luong/cai-dat', { method: 'POST', body: JSON.stringify({ action: 'hoan-tac', thang: THANG }) }))).status, 403, role);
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
    const sai = async (body: unknown, vi: string) => assert.equal((await put(body)).status, 400, vi);
    await sai({}, 'rỗng');
    await sai({ caiDat: LUONG_AO, gan: { 'u-an': 'sale-lon' } }, 'đường lưu cả bản cũ đã bỏ');
    await sai({ sua: { loai: 'nguoi', id: 'u-an', dat: { coChe: 'sale-tn' } }, thang: THANG }, 'mã nhóm cũ');
    await sai({ sua: { loai: 'nguoi', id: 'u-an', dat: { phanTram: 101 } }, thang: THANG }, 'phần trăm quá 100');
    await sai({ sua: { loai: 'pos', pos: 'pos-la', duAn: 'ga' }, thang: THANG }, 'POS lạ');
    await sai({ sua: { loai: 'nguoi', id: 'u-an', dat: { luongCoBan: 1 } }, thang: '2099-01' }, 'tháng chưa tới');
    await saveLuongSettings(db, { caiDat: LUONG_AO }, 'test', NOW);
    const ok = await put({ sua: { loai: 'nguoi', id: 'u-an', dat: { luongCoBan: 7_654_321 } }, thang: THANG, nhom: 'sale-ga' });
    assert.equal(ok.status, 200);
    assert.ok(!decodeURIComponent(ok.headers.get('x-audit') ?? '').match(/\d{5,}|7[.,]654/), 'nhật ký chung không ghi tiền');
    const b = await ok.json() as { chu: string; coLui: boolean; lichSu: { chu: string; boi: string }[]; baoCao: { rows: { id: string; coBan: { tien: number }; tongLuong: number; tong: number }[] } };
    const an = b.baoCao.rows.find((x) => x.id === 'u-an')!;
    assert.deepEqual([an.coBan.tien, an.tongLuong - an.tong], [7_654_321, 7_654_321], 'trả ngay bảng đã tính lại');
    assert.match(b.lichSu[0].chu, /An SALE: lương cơ bản 0 thành 7\.654\.321/);
    assert.ok(b.lichSu[0].boi && b.coLui);
    const lui = await (await caiDat.POST(new Request('https://x/api/luong/cai-dat', { method: 'POST', body: JSON.stringify({ action: 'hoan-tac', thang: THANG }) }))).json() as typeof b;
    assert.equal(lui.baoCao.rows.find((x) => x.id === 'u-an')!.coBan.tien, 0);
    assert.equal(lui.coLui, false);
  } finally { logout(); raw.close(); }
});

void test('mục Lương trên menu chỉ chủ hệ thống thấy, kể cả khi cấp tay cho vai trò khác', () => {
  assert.ok(OWNER_VIEWS.includes('luong'));
  assert.equal(canView(parseAccess({ role: 'owner' }), 'luong'), true);
  for (const role of ['director', 'lead', 'staff', 'mentor'] as const) assert.equal(canView(parseAccess({ role, views_json: JSON.stringify(['luong', 'overview']) }), 'luong'), false, role);
});

void test('đối chiếu Tổng quan: doanh số người đang làm = DT đã nhận của Sale + CSKH cùng tháng, mọi POS (thế giới demo 8 ngày)', async () => {
  resetSegmentReadyMemo();
  // 8 ngày đơn, "bây giờ" là 4 ngày sau ngày cuối: đủ thời gian để có đơn Đã nhận.
  const days = Array.from({ length: 8 }, (_, i) => `2026-10-${String(i + 1).padStart(2, '0')}`);
  const { raw, db } = await demoWorld(days, Date.parse('2026-10-12T05:00:00Z'));
  try {
    raw.prepare('INSERT INTO app_settings(key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(SEGMENT_READY_KEY, SEGMENT_READY_VALUE, NOW);
    resetSegmentReadyMemo();
    await saveLuongSettings(db, { caiDat: LUONG_AO }, 'test', NOW);
    {
      const pos: string[] = [];
      const r = await hoaHongReport(db, '2026-10', '2026-10-12');
      const [sale, cskh] = await Promise.all((['sale', 'cskh'] as const).map((team) => overviewReport({ posIds: pos, start: '2026-10-01', end: '2026-10-31', team })));
      const label = 'mọi POS';
      assert.ok(r.tong.doanhSo > 0, `có doanh số · ${label}`);
      // Tổng quan bỏ người đã nghỉ; bảng Lương giữ họ (còn nợ hoa hồng) và gắn "đã nghỉ": so phần người đang làm.
      const dangLam = r.rows.filter((x) => !x.daNghi).reduce((s, x) => s + x.doanhSo, 0);
      assert.equal(dangLam, sale.current.total.receivedNet + cskh.current.total.receivedNet, label);
      assert.equal(r.tong.doanhSo, dangLam + r.rows.filter((x) => x.daNghi).reduce((s, x) => s + x.doanhSo, 0));
      // Đổi cách xếp cơ chế không làm mất người: mỗi người ở đúng một cơ chế hoặc nhóm chưa xếp.
      assert.equal(r.theoCoChe.reduce((s, x) => s + x.nguoi, 0) + r.chuaXep.nguoi, r.rows.length, label);
    }
  } finally { resetSegmentReadyMemo(); raw.close(); }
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
    const r = await hoaHongReport(db, THANG, TODAY);
    const by = new Map(r.rows.map((x) => [x.id, x]));
    assert.deepEqual([by.get('u-hoa')?.daNghi, by.get('u-hoa')?.boPhan, by.get('u-hoa')?.doanhSo, by.get('u-hoa')?.coChe], [true, 'sale', 90 * TR, 'sale-ga']);
    assert.equal(by.get('u-hoa')!.tong, by.get('u-hoa')!.hoaHong + by.get('u-hoa')!.thuong);
    assert.ok(by.get('u-hoa')!.tong > 0, 'vẫn có hoa hồng');
    assert.equal(by.has('u-ich'), false);
    assert.equal(by.has('u-kho'), false);
    assert.equal(by.get('u-an')!.daNghi, false);
  } finally { raw.close(); }
});
