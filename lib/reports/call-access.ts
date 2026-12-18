// S16 + M8 + N7..N10 (17/12/2026): Quyền bấm Gọi theo người đang cầm khách, cấp quyền gọi tạm thời (S16.2) và chuyển khách (S16.3)
// đặt sau công tắc máy chủ `goi_cap_quyen_v1` (mặc định TẮT -> ẩn nút trên app, API trả 404).
// - N7: Tuyệt đối KHÔNG UPDATE `pos_customers` (tránh đồng bộ Pancake ghi đè). Đọc/ghi ở bảng riêng `customer_holder_overrides`
//       (migration đề xuất trong bàn giao lần 4 để chờ duyệt; trước khi chạy migration thì giữ tạm theo mã khách ở `app_settings`).
// - N8: Tuyệt đối KHÔNG tự INSERT dòng khách `local-...` vào `pos_customers`.
// - N9: Khoá & giá trị lưu trong `app_settings` chỉ dùng `customer_id` (hoặc băm SHA-256 nếu chuỗi giống SĐT), 0 SĐT đầy đủ.
// - N10: Gửi tin hệ thống vào chat khi chuyển khách chỉ chạy khi công tắc `goi_cap_quyen_v1` đang BẬT.
import { allowedPos, isOwner, NO_POS, parseAccess } from '@/lib/auth/access';
import { hmacCustomerKey, openPhoneRef, phoneRef } from '@/lib/auth/phone-privacy';
import { callChat } from '@/lib/chat/noi-bo';
import { maskPhonesIn } from '@/lib/ops/audit';
import { maskMiddlePhone, ownPosUserIds, type OrderViewer } from '@/lib/reports/order-access';
import { POS } from '@/lib/shared/report-model';
import { staffScope } from '@/lib/teams/staff-scope';
import { teamSubquery } from '@/lib/teams/team';

export const CALL_DELEGATION_FLAG_KEY = 'goi_cap_quyen_v1';

/**
 * N7 (17/12/2026): Đề xuất DDL bảng riêng lưu người cầm khách sau khi chuyển trên app/web,
 * tách hoàn toàn khỏi `pos_customers` để đồng bộ Pancake không bao giờ ghi đè mất.
 * KHÔNG tự chạy migration này lúc runtime; chỉ chạy sau khi anh Vũ duyệt file bàn giao lần 4.
 */
export const CUSTOMER_HOLDER_OVERRIDES_DDL = `
CREATE TABLE IF NOT EXISTS customer_holder_overrides (
  pos_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  holder_pos_user_id TEXT NOT NULL,
  holder_user_id TEXT NOT NULL,
  previous_pos_user_id TEXT,
  transferred_by_user_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (pos_id, customer_id)
);
CREATE INDEX IF NOT EXISTS idx_customer_holder_overrides_holder
  ON customer_holder_overrides(holder_pos_user_id);
`.trim();

export type CallGrantDuration = 'today' | '7d' | 'until_revoked';

export type StoredCallGrant = {
  id: string;
  posId: string;
  customerId: string;
  /** B3b + B4 (18/12/2026): Bản mã AES-256-GCM (khoá con "phone-ref" từ AUTH_SECRET) CHỈ lưu khi customerId giống SĐT bị băm HMAC (cid_<hmac>), không trả trường này ra app. */
  customerIdRef?: string;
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

export type PublicCallGrant = Omit<StoredCallGrant, 'customerIdRef'>;

function toPublicCallGrant(g: StoredCallGrant & { customerRef?: string }): PublicCallGrant {
  const { customerIdRef: _cidRef, customerRef: _legacyRef, ...rest } = g;
  return rest;
}

type StoredHolderOverride = {
  posId: string;
  customerId: string;
  holderPosUserId: string;
  holderUserId: string;
  previousPosUserId: string | null;
  transferredByUserId: string;
  reason: string;
  updatedAt: string;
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

const RAW_PHONE_RE = /(?<![\d+])(?:\+?84|0)(?:[\s.-]?\d){8,10}(?!\d)/;
const posNameOf = (id: string) => POS.find((p) => p.id === id)?.name ?? id;
const vnDayOf = (d: Date) => new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10);

/** B1 (17/12/2026): Phát hiện SĐT thô (kể cả gõ có dấu cách, dấu chấm, dấu ngoặc) trong ô chữ tự do như lý do chuyển khách. */
export function containsRawPhoneInText(text: string): boolean {
  const s = (text ?? '').trim();
  if (!s) return false;
  if (RAW_PHONE_RE.test(s)) return true;
  const compact = s.replace(/[\s.()-]+/g, '');
  return /(?:^|\D)(?:\+?84|0)\d{8,10}(?!\d)/.test(compact);
}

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

async function hasHolderOverridesTable(db: D1Database): Promise<boolean> {
  const row = await db
    .prepare("SELECT 1 AS ok FROM sqlite_master WHERE type='table' AND name='customer_holder_overrides' LIMIT 1")
    .first()
    .catch(() => null);
  return !!row;
}

/**
 * N9 + B2 (17/12/2026): Chuẩn hoá mã khách dùng làm khoá trong `app_settings`.
 * Nếu `customer_id` mang định dạng giống SĐT thì băm bằng HMAC-SHA256 với khoá bí mật dẫn xuất từ `AUTH_SECRET`
 * (dùng chung cơ chế khoá với `phoneRef`, không thêm khoá mới, không thể dò ngược hết dải số VN khi không có `AUTH_SECRET`).
 */
export async function safeCustomerGrantKeyId(posId: string, customerId: string): Promise<string> {
  const cid = customerId.trim();
  if (!cid) throw new Error('missing_customer_id');
  if (!RAW_PHONE_RE.test(cid) && !/^\d{8,15}$/.test(cid.replace(/\D/g, ''))) {
    return cid;
  }
  return hmacCustomerKey(posId, cid);
}

/** Chuẩn hoá mã khách + SĐT che giữa cho nhật ký S17 (tra ngược được đúng khách mà tuyệt đối không ghi SĐT đầy đủ). */
export function formatCustomerAuditInfo(
  posId: string,
  customerId: string | null | undefined,
  phone: string | null | undefined,
): { target: string; detailToken: string; maskedPhone: string } {
  const masked = maskMiddlePhone(phone);
  const rawCid = (customerId ?? '').trim();
  const safeCid = rawCid && !RAW_PHONE_RE.test(rawCid) ? rawCid : '';
  const target = safeCid ? `customer:${posId}:${safeCid}` : `customer:${posId}:${masked || 'unknown'}`;
  const detailToken = `khach=${posId}:${safeCid || 'chua-dong-bo'} sdt=${masked || '—'}`;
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

async function lookupRawCustomerRow(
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

/**
 * B3b (18/12/2026): Tra ngược dòng khách trong `pos_customers` từ bản ghi quyền gọi đã băm mã khách (`cid_<hmac>`).
 * - Ưu tiên giải mã `customerIdRef` (AES-256-GCM từ khoá con "phone-ref" của AUTH_SECRET, 0 SĐT thô trong DB), kèm kiểm khớp HMAC.
 * - Nhánh dự phòng theo đầu/đuôi SĐT che CHỈ nhận khách khi mã HMAC (`safeCustomerGrantKeyId`) khớp tuyệt đối;
 *   tuyệt đối không trả khách khi HMAC không khớp (kể cả khi chỉ có 1 hoặc nhiều khách trùng đầu/đuôi số).
 */
export async function resolveCustomerForStoredGrant(
  db: D1Database,
  posId: string,
  grant: StoredCallGrant,
  keyCustomerId: string,
) {
  const isHashedKey = keyCustomerId.startsWith('cid_') || grant.customerId.startsWith('cid_');
  if (!isHashedKey) {
    const direct = await lookupRawCustomerRow(db, posId, grant.customerId || keyCustomerId, null);
    if (direct) return direct;
  }

  const matchesGrantHmac = async (candidateCustomerId: string | null | undefined) => {
    const cid = (candidateCustomerId ?? '').trim();
    if (!cid) return false;
    if (!isHashedKey) return cid === keyCustomerId || cid === grant.customerId;
    const candSafe = await safeCustomerGrantKeyId(posId, cid);
    return candSafe === keyCustomerId || candSafe === grant.customerId;
  };

  if (grant.customerIdRef) {
    const openedCid = await openPhoneRef(grant.customerIdRef);
    if (openedCid?.phone && (!openedCid.posId || openedCid.posId.split(',').includes(posId))) {
      const byCid = await lookupRawCustomerRow(db, posId, openedCid.phone, openedCid.phone);
      if (byCid && (await matchesGrantHmac(byCid.customer_id))) return byCid;
    }
  }

  const m = /^(\d{2,4})[•*xX●]+(\d{2,4})$/.exec((grant.maskedPhone ?? '').trim());
  if (m) {
    const candidates = await db
      .prepare('SELECT id,customer_id,name,phone,assigned_user_id FROM pos_customers WHERE pos_id=? AND phone LIKE ? LIMIT 50')
      .bind(posId, `${m[1]}%${m[2]}`)
      .all<{ id: string; customer_id: string; name: string; phone: string | null; assigned_user_id: string | null }>()
      .catch(() => ({ results: [] }));
    for (const cand of candidates.results) {
      if (await matchesGrantHmac(cand.customer_id)) return cand;
    }
  }

  return null;
}

const grantSettingKey = (posId: string, safeCustomerId: string) => `call_grant:${posId}:${safeCustomerId}`;
const holderOverrideSettingKey = (posId: string, safeCustomerId: string) => `holder_override:${posId}:${safeCustomerId}`;
const notifSettingKey = (userId: string) => `app_notif:${userId}`;

async function readHolderOverride(
  db: D1Database,
  posId: string,
  customerId: string | null | undefined,
): Promise<string | null> {
  const cid = (customerId ?? '').trim();
  if (!cid) return null;
  if (await hasHolderOverridesTable(db)) {
    const row = await db
      .prepare('SELECT holder_pos_user_id FROM customer_holder_overrides WHERE pos_id=? AND customer_id=? LIMIT 1')
      .bind(posId, cid)
      .first<{ holder_pos_user_id: string | null }>()
      .catch(() => null);
    if (row?.holder_pos_user_id?.trim()) return row.holder_pos_user_id.trim();
  }
  const safeId = await safeCustomerGrantKeyId(posId, cid);
  const fallback = await db
    .prepare('SELECT value FROM app_settings WHERE key=? LIMIT 1')
    .bind(holderOverrideSettingKey(posId, safeId))
    .first<{ value: string }>()
    .catch(() => null);
  if (!fallback?.value) return null;
  try {
    const parsed = JSON.parse(fallback.value) as StoredHolderOverride;
    return parsed?.holderPosUserId?.trim() || null;
  } catch {
    return null;
  }
}

async function writeHolderOverride(db: D1Database, entry: StoredHolderOverride): Promise<'table' | 'settings'> {
  if (await hasHolderOverridesTable(db)) {
    await db
      .prepare(
        `INSERT INTO customer_holder_overrides
           (pos_id, customer_id, holder_pos_user_id, holder_user_id, previous_pos_user_id, transferred_by_user_id, reason, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(pos_id, customer_id) DO UPDATE SET
           holder_pos_user_id=excluded.holder_pos_user_id,
           holder_user_id=excluded.holder_user_id,
           previous_pos_user_id=excluded.previous_pos_user_id,
           transferred_by_user_id=excluded.transferred_by_user_id,
           reason=excluded.reason,
           updated_at=excluded.updated_at`,
      )
      .bind(
        entry.posId,
        entry.customerId,
        entry.holderPosUserId,
        entry.holderUserId,
        entry.previousPosUserId,
        entry.transferredByUserId,
        entry.reason,
        entry.updatedAt,
      )
      .run();
    return 'table';
  }
  const safeId = await safeCustomerGrantKeyId(entry.posId, entry.customerId);
  const safeEntry: StoredHolderOverride = { ...entry, customerId: safeId };
  await db
    .prepare(
      `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at`,
    )
    .bind(holderOverrideSettingKey(entry.posId, safeId), JSON.stringify(safeEntry), entry.updatedAt)
    .run();
  return 'settings';
}

/**
 * N7: Tra người đang cầm khách hiệu lực (ưu tiên bảng `customer_holder_overrides` khi công tắc `goi_cap_quyen_v1` đang BẬT,
 * hoàn toàn không ghi đè vào `pos_customers`).
 */
export async function resolveEffectiveHolderPosUserId(
  db: D1Database,
  posId: string,
  opts: { customerId?: string | null; phone?: string | null; defaultAssignedUserId?: string | null; flagOn?: boolean },
): Promise<string | null> {
  const flagOn = opts.flagOn ?? (await isCallDelegationEnabled(db));
  if (!flagOn) return opts.defaultAssignedUserId?.trim() || null;
  let cid = (opts.customerId ?? '').trim();
  let baseHolder = opts.defaultAssignedUserId?.trim() || null;
  if (!cid && opts.phone) {
    const cust = await lookupRawCustomerRow(db, posId, null, opts.phone);
    cid = cust?.customer_id?.trim() ?? '';
    if (!baseHolder) baseHolder = cust?.assigned_user_id?.trim() || null;
  }
  if (!cid) return baseHolder;
  const override = await readHolderOverride(db, posId, cid);
  return override ?? baseHolder;
}

async function readGrantsByCustomerId(db: D1Database, posId: string, customerId: string): Promise<StoredCallGrant[]> {
  const safeId = await safeCustomerGrantKeyId(posId, customerId);
  const row = await db
    .prepare('SELECT value FROM app_settings WHERE key=? LIMIT 1')
    .bind(grantSettingKey(posId, safeId))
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

async function writeGrantsByCustomerId(
  db: D1Database,
  posId: string,
  customerId: string,
  grants: StoredCallGrant[],
  nowIso: string,
) {
  const safeId = await safeCustomerGrantKeyId(posId, customerId);
  await db
    .prepare(
      `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at`,
    )
    .bind(grantSettingKey(posId, safeId), JSON.stringify(grants), nowIso)
    .run();
}

export function isGrantActive(g: StoredCallGrant, nowIso: string): boolean {
  if (g.revokedAt) return false;
  if (g.expiresAt && g.expiresAt <= nowIso) return false;
  return true;
}

/**
 * S16.1 + S16.2: Quyết định quyền bấm Gọi ở máy chủ.
 * - Người đang cầm khách (`customer_holder_overrides` hoặc `pos_customers.assigned_user_id` thuộc `ownPosUserIds`) -> được gọi.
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

  // N6: Kiểm POS trước tiên; bị chặn POS thì dừng ngay, không chạy thêm câu truy vấn khách hay công tắc.
  if (!validPos.includes(opts.posId)) {
    const info = formatCustomerAuditInfo(opts.posId, opts.customerId, opts.phone);
    return {
      canDial: false,
      isHolder: false,
      isSuperior: false,
      isHolderOrSuperior: false,
      grantedUntil: null,
      goiCapQuyenEnabled: false,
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

  const flagOn = await isCallDelegationEnabled(db);
  const cust = await lookupRawCustomerRow(db, opts.posId, opts.customerId, opts.phone);
  const resolvedPhone = (cust?.phone ?? opts.phone ?? '').trim() || null;
  const resolvedCustomerId = cust?.customer_id?.trim() || opts.customerId?.trim() || null;
  const baseHolderPosUserId = cust ? (cust.assigned_user_id?.trim() || null) : (opts.fallbackHolderPosUserId?.trim() || null);
  const holderPosUserId = await resolveEffectiveHolderPosUserId(db, opts.posId, {
    customerId: resolvedCustomerId,
    phone: resolvedPhone,
    defaultAssignedUserId: baseHolderPosUserId,
    flagOn,
  });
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

  if (!canDial && flagOn && resolvedCustomerId) {
    const grants = await readGrantsByCustomerId(db, opts.posId, resolvedCustomerId);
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
    canManageCallGrant: flagOn && isHolderOrSuperior && !!resolvedPhone && !!resolvedCustomerId,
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

  const grantedByMe: (PublicCallGrant & { posName: string; customerRef: string })[] = [];
  const grantedToMe: (PublicCallGrant & { posName: string; customerRef: string })[] = [];

  for (const r of rows.results) {
    const parts = r.key.split(':');
    const posId = parts[1] ?? '';
    const keyCustomerId = parts.slice(2).join(':');
    if (!posId || !keyCustomerId) continue;
    if (posIdFilter && posId !== posIdFilter) continue;
    let list: StoredCallGrant[] = [];
    try {
      const parsed = JSON.parse(r.value);
      if (Array.isArray(parsed)) list = parsed as StoredCallGrant[];
    } catch {
      continue;
    }
    let cachedRef: string | null = null;
    for (const g of list) {
      if (!isGrantActive(g, nowIso)) continue;
      if (g.grantedByUserId !== user.userId && g.recipientUserId !== user.userId) continue;
      if (cachedRef === null) {
        const cust = await resolveCustomerForStoredGrant(db, posId, g, keyCustomerId);
        cachedRef = cust?.phone ? await phoneRef(posId, cust.phone).catch(() => '') : '';
      }
      const enriched = { ...toPublicCallGrant(g), posName: posNameOf(posId), customerRef: cachedRef };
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
    const cust = await lookupRawCustomerRow(db, posId, null, opened.phone);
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
    const cust = await lookupRawCustomerRow(db, o.pos_id, o.customer_id, o.phone);
    return {
      posId: o.pos_id,
      phone: o.phone,
      customerId: cust?.customer_id ?? o.customer_id,
      customerName: cust?.name ?? o.customer_name,
      fallbackHolder: cust?.assigned_user_id ?? o.care_id ?? o.seller_id,
    };
  }
  return null;
}

/** S16.2 + N9: Cấp quyền gọi tạm thời theo `customer_id` (tuyệt đối không lưu SĐT đầy đủ trong khoá hay JSON `app_settings`). */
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
  | { ok: true; grant: PublicCallGrant; auditTarget: string; auditDetail: string }
> {
  if (!(await isCallDelegationEnabled(db))) {
    return { ok: false, status: 404, error: 'Tính năng chưa mở.' };
  }
  const now = input.now ?? new Date();
  const nowIso = now.toISOString();
  const target = await resolveCustomerRefOrOrder(db, input);
  if (!target) return { ok: false, status: 400, error: 'Không xác định được khách hàng cần cấp quyền.' };

  const cust = await lookupRawCustomerRow(db, target.posId, target.customerId, target.phone);
  const customerId = cust?.customer_id?.trim() || '';
  if (!cust || !customerId) {
    return { ok: false, status: 404, error: 'Khách hàng chưa đồng bộ mã khách trên POS, chưa thể cấp quyền gọi.' };
  }

  const access = await resolveCustomerDialAccess(db, actor, {
    posId: target.posId,
    customerId,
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

  const safeStoredCustomerId = await safeCustomerGrantKeyId(target.posId, customerId);
  const ref = target.phone ? await phoneRef(target.posId, target.phone).catch(() => '') : '';
  const customerIdRef = safeStoredCustomerId !== customerId
    ? await phoneRef(target.posId, customerId).catch(() => '')
    : '';
  const expiresAt = computeGrantExpiry(input.duration, now);
  const existing = await readGrantsByCustomerId(db, target.posId, customerId);
  for (const g of existing) {
    if (g.recipientUserId === recRow.id && !g.revokedAt) {
      g.revokedAt = nowIso;
      g.revokedByUserId = actor.userId;
    }
  }

  const grant: StoredCallGrant = {
    id: crypto.randomUUID(),
    posId: target.posId,
    customerId: safeStoredCustomerId,
    ...(customerIdRef ? { customerIdRef } : {}),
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
  await writeGrantsByCustomerId(db, target.posId, customerId, next, nowIso);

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
    grant: toPublicCallGrant(grant),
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
  | { ok: true; grant: PublicCallGrant; auditTarget: string; auditDetail: string }
> {
  if (!(await isCallDelegationEnabled(db))) {
    return { ok: false, status: 404, error: 'Tính năng chưa mở.' };
  }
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
    const keyCustomerId = parts.slice(2).join(':');
    if (!posId || !keyCustomerId) continue;
    let list: StoredCallGrant[] = [];
    try {
      const parsed = JSON.parse(r.value);
      if (Array.isArray(parsed)) list = parsed as StoredCallGrant[];
    } catch {
      continue;
    }
    const found = list.find((g) => g.id === grantId);
    if (!found) continue;

    const cust = await resolveCustomerForStoredGrant(db, posId, found, keyCustomerId);
    const access = await resolveCustomerDialAccess(db, actor, {
      posId,
      customerId: cust?.customer_id ?? found.customerId,
      phone: cust?.phone ?? null,
      fallbackHolderPosUserId: cust?.assigned_user_id ?? null,
      now,
    });
    if (found.grantedByUserId !== actor.userId && !access.isHolderOrSuperior) {
      return { ok: false, status: 403, error: 'Bạn không có quyền thu hồi quyền gọi này.' };
    }
    found.revokedAt = nowIso;
    found.revokedByUserId = actor.userId;
    await db
      .prepare(
        `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at`,
      )
      .bind(r.key, JSON.stringify(list), nowIso)
      .run();
    return {
      ok: true,
      grant: toPublicCallGrant(found),
      auditTarget: access.auditTarget,
      auditDetail: `${access.auditDetailToken} thu_lai_tu=${found.recipientUserId}:${found.recipientName}`,
    };
  }

  return { ok: false, status: 404, error: 'Không tìm thấy quyền gọi cần thu hồi.' };
}

export type ChatSystemNotifier = (uid: string, text: string, tomTat: string) => Promise<unknown>;

/**
 * S16.3 + N7 + N8 + N9 + N10: Chuyển người cầm khách cho tài khoản khác.
 * - N7: Không bao giờ UPDATE `pos_customers`; lưu ở bảng riêng `customer_holder_overrides` (hoặc khoá `holder_override` theo mã khách trước khi chạy migration).
 * - N8: Không có hồ sơ khách thật trong `pos_customers` thì trả 404, tuyệt đối không tự INSERT dòng `local-...`.
 * - N10: Chỉ gửi tin hệ thống vào chat cho người nhận khi công tắc `goi_cap_quyen_v1` đang BẬT.
 */
export async function transferCustomerHolder(
  db: D1Database,
  actor: OrderViewer & { displayName: string },
  input: {
    customerRef?: string | null;
    orderPk?: string | null;
    recipientUserId: string;
    reason: string;
    now?: Date;
    notifyChat?: ChatSystemNotifier;
  },
): Promise<
  | { ok: false; status: 400 | 403 | 404; error: string; auditTarget?: string; auditDetail?: string }
  | {
      ok: true;
      posId: string;
      newHolderCode: string;
      newHolderName: string;
      storage: 'table' | 'settings';
      auditTarget: string;
      auditDetail: string;
    }
> {
  if (!(await isCallDelegationEnabled(db))) {
    return { ok: false, status: 404, error: 'Tính năng chưa mở.' };
  }
  const now = input.now ?? new Date();
  const nowIso = now.toISOString();
  const rawReason = input.reason.trim().slice(0, 240);
  if (rawReason.length < 2) {
    return { ok: false, status: 400, error: 'Phải nhập lý do chuyển khách.' };
  }
  // B1 (17/12/2026): Chặn nhập SĐT khách vào ô lý do (tránh lọt số đầy đủ vào app_settings/override, audit_log, chat, thông báo).
  if (containsRawPhoneInText(rawReason)) {
    return { ok: false, status: 400, error: 'Lý do chuyển khách không được chứa số điện thoại.' };
  }
  const reason = maskPhonesIn(rawReason);

  const target = await resolveCustomerRefOrOrder(db, input);
  if (!target) return { ok: false, status: 400, error: 'Không xác định được khách hàng cần chuyển.' };

  // N8: Bắt buộc khách phải có sẵn trong `pos_customers` kèm `customer_id`; tuyệt đối không tự chèn `local-...`.
  const cust = await lookupRawCustomerRow(db, target.posId, target.customerId, target.phone);
  const customerId = cust?.customer_id?.trim() || '';
  if (!cust || !customerId) {
    return {
      ok: false,
      status: 404,
      error: 'Khách hàng chưa đồng bộ hồ sơ trên POS nên chưa thể chuyển người cầm.',
    };
  }

  const access = await resolveCustomerDialAccess(db, actor, {
    posId: target.posId,
    customerId,
    phone: cust.phone ?? target.phone,
    fallbackHolderPosUserId: cust.assigned_user_id,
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

  // N7: Ghi sang bảng riêng `customer_holder_overrides` (hoặc khoá cài đặt theo customerId), KHÔNG chạm `pos_customers`.
  const storage = await writeHolderOverride(db, {
    posId: target.posId,
    customerId,
    holderPosUserId: newPosUserId,
    holderUserId: recRow.id,
    previousPosUserId: access.holderPosUserId,
    transferredByUserId: actor.userId,
    reason,
    updatedAt: nowIso,
  });

  // Thu hồi các quyền gọi tạm cũ do người cầm cũ đã cấp trên khách này.
  const oldGrants = await readGrantsByCustomerId(db, target.posId, customerId);
  if (oldGrants.some((g) => !g.revokedAt)) {
    for (const g of oldGrants) {
      if (!g.revokedAt) {
        g.revokedAt = nowIso;
        g.revokedByUserId = actor.userId;
      }
    }
    await writeGrantsByCustomerId(db, target.posId, customerId, oldGrants, nowIso);
  }

  const newHolder = await resolveHolderIdentity(db, newPosUserId);
  const resolvedPhone = cust.phone ?? target.phone;
  const ref = resolvedPhone ? await phoneRef(target.posId, resolvedPhone).catch(() => '') : '';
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

  // N10: Chỉ gửi tin Hệ thống vào phòng thông báo trong app khi công tắc `goi_cap_quyen_v1` đang BẬT.
  if (await isCallDelegationEnabled(db)) {
    const notify: ChatSystemNotifier =
      input.notifyChat
      ?? ((uid, text, tomTat) =>
        callChat('gui', {
          body: { uid, text, tomTat },
        }));
    await notify(recRow.id, notifBody, 'Bạn vừa được chuyển 1 khách hàng mới').catch(() => null);
  }

  const info = formatCustomerAuditInfo(target.posId, customerId, resolvedPhone);
  return {
    ok: true,
    posId: target.posId,
    newHolderCode: newHolder.code ?? recRow.name,
    newHolderName: newHolder.name ?? recRow.name,
    storage,
    auditTarget: info.target,
    auditDetail: `${info.detailToken} tu=${access.holderCode ?? 'chua_gan'} sang=${recRow.id}:${newHolder.code ?? recRow.name} ly_do=${reason}`,
  };
}
