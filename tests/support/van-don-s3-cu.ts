// Cách tính cũ của màn Vận đơn trong app (trước 22/12/2026), giữ nguyên để test so số với cách mới (tests/van-don-s3-mot-lan.test.ts).
import { rawJsonJoin } from '../../lib/pancake/raw-json';
import { NET } from '../../lib/reports/stats';
import { carrierKey, type CarrierKey } from '../../lib/reports/van-don-carriers';
import { POS } from '../../lib/shared/report-model';
import { vnRangeUtc } from '../../lib/shared/report-time';

const posNameOf = (id: string) => POS.find((p) => p.id === id)?.name ?? id;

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
