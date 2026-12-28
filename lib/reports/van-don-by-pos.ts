// Ảnh Vận đơn gửi sếp 17h (anh Vũ 06/12/2026, ý sếp 05/12): trong tháng bao nhiêu đơn xuất đi, của Sale và CSKH, từng dự án (POS).
// Cùng phạm vi với vanDonCarriers: đơn giao cho hãng lần đầu trong kỳ (first_sent_at), bỏ đơn đã xoá, nên Tổng khớp bảng theo hãng.
// Sale / CSKH theo người lên đơn (seller_id), cùng cách chia bộ phận của trang Vận đơn. "Khác" phải ghi rõ gồm ai (anh Vũ 06/12 8h57).
import { vnRangeUtc } from '@/lib/shared/report-time';
import { NET } from '@/lib/reports/stats';
import { vdPeopleMap, type VdDeptRow, type VdHrRow, type VdUserRow } from '@/lib/reports/van-don-report';
import type { VdPerson } from '@/lib/reports/van-don';

import type { ShipByPos, ShipPosRow } from '@/lib/zalo/boss-report';
export type ShipSellerRow = { pos_id: string; seller_id: string | null; n: number; net: number };

const isSan = (name: string) => /(^|\s)sàn(\s|$)/i.test(name.normalize('NFC'));
/** Nhóm của đơn "Khác": ghi rõ để sếp biết là ai. */
export function otherGroupOf(sellerId: string | null, person: VdPerson | undefined): string {
  if (!sellerId) return 'Đơn không có người lên đơn';
  if (!person) return 'Người chưa gắn bộ phận';
  if (person.dept === 'Vận đơn') return 'Vận đơn tự lên đơn';
  return isSan(person.name) ? 'Sàn' : 'Người chưa gắn bộ phận';
}

/** Gộp các dòng (POS, người lên đơn) thành bảng theo dự án và danh sách "Khác gồm". Thuần logic, có test. */
export function groupShipByPos(rows: readonly ShipSellerRow[], people: Map<string, VdPerson>, posName: (id: string) => string, posOrder: readonly string[] = []): ShipByPos {
  const zero = (name: string): ShipPosRow => ({ name, sale: 0, cskh: 0, other: 0, total: 0, net: 0 });
  const by = new Map<string, ShipPosRow>(), total = zero('Tổng cộng');
  const groups = new Map<string, Map<string, number>>();
  for (const r of rows) {
    const n = Number(r.n), net = Number(r.net);
    if (!n) continue;
    const row = by.get(r.pos_id) ?? zero(posName(r.pos_id));
    const person = r.seller_id ? people.get(r.seller_id) : undefined;
    const col = person?.dept === 'Sale' ? 'sale' : person?.dept === 'CSKH' ? 'cskh' : 'other';
    row[col] += n; row.total += n; row.net += net;
    total[col] += n; total.total += n; total.net += net;
    by.set(r.pos_id, row);
    if (col === 'other') {
      const g = groups.get(otherGroupOf(r.seller_id, person)) ?? new Map<string, number>();
      const who = r.seller_id ? person?.name ?? 'Tài khoản chưa có tên' : '';
      g.set(who, (g.get(who) ?? 0) + n);
      groups.set(otherGroupOf(r.seller_id, person), g);
    }
  }
  const ids = [...by.keys()].sort((a, b) => {
    const ia = posOrder.indexOf(a), ib = posOrder.indexOf(b);
    return by.get(b)!.total - by.get(a)!.total || (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
  const other = [...groups.entries()].map(([label, m]) => ({
    label, orders: [...m.values()].reduce((a, b) => a + b, 0),
    people: [...m.entries()].filter(([name]) => name).map(([name, orders]) => ({ name, orders })).sort((a, b) => b.orders - a.orders).slice(0, 3),
  })).sort((a, b) => b.orders - a.orders);
  return { rows: ids.map((id) => by.get(id)!), total, other };
}

/** untilUtc: cắt tới giờ báo cáo (như vanDonCarriers). */
export async function vanDonByPos(db: D1Database, posIds: string[], start: string, end: string, untilUtc: string | undefined, posName: (id: string) => string): Promise<ShipByPos> {
  const range = vnRangeUtc(start, end), endUtc = untilUtc && untilUtc < range.endUtc ? untilUtc : range.endUtc;
  const ph = posIds.map(() => '?').join(',');
  const net = NET.replaceAll(/\b(net_total|current_total|total_discount)\b/g, 'o.$1');
  const [orders, hr, depts, users] = await db.batch([
    db.prepare(`SELECT o.pos_id, o.seller_id, COUNT(*) AS n, COALESCE(SUM(${net}),0) AS net
      FROM raw_pos_orders o WHERE o.pos_id IN (${ph}) AND o.first_sent_at IS NOT NULL AND o.first_sent_at>=? AND o.first_sent_at<? AND o.status_code<>7
      GROUP BY 1, 2`).bind(...posIds, range.startUtc, endUtc),
    db.prepare('SELECT pos_user_id, employee_name, team, department, department_id FROM hr_pos_team'),
    db.prepare('SELECT id, name, parent_id FROM hr_departments'),
    db.prepare(`SELECT user_id, MAX(name) AS name, MAX(department) AS department FROM pos_users WHERE pos_id IN (${ph}) GROUP BY user_id`).bind(...posIds),
  ]);
  const people = vdPeopleMap(users.results as VdUserRow[], hr.results as VdHrRow[], depts.results as VdDeptRow[]);
  return groupShipByPos(orders.results as ShipSellerRow[], people, posName, posIds);
}
