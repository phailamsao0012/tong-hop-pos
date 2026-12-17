// Kiểm thử toàn diện Việc phải sửa lần 4 trên máy chủ (17/12/2026): N1–N10.
// Mọi dữ liệu kiểm thử là tên và số ảo (.test, 090000xxxx), kiểm đủ cả trường hợp được phép VÀ bị chặn.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { GET as getGoiQuyen, POST as postGoiQuyen } from '../app/api/app/goi-quyen/route';
import { GET as getKhachChiTiet } from '../app/api/app/khach-chi-tiet/route';
import { GET as getKhachGoi } from '../app/api/app/khach-goi/route';
import { GET as getWebCustomerDetail } from '../app/api/reports/customer-detail/route';
import { GET as getWebCustomersDetail } from '../app/api/reports/customers/detail/route';
import { createChatApp } from '../chat/app';
import { ChatError, RULES_VERSION, validateCardPayload } from '../chat/lib/kho';
import { zbsActionLinkProblem } from '../chat/lib/kiem-duyet';
import { demoAppTarget } from '../lib/auth/demo-account';
import { phoneRef } from '../lib/auth/phone-privacy';
import { CHAT_SECRET_HEADER, signChatTicket } from '../lib/chat/ve';
import { classifyApi } from '../lib/ops/audit';
import { rawJsonStatement } from '../lib/pancake/raw-json';
import {
  CALL_DELEGATION_FLAG_KEY,
  CUSTOMER_HOLDER_OVERRIDES_DDL,
  transferCustomerHolder,
} from '../lib/reports/call-access';
import {
  findCustomersAndOrders,
  isTrackingCodeCandidateQuery,
  loadAppCustomerCard,
  loadAppCustomerDetail,
} from '../lib/reports/customer-find';
import { POS } from '../lib/shared/report-model';
import { todayVn } from '../lib/shared/report-time';
import { emptyDb } from './support/d1-sqlite';
import { loginAs, logout } from './support/session';

const POS_A = POS[0]!.id;
const POS_B = POS[1]!.id;
const AUTH_SECRET = 'khoa-thu-lan-4-chi-dung-cho-unit-test-32b';
const CHAT_SECRET = 'khoa-noi-bo-chat-lan-4-1234567890';

const SAMPLE_ZBS_ROWS = [
  { label: 'Đơn chuyển đi', value: '18 đơn' },
  { label: 'Hoàn / Hủy', value: '2 / 1', alert: true },
];

void test('N1: người dùng thường bị chặn 403 khi gửi kind="zbs" (REST + kho.postMessage); 2 nút trên thẻ ZBS qua kiểm link chặt', async () => {
  // 1. Kiểm link đồng bộ trên validateCardPayload & zbsActionLinkProblem
  assert.equal(zbsActionLinkProblem('app://van-don?period=today&pos=sieu-vo-gao'), null);
  assert.equal(zbsActionLinkProblem('https://tonghopposmegatech.io.vn/bao-cao'), null);
  assert.ok(zbsActionLinkProblem('chuỗi tự do không phải link'), 'Phải chặn chuỗi tự do');
  assert.ok(zbsActionLinkProblem('javascript:alert(1)'), 'Phải chặn javascript:');
  assert.ok(zbsActionLinkProblem('http://tonghopposmegatech.io.vn/khong-https'), 'Phải chặn http không mã hoá');
  assert.ok(zbsActionLinkProblem('https://bit.ly/rut-gon'), 'Phải chặn link rút gọn');
  assert.ok(zbsActionLinkProblem('https://trang-la-lua-dao.example/login'), 'Phải chặn tên miền lạ');
  assert.ok(zbsActionLinkProblem('app://evil.example.com/steal'), 'Phải chặn host có dấu chấm giả mạo trên app://');
  assert.ok(zbsActionLinkProblem('app://van-don?next=https://bit.ly/abc'), 'Phải chặn nhúng link rút gọn trong tham số app://');
  assert.ok(zbsActionLinkProblem('app://cskh?phone=0901234567'), 'Phải chặn SĐT đầy đủ trong action');

  assert.throws(
    () =>
      validateCardPayload('zbs', {
        senderTag: 'cảnh báo',
        title: 'GIẢ THẺ HỆ THỐNG',
        intro: 'Mô tả',
        rows: SAMPLE_ZBS_ROWS,
        primaryTitle: 'Bấm ngay',
        primaryAction: 'https://trang-la.example/phishing',
      }),
    (err: unknown) => err instanceof ChatError && err.status === 400,
  );

  assert.throws(
    () =>
      validateCardPayload('zbs', {
        senderTag: 'cảnh báo',
        title: 'NÚT PHỤ CHỨA LINK RÚT GỌN',
        intro: 'Mô tả',
        rows: SAMPLE_ZBS_ROWS,
        primaryTitle: 'Mở app',
        primaryAction: 'app://van-don?period=today',
        secondaryTitle: 'Xem thêm',
        secondaryAction: 'https://tinyurl.com/ma-doc',
      }),
    (err: unknown) => err instanceof ChatError && err.status === 400,
  );

  // 2. Kiểm trên máy chủ Chat thật: người dùng thường bị chặn 403, chỉ /noi-bo/gui gửi được và vẫn bị chặn nếu Google Safe Browsing báo độc
  const dir = mkdtempSync(join(tmpdir(), 'chat-n1-'));
  let flagSafeBrowsing = false;
  const app = createChatApp({
    dbFile: join(dir, 'chat.sqlite'),
    filesDir: join(dir, 'files'),
    secret: CHAT_SECRET,
    timers: false,
    safeBrowsingKey: 'fake-sb-key-for-test',
    linkFetcher: (async () => {
      if (flagSafeBrowsing) {
        return new Response(
          JSON.stringify({ matches: [{ threat: { url: 'https://tonghopposmegatech.io.vn/co-ma-doc' } }] }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
    }) as typeof fetch,
  });

  await new Promise<void>((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;

  try {
    app.applyDirectory({
      people: [
        { uid: 'u-nv-1', name: 'NV801 - Nguyễn Mẫu', title: 'Sale', team: 'sale' },
        { uid: 'u-nv-2', name: 'NV802 - Trần Mẫu', title: 'Sale', team: 'sale' },
      ],
    });
    const tk1 = await signChatTicket(CHAT_SECRET, {
      uid: 'u-nv-1',
      name: 'NV801 - Nguyễn Mẫu',
      demo: false,
      sid: '',
      exp: Date.now() + 3600_000,
    });
    await fetch(`${base}/api/noi-quy`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tk1}`, 'content-type': 'application/json' },
      body: JSON.stringify({ version: RULES_VERSION }),
    });
    const roomRes = await fetch(`${base}/api/phong/rieng`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tk1}`, 'content-type': 'application/json' },
      body: JSON.stringify({ uid: 'u-nv-2' }),
    });
    const room = (await roomRes.json()) as { id: string };

    // Người dùng thường cố gửi kind="zbs" qua REST -> 403
    const userFakeZbs = await fetch(`${base}/api/phong/${room.id}/tin`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tk1}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        clientId: 'fake-zbs-1',
        kind: 'zbs',
        payload: {
          senderTag: 'gửi báo cáo',
          title: 'GIẢ HỆ THỐNG',
          intro: 'Thử giả thẻ',
          rows: SAMPLE_ZBS_ROWS,
          primaryTitle: 'Mở',
          primaryAction: 'app://van-don?period=today',
        },
      }),
    });
    assert.equal(userFakeZbs.status, 403);

    // Gọi thẳng kho.postMessage bằng uid thường (mô phỏng cả nhánh WS) -> 403
    assert.throws(
      () =>
        app.kho.postMessage(room.id, 'u-nv-1', {
          clientId: 'fake-zbs-ws',
          kind: 'ZBS',
          payload: {
            senderTag: 'gửi báo cáo',
            title: 'GIẢ HỆ THỐNG',
            intro: 'Thử giả thẻ',
            rows: SAMPLE_ZBS_ROWS,
            primaryTitle: 'Mở',
            primaryAction: 'app://van-don?period=today',
          },
        }),
      (err: unknown) => err instanceof ChatError && err.status === 403,
    );

    // Đường nội bộ /noi-bo/gui gửi thẻ ZBS chứa link lạ -> bị chặn 400
    const sysBadDomain = await fetch(`${base}/noi-bo/gui`, {
      method: 'POST',
      headers: { [CHAT_SECRET_HEADER]: CHAT_SECRET, 'content-type': 'application/json' },
      body: JSON.stringify({
        uid: 'u-nv-1',
        zbs: {
          senderTag: 'cảnh báo',
          title: 'LINK LẠ',
          intro: 'Không được qua',
          rows: SAMPLE_ZBS_ROWS,
          primaryTitle: 'Mở',
          primaryAction: 'https://domain-la-chua-duyet.org/abc',
        },
      }),
    });
    assert.equal(sysBadDomain.status, 400);

    // Đường nội bộ /noi-bo/gui gửi link thuộc tên miền quen nhưng bị Google Safe Browsing báo độc -> bị chặn 400
    flagSafeBrowsing = true;
    const sysMalware = await fetch(`${base}/noi-bo/gui`, {
      method: 'POST',
      headers: { [CHAT_SECRET_HEADER]: CHAT_SECRET, 'content-type': 'application/json' },
      body: JSON.stringify({
        uid: 'u-nv-1',
        zbs: {
          senderTag: 'cảnh báo',
          title: 'LINK BỊ BÁO ĐỘC',
          intro: 'Safe Browsing chặn',
          rows: SAMPLE_ZBS_ROWS,
          primaryTitle: 'Mở',
          primaryAction: 'https://tonghopposmegatech.io.vn/co-ma-doc',
        },
      }),
    });
    assert.equal(sysMalware.status, 400);
    flagSafeBrowsing = false;

    // Đường nội bộ /noi-bo/gui gửi thẻ ZBS hợp lệ với app:// -> 200
    const sysOk = await fetch(`${base}/noi-bo/gui`, {
      method: 'POST',
      headers: { [CHAT_SECRET_HEADER]: CHAT_SECRET, 'content-type': 'application/json' },
      body: JSON.stringify({
        uid: 'u-nv-1',
        zbs: {
          senderTag: 'báo cáo 17h',
          title: 'BÁO CÁO VẬN ĐƠN 17H',
          intro: 'Số trong ngày theo giờ gửi',
          rows: SAMPLE_ZBS_ROWS,
          primaryTitle: 'Mở Vận đơn',
          primaryAction: 'app://van-don?period=today',
          secondaryTitle: 'Xem cả tháng',
          secondaryAction: 'https://tonghopposmegatech.io.vn/',
        },
      }),
    });
    assert.equal(sysOk.status, 200);
  } finally {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

void test('N2: tra mã vận đơn CHỈ chạy khi chuỗi có CẢ chữ và số; gõ tên không dấu viết liền chạy 0 câu quét JSON vận đơn', async () => {
  assert.equal(isTrackingCodeCandidateQuery('nguyenvanthao'), false);
  assert.equal(isTrackingCodeCandidateQuery('sieu-vo-gao'), false);
  assert.equal(isTrackingCodeCandidateQuery('0901234567'), false);
  assert.equal(isTrackingCodeCandidateQuery('SPX12'), false);
  assert.equal(isTrackingCodeCandidateQuery('SPXVN059990'), true);
  assert.equal(isTrackingCodeCandidateQuery('GHN-882910'), true);

  const { db, raw } = emptyDb({ AUTH_SECRET });
  try {
    const today = todayVn();
    const nowIso = `${today}T03:00:00.000Z`;
    raw.prepare(
      `INSERT INTO raw_pos_orders (id,pos_id,shop_id,source_order_id,phone,customer_id,customer_name,created_at,first_sent_at,status_code,seller_id,current_total,net_total,fetched_at)
       VALUES (?,?,'1','DH-N2','0900008123','CUS-N2','Khách Mẫu N2',?,?,2,'pos_1',500000,500000,?)`,
    ).run(`${POS_A}:DH-N2`, POS_A, nowIso, nowIso, nowIso);
    await db.batch([
      rawJsonStatement(db, `${POS_A}:DH-N2`, JSON.stringify({ partner: { partner_name: 'SPX Express', extend_code: 'SPXVN889900' } })),
    ]);

    const executedSql: string[] = [];
    const spyDb = new Proxy(db, {
      get(target, prop, receiver) {
        if (prop === 'prepare') {
          return (sql: string) => {
            executedSql.push(sql);
            return target.prepare(sql);
          };
        }
        return Reflect.get(target, prop, receiver);
      },
    });

    const owner = { userId: 'u-owner', email: 'o@demo.test', role: 'owner' as const, views: null, posIds: null, team: 'all' as const };

    // Gõ tên không dấu viết liền "nguyenvanthao" (không khớp khách nào) -> 0 câu SQL chứa extend_code!
    executedSql.length = 0;
    const byPlainLetters = await findCustomersAndOrders(spyDb, owner, 'nguyenvanthao');
    assert.equal(byPlainLetters.orders.length, 0);
    assert.equal(
      executedSql.some((s) => s.includes('extend_code')),
      false,
      'Gõ chữ liền không có số tuyệt đối không được quét JSON extend_code',
    );

    // Gõ mã có cả chữ lẫn số "SPXVN889900" -> chạy đúng câu tra mã vận đơn và trả ra DH-N2
    executedSql.length = 0;
    const byTracking = await findCustomersAndOrders(spyDb, owner, 'SPXVN889900');
    assert.equal(byTracking.orders.length, 1);
    assert.equal(byTracking.orders[0]!.orderId, 'DH-N2');
    assert.equal(executedSql.some((s) => s.includes('extend_code')), true);
  } finally {
    raw.close();
  }
});

void test('N3, N4, N5, N6: trả 2 route khách của web về nguyên bản 1576dcb9, tách /api/app/khach-chi-tiet và dừng ngay khi sai POS', async () => {
  const { db, raw } = emptyDb({ AUTH_SECRET });
  try {
    const today = todayVn();
    raw.prepare('INSERT INTO pos_customers (id,pos_id,customer_id,name,phone,assigned_user_id,order_count,purchased_amount,fetched_at) VALUES (?,?,?,?,?,?,1,800000,?)')
      .run(`${POS_A}:CUS-N4`, POS_A, 'CUS-N4', 'Khách Mẫu N4', '0900004567', 'pos_holder_n4', today);
    raw.prepare('INSERT INTO customer_stats (id,pos_id,phone,name,seller_id,orders,success_orders,success_net,updated_at) VALUES (?,?,?,?,?,1,1,800000,?)')
      .run(`${POS_A}:0900004567`, POS_A, '0900004567', 'Khách Mẫu N4', 'pos_holder_n4', today);

    const refA = await phoneRef(POS_A, '0900004567');
    assert.equal(demoAppTarget('/api/demo-app/app/khach-chi-tiet'), '/api/app/khach-chi-tiet');

    // N3: Web mở /api/reports/customers/detail KHÔNG tự ghi audit trong route (worker classifyApi đã đảm nhận 1 dòng duy nhất)
    await loginAs(raw, 'owner');
    const beforeAuditCount = (raw.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action='customer.view'").get() as { n: number }).n;
    const webDetailRes = await getWebCustomersDetail(new Request(`http://local/api/reports/customers/detail?ref=${encodeURIComponent(refA)}`));
    assert.equal(webDetailRes.status, 200);
    const afterRouteAuditCount = (raw.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action='customer.view'").get() as { n: number }).n;
    assert.equal(afterRouteAuditCount - beforeAuditCount, 0, 'Route web customers/detail không được ghi trùng customer.view');
    assert.deepEqual(classifyApi('GET', '/api/reports/customers/detail', new URLSearchParams()), {
      action: 'customer.view',
      target: 'GET /api/reports/customers/detail',
    });
    assert.equal(classifyApi('GET', '/api/app/khach-chi-tiet', new URLSearchParams()), null, 'Worker không ghi đè lần 2 lên /api/app/khach-chi-tiet');

    // N4: Tài khoản KHÔNG có quyền trang 'customers'/'customer360' dù chính là người cầm khách mở /api/reports/customer-detail bằng ref trên web vẫn bị 403 như cũ!
    const uidHolderNoCustomerPage = await loginAs(raw, 'staff', { views: ['sale-overview'], posIds: [POS_A], team: 'sale' });
    raw.prepare('INSERT INTO pos_users (id,pos_id,user_id,email,name,fetched_at) VALUES (?,?,?,?,?,?)')
      .run(`${POS_A}:pos_holder_n4`, POS_A, 'pos_holder_n4', `${uidHolderNoCustomerPage}@test`, 'NV940 - Người Cầm SALE', today);

    const webRefDenied = await getWebCustomerDetail(
      new Request(`http://local/api/reports/customer-detail?ref=${encodeURIComponent(refA)}&from=app`, {
        headers: { 'X-Megatech-Client': 'ios' },
      }),
    );
    assert.equal(webRefDenied.status, 403, 'N4 + N5: Web customer-detail phải giữ nguyên 403 dù người gọi tự gắn from=app hay header ios');

    // Trong khi đó cùng tài khoản người cầm khách gọi đường riêng /api/app/khach-chi-tiet -> 200 kèm đúng 1 dòng audit customer.view
    const appAllowed = await getKhachChiTiet(new Request(`http://local/api/app/khach-chi-tiet?ref=${encodeURIComponent(refA)}`));
    assert.equal(appAllowed.status, 200);
    const appAuditRows = raw.prepare("SELECT action, detail FROM audit_log WHERE action='customer.view'").all() as { action: string; detail: string }[];
    assert.equal(appAuditRows.length, 1);
    assert.ok(appAuditRows[0]!.detail.includes('CUS-N4'));

    // N6: Tài khoản chỉ có POS_B mở khách thuộc POS_A -> dừng ngay ở bước kiểm POS, chạy 0 câu SQL trên DB!
    let dbQueriesOnBlockedPos = 0;
    const zeroQueryDb = new Proxy(db, {
      get(target, prop, receiver) {
        if (prop === 'prepare' || prop === 'batch') {
          return () => {
            dbQueriesOnBlockedPos += 1;
            throw new Error('N6 vi phạm: đã bị chặn POS nhưng vẫn chạy câu SQL kiểm quyền/hồ sơ!');
          };
        }
        return Reflect.get(target, prop, receiver);
      },
    });
    const staffPosB = {
      userId: 'u-only-pos-b',
      email: 'b@demo.test',
      role: 'staff' as const,
      views: ['customers'],
      posIds: [POS_B],
      team: 'sale' as const,
    };
    const blockedDetail = await loadAppCustomerDetail(zeroQueryDb, staffPosB, { ref: refA });
    assert.equal(blockedDetail.status, 403);
    const blockedCard = await loadAppCustomerCard(zeroQueryDb, staffPosB, refA);
    assert.equal(blockedCard.status, 403);
    assert.equal(dbQueriesOnBlockedPos, 0, 'Ngoài phạm vi POS phải dừng tức thì với 0 câu truy vấn DB');
  } finally {
    logout();
    raw.close();
  }
});

void test('N7, N8, N9, N10: chuyển khách không sửa pos_customers (không mất sau đồng bộ Pancake), 0 dòng local-..., 0 SĐT trong app_settings, thông báo chat chỉ chạy khi bật công tắc', async () => {
  const { db, raw } = emptyDb({ AUTH_SECRET });
  try {
    const today = todayVn();
    const nowIso = `${today}T06:00:00.000Z`;

    const uidA = await loginAs(raw, 'staff', { views: ['sale-overview'], posIds: [POS_A], team: 'sale' });
    const uidB = await loginAs(raw, 'staff', { views: ['sale-overview'], posIds: [POS_A], team: 'sale' });

    raw.prepare('INSERT INTO hr_employees (id,code,full_name,email,status,main_user_id) VALUES (?,?,?,?,?,?)')
      .run('emp-n7-a', 'NV701', 'Lê Cầm Cũ', `${uidA}@test`, 'chinh_thuc', uidA);
    raw.prepare('INSERT INTO hr_pos_team (pos_user_id,employee_id,employee_name,team,department,status) VALUES (?,?,?,?,?,?)')
      .run('pos_n7_a', 'emp-n7-a', 'Lê Cầm Cũ SALE', 'sale', 'Team 1', 'chinh_thuc');

    raw.prepare('INSERT INTO hr_employees (id,code,full_name,email,status,main_user_id) VALUES (?,?,?,?,?,?)')
      .run('emp-n7-b', 'NV702', 'Trần Nhận Mới', `${uidB}@test`, 'chinh_thuc', uidB);
    raw.prepare('INSERT INTO hr_pos_team (pos_user_id,employee_id,employee_name,team,department,status) VALUES (?,?,?,?,?,?)')
      .run('pos_n7_b', 'emp-n7-b', 'Trần Nhận Mới SALE', 'sale', 'Team 1', 'chinh_thuc');

    raw.prepare('INSERT INTO pos_users (id,pos_id,user_id,name,email,department,fetched_at) VALUES (?,?,?,?,?,?,?)')
      .run(`${POS_A}:pos_n7_a`, POS_A, 'pos_n7_a', 'NV701 - Lê Cầm Cũ SALE', `${uidA}@test`, 'Sale', nowIso);
    raw.prepare('INSERT INTO pos_users (id,pos_id,user_id,name,email,department,fetched_at) VALUES (?,?,?,?,?,?,?)')
      .run(`${POS_A}:pos_n7_b`, POS_A, 'pos_n7_b', 'NV702 - Trần Nhận Mới SALE', `${uidB}@test`, 'Sale', nowIso);

    raw.prepare('INSERT INTO pos_customers (id,pos_id,customer_id,name,phone,assigned_user_id,order_count,purchased_amount,fetched_at) VALUES (?,?,?,?,?,?,1,900000,?)')
      .run(`${POS_A}:CUS-N7`, POS_A, 'CUS-N7', 'Khách Mẫu N7', '0900009191', 'pos_n7_a', nowIso);

    const refReal = await phoneRef(POS_A, '0900009191');
    const refMissing = await phoneRef(POS_A, '0900009292');
    const switchSessionTo = (uid: string) => {
      (globalThis as { __testCookie?: string }).__testCookie = `thp_session=tok-${uid}`;
    };

    // N10 (khi công tắc TẮT): gọi trực tiếp hàm transferCustomerHolder cũng phải trả 404 và KHÔNG gửi tin chat
    const chatSent: { uid: string; text: string; tomTat: string }[] = [];
    const actorA = {
      userId: uidA,
      email: `${uidA}@test`,
      displayName: 'NV701 - Lê Cầm Cũ',
      role: 'staff' as const,
      views: ['sale-overview'],
      posIds: [POS_A],
      team: 'sale' as const,
    };
    const offRes = await transferCustomerHolder(db, actorA, {
      customerRef: refReal,
      recipientUserId: uidB,
      reason: 'Thử khi công tắc đang tắt',
      notifyChat: async (uid, text, tomTat) => {
        chatSent.push({ uid, text, tomTat });
      },
    });
    assert.equal(offRes.ok, false);
    if (!offRes.ok) assert.equal(offRes.status, 404);
    assert.equal(chatSent.length, 0, 'Công tắc tắt thì tuyệt đối không được gửi tin chat');

    // Áp bảng đề xuất N7 `customer_holder_overrides` trên bản thử và bật công tắc `goi_cap_quyen_v1`
    raw.exec(CUSTOMER_HOLDER_OVERRIDES_DDL);
    raw.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?)').run(CALL_DELEGATION_FLAG_KEY, '1', nowIso);

    // N8: Khách chưa có dòng trong `pos_customers` -> trả 404, tuyệt đối KHÔNG tự thêm dòng `local-...` vào `pos_customers`!
    const missingRes = await transferCustomerHolder(db, actorA, {
      customerRef: refMissing,
      recipientUserId: uidB,
      reason: 'Khách chưa đồng bộ',
      notifyChat: async (uid, text, tomTat) => {
        chatSent.push({ uid, text, tomTat });
      },
    });
    assert.equal(missingRes.ok, false);
    if (!missingRes.ok) assert.equal(missingRes.status, 404);
    const localRows = raw.prepare("SELECT COUNT(*) AS n FROM pos_customers WHERE id LIKE '%local-%' OR customer_id LIKE 'local-%'").get() as { n: number };
    assert.equal(localRows.n, 0, 'N8: Tuyệt đối không được tạo dòng local-... trong pos_customers');

    // N9: Cấp quyền gọi (kể cả khi một khách khác có customer_id vô tình mang chuỗi số giống SĐT) -> 0 SĐT thật trong app_settings!
    raw.prepare('INSERT INTO pos_customers (id,pos_id,customer_id,name,phone,assigned_user_id,order_count,purchased_amount,fetched_at) VALUES (?,?,?,?,?,?,1,300000,?)')
      .run(`${POS_A}:0900009393`, POS_A, '0900009393', 'Khách Mã Giống SĐT', '0900009393', 'pos_n7_a', nowIso);
    const refPhoneLikeId = await phoneRef(POS_A, '0900009393');

    switchSessionTo(uidA);
    assert.equal(
      (await postGoiQuyen(
        new Request('http://local/api/app/goi-quyen', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ action: 'grant', customerRef: refReal, recipientUserId: uidB, duration: 'today' }),
        }),
      )).status,
      200,
    );
    assert.equal(
      (await postGoiQuyen(
        new Request('http://local/api/app/goi-quyen', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ action: 'grant', customerRef: refPhoneLikeId, recipientUserId: uidB, duration: 'today' }),
        }),
      )).status,
      200,
    );

    // N7 + N10: Chuyển khách CUS-N7 từ A sang B
    const transferOk = await transferCustomerHolder(db, actorA, {
      customerRef: refReal,
      recipientUserId: uidB,
      reason: 'Bàn giao chăm sóc chuyên sâu',
      notifyChat: async (uid, text, tomTat) => {
        chatSent.push({ uid, text, tomTat });
      },
    });
    assert.equal(transferOk.ok, true);
    if (transferOk.ok) {
      assert.equal(transferOk.storage, 'table', 'Khi bảng customer_holder_overrides đã tạo thì phải lưu vào bảng riêng');
      assert.equal(transferOk.newHolderCode, 'NV702');
    }
    assert.equal(chatSent.length, 1, 'N10: Khi công tắc bật thì gửi đúng 1 tin hệ thống cho người nhận');
    assert.equal(chatSent[0]!.uid, uidB);
    assert.equal(chatSent[0]!.text.includes('0900009191'), false, 'Tin chat thông báo chuyển khách phải che SĐT');

    // Kiểm tra N7: cột assigned_user_id trong `pos_customers` VẪN giữ nguyên 'pos_n7_a', và mô phỏng Pancake đồng bộ ghi đè lại 'pos_n7_a' -> người cầm hiệu lực VẪN là B!
    const rawPosCust = raw.prepare('SELECT assigned_user_id FROM pos_customers WHERE id=?').get(`${POS_A}:CUS-N7`) as { assigned_user_id: string };
    assert.equal(rawPosCust.assigned_user_id, 'pos_n7_a', 'N7: Không được sửa bảng pos_customers');

    // Mô phỏng Pancake sync chạy ghi đè lại bảng pos_customers từ dữ liệu Pancake
    raw.prepare('UPDATE pos_customers SET assigned_user_id=?, fetched_at=? WHERE id=?').run('pos_n7_a', new Date().toISOString(), `${POS_A}:CUS-N7`);

    // Sau khi Pancake đồng bộ đè lại: B vẫn gọi được (200), A vẫn bị chặn (403)!
    switchSessionTo(uidB);
    assert.equal((await getKhachGoi(new Request(`http://local/api/app/khach-goi?ref=${encodeURIComponent(refReal)}`))).status, 200);
    switchSessionTo(uidA);
    assert.equal((await getKhachGoi(new Request(`http://local/api/app/khach-goi?ref=${encodeURIComponent(refReal)}`))).status, 403);

    // Kiểm tra N9: Quét TOÀN BỘ khoá và giá trị trong `app_settings` -> 0 SĐT đầy đủ lọt vào bảng cài đặt!
    const allSettings = raw.prepare('SELECT key, value FROM app_settings').all() as { key: string; value: string }[];
    const settingsDump = JSON.stringify(allSettings);
    assert.equal(settingsDump.includes('0900009191'), false, 'N9: Không được có SĐT 0900009191 trong app_settings');
    assert.equal(settingsDump.includes('0900009393'), false, 'N9: Kể cả customer_id giống SĐT cũng phải được băm, không lưu số thô trong app_settings');
    assert.equal(/(?<![\d+])(?:\+?84|0)\d{9,10}(?!\d)/.test(settingsDump), false, 'N9: Toàn bộ app_settings không chứa bất kỳ SĐT 10–11 số nào');

    // Tắt lại công tắc về mặc định OFF
    raw.prepare('DELETE FROM app_settings WHERE key=?').run(CALL_DELEGATION_FLAG_KEY);
    assert.equal((await getGoiQuyen(new Request('http://local/api/app/goi-quyen'))).status, 404);
  } finally {
    logout();
    raw.close();
  }
});
