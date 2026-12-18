// Kiểm thử toàn diện Việc sửa lần 6 trên máy chủ (18/12/2026): B3b & B4.
// Toàn bộ tên và SĐT đều là dữ liệu mẫu ảo (.test, 098000xxxx / 090000xxxx), kiểm đủ cả trường hợp được phép VÀ bị chặn.
import assert from 'node:assert/strict';
import test from 'node:test';
import { POST as postGoiQuyen } from '../app/api/app/goi-quyen/route';
import { phoneRef } from '../lib/auth/phone-privacy';
import { loadScopedStaffCallsS7 } from '../lib/reports/app-s2-s3';
import {
  CALL_DELEGATION_FLAG_KEY,
  listCallDelegationState,
  resolveCustomerForStoredGrant,
  revokeCustomerCallPermission,
  safeCustomerGrantKeyId,
  type StoredCallGrant,
} from '../lib/reports/call-access';
import { POS } from '../lib/shared/report-model';
import { todayVn } from '../lib/shared/report-time';
import { emptyDb } from './support/d1-sqlite';
import { loginAs, logout } from './support/session';

const POS_A = POS[0]!.id;
const AUTH_SECRET = 'khoa-thu-lan-6-hmac-aes-secret-32bytes!';

void test('B3b: 2 khách (hoặc 1 khách) trùng đầu & đuôi SĐT nhưng mã HMAC không khớp thì không trả khách nào và không cho thu hồi nhầm người', async () => {
  const { db, raw } = emptyDb({ AUTH_SECRET });
  try {
    const today = todayVn();
    const nowIso = `${today}T06:00:00.000Z`;
    raw.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?)').run(CALL_DELEGATION_FLAG_KEY, '1', nowIso);

    const uidTeam1Lead = await loginAs(raw, 'lead', { views: ['calls', 'cskh-overview'], posIds: [POS_A], team: 'cskh' });
    const uidTeam1Staff = await loginAs(raw, 'staff', { views: ['calls'], posIds: [POS_A], team: 'cskh' });
    const uidTeam2Staff = await loginAs(raw, 'staff', { views: ['sale-overview'], posIds: [POS_A], team: 'sale' });
    const uidRecipient = await loginAs(raw, 'staff', { views: ['calls'], posIds: [POS_A], team: 'cskh' });

    const seedStaff = (empId: string, code: string, name: string, uid: string, posUid: string, team: string, dept: string) => {
      raw.prepare('INSERT INTO hr_employees (id,code,full_name,email,status,main_user_id) VALUES (?,?,?,?,?,?)')
        .run(empId, code, name, `${uid}@test`, 'chinh_thuc', uid);
      raw.prepare('INSERT INTO hr_pos_team (pos_user_id,employee_id,employee_name,team,department,status) VALUES (?,?,?,?,?,?)')
        .run(posUid, empId, `${name} ${dept}`, team, dept, 'chinh_thuc');
      raw.prepare('INSERT INTO pos_users (id,pos_id,user_id,name,email,department,fetched_at) VALUES (?,?,?,?,?,?,?)')
        .run(`${POS_A}:${posUid}`, POS_A, posUid, `${code} - ${name}`, `${uid}@test`, dept, nowIso);
    };
    seedStaff('emp-t1-lead', 'NV930', 'Trưởng Nhóm CSKH 1', uidTeam1Lead, 'pos_t1_lead', 'cskh', 'CSKH 1');
    seedStaff('emp-t1-staff', 'NV931', 'Nhân Viên CSKH 1', uidTeam1Staff, 'pos_t1_staff', 'cskh', 'CSKH 1');
    seedStaff('emp-t2-staff', 'NV941', 'Nhân Viên Sale 2', uidTeam2Staff, 'pos_t2_staff', 'sale', 'Sale 2');
    seedStaff('emp-recip', 'NV932', 'Nhân Viên Nhận Gọi', uidRecipient, 'pos_recip', 'cskh', 'CSKH 1');

    // Hai khách cùng đầu "098" và cùng đuôi "4321" -> cùng số che "098•••4321"
    const phoneCust1 = '0981114321';
    const phoneCust2 = '0982224321';
    const phoneUnmatched = '0989994321';

    raw.prepare('INSERT INTO pos_customers (id,pos_id,customer_id,name,phone,assigned_user_id,order_count,purchased_amount,fetched_at) VALUES (?,?,?,?,?,?,1,500000,?)')
      .run(`${POS_A}:${phoneCust1}`, POS_A, phoneCust1, 'Khách Mẫu Trùng Số A', phoneCust1, 'pos_t1_staff', nowIso);
    raw.prepare('INSERT INTO pos_customers (id,pos_id,customer_id,name,phone,assigned_user_id,order_count,purchased_amount,fetched_at) VALUES (?,?,?,?,?,?,2,900000,?)')
      .run(`${POS_A}:${phoneCust2}`, POS_A, phoneCust2, 'Khách Mẫu Trùng Số B', phoneCust2, 'pos_t2_staff', nowIso);

    const unmatchedHmac = await safeCustomerGrantKeyId(POS_A, phoneUnmatched);
    const mismatchedGrant: StoredCallGrant = {
      id: 'grant-mismatch-2-custs',
      posId: POS_A,
      customerId: unmatchedHmac,
      customerName: 'Khách Mẫu Không Khớp HMAC',
      maskedPhone: '098•••4321',
      grantedByUserId: uidTeam2Staff,
      grantedByName: 'NV941 - Nhân Viên Sale 2',
      recipientUserId: uidRecipient,
      recipientName: 'NV932 - Nhân Viên Nhận Gọi',
      duration: '7d',
      createdAt: nowIso,
      expiresAt: null,
      revokedAt: null,
      revokedByUserId: null,
    };

    // 1. Có 2 khách trùng đầu/đuôi 098...4321 nhưng HMAC là của 0989994321 -> PHẢI trả null
    const resolvedWhenTwo = await resolveCustomerForStoredGrant(db, POS_A, mismatchedGrant, unmatchedHmac);
    assert.equal(resolvedWhenTwo, null, '2 khách trùng đầu/đuôi số nhưng HMAC không khớp thì không được trả khách nào');

    // 2. Xoá bớt khách B để chỉ còn ĐÚNG 1 khách A trùng `LIKE '098%4321'` (tái hiện đúng lỗi dòng 278 cũ):
    //    HMAC vẫn không khớp -> VẪN PHẢI trả null, và Trưởng nhóm Team 1 KHÔNG được thu hồi nhầm quyền của Team 2!
    raw.prepare('DELETE FROM pos_customers WHERE customer_id=?').run(phoneCust2);
    const resolvedWhenSingle = await resolveCustomerForStoredGrant(db, POS_A, mismatchedGrant, unmatchedHmac);
    assert.equal(resolvedWhenSingle, null, 'Chỉ còn 1 khách khớp LIKE đầu/đuôi nhưng HMAC không khớp thì vẫn phải trả null');

    raw.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?)')
      .run(`call_grant:${POS_A}:${unmatchedHmac}`, JSON.stringify([mismatchedGrant]), nowIso);

    const wrongTeamRevoke = await revokeCustomerCallPermission(
      db,
      {
        userId: uidTeam1Lead,
        email: `${uidTeam1Lead}@test`,
        displayName: 'NV930 - Trưởng Nhóm CSKH 1',
        role: 'lead',
        views: ['calls', 'cskh-overview'],
        posIds: [POS_A],
        team: 'cskh',
      },
      { grantId: mismatchedGrant.id },
    );
    assert.equal(wrongTeamRevoke.ok, false, 'Leader Team 1 không được thu hồi nhầm quyền gọi của khách khác trùng đầu/đuôi số');
    if (!wrongTeamRevoke.ok) assert.equal(wrongTeamRevoke.status, 403);

    // 3. Ngược lại, khi thêm lại khách B và HMAC khớp đúng với khách B (kể cả bản ghi cũ không có customerIdRef) -> tìm đúng khách B!
    raw.prepare('INSERT INTO pos_customers (id,pos_id,customer_id,name,phone,assigned_user_id,order_count,purchased_amount,fetched_at) VALUES (?,?,?,?,?,?,2,900000,?)')
      .run(`${POS_A}:${phoneCust2}`, POS_A, phoneCust2, 'Khách Mẫu Trùng Số B', phoneCust2, 'pos_t2_staff', nowIso);
    const cust2Hmac = await safeCustomerGrantKeyId(POS_A, phoneCust2);
    const matchingGrantNoRef: StoredCallGrant = {
      ...mismatchedGrant,
      id: 'grant-match-cust2',
      customerId: cust2Hmac,
    };
    const resolvedExact = await resolveCustomerForStoredGrant(db, POS_A, matchingGrantNoRef, cust2Hmac);
    assert.equal(resolvedExact?.customer_id, phoneCust2, 'Khi HMAC khớp với khách B trong 2 khách trùng đầu/đuôi thì phải trả đúng khách B');
  } finally {
    logout();
    raw.close();
  }
});

void test('B4: không lưu customerRef vào quyền gọi, chỉ lưu customerIdRef khi mã khách bị băm, không trả customerIdRef ra app, và cuoc=0 không lùi về số ghi chú', async () => {
  const { db, raw } = emptyDb({ AUTH_SECRET });
  try {
    const today = todayVn();
    const nowIso = `${today}T06:00:00.000Z`;
    raw.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?)').run(CALL_DELEGATION_FLAG_KEY, '1', nowIso);

    const uidHolder = await loginAs(raw, 'staff', { views: ['calls'], posIds: [POS_A], team: 'cskh' });
    const uidRecipient = await loginAs(raw, 'staff', { views: ['calls'], posIds: [POS_A], team: 'cskh' });

    raw.prepare('INSERT INTO hr_employees (id,code,full_name,email,status,main_user_id) VALUES (?,?,?,?,?,?)')
      .run('emp-b4-h', 'NV951', 'Người Cầm B4', `${uidHolder}@test`, 'chinh_thuc', uidHolder);
    raw.prepare('INSERT INTO hr_pos_team (pos_user_id,employee_id,employee_name,team,department,status) VALUES (?,?,?,?,?,?)')
      .run('pos_b4_h', 'emp-b4-h', 'Người Cầm B4 CSKH', 'cskh', 'CSKH 1', 'chinh_thuc');
    raw.prepare('INSERT INTO pos_users (id,pos_id,user_id,name,email,department,fetched_at) VALUES (?,?,?,?,?,?,?)')
      .run(`${POS_A}:pos_b4_h`, POS_A, 'pos_b4_h', 'NV951 - Người Cầm B4', `${uidHolder}@test`, 'CSKH', nowIso);

    raw.prepare('INSERT INTO hr_employees (id,code,full_name,email,status,main_user_id) VALUES (?,?,?,?,?,?)')
      .run('emp-b4-r', 'NV952', 'Người Nhận B4', `${uidRecipient}@test`, 'chinh_thuc', uidRecipient);
    raw.prepare('INSERT INTO hr_pos_team (pos_user_id,employee_id,employee_name,team,department,status) VALUES (?,?,?,?,?,?)')
      .run('pos_b4_r', 'emp-b4-r', 'Người Nhận B4 CSKH', 'cskh', 'CSKH 1', 'chinh_thuc');

    // Khách 1: customer_id UUID thường (không bị băm) -> KHÔNG lưu customerRef và KHÔNG lưu customerIdRef
    const uuidCid = 'CUS-UUID-B4-01';
    const uuidPhone = '0900009401';
    raw.prepare('INSERT INTO pos_customers (id,pos_id,customer_id,name,phone,assigned_user_id,order_count,purchased_amount,fetched_at) VALUES (?,?,?,?,?,?,1,400000,?)')
      .run(`${POS_A}:${uuidCid}`, POS_A, uuidCid, 'Khách Mẫu UUID B4', uuidPhone, 'pos_b4_h', nowIso);

    // Khách 2: customer_id giống SĐT (bị băm cid_<hmac>) -> CHỈ lưu customerIdRef, KHÔNG lưu customerRef
    const phoneCid = '0900009402';
    raw.prepare('INSERT INTO pos_customers (id,pos_id,customer_id,name,phone,assigned_user_id,order_count,purchased_amount,fetched_at) VALUES (?,?,?,?,?,?,1,600000,?)')
      .run(`${POS_A}:${phoneCid}`, POS_A, phoneCid, 'Khách Mẫu Băm B4', phoneCid, 'pos_b4_h', nowIso);

    (globalThis as { __testCookie?: string }).__testCookie = `thp_session=tok-${uidHolder}`;

    const refUuid = await phoneRef(POS_A, uuidPhone);
    const res1 = await postGoiQuyen(
      new Request('http://local/api/app/goi-quyen', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'grant', customerRef: refUuid, recipientUserId: uidRecipient, duration: 'today' }),
      }),
    );
    assert.equal(res1.status, 200);
    const json1 = (await res1.json()) as { grant: Record<string, unknown> };
    assert.equal('customerIdRef' in json1.grant, false, 'Phản hồi grant không được lộ customerIdRef');
    assert.equal('customerRef' in json1.grant, false, 'Bản ghi grant không lưu customerRef');

    const storedUuidRow = raw.prepare('SELECT value FROM app_settings WHERE key=?').get(`call_grant:${POS_A}:${uuidCid}`) as { value: string };
    const storedUuid = (JSON.parse(storedUuidRow.value) as Record<string, unknown>[])[0]!;
    assert.equal('customerRef' in storedUuid, false, 'Không được lưu customerRef vào app_settings');
    assert.equal('customerIdRef' in storedUuid, false, 'Mã khách UUID không bị băm thì không cần lưu customerIdRef');

    const refHashed = await phoneRef(POS_A, phoneCid);
    const res2 = await postGoiQuyen(
      new Request('http://local/api/app/goi-quyen', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'grant', customerRef: refHashed, recipientUserId: uidRecipient, duration: '7d' }),
      }),
    );
    assert.equal(res2.status, 200);
    const json2 = (await res2.json()) as { grant: Record<string, unknown> };
    assert.equal('customerIdRef' in json2.grant, false, 'Phản hồi grant cho mã băm cũng không được trả customerIdRef ra app');

    const hashedKey = await safeCustomerGrantKeyId(POS_A, phoneCid);
    const storedHashedRow = raw.prepare('SELECT value FROM app_settings WHERE key=?').get(`call_grant:${POS_A}:${hashedKey}`) as { value: string };
    const storedHashed = (JSON.parse(storedHashedRow.value) as Record<string, unknown>[])[0]!;
    assert.equal('customerRef' in storedHashed, false, 'Không được lưu customerRef cho quyền gọi mã băm');
    assert.equal(typeof storedHashed.customerIdRef, 'string', 'Phải lưu customerIdRef (AES-GCM) khi mã khách bị băm');

    // listCallDelegationState không được trả customerIdRef ra app ở cả grantedByMe lẫn grantedToMe
    const stateHolder = await listCallDelegationState(
      db,
      { userId: uidHolder, email: `${uidHolder}@test`, role: 'staff', views: ['calls'], posIds: [POS_A], team: 'cskh' },
      POS_A,
    );
    assert.equal(stateHolder.grantedByMe.length, 2);
    for (const item of stateHolder.grantedByMe) {
      assert.equal('customerIdRef' in (item as Record<string, unknown>), false, 'grantedByMe không được chứa customerIdRef');
      assert.ok(item.customerRef.length > 10, 'grantedByMe vẫn phải có customerRef tạm để app mở hồ sơ khách');
    }
    const stateRecip = await listCallDelegationState(
      db,
      { userId: uidRecipient, email: `${uidRecipient}@test`, role: 'staff', views: ['calls'], posIds: [POS_A], team: 'cskh' },
      POS_A,
    );
    assert.equal(stateRecip.grantedToMe.length, 2);
    for (const item of stateRecip.grantedToMe) {
      assert.equal('customerIdRef' in (item as Record<string, unknown>), false, 'grantedToMe không được chứa customerIdRef');
    }

    // B4 (app-s2-s3.ts dòng 426): khi tổng cuộc kiểu "cuoc" bằng 0 -> totalCalls phải giữ đúng 0 (khớp tab CSKH), không lùi về maskedItems.length
    const s7Zero = await loadScopedStaffCallsS7(
      db,
      {
        userId: uidHolder,
        email: `${uidHolder}@test`,
        displayName: 'NV951 - Người Cầm B4',
        role: 'staff',
        title: 'CSKH',
        mfaEnabled: true,
        mfaRequired: false,
        status: 'hoat_dong',
        demo: false,
        views: ['calls'],
        posIds: [POS_A],
        team: 'cskh',
      },
      'pos_b4_h',
      today,
      today,
      [POS_A],
    );
    assert.equal(s7Zero.status, 200);
    if (s7Zero.status === 200) {
      const body = s7Zero.body as { totalCalls: number; summary: { totalCalls: number } };
      assert.equal(body.totalCalls, 0);
      assert.equal(body.summary.totalCalls, 0);
    }
  } finally {
    logout();
    raw.close();
  }
});
