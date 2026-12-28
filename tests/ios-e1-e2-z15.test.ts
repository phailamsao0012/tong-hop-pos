// Kiểm thử bảo mật & phân quyền cho E1 + E2 + E3 + Z15 (16/12/2026):
// 1. Phân quyền xem đơn 5 cấp bậc (Nhân viên / Mentor / Trưởng nhóm / Giám đốc / Chủ hệ thống), POS là lớp đầu tiên.
// 2. Một đường tìm khách & đơn duy nhất (/api/app/khach-tim) + Thẻ khách (/api/app/khach-the) + Thẻ đơn (/api/app/don-the).
// 3. Trang Cá nhân Pha 1: tên kèm mã NV không sửa, đổi ảnh đại diện lưu ngay, SĐT/Email tạo yêu cầu chờ duyệt.
// 4. Máy chủ Chat: loại tin 'khach' & 'don', chặn cứng mọi SĐT 10–11 số, quét SQLite xác nhận 0 SĐT thật, nhận file audio/mp4.
// Toàn bộ dữ liệu trong test là giả lập (090000xxxx, tên thử), không có dữ liệu thật hay khoá thật.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { env } from 'cloudflare:workers';
import { createChatApp } from '../chat/app';
import { RULES_VERSION } from '../chat/lib/kho';
import { ensureChatSchema } from '../chat/schema';
import { loadMyProfilePhase1, saveMyAvatar, submitContactChangeRequest } from '../lib/auth/profile-phase1';
import { signChatTicket } from '../lib/chat/ve';
import { findCustomersAndOrders, loadAppCustomerCard, resetCustomerFindRateForTest } from '../lib/reports/customer-find';
import { canAccessOrder, loadAppOrderCard, loadAppOrderDetail, maskMiddlePhone, type OrderViewer } from '../lib/reports/order-access';
import { POS } from '../lib/shared/report-model';
import { emptyDb } from './support/d1-sqlite';

const CHAT_TEST_SECRET = 'khoa-thu-chat-e3-chi-dung-cho-test';
const POS_A = POS[0]!.id;
const POS_B = POS[1]!.id;

void test('E1 + E2.1 + Z15 + E3.4: phân quyền 5 cấp bậc ở máy chủ, tìm khách/đơn hợp nhất và che giữa SĐT', async () => {
  const { db, raw } = emptyDb();
  Object.assign(env as object, { DB: db, AUTH_SECRET: 'khoa-thu-auth-e3-chi-dung-cho-test-32bytes' });
  resetCustomerFindRateForTest();

  // Danh mục nhân sự & tài khoản POS giả lập (hậu tố SALE / CSKH theo luật doanh số)
  raw.prepare('INSERT INTO pos_users (id,pos_id,user_id,name,email,department,fetched_at) VALUES (?,?,?,?,?,?,?)')
    .run(`${POS_A}:pos_sale_1`, POS_A, 'pos_sale_1', 'NV Một SALE', 'nv1@demo.test', 'Sale', '2026-12-16T00:00:00Z');
  raw.prepare('INSERT INTO pos_users (id,pos_id,user_id,name,email,department,fetched_at) VALUES (?,?,?,?,?,?,?)')
    .run(`${POS_A}:pos_sale_2`, POS_A, 'pos_sale_2', 'NV Hai SALE', 'nv2@demo.test', 'Sale', '2026-12-16T00:00:00Z');
  raw.prepare('INSERT INTO pos_users (id,pos_id,user_id,name,email,department,fetched_at) VALUES (?,?,?,?,?,?,?)')
    .run(`${POS_A}:pos_cskh_1`, POS_A, 'pos_cskh_1', 'NV Ba CSKH', 'nv3@demo.test', 'CSKH', '2026-12-16T00:00:00Z');
  raw.prepare('INSERT INTO pos_users (id,pos_id,user_id,name,email,department,fetched_at) VALUES (?,?,?,?,?,?,?)')
    .run(`${POS_B}:pos_sale_b`, POS_B, 'pos_sale_b', 'NV Bốn SALE', 'nv4@demo.test', 'Sale', '2026-12-16T00:00:00Z');

  // Liên kết HR giả lập cho Nhân viên 1 và Mentor team Sale 1
  raw.prepare('INSERT INTO hr_employees (id,code,full_name,email,phone,status,main_user_id) VALUES (?,?,?,?,?,?,?)')
    .run('emp_1', 'NV901', 'Trần Văn Thử', 'nv1@demo.test', '0900009901', 'chinh_thuc', 'u_staff_1');
  raw.prepare('INSERT INTO hr_pos_team (pos_user_id,employee_id,employee_name,team,department,leader_name,head_name,status) VALUES (?,?,?,?,?,?,?,?)')
    .run('pos_sale_1', 'emp_1', 'Trần Văn Thử SALE', 'sale', 'Team Sale Thử 1', 'Mentor Thử', 'Leader Thử', 'chinh_thuc');

  // Sản phẩm ảo để kiểm tìm đơn theo tên sản phẩm
  raw.prepare('INSERT INTO pos_products (id,pos_id,product_id,variation_id,product_name,is_hidden,fetched_at) VALUES (?,?,?,?,?,?,?)')
    .run(`${POS_A}:prd_1`, POS_A, 'prd_1', 'var_1', 'Sản phẩm Thử Alpha', 0, '2026-12-16T01:00:00Z');

  // Khách hàng & Đơn hàng giả lập trên POS_A và POS_B
  raw.prepare('INSERT INTO pos_customers (id,pos_id,customer_id,name,phone,assigned_user_id,order_count,purchased_amount,last_order_at,fetched_at) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .run(`${POS_A}:c1`, POS_A, 'c1', 'Khách Thử Một', '0900001111', 'pos_sale_1', 2, 1_500_000, '2026-12-15T08:00:00Z', '2026-12-16T00:00:00Z');
  raw.prepare('INSERT INTO pos_customers (id,pos_id,customer_id,name,phone,assigned_user_id,order_count,purchased_amount,last_order_at,fetched_at) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .run(`${POS_A}:c2`, POS_A, 'c2', 'Khách Thử Hai', '0900002222', 'pos_cskh_1', 1, 800_000, '2026-12-15T09:00:00Z', '2026-12-16T00:00:00Z');
  raw.prepare('INSERT INTO pos_customers (id,pos_id,customer_id,name,phone,assigned_user_id,order_count,purchased_amount,last_order_at,fetched_at) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .run(`${POS_B}:c3`, POS_B, 'c3', 'Khách Thử Ba', '0900003333', 'pos_sale_b', 3, 2_400_000, '2026-12-15T10:00:00Z', '2026-12-16T00:00:00Z');

  raw.prepare(`INSERT INTO raw_pos_orders (id,pos_id,shop_id,source_order_id,phone,customer_id,customer_name,created_at,updated_at,status_code,seller_id,creator_id,first_confirmed_at,first_confirmed_by,current_total,total_discount,net_total,shipping_fee,total_quantity,fetched_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    .run(`${POS_A}:DH101`, POS_A, 'shopA', 'DH101', '0900001111', 'c1', 'Khách Thử Một', '2026-12-16T02:00:00Z', '2026-12-16T02:08:00Z', 1, 'pos_sale_1', 'pos_sale_1', '2026-12-16T02:08:00Z', 'pos_sale_2', 950_000, 50_000, 900_000, 30_000, 2, '2026-12-16T02:10:00Z');
  raw.prepare('INSERT INTO raw_pos_order_items (id,order_id,pos_id,product_id,name,quantity,retail_price,discount,line_total,seller_id) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .run('it_1', `${POS_A}:DH101`, POS_A, 'prd_1', 'Sản phẩm Thử Alpha', 2, 475_000, 50_000, 900_000, 'pos_sale_1');

  raw.prepare(`INSERT INTO raw_pos_orders (id,pos_id,shop_id,source_order_id,phone,customer_id,customer_name,created_at,updated_at,status_code,seller_id,creator_id,current_total,net_total,fetched_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    .run(`${POS_A}:DH102`, POS_A, 'shopA', 'DH102', '0900002222', 'c2', 'Khách Thử Hai', '2026-12-16T03:00:00Z', '2026-12-16T03:05:00Z', 2, 'pos_cskh_1', 'pos_cskh_1', 800_000, 800_000, '2026-12-16T03:10:00Z');

  raw.prepare(`INSERT INTO raw_pos_orders (id,pos_id,shop_id,source_order_id,phone,customer_id,customer_name,created_at,updated_at,status_code,seller_id,creator_id,current_total,net_total,fetched_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    .run(`${POS_B}:DH201`, POS_B, 'shopB', 'DH201', '0900003333', 'c3', 'Khách Thử Ba', '2026-12-16T04:00:00Z', '2026-12-16T04:05:00Z', 3, 'pos_sale_b', 'pos_sale_b', 1_200_000, 1_200_000, '2026-12-16T04:10:00Z');

  // Cấu hình 1 team web cho Mentor Sale (chỉ gồm pos_sale_1, không gồm pos_sale_2 hay pos_cskh_1)
  const WT_SALE1 = 'wt_00000000-0000-0000-0000-000000000001';
  raw.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?)').run(
    'web_teams_v1',
    JSON.stringify([{ id: WT_SALE1, name: 'Team Sale 1', dept: 'sale', office: null, memberIds: ['pos_sale_1'] }]),
    '2026-12-16T00:00:00Z',
  );

  const staff1: OrderViewer = { userId: 'u_staff_1', email: 'nv1@demo.test', role: 'staff', views: ['sale-overview'], posIds: [POS_A], team: 'sale' };
  const staffOther: OrderViewer = { userId: 'u_staff_2', email: 'nv2@demo.test', role: 'staff', views: ['sale-overview'], posIds: [POS_A], team: 'sale' };
  const mentorSale: OrderViewer = {
    userId: 'u_mentor', email: 'mentor@demo.test', role: 'mentor', views: ['mentor'], posIds: [POS_A], team: 'sale',
    teamScope: { dept: 'sale', ids: [WT_SALE1] },
  };
  const leadSale: OrderViewer = { userId: 'u_lead_sale', email: 'lead.sale@demo.test', role: 'lead', views: ['sale-overview'], posIds: [POS_A], team: 'sale', teamScope: { dept: 'sale', ids: [WT_SALE1] } };
  const leadTrong: OrderViewer = { ...leadSale, teamScope: { dept: 'sale', ids: [] } };
  const directorPosA: OrderViewer = { userId: 'u_dir_a', email: 'dir@demo.test', role: 'director', views: null, posIds: [POS_A], team: 'all' };
  const ownerAll: OrderViewer = { userId: 'u_owner', email: 'owner@demo.test', role: 'owner', views: null, posIds: null, team: 'all' };

  assert.equal(maskMiddlePhone('0900001111'), '090•••1111');

  // 1. Nhân viên 1 xem được đơn mình lên (DH101), nhân viên 2 cũng xem được DH101 vì là người chốt (first_confirmed_by = pos_sale_2),
  // nhưng Nhân viên 1 KHÔNG xem được đơn CSKH (DH102) hay đơn ngoài POS (DH201).
  const cardForStaff1Own = await loadAppOrderCard(db, staff1, `${POS_A}:DH101`);
  assert.ok(cardForStaff1Own && cardForStaff1Own.authorized);
  assert.equal(cardForStaff1Own.net, 900_000);
  assert.equal(cardForStaff1Own.primaryProduct, 'Sản phẩm Thử Alpha');

  const cardForStaff2Closer = await loadAppOrderCard(db, staffOther, `${POS_A}:DH101`);
  assert.ok(cardForStaff2Closer && cardForStaff2Closer.authorized);

  const cardForStaff1Denied = await loadAppOrderCard(db, staff1, `${POS_A}:DH102`);
  assert.ok(cardForStaff1Denied && !cardForStaff1Denied.authorized);
  assert.equal('net' in cardForStaff1Denied, false); // Thẻ rút gọn tuyệt đối không lộ tiền

  // 2. Mentor Sale 1 xem được đơn của thành viên team mình (DH101), KHÔNG xem được đơn của bộ phận CSKH (DH102).
  assert.equal((await loadAppOrderCard(db, mentorSale, `${POS_A}:DH101`))?.authorized, true);
  assert.equal((await loadAppOrderCard(db, mentorSale, `${POS_A}:DH102`))?.authorized, false);

  // 3. Leader Sale xem được đơn của team được gán trong POS_A (DH101), chưa gán team thì không đơn nào (28/12/2026);
  assert.equal((await loadAppOrderCard(db, leadTrong, `${POS_A}:DH101`))?.authorized, false);
  // KHÔNG xem được đơn CSKH (DH102) và KHÔNG xem được đơn POS_B (DH201).
  assert.equal((await loadAppOrderCard(db, leadSale, `${POS_A}:DH101`))?.authorized, true);
  assert.equal((await loadAppOrderCard(db, leadSale, `${POS_A}:DH102`))?.authorized, false);
  assert.equal((await loadAppOrderCard(db, leadSale, `${POS_B}:DH201`))?.authorized, false);

  // 4. Giám đốc POS_A xem được cả Sale lẫn CSKH trong POS_A, nhưng bị chặn ở POS_B ("POS là lớp tính đầu tiên").
  assert.equal((await loadAppOrderCard(db, directorPosA, `${POS_A}:DH102`))?.authorized, true);
  assert.equal((await loadAppOrderCard(db, directorPosA, `${POS_B}:DH201`))?.authorized, false);

  // 5. Chủ hệ thống xem được mọi POS.
  assert.equal((await loadAppOrderCard(db, ownerAll, `${POS_B}:DH201`))?.authorized, true);

  // 6. Chi tiết đơn hàng: SĐT che giữa, thời gian phản hồi 8 phút, chỉ trả dialPhone khi bấm Gọi (dial: true).
  const detailMasked = await loadAppOrderDetail(db, staff1, `${POS_A}:DH101`);
  assert.equal(detailMasked.kind, 'ok');
  if (detailMasked.kind === 'ok') {
    assert.equal(detailMasked.data.maskedPhone, '090•••1111');
    assert.equal('dialPhone' in detailMasked.data, false);
    assert.equal(detailMasked.data.responseMinutes, 8);
    assert.equal(detailMasked.data.closerName, 'NV Hai SALE');
  }
  const detailDial = await loadAppOrderDetail(db, staff1, `${POS_A}:DH101`, { dial: true });
  assert.equal(detailDial.kind, 'ok');
  if (detailDial.kind === 'ok') assert.equal(detailDial.data.dialPhone, '0900001111');
  const detailForbidden = await loadAppOrderDetail(db, staff1, `${POS_A}:DH102`, { dial: true });
  assert.equal(detailForbidden.kind, 'forbidden');

  // 7. Tìm khách & đơn hợp nhất (/api/app/khach-tim): theo 4 số cuối, tên khách, mã đơn, sản phẩm; không trả khách ngoài POS.
  const byLast4 = await findCustomersAndOrders(db, directorPosA, '1111');
  assert.equal(byLast4.customers.length, 1);
  assert.equal(byLast4.customers[0]!.maskedPhone, '090•••1111');
  assert.ok(!JSON.stringify(byLast4).includes('0900001111')); // Không lộ SĐT thật

  const byCrossPos = await findCustomersAndOrders(db, directorPosA, '3333');
  assert.equal(byCrossPos.customers.length, 0); // Khách POS_B không lộ sang Giám đốc chỉ cầm POS_A

  const byOrderCode = await findCustomersAndOrders(db, staff1, 'DH101');
  assert.equal(byOrderCode.orders.length, 1);
  assert.equal(byOrderCode.customers.length, 1);

  const byProduct = await findCustomersAndOrders(db, staff1, 'Alpha');
  assert.equal(byProduct.orders.length, 1);
  assert.equal(byProduct.orders[0]!.orderId, 'DH101');

  // 8. Mở Thẻ Khách (/api/app/khach-the?ref=...): ref giả trả 400, nhân viên cùng POS nhưng không cầm/lên/chốt khách trả 403, ngoài POS trả 403, đúng quyền trả 200.
  const validRef = byLast4.customers[0]!.ref;
  const c2Hits = await findCustomersAndOrders(db, directorPosA, '2222');
  const c2Ref = c2Hits.customers[0]!.ref;
  assert.equal((await loadAppCustomerCard(db, staff1, 'ref-gia-mao-khong-giai-ma-duoc')).status, 400);
  assert.equal((await loadAppCustomerCard(db, staff1, c2Ref)).status, 403); // staff1 cùng POS_A nhưng không lên/chốt/cầm khách c2 -> 403!
  assert.equal((await loadAppCustomerCard(db, staffOther, validRef)).status, 200); // staffOther là người chốt đơn DH101 của c1 -> 200!
  const outsider: OrderViewer = { userId: 'u_out', email: 'out@demo.test', role: 'director', views: null, posIds: [POS_B], team: 'all' };
  const deniedCard = await loadAppCustomerCard(db, outsider, validRef);
  assert.equal(deniedCard.status, 403);
  const okCard = await loadAppCustomerCard(db, staff1, validRef);
  assert.equal(okCard.status, 200);

  // Kiểm canAccessOrder trực tiếp với POS rỗng
  const pendingViewer: OrderViewer = { userId: 'u_p', email: 'p@demo.test', role: 'staff', views: [], posIds: ['__none__'], team: 'all' };
  assert.equal(await canAccessOrder(db, pendingViewer, { pos_id: POS_A, seller_id: 'pos_sale_1', care_id: null, creator_id: null, first_confirmed_by: null, customer_id: 'c1', phone: '0900001111' }), false);
});

void test('E1 + E3.5: Trang Cá nhân Pha 1 — tên kèm mã NV bất biến, đổi avatar lưu ngay, đổi SĐT/Email vào trạng thái chờ duyệt', async () => {
  const { db, raw } = emptyDb();
  raw.prepare('INSERT INTO hr_employees (id,code,full_name,email,phone,status,main_user_id) VALUES (?,?,?,?,?,?,?)')
    .run('emp_p1', 'NV160', 'Nguyễn Văn Mẫu', 'mau@demo.test', '0900001600', 'chinh_thuc', 'u_p1');
  raw.prepare('INSERT INTO hr_pos_team (pos_user_id,employee_id,employee_name,team,department,leader_name,head_name,status) VALUES (?,?,?,?,?,?,?,?)')
    .run('pos_p1', 'emp_p1', 'Nguyễn Văn Mẫu SALE', 'sale', 'Sale 2', 'Mentor Mẫu', 'Trưởng Nhóm Mẫu', 'chinh_thuc');

  const sessionUser = {
    userId: 'u_p1', email: 'mau@demo.test', displayName: 'Nguyễn Văn Mẫu', role: 'staff' as const,
    title: 'Nhân viên', views: ['sale-overview'], posIds: [POS_A], team: 'sale' as const,
    mfaEnabled: false, mfaRequired: false, status: 'hoat_dong' as const, demo: false,
  };

  const initial = await loadMyProfilePhase1(db, sessionUser);
  assert.equal(initial.immutableName, 'Nguyễn Văn Mẫu · NV160');
  assert.equal(initial.mentorName, 'Mentor Mẫu');
  assert.equal(initial.leaderName, 'Trưởng Nhóm Mẫu');
  assert.equal(initial.pendingRequest, null);

  const tinyPngDataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  assert.deepEqual(await saveMyAvatar(db, 'u_p1', tinyPngDataUrl), {});
  assert.ok((await saveMyAvatar(db, 'u_p1', 'http://khong-hop-le')).error);

  const badPhone = await submitContactChangeRequest(db, sessionUser, { phone: '12345' });
  assert.ok(badPhone.error);

  const submitted = await submitContactChangeRequest(db, sessionUser, { phone: '0900008899', email: 'moi@demo.test' }, '2026-12-16T08:00:00Z');
  assert.equal(submitted.error, undefined);

  const after = await loadMyProfilePhase1(db, sessionUser);
  assert.equal(after.avatarDataUrl, tinyPngDataUrl);
  // Giá trị cũ vẫn giữ nguyên cho tới khi HR / Chủ hệ thống duyệt
  assert.equal(after.email, 'mau@demo.test');
  assert.equal(after.phone, '0900001600');
  assert.deepEqual(after.pendingRequest, {
    phone: '0900008899',
    email: 'moi@demo.test',
    requestedAt: '2026-12-16T08:00:00Z',
    status: 'cho_duyet',
  });
});

void test('Z15 + E2.1 + Z7: Máy chủ Chat nhận Thẻ Khách / Thẻ Đơn + audio/mp4, chặn cứng SĐT thật và quét SQLite 0 SĐT đầy đủ', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'chat-z15-e3-'));
  const dbPath = join(dir, 'chat.sqlite');

  // Mô phỏng nâng cấp DB cũ chưa có cột kind & payload (chỉ thêm cột, không mất tin cũ)
  {
    const legacy = new DatabaseSync(dbPath);
    legacy.exec(`CREATE TABLE messages (id TEXT PRIMARY KEY NOT NULL, room_id TEXT NOT NULL,
      client_id TEXT NOT NULL, from_uid TEXT NOT NULL, at TEXT NOT NULL, text TEXT, file_id TEXT, reply_to TEXT,
      recalled_at TEXT, removed_by_admin INTEGER NOT NULL DEFAULT 0, moderation TEXT, links TEXT, UNIQUE (from_uid, client_id));`);
    ensureChatSchema(legacy);
    const cols = new Set((legacy.prepare('PRAGMA table_info(messages)').all() as { name: string }[]).map((c) => c.name));
    assert.ok(cols.has('kind') && cols.has('payload'));
    legacy.close();
  }

  const pushedPayloads: string[] = [];
  const fakeApns = {
    send: async (_dev: unknown, payload: unknown) => {
      pushedPayloads.push(JSON.stringify(payload));
      return { status: 200, dead: false };
    },
    close: () => {},
  };

  const app = createChatApp({
    dbFile: dbPath,
    filesDir: join(dir, 'tep'),
    secret: CHAT_TEST_SECRET,
    timers: false,
    minFreeBytes: 0,
    apns: fakeApns as never,
  });
  await new Promise<void>((r) => app.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;

  app.applyDirectory({
    people: [
      { uid: 'u_a', name: 'Anh Gửi', title: 'Leader', team: 'Sale' },
      { uid: 'u_b', name: 'Bình Nhận', title: 'CSKH', team: 'CSKH' },
    ],
  });

  const tkA = await signChatTicket(CHAT_TEST_SECRET, { uid: 'u_a', name: 'Anh Gửi', demo: false, sid: '', exp: Date.now() + 3600_000 });
  const tkB = await signChatTicket(CHAT_TEST_SECRET, { uid: 'u_b', name: 'Bình Nhận', demo: false, sid: '', exp: Date.now() + 3600_000 });

  const call = async (tk: string, path: string, body?: unknown) => {
    const res = await fetch(`${base}${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${tk}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, data: (await res.json().catch(() => null)) as Record<string, unknown> | null };
  };

  try {
    await call(tkA, '/api/noi-quy', { version: RULES_VERSION });
    await call(tkB, '/api/noi-quy', { version: RULES_VERSION });
    await call(tkB, '/api/thiet-bi', { apnsToken: 'a'.repeat(64), env: 'sandbox', bundle: 'vn.megatech.tonghoppos' });

    const roomRes = await call(tkA, '/api/phong/rieng', { uid: 'u_b' });
    assert.equal(roomRes.status, 200);
    const roomId = String(roomRes.data?.id);

    // 1. Từ chối tuyệt đối nếu cố nhét SĐT đầy đủ 10 số vào thẻ khách hoặc khoá lạ
    const leak1 = await call(tkA, `/api/phong/${roomId}/tin`, {
      clientId: 'bad-1',
      kind: 'khach',
      payload: { ref: 'aes_ref_abc', posId: POS_A, name: 'Khách Thử', maskedPhone: '0900001111' },
    });
    assert.equal(leak1.status, 400);

    const leak2 = await call(tkA, `/api/phong/${roomId}/tin`, {
      clientId: 'bad-2',
      kind: 'khach',
      payload: { ref: 'aes_ref_abc', posId: POS_A, name: 'Khách 0900001111', maskedPhone: '090•••1111' },
    });
    assert.equal(leak2.status, 400);

    const leak3 = await call(tkA, `/api/phong/${roomId}/tin`, {
      clientId: 'bad-3',
      kind: 'khach',
      payload: { ref: 'aes_ref_abc', posId: POS_A, name: 'Khách Thử', maskedPhone: '090•••1111', rawPhone: 'abc' },
    });
    assert.equal(leak3.status, 400);

    // 2. Gửi Thẻ Khách hợp lệ (SĐT đã che giữa + lời dặn kèm)
    const sentKhach = await call(tkA, `/api/phong/${roomId}/tin`, {
      clientId: 'ok-khach-1',
      text: 'Gọi lại chăm khách này giúp anh nhé',
      kind: 'khach',
      payload: {
        ref: 'aes_gcm_ref_token_khong_chua_sdt',
        posId: POS_A,
        posName: 'POS Thử A',
        name: 'Khách Thử Một',
        maskedPhone: '090•••1111',
        summary: '2 đơn · 1,5 tr ₫',
      },
    });
    assert.equal(sentKhach.status, 200);
    assert.equal(sentKhach.data?.kind, 'khach');

    // 3. Gửi Thẻ Đơn hợp lệ (chỉ giữ mã đơn + POS + trạng thái)
    const sentDon = await call(tkA, `/api/phong/${roomId}/tin`, {
      clientId: 'ok-don-1',
      kind: 'don',
      payload: {
        id: `${POS_A}:DH101`,
        orderId: 'DH101',
        posId: POS_A,
        posName: 'POS Thử A',
        statusName: 'Đã xác nhận',
      },
    });
    assert.equal(sentDon.status, 200);
    assert.equal(sentDon.data?.kind, 'don');

    // 4. Tìm kiếm thẻ khách & thẻ đơn qua /api/tim?kind=khach và /api/tim?kind=don
    const timKhach = await call(tkB, '/api/tim?q=1111&kind=khach');
    assert.equal(timKhach.status, 200);
    assert.equal((timKhach.data?.messages as unknown[])?.length, 1);

    const timDon = await call(tkB, '/api/tim?q=DH101&kind=don');
    assert.equal(timDon.status, 200);
    assert.equal((timDon.data?.messages as unknown[])?.length, 1);

    // 5. Thông báo đẩy APNs của Thẻ Khách ghi "[Khách] Khách Thử Một", không lộ SĐT
    assert.ok(pushedPayloads.some((p) => p.includes('Đã gửi 1 thẻ khách hàng') && !p.includes('Khách Thử Một') && !p.includes('1111')));
    assert.ok(pushedPayloads.some((p) => p.includes('[Đơn] #DH101')));

    // 6. Tải lên tin nhắn thoại .m4a (audio/mp4) & lấy danh sách media phòng (/api/phong/:id/tep)
    const boundary = '----MegatechVoiceTestBoundary';
    const audioBytes = Buffer.from('fake-m4a-voice-audio-payload');
    const mpBody = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="kind"\r\n\r\ntep\r\n`),
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="thoai-8s.m4a"\r\nContent-Type: audio/mp4\r\n\r\n`),
      audioBytes,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);
    const upRes = await fetch(`${base}/api/tep`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tkA}`, 'Content-Type': `multipart/form-data; boundary=${boundary}` },
      body: mpBody,
    });
    assert.equal(upRes.status, 200);
    const upJson = (await upRes.json()) as { fileId: string; mime: string };
    assert.equal(upJson.mime, 'audio/mp4');

    const voiceMsg = await call(tkA, `/api/phong/${roomId}/tin`, { clientId: 'ok-voice-1', fileId: upJson.fileId });
    assert.equal(voiceMsg.status, 200);

    const mediaRes = await call(tkB, `/api/phong/${roomId}/tep`);
    assert.equal(mediaRes.status, 200);
    assert.equal((mediaRes.data?.messages as unknown[])?.length, 1);
  } finally {
    await app.close();
  }

  // 7. Quét toàn bộ file nhị phân SQLite chat (cả WAL đã gộp sau close): khẳng định KHÔNG có bất kỳ chuỗi 10 chữ số SĐT nào!
  const sqliteRawText = readFileSync(dbPath).toString('latin1');
  assert.equal(/09\d{8}/.test(sqliteRawText), false, 'SQLite chat tuyệt đối không được chứa số điện thoại đầy đủ');
  rmSync(dir, { recursive: true, force: true });
});
