// Phân quyền xem đơn hàng 5 cấp bậc + Tóm tắt Thẻ Đơn (E2.1 / Z14) + Hồ sơ Chi tiết Đơn (E1, plan 16/12/2026).
// Luật cốt lõi: POS luôn là lớp chặn đầu tiên; máy chủ kiểm quyền mỗi lần mở đơn hoặc mở thẻ đơn, không chỉ ẩn trên app.
import { allowedPos, isOwner, NO_POS, type Access } from '@/lib/auth/access';
import { phoneRef } from '@/lib/auth/phone-privacy';
import { maskPhonesIn } from '@/lib/ops/audit';
import { ORDER_STATUS } from '@/lib/pancake/pancake';
import { rawJsonOf } from '@/lib/pancake/raw-json';
import { formatCustomerAuditInfo, resolveCustomerDialAccess } from '@/lib/reports/call-access';
import { POS } from '@/lib/shared/report-model';
import { todayVn } from '@/lib/shared/report-time';
import { staffScope } from '@/lib/teams/staff-scope';
import { teamSubquery } from '@/lib/teams/team';

export type OrderViewer = Access & {
  userId: string;
  email: string;
};

export type OrderRowCore = {
  id: string;
  pos_id: string;
  source_order_id: string;
  phone: string | null;
  customer_id: string | null;
  customer_name: string | null;
  created_at: string | null;
  updated_at: string | null;
  fetched_at: string | null;
  status_code: number | null;
  sub_status: number | null;
  seller_id: string | null;
  seller_assigned_at: string | null;
  care_id: string | null;
  creator_id: string | null;
  marketer_id: string | null;
  first_confirmed_at: string | null;
  first_confirmed_by: string | null;
  first_sent_at: string | null;
  delivered_at: string | null;
  returned_at: string | null;
  cancelled_at: string | null;
  last_status_at: string | null;
  current_total: number | null;
  total_discount: number | null;
  net_total: number | null;
  shipping_fee: number | null;
  cod: number | null;
  money_to_collect: number | null;
  total_quantity: number | null;
  order_source: string | null;
  note: string | null;
  tags_json: string | null;
  status_history_json: string | null;
  history_limited: number | null;
  raw_json_full?: string | null;
};

/** Che giữa số điện thoại chuẩn E1/Z15 (vd: 0981234321 -> 098•••4321). Không bao giờ trả số đầy đủ trên thẻ hoặc mặt trang. */
export function maskMiddlePhone(raw: string | null | undefined): string {
  const digits = String(raw ?? '').replace(/\D/g, '');
  if (!digits) return '';
  const local = digits.startsWith('84') && digits.length >= 11 ? `0${digits.slice(2)}` : digits;
  if (local.length < 7) return `•••${local.slice(-3)}`;
  return `${local.slice(0, 3)}•••${local.slice(-4)}`;
}

const ph = (list: readonly string[]) => list.map(() => '?').join(',');

/** Lấy danh sách mã tài khoản Pancake POS (pos_user_id) của chính người dùng đang đăng nhập. */
export async function ownPosUserIds(db: D1Database, user: OrderViewer, today = todayVn()): Promise<string[]> {
  const out = new Set<string>();
  const empRows = await db
    .prepare("SELECT id FROM hr_employees WHERE main_user_id=? AND status<>'da_nghi' AND (left_on IS NULL OR left_on>=?)")
    .bind(user.userId, today)
    .all<{ id: string }>()
    .catch(() => ({ results: [] as { id: string }[] }));

  let empId = empRows.results.length === 1 ? empRows.results[0].id : null;
  if (!empId) {
    const saved = await db
      .prepare('SELECT value FROM app_settings WHERE key=?')
      .bind(`user_employee:${user.userId}`)
      .first<{ value: string }>()
      .catch(() => null);
    if (saved?.value) empId = saved.value;
  }

  if (empId) {
    const posRows = await db
      .prepare("SELECT pos_user_id FROM hr_pos_team WHERE employee_id=? AND status<>'da_nghi'")
      .bind(empId)
      .all<{ pos_user_id: string }>()
      .catch(() => ({ results: [] as { pos_user_id: string }[] }));
    for (const r of posRows.results) if (r.pos_user_id) out.add(r.pos_user_id);
  }

  if (user.email) {
    const byEmail = await db
      .prepare('SELECT DISTINCT user_id FROM pos_users WHERE lower(email)=lower(?)')
      .bind(user.email)
      .all<{ user_id: string }>()
      .catch(() => ({ results: [] as { user_id: string }[] }));
    for (const r of byEmail.results) if (r.user_id) out.add(r.user_id);
  }
  return [...out];
}

async function customerAssignedIn(
  db: D1Database,
  posId: string,
  customerId: string | null,
  phone: string | null,
  staffIds: readonly string[],
): Promise<boolean> {
  if (!staffIds.length) return false;
  if (customerId) {
    const byCid = await db
      .prepare(`SELECT 1 AS ok FROM pos_customers WHERE pos_id=? AND customer_id=? AND assigned_user_id IN (${ph(staffIds)}) LIMIT 1`)
      .bind(posId, customerId, ...staffIds)
      .first();
    if (byCid) return true;
  }
  if (phone) {
    const byPhone = await db
      .prepare(`SELECT 1 AS ok FROM pos_customers WHERE pos_id=? AND phone=? AND assigned_user_id IN (${ph(staffIds)}) LIMIT 1`)
      .bind(posId, phone, ...staffIds)
      .first();
    if (byPhone) return true;
  }
  return false;
}

/**
 * Kiểm quyền xem 1 đơn hàng theo đúng bảng 5 cấp bậc E1 (16/12/2026):
 * 0. POS là lớp đầu tiên: đơn ngoài allowedPos -> chặn tuyệt đối.
 * 1. Chủ hệ thống (owner): tất cả.
 * 2. Giám đốc (director): mọi đơn trong các POS được giao.
 * 3. Trưởng nhóm (lead): đơn của cả bộ phận mình (mọi team trong bộ phận).
 * 4. Mentor (mentor): đơn của người trong team mình.
 * 5. Nhân viên (staff): đơn mình lên, mình chốt, hoặc khách mình đang cầm.
 */
export async function canAccessOrder(
  db: D1Database,
  user: OrderViewer,
  order: Pick<OrderRowCore, 'pos_id' | 'seller_id' | 'care_id' | 'creator_id' | 'first_confirmed_by' | 'customer_id' | 'phone'>,
): Promise<boolean> {
  const validPos = allowedPos(user).filter((id) => id !== NO_POS);
  if (!validPos.includes(order.pos_id)) return false;

  if (isOwner(user) || user.role === 'director') return true;

  const actors = [order.seller_id, order.care_id, order.creator_id, order.first_confirmed_by]
    .map((x) => (x ? String(x).trim() : ''))
    .filter(Boolean);

  if (user.role === 'lead') {
    const dept = user.teamScope ? user.teamScope.dept : user.team;
    if (dept === 'all') return true;
    const myIds = await ownPosUserIds(db, user);
    if (actors.some((a) => myIds.includes(a))) return true;
    if (!actors.length) return false;
    const sub = teamSubquery(dept, false);
    if (!sub) return true;
    const row = await db
      .prepare(`SELECT 1 AS ok WHERE ${actors.map(() => `? IN ${sub}`).join(' OR ')}`)
      .bind(...actors)
      .first();
    if (row) return true;
    const hrRow = await db
      .prepare(`SELECT 1 AS ok FROM hr_pos_team WHERE pos_user_id IN (${ph(actors)}) AND team=? LIMIT 1`)
      .bind(...actors, dept)
      .first()
      .catch(() => null);
    return !!hrRow;
  }

  if (user.role === 'mentor') {
    const teamIds = [...new Set([...(await staffScope(db, user)), ...(await ownPosUserIds(db, user))])];
    if (!teamIds.length) return false;
    if (actors.some((a) => teamIds.includes(a))) return true;
    return customerAssignedIn(db, order.pos_id, order.customer_id, order.phone, teamIds);
  }

  // Vai trò 'staff' (Nhân viên): đơn mình lên, mình bán/chăm, mình xác nhận chốt, hoặc khách mình đang cầm.
  const myIds = await ownPosUserIds(db, user);
  if (!myIds.length) return false;
  if (actors.some((a) => myIds.includes(a))) return true;
  return customerAssignedIn(db, order.pos_id, order.customer_id, order.phone, myIds);
}

/** Chuẩn hoá tham số id đơn ("<posId>:<orderId>" hoặc cặp posId + orderId). */
export function resolveOrderPk(idParam: string | null, posIdParam: string | null, orderIdParam: string | null): string | null {
  const direct = (idParam ?? '').trim();
  if (direct.includes(':')) return direct.slice(0, 120);
  const posId = (posIdParam ?? '').trim();
  const code = (orderIdParam ?? direct).trim().replace(/^#/, '');
  if (posId && code && POS.some((p) => p.id === posId)) return `${posId}:${code}`;
  return null;
}

export type AppOrderCard =
  | {
      authorized: true;
      id: string;
      orderId: string;
      posId: string;
      posName: string;
      statusCode: number | null;
      statusName: string;
      net: number;
      primaryProduct: string | null;
      itemCount: number;
      sellerName: string | null;
      closerName: string | null;
      createdAt: string | null;
      firstConfirmedAt: string | null;
      auditDetailToken?: string;
    }
  | {
      authorized: false;
      id: string;
      orderId: string;
      posId: string;
      posName: string;
      statusCode: number | null;
      statusName: string;
      auditDetailToken?: string;
    };

/** Tóm tắt Thẻ Đơn trong Chat (E2.1): không có quyền thì chỉ trả thẻ rút gọn (mã đơn + trạng thái), không lộ tiền/sản phẩm/người bán. */
export async function loadAppOrderCard(db: D1Database, user: OrderViewer, pk: string): Promise<AppOrderCard | null> {
  const order = await db
    .prepare(
      'SELECT id,pos_id,source_order_id,phone,customer_id,created_at,status_code,seller_id,care_id,creator_id,first_confirmed_at,first_confirmed_by,current_total,total_discount,net_total,total_quantity FROM raw_pos_orders WHERE id=?',
    )
    .bind(pk)
    .first<OrderRowCore>();
  if (!order) return null;

  const posName = POS.find((p) => p.id === order.pos_id)?.name ?? order.pos_id;
  const statusName = ORDER_STATUS[Number(order.status_code)] ?? String(order.status_code ?? '—');
  const custAudit = formatCustomerAuditInfo(order.pos_id, order.customer_id, order.phone);

  const allowed = await canAccessOrder(db, user, order);
  if (!allowed) {
    return {
      authorized: false,
      id: order.id,
      orderId: order.source_order_id,
      posId: order.pos_id,
      posName,
      statusCode: order.status_code,
      statusName,
      auditDetailToken: custAudit.detailToken,
    };
  }

  const [items, names] = await db.batch([
    db.prepare('SELECT name,quantity FROM raw_pos_order_items WHERE order_id=? ORDER BY id LIMIT 10').bind(pk),
    db.prepare("SELECT user_id, MAX(name) AS name FROM pos_users WHERE name<>'' GROUP BY user_id"),
  ]);
  const nameMap = new Map((names.results as { user_id: string; name: string }[]).map((r) => [r.user_id, r.name]));
  const who = (uid: string | null) => (uid ? nameMap.get(uid) ?? `NV ${uid.slice(0, 8)}` : null);
  const itemRows = items.results as { name: string; quantity: number }[];
  const firstItem = itemRows[0]?.name ?? null;
  const count = itemRows.reduce((s, r) => s + Number(r.quantity || 0), 0) || Number(order.total_quantity ?? itemRows.length);
  const net = Number(order.net_total ?? (Number(order.current_total ?? 0) - Number(order.total_discount ?? 0)));

  return {
    authorized: true,
    id: order.id,
    orderId: order.source_order_id,
    posId: order.pos_id,
    posName,
    statusCode: order.status_code,
    statusName,
    net,
    primaryProduct: firstItem,
    itemCount: count,
    sellerName: who(order.seller_id ?? order.creator_id),
    closerName: who(order.first_confirmed_by),
    createdAt: order.created_at,
    firstConfirmedAt: order.first_confirmed_at,
    auditDetailToken: custAudit.detailToken,
  };
}

function minutesBetween(startIso: string | null, endIso: string | null): number | null {
  if (!startIso || !endIso) return null;
  const norm = (s: string) => Date.parse(/(?:Z|[+-]\d{2}:\d{2})$/i.test(s) ? s : `${s}Z`);
  const a = norm(startIso), b = norm(endIso);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return null;
  return Math.round((b - a) / 60000);
}

async function relatedCallsIfAvailable(db: D1Database, posId: string, phone: string | null, sourceOrderId: string) {
  const hasTable = await db
    .prepare("SELECT 1 AS ok FROM sqlite_master WHERE type='table' AND name='call_logs' LIMIT 1")
    .first()
    .catch(() => null);
  if (!hasTable) return [];
  const rows = await db
    .prepare(
      'SELECT id,user_id,outcome,kenh,content,created_at FROM call_logs WHERE deleted_at IS NULL AND pos_id=? AND (order_id=? OR (? IS NOT NULL AND phone=?)) ORDER BY created_at DESC LIMIT 20',
    )
    .bind(posId, sourceOrderId, phone, phone)
    .all<{ id: string; user_id: string; outcome: string; kenh?: string; content: string | null; created_at: string }>()
    .catch(() => ({ results: [] }));
  return rows.results;
}

/** Chi tiết đơn hàng đầy đủ theo E1 + S16.1: kiểm quyền 5 cấp ở máy chủ, SĐT khách luôn che giữa, chỉ trả dialPhone khi người cầm khách (hoặc cấp trên / người được cấp quyền) bấm Gọi (?dial=1). */
export async function loadAppOrderDetail(
  db: D1Database,
  user: OrderViewer,
  pk: string,
  opts: { dial?: boolean; now?: Date } = {},
) {
  const order = await db
    .prepare(`SELECT o.*, ${rawJsonOf('o')} AS raw_json_full FROM raw_pos_orders o WHERE o.id=?`)
    .bind(pk)
    .first<OrderRowCore>();
  if (!order) return { kind: 'not_found' as const };

  const allowed = await canAccessOrder(db, user, order);
  if (!allowed) return { kind: 'forbidden' as const, posId: order.pos_id, orderId: order.source_order_id };

  const dialAccess = await resolveCustomerDialAccess(db, user, {
    posId: order.pos_id,
    customerId: order.customer_id,
    phone: order.phone,
    fallbackHolderPosUserId: order.care_id ?? order.seller_id,
    now: opts.now,
  });

  if (opts.dial) {
    if (!dialAccess.canDial || !dialAccess.phone) {
      return {
        kind: 'dial_forbidden' as const,
        posId: order.pos_id,
        orderId: order.source_order_id,
        holderCode: dialAccess.holderCode,
        holderName: dialAccess.holderName,
        auditDetail: `${dialAccess.auditDetailToken} ly_do=${dialAccess.reason ?? 'not_holder'}`,
      };
    }
  }

  const [itemsRes, namesRes, shopsRes] = await db.batch([
    db.prepare('SELECT name,quantity,retail_price,discount,line_total,returned_count,is_bonus FROM raw_pos_order_items WHERE order_id=? ORDER BY id').bind(pk),
    db.prepare("SELECT user_id, MAX(name) AS name FROM pos_users WHERE name<>'' GROUP BY user_id"),
    db.prepare('SELECT id, shop_id FROM pos_shops'),
  ]);

  const nameMap = new Map((namesRes.results as { user_id: string; name: string }[]).map((r) => [r.user_id, r.name]));
  const who = (v: string | number | null | undefined) => (v ? nameMap.get(String(v)) ?? `NV ${String(v).slice(0, 8)}` : null);
  const parse = (v: string | null | undefined) => {
    try { return v ? JSON.parse(v) : null; } catch { return null; }
  };

  const raw = parse(order.raw_json_full) as Record<string, unknown> | null;
  const history = (parse(order.status_history_json) as { old_status: number | null; status: number | null; editor_id: string | null; updated_at: string | null }[] | null) ?? [];
  const partner = (raw?.partner as { partner_name?: string; extend_code?: string } | null) ?? null;
  const addr = raw?.shipping_address as Record<string, string> | undefined;
  const shopId = (shopsRes.results as { id: string; shop_id: string | null }[]).find((s) => s.id === order.pos_id)?.shop_id ?? null;
  // SĐT của chính khách viết kiểu lạ, vd. (090) 0000 001 hay 0900,000,001: nhận theo 9 số cuối rồi che, sau đó mới che các số viết kiểu thường.
  const chin = (order.phone ?? '').replace(/\D/g, '').slice(-9);
  const cuaKhach = chin.length === 9 ? new RegExp(`(?:\\(?\\+?(?:0{0,2}84|0)\\D{0,3}(?:0\\D{0,3})?)?${chin.split('').join('\\D{0,3}')}(?!\\d)`, 'g') : null;
  const chu = (v: unknown) => {
    if (typeof v !== 'string' || !v.trim()) return null;
    return maskPhonesIn(cuaKhach ? v.trim().replace(cuaKhach, `•••${chin.slice(-3)}`) : v.trim());
  };
  const calls = await relatedCallsIfAvailable(db, order.pos_id, order.phone, order.source_order_id);
  const ref = order.phone ? await phoneRef(order.pos_id, order.phone).catch(() => null) : null;

  return {
    kind: 'ok' as const,
    target: `order:${order.pos_id}:${order.source_order_id}`,
    customerAuditDetail: dialAccess.auditDetailToken,
    data: {
      id: order.id,
      orderId: order.source_order_id,
      posId: order.pos_id,
      posName: POS.find((p) => p.id === order.pos_id)?.name ?? order.pos_id,
      shopId,
      customer: chu(order.customer_name),
      customerId: dialAccess.customerId,
      maskedPhone: maskMiddlePhone(order.phone),
      phone: maskMiddlePhone(order.phone),
      phoneRef: ref,
      canDial: dialAccess.canDial && !!dialAccess.phone,
      holderCode: dialAccess.holderCode,
      holderName: dialAccess.holderName,
      goiCapQuyenEnabled: dialAccess.goiCapQuyenEnabled,
      canManageCallGrant: dialAccess.canManageCallGrant,
      grantedUntil: dialAccess.grantedUntil,
      ...(opts.dial && dialAccess.canDial && dialAccess.phone ? { dialPhone: dialAccess.phone } : {}),
      createdAt: order.created_at,
      updatedAt: order.updated_at,
      statusCode: order.status_code,
      statusName: ORDER_STATUS[Number(order.status_code)] ?? String(order.status_code ?? '—'),
      // Bảy ô web có mà app thiếu (25/12/2026; E1 "hiện rõ mọi thứ của đơn", ai mở được đơn theo năm cấp ở canAccessOrder): SĐT lẫn trong tên, địa chỉ vẫn che.
      subStatus: order.sub_status ?? null,
      sellerAssignedAt: order.seller_assigned_at ?? null,
      warehouse: chu((raw?.warehouse_info as { name?: unknown } | null | undefined)?.name),
      receiver: chu(addr?.full_name),
      address: chu(addr?.full_address),
      returnedReason: chu(raw?.returned_reason_name),
      pancakeUrl: shopId ? `https://pos.pancake.vn/shop/${shopId}/orders?order_id=${order.source_order_id}` : null,
      sellerName: who(order.seller_id ?? order.creator_id),
      creatorName: who(order.creator_id),
      marketerName: who(order.marketer_id) ?? ((raw?.marketer as { name?: string } | null)?.name ?? null),
      careName: who(order.care_id),
      closerName: who(order.first_confirmed_by),
      firstConfirmedAt: order.first_confirmed_at,
      responseMinutes: minutesBetween(order.created_at, order.first_confirmed_at),
      firstSentAt: order.first_sent_at,
      deliveredAt: order.delivered_at,
      returnedAt: order.returned_at,
      cancelledAt: order.cancelled_at,
      gross: Number(order.current_total ?? 0),
      discount: Number(order.total_discount ?? 0),
      shippingFee: Number(order.shipping_fee ?? 0),
      net: Number(order.net_total ?? (Number(order.current_total ?? 0) - Number(order.total_discount ?? 0))),
      cod: Number(order.cod ?? 0),
      moneyToCollect: Number(order.money_to_collect ?? 0),
      quantity: Number(order.total_quantity ?? 0),
      source: (raw?.order_sources_name as string | undefined) ?? order.order_source ?? null,
      trackingCode: partner?.extend_code ?? null,
      carrierName: partner?.partner_name ?? null,
      trackingLink: (raw?.tracking_link as string | undefined) ?? null,
      province: addr?.province_name ?? null,
      note: chu(order.note),
      tags: (parse(order.tags_json) as unknown[]) ?? [],
      items: (itemsRes.results as Record<string, string | number | null>[]).map((i) => ({
        name: String(i.name ?? ''),
        quantity: Number(i.quantity ?? 0),
        price: Number(i.retail_price ?? 0),
        discount: Number(i.discount ?? 0),
        total: Number(i.line_total ?? 0),
        returned: Number(i.returned_count ?? 0),
        bonus: !!i.is_bonus,
      })),
      history: history.map((h) => ({
        from: h.old_status,
        to: h.status,
        fromName: h.old_status === null ? null : ORDER_STATUS[Number(h.old_status)] ?? String(h.old_status),
        toName: h.status === null ? null : ORDER_STATUS[Number(h.status)] ?? String(h.status),
        by: who(h.editor_id),
        at: h.updated_at,
      })),
      calls,
    },
  };
}
