// Ô "Hôm nay đã chuyển đi N đơn tới HH:MM · hôm qua cùng giờ M" ở Vận đơn và Tổng quan (anh Vũ duyệt plan 14 việc 09/12/2026, việc 11).
// Đếm theo giờ gửi lần đầu first_sent_at của HÔM NAY (giờ VN), không theo kỳ đang chọn; tách theo đơn vị vận chuyển; POS đang chọn.
// Câu nhẹ: chỉ đơn gửi hôm nay / hôm qua tới cùng giờ, đi chỉ mục sẵn có (pos_id, first_sent_at) (drizzle/0044), không thêm chỉ mục.
import { NET } from '@/lib/reports/stats';
import { jsonDuoc, rawJsonJoin } from '@/lib/pancake/raw-json';
import { addDays, todayVn, vnDayStartUtc } from '@/lib/shared/report-time';
import { carrierKey, type CarrierKey } from '@/lib/reports/van-don-carriers';

const ORDER: CarrierKey[] = ['VTP', 'SPX', 'J&T', 'GHN', 'GHTK', 'Khác'];
export type SentCount = { carrier: CarrierKey; today: number; yesterday: number };
export type SentToday = { day: string; until: string; today: number; yesterday: number; carriers: SentCount[] };
export type SentOrder = { id: string; orderId: string; carrier: CarrierKey; status: number; net: number; sentAt: string };

/** Mốc giờ: hôm nay [0h, now), hôm qua [0h hôm qua, now − 24h). Chuỗi UTC không hậu tố như cột first_sent_at. */
export function sentWindows(now: number) {
  const day = todayVn(now), iso = (t: number) => new Date(t).toISOString().slice(0, 19);
  return {
    day, until: new Date(now + 7 * 3600000).toISOString().slice(11, 16),
    today: [vnDayStartUtc(day), iso(now)] as const,
    yesterday: [vnDayStartUtc(addDays(day, -1)), iso(now - 86400000)] as const,
  };
}
const partnerOf = (expr: string) => `COALESCE(json_extract(${expr},'$.partner.partner_name'), json_extract(${expr},'$.partner_name'), json_extract(${expr},'$.partner.name'), '')`;

export async function sentToday(db: D1Database, posIds: string[], now = Date.now()): Promise<SentToday> {
  const w = sentWindows(now), ph = posIds.map(() => '?').join(','), rj = rawJsonJoin('o');
  const rows = posIds.length ? (await db.prepare(`SELECT ${partnerOf(jsonDuoc(rj.expr))} AS partner, CASE WHEN o.first_sent_at>=? THEN 1 ELSE 0 END AS is_today, COUNT(*) AS n
    FROM raw_pos_orders o ${rj.join}
    WHERE o.pos_id IN (${ph}) AND o.first_sent_at IS NOT NULL AND o.status_code<>7
      AND ((o.first_sent_at>=? AND o.first_sent_at<?) OR (o.first_sent_at>=? AND o.first_sent_at<?))
    GROUP BY 1, 2`).bind(w.today[0], ...posIds, ...w.today, ...w.yesterday).all<{ partner: string; is_today: number; n: number }>()).results : [];
  const by = new Map<CarrierKey, SentCount>();
  for (const r of rows) {
    const k = carrierKey(r.partner), c = by.get(k) ?? { carrier: k, today: 0, yesterday: 0 };
    if (Number(r.is_today)) c.today += Number(r.n); else c.yesterday += Number(r.n);
    by.set(k, c);
  }
  const carriers = ORDER.map((k) => by.get(k)).filter((c): c is SentCount => !!c && (c.today > 0 || c.yesterday > 0));
  return { day: w.day, until: w.until, today: carriers.reduce((a, c) => a + c.today, 0), yesterday: carriers.reduce((a, c) => a + c.yesterday, 0), carriers };
}

/** Danh sách đơn đã chuyển đi hôm nay (bấm ô): mới gửi trước, tối đa 300 đơn; lọc một ĐVVC nếu có. */
export async function sentTodayOrders(db: D1Database, posIds: string[], carrier: CarrierKey | null, now = Date.now()): Promise<{ orders: SentOrder[]; more: boolean }> {
  if (!posIds.length) return { orders: [], more: false };
  const w = sentWindows(now), ph = posIds.map(() => '?').join(','), rj = rawJsonJoin('o');
  const net = NET.replaceAll(/\b(net_total|current_total|total_discount)\b/g, 'o.$1');
  const rows = (await db.prepare(`SELECT o.id, COALESCE(o.source_order_id, o.id) AS order_id, o.status_code AS status, ${net} AS net, o.first_sent_at AS sent_at, ${partnerOf(jsonDuoc(rj.expr))} AS partner
    FROM raw_pos_orders o ${rj.join}
    WHERE o.pos_id IN (${ph}) AND o.first_sent_at IS NOT NULL AND o.first_sent_at>=? AND o.first_sent_at<? AND o.status_code<>7
    ORDER BY o.first_sent_at DESC LIMIT 2000`).bind(...posIds, ...w.today).all<{ id: string; order_id: string; status: number; net: number; sent_at: string; partner: string }>()).results;
  const all = rows.map((r) => ({ id: r.id, orderId: String(r.order_id), carrier: carrierKey(r.partner), status: Number(r.status), net: Number(r.net ?? 0), sentAt: r.sent_at }))
    .filter((r) => !carrier || r.carrier === carrier);
  return { orders: all.slice(0, 300), more: all.length > 300 };
}
