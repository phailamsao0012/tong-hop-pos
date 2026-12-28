// Kiểm thử toàn diện Việc sửa lần 5 trên máy chủ (17/12/2026): B1, B2, B3 (kèm đồng bộ đếm cuộc gọi D1).
// Mọi dữ liệu kiểm thử là tên và số ảo (.test, 090000xxxx), kiểm đủ cả trường hợp được phép VÀ bị chặn.
import assert from 'node:assert/strict';
import test from 'node:test';
import { env } from 'cloudflare:workers';
import { GET as getGoiQuyen, POST as postGoiQuyen } from '../app/api/app/goi-quyen/route';
import { GET as getKhachGoi } from '../app/api/app/khach-goi/route';
import { openPhoneRef, phoneRef } from '../lib/auth/phone-privacy';
import { loadScopedStaffCallsS7 } from '../lib/reports/app-s2-s3';
import {
  CALL_DELEGATION_FLAG_KEY,
  containsRawPhoneInText,
  CUSTOMER_HOLDER_OVERRIDES_DDL,
  listCallDelegationState,
  revokeCustomerCallPermission,
  safeCustomerGrantKeyId,
  transferCustomerHolder,
  type StoredCallGrant,
} from '../lib/reports/call-access';
import { findCustomersAndOrders } from '../lib/reports/customer-find';
import { POS } from '../lib/shared/report-model';
import { todayVn } from '../lib/shared/report-time';
import { emptyDb } from './support/d1-sqlite';
import { loginAs, logout } from './support/session';

const POS_A = POS[0]!.id;
const AUTH_SECRET_1 = 'khoa-thu-lan-5-hmac-secret-mot-32bytes';
const AUTH_SECRET_2 = 'khoa-thu-lan-5-hmac-secret-hai-32bytes';

void test('B1: transferCustomerHolder chặn 400 mọi lý do chứa SĐT (viết liền, cách, chấm, +84) và cho qua lý do hợp lệ', async () => {
  assert.equal(containsRawPhoneInText('Khách nhắn gọi qua số 0900008181 chiều nay'), true);
  assert.equal(containsRawPhoneInText('Số mới: 090 000 8181'), true);
  assert.equal(containsRawPhoneInText('Liên hệ +84.900.008.181'), true);
  assert.equal(containsRawPhoneInText('Gọi (098) 000-8282'), true);
  assert.equal(containsRawPhoneInText('Bàn giao đại lý khu vực miền Tây chăm sóc vụ Đông Xuân'), false);

  const { db, raw } = emptyDb({ AUTH_SECRET: AUTH_SECRET_1 });
  try {
    const today = todayVn();
    const nowIso = `${today}T06:00:00.000Z`;
    raw.exec(CUSTOMER_HOLDER_OVERRIDES_DDL);
    raw.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?)').run(CALL_DELEGATION_FLAG_KEY, '1', nowIso);

    const uidA = await loginAs(raw, 'staff', { views: ['sale-overview'], posIds: [POS_A], team: 'sale' });
    const uidB = await loginAs(raw, 'staff', { views: ['sale-overview'], posIds: [POS_A], team: 'sale' });

    raw.prepare('INSERT INTO hr_employees (id,code,full_name,email,status,main_user_id) VALUES (?,?,?,?,?,?)')
      .run('emp-b1-a', 'NV801', 'Người Cầm A', `${uidA}@test`, 'chinh_thuc', uidA);
    raw.prepare('INSERT INTO hr_pos_team (pos_user_id,employee_id,employee_name,team,department,status) VALUES (?,?,?,?,?,?)')
      .run('pos_b1_a', 'emp-b1-a', 'Người Cầm A SALE', 'sale', 'Team 1', 'chinh_thuc');

    raw.prepare('INSERT INTO hr_employees (id,code,full_name,email,status,main_user_id) VALUES (?,?,?,?,?,?)')
      .run('emp-b1-b', 'NV802', 'Người Nhận B', `${uidB}@test`, 'chinh_thuc', uidB);
    raw.prepare('INSERT INTO hr_pos_team (pos_user_id,employee_id,employee_name,team,department,status) VALUES (?,?,?,?,?,?)')
      .run('pos_b1_b', 'emp-b1-b', 'Người Nhận B SALE', 'sale', 'Team 1', 'chinh_thuc');

    raw.prepare('INSERT INTO pos_customers (id,pos_id,customer_id,name,phone,assigned_user_id,order_count,purchased_amount,fetched_at) VALUES (?,?,?,?,?,?,1,500000,?)')
      .run(`${POS_A}:CUS-B1`, POS_A, 'CUS-B1', 'Khách Mẫu B1', '0900008181', 'pos_b1_a', nowIso);

    const ref = await phoneRef(POS_A, '0900008181');
    const chatSent: string[] = [];
    const actorA = {
      userId: uidA,
      email: `${uidA}@test`,
      displayName: 'NV801 - Người Cầm A',
      role: 'staff' as const,
      views: ['sale-overview'],
      posIds: [POS_A],
      team: 'sale' as const,
    };

    for (const badReason of [
      'Gọi số 0900008181 giúp mình',
      'Đổi sang số 090 000 8181 nhé',
      'Zalo +84.900.008.181',
    ]) {
      const blocked = await transferCustomerHolder(db, actorA, {
        customerRef: ref,
        recipientUserId: uidB,
        reason: badReason,
        notifyChat: async (_uid, text) => {
          chatSent.push(text);
        },
      });
      assert.equal(blocked.ok, false, `Phải chặn lý do chứa SĐT: ${badReason}`);
      if (!blocked.ok) assert.equal(blocked.status, 400);
    }
    assert.equal(chatSent.length, 0, 'Lý do bị chặn 400 không được gửi bất kỳ tin chat nào');
    const overrideCount = raw.prepare('SELECT COUNT(*) AS n FROM customer_holder_overrides').get() as { n: number };
    assert.equal(overrideCount.n, 0, 'Lý do bị chặn 400 không được ghi vào bảng override');

    // Trường hợp được phép: lý do sạch không có SĐT -> 200
    const okRes = await transferCustomerHolder(db, actorA, {
      customerRef: ref,
      recipientUserId: uidB,
      reason: 'Chuyển phụ trách theo địa bàn mới',
      notifyChat: async (_uid, text) => {
        chatSent.push(text);
      },
    });
    assert.equal(okRes.ok, true);
    assert.equal(chatSent.length, 1);
  } finally {
    logout();
    raw.close();
  }
});

void test('B2: safeCustomerGrantKeyId dùng HMAC-SHA256 có khoá bí mật AUTH_SECRET (cùng khoá với phoneRef, khác khoá ra khác mã băm)', async () => {
  const { raw } = emptyDb({ AUTH_SECRET: AUTH_SECRET_1 });
  try {
    // Mã khách UUID bình thường giữ nguyên
    assert.equal(await safeCustomerGrantKeyId(POS_A, 'cust-uuid-9988'), 'cust-uuid-9988');

    // Mã khách có dạng giống SĐT phải băm bằng HMAC-SHA256 phụ thuộc vào AUTH_SECRET
    const hashSecret1 = await safeCustomerGrantKeyId(POS_A, '0900008383');
    assert.match(hashSecret1, /^cid_[0-9a-f]{24}$/);
    assert.equal(hashSecret1.includes('0900008383'), false);

    // Đổi AUTH_SECRET -> kết quả băm phải đổi hoàn toàn (chứng minh không phải SHA-256 chuỗi cố định)
    Object.assign(env, { AUTH_SECRET: AUTH_SECRET_2 });
    const hashSecret2 = await safeCustomerGrantKeyId(POS_A, '0900008383');
    assert.match(hashSecret2, /^cid_[0-9a-f]{24}$/);
    assert.notEqual(hashSecret1, hashSecret2, 'Đổi khoá AUTH_SECRET phải cho ra mã HMAC khác');
  } finally {
    raw.close();
  }
});

void test('B3a: findCustomersAndOrders chỉ đọc công tắc goi_cap_quyen_v1 đúng 1 lần ngoài vòng lặp kết quả', async () => {
  const { db, raw } = emptyDb({ AUTH_SECRET: AUTH_SECRET_1 });
  try {
    const today = todayVn();
    const nowIso = `${today}T06:00:00.000Z`;
    const uidStaff = await loginAs(raw, 'staff', { views: ['calls'], posIds: [POS_A], team: 'cskh' });
    raw.prepare('INSERT INTO hr_employees (id,code,full_name,email,status,main_user_id) VALUES (?,?,?,?,?,?)')
      .run('emp-b3-s', 'NV810', 'Nhân Viên B3', `${uidStaff}@test`, 'chinh_thuc', uidStaff);
    raw.prepare('INSERT INTO hr_pos_team (pos_user_id,employee_id,employee_name,team,department,status) VALUES (?,?,?,?,?,?)')
      .run('pos_b3_s', 'emp-b3-s', 'Nhân Viên B3 CSKH', 'cskh', 'CSKH 1', 'chinh_thuc');

    for (let i = 1; i <= 6; i++) {
      const phone = `090000710${i}`;
      raw.prepare('INSERT INTO pos_customers (id,pos_id,customer_id,name,phone,assigned_user_id,order_count,purchased_amount,fetched_at) VALUES (?,?,?,?,?,?,2,600000,?)')
        .run(`${POS_A}:CUS-B3-${i}`, POS_A, `CUS-B3-${i}`, `Khách Mẫu Tìm B3 ${i}`, phone, 'pos_b3_s', nowIso);
    }

    let flagReads = 0;
    const spiedDb = new Proxy(db, {
      get(target, prop, receiver) {
        if (prop === 'prepare') {
          return (sql: string) => {
            const stmt = target.prepare(sql);
            if (sql.includes('FROM app_settings')) {
              return new Proxy(stmt, {
                get(sTarget, sProp, sReceiver) {
                  if (sProp === 'bind') {
                    return (...args: unknown[]) => {
                      if (args.includes(CALL_DELEGATION_FLAG_KEY)) flagReads++;
                      return sTarget.bind(...args);
                    };
                  }
                  const v = Reflect.get(sTarget, sProp, sReceiver);
                  return typeof v === 'function' ? v.bind(sTarget) : v;
                },
              });
            }
            return stmt;
          };
        }
        const val = Reflect.get(target, prop, receiver);
        return typeof val === 'function' ? val.bind(target) : val;
      },
    });

    const staffViewer = {
      userId: uidStaff,
      email: `${uidStaff}@test`,
      role: 'staff' as const,
      views: ['calls'],
      posIds: [POS_A],
      team: 'cskh' as const,
    };

    const res = await findCustomersAndOrders(spiedDb, staffViewer, 'Khách Mẫu Tìm B3');
    assert.equal(res.customers.length, 6);
    assert.equal(flagReads, 1, `Phải đọc công tắc đúng 1 lần cho cả 6 kết quả (thực tế: ${flagReads})`);
  } finally {
    logout();
    raw.close();
  }
});

void test('B3b: khi customer_id giống SĐT đã bị băm HMAC, listCallDelegationState vẫn trả đủ customerRef và cấp trên (Leader) vẫn thu hồi được quyền gọi', async () => {
  const { db, raw } = emptyDb({ AUTH_SECRET: AUTH_SECRET_1 });
  try {
    const today = todayVn();
    const nowIso = `${today}T06:00:00.000Z`;
    raw.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?)').run(CALL_DELEGATION_FLAG_KEY, '1', nowIso);

    const uidHolder = await loginAs(raw, 'staff', { views: ['calls'], posIds: [POS_A], team: 'cskh' });
    const uidRecipient = await loginAs(raw, 'staff', { views: ['calls'], posIds: [POS_A], team: 'cskh' });
    const uidLeader = await loginAs(raw, 'lead', { views: ['calls', 'cskh-overview'], posIds: [POS_A], team: 'cskh' });
    const uidStranger = await loginAs(raw, 'staff', { views: ['calls'], posIds: [POS_A], team: 'cskh' });

    const seedStaff = (empId: string, code: string, name: string, uid: string, posUid: string) => {
      raw.prepare('INSERT INTO hr_employees (id,code,full_name,email,status,main_user_id) VALUES (?,?,?,?,?,?)')
        .run(empId, code, name, `${uid}@test`, 'chinh_thuc', uid);
      raw.prepare('INSERT INTO hr_pos_team (pos_user_id,employee_id,employee_name,team,department,status) VALUES (?,?,?,?,?,?)')
        .run(posUid, empId, `${name} CSKH`, 'cskh', 'CSKH 1', 'chinh_thuc');
      raw.prepare('INSERT INTO pos_users (id,pos_id,user_id,name,email,department,fetched_at) VALUES (?,?,?,?,?,?,?)')
        .run(`${POS_A}:${posUid}`, POS_A, posUid, `${code} - ${name} CSKH`, `${uid}@test`, 'CSKH', nowIso);
    };
    seedStaff('emp-h', 'NV821', 'Trần Cầm Khách', uidHolder, 'pos_b3_holder');
    seedStaff('emp-r', 'NV822', 'Lê Được Cấp', uidRecipient, 'pos_b3_recip');
    seedStaff('emp-l', 'NV820', 'Phạm Trưởng Nhóm', uidLeader, 'pos_b3_lead');
    seedStaff('emp-x', 'NV829', 'Vũ Người Khác', uidStranger, 'pos_b3_stranger');

    // Cấp trên = Leader được gán team có người đang cầm khách (28/12/2026).
    raw.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('web_teams_v1',?,?)")
      .run(JSON.stringify([{ id: 'wt_00000000-0000-4000-8000-000000000085', name: 'Team ảo', dept: 'cskh', memberIds: ['pos_b3_holder'], leaderUserId: uidLeader }]), nowIso);

    // Khách có customer_id mang định dạng giống SĐT -> khoá và record.customerId bị băm HMAC thành cid_<24hex>
    const phoneShapedCid = '0900008585';
    raw.prepare('INSERT INTO pos_customers (id,pos_id,customer_id,name,phone,assigned_user_id,order_count,purchased_amount,fetched_at) VALUES (?,?,?,?,?,?,3,1500000,?)')
      .run(`${POS_A}:${phoneShapedCid}`, POS_A, phoneShapedCid, 'Khách Mẫu Băm HMAC', phoneShapedCid, 'pos_b3_holder', nowIso);

    const ref = await phoneRef(POS_A, phoneShapedCid);
    const switchSessionTo = (uid: string) => {
      (globalThis as { __testCookie?: string }).__testCookie = `thp_session=tok-${uid}`;
    };

    // 1. Người cầm khách cấp quyền gọi cho đồng nghiệp
    switchSessionTo(uidHolder);
    const grantRes = await postGoiQuyen(
      new Request('http://local/api/app/goi-quyen', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'grant', customerRef: ref, recipientUserId: uidRecipient, duration: '7d' }),
      }),
    );
    assert.equal(grantRes.status, 200);
    const grantJson = (await grantRes.json()) as { grant: StoredCallGrant };
    assert.match(grantJson.grant.customerId, /^cid_[0-9a-f]{24}$/);

    // Không có SĐT thô trong toàn bảng app_settings
    const settingsDump = JSON.stringify(raw.prepare('SELECT key, value FROM app_settings').all());
    assert.equal(settingsDump.includes(phoneShapedCid), false, 'Không được lưu SĐT thô trong app_settings');

    // 2. listCallDelegationState vẫn giải được customerRef hợp lệ cho cả người cấp và người nhận
    const holderList = await listCallDelegationState(
      db,
      { userId: uidHolder, email: `${uidHolder}@test`, role: 'staff', views: ['calls'], posIds: [POS_A], team: 'cskh' },
      POS_A,
    );
    assert.equal(holderList.grantedByMe.length, 1);
    assert.ok(holderList.grantedByMe[0]!.customerRef.length > 10, 'Phải trả được customerRef không rỗng');
    const openedFromList = await openPhoneRef(holderList.grantedByMe[0]!.customerRef);
    assert.equal(openedFromList?.phone, phoneShapedCid);

    // Người nhận bấm gọi được (200)
    switchSessionTo(uidRecipient);
    assert.equal((await getKhachGoi(new Request(`http://local/api/app/khach-goi?ref=${encodeURIComponent(ref)}`))).status, 200);

    // 3. Nhân viên khác (không phải người cấp, không phải người cầm, không phải cấp trên) thu hồi -> BỊ CHẶN 403
    const blockedRevoke = await revokeCustomerCallPermission(
      db,
      {
        userId: uidStranger,
        email: `${uidStranger}@test`,
        displayName: 'NV829 - Vũ Người Khác',
        role: 'staff',
        views: ['calls'],
        posIds: [POS_A],
        team: 'cskh',
      },
      { grantId: grantJson.grant.id },
    );
    assert.equal(blockedRevoke.ok, false);
    if (!blockedRevoke.ok) assert.equal(blockedRevoke.status, 403);

    // 4. Cấp trên (Leader CSKH — không phải người đã bấm cấp!) thu hồi quyền gọi trên khách đã băm HMAC -> ĐƯỢC PHÉP 200!
    switchSessionTo(uidLeader);
    const leaderRevokeRes = await postGoiQuyen(
      new Request('http://local/api/app/goi-quyen', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'revoke', grantId: grantJson.grant.id }),
      }),
    );
    assert.equal(leaderRevokeRes.status, 200, 'Cấp trên phải thu hồi được quyền gọi ngay cả khi mã khách đã băm HMAC');

    // Sau khi Leader thu hồi: người nhận bấm gọi lập tức bị chặn 403
    switchSessionTo(uidRecipient);
    assert.equal((await getKhachGoi(new Request(`http://local/api/app/khach-goi?ref=${encodeURIComponent(ref)}`))).status, 403);

    // 5. Dự phòng bản ghi cũ (không có customerRef/customerIdRef trong JSON, chỉ có customerId="cid_<hmac>" và maskedPhone): Leader vẫn thu hồi được!
    const safeKey = await safeCustomerGrantKeyId(POS_A, phoneShapedCid);
    const legacyGrant: StoredCallGrant = {
      id: 'legacy-grant-no-ref',
      posId: POS_A,
      customerId: safeKey,
      customerName: 'Khách Mẫu Băm HMAC',
      maskedPhone: '090•••8585',
      grantedByUserId: uidHolder,
      grantedByName: 'NV821 - Trần Cầm Khách',
      recipientUserId: uidRecipient,
      recipientName: 'NV822 - Lê Được Cấp',
      duration: '7d',
      createdAt: nowIso,
      expiresAt: null,
      revokedAt: null,
      revokedByUserId: null,
    };
    raw.prepare('INSERT OR REPLACE INTO app_settings (key,value,updated_at) VALUES (?,?,?)')
      .run(`call_grant:${POS_A}:${safeKey}`, JSON.stringify([legacyGrant]), nowIso);

    const legacyRevoke = await revokeCustomerCallPermission(
      db,
      {
        userId: uidLeader,
        email: `${uidLeader}@test`,
        displayName: 'NV820 - Phạm Trưởng Nhóm',
        role: 'lead',
        views: ['calls', 'cskh-overview'],
        posIds: [POS_A],
        team: 'cskh', teamScope: { dept: 'cskh', ids: ['wt_00000000-0000-4000-8000-000000000085'] },
      },
      { grantId: 'legacy-grant-no-ref' },
    );
    assert.equal(legacyRevoke.ok, true, 'Bản ghi cũ chỉ có cid_<hmac> + maskedPhone vẫn phải tra ngược được để Leader thu hồi');

    raw.prepare('DELETE FROM app_settings WHERE key=?').run(CALL_DELEGATION_FLAG_KEY);
    assert.equal((await getGoiQuyen(new Request('http://local/api/app/goi-quyen'))).status, 404);
  } finally {
    logout();
    raw.close();
  }
});

void test('D1 (máy chủ): loadScopedStaffCallsS7 trả summary.totalCalls theo đúng luật gộp cuộc 30 phút (cuoc) khớp với bảng CSKH', async () => {
  const { db, raw } = emptyDb({ AUTH_SECRET: AUTH_SECRET_1 });
  try {
    const today = todayVn();
    const uidOwner = await loginAs(raw, 'owner', { posIds: [POS_A], team: 'all' });
    raw.prepare('INSERT INTO pos_users (id,pos_id,user_id,name,email,department,fetched_at) VALUES (?,?,?,?,?,?,?)')
      .run(`${POS_A}:cskh_u1`, POS_A, 'cskh_u1', 'NV901 - Nguyễn Tâm CSKH', 'tam@demo.test', 'CSKH', `${today}T01:00:00Z`);
    raw.prepare('INSERT INTO pos_customers (id,pos_id,customer_id,name,phone,assigned_user_id,order_count,purchased_amount,fetched_at) VALUES (?,?,?,?,?,?,1,500000,?)')
      .run(`${POS_A}:C1`, POS_A, 'C1', 'Khách Gộp Cuộc', '0900006161', 'cskh_u1', `${today}T01:00:00Z`);

    // 2 ghi chú liên tiếp cách nhau 5 phút cho cùng 1 khách C1 -> theo luật 30/11/2026 gộp thành 1 cuộc gọi (totalNotes = 2, totalCalls = 1)
    raw.prepare('INSERT INTO customer_notes (id,pos_id,customer_id,phone,author_id,author_name,message,created_at,fetched_at,source) VALUES (?,?,?,?,?,?,?,?,?,?)')
      .run('n1', POS_A, 'C1', '0900006161', 'cskh_u1', 'NV901 - Nguyễn Tâm CSKH', 'knm', `${today}T02:00:00`, `${today}T02:01:00Z`, 'customer');
    raw.prepare('INSERT INTO customer_notes (id,pos_id,customer_id,phone,author_id,author_name,message,created_at,fetched_at,source) VALUES (?,?,?,?,?,?,?,?,?,?)')
      .run('n2', POS_A, 'C1', '0900006161', 'cskh_u1', 'NV901 - Nguyễn Tâm CSKH', 'Gọi lại khách nghe máy chốt hẹn', `${today}T02:05:00`, `${today}T02:06:00Z`, 'customer');

    const res = await loadScopedStaffCallsS7(
      db,
      {
        userId: uidOwner,
        email: `${uidOwner}@test`,
        displayName: 'Chủ',
        role: 'owner',
        title: 'Chủ hệ thống',
        mfaEnabled: true,
        mfaRequired: false,
        status: 'hoat_dong',
        demo: false,
        views: [],
        posIds: [POS_A],
        team: 'all',
      },
      'cskh_u1',
      today,
      today,
      [POS_A],
    );
    assert.equal(res.status, 200);
    if (res.status === 200) {
      const body = res.body as { totalCalls: number; totalNotes: number; summary: { totalCalls: number; uniqueCustomers: number }; items: unknown[] };
      assert.equal(body.totalNotes, 2);
      assert.equal(body.totalCalls, 1, '2 ghi chú liên tiếp dưới 30 phút cho cùng khách phải gộp thành 1 cuộc gọi như calls-report');
      assert.equal(body.summary.totalCalls, 1);
      assert.equal(body.summary.uniqueCustomers, 1);
      assert.equal(body.items.length, 2);
    }
  } finally {
    logout();
    raw.close();
  }
});
