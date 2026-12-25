// App iPhone đọc JSON theo kiểu khai sẵn: sai kiểu MỘT ô là app bỏ cả kết quả và báo "Dữ liệu máy chủ trả về chưa đúng định dạng" (25/12/2026: ô "Doanh thu công ty", tab Vận đơn,
// đổi ảnh đại diện). Mỗi bài dưới đây gọi đúng như app gọi rồi so với kiểu khai trong mã app. Đổi tên hay kiểu một ô ở đây là hỏng các bản app đã cài trên máy anh em: thêm ô mới
// thì được, đổi ô cũ thì không. Toàn bộ số và tên là ảo.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GET as getHoSo, POST as postHoSo } from '../app/api/app/ca-nhan/route';
import { GET as getDonThe } from '../app/api/app/don-the/route';
import { GET as getKhachTim } from '../app/api/app/khach-tim/route';
import { GET as getCalls } from '../app/api/reports/calls/route';
import { GET as getCare } from '../app/api/reports/care/route';
import { choKyDaiChoApp } from '../lib/ops/long-response';
import { rawJsonStatement } from '../lib/pancake/raw-json';
import { rawOrdersPage } from '../lib/pancake/raw-orders';
import { buildVanDonS3Bundle, dailyMatrix, xoaVanDonS3San } from '../lib/reports/app-s2-s3';
import { checkCustomerFindRateDetail, findCustomersAndOrders, loadAppCustomerDetail, MAX_SEARCHES_PER_MINUTE, resetCustomerFindRateForTest } from '../lib/reports/customer-find';
import { customerDetail } from '../lib/reports/customer-report';
import { mktOrders } from '../lib/reports/mkt-orders';
import { loadAppOrderDetail, type OrderViewer } from '../lib/reports/order-access';
import { POS } from '../lib/shared/report-model';
import { addDays, todayVn, vnRangeUtc } from '../lib/shared/report-time';
import { recruitGet } from '../lib/teams/recruit-api';
import { demoWorld, emptyDb } from './support/d1-sqlite';
import { loginAs, logout } from './support/session';

/** Kiểu khai trong app: 'chu' String, 'so' Double, 'bool' Bool; thêm '?' là được thiếu hoặc null; [x] là danh sách. */
type Mau = 'chu' | 'chu?' | 'so' | 'so?' | 'bool' | readonly [Mau] | { readonly [o: string]: Mau };
/** Các ô app sẽ đọc hỏng, theo đúng luật của JSONDecoder: thiếu ô bắt buộc, hoặc có mà sai kiểu. */
function lech(v: unknown, mau: Mau, cho = '$'): string[] {
  if (typeof mau === 'string') {
    if (mau.endsWith('?') && (v === undefined || v === null)) return [];
    const kieu = { chu: 'string', so: 'number', bool: 'boolean' }[mau.replace('?', '') as 'chu' | 'so' | 'bool'];
    return typeof v === kieu ? [] : [`${cho}: cần ${mau}, nhận ${v === null ? 'null' : typeof v}`];
  }
  if (Array.isArray(mau)) return Array.isArray(v) ? v.flatMap((x, i) => lech(x, (mau as readonly [Mau])[0], `${cho}[${i}]`)) : [`${cho}: cần danh sách`];
  if (!v || typeof v !== 'object' || Array.isArray(v)) return [`${cho}: cần một nhóm ô`];
  return Object.entries(mau).flatMap(([o, m]) => lech((v as Record<string, unknown>)[o], m as Mau, `${cho}.${o}`));
}
const dung = (v: unknown, mau: Mau) => assert.deepEqual(lech(JSON.parse(JSON.stringify(v)), mau), []);
const APP = { 'X-Megatech-Client': 'ios' };

// VanDonTabView.swift: ShipDayMatrixRow, ShipByDayMatrix, ShipPosRow, ShipByPos, VanDonS3Bundle.
const NGAY: Mau = { day: 'chu', vtp: 'so', spx: 'so', jnt: 'so', ghn: 'so', ghtk: 'so', other: 'so', total: 'so', net: 'so' };
const THEO_NGAY: Mau = { rows: [NGAY], total: NGAY };
const DU_AN: Mau = { name: 'chu', sale: 'so', cskh: 'so', other: 'so', total: 'so', net: 'so' };
const GOI_VAN_DON: Mau = {
  today: 'chu', monthStart: 'chu', luc: 'chu?', period: { start: 'chu', end: 'chu' },
  monthByPos: { rows: [DU_AN], total: DU_AN, other: [{ label: 'chu', orders: 'so', people: [{ name: 'chu', orders: 'so' }] }] },
  monthByDay: THEO_NGAY, periodByDay: THEO_NGAY,
  saleMonth: { packed: 'so', returned: 'so', cancelled: 'so' }, otherPartners: [{ name: 'chu', orders: 'so' }],
};
// Tên cửa hàng app bản 25 trở về trước dò được (DashboardView.swift PosBreakdown.names), viết thường như Pos.swift so.
const TEN_APP_25: Record<string, string> = { 'sieu-vo-gao': 'siêu vô gạo', 'mgt-apex': 'mgt - apex', 'thuy-san': 'thủy sản megatech', 'bio-nano': 'bio nano', megaroot: 'megaroot', oxytetra: 'oxytetra - megatech' };

void test('tab Vận đơn: gói số đúng kiểu app đọc, chạm một dự án vẫn ra đúng cửa hàng đó', async () => {
  const today = '2026-10-12', monthStart = '2026-10-01';
  const { raw, db } = await demoWorld(Array.from({ length: 12 }, (_, i) => addDays(monthStart, i)), Date.parse('2026-10-12T09:00:00Z'));
  raw.exec("UPDATE raw_pos_orders SET first_sent_at=COALESCE(first_sent_at,created_at),status_code=3 WHERE status_code NOT IN (6,7)");
  xoaVanDonS3San(db);
  const goi = await buildVanDonS3Bundle(db, POS.map((p) => p.id), today, monthStart, today, today);
  dung(goi, GOI_VAN_DON);
  assert.ok(goi.monthByDay.rows.length > 3 && goi.monthByPos.rows.length > 3, 'dữ liệu thử có đủ ngày và cửa hàng');
  for (const r of goi.monthByPos.rows) {
    assert.ok(POS.some((p) => p.id === r.posId), r.posId);
    if (TEN_APP_25[r.posId]) assert.equal(r.name.toLowerCase(), TEN_APP_25[r.posId]);
    else assert.equal(r.name, POS.find((p) => p.id === r.posId)!.name);
  }
  // Kỳ chưa có đơn nào: vẫn đủ hai ô, không phải null hay danh sách rỗng.
  dung(dailyMatrix([]), THEO_NGAY);
  raw.close();
});

// API.swift: MyProfilePhase1, ProfileActionResult.
const HO_SO: Mau = {
  userId: 'chu', immutableName: 'chu', displayName: 'chu', employeeCode: 'chu?', role: 'chu', roleLabel: 'chu', department: 'chu', teamName: 'chu?', mentorName: 'chu?', leaderName: 'chu?',
  posNames: ['chu'], email: 'chu', phone: 'chu?', avatarDataUrl: 'chu?',
};
void test('Trang cá nhân trên app: đổi ảnh, xoá ảnh, xin đổi số điện thoại đều lưu được và app đọc được câu trả lời', async () => {
  const { raw } = emptyDb({});
  try {
    await loginAs(raw, 'staff', { views: ['overview'], posIds: [POS[0].id] });
    const gui = async (body: unknown) => {
      const r = await postHoSo(new Request('http://local/api/app/ca-nhan', { method: 'POST', headers: { ...APP, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }));
      return { status: r.status, d: await r.json() as { ok: boolean; error?: string; avatarDataUrl: string | null; profile: { avatarDataUrl: string | null; pendingRequest: { phone: string | null } | null } } };
    };
    dung(await (await getHoSo()).json(), HO_SO);
    const anh = 'data:image/jpeg;base64,QUJD';
    // Đúng thân mà app gửi (API.swift saveAvatar, requestContactChange).
    const luu = await gui({ action: 'avatar', avatarDataUrl: anh });
    assert.equal(luu.status, 200, luu.d.error); dung(luu.d, { ok: 'bool', message: 'chu?', profile: HO_SO }); assert.deepEqual([luu.d.ok, luu.d.profile.avatarDataUrl], [true, anh]);
    const xoa = await gui({ action: 'avatar', avatarDataUrl: null });
    assert.deepEqual([xoa.status, xoa.d.profile.avatarDataUrl], [200, null]);
    const xin = await gui({ action: 'request_contact_change', phone: '0900000123' });
    assert.equal(xin.status, 200, xin.d.error); assert.equal(xin.d.profile.pendingRequest?.phone, '0900000123');
    dung(xin.d.profile.pendingRequest, { phone: 'chu?', email: 'chu?', requestedAt: 'chu', status: 'chu' });
    // Cách gọi cũ (kind, hồ sơ ở ngay gốc) vẫn chạy.
    const cu = await gui({ kind: 'avatar', avatarDataUrl: anh }); assert.deepEqual([cu.status, cu.d.avatarDataUrl], [200, anh]);
    const lac = await gui({ action: 'gi-do' }); assert.equal(lac.status, 400); dung(lac.d, { error: 'chu' });
  } finally { logout(); raw.close(); }
});

void test('kỳ dài hơn 62 ngày: hỏi lại giúp app tới khi có số, quá lâu thì nói rõ là đang tính', async () => {
  const dangTinh = () => Response.json({ longJob: { state: 'running', waitedMs: 1, ahead: 0 } }, { status: 202, headers: { 'x-thp-long': '1' } });
  let lan = 0;
  const co = await choKyDaiChoApp(dangTinh(), async () => (++lan < 3 ? dangTinh() : Response.json({ so: 1 })), 1000, 5);
  assert.deepEqual([co.status, await co.json(), lan], [200, { so: 1 }, 3]);
  const chua = await choKyDaiChoApp(dangTinh(), async () => dangTinh(), 30, 5);
  // 409: app hiện nguyên câu này; 5xx thì app đổi thành "Máy chủ chậm", 202 thì app đọc hỏng.
  assert.equal(chua.status, 409); assert.match((await chua.json() as { error: string }).error, /đang tính/);
  assert.equal(chua.headers.get('x-thp-long'), null, 'không còn dấu "đang tính" để trình duyệt hay bộ nhớ đệm hiểu nhầm');
  const loi = await choKyDaiChoApp(dangTinh(), async () => Response.json({ error: 'x' }, { status: 500 }), 1000, 5);
  assert.equal(loi.status, 500, 'lỗi thật thì trả nguyên');
  const ngay = Response.json({ so: 2 });
  assert.equal(await choKyDaiChoApp(ngay, async () => { throw new Error('không được gọi'); }), ngay);
});

void test('Mentor chưa được gán team mở app: báo rõ chưa được xem, không hiện "0 cuộc gọi"; trang Team của tôi trên web giữ nguyên', async () => {
  const { raw } = emptyDb({});
  try {
    await loginAs(raw, 'mentor', { team: 'cskh', posIds: [POS[0].id] });
    const ngay = todayVn(), q = `start=${ngay}&end=${ngay}`;
    for (const [duong, get] of [['calls', getCalls], ['care', getCare]] as const) {
      const app = await get(new Request(`http://local/api/reports/${duong}?${q}`, { headers: APP }));
      assert.equal(app.status, 403, duong); dung(await app.json(), { error: 'chu' });
      const web = await get(new Request(`http://local/api/reports/${duong}?${q}&mentorView=1`));
      assert.equal(web.status, 200, duong); assert.ok(Array.isArray((await web.json() as { staff: unknown }).staff));
    }
  } finally { logout(); raw.close(); }
});

void test('Tuyển dụng, tìm đơn, hồ sơ khách: ô nào app cần thì có, đúng kiểu', async () => {
  const { raw, db } = emptyDb({ AUTH_SECRET: 'khoa-thu-kieu-app-chi-dung-cho-bai-kiem-1' }), nay = `${todayVn()}T03:00:00`, pos = POS[0].id;
  try {
    raw.prepare("INSERT INTO recruit_candidates (id,file_id,file_name,tab,row_num,name,status,data_json,first_seen_at,updated_at) VALUES ('uv1','f','Tệp thử','Sale',2,'Ứng viên Ảo','new','{}',?,?)").run(nay, nay);
    raw.prepare("INSERT INTO recruit_events (candidate_id,kind,changes_json,created_at) VALUES ('uv1','update',?,?)").run(JSON.stringify([{ col: 'Lịch PV', from: '', to: '12/10' }]), nay);
    const uv = await (await recruitGet(new Request('http://local/api/recruit/candidates?id=uv1'))).json() as { events: { changes: { field: string; col: string }[] }[] };
    dung(uv.events, [{ id: 'so', kind: 'chu', createdAt: 'chu', changes: [{ field: 'chu?', from: 'chu?', to: 'chu?' }] }]);
    assert.deepEqual(uv.events[0].changes.map((c) => [c.field, c.col]), [['Lịch PV', 'Lịch PV']], 'app đọc field, web đọc col');

    const sdt = '0900000456';
    raw.prepare('INSERT INTO raw_pos_orders (id,source_order_id,pos_id,shop_id,phone,customer_name,status_code,current_total,created_at,updated_at,fetched_at) VALUES (?,?,?,?,?,?,3,100000,?,?,?)').run(`${pos}:777001`, '777001', pos, 'shop', sdt, 'Khách Ảo', nay, nay, nay);
    raw.prepare('INSERT INTO pos_customers (id,pos_id,customer_id,name,phone,fetched_at) VALUES (?,?,?,?,?,?)').run(`${pos}:KA`, pos, 'KA', 'Khách Ảo', sdt, nay);
    // Pancake ghi mã vận đơn là số; ghi chú khách có một cái đã xoá.
    const json = JSON.stringify({ partner: { partner_name: 'GHN', extend_code: 880011223344 }, customer: { notes: [{ message: 'Gọi lại sau 3 ngày' }, { message: 'Ghi nhầm khách', removed_at: '2026-12-01T00:00:00' }] } });
    await rawJsonStatement(db, `${pos}:777001`, json).run();
    const chu = await loginAs(raw, 'owner');
    const tim = await findCustomersAndOrders(db, { userId: chu, role: 'owner', posIds: null, team: 'all', views: null } as never, '777001');
    assert.equal(tim.orders.length, 1); dung(tim.orders, [{ id: 'chu', orderId: 'chu', posId: 'chu', trackingCode: 'chu?', carrierName: 'chu?', net: 'so' }]);
    assert.equal(tim.orders[0].trackingCode, '880011223344');
    // Ghi chú khách: app đọc bảng ghi chú đã đồng bộ, bỏ cái đã xoá, che số; trang web giữ như cũ.
    const gc = raw.prepare('INSERT INTO customer_notes (id,pos_id,customer_id,message,created_at,fetched_at,removed_at) VALUES (?,?,?,?,?,?,?)');
    gc.run('g1', pos, 'KA', 'Gọi lại sau 3 ngày', '2026-12-01T00:00:00', nay, null); gc.run('g2', pos, 'KA', 'Ghi nhầm khách', '2026-12-02T00:00:00', nay, nay); gc.run('g3', pos, 'KA', 'Số người nhà 0900000999', '2026-12-03T00:00:00', nay, null);
    const app = await loadAppCustomerDetail(db, { userId: chu, role: 'owner', posIds: null, team: 'all', views: null } as never, { posId: pos, phone: sdt });
    assert.equal(app.status, 200);
    const ghi = (app.body as unknown as { profile: { notes: string[] } }).profile.notes;
    assert.equal(ghi.length, 2); assert.equal(ghi[1], 'Gọi lại sau 3 ngày'); assert.ok(!ghi[0].includes('0900000999'));
    assert.deepEqual((await customerDetail(pos, sdt)).profile?.notes, []);
  } finally { logout(); raw.close(); }
});

// API.swift: OrderDetail (các ô bắt buộc và bảy ô thêm 25/12/2026).
const CHI_TIET_DON: Mau = {
  id: 'chu', orderId: 'chu', posId: 'chu', posName: 'chu', statusName: 'chu', subStatus: 'so?', sellerAssignedAt: 'chu?', warehouse: 'chu?', receiver: 'chu?', address: 'chu?', returnedReason: 'chu?',
  pancakeUrl: 'chu?', items: [{ name: 'chu' }], history: [{ at: 'chu?' }], calls: [{ id: 'chu' }],
};
void test('Chi tiết đơn trên app: có kho, địa chỉ nhận, lý do hoàn, giờ chia, link Pancake như web; số điện thoại lẫn trong chữ vẫn che', async () => {
  const { raw, db } = emptyDb({ AUTH_SECRET: 'khoa-thu-kieu-app-chi-dung-cho-bai-kiem-1' }), nay = `${todayVn()}T03:00:00`, pos = POS[0].id;
  raw.prepare('INSERT INTO pos_shops (id,shop_id,name) VALUES (?,?,?)').run(pos, '4455', 'Cửa hàng ảo');
  const don = raw.prepare('INSERT INTO raw_pos_orders (id,source_order_id,pos_id,shop_id,phone,customer_name,status_code,sub_status,seller_assigned_at,current_total,created_at,updated_at,fetched_at) VALUES (?,?,?,?,?,?,5,?,?,100000,?,?,?)');
  don.run(`${pos}:888001`, '888001', pos, '4455', '0900000789', 'Khách Ảo', 2, nay, nay, nay, nay);
  don.run(`${pos}:888002`, '888002', pos, '4455', '0900000789', 'Khách Ảo', null, null, nay, nay, nay);
  await rawJsonStatement(db, `${pos}:888001`, JSON.stringify({
    warehouse_info: { name: 'Kho Ảo' }, returned_reason_name: 'Khách đổi ý', shipping_address: { full_name: 'Người Nhận Ảo', full_address: 'Thôn Ảo, gọi 0900000789 trước khi giao', province_name: 'Tỉnh Ảo' },
  })).run();
  const chu = { userId: 'u1', email: 'chu@demo.test', role: 'owner', posIds: null, team: 'all', views: null } as unknown as OrderViewer;
  const mo = async (pk: string) => { const r = await loadAppOrderDetail(db, chu, pk); assert.equal(r.kind, 'ok'); return (r as Extract<typeof r, { kind: 'ok' }>).data; };
  const d = await mo(`${pos}:888001`);
  dung(d, CHI_TIET_DON);
  assert.deepEqual([d.subStatus, d.sellerAssignedAt, d.warehouse, d.receiver, d.returnedReason, d.pancakeUrl], [2, nay, 'Kho Ảo', 'Người Nhận Ảo', 'Khách đổi ý', 'https://pos.pancake.vn/shop/4455/orders?order_id=888001']);
  assert.equal(d.address, 'Thôn Ảo, gọi •••789 trước khi giao');
  // SĐT của khách viết kiểu lạ trong tên, ghi chú, địa chỉ cũng che; số nhà, ngày tháng giữ nguyên.
  for (const viet of ['(090) 0000 789', '(+84) 900000789', '+84 (0) 900 000 789', '0084900000789', '0900 - 000 - 789', '0900,000,789', '0900/000/789', '900000789', '0900000789']) {
    raw.prepare('UPDATE raw_pos_orders SET note=?,customer_name=? WHERE id=?').run(`Gọi ${viet} nhé`, `Khách ${viet}`, `${pos}:888001`);
    const x = await mo(`${pos}:888001`);
    assert.deepEqual([x.note, x.customer], ['Gọi •••789 nhé', 'Khách •••789'], viet);
  }
  raw.prepare('UPDATE raw_pos_orders SET note=? WHERE id=?').run('Số nhà 84/12/34, giao 25/12/2026', `${pos}:888001`);
  assert.equal((await mo(`${pos}:888001`)).note, 'Số nhà 84/12/34, giao 25/12/2026');
  // Đơn không còn JSON gốc: các ô này trống, app không hỏng.
  const trong = await mo(`${pos}:888002`);
  dung(trong, CHI_TIET_DON); assert.deepEqual([trong.subStatus, trong.warehouse, trong.address, trong.returnedReason], [null, null, null, null]);
  raw.close();
});

void test('Bấm DT New của một marketer trên app: ra đúng các đơn tạo ra số đó; web không đổi', async () => {
  const ngay = Array.from({ length: 14 }, (_, i) => addDays('2026-10-01', i)), start = ngay[0], end = ngay[13];
  const { raw, db } = await demoWorld(ngay, Date.parse('2026-10-14T09:00:00Z'));
  const posIds = POS.map((p) => p.id), { startUtc, endUtc } = vnRangeUtc(start, end);
  // Vài đơn chốt sau kỳ, vài đơn đã chốt rồi huỷ: số DT New vẫn tính (theo ngày tạo, hủy trừ sau).
  const coMkt = raw.prepare("SELECT id FROM raw_pos_orders WHERE NULLIF(TRIM(marketer_id),'') IS NOT NULL AND first_confirmed_at IS NOT NULL AND status_code NOT IN (0,17,6,7) ORDER BY id").all() as { id: string }[];
  coMkt.filter((_, i) => i % 5 === 0).forEach((o) => raw.prepare("UPDATE raw_pos_orders SET first_confirmed_at='2026-10-20T03:00:00Z' WHERE id=?").run(o.id));
  coMkt.filter((_, i) => i % 7 === 0).forEach((o) => raw.prepare('UPDATE raw_pos_orders SET status_code=6 WHERE id=?').run(o.id));
  const hoi = async (them: string) => {
    const p = new URLSearchParams(`start=${start}&end=${end}&group=closed&basis=confirmed&withCarrier=1&${them}`), ra: string[] = [];
    for (let trang = 1, con = true; con; trang++) { const kq = await rawOrdersPage(p, posIds, trang, 100, start, end, 'closed', '', ''); ra.push(...kq.orders.map((o) => o.id)); con = kq.hasMore; }
    return ra.sort();
  };
  const nguoi = (raw.prepare("SELECT TRIM(marketer_id) AS id, COUNT(*) AS n FROM raw_pos_orders WHERE NULLIF(TRIM(marketer_id),'') IS NOT NULL GROUP BY 1 ORDER BY n DESC").all() as { id: string }[]).map((r) => r.id);
  let co = 0;
  for (const m of nguoi.slice(0, 4)) {
    const so = await mktOrders(db, { posIds, marketerIds: [m], kind: 'new', startUtc, endUtc, posName: (x) => x, status: String });
    const app = await hoi(`team=sale&marketerId=${encodeURIComponent(m)}&mkt=1`);
    assert.deepEqual(app, so.orders.map((o) => o.id).sort(), 'đúng các đơn của số DT New'); co += app.length;
  }
  assert.ok(co > 0, 'dữ liệu thử có đơn New của marketer');
  assert.deepEqual(await hoi(`team=cskh&marketerId=${encodeURIComponent(nguoi[0])}&mkt=1`), [], 'tài khoản chỉ xem CSKH: DT New không có đơn nào thuộc phạm vi');
  const cu = await hoi('team=sale'), khongMkt = await hoi(`team=sale&marketerId=${encodeURIComponent(nguoi[0])}`);
  assert.deepEqual(khongMkt, cu, 'không có mkt=1 thì đường này như cũ');
  raw.close();
});

void test('Gõ nhanh ở ô Tìm khách của app: lượt sau chờ đủ nhịp rồi vẫn ra kết quả, không báo "Tìm quá nhanh"; trần mỗi phút giữ nguyên', async () => {
  const { raw } = emptyDb({ AUTH_SECRET: 'khoa-thu-kieu-app-chi-dung-cho-bai-kiem-1' });
  try {
    resetCustomerFindRateForTest();
    const uid = await loginAs(raw, 'owner'), tim = (q: string) => getKhachTim(new Request(`http://local/api/app/khach-tim?q=${q}`, { headers: APP }));
    const luc = Date.now(), ra = await Promise.all(['kh', 'kha', 'khac'].map(tim));
    assert.deepEqual(ra.map((r) => r.status), [200, 200, 200]);
    assert.ok(Date.now() - luc >= 590, 'ba lượt vẫn cách nhau ít nhất 300 ms');
    for (const r of ra) dung(await r.json(), { customers: [{ name: 'chu' }], orders: [{ id: 'chu' }] });
    resetCustomerFindRateForTest();
    for (let i = 0; i < MAX_SEARCHES_PER_MINUTE; i++) checkCustomerFindRateDetail(uid, Date.now() - 50_000 + i * 400);
    const qua = await tim('khach'); assert.equal(qua.status, 429); dung(await qua.json(), { error: 'chu' });
  } finally { resetCustomerFindRateForTest(); logout(); raw.close(); }
});

void test('Thẻ đơn trong tin nhắn, người không được xem đơn: app nhận thẻ rút gọn với mã 200, web vẫn 403, nhật ký vẫn ghi bị chặn', async () => {
  const { raw } = emptyDb({ AUTH_SECRET: 'khoa-thu-kieu-app-chi-dung-cho-bai-kiem-1' }), nay = `${todayVn()}T03:00:00`, pos = POS[0].id;
  try {
    raw.prepare('INSERT INTO raw_pos_orders (id,source_order_id,pos_id,shop_id,phone,customer_name,status_code,seller_id,current_total,created_at,updated_at,fetched_at) VALUES (?,?,?,?,?,?,3,?,100000,?,?,?)').run(`${pos}:999001`, '999001', pos, 'shop', '0900000321', 'Khách Ảo', 'pos_khac', nay, nay, nay);
    await loginAs(raw, 'staff', { views: ['calls'], posIds: [pos], team: 'cskh' });
    const mo = (headers: Record<string, string>) => getDonThe(new Request(`http://local/api/app/don-the?id=${pos}:999001`, { headers }));
    const app = await mo(APP), web = await mo({});
    assert.deepEqual([app.status, web.status], [200, 403]);
    const [a, b] = [await app.json(), await web.json()]; assert.deepEqual(a, b, 'cùng một thẻ rút gọn');
    dung(a, { orderId: 'chu', posId: 'chu', authorized: 'bool', statusName: 'chu' }); assert.equal((a as { authorized: boolean }).authorized, false);
    assert.doesNotMatch(JSON.stringify(a), /0900000321|Khách Ảo/);
    assert.deepEqual((raw.prepare("SELECT status FROM audit_log WHERE action='order.denied'").all() as { status: number }[]).map((r) => r.status), [403, 403]);
  } finally { logout(); raw.close(); }
});
