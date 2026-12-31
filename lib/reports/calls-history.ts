// Tách khỏi app/api/reports/calls/history/route.ts (cải tổ B4/B5, 05/11/2026): chỉ dời chỗ, câu SQL giữ nguyên.
import { env } from 'cloudflare:workers';
import { NOTE_LIVE } from '@/lib/pancake/note-removed';
import { ORDER_STATUS } from '@/lib/pancake/pancake';
import { POS } from '@/lib/shared/report-model';
import { vnRangeUtc } from '@/lib/shared/report-time';
import { CLOSED, revenueDate } from '@/lib/reports/stats';
import { docDuToi } from '@/lib/reports/du-toi';
import { teamSubquery, type Team } from '@/lib/teams/team';
import { nguoiTrongPhamVi } from '@/lib/teams/trong-pham-vi';
import { DAI_GIO_SO_O, hetCaPhut, khoaKhach, luatNgay, ngayVn, type DongCuoc, type TongNgay } from '@/lib/reports/calls-rules';

// Lịch sử cuộc gọi (ghi chú) của một nhân viên trong kỳ, kèm đơn chốt cùng ngày của khách đó (để xuất Excel).
const VN_DAY = (col: string) => `date(datetime(${col},'+7 hours'))`;
const NET = 'COALESCE(o.net_total,COALESCE(o.current_total,0)-COALESCE(o.total_discount,0))';
type Note = { id: string; pos_id: string; customer_id: string | null; phone: string | null; author_name: string | null; message: string; order_id: string | null; created_at: string; source: string; customer_name: string | null; assigned_user_id: string | null; succeed_order_count: number | null; purchased_amount: number | null };
type Order = { id: string; source_order_id: string; pos_id: string; phone: string; status_code: number; created_at: string; first_confirmed_at: string | null; net: number; seller_id: string | null; items: string | null; day: string };

/** Người này có thể nằm trong bảng Cuộc gọi của người đang xem không: cùng bộ lọc với bảng (bộ phận và team phụ trách do scopeApi ghi vào URL). */
export async function trongPhamViBang(authorId: string, team: Team): Promise<boolean> {
  const q = teamSubquery(team, false);
  return !q || !!(await env.DB.prepare(`SELECT 1 AS co WHERE ? IN ${q}`).bind(authorId).first());
}

export async function callsHistory(authorId: string, start: string, end: string, posIds: string[], now = Date.now()) {
  // Chờ xong mới đọc ghi chú: mốc không bao giờ mới hơn số. Người không thuộc CSKH thì web không quét khách của họ, nên không có mốc.
  const duToi = await docDuToi(env.DB, { posIds, start, end, team: 'cskh', now });
  const { startUtc, endUtc } = vnRangeUtc(start, end);
  const ph = posIds.map(() => '?').join(',');
  const [notes, names, sold] = await env.DB.batch([
    env.DB.prepare(`SELECT n.id, n.pos_id, n.customer_id, n.phone, n.author_name, n.message, n.order_id, n.created_at, n.source,
        c.name AS customer_name, c.assigned_user_id, c.succeed_order_count, c.purchased_amount
      FROM customer_notes n LEFT JOIN pos_customers c ON c.id = n.pos_id||':'||n.customer_id
      WHERE n.pos_id IN (${ph}) AND n.author_id=? AND n.created_at>=? AND n.created_at<? AND ${NOTE_LIVE('n.')} ORDER BY n.created_at DESC LIMIT 5000`).bind(...posIds, authorId, startUtc, endUtc),
    env.DB.prepare("SELECT user_id, MAX(name) AS name FROM pos_users WHERE name<>'' GROUP BY user_id"),
    // Đơn chốt theo người bán (cùng cách tính với bảng nhân viên và Tổng quan).
    env.DB.prepare(`SELECT ${VN_DAY(revenueDate('o.'))} AS day, COUNT(*) AS orders, SUM(${NET}) AS net FROM raw_pos_orders o
      WHERE o.pos_id IN (${ph}) AND o.seller_id=? AND ${revenueDate('o.')}>=? AND ${revenueDate('o.')}<? AND o.${CLOSED} GROUP BY 1`).bind(...posIds, authorId, startUtc, endUtc),
  ]);
  const rows = notes.results as Note[];
  const soldMap = new Map((sold.results as { day: string; orders: number; net: number }[]).map((r) => [r.day, { orders: Number(r.orders), net: Number(r.net ?? 0) }]));
  const nameMap = new Map((names.results as { user_id: string; name: string }[]).map((r) => [r.user_id, r.name]));
  // Đơn chốt cùng ngày của các khách đã ghi chú (theo POS + SĐT), lấy theo lô.
  const phonesByPos = new Map<string, Set<string>>();
  for (const n of rows) if (n.phone) { if (!phonesByPos.has(n.pos_id)) phonesByPos.set(n.pos_id, new Set()); phonesByPos.get(n.pos_id)!.add(n.phone); }
  const orders: Order[] = [];
  for (const [posId, phones] of phonesByPos) {
    const list = [...phones];
    for (let i = 0; i < list.length; i += 80) {
      const chunk = list.slice(i, i + 80);
      const r = await env.DB.prepare(`SELECT o.id, o.source_order_id, o.pos_id, o.phone, o.status_code, o.created_at, o.first_closed_at AS first_confirmed_at, ${NET} AS net, o.seller_id, ${VN_DAY(revenueDate('o.'))} AS day,
          (SELECT GROUP_CONCAT(i.name||' ×'||i.quantity, ', ') FROM raw_pos_order_items i WHERE i.order_id=o.id) AS items
        FROM raw_pos_orders o WHERE o.pos_id=? AND o.phone IN (${chunk.map(() => '?').join(',')}) AND ${revenueDate('o.')}>=? AND ${revenueDate('o.')}<? AND o.${CLOSED}`)
        .bind(posId, ...chunk, startUtc, endUtc).all<Order>();
      orders.push(...r.results);
    }
  }
  const byKey = new Map<string, Order[]>();
  for (const o of orders) { const k = `${o.pos_id}:${o.phone}:${o.day}`; byKey.set(k, [...(byKey.get(k) ?? []), o]); }
  const seenOrder = new Set<string>();
  // Luật đếm cuộc (lib/reports/calls-rules.ts) chạy trên chính các dòng ghi chú vừa đọc, theo từng ngày VN; không thêm câu đọc.
  const byDay = new Map<string, Note[]>();
  for (const n of rows) { const d = ngayVn(n.created_at); const l = byDay.get(d); if (l) l.push(n); else byDay.set(d, [n]); }
  const rule = new Map<string, DongCuoc>();
  const ruleDay = new Map<string, TongNgay>();
  for (const [d, list] of byDay) {
    const r = luatNgay(list.map((n) => ({ id: n.id, at: n.created_at, khach: khoaKhach(n.pos_id, n.customer_id, n.phone), text: n.message })), { hetCa: hetCaPhut(d, now) });
    for (const x of r.dong) rule.set(x.id, x);
    ruleDay.set(d, r.tong);
  }
  const atOf = new Map(rows.map((n) => [n.id, n.created_at]));
  // Xem theo phạm vi (31/12/2026): tên người giữ khách, người bán chỉ ghi khi khách do team giữ hoặc người đó trong team.
  const duoc = await nguoiTrongPhamVi(env.DB, [...rows.map((n) => n.assigned_user_id), ...[...byKey.values()].flat().map((o) => o.seller_id)]);
  const items = rows.map((n) => {
    const cuaTeam = !duoc || !!n.assigned_user_id && duoc.has(n.assigned_user_id);
    const day = new Date(Date.parse(`${n.created_at}Z`) + 7 * 3600000).toISOString().slice(0, 10);
    const r = rule.get(n.id);
    const same = n.phone ? (byKey.get(`${n.pos_id}:${n.phone}:${day}`) ?? []) : [];
    // Mỗi đơn chỉ gắn vào ghi chú đầu tiên (theo thời gian) của khách trong ngày để không đếm trùng khi cộng.
    const own = same.filter((o) => !seenOrder.has(o.id));
    for (const o of own) seenOrder.add(o.id);
    return {
      id: n.id, posId: n.pos_id, posName: POS.find((x) => x.id === n.pos_id)?.name ?? n.pos_id, day, createdAt: n.created_at, author: n.author_name ?? nameMap.get(authorId) ?? '',
      customer: n.customer_name ?? '', phone: n.phone, customerId: n.customer_id, message: n.message, source: n.source,
      assignedTo: n.assigned_user_id && cuaTeam ? nameMap.get(n.assigned_user_id) ?? null : null, customerSuccessOrders: n.succeed_order_count, customerPurchased: n.purchased_amount,
      orders: own.map((o) => ({ id: o.id, orderId: o.source_order_id, statusName: ORDER_STATUS[Number(o.status_code)] ?? String(o.status_code), net: Number(o.net), confirmedAt: o.first_confirmed_at, items: o.items ?? '', seller: o.seller_id && (cuaTeam || duoc!.has(o.seller_id)) ? nameMap.get(o.seller_id) ?? null : null })),
      // Thêm 30/11/2026: nhãn cần soi, số lần không nghe máy, dòng này gộp vào cuộc nào (id + giờ ghi chú đầu cuộc), giờ VN để lọc theo ô giờ.
      nhan: r?.nhan ?? [], khongNgheMayLan: r?.khongNgheMayLan ?? null, gopVao: r?.gopVao ?? null, gopVaoLuc: r?.gopVao ? atOf.get(r.gopVao) ?? null : null, gio: r?.gio ?? null,
    };
  });
  // Tổng theo ngày: cuộc gọi/khách từ ghi chú; đơn chốt/doanh thu theo người bán trên đơn.
  const daysMap = new Map<string, { day: string; calls: number; customers: Set<string>; orders: number; net: number }>();
  for (const it of items) {
    const d = daysMap.get(it.day) ?? { day: it.day, calls: 0, customers: new Set<string>(), orders: 0, net: 0 };
    d.calls++; d.customers.add(`${it.posId}:${it.customerId ?? it.phone}`);
    daysMap.set(it.day, d);
  }
  for (const [day, o] of soldMap) {
    const d = daysMap.get(day) ?? { day, calls: 0, customers: new Set<string>(), orders: 0, net: 0 };
    d.orders = o.orders; d.net = o.net; daysMap.set(day, d);
  }
  return {
    authorId, author: nameMap.get(authorId) ?? rows[0]?.author_name ?? authorId, period: { start, end },
    duToi: duToi.nguoi.has(authorId) ? duToi.the : null,
    // calls = số ghi chú (giữ như cũ); cuoc… theo luật đếm cuộc 30/11/2026.
    days: [...daysMap.values()].sort((a, b) => b.day.localeCompare(a.day)).map((d) => {
      const t = ruleDay.get(d.day);
      return {
        day: d.day, calls: d.calls, customers: d.customers.size, orders: d.orders, net: d.net, aov: d.orders ? d.net / d.orders : null,
        cuoc: t?.cuoc ?? 0, khongNgheMay: t?.khongNgheMay ?? 0, goiDuoc: t?.goiDuoc ?? 0, theoGio: t?.theoGio ?? Array.from({ length: DAI_GIO_SO_O }, () => 0),
        gioCoGhi: t?.gioCoGhi ?? 0, quangTrongPhut: t?.quangTrongPhut ?? null, canSoi: t?.canSoi ?? 0,
      };
    }),
    items,
  };
}
