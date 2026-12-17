// S16 + M8 (17/12/2026): Quyền bấm Gọi theo người đang cầm khách, cấp quyền gọi tạm thời (S16.2) và chuyển khách (S16.3)
// đặt sau công tắc máy chủ `goi_cap_quyen_v1` (mặc định TẮT -> ẩn nút trên app, API trả 404).
// Mọi câu SQL nằm ở tầng lib/ (tuân thủ tests/arch/tang.test.ts: 0 SQL trong app/api/**/route.ts).
import { allowedPos, isOwner, NO_POS, parseAccess } from '@/lib/auth/access';
import { openPhoneRef, phoneRef } from '@/lib/auth/phone-privacy';
import { callChat } from '@/lib/chat/noi-bo';
import { maskMiddlePhone, ownPosUserIds, type OrderViewer } from '@/lib/reports/order-access';
import { POS } from '@/lib/shared/report-model';
import { staffScope } from '@/lib/teams/staff-scope';
import { teamSubquery } from '@/lib/teams/team';

export const CALL_DELEGATION_FLAG_KEY = 'goi_cap_quyen_v1';

export type CallGrantDuration = 'today' | '7d' | 'until_revoked';

export type StoredCallGrant = {
  id: string;
  posId: string;
  customerId: string | null;
  customerName: string;
  maskedPhone: string;
  grantedByUserId: string;
  grantedByName: string;
  recipientUserId: string;
  recipientName: string;
  duration: CallGrantDuration;
  createdAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
  revokedByUserId: string | null;
};

export type AppInAppNotification = {
  id: string;
  at: string;
  kind: 'customer_transfer' | 'call_grant';
  title: string;
  body: string;
  posId: string;
  customerRef: string;
  read: boolean;
};

export type CustomerDialAccess = {
  canDial: boolean;
  isHolder: boolean;
  isSuperior: boolean;
  isHolderOrSuperior: boolean;
  grantedUntil: string | null;
  goiCapQuyenEnabled: boolean;
  canManageCallGrant: boolean;
  holderPosUserId: string | null;
  holderCode: string | null;
  holderName: string | null;
  customerId: string | null;
  customerName: string | null;
  phone: string | null;
  maskedPhone: string;
  auditTarget: string;
  auditDetailToken: string;
  reason: string | null;
};

const posNameOf = (id: string) => POS.find((p) => p.id === id)?.name ?? id;

const vnDayOf = (d: Date) => new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10);

/** Đọc công tắc `goi_cap_quyen_v1` từ bảng `app_settings`. Mặc định (chưa có dòng hoặc khác '1'/'true') = TẮT. */
export async function isCallDelegationEnabled(db: D1Database): Promise<boolean> {
  const row = await db
    .prepare('SELECT value FROM app_settings WHERE key=? LIMIT 1')
    .bind(CALL_DELEGATION_FLAG_KEY)
    .first<{ value: string }>()
    .catch(() => null);
  const v = (row?.value ?? '').trim().toLowerCase();
  return v === '1' || v === 'true';
}

/** Chuẩn hoá mã khách + SĐT che giữa cho nhật ký S17 (tra ngược được đúng khách mà tuyệt đối không ghi SĐT đầy đủ). */
export function formatCustomerAuditInfo(
  posId: string,
  customerId: string | null | undefined,
  phone: string | null | undefined,
): { target: string; detailToken: string; maskedPhone: string } {
  const masked = maskMiddlePhone(phone);
  const cid = (customerId ?? '').trim();
  const target = cid ? `customer:${posId}:${cid}` : `customer:${posId}:${masked || 'unknown'}`;
  const detailToken = `khach=${posId}:${cid || 'chua-dong-bo'} sdt=${masked || '—'}`;
  return { target, detailToken, maskedPhone: masked };
}

function extractEmployeeCode(code: string | null | undefined, name: string | null | undefined, fallbackId: string): string {
  const c = (code ?? '').trim();
  if (c) return c;
  const n = (name ?? '').trim();
  const m = /\b(NV\d{2,6})\b/i.exec(n);
  if (m) return m[1].toUpperCase();
  if (n) return n;
  return `NV ${fallbackId.slice(0, 6)}`;
}

async function resolveHolderIdentity(
  db: D1Database,
  posUserId: string | null,
): Promise<{ code: string | null; name: string | null }> {
  const uid = (posUserId ?? '').trim();
  if (!uid) return { code: null, name: null };

  const hr = await db
    .prepare(
      `SELECT e.code AS code, COALESCE(e.full_name, t.employee_name) AS full_name
       FROM hr_pos_team t
       LEFT JOIN hr_employees e ON e.id = t.employee_id
       WHERE t.pos_user_id = ? LIMIT 1`,
    )
    .bind(uid)
    .first<{ code: string | null; full_name: string | null }>()
    .catch(() => null);

  if (hr && (hr.code || hr.full_name)) {
    const code = extractEmployeeCode(hr.code, hr.full_name, uid);
    return { code, name: hr.full_name ?? code };
  }

  const pu = await db
    .prepare("SELECT MAX(name) AS name FROM pos_users WHERE user_id=? AND name<>''")
    .bind(uid)
    .first<{ name: string | null }>()
    .catch(() => null);

  const name = pu?.name?.trim() || null;
  const code = extractEmployeeCode(null, name, uid);
  return { code, name: name ?? code };
}

async function lookupCustomerRow(
  db: D1Database,
  posId: string,
  customerId?: string | null,
  phone?: string | null,
) {
  const cid = (customerId ?? '').trim();
  const ph = (phone ?? '').trim();
  if (cid) {
    const byId = await db
      .prepare('SELECT id,customer_id,name,phone,assigned_user_id FROM pos_customers WHERE pos_id=? AND customer_id=? LIMIT 1')
      .bind(posId, cid)
      .first<{ id: string; customer_id: string; name: string; phone: string | null; assigned_user_id: string | null }>()
      .catch(() => null);
    if (byId) return byId;
  }
  if (ph) {
    const byPhone = await db
      .prepare('SELECT id,customer_id,name,phone,assigned_user_id FROM pos_customers WHERE pos_id=? AND phone=? LIMIT 1')
      .bind(posId, ph)
      .first<{ id: string; customer_id: string; name: string; phone: string | null; assigned_user_id: string | null }>()
      .catch(() => null);
    if (byPhone) return byPhone;
  }
  return null;
}

const grantSettingKey = (posId: string, phone: string) => `call_grant:${posId}:${phone.trim()}`;
const notifSettingKey = (userId: string) => `app_notif:${userId}`;

async function readGrantsForCustomer(db: D1Database, posId: string, phone: string): Promise<StoredCallGrant[]> {
  const row = await db
    .prepare('SELECT value FROM app_settings WHERE key=? LIMIT 1')
    .bind(grantSettingKey(posId, phone))
    .first<{ value: string }>()
    .catch(() => null);
  if (!row?.value) return [];
  try {
    const parsed = JSON.parse(row.value);
    return Array.isArray(parsed) ? (parsed as StoredCallGrant[]) : [];
  } catch {
    return [];
  }
}

async function writeGrantsForCustomer(db: D1Database, posId: string, phone: string, grants: StoredCallGrant[], nowIso: string) {
  await db
    .prepare(
      `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at`,
    )
    .bind(grantSettingKey(posId, phone), JSON.stringify(grants), nowIso)
    .run();
}

export function isGrantActive(g: StoredCallGrant, nowIso: string): boolean {
  if (g.revokedAt) return false;
  if (g.expiresAt && g.expiresAt <= nowIso) return false;
  return true;
}

/**
 * S16.1 + S16.2: Quyết định quyền bấm Gọi ở máy chủ.
 * - Người đang cầm khách (`pos_customers.assigned_user_id` thuộc `ownPosUserIds`) -> được gọi.
 * - Cấp trên của người cầm khách (`owner`, `director` trong POS, `lead` cùng bộ phận, `mentor` cùng team) -> được gọi.
 * - Người được cấp quyền qua S16.2 (CHỈ khi công tắc `goi_cap_quyen_v1` đang BẬT và còn hạn) -> được gọi.
 * - Mọi trường hợp khác -> `canDial: false`, trả `holderCode` để app hiện "Khách do <mã NV> đang cầm", gọi `?dial=1` trả 403.
 */
export async function resolveCustomerDialAccess(
  db: D1Database,
  user: OrderViewer & { displayName?: string },
  opts: {
    posId: string;
    customerId?: string | null;
    phone?: string | null;
    fallbackHolderPosUserId?: string | null;
    now?: Date;
  },
): Promise<CustomerDialAccess> {
  const now = opts.now ?? new Date();
  const nowIso = now.toISOString();
  const validPos = allowedPos(user).filter((id) => id !== NO_POS);
  const flagOn = await isCallDelegationEnabled(db);

  if (!validPos.includes(opts.posId)) {
    const info = formatCustomerAuditInfo(opts.posId, opts.customerId, opts.phone);
    return {
      canDial: false,
      isHolder: false,
      isSuperior: false,
      isHolderOrSuperior: false,
      grantedUntil: null,
      goiCapQuyenEnabled: flagOn,
      canManageCallGrant: false,
      holderPosUserId: null,
      holderCode: null,
      holderName: null,
      customerId: opts.customerId ?? null,
      customerName: null,
      phone: null,
      maskedPhone: info.maskedPhone,
      auditTarget: info.target,
      auditDetailToken: info.detailToken,
      reason: 'outside_pos',
    };
  }

  const cust = await lookupCustomerRow(db, opts.posId, opts.customerId, opts.phone);
  const resolvedPhone = (cust?.phone ?? opts.phone ?? '').trim() || null;
  const resolvedCustomerId = cust?.customer_id ?? opts.customerId ?? null;
  const holderPosUserId = cust ? (cust.assigned_user_id?.trim() || null) : (opts.fallbackHolderPosUserId?.trim() || null);
  const holder = await resolveHolderIdentity(db, holderPosUserId);
  const info = formatCustomerAuditInfo(opts.posId, resolvedCustomerId, resolvedPhone);

  let isHolder = false;
  let isSuperior = false;

  if (isOwner(user) || user.role === 'director') {
    isSuperior = true;
  } else {
    const myIds = await ownPosUserIds(db, user, vnDayOf(now));
    if (holderPosUserId && myIds.includes(holderPosUserId)) {
      isHolder = true;
    } else if (user.role === 'mentor' && holderPosUserId) {
      const teamIds = await staffScope(db, user, vnDayOf(now));
      if (teamIds.includes(holderPosUserId)) isSuperior = true;
    } else if (user.role === 'lead') {
      const dept = user.teamScope ? user.teamScope.dept : user.team;
      if (dept === 'all' && !user.teamScope?.ids?.length) {
        isSuperior = true;
      } else if (holderPosUserId) {
        if (user.teamScope?.ids?.length) {
          const teamIds = await staffScope(db, user, vnDayOf(now));
          if (teamIds.includes(holderPosUserId)) isSuperior = true;
        }
        if (!isSuperior && dept !== 'all') {
          const sub = teamSubquery(dept, false);
          if (sub) {
            const inDept = await db.prepare(`SELECT 1 AS ok WHERE ? IN ${sub}`).bind(holderPosUserId).first().catch(() => null);
            if (inDept) isSuperior = true;
          }
          if (!isSuperior) {
            const hrDept = await db
              .prepare('SELECT 1 AS ok FROM hr_pos_team WHERE pos_user_id=? AND team=? LIMIT 1')
              .bind(holderPosUserId, dept)
              .first()
              .catch(() => null);
            if (hrDept) isSuperior = true;
          }
        }
      }
    }
  }

  let grantedUntil: string | null = null;
  let canDial = isHolder || isSuperior;

  if (!canDial && flagOn && resolvedPhone) {
    const grants = await readGrantsForCustomer(db, opts.posId, resolvedPhone);
    const active = grants.find((g) => g.recipientUserId === user.userId && isGrantActive(g, nowIso));
    if (active) {
      canDial = true;
      grantedUntil = active.expiresAt;
    }
  }

  const isHolderOrSuperior = isHolder || isSuperior;
  return {
    canDial,
    isHolder,
    isSuperior,
    isHolderOrSuperior,
    grantedUntil,
    goiCapQuyenEnabled: flagOn,
    canManageCallGrant: flagOn && isHolderOrSuperior && !!resolvedPhone,
    holderPosUserId,
    holderCode: holder.code,
    holderName: holder.name,
    customerId: resolvedCustomerId,
    customerName: cust?.name ?? null,
    phone: resolvedPhone,
    maskedPhone: info.maskedPhone,
    auditTarget: info.target,
    auditDetailToken: info.detailToken,
    reason: canDial ? null : holder.code ? `held_by:${holder.code}` : 'not_holder',
  };
}

/** Lấy số đầy đủ để quay số từ Hồ sơ khách (`GET /api/app/khach-goi?ref=...`). Máy chủ kiểm S16.1 + S16.2. */
export async function resolveCustomerDialByRef(
  db: D1Database,
  user: OrderViewer & { displayName?: string },
  ref: string,
  now = new Date(),
): Promise<
  | { kind: 'bad_ref' }
  | { kind: 'forbidden'; access: CustomerDialAccess; posId: string }
  | { kind: 'ok'; access: CustomerDialAccess; posId: string; dialPhone: string }
> {
  const opened = await openPhoneRef(ref);
  const posId = opened?.posId?.split(',')[0] ?? '';
  if (!opened || !posId || !opened.phone || !POS.some((p) => p.id === posId)) {
    return { kind: 'bad_ref' };
  }
  const access = await resolveCustomerDialAccess(db, user, { posId, phone: opened.phone, now });
  if (!access.canDial || !access.phone) {
    return { kind: 'forbidden', access, posId };
  }
  return { kind: 'ok', access, posId, dialPhone: access.phone };
}

export function computeGrantExpiry(duration: CallGrantDuration, now = new Date()): string | null {
  if (duration === 'until_revoked') return null;
  if (duration === 'today') {
    const vnDay = vnDayOf(now);
    return new Date(`${vnDay}T23:59:59.999+07:00`).toISOString();
  }
  return new Date(now.getTime() + 7 * 86400_000).toISOString();
}

async function appendInAppNotification(db: D1Database, recipientUserId: string, item: AppInAppNotification) {
  const row = await db
    .prepare('SELECT value FROM app_settings WHERE key=? LIMIT 1')
    .bind(notifSettingKey(recipientUserId))
    .first<{ value: string }>()
    .catch(() => null);
  let list: AppInAppNotification[] = [];
  if (row?.value) {
    try {
      const parsed = JSON.parse(row.value);
      if (Array.isArray(parsed)) list = parsed as AppInAppNotification[];
    } catch { /* ignore */ }
  }
  const next = [item, ...list].slice(0, 30);
  await db
    .prepare(
      `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at`,
    )
    .bind(notifSettingKey(recipientUserId), JSON.stringify(next), item.at)
    .run();
}

export async function readInAppNotifications(db: D1Database, userId: string): Promise<AppInAppNotification[]> {
  const row = await db
    .prepare('SELECT value FROM app_settings WHERE key=? LIMIT 1')
    .bind(notifSettingKey(userId))
    .first<{ value: string }>()
    .catch(() => null);
  if (!row?.value) return [];
  try {
    const parsed = JSON.parse(row.value);
    return Array.isArray(parsed) ? (parsed as AppInAppNotification[]) : [];
  } catch {
    return [];
  }
}

export type EligibleRecipient = {
  userId: string;
  name: string;
  code: string | null;
  role: string;
  hasPosAccount: boolean;
};

/** S16.2: Danh sách "Tôi đã cho ai gọi", "Tôi được cho gọi khách nào", thông báo nhận khách, và danh sách nhân viên chọn được. */
export async function listCallDelegationState(
  db: D1Database,
  user: OrderViewer & { displayName?: string },
  posIdFilter: string | null,
  now = new Date(),
) {
  const nowIso = now.toISOString();
  const rows = await db
    .prepare("SELECT key, value FROM app_settings WHERE key LIKE 'call_grant:%'")
    .all<{ key: string; value: string }>()
    .catch(() => ({ results: [] as { key: string; value: string }[] }));

  const grantedByMe: (StoredCallGrant & { posName: string; customerRef: string })[] = [];
  const grantedToMe: (StoredCallGrant & { posName: string; customerRef: string })[] = [];

  for (const r of rows.results) {
    const parts = r.key.split(':');
    const posId = parts[1] ?? '';
    const phone = parts.slice(2).join(':');
    if (!posId || !phone) continue;
    if (posIdFilter && posId !== posIdFilter) continue;
    let list: StoredCallGrant[] = [];
    try {
      const parsed = JSON.parse(r.value);
      if (Array.isArray(parsed)) list = parsed as StoredCallGrant[];
    } catch {
      continue;
    }
    for (const g of list) {
      if (!isGrantActive(g, nowIso)) continue;
      if (g.grantedByUserId !== user.userId && g.recipientUserId !== user.userId) continue;
      const ref = await phoneRef(posId, phone).catch(() => '');
      const enriched = { ...g, posName: posNameOf(posId), customerRef: ref };
      if (g.grantedByUserId === user.userId) grantedByMe.push(enriched);
      if (g.recipientUserId === user.userId) grantedToMe.push(enriched);
    }
  }

  grantedByMe.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  grantedToMe.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const validPos = allowedPos(user).filter((id) => id !== NO_POS);
  const targetPos = posIdFilter && validPos.includes(posIdFilter) ? posIdFilter : null;

  const usersRes = await db
    .prepare('SELECT id, name, email, role, views_json, pos_ids_json, team FROM users ORDER BY name')
    .all<{ id: string; name: string; email: string; role: string; views_json: string | null; pos_ids_json: string | null; team: string | null }>()
    .catch(() => ({ results: [] }));

  const eligibleStaff: EligibleRecipient[] = [];
  for (const u of usersRes.results) {
    if (u.id === user.userId) continue;
    const acc = parseAccess(u);
    const uPos = allowedPos(acc).filter((id) => id !== NO_POS);
    if (targetPos && !uPos.includes(targetPos)) continue;
    if (!targetPos && !uPos.some((id) => validPos.includes(id))) continue;
    const posIds = await ownPosUserIds(db, { ...acc, userId: u.id, email: u.email }, vnDayOf(now));
    const hr = await db
      .prepare('SELECT code FROM hr_employees WHERE main_user_id=? LIMIT 1')
      .bind(u.id)
      .first<{ code: string | null }>()
      .catch(() => null);
    eligibleStaff.push({
      userId: u.id,
      name: u.name || u.email,
      code: hr?.code ?? null,
      role: acc.role,
      hasPosAccount: posIds.length > 0,
    });
  }

  const notifications = await readInAppNotifications(db, user.userId);
  return {
    enabled: true,
    grantedByMe,
    grantedToMe,
    eligibleStaff,
    notifications,
  };
}

async function resolveCustomerRefOrOrder(
  db: D1Database,
  input: { customerRef?: string | null; orderPk?: string | null },
): Promise<{ posId: string; phone: string; customerId: string | null; customerName: string | null; fallbackHolder: string | null } | null> {
  const ref = (input.customerRef ?? '').trim();
  if (ref) {
    const opened = await openPhoneRef(ref);
    const posId = opened?.posId?.split(',')[0] ?? '';
    if (!opened || !posId || !opened.phone || !POS.some((p) => p.id === posId)) return null;
    const cust = await lookupCustomerRow(db, posId, null, opened.phone);
    return {
      posId,
      phone: opened.phone,
      customerId: cust?.customer_id ?? null,
      customerName: cust?.name ?? null,
      fallbackHolder: cust?.assigned_user_id ?? null,
    };
  }
  const pk = (input.orderPk ?? '').trim();
  if (pk && pk.includes(':')) {
    const o = await db
      .prepare('SELECT pos_id,phone,customer_id,customer_name,care_id,seller_id FROM raw_pos_orders WHERE id=? LIMIT 1')
      .bind(pk)
      .first<{ pos_id: string; phone: string | null; customer_id: string | null; customer_name: string | null; care_id: string | null; seller_id: string | null }>()
      .catch(() => null);
    if (!o || !o.phone) return null;
    return {
      posId: o.pos_id,
      phone: o.phone,
      customerId: o.customer_id,
      customerName: o.customer_name,
      fallbackHolder: o.care_id ?? o.seller_id,
    };
  }
  return null;
}

/** S16.2: Cấp quyền gọi tạm thời cho một tài khoản khác (chỉ người cầm khách hoặc cấp trên mới cấp được). */
export async function grantCustomerCallPermission(
  db: D1Database,
  actor: OrderViewer & { displayName: string },
  input: {
    customerRef?: string | null;
    orderPk?: string | null;
    recipientUserId: string;
    duration: CallGrantDuration;
    now?: Date;
  },
): Promise<
  | { ok: false; status: 400 | 403 | 404; error: string; auditTarget?: string; auditDetail?: string }
  | { ok: true; grant: StoredCallGrant; auditTarget: string; auditDetail: string }
> {
  const now = input.now ?? new Date();
  const nowIso = now.toISOString();
  const target = await resolveCustomerRefOrOrder(db, input);
  if (!target) return { ok: false, status: 400, error: 'Không xác định được khách hàng cần cấp quyền.' };

  const access = await resolveCustomerDialAccess(db, actor, {
    posId: target.posId,
    customerId: target.customerId,
    phone: target.phone,
    fallbackHolderPosUserId: target.fallbackHolder,
    now,
  });

  if (!access.isHolderOrSuperior) {
    return {
      ok: false,
      status: 403,
      error: 'Chỉ người đang cầm khách hoặc cấp trên mới được cấp quyền gọi.',
      auditTarget: access.auditTarget,
      auditDetail: `${access.auditDetailToken} reason=not_holder_or_superior`,
    };
  }

  const recipientId = input.recipientUserId.trim();
  if (!recipientId || recipientId === actor.userId) {
    return { ok: false, status: 400, error: 'Người nhận quyền gọi không hợp lệ.' };
  }

  const recRow = await db
    .prepare('SELECT id, name, email, role, views_json, pos_ids_json, team FROM users WHERE id=? LIMIT 1')
    .bind(recipientId)
    .first<{ id: string; name: string; email: string; role: string; views_json: string | null; pos_ids_json: string | null; team: string | null }>();
  if (!recRow) return { ok: false, status: 404, error: 'Không tìm thấy tài khoản người nhận.' };

  const recAcc = parseAccess(recRow);
  if (!allowedPos(recAcc).includes(target.posId)) {
    return { ok: false, status: 400, error: 'Người nhận không thuộc phạm vi POS của khách này.' };
  }

  const expiresAt = computeGrantExpiry(input.duration, now);
  const existing = await readGrantsForCustomer(db, target.posId, target.phone);
  // Thu hồi quyền cũ còn mở của cùng người nhận trước khi ghi quyền mới để không chồng dòng.
  for (const g of existing) {
    if (g.recipientUserId === recRow.id && !g.revokedAt) {
      g.revokedAt = nowIso;
      g.revokedByUserId = actor.userId;
    }
  }

  const grant: StoredCallGrant = {
    id: crypto.randomUUID(),
    posId: target.posId,
    customerId: access.customerId,
    customerName: access.customerName || target.customerName || 'Khách hàng',
    maskedPhone: access.maskedPhone,
    grantedByUserId: actor.userId,
    grantedByName: actor.displayName,
    recipientUserId: recRow.id,
    recipientName: recRow.name || recRow.email,
    duration: input.duration,
    createdAt: nowIso,
    expiresAt,
    revokedAt: null,
    revokedByUserId: null,
  };

  const next = [grant, ...existing].slice(0, 50);
  await writeGrantsForCustomer(db, target.posId, target.phone, next, nowIso);

  const ref = await phoneRef(target.posId, target.phone).catch(() => '');
  const durLabel = input.duration === 'today' ? 'hôm nay' : input.duration === '7d' ? '7 ngày' : 'tới khi thu lại';
  await appendInAppNotification(db, recRow.id, {
    id: crypto.randomUUID(),
    at: nowIso,
    kind: 'call_grant',
    title: 'Bạn được cấp quyền gọi khách',
    body: `${actor.displayName} cho phép bạn gọi khách ${access.maskedPhone} (${posNameOf(target.posId)}) · thời hạn: ${durLabel}.`,
    posId: target.posId,
    customerRef: ref,
    read: false,
  });

  return {
    ok: true,
    grant,
    auditTarget: access.auditTarget,
    auditDetail: `${access.auditDetailToken} cho=${recRow.id}:${recRow.name || recRow.email} han=${input.duration} het_han=${expiresAt ?? 'thu_lai'}`,
  };
}

/** S16.2: Thu lại quyền gọi đã cấp. Người đã cấp, người đang cầm khách, hoặc cấp trên đều thu lại được. */
export async function revokeCustomerCallPermission(
  db: D1Database,
  actor: OrderViewer & { displayName: string },
  input: { grantId: string; now?: Date },
): Promise<
  | { ok: false; status: 400 | 403 | 404; error: string }
  | { ok: true; grant: StoredCallGrant; auditTarget: string; auditDetail: string }
> {
  const grantId = input.grantId.trim();
  if (!grantId) return { ok: false, status: 400, error: 'Thiếu mã quyền gọi.' };
  const now = input.now ?? new Date();
  const nowIso = now.toISOString();

  const rows = await db
    .prepare("SELECT key, value FROM app_settings WHERE key LIKE 'call_grant:%'")
    .all<{ key: string; value: string }>()
    .catch(() => ({ results: [] as { key: string; value: string }[] }));

  for (const r of rows.results) {
    const parts = r.key.split(':');
    const posId = parts[1] ?? '';
    const phone = parts.slice(2).join(':');
    if (!posId || !phone) continue;
    let list: StoredCallGrant[] = [];
    try {
      const parsed = JSON.parse(r.value);
      if (Array.isArray(parsed)) list = parsed as StoredCallGrant[];
    } catch {
      continue;
    }
    const found = list.find((g) => g.id === grantId);
    if (!found) continue;

    const access = await resolveCustomerDialAccess(db, actor, { posId, customerId: found.customerId, phone, now });
    if (found.grantedByUserId !== actor.userId && !access.isHolderOrSuperior) {
      return { ok: false, status: 403, error: 'Bạn không có quyền thu hồi quyền gọi này.' };
    }
    found.revokedAt = nowIso;
    found.revokedByUserId = actor.userId;
    await writeGrantsForCustomer(db, posId, phone, list, nowIso);
    return {
      ok: true,
      grant: found,
      auditTarget: access.auditTarget,
      auditDetail: `${access.auditDetailToken} thu_lai_tu=${found.recipientUserId}:${found.recipientName}`,
    };
  }

  return { ok: false, status: 404, error: 'Không tìm thấy quyền gọi cần thu hồi.' };
}

/** S16.3: Chuyển người cầm khách cho tài khoản khác (bắt buộc nhập lý do, người cũ mất quyền gọi ngay, người nhận có thông báo). */
export async function transferCustomerHolder(
  db: D1Database,
  actor: OrderViewer & { displayName: string },
  input: {
    customerRef?: string | null;
    orderPk?: string | null;
    recipientUserId: string;
    reason: string;
    now?: Date;
  },
): Promise<
  | { ok: false; status: 400 | 403 | 404; error: string; auditTarget?: string; auditDetail?: string }
  | {
      ok: true;
      posId: string;
      newHolderCode: string;
      newHolderName: string;
      auditTarget: string;
      auditDetail: string;
    }
> {
  const now = input.now ?? new Date();
  const nowIso = now.toISOString();
  const reason = input.reason.trim().slice(0, 240);
  if (reason.length < 2) {
    return { ok: false, status: 400, error: 'Phải nhập lý do chuyển khách.' };
  }

  const target = await resolveCustomerRefOrOrder(db, input);
  if (!target) return { ok: false, status: 400, error: 'Không xác định được khách hàng cần chuyển.' };

  const access = await resolveCustomerDialAccess(db, actor, {
    posId: target.posId,
    customerId: target.customerId,
    phone: target.phone,
    fallbackHolderPosUserId: target.fallbackHolder,
    now,
  });

  if (!access.isHolderOrSuperior) {
    return {
      ok: false,
      status: 403,
      error: 'Chỉ người đang cầm khách hoặc cấp trên mới được chuyển khách.',
      auditTarget: access.auditTarget,
      auditDetail: `${access.auditDetailToken} reason=not_holder_or_superior`,
    };
  }

  const recipientId = input.recipientUserId.trim();
  if (!recipientId) return { ok: false, status: 400, error: 'Thiếu người nhận khách.' };

  const recRow = await db
    .prepare('SELECT id, name, email, role, views_json, pos_ids_json, team FROM users WHERE id=? LIMIT 1')
    .bind(recipientId)
    .first<{ id: string; name: string; email: string; role: string; views_json: string | null; pos_ids_json: string | null; team: string | null }>();
  if (!recRow) return { ok: false, status: 404, error: 'Không tìm thấy tài khoản người nhận.' };

  const recAcc = parseAccess(recRow);
  if (!allowedPos(recAcc).includes(target.posId)) {
    return { ok: false, status: 400, error: 'Người nhận không thuộc phạm vi POS của khách này.' };
  }

  const recPosUserIds = await ownPosUserIds(db, { ...recAcc, userId: recRow.id, email: recRow.email }, vnDayOf(now));
  const newPosUserId = recPosUserIds[0] ?? null;
  if (!newPosUserId) {
    return { ok: false, status: 400, error: 'Người nhận chưa được gắn mã nhân viên POS nên chưa nhận cầm khách được.' };
  }
  if (access.holderPosUserId && recPosUserIds.includes(access.holderPosUserId)) {
    return { ok: false, status: 400, error: 'Người nhận đang là người cầm khách này.' };
  }

  const cust = await lookupCustomerRow(db, target.posId, target.customerId, target.phone);
  if (cust) {
    await db
      .prepare('UPDATE pos_customers SET assigned_user_id=?, updated_at=? WHERE id=?')
      .bind(newPosUserId, nowIso, cust.id)
      .run();
  } else {
    const cid = target.customerId || `local-${crypto.randomUUID().slice(0, 8)}`;
    await db
      .prepare(
        `INSERT INTO pos_customers (id,pos_id,customer_id,name,phone,phones_json,assigned_user_id,order_count,succeed_order_count,purchased_amount,tags_json,note_count,updated_at,fetched_at)
         VALUES (?,?,?,?,?,'[]',?,1,0,0,'[]',0,?,?)`,
      )
      .bind(`${target.posId}:${cid}`, target.posId, cid, target.customerName || 'Khách hàng', target.phone, newPosUserId, nowIso, nowIso)
      .run();
  }

  // Thu hồi các quyền gọi tạm cũ do người cầm cũ đã cấp trên khách này.
  const oldGrants = await readGrantsForCustomer(db, target.posId, target.phone);
  if (oldGrants.some((g) => !g.revokedAt)) {
    for (const g of oldGrants) {
      if (!g.revokedAt) {
        g.revokedAt = nowIso;
        g.revokedByUserId = actor.userId;
      }
    }
    await writeGrantsForCustomer(db, target.posId, target.phone, oldGrants, nowIso);
  }

  const newHolder = await resolveHolderIdentity(db, newPosUserId);
  const ref = await phoneRef(target.posId, target.phone).catch(() => '');
  const posName = posNameOf(target.posId);
  const notifBody = `${actor.displayName} vừa chuyển khách ${access.maskedPhone} (${posName}) cho bạn cầm. Lý do: ${reason}`;

  await appendInAppNotification(db, recRow.id, {
    id: crypto.randomUUID(),
    at: nowIso,
    kind: 'customer_transfer',
    title: 'Bạn nhận cầm 1 khách hàng mới',
    body: notifBody,
    posId: target.posId,
    customerRef: ref,
    read: false,
  });

  // Gửi thêm tin Hệ thống vào phòng thông báo trong app nếu máy chủ chat đang chạy.
  void callChat('gui', {
    body: {
      uid: recRow.id,
      text: notifBody,
      tomTat: 'Bạn vừa được chuyển 1 khách hàng mới',
    },
  }).catch(() => null);

  const info = formatCustomerAuditInfo(target.posId, cust?.customer_id ?? target.customerId, target.phone);
  return {
    ok: true,
    posId: target.posId,
    newHolderCode: newHolder.code ?? recRow.name,
    newHolderName: newHolder.name ?? recRow.name,
    auditTarget: info.target,
    auditDetail: `${info.detailToken} tu=${access.holderCode ?? 'chua_gan'} sang=${recRow.id}:${newHolder.code ?? recRow.name} ly_do=${reason}`,
  };
}
