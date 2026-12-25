// Một đường tìm khách & đơn hàng duy nhất (E3.4 + Z15 + E2.1): dùng chung cho ghi cuộc gọi CSKH, app iPhone và Thẻ Khách / Thẻ Đơn trong Chat.
// Không tạo chỉ mục rộng mới trên raw_pos_orders; luôn lọc theo allowedPos + phân quyền 5 cấp bậc; SĐT trả ra luôn che giữa (098•••4321).
import { allowedPos, isOwner, NO_POS } from '@/lib/auth/access';
import { openPhoneRef, phoneRef, redactPhones, seesFullPhone } from '@/lib/auth/phone-privacy';
import { NOTE_LIVE } from '@/lib/pancake/note-removed';
import { ORDER_STATUS } from '@/lib/pancake/pancake';
import { rawJsonJoin, rawJsonOf } from '@/lib/pancake/raw-json';
import { formatCustomerAuditInfo, isCallDelegationEnabled, resolveCustomerDialAccess, resolveEffectiveHolderPosUserId } from '@/lib/reports/call-access';
import { customerDetail } from '@/lib/reports/customer-report';
import { customerAuditTarget } from '@/lib/reports/customer-timeline';
import { canAccessOrder, maskMiddlePhone, ownPosUserIds, type OrderRowCore, type OrderViewer } from '@/lib/reports/order-access';
import { POS } from '@/lib/shared/report-model';
import { addDays, todayVn, vnDayStartUtc } from '@/lib/shared/report-time';
import { escapeLike, orderKeys, phoneVariants } from '@/lib/shared/search-query';
import { likeVariants } from '@/lib/shared/tim-ban-ghi';
import { staffScope } from '@/lib/teams/staff-scope';
import { teamSubquery } from '@/lib/teams/team';

export type CustomerSearchHit = {
  ref: string;
  posId: string;
  posName: string;
  name: string;
  maskedPhone: string;
  assignedName: string | null;
  orderCount: number;
  totalNet: number;
  lastOrderId: string | null;
  lastOrderAt: string | null;
  lastOrderNet?: number | null;
};

export type OrderSearchHit = {
  id: string;
  orderId: string;
  posId: string;
  posName: string;
  statusCode: number | null;
  statusName: string;
  net: number;
  primaryProduct: string | null;
  sellerName: string | null;
  createdAt: string | null;
  customerName: string | null;
  maskedPhone: string;
  carrierName?: string | null;
  trackingCode?: string | null;
};

export type UnifiedFindResult = {
  customers: CustomerSearchHit[];
  orders: OrderSearchHit[];
};

const MAX_RESULTS = 20;
const MIN_INTERVAL_MS = 300;
export const MAX_SEARCHES_PER_MINUTE = 30;
const RATE_WINDOW_MS = 60_000;
/** Trần thời gian (ms) cho bước tìm mã vận đơn trong JSON gốc (M5, 17/12/2026). */
export const TRACKING_SCAN_BUDGET_MS = 1200;

type UserSearchWindow = { lastAt: number; windowStart: number; count: number };
const searchRateByUser = new Map<string, UserSearchWindow>();

export type CustomerFindRateDecision =
  | { ok: true; count: number }
  | { ok: false; reason: 'burst'; count: number; choMs: number }
  | { ok: false; reason: 'minute_cap'; count: number };

function pruneExpiredSearchWindows(now: number) {
  if (searchRateByUser.size < 256) return;
  for (const [uid, w] of searchRateByUser) {
    if (now - w.windowStart >= RATE_WINDOW_MS && now - w.lastAt >= RATE_WINDOW_MS) {
      searchRateByUser.delete(uid);
    }
  }
}

/** M7 (17/12/2026): Chặn cả bấm dồn < 300 ms lẫn quét dần toàn bộ khách (trần mỗi phút mỗi người + tự dọn bộ nhớ). */
export function checkCustomerFindRateDetail(userId: string, now = Date.now()): CustomerFindRateDecision {
  pruneExpiredSearchWindows(now);
  let w = searchRateByUser.get(userId);
  if (!w || now - w.windowStart >= RATE_WINDOW_MS) {
    w = { lastAt: 0, windowStart: now, count: 0 };
    searchRateByUser.set(userId, w);
  }
  if (w.count >= MAX_SEARCHES_PER_MINUTE) {
    w.count += 1;
    return { ok: false, reason: 'minute_cap', count: w.count };
  }
  if (w.lastAt > 0 && now - w.lastAt < MIN_INTERVAL_MS) {
    return { ok: false, reason: 'burst', count: w.count, choMs: MIN_INTERVAL_MS - (now - w.lastAt) };
  }
  w.lastAt = now;
  w.count += 1;
  return { ok: true, count: w.count };
}

/** Gõ nhanh (app hỏi lại sau mỗi chữ, 25/12/2026): hai lượt cách nhau dưới 300 ms thì lượt sau chờ cho đủ nhịp rồi tìm, không trả lỗi. Trần mỗi phút giữ nguyên;
 *  chờ quá `lanToiDa` nhịp mà vẫn có lượt khác chen vào thì mới từ chối. */
export async function choNhipTim(userId: string, lanToiDa = 5): Promise<CustomerFindRateDecision> {
  let kq = checkCustomerFindRateDetail(userId);
  for (let i = 0; i < lanToiDa && !kq.ok && kq.reason === 'burst'; i++) {
    const cho = kq.choMs;
    await new Promise((xong) => setTimeout(xong, cho));
    kq = checkCustomerFindRateDetail(userId);
  }
  return kq;
}

export function checkCustomerFindRate(userId: string, now = Date.now()): boolean {
  return checkCustomerFindRateDetail(userId, now).ok;
}

export function resetCustomerFindRateForTest() {
  searchRateByUser.clear();
}

const ph = (list: readonly string[]) => list.map(() => '?').join(',');
const posNameOf = (id: string) => POS.find((p) => p.id === id)?.name ?? id;

/**
 * N2 (17/12/2026): Chỉ nhận diện là mã vận đơn khi chuỗi là 1 token không khoảng trắng dài 6–32 ký tự,
 * chỉ gồm `[A-Z0-9_-]`, và BẮT BUỘC có CẢ chữ cái ASCII `[A-Z]` LẪN chữ số `[0-9]`.
 * Chuỗi toàn chữ (ví dụ tên không dấu viết liền `nguyenvanthao`) hoặc toàn số (`0901234567`) đều trả `false`.
 */
export function isTrackingCodeCandidateQuery(rawQuery: string): boolean {
  const q = rawQuery.trim();
  if (!q || /\s/.test(q)) return false;
  const upper = q.toUpperCase();
  return /^[A-Z0-9_-]{6,32}$/.test(upper) && /[A-Z]/.test(upper) && /[0-9]/.test(upper);
}

/** Kiểm tra người dùng có quyền xem khách (posId, phone, assignedUserId) theo 5 cấp bậc không. */
export async function canAccessCustomer(
  db: D1Database,
  user: OrderViewer,
  posId: string,
  phone: string,
  assignedUserId?: string | null,
  opts?: { flagOn?: boolean; scopedIds?: string[]; customerId?: string | null },
): Promise<boolean> {
  const validPos = allowedPos(user).filter((id) => id !== NO_POS);
  if (!validPos.includes(posId)) return false;
  if (isOwner(user) || user.role === 'director') return true;

  // B3 (17/12/2026): Nhận sẵn `flagOn` từ ngoài vòng lặp để không đọc lại công tắc trên từng dòng tìm khách.
  const flagOn = opts?.flagOn ?? (await isCallDelegationEnabled(db));
  const effectiveAssigned = await resolveEffectiveHolderPosUserId(db, posId, {
    customerId: opts?.customerId,
    phone,
    defaultAssignedUserId: assignedUserId,
    flagOn,
  });

  if (user.role === 'lead') {
    const dept = user.teamScope ? user.teamScope.dept : user.team;
    if (dept === 'all') return true;
    const sub = teamSubquery(dept, false);
    if (!sub) return true;
    if (effectiveAssigned) {
      const okAssigned = await db.prepare(`SELECT 1 AS ok WHERE ? IN ${sub}`).bind(effectiveAssigned).first();
      if (okAssigned) return true;
    }
    const okSeller = await db
      .prepare(`SELECT 1 AS ok FROM customer_stats WHERE pos_id=? AND phone=? AND seller_id IN ${sub} LIMIT 1`)
      .bind(posId, phone)
      .first();
    if (okSeller) return true;
    const okOrder = await db
      .prepare(`SELECT 1 AS ok FROM raw_pos_orders WHERE pos_id=? AND phone=? AND (seller_id IN ${sub} OR care_id IN ${sub}) LIMIT 1`)
      .bind(posId, phone)
      .first();
    return !!okOrder;
  }

  const scopedIds = opts?.scopedIds
    ?? (user.role === 'mentor'
      ? [...new Set([...(await staffScope(db, user)), ...(await ownPosUserIds(db, user))])]
      : await ownPosUserIds(db, user));
  if (!scopedIds.length) return false;
  if (effectiveAssigned && scopedIds.includes(effectiveAssigned)) return true;

  const custRow = await db
    .prepare('SELECT customer_id,assigned_user_id FROM pos_customers WHERE pos_id=? AND phone=? LIMIT 1')
    .bind(posId, phone)
    .first<{ customer_id: string | null; assigned_user_id: string | null }>();
  if (custRow) {
    const holder = await resolveEffectiveHolderPosUserId(db, posId, {
      customerId: custRow.customer_id,
      phone,
      defaultAssignedUserId: custRow.assigned_user_id,
      flagOn,
    });
    if (holder && scopedIds.includes(holder)) return true;
  }

  const byOrder = await db
    .prepare(
      `SELECT 1 AS ok FROM raw_pos_orders WHERE pos_id=? AND phone=? AND (seller_id IN (${ph(scopedIds)}) OR care_id IN (${ph(scopedIds)}) OR creator_id IN (${ph(scopedIds)}) OR first_confirmed_by IN (${ph(scopedIds)})) LIMIT 1`,
    )
    .bind(posId, phone, ...scopedIds, ...scopedIds, ...scopedIds, ...scopedIds)
    .first();
  return !!byOrder;
}

/**
 * Tìm khách & đơn hàng trong phạm vi POS + cấp bậc của người gọi:
 * - Gõ đủ SĐT -> chỉ mục (pos_id, phone)
 * - Gõ 3–8 chữ số cuối SĐT -> LIKE '%digits' trong allowedPos
 * - Gõ mã đơn -> khoá chính raw_pos_orders.id = '<posId>:<code>'
 * - Gõ chữ (tên khách hoặc tên sản phẩm) -> LIKE trên pos_customers & pos_products -> raw_pos_order_items (chỉ mục sẵn có)
 */
export async function findCustomersAndOrders(
  db: D1Database,
  user: OrderViewer,
  rawQuery: string,
  opts: { trackingBudgetMs?: number } = {},
): Promise<UnifiedFindResult> {
  const startedAt = Date.now();
  const budgetMs = opts.trackingBudgetMs ?? TRACKING_SCAN_BUDGET_MS;
  const q = rawQuery.trim().slice(0, 60);
  const posIds = allowedPos(user).filter((id) => id !== NO_POS);
  if (!posIds.length || !q) return { customers: [], orders: [] };

  const onlyDigits = /^\+?[\d\s().-]+$/.test(q);
  const digits = q.replace(/\D/g, '');
  if (onlyDigits && digits.length < 3) return { customers: [], orders: [] };
  if (!onlyDigits && q.length < 2) return { customers: [], orders: [] };

  type CandCust = {
    pos_id: string;
    phone: string;
    name: string;
    assigned_user_id: string | null;
    order_count: number;
    purchased_amount: number;
    last_order_at: string | null;
  };

  const custMap = new Map<string, CandCust>();
  const orderMap = new Map<string, OrderRowCore>();

  const phones = phoneVariants(q);
  const oKeys = orderKeys(q, posIds);

  // 1. Tra theo SĐT đầy đủ, đầu số (dùng B-tree idx_pos_customers_phone), hoặc 3–6 số đuôi
  if (phones.length) {
    const [cRows, oRows] = await db.batch([
      db
        .prepare(
          `SELECT pos_id,phone,name,assigned_user_id,order_count,purchased_amount,last_order_at FROM pos_customers WHERE pos_id IN (${ph(posIds)}) AND phone IN (${ph(phones)}) LIMIT 30`,
        )
        .bind(...posIds, ...phones),
      db
        .prepare(
          `SELECT id,pos_id,source_order_id,phone,customer_id,customer_name,created_at,status_code,seller_id,care_id,creator_id,first_confirmed_at,first_confirmed_by,current_total,total_discount,net_total,total_quantity FROM raw_pos_orders INDEXED BY idx_raw_orders_phone WHERE pos_id IN (${ph(posIds)}) AND phone IN (${ph(phones)}) ORDER BY created_at DESC LIMIT 25`,
        )
        .bind(...posIds, ...phones),
    ]);
    for (const c of cRows.results as CandCust[]) if (c.phone) custMap.set(`${c.pos_id}:${c.phone}`, c);
    for (const o of oRows.results as OrderRowCore[]) {
      orderMap.set(o.id, o);
      if (o.phone && !custMap.has(`${o.pos_id}:${o.phone}`)) {
        custMap.set(`${o.pos_id}:${o.phone}`, {
          pos_id: o.pos_id,
          phone: o.phone,
          name: o.customer_name || 'Khách hàng',
          assigned_user_id: o.care_id ?? o.seller_id,
          order_count: 1,
          purchased_amount: Number(o.net_total ?? o.current_total ?? 0),
          last_order_at: o.created_at,
        });
      }
    }
  } else if (/^\d{3,9}$/.test(digits) && onlyDigits) {
    const isVnMobilePrefix = digits.length >= 5 && /^(?:0[235789]|84[235789])/.test(digits);
    if (isVnMobilePrefix) {
      const localPrefix = digits.startsWith('84') ? `0${digits.slice(2)}` : digits;
      const upperBound = `${localPrefix.slice(0, -1)}${String.fromCharCode(localPrefix.charCodeAt(localPrefix.length - 1) + 1)}`;
      const cRows = await db
        .prepare(
          `SELECT pos_id,phone,name,assigned_user_id,order_count,purchased_amount,last_order_at FROM pos_customers INDEXED BY idx_pos_customers_phone WHERE pos_id IN (${ph(posIds)}) AND phone>=? AND phone<? LIMIT 30`,
        )
        .bind(...posIds, localPrefix, upperBound)
        .all<CandCust>();
      for (const c of cRows.results) if (c.phone) custMap.set(`${c.pos_id}:${c.phone}`, c);
    }
    if (custMap.size === 0 && digits.length <= 6) {
      const cRows = await db
        .prepare(
          `SELECT pos_id,phone,name,assigned_user_id,order_count,purchased_amount,last_order_at FROM pos_customers WHERE pos_id IN (${ph(posIds)}) AND phone LIKE ? ESCAPE '\\' LIMIT 30`,
        )
        .bind(...posIds, `%${escapeLike(digits)}`)
        .all<CandCust>();
      for (const c of cRows.results) if (c.phone) custMap.set(`${c.pos_id}:${c.phone}`, c);
    }
  }

  // 2. Tra theo mã đơn chính xác (khoá chính "<posId>:<code>")
  if (oKeys.length) {
    const oRows = await db
      .prepare(
        `SELECT id,pos_id,source_order_id,phone,customer_id,customer_name,created_at,status_code,seller_id,care_id,creator_id,first_confirmed_at,first_confirmed_by,current_total,total_discount,net_total,total_quantity FROM raw_pos_orders WHERE id IN (${ph(oKeys)}) LIMIT 20`,
      )
      .bind(...oKeys)
      .all<OrderRowCore>();
    for (const o of oRows.results) {
      orderMap.set(o.id, o);
      if (o.phone && !custMap.has(`${o.pos_id}:${o.phone}`)) {
        const c = await db
          .prepare('SELECT pos_id,phone,name,assigned_user_id,order_count,purchased_amount,last_order_at FROM pos_customers WHERE pos_id=? AND phone=? LIMIT 1')
          .bind(o.pos_id, o.phone)
          .first<CandCust>();
        custMap.set(
          `${o.pos_id}:${o.phone}`,
          c ?? {
            pos_id: o.pos_id,
            phone: o.phone,
            name: o.customer_name || 'Khách hàng',
            assigned_user_id: o.care_id ?? o.seller_id,
            order_count: 1,
            purchased_amount: Number(o.net_total ?? o.current_total ?? 0),
            last_order_at: o.created_at,
          },
        );
      }
    }
  }

  // 3. Tra theo chữ (tên khách hoặc tên sản phẩm cho Thẻ Đơn E2.1)
  if (!onlyDigits) {
    const likes = likeVariants(q);
    const likeExpr = (col: string) => `(${likes.map(() => `${col} LIKE ? ESCAPE '\\'`).join(' OR ')})`;
    const cRows = await db
      .prepare(
        `SELECT pos_id,phone,name,assigned_user_id,order_count,purchased_amount,last_order_at FROM pos_customers WHERE pos_id IN (${ph(posIds)}) AND phone IS NOT NULL AND ${likeExpr('name')} LIMIT 25`,
      )
      .bind(...posIds, ...likes)
      .all<CandCust>();
    for (const c of cRows.results) if (c.phone) custMap.set(`${c.pos_id}:${c.phone}`, c);

    // Lấy đơn gần nhất của các khách khớp tên + đơn khớp sản phẩm qua chỉ mục idx_raw_items_pos_product
    const matchedPhones = [...custMap.values()].map((c) => c.phone).slice(0, 8);
    if (matchedPhones.length) {
      const oByCust = await db
        .prepare(
          `SELECT id,pos_id,source_order_id,phone,customer_id,customer_name,created_at,status_code,seller_id,care_id,creator_id,first_confirmed_at,first_confirmed_by,current_total,total_discount,net_total,total_quantity FROM raw_pos_orders INDEXED BY idx_raw_orders_phone WHERE pos_id IN (${ph(posIds)}) AND phone IN (${ph(matchedPhones)}) ORDER BY created_at DESC LIMIT 20`,
        )
        .bind(...posIds, ...matchedPhones)
        .all<OrderRowCore>();
      for (const o of oByCust.results) orderMap.set(o.id, o);
    }

    const prods = await db
      .prepare(`SELECT pos_id,product_id FROM pos_products WHERE pos_id IN (${ph(posIds)}) AND ${likeExpr('product_name')} LIMIT 10`)
      .bind(...posIds, ...likes)
      .all<{ pos_id: string; product_id: string }>()
      .catch(() => ({ results: [] as { pos_id: string; product_id: string }[] }));
    if (prods.results.length) {
      const prodIds = [...new Set(prods.results.map((p) => p.product_id).filter(Boolean))];
      if (prodIds.length) {
        const itemOrders = await db
          .prepare(`SELECT DISTINCT order_id FROM raw_pos_order_items WHERE pos_id IN (${ph(posIds)}) AND product_id IN (${ph(prodIds)}) LIMIT 20`)
          .bind(...posIds, ...prodIds)
          .all<{ order_id: string }>();
        const pks = itemOrders.results.map((r) => r.order_id).filter((id) => !orderMap.has(id));
        if (pks.length) {
          const oByProd = await db
            .prepare(
              `SELECT id,pos_id,source_order_id,phone,customer_id,customer_name,created_at,status_code,seller_id,care_id,creator_id,first_confirmed_at,first_confirmed_by,current_total,total_discount,net_total,total_quantity FROM raw_pos_orders WHERE id IN (${ph(pks)})`,
            )
            .bind(...pks)
            .all<OrderRowCore>();
          for (const o of oByProd.results) orderMap.set(o.id, o);
        }
      }
    }
  }

  // 3b. Tra theo mã vận đơn (partner.extend_code trên Pancake, M5 + N2 17/12/2026):
  // CHỈ bật khi chuỗi có CẢ chữ cái ASCII `[A-Z]` LẪN chữ số `[0-9]` (`isTrackingCodeCandidateQuery`),
  // và các bước 1–3 KHÔNG ra kết quả nào. Gõ tên không dấu viết liền ("nguyenvanthao") hoặc SĐT ("090888") không bao giờ chạy câu này.
  const trackingToken = q.toUpperCase();
  const isTrackingCandidate =
    !onlyDigits
    && isTrackingCodeCandidateQuery(q)
    && custMap.size === 0
    && orderMap.size === 0;

  if (isTrackingCandidate && Date.now() - startedAt < budgetMs) {
    const rj = rawJsonJoin('o');
    const today = todayVn();
    const windows: [string, string | null][] = [
      [vnDayStartUtc(addDays(today, -30)), null],
      [vnDayStartUtc(addDays(today, -120)), vnDayStartUtc(addDays(today, -30))],
    ];
    for (const [fromUtc, toUtc] of windows) {
      if (orderMap.size > 0 || Date.now() - startedAt >= budgetMs) break;
      const upperClause = toUtc ? ' AND o.first_sent_at<?' : '';
      const binds = toUtc
        ? [...posIds, fromUtc, toUtc, `${escapeLike(trackingToken)}%`]
        : [...posIds, fromUtc, `${escapeLike(trackingToken)}%`];
      const tRows = await db
        .prepare(
          `SELECT o.id,o.pos_id,o.source_order_id,o.phone,o.customer_id,o.customer_name,o.created_at,o.status_code,o.seller_id,o.care_id,o.creator_id,o.first_confirmed_at,o.first_confirmed_by,o.current_total,o.total_discount,o.net_total,o.total_quantity
           FROM raw_pos_orders o ${rj.join}
           WHERE o.pos_id IN (${ph(posIds)}) AND o.first_sent_at IS NOT NULL AND o.first_sent_at>=?${upperClause}
             AND UPPER(COALESCE(json_extract(${rj.expr},'$.partner.extend_code'),'')) LIKE ? ESCAPE '\\'
           ORDER BY o.first_sent_at DESC LIMIT 15`,
        )
        .bind(...binds)
        .all<OrderRowCore>()
        .catch(() => ({ results: [] as OrderRowCore[] }));
      for (const o of tRows.results) {
        orderMap.set(o.id, o);
        if (o.phone && !custMap.has(`${o.pos_id}:${o.phone}`)) {
          custMap.set(`${o.pos_id}:${o.phone}`, {
            pos_id: o.pos_id,
            phone: o.phone,
            name: o.customer_name || 'Khách hàng',
            assigned_user_id: o.care_id ?? o.seller_id,
            order_count: 1,
            purchased_amount: Number(o.net_total ?? o.current_total ?? 0),
            last_order_at: o.created_at,
          });
        }
      }
    }
  }

  if (custMap.size === 0 && orderMap.size === 0) {
    return { customers: [], orders: [] };
  }

  const namesRes = await db.prepare("SELECT user_id, MAX(name) AS name FROM pos_users WHERE name<>'' GROUP BY user_id").all<{ user_id: string; name: string }>();
  const nameMap = new Map(namesRes.results.map((r) => [r.user_id, r.name]));
  const who = (uid: string | null | undefined) => (uid ? nameMap.get(uid) ?? `NV ${uid.slice(0, 8)}` : null);

  // 4. Kiểm quyền từng dòng theo 5 cấp bậc & tạo phoneRef mã hoá (tuyệt đối không trả SĐT thật)
  // B3 (17/12/2026): Đọc công tắc `goi_cap_quyen_v1` và phạm vi nhân viên đúng 1 lần trước vòng lặp tìm khách.
  const needsCustomerTierCheck = custMap.size > 0 && !isOwner(user) && user.role !== 'director';
  const flagOnForLoop = needsCustomerTierCheck ? await isCallDelegationEnabled(db) : false;
  const scopedIdsForLoop =
    needsCustomerTierCheck && user.role !== 'lead'
      ? user.role === 'mentor'
        ? [...new Set([...(await staffScope(db, user)), ...(await ownPosUserIds(db, user))])]
        : await ownPosUserIds(db, user)
      : undefined;

  const customers: CustomerSearchHit[] = [];
  for (const c of custMap.values()) {
    if (customers.length >= MAX_RESULTS) break;
    if (!(await canAccessCustomer(db, user, c.pos_id, c.phone, c.assigned_user_id, { flagOn: flagOnForLoop, scopedIds: scopedIdsForLoop }))) continue;
    const [latestOrder, orderAgg] = await Promise.all([
      db
        .prepare(
          `SELECT source_order_id,created_at,COALESCE(net_total,current_total-COALESCE(total_discount,0),0) AS latest_net
           FROM raw_pos_orders INDEXED BY idx_raw_orders_phone
           WHERE pos_id=? AND phone=? AND COALESCE(status_code,0)<>7
           ORDER BY created_at DESC LIMIT 1`,
        )
        .bind(c.pos_id, c.phone)
        .first<{ source_order_id: string; created_at: string | null; latest_net: number | null }>(),
      db
        .prepare(
          `SELECT COUNT(*) AS created_n,
                  COALESCE(SUM(CASE WHEN status_code IN (3,16) THEN COALESCE(net_total,current_total-COALESCE(total_discount,0),0) ELSE 0 END),0) AS delivered_net
           FROM raw_pos_orders INDEXED BY idx_raw_orders_phone
           WHERE pos_id=? AND phone=? AND COALESCE(status_code,0)<>7`,
        )
        .bind(c.pos_id, c.phone)
        .first<{ created_n: number; delivered_net: number }>(),
    ]);
    const inMemoryLatest = [...orderMap.values()].find((o) => o.pos_id === c.pos_id && o.phone === c.phone);
    const hasRawOrders = Number(orderAgg?.created_n ?? 0) > 0;
    customers.push({
      ref: await phoneRef(c.pos_id, c.phone),
      posId: c.pos_id,
      posName: posNameOf(c.pos_id),
      name: c.name || 'Khách hàng',
      maskedPhone: maskMiddlePhone(c.phone),
      assignedName: who(c.assigned_user_id),
      orderCount: hasRawOrders ? Number(orderAgg?.created_n ?? 0) : Number(c.order_count ?? 0),
      totalNet: hasRawOrders ? Number(orderAgg?.delivered_net ?? 0) : Number(c.purchased_amount ?? 0),
      lastOrderId: latestOrder?.source_order_id ?? inMemoryLatest?.source_order_id ?? null,
      lastOrderAt: latestOrder?.created_at ?? c.last_order_at ?? inMemoryLatest?.created_at ?? null,
      lastOrderNet:
        latestOrder?.latest_net != null
          ? Number(latestOrder.latest_net)
          : inMemoryLatest
            ? Number(inMemoryLatest.net_total ?? Number(inMemoryLatest.current_total ?? 0) - Number(inMemoryLatest.total_discount ?? 0))
            : null,
    });
  }

  const orders: OrderSearchHit[] = [];
  const sortedOrders = [...orderMap.values()].sort((a, b) => String(b.created_at ?? '').localeCompare(String(a.created_at ?? '')));
  for (const o of sortedOrders) {
    if (orders.length >= MAX_RESULTS) break;
    if (!(await canAccessOrder(db, user, o))) continue;
    const [firstItem, shipMeta] = await Promise.all([
      db.prepare('SELECT name FROM raw_pos_order_items WHERE order_id=? ORDER BY id LIMIT 1').bind(o.id).first<{ name: string }>(),
      db
        .prepare(
          `SELECT COALESCE(json_extract(${rawJsonOf('raw_pos_orders')},'$.partner.partner_name'), json_extract(${rawJsonOf('raw_pos_orders')},'$.partner_name')) AS carrier_name,
                  json_extract(${rawJsonOf('raw_pos_orders')},'$.partner.extend_code') AS tracking_code
           FROM raw_pos_orders WHERE id=? LIMIT 1`,
        )
        .bind(o.id)
        .first<{ carrier_name: string | null; tracking_code: string | number | null }>()
        .catch(() => null),
    ]);
    orders.push({
      id: o.id,
      orderId: o.source_order_id,
      posId: o.pos_id,
      posName: posNameOf(o.pos_id),
      statusCode: o.status_code,
      statusName: ORDER_STATUS[Number(o.status_code)] ?? String(o.status_code ?? '—'),
      net: Number(o.net_total ?? (Number(o.current_total ?? 0) - Number(o.total_discount ?? 0))),
      primaryProduct: firstItem?.name ?? null,
      sellerName: who(o.seller_id ?? o.creator_id),
      createdAt: o.created_at,
      customerName: o.customer_name,
      maskedPhone: maskMiddlePhone(o.phone),
      carrierName: shipMeta?.carrier_name ?? null,
      // Pancake có lúc ghi mã vận đơn là số: app cần chữ, gặp số là bỏ cả kết quả tìm.
      trackingCode: shipMeta?.tracking_code == null ? null : String(shipMeta.tracking_code),
    });
  }

  return { customers, orders };
}

export type AppCustomerCard =
  | {
      authorized: true;
      ref: string;
      posId: string;
      posName: string;
      name: string;
      maskedPhone: string;
      orderCount: number;
      totalNet: number;
      lastOrderAt: string | null;
      lastOrderDaysAgo: number | null;
      assignedName: string | null;
      lastCallOutcome: string | null;
      lastCallAt: string | null;
    }
  | {
      authorized: false;
      posId: string;
      posName: string;
      message: string;
    };

/** Tóm tắt Thẻ Khách trong Chat (Z15, /api/app/khach-the?ref=...): giải mã ref và kiểm quyền POS + cấp bậc của người nhận. */
export async function loadAppCustomerCard(
  db: D1Database,
  user: OrderViewer,
  ref: string,
  nowMs = Date.now(),
): Promise<{
  status: 200 | 400 | 403 | 404;
  body: AppCustomerCard | { error: string };
  auditTarget?: string;
  auditDetailToken?: string;
}> {
  const opened = await openPhoneRef(ref);
  if (!opened || !opened.posId || !opened.phone) {
    return { status: 400, body: { error: 'Mã tham chiếu khách không hợp lệ.' } };
  }
  const posId = opened.posId.split(',')[0] ?? '';
  if (!POS.some((p) => p.id === posId)) {
    return { status: 400, body: { error: 'POS không hợp lệ.' } };
  }
  const posName = posNameOf(posId);

  // N6: Kiểm POS trước tiên; ngoài phạm vi POS thì dừng ngay trước khi đọc bảng khách.
  const validPos = allowedPos(user).filter((id) => id !== NO_POS);
  if (!validPos.includes(posId)) {
    const auditInfo = formatCustomerAuditInfo(posId, null, opened.phone);
    return {
      status: 403,
      auditTarget: auditInfo.target,
      auditDetailToken: `${auditInfo.detailToken} ly_do=outside_pos`,
      body: {
        authorized: false,
        posId,
        posName,
        message: 'Bạn không có quyền xem khách POS này',
      },
    };
  }

  const cust = await db
    .prepare('SELECT customer_id,name,assigned_user_id,order_count,purchased_amount,last_order_at FROM pos_customers WHERE pos_id=? AND phone=? LIMIT 1')
    .bind(posId, opened.phone)
    .first<{ customer_id: string | null; name: string; assigned_user_id: string | null; order_count: number; purchased_amount: number; last_order_at: string | null }>();

  const flagOn = await isCallDelegationEnabled(db);
  const effectiveHolderId = await resolveEffectiveHolderPosUserId(db, posId, {
    customerId: cust?.customer_id,
    phone: opened.phone,
    defaultAssignedUserId: cust?.assigned_user_id,
    flagOn,
  });

  const auditInfo = formatCustomerAuditInfo(posId, cust?.customer_id, opened.phone);

  const allowed = await canAccessCustomer(db, user, posId, opened.phone, effectiveHolderId, {
    flagOn,
    customerId: cust?.customer_id,
  });
  if (!allowed) {
    return {
      status: 403,
      auditTarget: auditInfo.target,
      auditDetailToken: auditInfo.detailToken,
      body: {
        authorized: false,
        posId,
        posName,
        message: 'Bạn không có quyền xem khách POS này',
      },
    };
  }

  const stats = await db
    .prepare('SELECT name,orders,success_net FROM customer_stats WHERE pos_id=? AND phone=? LIMIT 1')
    .bind(posId, opened.phone)
    .first<{ name: string; orders: number; success_net: number }>();

  if (!cust && !stats) {
    return { status: 404, auditTarget: auditInfo.target, auditDetailToken: auditInfo.detailToken, body: { error: 'Không tìm thấy khách hàng.' } };
  }

  let assignedName: string | null = null;
  if (effectiveHolderId) {
    const u = await db
      .prepare("SELECT MAX(name) AS name FROM pos_users WHERE user_id=? AND name<>''")
      .bind(effectiveHolderId)
      .first<{ name: string | null }>();
    assignedName = u?.name ?? null;
  }

  const [latestOrder, orderAgg] = await Promise.all([
    db
      .prepare(
        `SELECT created_at FROM raw_pos_orders INDEXED BY idx_raw_orders_phone
         WHERE pos_id=? AND phone=? AND COALESCE(status_code,0)<>7
         ORDER BY created_at DESC LIMIT 1`,
      )
      .bind(posId, opened.phone)
      .first<{ created_at: string | null }>(),
    db
      .prepare(
        `SELECT COUNT(*) AS created_n,
                COALESCE(SUM(CASE WHEN status_code IN (3,16) THEN COALESCE(net_total,current_total-COALESCE(total_discount,0),0) ELSE 0 END),0) AS delivered_net
         FROM raw_pos_orders INDEXED BY idx_raw_orders_phone
         WHERE pos_id=? AND phone=? AND COALESCE(status_code,0)<>7`,
      )
      .bind(posId, opened.phone)
      .first<{ created_n: number; delivered_net: number }>(),
  ]);

  const lastOrderAt = latestOrder?.created_at ?? cust?.last_order_at ?? null;
  let lastOrderDaysAgo: number | null = null;
  if (lastOrderAt) {
    const ts = Date.parse(/(?:Z|[+-]\d{2}:\d{2})$/i.test(lastOrderAt) ? lastOrderAt : `${lastOrderAt}Z`);
    if (Number.isFinite(ts) && nowMs >= ts) lastOrderDaysAgo = Math.floor((nowMs - ts) / 86400_000);
  }

  let lastCallOutcome: string | null = null;
  let lastCallAt: string | null = null;
  const hasCalls = await db
    .prepare("SELECT 1 AS ok FROM sqlite_master WHERE type='table' AND name='call_logs' LIMIT 1")
    .first()
    .catch(() => null);
  if (hasCalls) {
    const c = await db
      .prepare('SELECT outcome,created_at FROM call_logs WHERE deleted_at IS NULL AND pos_id=? AND phone=? ORDER BY created_at DESC LIMIT 1')
      .bind(posId, opened.phone)
      .first<{ outcome: string; created_at: string }>()
      .catch(() => null);
    if (c) {
      lastCallOutcome = c.outcome;
      lastCallAt = c.created_at;
    }
  }

  return {
    status: 200,
    auditTarget: auditInfo.target,
    auditDetailToken: auditInfo.detailToken,
    body: {
      authorized: true,
      ref,
      posId,
      posName,
      name: cust?.name || stats?.name || 'Khách hàng',
      maskedPhone: maskMiddlePhone(opened.phone),
      orderCount: Number(orderAgg?.created_n ?? 0) > 0 ? Number(orderAgg?.created_n ?? 0) : Number(stats?.orders ?? cust?.order_count ?? 0),
      totalNet: Number(orderAgg?.created_n ?? 0) > 0 ? Number(orderAgg?.delivered_net ?? 0) : Number(stats?.success_net ?? cust?.purchased_amount ?? 0),
      lastOrderAt,
      lastOrderDaysAgo,
      assignedName,
      lastCallOutcome,
      lastCallAt,
    },
  };
}

/** Đọc nhật ký cuộc gọi CSKH (phần A, bảng call_logs) của 1 khách nếu bảng đã lên web; trước đó trả mảng rỗng. */
export async function loadCustomerCallLogsIfAvailable(db: D1Database, posId: string, phone: string) {
  const hasCalls = await db
    .prepare("SELECT 1 AS ok FROM sqlite_master WHERE type='table' AND name='call_logs' LIMIT 1")
    .first()
    .catch(() => null);
  if (!hasCalls) return { available: false, items: [] as { id: string; user_id: string; outcome: string; kenh?: string; content: string | null; created_at: string }[] };
  const rows = await db
    .prepare('SELECT id,user_id,outcome,kenh,content,created_at FROM call_logs WHERE deleted_at IS NULL AND pos_id=? AND phone=? ORDER BY created_at DESC LIMIT 30')
    .bind(posId, phone)
    .all<{ id: string; user_id: string; outcome: string; kenh?: string; content: string | null; created_at: string }>()
    .catch(() => ({ results: [] }));
  return { available: true, items: rows.results };
}

/**
 * N3 + N4 + N5 + N6 (17/12/2026): Đường riêng `/api/app/khach-chi-tiet` dành cho app iPhone và Thẻ Khách trong Chat.
 * - Tách hẳn khỏi `/api/reports/customers/detail` và `/api/reports/customer-detail` của web (0 tham số rẽ nhánh trên route web).
 * - N6: Kiểm `allowedPos(user)` ĐẦU TIÊN — nếu ngoài phạm vi POS thì dừng ngay (0 câu SQL kiểm quyền gọi hay tải hồ sơ).
 * - Kiểm 5 cấp bậc (`canAccessCustomer`), che toàn bộ SĐT trên mặt trang, trả cờ quyền Gọi S16, và chỉ ghi đúng 1 dòng nhật ký.
 */
export async function loadAppCustomerDetail(
  db: D1Database,
  user: OrderViewer & { displayName?: string },
  params: { ref?: string | null; posId?: string | null; phone?: string | null; sourceLabel?: 'app' | 'chat' },
): Promise<
  | { status: 400; body: { error: string } }
  | {
      status: 403;
      body: { error: string };
      auditAction: 'customer.denied';
      auditTarget: string;
      auditDetail: string;
    }
  | {
      status: 200;
      body: Record<string, unknown>;
      auditAction: 'customer.view';
      auditTarget: string;
      auditDetail: string;
    }
> {
  const sourceLabel = params.sourceLabel === 'chat' ? 'chat' : 'app';
  let posId = (params.posId ?? '').trim();
  let phone = seesFullPhone(user.role) ? (params.phone ?? '').trim() : '';
  const ref = (params.ref ?? '').trim();
  if (ref) {
    const opened = await openPhoneRef(ref);
    if (!opened) return { status: 400, body: { error: 'Mã khách không hợp lệ.' } };
    posId = opened.posId.split(',')[0] ?? '';
    phone = opened.phone;
  }
  if (!POS.some((x) => x.id === posId) || !phone) {
    return { status: 400, body: { error: 'Thiếu POS hoặc SĐT.' } };
  }

  // N6: Kiểm POS trước tiên; ngoài phạm vi POS thì dừng ngay, KHÔNG gọi resolveCustomerDialAccess hay canAccessCustomer.
  const validPos = allowedPos(user).filter((id) => id !== NO_POS);
  if (!validPos.includes(posId)) {
    const info = formatCustomerAuditInfo(posId, null, phone);
    return {
      status: 403,
      auditAction: 'customer.denied',
      auditTarget: info.target,
      auditDetail: `from=${sourceLabel} ${info.detailToken} ly_do=outside_pos`,
      body: { error: 'POS này không thuộc phạm vi của bạn.' },
    };
  }

  // Kiểm quyền 5 cấp bậc trước khi đọc hồ sơ chi tiết hoặc quyền gọi.
  if (!(await canAccessCustomer(db, user, posId, phone))) {
    const cust = await db
      .prepare('SELECT customer_id FROM pos_customers WHERE pos_id=? AND phone=? LIMIT 1')
      .bind(posId, phone)
      .first<{ customer_id: string | null }>()
      .catch(() => null);
    const info = formatCustomerAuditInfo(posId, cust?.customer_id, phone);
    return {
      status: 403,
      auditAction: 'customer.denied',
      auditTarget: info.target,
      auditDetail: `from=${sourceLabel} ${info.detailToken} ly_do=outside_tier_scope`,
      body: { error: 'Bạn không có quyền xem khách POS này.' },
    };
  }

  const [dialAccess, detail, callLogs, target, ghiChu] = await Promise.all([
    resolveCustomerDialAccess(db, user, { posId, phone }),
    customerDetail(posId, phone),
    loadCustomerCallLogsIfAvailable(db, posId, phone),
    customerAuditTarget(phone, [posId]),
    // Ghi chú khách trên Pancake: đọc bảng ghi chú đã đồng bộ, bỏ ghi chú đã xoá (JSON của đơn chỉ là bản chụp lúc đơn đổi lần cuối). Trang web không đổi.
    db.prepare(`SELECT n.message FROM customer_notes n INDEXED BY idx_customer_notes_customer WHERE n.pos_id=? AND n.customer_id IN (SELECT c.customer_id FROM pos_customers c WHERE c.pos_id=? AND c.phone=?)
      AND ${NOTE_LIVE('n.')} AND TRIM(COALESCE(n.message,''))<>'' ORDER BY n.created_at DESC,n.id LIMIT 100`).bind(posId, posId, phone).all<{ message: string }>(),
  ]);

  const redacted = await redactPhones({
    ...detail,
    profile: detail.profile && { ...detail.profile, notes: ghiChu.results.map((n) => n.message) },
    callLogsAvailable: callLogs.available,
    calls: callLogs.items,
  });

  return {
    status: 200,
    auditAction: 'customer.view',
    auditTarget: target,
    auditDetail: `from=${sourceLabel} ${dialAccess.auditDetailToken}`,
    body: {
      ...redacted,
      phone: dialAccess.maskedPhone,
      maskedPhone: dialAccess.maskedPhone,
      phoneRef: dialAccess.phone ? await phoneRef(posId, dialAccess.phone) : null,
      customerId: dialAccess.customerId,
      canDial: dialAccess.canDial && !!dialAccess.phone,
      holderCode: dialAccess.holderCode,
      holderName: dialAccess.holderName,
      goiCapQuyenEnabled: dialAccess.goiCapQuyenEnabled,
      canManageCallGrant: dialAccess.canManageCallGrant,
      grantedUntil: dialAccess.grantedUntil,
    },
  };
}
