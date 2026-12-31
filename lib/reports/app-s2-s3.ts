import type { SessionUser } from '@/lib/auth/auth';
import { allowedPos, canView, isOwner, NO_POS, trangCuaDuong } from '@/lib/auth/access';
import { phoneRef } from '@/lib/auth/phone-privacy';
import { callsHistory, trongPhamViBang } from '@/lib/reports/calls-history';
import { sentToday } from '@/lib/reports/chuyen-hom-nay';
import { maskMiddlePhone, ownPosUserIds } from '@/lib/reports/order-access';
import { revenueDate, sentAtReady } from '@/lib/reports/stats';
import { vanDonByPos } from '@/lib/reports/van-don-by-pos';
import { carrierKey, carrierTable, type CarrierKey } from '@/lib/reports/van-don-carriers';
import { sentGroups, sentPartnersReady, warmSentPartners, warmSentThangTruoc, type SentGroup } from '@/lib/reports/van-don-sent';
import { vanDonReport } from '@/lib/reports/van-don-report';
import { POS } from '@/lib/shared/report-model';
import { giuSan } from '@/lib/shared/heavy-query';
import { todayVn, vnRangeUtc } from '@/lib/shared/report-time';
import { nguoiTrongPhamVi, staffScope } from '@/lib/teams/staff-scope';
import { teamFilter, type Team } from '@/lib/teams/team';
import { oldClosedSql, sumOld } from '@/lib/zalo/don-cu';

const posNameOf = (id: string) => POS.find((p) => p.id === id)?.name ?? id;
/** Tên cửa hàng mà app bản 25 trở về trước biết (Pos.swift id(forName:)). Bảng "Theo dự án" của các bản đó không có mã cửa hàng, chạm vào một dòng thì dò lại
 *  bằng tên: gặp tên lạ là mở đơn của MỌI cửa hàng. Bản sau đọc posId và tự ghi tên mới. */
const TEN_POS_APP_CU: Readonly<Record<string, string>> = { 'sieu-vo-gao': 'Siêu Vô Gạo', 'thuy-san': 'Thủy sản Megatech', 'bio-nano': 'BIO NANO', megaroot: 'MEGAROOT', oxytetra: 'Oxytetra - Megatech' };

/** Phần tháng này của màn Vận đơn: mọi số không đổi theo kỳ đang chọn, và các nhóm ngày × hãng để lọc ra kỳ nằm trong tháng. */
async function vanDonS3Month(db: D1Database, posIds: string[], today: string, monthStart: string) {
  const bySent = await sentAtReady(db);
  const [monthByPos, groups, todayBox, monthVd] = await Promise.all([
    vanDonByPos(db, posIds, monthStart, today, undefined, (id) => id),
    sentGroups(db, posIds, monthStart, today),
    sentToday(db, posIds),
    vanDonReport(db, posIds, monthStart, today, { unit: null }, bySent),
  ]);
  const saleLine = monthVd.sellerDepts.find((d) => d.dept === 'Sale') ?? monthVd.total;
  return {
    monthByPos: { ...monthByPos, rows: monthByPos.rows.map((r) => ({ ...r, posId: r.name, name: TEN_POS_APP_CU[r.name] ?? posNameOf(r.name) })) },
    groups, sentToday: todayBox,
    saleMonth: { packed: saleLine.packed, returned: saleLine.returned, cancelled: saleLine.cancelledAfter },
  };
}
// Khoá là đúng bộ POS của người xem (route kiểm quyền trước), xếp theo một thứ tự để cùng bộ POS thì dùng chung.
const thangSan = giuSan<Awaited<ReturnType<typeof vanDonS3Month>>>('màn Vận đơn');
const xepPos = (posIds: readonly string[]) => [...POS.map((p) => p.id as string).filter((id) => posIds.includes(id)), ...new Set(posIds.filter((id) => !POS.some((p) => p.id === id)))];
const thangCua = (posIds: readonly string[], today: string, monthStart: string) => {
  const ids = xepPos(posIds);
  return [`${ids.join(',')}|${monthStart}|${today}`, (db: D1Database) => () => vanDonS3Month(db, ids, today, monthStart)] as const;
};
/** Kéo tải lại trên app (moi=1): chờ số mới tối đa chừng này rồi mới trả số cũ. */
export const VAN_DON_CHO_MS = 8000;
const layThang = (db: D1Database, posIds: string[], today: string, monthStart: string, moi = false) => {
  const [key, tinh] = thangCua(posIds, today, monthStart);
  return thangSan.lay(db, key, tinh(db), moi ? VAN_DON_CHO_MS : 0);
};
export const xoaVanDonS3San = (db: D1Database) => thangSan.xoa(db);
const trongKy = (groups: readonly SentGroup[], start: string, end: string) => groups.filter((g) => !!g.day && g.day >= start && g.day <= end);

/** Cron: tính lại sẵn bản tất cả POS, người mở màn không phải chờ. */
export const VAN_DON_SAN_MS = 3 * 60_000;
let sanLuc = 0, dangSan = false;
export const resetVanDonS3San = () => { sanLuc = 0; };
export async function hamVanDonS3(db: D1Database, now = Date.now(), nghiMs?: number): Promise<boolean> {
  const posIds = POS.map((p) => p.id);
  if (!(await warmSentPartners(db, posIds, now, nghiMs)).doc) await warmSentThangTruoc(db, posIds, now, nghiMs);
  // Chưa đọc sẵn hết tên hãng thì chưa tính: câu tính sẽ phải tự mở JSON cả tháng. Trừ 5 giây vì cron không chạy đúng từng giây.
  if (dangSan || !sentPartnersReady() || now - sanLuc < VAN_DON_SAN_MS - 5000) return false;
  dangSan = true; sanLuc = now;
  try {
    const today = todayVn(now), [key, tinh] = thangCua(posIds, today, `${today.slice(0, 7)}-01`);
    await thangSan.tinhLai(db, key, tinh(db));
    return true;
  } finally { dangSan = false; }
}

/** luc: giờ tính phần tháng (ISO), để app ghi "cập nhật lúc". */
export async function buildVanDonS3Bundle(db: D1Database, posIds: string[], today: string, monthStart: string, start: string, end: string, moi = false, rieng = false) {
  // rieng: db đã thu về đơn của team, không dùng và không ghi bản giữ sẵn của cả công ty.
  const { value: month, luc } = rieng ? { value: await vanDonS3Month(db, posIds, today, monthStart), luc: Date.now() } : await layThang(db, posIds, today, monthStart, moi);
  // Kỳ nằm trong tháng này thì lấy từ chính các dòng của tháng, không đọc lại.
  const inMonth = start >= monthStart && end <= today;
  const period = inMonth ? trongKy(month.groups, start, end) : await sentGroups(db, posIds, start, end);
  return {
    today,
    monthStart,
    luc: new Date(luc).toISOString(),
    period: { start, end },
    sentToday: month.sentToday,
    monthByPos: month.monthByPos,
    monthCarriers: carrierTable(month.groups),
    periodCarriers: carrierTable(period),
    monthByDay: dailyMatrix(month.groups),
    periodByDay: dailyMatrix(period),
    saleMonth: month.saleMonth,
    otherPartners: otherPartnersOf(period),
  };
}

/** Bảng ngày × hãng. Tên ô và dạng { rows, total } là đúng kiểu app đọc (VanDonTabView.swift, ShipByDayMatrix): lệch một ô là app bỏ cả gói số này rồi gọi lại
 *  hơn 20 đường lẻ, bảng theo ngày chỉ còn 14 ngày (tới 25/12/2026 trả thẳng một danh sách, ô J&T tên `jt`). */
export type VanDonDayRow = { day: string; vtp: number; spx: number; jnt: number; ghn: number; ghtk: number; other: number; total: number; net: number };
export type VanDonByDay = { rows: VanDonDayRow[]; total: VanDonDayRow };
const O_HANG: Readonly<Record<CarrierKey, 'vtp' | 'spx' | 'jnt' | 'ghn' | 'ghtk' | 'other'>> = { VTP: 'vtp', SPX: 'spx', 'J&T': 'jnt', GHN: 'ghn', GHTK: 'ghtk', Khác: 'other' };

/** Ngày mới nhất trước; dòng Tổng cộng đủ mọi ngày. */
export function dailyMatrix(groups: readonly SentGroup[]): VanDonByDay {
  const dong = (day: string): VanDonDayRow => ({ day, vtp: 0, spx: 0, jnt: 0, ghn: 0, ghtk: 0, other: 0, total: 0, net: 0 });
  const map = new Map<string, VanDonDayRow>(), total = dong('Tổng');
  for (const r of groups) {
    const n = Number(r.orders);
    if (!n || !r.day) continue;
    const row = map.get(r.day) ?? dong(r.day), o = O_HANG[carrierKey(r.partner)];
    for (const x of [row, total]) { x[o] += n; x.total += n; x.net += Number(r.net ?? 0); }
    map.set(r.day, row);
  }
  return { rows: [...map.values()].sort((a, b) => b.day.localeCompare(a.day)), total };
}

/** Hãng ngoài danh sách quen: đúng tên ghi trên Pancake, nhiều đơn trước (bằng nhau thì theo tên). */
export function otherPartnersOf(groups: readonly SentGroup[]) {
  const by = new Map<string, number>();
  for (const g of groups) if (carrierKey(g.partner) === 'Khác') by.set(g.partner, (by.get(g.partner) ?? 0) + Number(g.orders));
  return [...by.entries()].sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1))
    .map(([partner, orders]) => ({ name: partner || 'Chưa ghi tên hãng trên Pancake', orders }));
}

export async function loadCarrierDetailS3b(db: D1Database, posIds: string[], start: string, end: string, target: CarrierKey, thang?: { today: string; monthStart: string; moi?: boolean }) {
  // Kỳ trong tháng này: lọc từ cùng phần tháng với màn chính, để bấm vào hãng ra đúng số vừa thấy.
  const san = thang && start >= thang.monthStart && end <= thang.today ? await layThang(db, posIds, thang.today, thang.monthStart, thang.moi) : null;
  const groups = san ? trongKy(san.value.groups, start, end) : await sentGroups(db, posIds, start, end);

  type Agg = { orders: number; shipping: number; delivered: number; returned: number; cancelled: number; net: number };
  const zero = (): Agg => ({ orders: 0, shipping: 0, delivered: 0, returned: 0, cancelled: 0, net: 0 });
  const total = zero();
  const byDayMap = new Map<string, Agg>();
  const byPosMap = new Map<string, Agg>();
  const rawNames = new Map<string, number>();

  for (const r of groups) {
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
    const dAgg = byDayMap.get(r.day ?? '') ?? zero();
    add(dAgg);
    byDayMap.set(r.day ?? '', dAgg);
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
    luc: new Date(san?.luc ?? Date.now()).toISOString(),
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
  if (!isOwner(user) && user.role !== 'director') {
    scopedPosUserIds = new Set(await nguoiTrongPhamVi(db, user));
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
 * Giám đốc, Leader: thêm đúng phạm vi bảng Cuộc gọi trên web (`team` lấy từ URL đã qua scopeApi, team phụ trách theo phiên); của chính mình thì luôn xem được.
 */
export async function loadScopedStaffCallsS7(
  db: D1Database,
  user: SessionUser,
  authorId: string,
  start: string,
  end: string,
  requestedPosIds: string[],
  team: Team = 'all',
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
      if (![user.userId, ...(await nguoiTrongPhamVi(db, user))].includes(authorId)) return { status: 403, error: 'Nhân viên này ngoài phạm vi tài khoản của bạn.' };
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
  // Cấp quản lý: đúng quyền của khung Lịch sử trên web (được cấp trang, rồi tới phạm vi của bảng). Cuộc gọi của chính mình thì luôn mở được.
  if ((user.role === 'director' || user.role === 'lead') && ![user.userId, ...(await ownPosUserIds(db, user))].includes(authorId)) {
    if (!trangCuaDuong('/api/reports/calls').some((v) => canView(user, v))) return { status: 403, error: 'Tài khoản của bạn không được cấp quyền xem phần này.' };
    if (!(await trongPhamViBang(authorId, team))) return { status: 403, error: 'Nhân viên này ngoài phạm vi tài khoản của bạn.' };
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

  // D1 + B4 (18/12/2026): Đếm tổng cuộc gọi theo đúng luật gộp cuộc `cuoc` của `calls-report.ts` (khi cuoc === 0 vẫn giữ 0, không lùi về số ghi chú) để khớp 100% với tab CSKH.
  const totalCalls = raw.days.reduce((s, d) => s + (d.cuoc ?? d.calls), 0);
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
      duToi: raw.duToi,
      days: raw.days,
      items: maskedItems,
    },
  };
}
