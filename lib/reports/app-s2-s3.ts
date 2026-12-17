import type { SessionUser } from '@/lib/auth/auth';
import { allowedPos, isOwner, NO_POS } from '@/lib/auth/access';
import { phoneRef } from '@/lib/auth/phone-privacy';
import { rawJsonJoin } from '@/lib/pancake/raw-json';
import { callsHistory } from '@/lib/reports/calls-history';
import { sentToday } from '@/lib/reports/chuyen-hom-nay';
import { maskMiddlePhone, ownPosUserIds } from '@/lib/reports/order-access';
import { NET, revenueDate, sentAtReady } from '@/lib/reports/stats';
import { vanDonByPos } from '@/lib/reports/van-don-by-pos';
import { carrierKey, vanDonCarriers, type CarrierKey } from '@/lib/reports/van-don-carriers';
import { vanDonReport } from '@/lib/reports/van-don-report';
import { POS } from '@/lib/shared/report-model';
import { vnRangeUtc } from '@/lib/shared/report-time';
import { staffScope } from '@/lib/teams/staff-scope';
import { teamFilter } from '@/lib/teams/team';
import { oldClosedSql, sumOld } from '@/lib/zalo/don-cu';

const posNameOf = (id: string) => POS.find((p) => p.id === id)?.name ?? id;

export async function buildVanDonS3Bundle(db: D1Database, posIds: string[], today: string, monthStart: string, start: string, end: string) {
  const bySent = await sentAtReady(db);
  const [monthByPos, monthCarriers, periodCarriers, todayBox, monthVd, otherPartners, monthByDay, periodByDay] = await Promise.all([
    vanDonByPos(db, posIds, monthStart, today, undefined, posNameOf),
    vanDonCarriers(posIds, monthStart, today, undefined, db),
    start === monthStart && end === today
      ? Promise.resolve(null)
      : vanDonCarriers(posIds, start, end, undefined, db),
    sentToday(db, posIds),
    vanDonReport(db, posIds, monthStart, today, { unit: null }, bySent),
    loadRawOtherPartners(db, posIds, start, end),
    loadVanDonDailyMatrix(db, posIds, monthStart, today),
    start === monthStart && end === today
      ? Promise.resolve(null)
      : loadVanDonDailyMatrix(db, posIds, start, end),
  ]);

  const saleLine = monthVd.sellerDepts.find((d) => d.dept === 'Sale') ?? monthVd.total;
  return {
    today,
    monthStart,
    period: { start, end },
    sentToday: todayBox,
    monthByPos,
    monthCarriers,
    periodCarriers: periodCarriers ?? monthCarriers,
    monthByDay,
    periodByDay: periodByDay ?? monthByDay,
    saleMonth: {
      packed: saleLine.packed,
      returned: saleLine.returned,
      cancelled: saleLine.cancelledAfter,
    },
    otherPartners,
  };
}

export type VanDonDayCarrierRow = {
  day: string;
  total: number;
  net: number;
  vtp: number;
  spx: number;
  jt: number;
  ghn: number;
  ghtk: number;
  other: number;
};

export async function loadVanDonDailyMatrix(db: D1Database, posIds: string[], start: string, end: string): Promise<VanDonDayCarrierRow[]> {
  if (!posIds.length) return [];
  const range = vnRangeUtc(start, end);
  const ph = posIds.map(() => '?').join(',');
  const rj = rawJsonJoin('o');
  const net = NET.replaceAll(/\b(net_total|current_total|total_discount)\b/g, 'o.$1');
  const partner = `TRIM(COALESCE(json_extract(${rj.expr},'$.partner.partner_name'), json_extract(${rj.expr},'$.partner_name'), json_extract(${rj.expr},'$.partner.name'), ''))`;

  const rows = await db
    .prepare(
      `SELECT substr(datetime(o.first_sent_at, '+7 hours'), 1, 10) AS day,
              ${partner} AS partner,
              COUNT(*) AS orders,
              COALESCE(SUM(${net}),0) AS net
       FROM raw_pos_orders o ${rj.join}
       WHERE o.pos_id IN (${ph}) AND o.first_sent_at IS NOT NULL AND o.first_sent_at>=? AND o.first_sent_at<? AND o.status_code<>7
       GROUP BY 1, 2`,
    )
    .bind(...posIds, range.startUtc, range.endUtc)
    .all<{ day: string; partner: string; orders: number; net: number }>();

  const map = new Map<string, VanDonDayCarrierRow>();
  for (const r of rows.results) {
    const n = Number(r.orders);
    if (!n || !r.day) continue;
    const row = map.get(r.day) ?? { day: r.day, total: 0, net: 0, vtp: 0, spx: 0, jt: 0, ghn: 0, ghtk: 0, other: 0 };
    row.total += n;
    row.net += Number(r.net ?? 0);
    const ck = carrierKey(r.partner);
    if (ck === 'VTP') row.vtp += n;
    else if (ck === 'SPX') row.spx += n;
    else if (ck === 'J&T') row.jt += n;
    else if (ck === 'GHN') row.ghn += n;
    else if (ck === 'GHTK') row.ghtk += n;
    else row.other += n;
    map.set(r.day, row);
  }
  return [...map.values()].sort((a, b) => b.day.localeCompare(a.day));
}

export async function loadRawOtherPartners(db: D1Database, posIds: string[], start: string, end: string) {
  const range = vnRangeUtc(start, end);
  const ph = posIds.map(() => '?').join(',');
  const rj = rawJsonJoin('o');
  const partner = `TRIM(COALESCE(json_extract(${rj.expr},'$.partner.partner_name'), json_extract(${rj.expr},'$.partner_name'), json_extract(${rj.expr},'$.partner.name'), ''))`;
  const rows = await db
    .prepare(
      `SELECT ${partner} AS partner, COUNT(*) AS orders
       FROM raw_pos_orders o ${rj.join}
       WHERE o.pos_id IN (${ph}) AND o.first_sent_at IS NOT NULL AND o.first_sent_at>=? AND o.first_sent_at<? AND o.status_code<>7
       GROUP BY 1`,
    )
    .bind(...posIds, range.startUtc, range.endUtc)
    .all<{ partner: string; orders: number }>();

  return rows.results
    .filter((r) => carrierKey(r.partner) === 'Khác' && Number(r.orders) > 0)
    .map((r) => ({ name: r.partner || 'Chưa ghi tên hãng trên Pancake', orders: Number(r.orders) }))
    .sort((a, b) => b.orders - a.orders);
}

export async function loadCarrierDetailS3b(db: D1Database, posIds: string[], start: string, end: string, target: CarrierKey) {
  const range = vnRangeUtc(start, end);
  const ph = posIds.map(() => '?').join(',');
  const rj = rawJsonJoin('o');
  const net = NET.replaceAll(/\b(net_total|current_total|total_discount)\b/g, 'o.$1');
  const partner = `TRIM(COALESCE(json_extract(${rj.expr},'$.partner.partner_name'), json_extract(${rj.expr},'$.partner_name'), json_extract(${rj.expr},'$.partner.name'), ''))`;

  const rows = await db
    .prepare(
      `SELECT o.pos_id, substr(datetime(o.first_sent_at, '+7 hours'), 1, 10) AS day, ${partner} AS partner,
              COUNT(*) AS orders,
              SUM(CASE WHEN o.status_code=2 THEN 1 ELSE 0 END) AS shipping,
              SUM(CASE WHEN o.status_code IN (3,16) THEN 1 ELSE 0 END) AS delivered,
              SUM(CASE WHEN o.status_code IN (4,15,5) THEN 1 ELSE 0 END) AS returned,
              SUM(CASE WHEN o.status_code=6 THEN 1 ELSE 0 END) AS cancelled,
              COALESCE(SUM(${net}),0) AS net
       FROM raw_pos_orders o ${rj.join}
       WHERE o.pos_id IN (${ph}) AND o.first_sent_at IS NOT NULL AND o.first_sent_at>=? AND o.first_sent_at<? AND o.status_code<>7
       GROUP BY 1, 2, 3`,
    )
    .bind(...posIds, range.startUtc, range.endUtc)
    .all<{
      pos_id: string;
      day: string;
      partner: string;
      orders: number;
      shipping: number;
      delivered: number;
      returned: number;
      cancelled: number;
      net: number;
    }>();

  type Agg = { orders: number; shipping: number; delivered: number; returned: number; cancelled: number; net: number };
  const zero = (): Agg => ({ orders: 0, shipping: 0, delivered: 0, returned: 0, cancelled: 0, net: 0 });
  const total = zero();
  const byDayMap = new Map<string, Agg>();
  const byPosMap = new Map<string, Agg>();
  const rawNames = new Map<string, number>();

  for (const r of rows.results) {
    if (carrierKey(r.partner) !== target) continue;
    const n = Number(r.orders);
    if (!n) continue;
    const add = (a: Agg) => {
      a.orders += n;
      a.shipping += Number(r.shipping);
      a.delivered += Number(r.delivered);
      a.returned += Number(r.returned);
      a.cancelled += Number(r.cancelled);
      a.net += Number(r.net);
    };
    add(total);
    const dAgg = byDayMap.get(r.day) ?? zero();
    add(dAgg);
    byDayMap.set(r.day, dAgg);
    const pAgg = byPosMap.get(r.pos_id) ?? zero();
    add(pAgg);
    byPosMap.set(r.pos_id, pAgg);
    if (target === 'Khác') {
      const label = r.partner || 'Chưa ghi tên hãng trên Pancake';
      rawNames.set(label, (rawNames.get(label) ?? 0) + n);
    }
  }

  return {
    carrier: target,
    period: { start, end },
    summary: { carrier: target, ...total },
    byDay: [...byDayMap.entries()]
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([day, a]) => ({ day, ...a })),
    byPos: [...byPosMap.entries()]
      .map(([posId, a]) => ({ posId, posName: posNameOf(posId), ...a }))
      .sort((a, b) => b.orders - a.orders),
    otherPartners: [...rawNames.entries()]
      .map(([name, orders]) => ({ name, orders }))
      .sort((a, b) => b.orders - a.orders),
  };
}

export async function buildCskhS2Addon(db: D1Database, user: SessionUser, posIds: string[], day: string) {
  const { startUtc, endUtc } = vnRangeUtc(day, day);
  const createdCol = revenueDate();
  const sql = oldClosedSql(posIds.length, createdCol, teamFilter('o.seller_id', 'cskh', true, null));
  const oldRows = await db
    .prepare(sql)
    .bind(...posIds, startUtc, endUtc, startUtc)
    .all<{ id: string | null; orders: number; net: number }>()
    .catch(() => ({ results: [] as { id: string | null; orders: number; net: number }[] }));

  let scopedPosUserIds: Set<string> | null = null;
  if (!isOwner(user) && user.role !== 'director' && user.role !== 'lead') {
    const ids = user.role === 'mentor'
      ? [...(await staffScope(db, user)), ...(await ownPosUserIds(db, user))]
      : await ownPosUserIds(db, user);
    scopedPosUserIds = new Set(ids);
  }
  const filteredOldRows = scopedPosUserIds
    ? oldRows.results.filter((r) => !!r.id && scopedPosUserIds.has(r.id))
    : oldRows.results;
  const oldClosed = sumOld(filteredOldRows).total;

  const hasCallLogs = await db
    .prepare("SELECT 1 AS ok FROM sqlite_master WHERE type='table' AND name='call_logs' LIMIT 1")
    .first()
    .catch(() => null);

  if (!hasCallLogs) {
    return {
      day,
      oldClosed,
      callLogsAvailable: false,
      summary: null,
      callbacks: [],
    };
  }

  const scopedUserIds = scopedPosUserIds ? [...new Set([user.userId, ...scopedPosUserIds])] : null;

  const phPos = posIds.map(() => '?').join(',');
  const userClause = scopedUserIds && scopedUserIds.length
    ? ` AND user_id IN (${scopedUserIds.map(() => '?').join(',')})`
    : '';
  const userBinds = scopedUserIds && scopedUserIds.length ? scopedUserIds : [];

  const logs = await db
    .prepare(
      `SELECT id,pos_id,phone,user_id,outcome,kenh,content,callback_at,created_at
       FROM call_logs
       WHERE deleted_at IS NULL AND pos_id IN (${phPos}) AND created_at>=? AND created_at<?${userClause}
       ORDER BY created_at DESC LIMIT 500`,
    )
    .bind(...posIds, startUtc, endUtc, ...userBinds)
    .all<{
      id: string;
      pos_id: string;
      phone: string;
      user_id: string;
      outcome: string;
      kenh: string | null;
      content: string | null;
      callback_at: string | null;
      created_at: string;
    }>()
    .catch(() => ({ results: [] }));

  const cbRows = await db
    .prepare(
      `SELECT c.id,c.pos_id,c.phone,p.name AS customer_name,c.outcome,c.kenh,c.content,c.callback_at
       FROM call_logs c
       LEFT JOIN pos_customers p ON p.pos_id=c.pos_id AND p.phone=c.phone
       WHERE c.deleted_at IS NULL AND c.pos_id IN (${phPos}) AND c.callback_at>=? AND c.callback_at<?${userClause.replaceAll('user_id', 'c.user_id')}
       ORDER BY c.callback_at ASC LIMIT 40`,
    )
    .bind(...posIds, startUtc, endUtc, ...userBinds)
    .all<{
      id: string;
      pos_id: string;
      phone: string;
      customer_name: string | null;
      outcome: string;
      kenh: string | null;
      content: string | null;
      callback_at: string;
    }>()
    .catch(() => ({ results: [] }));

  let answered = 0;
  let unanswered = 0;
  let sim = 0;
  let zalo = 0;
  const hourly: Record<string, number> = {};

  for (const r of logs.results) {
    const out = (r.outcome ?? '').toLowerCase();
    if (out.includes('khong_nghe') || out.includes('bận') || out.includes('ban') || out.includes('sai_so')) {
      unanswered += 1;
    } else {
      answered += 1;
    }
    if ((r.kenh ?? 'sim').toLowerCase() === 'zalo') zalo += 1;
    else sim += 1;

    const ts = Date.parse(/(?:Z|[+-]\d{2}:\d{2})$/i.test(r.created_at) ? r.created_at : `${r.created_at}Z`);
    if (Number.isFinite(ts)) {
      const vnHour = new Date(ts + 7 * 3600_000).getUTCHours();
      hourly[String(vnHour)] = (hourly[String(vnHour)] ?? 0) + 1;
    }
  }

  const callbacks = await Promise.all(
    cbRows.results.map(async (r) => ({
      id: r.id,
      posId: r.pos_id,
      posName: posNameOf(r.pos_id),
      customerRef: r.phone ? await phoneRef(r.pos_id, r.phone).catch(() => '') : '',
      customerName: r.customer_name || 'Khách hàng',
      maskedPhone: maskMiddlePhone(r.phone),
      callbackAt: r.callback_at,
      note: r.content,
    })),
  );

  return {
    day,
    oldClosed,
    callLogsAvailable: true,
    summary: {
      total: logs.results.length,
      answered,
      unanswered,
      sim,
      zalo,
      hourly,
    },
    callbacks,
  };
}

/**
 * S7: Lịch sử cuộc gọi của một nhân viên CSKH, kiểm quyền 5 cấp trên máy chủ + che giữa SĐT khách.
 * - Chủ hệ thống: xem mọi POS, mọi nhân viên.
 * - Giám đốc: xem nhân viên trong các POS được cấp.
 * - Leader CSKH / Trưởng phòng (role === 'lead'): xem nhân viên thuộc khối CSKH/kinh doanh trong các POS được cấp.
 * - Mentor: xem bản thân + các thành viên trong team mentor.
 * - Nhân viên: chỉ xem chính các mã nhân viên POS của bản thân; xem người khác → 403.
 */
export async function loadScopedStaffCallsS7(
  db: D1Database,
  user: SessionUser,
  authorId: string,
  start: string,
  end: string,
  requestedPosIds: string[],
): Promise<{ status: 200; body: unknown } | { status: 403; error: string }> {
  const validAll: string[] = POS.map((p) => p.id);
  const userPos = allowedPos(user);
  if (userPos?.includes(NO_POS)) return { status: 403, error: 'Tài khoản chưa được phân quyền POS.' };
  const permittedPos = userPos ? validAll.filter((id) => userPos.includes(id)) : validAll;
  const scopedPos = requestedPosIds.length ? requestedPosIds.filter((id) => permittedPos.includes(id)) : permittedPos;
  if (!scopedPos.length) return { status: 403, error: 'Bạn không có quyền xem POS này.' };

  if (!isOwner(user) && user.role !== 'director') {
    if (user.role === 'lead') {
      if (user.team && user.team !== 'all' && user.team !== 'cskh') {
        return { status: 403, error: 'Chỉ cấp quản lý CSKH mới xem được lịch sử cuộc gọi bộ phận CSKH.' };
      }
    } else if (user.role === 'mentor') {
      const allowedStaff = new Set([user.userId, ...(await staffScope(db, user)), ...(await ownPosUserIds(db, user))]);
      if (!allowedStaff.has(authorId)) {
        return { status: 403, error: 'Mentor chỉ được xem cuộc gọi của thành viên trong team.' };
      }
    } else {
      const ownIds = new Set([user.userId, ...(await ownPosUserIds(db, user))]);
      if (!ownIds.has(authorId)) {
        return { status: 403, error: 'Nhân viên chỉ được xem lịch sử cuộc gọi của chính mình.' };
      }
    }
  }

  const raw = await callsHistory(authorId, start, end, scopedPos);
  const uniqueCustomerSet = new Set<string>();
  const maskedItems = await Promise.all(
    raw.items.map(async (it) => {
      const custKey = `${it.posId}:${it.customerId ?? it.phone ?? it.id}`;
      uniqueCustomerSet.add(custKey);
      const ref = it.phone ? await phoneRef(it.posId, it.phone).catch(() => null) : null;
      const isAppNote = /\[Web\s*·/i.test(it.message);
      const channel = /\bzalo\b/i.test(it.message) ? 'Zalo' : isAppNote ? 'Sim' : 'Pancake';
      return {
        id: it.id,
        source: it.source,
        posId: it.posId,
        posName: it.posName,
        day: it.day,
        createdAt: it.createdAt,
        authorId: raw.authorId,
        author: it.author,
        authorName: it.author,
        customerName: it.customer || 'Khách hàng',
        maskedPhone: maskMiddlePhone(it.phone),
        customerId: it.customerId,
        customerRef: ref,
        phoneRef: ref,
        message: it.message,
        channel,
        gopVao: it.gopVao ?? null,
        ordersCount: it.orders.length,
        ordersNet: it.orders.reduce((s, o) => s + o.net, 0),
      };
    }),
  );

  // D1 (17/12/2026): Đếm tổng cuộc gọi theo đúng luật gộp cuộc `cuoc` của `calls-report.ts` để khớp 100% với bảng CSKH cùng người, cùng kỳ.
  const mergedCallsTotal = raw.days.reduce((s, d) => s + (d.cuoc ?? d.calls), 0);
  const totalCalls = mergedCallsTotal > 0 || maskedItems.length === 0 ? mergedCallsTotal : maskedItems.length;
  const uniqueCustomers = uniqueCustomerSet.size;

  return {
    status: 200,
    body: {
      authorId: raw.authorId,
      authorName: raw.author,
      period: raw.period,
      summary: {
        totalCalls,
        uniqueCustomers,
      },
      totalCalls,
      uniqueCustomers,
      totalNotes: maskedItems.length,
      days: raw.days,
      items: maskedItems,
    },
  };
}
