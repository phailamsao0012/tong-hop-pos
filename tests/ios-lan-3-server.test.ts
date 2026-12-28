// Kiểm thử toàn diện Việc phải sửa lần 3 — Phần A (M2–M9) & Phần B (S16, S17) trên máy chủ (17/12/2026).
// Mỗi kiểm quyền mới đều có bài test cho CẢ trường hợp được phép VÀ bị chặn; toàn bộ dữ liệu là số/tên ảo (.test, 090000xxxx).
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { GET as getCaNhan } from '../app/api/app/ca-nhan/route';
import { GET as getCskhS2 } from '../app/api/app/cskh-s2/route';
import { GET as getCuocGoiNv } from '../app/api/app/cuoc-goi-nv/route';
import { GET as getDonChiTiet } from '../app/api/app/don-chi-tiet/route';
import { GET as getDonThe } from '../app/api/app/don-the/route';
import { GET as getGoiQuyen, POST as postGoiQuyen } from '../app/api/app/goi-quyen/route';
import { GET as getKhachChiTiet } from '../app/api/app/khach-chi-tiet/route';
import { GET as getKhachGoi } from '../app/api/app/khach-goi/route';
import { GET as getKhachThe } from '../app/api/app/khach-the/route';
import { GET as getKhachTim } from '../app/api/app/khach-tim/route';
import { POST as postNhatKyXuat } from '../app/api/app/nhat-ky-xuat/route';
import { GET as getVanDonS3 } from '../app/api/app/van-don-s3/route';
import { POST as postChatAudit } from '../app/api/chat-noi-bo/nhat-ky/route';
import { GET as getCustomersDetail } from '../app/api/reports/customers/detail/route';
import { createChatApp } from '../chat/app';
import { RULES_VERSION } from '../chat/lib/kho';
import { scopeApi } from '../lib/auth/access';
import { phoneRef } from '../lib/auth/phone-privacy';
import { CHAT_SECRET_HEADER, signChatTicket } from '../lib/chat/ve';
import { auditLogPage } from '../lib/ops/audit-log';
import { rawOrdersPage } from '../lib/pancake/raw-orders';
import { rawJsonStatement } from '../lib/pancake/raw-json';
import { CALL_DELEGATION_FLAG_KEY } from '../lib/reports/call-access';
import {
  checkCustomerFindRateDetail,
  findCustomersAndOrders,
  MAX_SEARCHES_PER_MINUTE,
  resetCustomerFindRateForTest,
} from '../lib/reports/customer-find';
import { POS } from '../lib/shared/report-model';
import { todayVn } from '../lib/shared/report-time';
import { emptyDb } from './support/d1-sqlite';
import { loginAs, logout } from './support/session';

const POS_A = POS[0]!.id;
const POS_B = POS[1]!.id;
const AUTH_SECRET = 'khoa-thu-lan-3-chi-dung-cho-unit-test-32b';
const CHAT_SECRET = 'khoa-noi-bo-chat-lan-3-1234567890';

void test('M2 & M3: van-don-s3 / cskh-s2 kiểm quyền xem trang như web; Mentor cũ không mở tràn /api/app/*', async () => {
  const { raw } = emptyDb({ AUTH_SECRET });
  try {
    // 1. M3: scopeApi với Mentor cũ (role === 'mentor' && !teamScope)
    const legacyMentor = { role: 'mentor' as const, views: ['mentor'], posIds: [POS_A], team: 'cskh' as const, userId: 'u-mentor-old' };
    assert.ok(scopeApi(legacyMentor, 'GET', new URL('https://local/api/app/van-don-s3')).blocked, 'Mentor cũ phải bị chặn van-don-s3');
    assert.ok(scopeApi(legacyMentor, 'GET', new URL('https://local/api/app/cskh-s2')).blocked, 'Mentor cũ phải bị chặn cskh-s2');
    assert.ok(scopeApi(legacyMentor, 'POST', new URL('https://local/api/app/khach-tim')).blocked, 'Mentor cũ không được POST vào đường GET');
    assert.ok(scopeApi(legacyMentor, 'DELETE', new URL('https://local/api/app/ca-nhan')).blocked, 'Mentor cũ không được DELETE ca-nhan');
    assert.equal(scopeApi(legacyMentor, 'GET', new URL('https://local/api/app/khach-tim?q=090')).blocked, undefined);
    assert.equal(scopeApi(legacyMentor, 'GET', new URL('https://local/api/app/don-chi-tiet?id=x:1')).blocked, undefined);
    assert.equal(scopeApi(legacyMentor, 'GET', new URL('https://local/api/app/cuoc-goi-nv')).blocked, undefined);
    assert.equal(scopeApi(legacyMentor, 'POST', new URL('https://local/api/app/ca-nhan')).blocked, undefined);

    // 2. M2: Tài khoản có POS nhưng KHÔNG có quyền trang 'van-don' hoặc CSKH -> 403
    await loginAs(raw, 'staff', { views: ['sale-overview'], posIds: [POS_A] });
    assert.equal((await getVanDonS3(new Request('http://local/api/app/van-don-s3'))).status, 403);
    assert.equal((await getCskhS2(new Request('http://local/api/app/cskh-s2'))).status, 403);

    // 3. M2: Cấp đúng quyền trang 'van-don' -> mở được van-don-s3 (200), vẫn bị chặn cskh-s2 (403)
    // Trang ngoài bộ phận chỉ còn giám đốc tick được (28/12/2026).
    await loginAs(raw, 'director', { views: ['van-don'], posIds: [POS_A] });
    assert.equal((await getVanDonS3(new Request('http://local/api/app/van-don-s3'))).status, 200);
    assert.equal((await getCskhS2(new Request('http://local/api/app/cskh-s2'))).status, 403);

    // 4. M2: Cấp đúng quyền trang 'calls' -> mở được cskh-s2 (200), bị chặn van-don-s3 (403)
    await loginAs(raw, 'director', { views: ['calls'], posIds: [POS_A] });
    assert.equal((await getCskhS2(new Request('http://local/api/app/cskh-s2'))).status, 200);
    assert.equal((await getVanDonS3(new Request('http://local/api/app/van-don-s3'))).status, 403);
  } finally {
    logout();
    raw.close();
  }
});

void test('M4 + N5: /api/reports/customers/detail giữ nguyên 100% hành vi web; kiểm 5 cấp tách riêng sang /api/app/khach-chi-tiet', async () => {
  const { raw } = emptyDb({ AUTH_SECRET });
  try {
    const today = todayVn();
    raw.prepare('INSERT INTO pos_customers (id,pos_id,customer_id,name,phone,assigned_user_id,order_count,purchased_amount,fetched_at) VALUES (?,?,?,?,?,?,1,500000,?)')
      .run(`${POS_A}:CUS-M4`, POS_A, 'CUS-M4', 'Khách Mẫu M4', '0900004444', 'pos_holder_a', today);
    raw.prepare('INSERT INTO customer_stats (id,pos_id,phone,name,seller_id,orders,success_orders,success_net,updated_at) VALUES (?,?,?,?,?,1,1,500000,?)')
      .run(`${POS_A}:0900004444`, POS_A, '0900004444', 'Khách Mẫu M4', 'pos_holder_a', today);

    // Nhân viên B cùng POS_A nhưng KHÔNG cầm khách CUS-M4
    const uidB = await loginAs(raw, 'staff', { views: ['customers'], posIds: [POS_A] });
    raw.prepare('INSERT INTO pos_users (id,pos_id,user_id,email,name,fetched_at) VALUES (?,?,?,?,?,?)')
      .run(`${POS_A}:pos_b`, POS_A, 'pos_b', `${uidB}@test`, 'NV902 - Trần Mẫu SALE', today);

    const ref = await phoneRef(POS_A, '0900004444');

    // Web gọi /api/reports/customers/detail -> 200 giữ nguyên 100% hành vi web nền 1576dcb9, không tự ghi trùng customer.view trong route
    const webRes = await getCustomersDetail(new Request(`http://local/api/reports/customers/detail?ref=${encodeURIComponent(ref)}`));
    assert.equal(webRes.status, 200);

    // App iPhone hoặc Chat gọi đường riêng /api/app/khach-chi-tiet với tài khoản B -> bị chặn 403 theo 5 cấp
    const chatRes = await getKhachChiTiet(new Request(`http://local/api/app/khach-chi-tiet?ref=${encodeURIComponent(ref)}&from=chat`));
    assert.equal(chatRes.status, 403);

    const appRes = await getKhachChiTiet(new Request(`http://local/api/app/khach-chi-tiet?ref=${encodeURIComponent(ref)}`));
    assert.equal(appRes.status, 403);

    // Người cầm khách A gọi /api/app/khach-chi-tiet -> 200 nhưng SĐT trên mặt trang vẫn che giữa (chỉ bấm Gọi qua khach-goi mới lấy số đầy đủ)
    const uidA = await loginAs(raw, 'staff', { views: ['customers'], posIds: [POS_A] });
    raw.prepare('INSERT INTO pos_users (id,pos_id,user_id,email,name,fetched_at) VALUES (?,?,?,?,?,?)')
      .run(`${POS_A}:pos_holder_a`, POS_A, 'pos_holder_a', `${uidA}@test`, 'NV901 - Lê Mẫu SALE', today);
    const holderAppRes = await getKhachChiTiet(new Request(`http://local/api/app/khach-chi-tiet?ref=${encodeURIComponent(ref)}`));
    assert.equal(holderAppRes.status, 200);
    const holderText = await holderAppRes.text();
    assert.equal(holderText.includes('0900004444'), false, 'App mở hồ sơ khách phải luôn che SĐT trên mặt trang');
    const holderJson = JSON.parse(holderText) as { canDial?: boolean; maskedPhone?: string };
    assert.equal(holderJson.canDial, true);
    assert.equal(holderJson.maskedPhone, '090•••4444');
  } finally {
    logout();
    raw.close();
  }
});

void test('M5, M6, M7: tìm mã vận đơn chỉ bật khi có chữ cái & rỗng bước trước; rawOrders chỉ đọc JSON khi withCarrier=1; trần tìm mỗi phút ghi nhật ký', async () => {
  const { db, raw } = emptyDb({ AUTH_SECRET });
  try {
    resetCustomerFindRateForTest();
    const today = todayVn();
    const nowIso = `${today}T04:00:00.000Z`;

    // Một đơn có mã vận đơn toàn số "090888777" và một đơn có mã vận đơn thật "SPXVN998877"
    raw.prepare(`INSERT INTO raw_pos_orders (id,pos_id,shop_id,source_order_id,phone,customer_id,customer_name,created_at,first_sent_at,status_code,seller_id,current_total,net_total,fetched_at)
      VALUES (?,?,'1','DH501','0900005555','CUS-501','Khách Năm Không Một',?,?,2,'pos_1',300000,300000,?)`)
      .run(`${POS_A}:DH501`, POS_A, nowIso, nowIso, nowIso);
    await db.batch([
      rawJsonStatement(db, `${POS_A}:DH501`, JSON.stringify({ partner: { partner_name: 'SPX Express', extend_code: '090888777' } })),
    ]);

    raw.prepare(`INSERT INTO raw_pos_orders (id,pos_id,shop_id,source_order_id,phone,customer_id,customer_name,created_at,first_sent_at,status_code,seller_id,current_total,net_total,fetched_at)
      VALUES (?,?,'1','DH502','0900005556','CUS-502','Khách Năm Không Hai',?,?,2,'pos_1',420000,420000,?)`)
      .run(`${POS_A}:DH502`, POS_A, nowIso, nowIso, nowIso);
    await db.batch([
      rawJsonStatement(db, `${POS_A}:DH502`, JSON.stringify({ partner: { partner_name: 'Viettel Post', extend_code: 'VTP998877VN' } })),
    ]);

    const owner = { userId: 'u-owner', email: 'o@demo.test', role: 'owner' as const, views: null, posIds: null, team: 'all' as const };

    // M5: Gõ 6+ chữ số ("090888") tuyệt đối KHÔNG quét mã vận đơn trong JSON gốc
    const digitTry = await findCustomersAndOrders(db, owner, '090888');
    assert.equal(digitTry.orders.length, 0);

    // M5: Gõ mã vận đơn có chữ cái ("VTP998877") và không khớp SĐT/mã đơn -> tìm ra đúng DH502
    const trackTry = await findCustomersAndOrders(db, owner, 'VTP998877');
    assert.equal(trackTry.orders.length, 1);
    assert.equal(trackTry.orders[0]!.orderId, 'DH502');

    // M5: Trần thời gian = 0ms -> dừng ngay bước quét JSON
    const budgetZero = await findCustomersAndOrders(db, owner, 'VTP998877', { trackingBudgetMs: 0 });
    assert.equal(budgetZero.orders.length, 0);

    // M6: Web gọi mặc định (không withCarrier, không basis=sent) -> carrier & trackingCode là null (không đọc JSON gốc)
    const webOrders = await rawOrdersPage(new URLSearchParams(`start=${today}&end=${today}`), [POS_A], 1, 20, today, today, '', '', '');
    assert.equal(webOrders.orders.length, 2);
    assert.ok(webOrders.orders.every((o) => o.carrier === null && o.trackingCode === null));

    // M6: App truyền withCarrier=1 (hoặc basis=sent) -> đọc đủ carrier & trackingCode
    const appOrders = await rawOrdersPage(new URLSearchParams(`start=${today}&end=${today}&withCarrier=1`), [POS_A], 1, 20, today, today, '', '', '');
    assert.ok(appOrders.orders.some((o) => o.carrier === 'Viettel Post' && o.trackingCode === 'VTP998877VN'));

    // M7: Trần tìm mỗi phút mỗi người + ghi nhật ký khi vượt trần
    resetCustomerFindRateForTest();
    let t = 1_700_000_000_000;
    for (let i = 0; i < MAX_SEARCHES_PER_MINUTE; i++) {
      const dec = checkCustomerFindRateDetail('u-rate', t);
      assert.equal(dec.ok, true);
      t += 400;
    }
    const over = checkCustomerFindRateDetail('u-rate', t);
    assert.deepEqual(over, { ok: false, reason: 'minute_cap', count: MAX_SEARCHES_PER_MINUTE + 1 });
    // Sang phút mới -> mở lại
    assert.equal(checkCustomerFindRateDetail('u-rate', t + 61_000).ok, true);

    // Kiểm qua route GET /api/app/khach-tim khi vượt trần -> 429 + có dòng search.rate_limited trong audit_log
    resetCustomerFindRateForTest();
    const uid = await loginAs(raw, 'owner');
    const baseNow = Date.now();
    for (let i = 0; i < MAX_SEARCHES_PER_MINUTE; i++) {
      checkCustomerFindRateDetail(uid, baseNow - 50_000 + i * 400);
    }
    const res429 = await getKhachTim(new Request('http://local/api/app/khach-tim?q=090123'));
    assert.equal(res429.status, 429);
    const rateAudit = raw.prepare("SELECT action, status, detail FROM audit_log WHERE action='search.rate_limited'").all() as { action: string; status: number; detail: string }[];
    assert.equal(rateAudit.length, 1);
    assert.equal(rateAudit[0]!.status, 429);
  } finally {
    logout();
    raw.close();
  }
});

void test('M8 + S16.1 + S16.2 + S16.3 + S16.4: quyền Gọi theo người cầm khách, công tắc tắt sẵn trả 404, cấp quyền hôm nay tự hết hạn, chuyển khách có lý do & thông báo', async () => {
  const { raw } = emptyDb({ AUTH_SECRET });
  try {
    const today = todayVn();
    const nowIso = `${today}T03:00:00.000Z`;

    // Thiết lập 2 nhân viên cùng team Sale (A = NV901 cầm khách CUS-S16, B = NV902 là người xác nhận đơn nên xem được đơn nhưng KHÔNG cầm khách),
    // cộng Leader Sale, Leader CSKH, Giám đốc POS_A, Giám đốc POS_B.
    const uidA = await loginAs(raw, 'staff', { views: ['sale-overview'], posIds: [POS_A], team: 'sale' });
    const uidB = await loginAs(raw, 'staff', { views: ['sale-overview'], posIds: [POS_A], team: 'sale' });
    const uidLeadSale = await loginAs(raw, 'lead', { views: ['sale-overview'], posIds: [POS_A], team: 'sale' });
    const uidLeadCskh = await loginAs(raw, 'lead', { views: ['cskh-overview'], posIds: [POS_A], team: 'cskh' });
    // Leader phải có team mới thấy khách của team (28/12/2026).
    raw.prepare("INSERT INTO app_settings(key,value,updated_at) VALUES ('web_teams_v1',?,?)").run(JSON.stringify([
      { id: 'wt_00000000-0000-4000-8000-0000000000a1', name: 'Team ảo', dept: 'sale', memberIds: ['pos_a', 'pos_b'], leaderUserId: uidLeadSale },
      { id: 'wt_00000000-0000-4000-8000-0000000000a2', name: 'Team ảo', dept: 'cskh', memberIds: ['pos_khac'], leaderUserId: uidLeadCskh },
    ]), nowIso);
    const uidDirA = await loginAs(raw, 'director', { posIds: [POS_A] });
    const uidDirB = await loginAs(raw, 'director', { posIds: [POS_B] });

    raw.prepare('INSERT INTO hr_employees (id,code,full_name,email,status,main_user_id) VALUES (?,?,?,?,?,?)')
      .run('emp-a', 'NV901', 'Lê Văn Cầm', `${uidA}@test`, 'chinh_thuc', uidA);
    raw.prepare('INSERT INTO hr_pos_team (pos_user_id,employee_id,employee_name,team,department,status) VALUES (?,?,?,?,?,?)')
      .run('pos_a', 'emp-a', 'Lê Văn Cầm SALE', 'sale', 'Team Sale 1', 'chinh_thuc');

    raw.prepare('INSERT INTO hr_employees (id,code,full_name,email,status,main_user_id) VALUES (?,?,?,?,?,?)')
      .run('emp-b', 'NV902', 'Trần Thị Bạn', `${uidB}@test`, 'chinh_thuc', uidB);
    raw.prepare('INSERT INTO hr_pos_team (pos_user_id,employee_id,employee_name,team,department,status) VALUES (?,?,?,?,?,?)')
      .run('pos_b', 'emp-b', 'Trần Thị Bạn SALE', 'sale', 'Team Sale 1', 'chinh_thuc');

    raw.prepare('INSERT INTO pos_users (id,pos_id,user_id,name,email,department,fetched_at) VALUES (?,?,?,?,?,?,?)')
      .run(`${POS_A}:pos_a`, POS_A, 'pos_a', 'NV901 - Lê Văn Cầm SALE', `${uidA}@test`, 'Sale', nowIso);
    raw.prepare('INSERT INTO pos_users (id,pos_id,user_id,name,email,department,fetched_at) VALUES (?,?,?,?,?,?,?)')
      .run(`${POS_A}:pos_b`, POS_A, 'pos_b', 'NV902 - Trần Thị Bạn SALE', `${uidB}@test`, 'Sale', nowIso);

    // Khách CUS-S16 do pos_a (NV901) đang cầm; đơn DH900 do pos_a bán, pos_b xác nhận chốt (nên B mở xem đơn được)
    raw.prepare('INSERT INTO pos_customers (id,pos_id,customer_id,name,phone,assigned_user_id,order_count,purchased_amount,fetched_at) VALUES (?,?,?,?,?,?,1,650000,?)')
      .run(`${POS_A}:CUS-S16`, POS_A, 'CUS-S16', 'Khách Mẫu S16', '0900006677', 'pos_a', nowIso);
    raw.prepare(`INSERT INTO raw_pos_orders (id,pos_id,shop_id,source_order_id,phone,customer_id,customer_name,created_at,status_code,seller_id,creator_id,first_confirmed_by,current_total,net_total,fetched_at)
      VALUES (?,?,'1','DH900','0900006677','CUS-S16','Khách Mẫu S16',?,1,'pos_a','pos_a','pos_b',650000,650000,?)`)
      .run(`${POS_A}:DH900`, POS_A, nowIso, nowIso);

    const custRef = await phoneRef(POS_A, '0900006677');
    const switchSessionTo = (uid: string) => {
      (globalThis as { __testCookie?: string }).__testCookie = `thp_session=tok-${uid}`;
    };

    // --- Bước kiểm 1: B cùng team không cầm khách ---
    switchSessionTo(uidB);
    const bViewRes = await getDonChiTiet(new Request(`http://local/api/app/don-chi-tiet?id=${POS_A}:DH900`));
    assert.equal(bViewRes.status, 200);
    const bViewJson = (await bViewRes.json()) as Record<string, unknown>;
    assert.equal(bViewJson.canDial, false, 'B không cầm khách nên nút Gọi phải mờ');
    assert.equal(bViewJson.holderCode, 'NV901', 'Phải trả mã NV đang cầm khách');
    assert.equal(bViewJson.maskedPhone, '090•••6677');
    assert.equal('dialPhone' in bViewJson, false);
    assert.equal(bViewJson.goiCapQuyenEnabled, false, 'Mặc định công tắc tắt');

    // B gọi thẳng đường lấy số (?dial=1 và /api/app/khach-goi) -> 403!
    const bDialOrder = await getDonChiTiet(new Request(`http://local/api/app/don-chi-tiet?id=${POS_A}:DH900&dial=1`));
    assert.equal(bDialOrder.status, 403);
    assert.equal((await bDialOrder.text()).includes('0900006677'), false);

    const bDialCust = await getKhachGoi(new Request(`http://local/api/app/khach-goi?ref=${encodeURIComponent(custRef)}`));
    assert.equal(bDialCust.status, 403);

    // A (người đang cầm khách) bấm Gọi -> 200 kèm số đầy đủ
    switchSessionTo(uidA);
    const aDialOrder = await getDonChiTiet(new Request(`http://local/api/app/don-chi-tiet?id=${POS_A}:DH900&dial=1`));
    assert.equal(aDialOrder.status, 200);
    assert.equal(((await aDialOrder.json()) as { dialPhone?: string }).dialPhone, '0900006677');

    // --- Bước kiểm 3: Cấp trên của A (Leader Sale, Giám đốc POS_A) gọi thẳng được; Leader CSKH hoặc Giám đốc POS_B bị chặn 403 ---
    switchSessionTo(uidLeadSale);
    const leadDial = await getDonChiTiet(new Request(`http://local/api/app/don-chi-tiet?id=${POS_A}:DH900&dial=1`));
    assert.equal(leadDial.status, 200);
    assert.equal(((await leadDial.json()) as { dialPhone?: string }).dialPhone, '0900006677');

    switchSessionTo(uidDirA);
    assert.equal((await getKhachGoi(new Request(`http://local/api/app/khach-goi?ref=${encodeURIComponent(custRef)}`))).status, 200);

    switchSessionTo(uidLeadCskh);
    assert.equal((await getKhachGoi(new Request(`http://local/api/app/khach-goi?ref=${encodeURIComponent(custRef)}`))).status, 403);

    switchSessionTo(uidDirB);
    assert.equal((await getKhachGoi(new Request(`http://local/api/app/khach-goi?ref=${encodeURIComponent(custRef)}`))).status, 403);

    // --- Bước kiểm 2: Công tắc mặc định TẮT -> gọi thẳng đường máy chủ S16.2 / S16.3 trả 404 ---
    switchSessionTo(uidA);
    assert.equal((await getGoiQuyen(new Request('http://local/api/app/goi-quyen'))).status, 404);
    assert.equal(
      (await postGoiQuyen(
        new Request('http://local/api/app/goi-quyen', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ action: 'grant', customerRef: custRef, recipientUserId: uidB, duration: 'today' }),
        }),
      )).status,
      404,
    );

    // --- Bước kiểm 2b: Bật công tắc `goi_cap_quyen_v1` trên bản thử ---
    raw.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?)').run(CALL_DELEGATION_FLAG_KEY, '1', nowIso);

    // B (không cầm khách) cố tình tự cấp quyền -> 403
    switchSessionTo(uidB);
    const bTryGrant = await postGoiQuyen(
      new Request('http://local/api/app/goi-quyen', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'grant', customerRef: custRef, recipientUserId: uidLeadCskh, duration: 'today' }),
      }),
    );
    assert.equal(bTryGrant.status, 403);

    // A cấp quyền cho B thời hạn "today" -> 200, B gọi được ngay
    switchSessionTo(uidA);
    const grantRes = await postGoiQuyen(
      new Request('http://local/api/app/goi-quyen', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'grant', customerRef: custRef, recipientUserId: uidB, duration: 'today' }),
      }),
    );
    assert.equal(grantRes.status, 200);
    const grantId = ((await grantRes.json()) as { grant: { id: string } }).grant.id;

    // Danh sách "Tôi đã cho ai gọi" của A và "Tôi được cho gọi khách nào" của B có đúng dòng, không lộ SĐT thật
    const listA = await (await getGoiQuyen(new Request('http://local/api/app/goi-quyen'))).json() as { grantedByMe: unknown[] };
    assert.equal(listA.grantedByMe.length, 1);
    assert.equal(JSON.stringify(listA).includes('0900006677'), false);

    switchSessionTo(uidB);
    const bNowCanDial = await getDonChiTiet(new Request(`http://local/api/app/don-chi-tiet?id=${POS_A}:DH900&dial=1`));
    assert.equal(bNowCanDial.status, 200);
    assert.equal(((await bNowCanDial.json()) as { dialPhone?: string }).dialPhone, '0900006677');

    // Mô phỏng sang ngày hôm sau (expiresAt đã qua) -> B tự mất quyền gọi (403)
    const savedGrantRow = raw.prepare("SELECT key, value FROM app_settings WHERE key LIKE 'call_grant:%'").get() as { key: string; value: string };
    const parsedGrants = JSON.parse(savedGrantRow.value) as { expiresAt: string }[];
    parsedGrants[0]!.expiresAt = '2020-01-01T00:00:00.000Z';
    raw.prepare('UPDATE app_settings SET value=? WHERE key=?').run(JSON.stringify(parsedGrants), savedGrantRow.key);

    const bNextDay = await getDonChiTiet(new Request(`http://local/api/app/don-chi-tiet?id=${POS_A}:DH900&dial=1`));
    assert.equal(bNextDay.status, 403, 'Sang ngày sau hết hạn hôm nay thì B phải bị chặn lại');

    // A cấp lại "7d" rồi bấm "Thu lại quyền" -> B mất quyền ngay
    switchSessionTo(uidA);
    const grant2 = await (await postGoiQuyen(
      new Request('http://local/api/app/goi-quyen', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'grant', customerRef: custRef, recipientUserId: uidB, duration: '7d' }),
      }),
    )).json() as { grant: { id: string } };
    void grantId;

    const revokeRes = await postGoiQuyen(
      new Request('http://local/api/app/goi-quyen', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'revoke', grantId: grant2.grant.id }),
      }),
    );
    assert.equal(revokeRes.status, 200);
    switchSessionTo(uidB);
    assert.equal((await getDonChiTiet(new Request(`http://local/api/app/don-chi-tiet?id=${POS_A}:DH900&dial=1`))).status, 403);

    // S16.3 Chuyển khách: thiếu lý do -> 400; người không cầm chuyển -> 403; A chuyển cho B có lý do -> B gọi được, A mờ (403) + B có thông báo
    const bTryTransfer = await postGoiQuyen(
      new Request('http://local/api/app/goi-quyen', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'transfer', customerRef: custRef, recipientUserId: uidA, reason: 'Thử trái phép' }),
      }),
    );
    assert.equal(bTryTransfer.status, 403);

    switchSessionTo(uidA);
    const emptyReason = await postGoiQuyen(
      new Request('http://local/api/app/goi-quyen', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'transfer', customerRef: custRef, recipientUserId: uidB, reason: ' ' }),
      }),
    );
    assert.equal(emptyReason.status, 400);

    const okTransfer = await postGoiQuyen(
      new Request('http://local/api/app/goi-quyen', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'transfer', customerRef: custRef, recipientUserId: uidB, reason: 'Bàn giao khách ca chiều' }),
      }),
    );
    assert.equal(okTransfer.status, 200);

    // Sau khi chuyển: A mất quyền gọi (403, holderCode = NV902), B thành người cầm mới (200) và nhận thông báo trong app
    const aAfterTransferView = await (await getDonChiTiet(new Request(`http://local/api/app/don-chi-tiet?id=${POS_A}:DH900`))).json() as { canDial: boolean; holderCode: string };
    assert.equal(aAfterTransferView.canDial, false);
    assert.equal(aAfterTransferView.holderCode, 'NV902');
    assert.equal((await getDonChiTiet(new Request(`http://local/api/app/don-chi-tiet?id=${POS_A}:DH900&dial=1`))).status, 403);

    switchSessionTo(uidB);
    assert.equal((await getDonChiTiet(new Request(`http://local/api/app/don-chi-tiet?id=${POS_A}:DH900&dial=1`))).status, 200);
    const bProfile = await (await getCaNhan()).json() as { notifications?: { kind: string; body: string }[] };
    assert.ok(bProfile.notifications?.some((n) => n.kind === 'customer_transfer' && n.body.includes('Bàn giao khách ca chiều')));

    // Tắt lại công tắc -> trả 404, ẩn toàn bộ cờ trên API chi tiết đơn
    raw.prepare('UPDATE app_settings SET value=? WHERE key=?').run('0', CALL_DELEGATION_FLAG_KEY);
    assert.equal((await getGoiQuyen(new Request('http://local/api/app/goi-quyen'))).status, 404);
    const afterOff = await (await getDonChiTiet(new Request(`http://local/api/app/don-chi-tiet?id=${POS_A}:DH900`))).json() as { goiCapQuyenEnabled: boolean; canManageCallGrant: boolean };
    assert.equal(afterOff.goiCapQuyenEnabled, false);
    assert.equal(afterOff.canManageCallGrant, false);
  } finally {
    logout();
    raw.close();
  }
});

void test('S17 + M9: ghi nhật ký mọi điểm chạm khách/đơn (mã khách + mã đơn đầy đủ, 0 SĐT thật), lọc trên web và chặn cứng khi nhật ký hỏng', async () => {
  const { raw } = emptyDb({ AUTH_SECRET, CHAT_SHARED_SECRET: CHAT_SECRET });
  const dir = mkdtempSync(join(tmpdir(), 'chat-s17-'));
  try {
    resetCustomerFindRateForTest();
    const today = todayVn();
    const nowIso = `${today}T05:00:00.000Z`;

    const uidA = await loginAs(raw, 'staff', { views: ['van-don', 'calls', 'customers'], posIds: [POS_A], team: 'cskh' });
    const uidB = await loginAs(raw, 'staff', { views: ['calls'], posIds: [POS_A], team: 'cskh' });
    const uidOwner = await loginAs(raw, 'owner');

    raw.prepare('INSERT INTO pos_users (id,pos_id,user_id,name,email,department,fetched_at) VALUES (?,?,?,?,?,?,?)')
      .run(`${POS_A}:pos_cskh_a`, POS_A, 'pos_cskh_a', 'NV910 - Phạm Mẫu CSKH', `${uidA}@test`, 'CSKH', nowIso);

    raw.prepare('INSERT INTO pos_customers (id,pos_id,customer_id,name,phone,assigned_user_id,order_count,purchased_amount,fetched_at) VALUES (?,?,?,?,?,?,2,1200000,?)')
      .run(`${POS_A}:CUS-777`, POS_A, 'CUS-777', 'Khách Mẫu Bảy Bảy', '0900007788', 'pos_cskh_a', nowIso);
    raw.prepare('INSERT INTO customer_stats (id,pos_id,phone,name,seller_id,orders,success_orders,success_net,updated_at) VALUES (?,?,?,?,?,2,2,1200000,?)')
      .run(`${POS_A}:0900007788`, POS_A, '0900007788', 'Khách Mẫu Bảy Bảy', 'pos_cskh_a', nowIso);
    raw.prepare(`INSERT INTO raw_pos_orders (id,pos_id,shop_id,source_order_id,phone,customer_id,customer_name,created_at,first_sent_at,status_code,seller_id,care_id,current_total,net_total,fetched_at)
      VALUES (?,?,'1','DH777','0900007788','CUS-777','Khách Mẫu Bảy Bảy',?,?,2,'pos_cskh_a','pos_cskh_a',1200000,1200000,?)`)
      .run(`${POS_A}:DH777`, POS_A, nowIso, nowIso, nowIso);
    const noteAt = `${today}T05:00:00`;
    raw.prepare('INSERT INTO customer_notes (id,pos_id,customer_id,phone,author_id,author_name,message,created_at,fetched_at) VALUES (?,?,?,?,?,?,?,?,?)')
      .run('note-777', POS_A, 'CUS-777', '0900007788', 'pos_cskh_a', 'NV910 - Phạm Mẫu CSKH', 'Gọi chăm đơn DH777', noteAt, nowIso);

    const ref = await phoneRef(POS_A, '0900007788');
    const switchSessionTo = (uid: string) => {
      (globalThis as { __testCookie?: string }).__testCookie = `thp_session=tok-${uid}`;
    };

    // 1. Nhân viên A thực hiện đủ các thao tác trên app
    switchSessionTo(uidA);
    assert.equal((await getKhachTim(new Request('http://local/api/app/khach-tim?q=0900007788'))).status, 200);
    assert.equal((await getDonThe(new Request(`http://local/api/app/don-the?id=${POS_A}:DH777`))).status, 200);
    assert.equal((await getKhachThe(new Request(`http://local/api/app/khach-the?ref=${encodeURIComponent(ref)}`))).status, 200);
    assert.equal((await getDonChiTiet(new Request(`http://local/api/app/don-chi-tiet?id=${POS_A}:DH777&from=chat`))).status, 200);
    assert.equal((await getDonChiTiet(new Request(`http://local/api/app/don-chi-tiet?id=${POS_A}:DH777&dial=1`))).status, 200);
    assert.equal((await getCuocGoiNv(new Request(`http://local/api/app/cuoc-goi-nv?authorId=pos_cskh_a&start=${today}&end=${today}`))).status, 200);
    // Vận đơn không phải mục của CSKH: nhân viên bị chặn, chủ hệ thống xem vẫn ghi nhật ký.
    assert.equal((await getVanDonS3(new Request(`http://local/api/app/van-don-s3?start=${today}&end=${today}&carrier=SPX`))).status, 403);
    switchSessionTo(uidOwner);
    assert.equal((await getVanDonS3(new Request(`http://local/api/app/van-don-s3?start=${today}&end=${today}&carrier=SPX`))).status, 200);
    switchSessionTo(uidA);
    assert.equal(
      (await postNhatKyXuat(
        new Request('http://local/api/app/nhat-ky-xuat', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ listType: 'share_orders', rowCount: 15, target: 'van-don:SPX 0900007788' }),
        }),
      )).status,
      200,
    );

    // 2. Nhân viên B không có quyền -> ghi đủ các dòng bị chặn
    switchSessionTo(uidB);
    assert.equal((await getDonThe(new Request(`http://local/api/app/don-the?id=${POS_A}:DH777`))).status, 403);
    assert.equal((await getKhachThe(new Request(`http://local/api/app/khach-the?ref=${encodeURIComponent(ref)}`))).status, 403);
    assert.equal((await getCuocGoiNv(new Request(`http://local/api/app/cuoc-goi-nv?authorId=pos_cskh_a&start=${today}&end=${today}`))).status, 403);

    // 3. Máy chủ Chat gửi Thẻ Khách & Thẻ Đơn -> tự báo sang /api/chat-noi-bo/nhat-ky và ghi vào audit_log
    const chatApp = createChatApp({
      dbFile: join(dir, 'chat.sqlite'),
      filesDir: join(dir, 'files'),
      secret: CHAT_SECRET,
      webUrl: 'http://web.local',
      timers: false,
      webFetcher: (async (input: RequestInfo | URL, init?: RequestInit) => {
        const u = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        if (u.endsWith('/api/chat-noi-bo/nhat-ky')) {
          return postChatAudit(new Request(u, init));
        }
        return new Response('{}', { status: 200 });
      }) as typeof fetch,
    });
    await new Promise<void>((r) => chatApp.server.listen(0, '127.0.0.1', r));
    const chatBase = `http://127.0.0.1:${(chatApp.server.address() as AddressInfo).port}`;
    try {
      chatApp.applyDirectory({
        people: [
          { uid: uidA, name: 'NV910 - Phạm Mẫu', title: 'CSKH', team: 'cskh' },
          { uid: uidB, name: 'NV911 - Bạn Mẫu', title: 'CSKH', team: 'cskh' },
        ],
      });
      const tkA = await signChatTicket(CHAT_SECRET, { uid: uidA, name: 'NV910 - Phạm Mẫu', demo: false, sid: '', exp: Date.now() + 3600_000 });
      await fetch(`${chatBase}/api/noi-quy`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${tkA}`, 'content-type': 'application/json' },
        body: JSON.stringify({ version: RULES_VERSION }),
      });
      const roomRes = await fetch(`${chatBase}/api/phong/rieng`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${tkA}`, 'content-type': 'application/json' },
        body: JSON.stringify({ uid: uidB }),
      });
      const room = (await roomRes.json()) as { id: string };

      const sendDon = await fetch(`${chatBase}/api/phong/${room.id}/tin`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${tkA}`, 'content-type': 'application/json' },
        body: JSON.stringify({ clientId: 'c-don-1', kind: 'don', payload: { posId: POS_A, orderId: 'DH777', statusName: 'Đang giao' } }),
      });
      assert.equal(sendDon.status, 200);

      const sendKhach = await fetch(`${chatBase}/api/phong/${room.id}/tin`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${tkA}`, 'content-type': 'application/json' },
        body: JSON.stringify({ clientId: 'c-khach-1', kind: 'khach', payload: { ref, posId: POS_A, name: 'Khách Mẫu Bảy Bảy', maskedPhone: '090•••7788' } }),
      });
      assert.equal(sendKhach.status, 200);
      await new Promise((r) => setTimeout(r, 40));
    } finally {
      await chatApp.close();
    }

    // Sai khoá nội bộ -> 403
    assert.equal(
      (await postChatAudit(new Request('http://web.local/api/chat-noi-bo/nhat-ky', { method: 'POST', headers: { [CHAT_SECRET_HEADER]: 'sai' }, body: '{}' }))).status,
      403,
    );

    // 4. Kiểm toàn bộ bảng audit_log: có đủ mọi hành động S17, tra được theo người / mã khách / mã đơn / ngày, và 0 dòng chứa SĐT thật!
    const allLogs = raw.prepare('SELECT action, target, detail, status FROM audit_log').all() as { action: string; target: string; detail: string; status: number }[];
    const actions = new Set(allLogs.map((r) => r.action));
    for (const expected of [
      'customer.search',
      'order.card.view',
      'customer.card.view',
      'order.view',
      'order.dial',
      'calls.history.view',
      'carrier.orders.view',
      'list.share',
      'order.denied',
      'customer.denied',
      'calls.history.denied',
      'chat.card.send',
    ]) {
      assert.ok(actions.has(expected), `Thiếu dòng nhật ký cho hành động: ${expected}`);
    }

    const dump = JSON.stringify(allLogs);
    assert.equal(dump.includes('0900007788'), false, 'TUYỆT ĐỐI không dòng nhật ký nào được chứa SĐT đầy đủ 0900007788');
    assert.ok(dump.includes('090•••7788'), 'SĐT trong nhật ký phải ở dạng che giữa');
    assert.ok(dump.includes('CUS-777'), 'Nhật ký phải ghi mã khách đầy đủ CUS-777 để tra ngược');
    assert.ok(dump.includes('DH777'), 'Nhật ký phải ghi mã đơn đầy đủ DH777 để tra ngược');

    // Chủ hệ thống lọc trên web (/api/audit -> auditLogPage) theo người, theo mã khách, theo mã đơn, theo ngày
    switchSessionTo(uidOwner);
    const byCustomer = await auditLogPage(new URLSearchParams(`q=CUS-777&from=${today}&to=${today}`), 50, 1);
    assert.ok(byCustomer.count >= 5, 'Lọc theo mã khách CUS-777 phải ra các hoạt động chạm tới khách đó');
    const byOrder = await auditLogPage(new URLSearchParams(`q=DH777&userId=${uidA}`), 50, 1);
    assert.ok(byOrder.count >= 3, 'Lọc kết hợp theo người + mã đơn DH777 phải hoạt động');

    // 5. Luật fail-closed của S17: nếu ghi nhật ký hỏng thì hoạt động lấy số đầy đủ (?dial=1 & /api/app/khach-goi) PHẢI bị từ chối!
    raw.exec("CREATE TRIGGER fail_audit_insert BEFORE INSERT ON audit_log BEGIN SELECT RAISE(ABORT, 'disk full'); END;");
    switchSessionTo(uidA);
    const brokenOrderDial = await getDonChiTiet(new Request(`http://local/api/app/don-chi-tiet?id=${POS_A}:DH777&dial=1`));
    assert.equal(brokenOrderDial.status, 503);
    assert.equal((await brokenOrderDial.text()).includes('0900007788'), false, 'Nhật ký hỏng thì tuyệt đối không trả số đầy đủ');

    const brokenCustDial = await getKhachGoi(new Request(`http://local/api/app/khach-goi?ref=${encodeURIComponent(ref)}`));
    assert.equal(brokenCustDial.status, 503);
    assert.equal((await brokenCustDial.text()).includes('0900007788'), false);
  } finally {
    logout();
    rmSync(dir, { recursive: true, force: true });
    raw.close();
  }
});
