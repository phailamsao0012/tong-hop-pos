// Cột "Chốt đơn cũ" ở các bảng CSKH (anh Vũ chọn 30/12/2026: "Thêm cột, giữ số cũ"). Web tính doanh thu theo ngày TẠO đơn, bảng Nhân viên
// của Pancake theo ngày xác nhận, nên đơn tạo hôm trước mà kỳ này mới chốt làm hai bên lệch. Chỉ để đối chiếu, không cộng vào số nào.
// Dùng đúng câu của dòng "Chốt đơn cũ" trong ảnh báo cáo (lib/zalo/don-cu.ts), thêm điều kiện CLOSED để bỏ đơn hủy như cột Đơn chốt.
//   Doanh thu + cu − sau = tiền các đơn đang chốt, xác nhận lần đầu trong kỳ.
import { CLOSED, revenueDate, REVENUE_AT } from '@/lib/reports/stats';
import { vnRangeUtc } from '@/lib/shared/report-time';
import { teamFilter, type HrUnit } from '@/lib/teams/team';
import { oldClosedSql, sumOld, type OldClosed } from '@/lib/zalo/don-cu';

/** cu: tạo trước kỳ, chốt lần đầu trong kỳ. sau: tạo trong kỳ, chốt lần đầu sau kỳ. */
export type ChotDonCu = { cu: OldClosed; sau: OldClosed };
/** ten: tên người có đơn cũ, để bảng thêm được dòng cho người kỳ này chưa có đơn nào khác. */
export type TraLoiDonCu = { tong: ChotDonCu; ten: Record<string, string>; nguoi: Record<string, ChotDonCu>; pos: Record<string, Record<string, ChotDonCu>> };

type Dong = { id: string; orders: number; net: number };
const NET = 'COALESCE(o.net_total,COALESCE(o.current_total,0)-COALESCE(o.total_discount,0))';
const khong = (): ChotDonCu => ({ cu: { orders: 0, net: 0 }, sau: { orders: 0, net: 0 } });

export async function chotDonCu(db: D1Database, o: { posIds: string[]; start: string; end: string; unit?: HrUnit | null }): Promise<TraLoiDonCu> {
  const { startUtc, endUtc } = vnRangeUtc(o.start, o.end);
  const loc = ` AND o.${CLOSED}${teamFilter('o.seller_id', 'cskh', true, o.unit ?? null)}`;
  const ngay = revenueDate('o.');
  // Mỗi POS một câu để bảng tách theo POS cũng có số riêng; cả hai câu đi chỉ mục (pos_id, ngày).
  const kq = await db.batch<Dong>(o.posIds.flatMap((pos) => [
    db.prepare(oldClosedSql(1, REVENUE_AT, loc)).bind(pos, startUtc, endUtc, startUtc),
    db.prepare(`SELECT o.seller_id AS id, COUNT(*) AS orders, COALESCE(SUM(${NET}),0) AS net FROM raw_pos_orders o
      WHERE o.pos_id=? AND ${ngay}>=? AND ${ngay}<? AND o.first_closed_at>=? AND NULLIF(o.seller_id,'') IS NOT NULL${loc} GROUP BY o.seller_id`).bind(pos, startUtc, endUtc, endUtc),
  ]));
  const ra: TraLoiDonCu = { tong: khong(), ten: {}, nguoi: {}, pos: {} };
  const cong = (a: OldClosed, b: OldClosed) => { a.orders += b.orders; a.net += b.net; };
  o.posIds.forEach((pos, i) => (['cu', 'sau'] as const).forEach((k, j) => {
    const { byId, total } = sumOld(kq[i * 2 + j].results);
    cong(ra.tong[k], total);
    for (const [id, v] of Object.entries(byId)) {
      cong((ra.nguoi[id] ??= khong())[k], v);
      cong(((ra.pos[pos] ??= {})[id] ??= khong())[k], v);
    }
  }));
  const ids = Object.keys(ra.nguoi).filter((id) => ra.nguoi[id].cu.orders);
  for (let i = 0; i < ids.length; i += 90) {
    const lo = ids.slice(i, i + 90);
    const r = await db.prepare(`SELECT user_id AS id, MAX(name) AS ten FROM pos_users WHERE user_id IN (${lo.map(() => '?').join(',')}) GROUP BY user_id`).bind(...lo).all<{ id: string; ten: string | null }>();
    for (const x of r.results) if (x.ten) ra.ten[x.id] = x.ten;
  }
  return ra;
}
